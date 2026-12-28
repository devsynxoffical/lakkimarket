import { ListingStatus, ListingVisibility, Prisma } from '@prisma/client';

interface EditedListing {
  id: string;
  sellerId: string;
  status: ListingStatus;
  visibility: ListingVisibility;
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
  if (listing.visibility === ListingVisibility.SHOP_ONLY) return undefined;
  // Editing a rejected ad resubmits it.
  if (listing.status === ListingStatus.REJECTED) return ListingStatus.PENDING;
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

/** True when the ad was live before, so its free-ad quota is already used. */
export async function wasListingApprovedBefore(
  tx: Prisma.TransactionClient,
  listingId: string,
): Promise<boolean> {
  const past = await tx.moderationHistory.findFirst({
    where: {
      targetType: 'LISTING',
      targetId: listingId,
      OR: [
        { newStatus: ListingStatus.APPROVED },
        { previousStatus: ListingStatus.APPROVED },
      ],
    },
    select: { id: true },
  });
  return past !== null;
}
