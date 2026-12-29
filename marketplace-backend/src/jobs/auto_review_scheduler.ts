import {
  ListingStatus,
  ListingVisibility,
  Prisma,
  PrismaClient,
  UserStatus,
} from '@prisma/client';
import { AdminService } from '../modules/admin/admin.service';
import { findAdProblems } from '../modules/listings/auto_review_rules';

const DEFAULT_DELAY_MINUTES = 5;
const BATCH_SIZE = 50;
const MAX_RECENT_REJECTIONS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const adInclude = {
  category: { select: { slug: true } },
  seller: { select: { status: true } },
  attributes: { select: { attributeValue: true } },
  _count: { select: { images: true } },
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
  held: number;
}

/**
 * Checks pending ads and saves any problem found as a note for the admin.
 * Ads wait for an admin's approval, unless the `autoReview` setting is turned
 * on: then ads without problems are published here.
 */
export async function runAutoReview(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<AutoReviewSummary> {
  const summary: AutoReviewSummary = { approved: 0, held: 0 };
  const setting = await prisma.appSetting.findUnique({
    where: { key: 'listing_moderation' },
    select: { value: true },
  });
  const config = (setting?.value ?? {}) as {
    autoReview?: unknown;
    autoReviewDelayMinutes?: unknown;
  };
  const publish = config.autoReview === true;
  const delay = Number(config.autoReviewDelayMinutes ?? DEFAULT_DELAY_MINUTES);
  const delayMs =
    (Number.isFinite(delay) && delay >= 0 ? delay : DEFAULT_DELAY_MINUTES) *
    60_000;

  const ads = await prisma.listing.findMany({
    where: {
      status: ListingStatus.PENDING,
      visibility: ListingVisibility.MARKETPLACE,
      deletedAt: null,
      // Counted from the last change, so photos have time to arrive.
      updatedAt: { lte: new Date(now.getTime() - delayMs) },
      OR: [
        { autoReviewedAt: null },
        { autoReviewedAt: { lt: prisma.listing.fields.updatedAt } },
        // Found fine earlier, while publishing was off.
        ...(publish ? [{ autoReviewNote: null }] : []),
      ],
    },
    include: adInclude,
    orderBy: { updatedAt: 'asc' },
    take: BATCH_SIZE,
  });

  const admin = new AdminService(prisma);
  for (const ad of ads) {
    try {
      const problems = [
        ...findAdProblems({
          title: ad.title,
          description: ad.description,
          titleUr: ad.titleUr,
          descriptionUr: ad.descriptionUr,
          attributes: ad.attributes.map((a) => a.attributeValue),
          price: Number(ad.price),
          categorySlug: ad.category.slug,
          hasMedia: ad._count.images > 0 || ad.videoUrl !== null,
        }),
        ...(await findHistoryProblems(prisma, ad, now)),
      ];
      if (publish && problems.length === 0) {
        if (await admin.autoApproveListing(ad.id, ad.updatedAt)) {
          summary.approved += 1;
        }
        continue;
      }
      // Skipped when the seller or an admin changed the ad in the meantime.
      const { count } = await prisma.listing.updateMany({
        where: {
          id: ad.id,
          status: ListingStatus.PENDING,
          updatedAt: ad.updatedAt,
        },
        data: {
          // The version that was checked; any later change is checked again.
          autoReviewedAt: ad.updatedAt,
          autoReviewNote: problems.join('; ').slice(0, 500) || null,
          updatedAt: ad.updatedAt,
        },
      });
      if (problems.length > 0) summary.held += count;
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
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void runAutoReview(prisma)
      .catch((err) => console.error('[auto-review] check failed:', err))
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
