import {
  ListingStatus,
  ListingVisibility,
  Prisma,
  PrismaClient,
  UserStatus,
} from '@prisma/client';
import { pictureCheckUrl, videoCheckUrls } from '../config/cloudinary';
import { AdminService } from '../modules/admin/admin.service';
import { AdFindings, findAdProblems } from '../modules/listings/auto_review_rules';
import { CheckPicture, PictureChecker } from '../modules/listings/picture_check';

const DEFAULT_DELAY_MINUTES = 5;
const BATCH_SIZE = 50;
const MAX_RECENT_REJECTIONS = 3;
/** How long a failing picture check is tried again before an admin decides. */
const PICTURE_RETRY_MS = 20 * 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const adInclude = {
  category: { select: { slug: true } },
  seller: { select: { status: true } },
  attributes: { select: { attributeValue: true } },
  images: { select: { publicId: true }, orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.ListingInclude;

type PendingAd = Prisma.ListingGetPayload<{ include: typeof adInclude }>;

/** Checks that need the seller's other ads or what admins did before. */
async function findHistoryProblems(
  prisma: PrismaClient,
  ad: PendingAd,
  now: Date,
): Promise<string[]> {
  const [lastAdminAction, openReports, recentRejections, sameAd] =
    await Promise.all([
      prisma.moderationHistory.findFirst({
        where: {
          targetType: 'LISTING',
          targetId: ad.id,
          // Entries under the seller's own name are edits and automatic checks.
          moderatorId: { not: ad.sellerId },
        },
        orderBy: { createdAt: 'desc' },
        select: { newStatus: true },
      }),
      prisma.listingReport.count({
        where: { listingId: ad.id, status: 'OPEN' },
      }),
      prisma.listing.count({
        where: {
          sellerId: ad.sellerId,
          status: ListingStatus.REJECTED,
          updatedAt: { gte: new Date(now.getTime() - 30 * DAY_MS) },
        },
      }),
      prisma.listing.findFirst({
        where: {
          id: { not: ad.id },
          sellerId: ad.sellerId,
          categoryId: ad.categoryId,
          title: { equals: ad.title, mode: 'insensitive' },
          price: ad.price,
          deletedAt: null,
          visibility: ListingVisibility.MARKETPLACE,
          status: { in: [ListingStatus.APPROVED, ListingStatus.PENDING] },
          createdAt: { lte: ad.createdAt },
        },
        select: { id: true },
      }),
    ]);

  const problems: string[] = [];
  if (ad.seller.status !== UserStatus.ACTIVE) {
    problems.push('Seller account is not active');
  }
  if (lastAdminAction && lastAdminAction.newStatus !== ListingStatus.APPROVED) {
    problems.push('An admin rejected or paused this ad before');
  }
  if (openReports > 0) problems.push('Users reported this ad');
  if (recentRejections >= MAX_RECENT_REJECTIONS) {
    problems.push('Seller had several ads rejected this month');
  }
  if (sameAd) problems.push('Seller already posted the same ad');
  return problems;
}

export interface AutoReviewSummary {
  approved: number;
  rejected: number;
  held: number;
}

function checkText(ad: PendingAd): AdFindings {
  return findAdProblems({
    title: ad.title,
    description: ad.description,
    titleUr: ad.titleUr,
    descriptionUr: ad.descriptionUr,
    attributes: ad.attributes.map((a) => a.attributeValue),
    price: Number(ad.price),
    categorySlug: ad.category.slug,
    hasMedia: ad.images.length > 0 || ad.videoUrl !== null,
  });
}

/** Stops at the first picture that is certain to be against the rules. */
async function checkPictures(
  ad: PendingAd,
  checkPicture: CheckPicture,
): Promise<{ banned: string[]; unsure: string[] }> {
  const unsure = new Set<string>();
  const urls = [
    ...ad.images.map((image) => pictureCheckUrl(image.publicId)),
    ...(ad.videoPublicId ? videoCheckUrls(ad.videoPublicId) : []),
  ];
  for (const url of urls) {
    const finding = await checkPicture(url);
    if (finding?.certain) return { banned: [finding.reason], unsure: [] };
    if (finding) unsure.add(finding.reason);
  }
  return { banned: [], unsure: [...unsure] };
}

function rejectionReason(banned: string[], mistakes: string[]): string {
  return banned.length > 0
    ? `This is against our community guidelines (${banned.join('; ')}).`
    : `${mistakes.join('; ')}. Please correct your ad and save it again.`;
}

/**
 * Decides about new and edited ads. With the `autoReview` setting on, good ads
 * are published, ads against the rules are rejected with the reason, and only
 * unclear ones wait for an admin. With it off, every ad waits for an admin and
 * the problems found are saved as a note.
 *
 * Shop products are live from the start, so they are only taken down when they
 * are against the community guidelines.
 */
export async function runAutoReview(
  prisma: PrismaClient,
  checkPicture: CheckPicture,
  now: Date = new Date(),
): Promise<AutoReviewSummary> {
  const summary: AutoReviewSummary = { approved: 0, rejected: 0, held: 0 };
  const setting = await prisma.appSetting.findUnique({
    where: { key: 'listing_moderation' },
    select: { value: true },
  });
  const config = (setting?.value ?? {}) as {
    autoReview?: unknown;
    autoReviewDelayMinutes?: unknown;
  };
  const automatic = config.autoReview === true;
  const delay = Number(config.autoReviewDelayMinutes ?? DEFAULT_DELAY_MINUTES);
  const delayMs =
    (Number.isFinite(delay) && delay >= 0 ? delay : DEFAULT_DELAY_MINUTES) *
    60_000;

  const changedSinceCheck = [
    { autoReviewedAt: null },
    { autoReviewedAt: { lt: prisma.listing.fields.updatedAt } },
  ];
  const ads = await prisma.listing.findMany({
    where: {
      deletedAt: null,
      OR: [
        {
          status: ListingStatus.PENDING,
          // Counted from the last change, so photos have time to arrive.
          updatedAt: { lte: new Date(now.getTime() - delayMs) },
          OR: [
            ...changedSinceCheck,
            // Found fine earlier, while publishing was off.
            ...(automatic ? [{ autoReviewNote: null }] : []),
          ],
        },
        ...(automatic
          ? [
              {
                status: ListingStatus.APPROVED,
                visibility: ListingVisibility.SHOP_ONLY,
                OR: changedSinceCheck,
              },
            ]
          : []),
      ],
    },
    include: adInclude,
    orderBy: { updatedAt: 'asc' },
    take: BATCH_SIZE,
  });

  const admin = new AdminService(prisma);
  for (const ad of ads) {
    try {
      const isPending = ad.status === ListingStatus.PENDING;
      const { banned, mistakes, unsure } = checkText(ad);
      if (isPending) unsure.push(...(await findHistoryProblems(prisma, ad, now)));

      // Pictures take the longest, so not when the text already decides.
      if (banned.length === 0 && (mistakes.length === 0 || !isPending)) {
        try {
          const pictures = await checkPictures(ad, checkPicture);
          banned.push(...pictures.banned);
          unsure.push(...pictures.unsure);
        } catch (err) {
          console.error(`[auto-review] pictures of ad ${ad.id} failed:`, err);
          const waited = now.getTime() - ad.updatedAt.getTime() - delayMs;
          if (automatic && waited < PICTURE_RETRY_MS) continue;
          unsure.push('Pictures could not be checked');
        }
      }

      const reject = banned.length > 0 || (isPending && mistakes.length > 0);
      if (automatic && reject) {
        const reason = rejectionReason(banned, mistakes);
        if (await admin.autoModerateListing(ad, ListingStatus.REJECTED, reason)) {
          summary.rejected += 1;
        }
        continue;
      }
      if (automatic && isPending && unsure.length === 0) {
        const reason = 'Passed automatic check';
        if (await admin.autoModerateListing(ad, ListingStatus.APPROVED, reason)) {
          summary.approved += 1;
        }
        continue;
      }

      const problems = [...banned, ...mistakes, ...unsure];
      // Skipped when the seller or an admin changed the ad in the meantime.
      const { count } = await prisma.listing.updateMany({
        where: { id: ad.id, status: ad.status, updatedAt: ad.updatedAt },
        data: {
          // The version that was checked; any later change is checked again.
          autoReviewedAt: ad.updatedAt,
          autoReviewNote: problems.join('; ').slice(0, 500) || null,
          updatedAt: ad.updatedAt,
        },
      });
      if (isPending && problems.length > 0) summary.held += count;
    } catch (err) {
      console.error(`[auto-review] ad ${ad.id} failed:`, err);
    }
  }
  return summary;
}

export function startAutoReviewScheduler(
  prisma: PrismaClient,
  intervalMs: number = 60 * 1000,
): () => void {
  const pictures = new PictureChecker();
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void runAutoReview(prisma, pictures.check)
      .catch((err) => console.error('[auto-review] check failed:', err))
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref?.();
  return () => {
    clearInterval(timer);
    pictures.stop();
  };
}
