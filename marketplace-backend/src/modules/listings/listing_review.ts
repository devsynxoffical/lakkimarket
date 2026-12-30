import { ListingStatus, ListingVisibility, Prisma } from '@prisma/client';
import { AppError } from '../../middleware/error_handler';

interface EditedListing {
  id: string;
  sellerId: string;
  status: ListingStatus;
  visibility: ListingVisibility;
}

/**
 * What an admin (or the automatic check) can change each status to. Sold ads
 * stay sold, and `assertCanModerate` keeps ads an admin rejected as they are.
 */
const MODERATION_STEPS: Record<ListingStatus, ListingStatus[]> = {
  PENDING: ['APPROVED', 'REJECTED'],
  PENDING_PAYMENT: ['REJECTED'],
  APPROVED: ['REJECTED', 'PAUSED', 'EXPIRED'],
  PAUSED: ['APPROVED', 'REJECTED'],
  EXPIRED: ['REJECTED'],
  // Only the seller can activate it again.
  DEACTIVATED: ['REJECTED'],
  REJECTED: ['APPROVED', 'REJECTED'],
  SOLD: [],
};

/** The automatic check leaves a note on the ads it rejects; admins do not. */
export function isRejectedByAdmin(listing: {
  status: ListingStatus;
  autoReviewNote: string | null;
}): boolean {
  return listing.status === ListingStatus.REJECTED && !listing.autoReviewNote;
}

export function assertCanModerate(
  listing: {
    status: ListingStatus;
    autoReviewNote: string | null;
    pausedFrom: ListingStatus | null;
    pausedByAdmin: boolean;
  },
  next: ListingStatus,
): void {
  if (listing.status === ListingStatus.SOLD) {
    throw new AppError(409, 'This ad is sold, so its status cannot be changed');
  }
  if (isRejectedByAdmin(listing)) {
    throw new AppError(
      409,
      'This ad was rejected by an admin. The seller has to publish a new ad',
    );
  }
  if (
    listing.status === ListingStatus.PENDING_PAYMENT &&
    next === ListingStatus.APPROVED
  ) {
    throw new AppError(
      409,
      'Paid advertisement cannot be approved before payment verification',
    );
  }
  if (
    listing.status === ListingStatus.PAUSED &&
    next === ListingStatus.APPROVED &&
    !listing.pausedByAdmin &&
    // Not known for ads paused before this was recorded.
    listing.pausedFrom !== null
  ) {
    throw new AppError(409, 'The seller paused this ad; only they can resume it');
  }
  if (!MODERATION_STEPS[listing.status].includes(next)) {
    throw new AppError(409, `Cannot change this ad from ${listing.status} to ${next}`);
  }
}

/** Latest rejection reason of each ad, for showing it to the seller. */
export async function rejectionReasons(
  db: Prisma.TransactionClient,
  listings: Array<{ id: string; status: ListingStatus }>,
): Promise<Map<string, string | null>> {
  const ids = listings
    .filter((l) => l.status === ListingStatus.REJECTED)
    .map((l) => l.id);
  if (ids.length === 0) return new Map();
  const history = await db.moderationHistory.findMany({
    where: {
      targetType: 'LISTING',
      targetId: { in: ids },
      newStatus: ListingStatus.REJECTED,
    },
    orderBy: { createdAt: 'asc' },
    select: { targetId: true, reason: true },
  });
  return new Map(history.map((h) => [h.targetId, h.reason]));
}

/**
 * Decides the status of a marketplace ad after its seller edits it, so an
 * approved ad cannot be given new content without another admin review.
 * Returns undefined when the status should stay as it is.
 */
export async function reviewStatusAfterSellerEdit(
  tx: Prisma.TransactionClient,
  listing: EditedListing,
  contentChanged: boolean,
): Promise<ListingStatus | undefined> {
  if (listing.status === ListingStatus.SOLD) {
    throw new AppError(409, 'A sold ad cannot be edited');
  }
  if (listing.status === ListingStatus.REJECTED) {
    const { autoReviewNote } = await tx.listing.findUniqueOrThrow({
      where: { id: listing.id },
      select: { autoReviewNote: true },
    });
    if (isRejectedByAdmin({ status: listing.status, autoReviewNote })) {
      throw new AppError(
        409,
        'This ad was rejected by an admin. Please publish a new ad',
      );
    }
    // Correcting an ad the automatic check rejected resubmits it.
    return ListingStatus.PENDING;
  }
  if (
    (listing.status === ListingStatus.PAUSED ||
      listing.status === ListingStatus.DEACTIVATED) &&
    contentChanged
  ) {
    // New content is checked before the ad is live again.
    await tx.listing.update({
      where: { id: listing.id },
      data: { pausedFrom: ListingStatus.PENDING },
    });
    return undefined;
  }
  if (listing.visibility === ListingVisibility.SHOP_ONLY) return undefined;
  if (listing.status !== ListingStatus.APPROVED || !contentChanged) {
    return undefined;
  }

  const setting = await tx.appSetting.findUnique({
    where: { key: 'listing_moderation' },
    select: { value: true },
  });
  const config = setting?.value as { autoApprove?: unknown } | null | undefined;
  if (config?.autoApprove === true) return undefined;

  await tx.moderationHistory.create({
    data: {
      moderatorId: listing.sellerId,
      targetType: 'LISTING',
      targetId: listing.id,
      previousStatus: ListingStatus.APPROVED,
      newStatus: ListingStatus.PENDING,
      reason: 'Seller edited the ad; needs review again',
    },
  });
  return ListingStatus.PENDING;
}

const WAS_APPROVED: Prisma.ModerationHistoryWhereInput[] = [
  { newStatus: ListingStatus.APPROVED },
  { previousStatus: ListingStatus.APPROVED },
];

/** Waiting for review, or paused or deactivated while it was. */
const WAITING_FOR_REVIEW: Prisma.ListingWhereInput = {
  visibility: ListingVisibility.MARKETPLACE,
  OR: [
    { status: ListingStatus.PENDING },
    {
      status: { in: [ListingStatus.PAUSED, ListingStatus.DEACTIVATED] },
      pausedFrom: ListingStatus.PENDING,
    },
  ],
};

/**
 * Ads that were not reviewed yet. They use up a free ad once approved or
 * deleted, so they already count towards the limit.
 */
export async function countAdsAwaitingFirstReview(
  db: Prisma.TransactionClient,
  sellerId: string,
  listingId?: string,
): Promise<number> {
  const ads = await findAdsAwaitingFirstReview(db, {
    ...(listingId ? { id: listingId } : {}),
    sellerId,
  });
  return ads.length;
}

export async function findAdsAwaitingFirstReview(
  db: Prisma.TransactionClient,
  where: Prisma.ListingWhereInput,
): Promise<Array<{ id: string; sellerId: string }>> {
  const waiting = await db.listing.findMany({
    where: { ...where, deletedAt: null, ...WAITING_FOR_REVIEW },
    select: { id: true, sellerId: true },
  });
  if (waiting.length === 0) return [];
  const approvedBefore = await db.moderationHistory.findMany({
    where: {
      targetType: 'LISTING',
      targetId: { in: waiting.map((l) => l.id) },
      OR: WAS_APPROVED,
    },
    distinct: ['targetId'],
    select: { targetId: true },
  });
  const approvedIds = new Set(approvedBefore.map((h) => h.targetId));
  return waiting.filter((l) => !approvedIds.has(l.id));
}

/** True when the ad was live before, so its free-ad quota is already used. */
export async function wasListingApprovedBefore(
  tx: Prisma.TransactionClient,
  listingId: string,
): Promise<boolean> {
  const past = await tx.moderationHistory.findFirst({
    where: {
      targetType: 'LISTING',
      targetId: listingId,
      OR: WAS_APPROVED,
    },
    select: { id: true },
  });
  return past !== null;
}
