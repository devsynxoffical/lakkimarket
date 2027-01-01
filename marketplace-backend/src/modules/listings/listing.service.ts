import {
  ListingCondition,
  ListingStatus,
  ListingVisibility,
  NotificationType,
  Prisma,
  PrismaClient,
  RoleName,
  UserStatus,
} from '@prisma/client';
import { isSamplePhone } from '../../utils/sample_phone';
import { isAdminUser } from '../../utils/admin_user';
import { AppError } from '../../middleware/error_handler';
import {
  getMonetizationConfig,
  hasPaidActiveShopSubscription,
} from '../../utils/payment_receipt';
import {
  countAdsAwaitingFirstReview,
  isRejectedByAdmin,
  rejectionReasons,
  reviewStatusAfterSellerEdit,
} from './listing_review';
import {
  CreateListingInput,
  MyListingsQuery,
  SearchListingsQuery,
  UpdateListingInput,
} from './listing.validation';

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const listingInclude = {
  seller: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      isVerified: true,
      status: true,
      createdAt: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  subcategory: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  images: {
    orderBy: { sortOrder: 'asc' as const },
    select: {
      id: true,
      url: true,
      publicId: true,
      sortOrder: true,
      isMain: true,
    },
  },
  attributes: {
    select: {
      attributeKey: true,
      attributeValue: true,
    },
  },
} as const;

type ListingWithRelations = Prisma.ListingGetPayload<{
  include: typeof listingInclude;
}>;

export interface ListingDto {
  id: string;
  sellerId: string;
  categoryId: string;
  subcategoryId: string | null;
  locationId: string | null;
  title: string;
  description: string;
  price: number;
  condition: ListingCondition;
  status: ListingStatus;
  visibility: ListingVisibility;
  shopId: string | null;
  brand: string | null;
  isFeatured: boolean;
  isNegotiable: boolean;
  province: string;
  district: string;
  area: string;
  contactPhone: string | null;
  whatsappPhone: string | null;
  sameAsContactWhatsapp: boolean;
  chatOnly: boolean;
  hidePhone: boolean;
  latitude: number | null;
  longitude: number | null;
  listingLanguage: string;
  titleUr: string | null;
  descriptionUr: string | null;
  videoUrl: string | null;
  videoDurationSeconds: number | null;
  announcementColor: number | null;
  viewsCount: number;
  /** Set on the seller's own ads. */
  rejectionReason: string | null;
  /** The seller has to publish a new ad. */
  rejectedByAdmin: boolean;
  pausedByAdmin: boolean;
  /** Set on deactivated and expired ads. */
  deactivationReason: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  seller: {
    id: string;
    name: string;
    avatarUrl: string | null;
    isVerified: boolean;
    memberSince: string;
  };
  category: { id: string; name: string; slug: string };
  subcategory: { id: string; name: string; slug: string } | null;
  images: Array<{
    id: string;
    url: string;
    publicId: string;
    sortOrder: number;
    isMain: boolean;
  }>;
  attributes: Array<{ key: string; value: string }>;
  isFavorited: boolean;
}

export function toListingDto(
  listing: ListingWithRelations,
  favoritedIds?: Set<string>,
): ListingDto {
  return {
    id: listing.id,
    sellerId: listing.sellerId,
    categoryId: listing.categoryId,
    subcategoryId: listing.subcategoryId,
    locationId: listing.locationId,
    title: listing.title,
    description: listing.description,
    price: Number(listing.price),
    condition: listing.condition,
    status: listing.status,
    visibility: listing.visibility,
    shopId: listing.shopId,
    brand: listing.brand,
    isFeatured: listing.isFeatured,
    isNegotiable: listing.isNegotiable,
    province: listing.province,
    district: listing.district,
    area: listing.area,
    contactPhone: listing.contactPhone,
    whatsappPhone: listing.whatsappPhone,
    sameAsContactWhatsapp: listing.sameAsContactWhatsapp,
    chatOnly: listing.chatOnly,
    hidePhone: listing.hidePhone,
    latitude: listing.latitude !== null ? Number(listing.latitude) : null,
    longitude: listing.longitude !== null ? Number(listing.longitude) : null,
    listingLanguage: listing.listingLanguage,
    titleUr: listing.titleUr,
    descriptionUr: listing.descriptionUr,
    videoUrl: listing.videoUrl,
    videoDurationSeconds: listing.videoDurationSeconds,
    announcementColor: listing.announcementColor,
    viewsCount: listing.viewsCount,
    rejectionReason: null,
    rejectedByAdmin: isRejectedByAdmin(listing),
    pausedByAdmin:
      listing.status === ListingStatus.PAUSED && listing.pausedByAdmin,
    deactivationReason:
      listing.status === ListingStatus.EXPIRED
        ? 'Expired'
        : listing.status === ListingStatus.DEACTIVATED
          ? listing.deactivationReason
          : null,
    expiresAt: listing.expiresAt ? listing.expiresAt.toISOString() : null,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    seller: {
      id: listing.seller.id,
      name: listing.seller.name,
      avatarUrl: listing.seller.avatarUrl,
      isVerified: listing.seller.isVerified,
      memberSince: listing.seller.createdAt.toISOString(),
    },
    category: listing.category,
    subcategory: listing.subcategory,
    images: listing.images,
    attributes: listing.attributes.map((attr) => ({
      key: attr.attributeKey,
      value: attr.attributeValue,
    })),
    isFavorited: favoritedIds ? favoritedIds.has(listing.id) : false,
  };
}

/** Keeps the app's example number out of ads, so buyers never call it. */
function withoutSamplePhone<
  T extends {
    contactPhone?: string | null;
    whatsappPhone?: string | null;
    chatOnly?: boolean;
    hidePhone?: boolean;
  },
>(input: T): T {
  const contactIsSample = isSamplePhone(input.contactPhone);
  const whatsappIsSample = isSamplePhone(input.whatsappPhone);
  if (!contactIsSample && !whatsappIsSample) return input;
  if (!input.chatOnly && !input.hidePhone) {
    throw new AppError(
      400,
      'Please enter your own phone number. 0300-5551234 is only an example.',
    );
  }
  return {
    ...input,
    ...(contactIsSample ? { contactPhone: null } : {}),
    ...(whatsappIsSample ? { whatsappPhone: null } : {}),
  };
}

/** Removes the seller's numbers for buyers when the ad hides them. */
export function hideContactNumbers<
  T extends {
    chatOnly: boolean;
    hidePhone: boolean;
    contactPhone: string | null;
    whatsappPhone: string | null;
  },
>(listing: T): T {
  return listing.chatOnly || listing.hidePhone
    ? { ...listing, contactPhone: null, whatsappPhone: null }
    : listing;
}

export async function validateCategoryRefs(
  prisma: PrismaClient,
  categoryId: string,
  subcategoryId: string | null | undefined,
): Promise<void> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, isActive: true },
    select: { id: true },
  });
  if (!category) {
    throw new AppError(404, 'Selected category does not exist or is inactive');
  }

  if (subcategoryId) {
    const sub = await prisma.category.findFirst({
      where: { id: subcategoryId, isActive: true },
      select: { id: true, parentId: true },
    });
    if (!sub) {
      throw new AppError(
        404,
        'Selected subcategory does not exist or is inactive',
      );
    }
    if (sub.parentId !== categoryId) {
      throw new AppError(
        400,
        'Subcategory does not belong to the selected category',
      );
    }
  }
}

function isWildcardFilter(value: string | undefined, wildcards: string[]): boolean {
  if (!value) return true;
  return wildcards.includes(value.trim().toLowerCase());
}

/** Ads as their own seller sees them, with the reason of a rejection. */
export async function toOwnerListingDtos(
  prisma: PrismaClient,
  listings: ListingWithRelations[],
): Promise<ListingDto[]> {
  const reasons = await rejectionReasons(prisma, listings);
  return listings.map((listing) => ({
    ...toListingDto(listing),
    rejectionReason: reasons.get(listing.id) ?? null,
  }));
}

export class ListingService {
  constructor(private readonly prisma: PrismaClient) {}

  private async getModerationConfig(): Promise<{
    autoApprove: boolean;
    defaultExpiryDays: number;
  }> {
    const setting = await this.prisma.appSetting.findUnique({
      where: { key: 'listing_moderation' },
      select: { value: true },
    });

    const raw =
      setting && typeof setting.value === 'object' && setting.value !== null
        ? (setting.value as Record<string, unknown>)
        : {};

    return {
      autoApprove: raw.autoApprove === true,
      defaultExpiryDays:
        typeof raw.defaultExpiryDays === 'number' && raw.defaultExpiryDays > 0
          ? raw.defaultExpiryDays
          : 30,
    };
  }

  async getUserAdQuota(userId: string) {
    const [user, shop, paymentConfig, monetization, isAdmin] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { freeAdsUsed: true, freeAdsBonus: true },
      }),
      this.prisma.shop.findUnique({
        where: { ownerId: userId },
      }),
      this.prisma.appSetting.findUnique({
        where: { key: 'payment_config' },
        select: { value: true },
      }),
      getMonetizationConfig(this.prisma),
      isAdminUser(this.prisma, userId),
    ]);

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    const hasActiveShop = shop ? hasPaidActiveShopSubscription(shop) : false;
    const rawConfig =
      paymentConfig &&
      typeof paymentConfig.value === 'object' &&
      paymentConfig.value !== null
        ? (paymentConfig.value as Record<string, unknown>)
        : {};
    const adminWhatsapp =
      typeof rawConfig.adminWhatsapp === 'string' &&
      rawConfig.adminWhatsapp.trim().length > 0
        ? rawConfig.adminWhatsapp.trim()
        : '+92 345 2652908';

    const bonusAds = typeof user.freeAdsBonus === 'number' ? user.freeAdsBonus : 0;
    const effectiveFreeLimit = monetization.freeAdsQuota + bonusAds;
    const unlimitedAds = hasActiveShop || isAdmin;
    const freeAdsUsed = unlimitedAds
      ? user.freeAdsUsed
      : user.freeAdsUsed +
        (await countAdsAwaitingFirstReview(this.prisma, userId));

    return {
      freeAdsLimit: effectiveFreeLimit,
      baseFreeAdsLimit: monetization.freeAdsQuota,
      freeAdsBonus: bonusAds,
      freeAdsUsed,
      remainingFreeAds: unlimitedAds
        ? null
        : Math.max(0, effectiveFreeLimit - freeAdsUsed),
      hasActiveShopSubscription: hasActiveShop,
      unlimitedAds,
      paidAdFeePkr: monetization.paidAdFeePkr,
      adminWhatsapp,
      requiresPaymentForNextAd:
        !unlimitedAds && freeAdsUsed >= effectiveFreeLimit,
    };
  }

  async createListing(sellerId: string, input: CreateListingInput) {
    input = withoutSamplePhone(input);
    await validateCategoryRefs(
      this.prisma,
      input.categoryId,
      input.subcategoryId,
    );

    if (input.locationId) {
      const location = await this.prisma.location.findFirst({
        where: { id: input.locationId, isActive: true },
        select: { id: true },
      });
      if (!location) {
        throw new AppError(404, 'Selected location not found');
      }
    }

    const [moderation, quota] = await Promise.all([
      this.getModerationConfig(),
      this.getUserAdQuota(sellerId),
    ]);
    const expiresAt = new Date(
      Date.now() + moderation.defaultExpiryDays * 24 * 60 * 60 * 1000,
    );

    const paymentRequired = quota.requiresPaymentForNextAd;
    const initialStatus = paymentRequired
      ? ListingStatus.PENDING_PAYMENT
      : moderation.autoApprove
        ? ListingStatus.APPROVED
        : ListingStatus.PENDING;

    const created = await this.prisma.$transaction(async (tx) => {
      const listing = await tx.listing.create({
        data: {
          sellerId,
          categoryId: input.categoryId,
          subcategoryId: input.subcategoryId ?? null,
          locationId: input.locationId ?? null,
          title: input.title,
          description: input.description,
          price: new Prisma.Decimal(input.price),
          condition: input.condition,
          status: initialStatus,
        isNegotiable: input.isNegotiable,
        province: input.province,
        district: input.district,
        area: input.area,
        contactPhone: input.contactPhone ?? null,
        whatsappPhone: input.sameAsContactWhatsapp
          ? (input.contactPhone ?? null)
          : (input.whatsappPhone ?? null),
        sameAsContactWhatsapp: input.sameAsContactWhatsapp ?? true,
        chatOnly: input.chatOnly ?? false,
        hidePhone: input.hidePhone ?? false,
        latitude:
          input.latitude !== undefined && input.latitude !== null
            ? new Prisma.Decimal(input.latitude)
            : null,
        longitude:
          input.longitude !== undefined && input.longitude !== null
            ? new Prisma.Decimal(input.longitude)
            : null,
        listingLanguage: input.listingLanguage ?? 'en',
        titleUr: input.titleUr ?? null,
        descriptionUr: input.descriptionUr ?? null,
        videoUrl: input.videoUrl ?? null,
        videoPublicId: input.videoPublicId ?? null,
        videoDurationSeconds: input.videoDurationSeconds ?? null,
        announcementColor: input.announcementColor ?? null,
        expiresAt,
        ...(input.preuploadedImages && input.preuploadedImages.length > 0
          ? {
              images: {
                create: input.preuploadedImages.map((img, idx) => ({
                  url: img.url,
                  publicId: img.publicId,
                  sortOrder: idx,
                  isMain: idx === 0,
                })),
              },
            }
          : {}),
        ...(input.attributes && input.attributes.length > 0
          ? {
              attributes: {
                create: input.attributes.map((attr) => ({
                  attributeKey: attr.key,
                  attributeValue: attr.value,
                })),
              },
            }
          : {}),
      },
      include: listingInclude,
      });

      if (
        !quota.unlimitedAds &&
        initialStatus === ListingStatus.APPROVED
      ) {
        await tx.user.update({
          where: { id: sellerId },
          data: { freeAdsUsed: { increment: 1 } },
        });
      }

      if (paymentRequired) {
        const refId = `LM-AD-${listing.id.slice(0, 8).toUpperCase()}`;
        await tx.notification.create({
          data: {
            userId: sellerId,
            type: NotificationType.PAYMENT_REQUIRED,
            title: 'Payment Required for Advertisement',
            body: `Free ad quota used (${quota.freeAdsUsed}/${quota.freeAdsLimit}). Pay Rs. ${quota.paidAdFeePkr} and submit receipt for ad reference ${refId}.`,
            data: {
              listingId: listing.id,
              adReferenceId: refId,
              feePkr: quota.paidAdFeePkr,
            },
          },
        });
      }

      return listing;
    });

    const dto = toListingDto(created);
    return {
      ...dto,
      paymentRequired,
      feePkr: paymentRequired ? quota.paidAdFeePkr : 0,
      adReferenceId: paymentRequired
        ? `LM-AD-${created.id.slice(0, 8).toUpperCase()}`
        : null,
      adminWhatsapp: quota.adminWhatsapp,
    };
  }

  async searchPublicListings(
    query: SearchListingsQuery,
    viewerUserId?: string,
  ) {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new AppError(400, 'minPrice cannot be greater than maxPrice');
    }

    let blockedSellerIds: string[] = [];
    let favoritedIds: Set<string> | undefined;

    if (viewerUserId) {
      const [blocks, favs] = await Promise.all([
        this.prisma.userBlock.findMany({
          where: { blockerId: viewerUserId },
          select: { blockedId: true },
        }),
        this.prisma.favorite.findMany({
          where: { userId: viewerUserId },
          select: { listingId: true },
        }),
      ]);
      blockedSellerIds = blocks.map((b) => b.blockedId);
      favoritedIds = new Set(favs.map((f) => f.listingId));
    }

    const terms = query.q
      ? query.q
          .trim()
          .split(/\s+/)
          .filter((t) => t.length > 0)
      : [];

    const now = new Date();
    const andConditions: Prisma.ListingWhereInput[] = [];
    if (!query.showSold) {
      andConditions.push({
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      });
    }
    if (terms.length > 0) {
      for (const term of terms) {
        andConditions.push({
          OR: [
            { title: { contains: term, mode: 'insensitive' } },
            { description: { contains: term, mode: 'insensitive' } },
            { province: { contains: term, mode: 'insensitive' } },
            { district: { contains: term, mode: 'insensitive' } },
            { area: { contains: term, mode: 'insensitive' } },
          ],
        });
      }
    }

    const where: Prisma.ListingWhereInput = {
      deletedAt: null,
      visibility: ListingVisibility.MARKETPLACE,
      status: query.showSold ? ListingStatus.SOLD : ListingStatus.APPROVED,
      // Ads of suspended and blocked people are hidden until they are back.
      seller: { status: UserStatus.ACTIVE },
      ...(blockedSellerIds.length > 0
        ? { sellerId: { notIn: blockedSellerIds } }
        : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.categorySlug
        ? { category: { slug: query.categorySlug } }
        : {}),
      ...(query.subcategoryId ? { subcategoryId: query.subcategoryId } : {}),
      ...(!isWildcardFilter(query.province, ['all', 'all pakistan'])
        ? { province: { equals: query.province, mode: 'insensitive' } }
        : {}),
      ...(!isWildcardFilter(query.district, ['all', 'all districts'])
        ? { district: { equals: query.district, mode: 'insensitive' } }
        : {}),
      ...(!isWildcardFilter(query.area, ['all', 'all areas'])
        ? { area: { equals: query.area, mode: 'insensitive' } }
        : {}),
      ...(query.condition ? { condition: query.condition } : {}),
      ...(query.featured !== undefined ? { isFeatured: query.featured } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            price: {
              ...(query.minPrice !== undefined
                ? { gte: new Prisma.Decimal(query.minPrice) }
                : {}),
              ...(query.maxPrice !== undefined
                ? { lte: new Prisma.Decimal(query.maxPrice) }
                : {}),
            },
          }
        : {}),
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    };

    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      query.sort === 'price_asc'
        ? [{ price: 'asc' }, { createdAt: 'desc' }]
        : query.sort === 'price_desc'
          ? [{ price: 'desc' }, { createdAt: 'desc' }]
          : query.sort === 'featured'
            ? [{ isFeatured: 'desc' }, { createdAt: 'desc' }]
            : [{ createdAt: 'desc' }];

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: listingInclude,
      }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      items: items.map((item) => {
        const dto = toListingDto(item, favoritedIds);
        return item.sellerId === viewerUserId ? dto : hideContactNumbers(dto);
      }),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getMyListings(sellerId: string, query: MyListingsQuery) {
    const where: Prisma.ListingWhereInput = {
      sellerId,
      deletedAt: null,
      visibility: ListingVisibility.MARKETPLACE,
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: listingInclude,
      }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      items: await toOwnerListingDtos(this.prisma, items),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  /**
   * Counts each account once per ad and each signed-out phone once per ad.
   * Someone who opens an ad as a guest and then signs in is one viewer, and
   * owners never count. Returns whether the count went up.
   */
  private async recordView(
    listingId: string,
    userId: string | undefined,
    isOwner: boolean,
    guestId: string | undefined,
  ): Promise<boolean> {
    if (!userId && !guestId) return false;
    return this.prisma.$transaction(async (tx) => {
      let isNew = false;
      if (userId && !isOwner) {
        const { count } = await tx.listingView.createMany({
          data: [{ listingId, userId }],
          skipDuplicates: true,
        });
        isNew = count > 0;
      }
      if (guestId) {
        const { count: added } = await tx.listingGuestView.createMany({
          data: [{ listingId, guestId, claimed: Boolean(userId) }],
          skipDuplicates: true,
        });
        if (!userId) {
          isNew = added > 0;
        } else if (added === 0 && isNew) {
          const { count: claimed } = await tx.listingGuestView.updateMany({
            where: { listingId, guestId, claimed: false },
            data: { claimed: true },
          });
          // This phone was already counted as a guest.
          if (claimed > 0) isNew = false;
        }
      }
      if (isNew) {
        await tx.listing.update({
          where: { id: listingId },
          data: { viewsCount: { increment: 1 } },
        });
      }
      return isNew;
    });
  }

  async getListingById(
    listingId: string,
    viewerUserId?: string,
    viewerRoles: RoleName[] = [],
    guestId?: string,
  ) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: listingInclude,
    });

    if (!listing || listing.deletedAt !== null) {
      throw new AppError(404, 'Listing not found');
    }

    const isOwner = viewerUserId === listing.sellerId;
    const isStaff = viewerRoles.some((r) =>
      ([RoleName.ADMIN, RoleName.SUPER_ADMIN, RoleName.MODERATOR] as RoleName[]).includes(
        r,
      ),
    );
    const isPubliclyVisible =
      (listing.status === ListingStatus.APPROVED ||
        listing.status === ListingStatus.SOLD) &&
      listing.seller.status === UserStatus.ACTIVE;

    if (!isPubliclyVisible && !isOwner && !isStaff) {
      throw new AppError(404, 'Listing not found');
    }

    let isFavorited = false;
    if (viewerUserId) {
      const fav = await this.prisma.favorite.findUnique({
        where: {
          userId_listingId: {
            userId: viewerUserId,
            listingId: listing.id,
          },
        },
        select: { id: true },
      });
      isFavorited = Boolean(fav);
    }

    if (isPubliclyVisible) {
      const isNewViewer = await this.recordView(
        listing.id,
        viewerUserId,
        isOwner,
        guestId && uuidRegex.test(guestId) ? guestId.toLowerCase() : undefined,
      );
      if (isNewViewer) listing.viewsCount += 1;
    }

    const dto = toListingDto(
      listing,
      isFavorited ? new Set([listing.id]) : undefined,
    );
    if (!isOwner && !isStaff) return hideContactNumbers(dto);
    const reasons = await rejectionReasons(this.prisma, [listing]);
    return { ...dto, rejectionReason: reasons.get(listing.id) ?? null };
  }

  private async getOwnedListingOrThrow(listingId: string, actorUserId: string) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    const existing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: listingInclude,
    });

    if (!existing || existing.deletedAt !== null) {
      throw new AppError(404, 'Listing not found');
    }

    if (existing.sellerId !== actorUserId) {
      throw new AppError(403, 'Forbidden: you do not own this listing');
    }

    return existing;
  }

  async updateListing(
    listingId: string,
    actorUserId: string,
    input: UpdateListingInput,
  ) {
    const existing = await this.getOwnedListingOrThrow(listingId, actorUserId);
    input = withoutSamplePhone(input);

    const nextCategoryId = input.categoryId ?? existing.categoryId;
    const nextSubcategoryId =
      input.subcategoryId !== undefined
        ? input.subcategoryId
        : existing.subcategoryId;

    if (input.categoryId !== undefined || input.subcategoryId !== undefined) {
      await validateCategoryRefs(
        this.prisma,
        nextCategoryId,
        nextSubcategoryId,
      );
    }

    if (input.locationId) {
      const location = await this.prisma.location.findFirst({
        where: { id: input.locationId, isActive: true },
        select: { id: true },
      });
      if (!location) {
        throw new AppError(404, 'Selected location not found');
      }
    }

    const attributesKey = (attrs: Array<[string, string]>) =>
      JSON.stringify([...attrs].sort((a, b) => a[0].localeCompare(b[0])));
    const contentChanged =
      nextCategoryId !== existing.categoryId ||
      nextSubcategoryId !== existing.subcategoryId ||
      (['title', 'description', 'titleUr', 'descriptionUr'] as const).some(
        (field) =>
          input[field] !== undefined &&
          (input[field] ?? null) !== (existing[field] ?? null),
      ) ||
      (input.attributes !== undefined &&
        attributesKey(input.attributes.map((a) => [a.key, a.value])) !==
          attributesKey(
            existing.attributes.map((a) => [a.attributeKey, a.attributeValue]),
          ));

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextStatus = await reviewStatusAfterSellerEdit(
        tx,
        existing,
        contentChanged,
      );
      if (input.attributes !== undefined) {
        await tx.listingAttribute.deleteMany({
          where: { listingId },
        });
        if (input.attributes.length > 0) {
          await tx.listingAttribute.createMany({
            data: input.attributes.map((attr) => ({
              listingId,
              attributeKey: attr.key,
              attributeValue: attr.value,
            })),
          });
        }
      }

      return tx.listing.update({
        where: { id: listingId },
        data: {
          ...(nextStatus ? { status: nextStatus } : {}),
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.subcategoryId !== undefined
            ? { subcategoryId: input.subcategoryId }
            : {}),
          ...(input.locationId !== undefined
            ? { locationId: input.locationId }
            : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.price !== undefined
            ? { price: new Prisma.Decimal(input.price) }
            : {}),
          ...(input.condition !== undefined
            ? { condition: input.condition }
            : {}),
          ...(input.isNegotiable !== undefined
            ? { isNegotiable: input.isNegotiable }
            : {}),
          ...(input.province !== undefined ? { province: input.province } : {}),
          ...(input.district !== undefined ? { district: input.district } : {}),
          ...(input.area !== undefined ? { area: input.area } : {}),
          ...(input.contactPhone !== undefined
            ? { contactPhone: input.contactPhone }
            : {}),
          ...(input.whatsappPhone !== undefined
            ? { whatsappPhone: input.whatsappPhone }
            : {}),
          ...(input.sameAsContactWhatsapp !== undefined
            ? { sameAsContactWhatsapp: input.sameAsContactWhatsapp }
            : {}),
          ...(input.chatOnly !== undefined ? { chatOnly: input.chatOnly } : {}),
          ...(input.hidePhone !== undefined ? { hidePhone: input.hidePhone } : {}),
          ...(input.latitude !== undefined
            ? {
                latitude:
                  input.latitude !== null
                    ? new Prisma.Decimal(input.latitude)
                    : null,
              }
            : {}),
          ...(input.longitude !== undefined
            ? {
                longitude:
                  input.longitude !== null
                    ? new Prisma.Decimal(input.longitude)
                    : null,
              }
            : {}),
          ...(input.listingLanguage !== undefined
            ? { listingLanguage: input.listingLanguage }
            : {}),
          ...(input.titleUr !== undefined ? { titleUr: input.titleUr } : {}),
          ...(input.descriptionUr !== undefined
            ? { descriptionUr: input.descriptionUr }
            : {}),
          ...(input.videoDurationSeconds !== undefined
            ? { videoDurationSeconds: input.videoDurationSeconds }
            : {}),
          ...(input.announcementColor !== undefined
            ? { announcementColor: input.announcementColor }
            : {}),
        },
        include: listingInclude,
      });
    });

    return toListingDto(updated);
  }

  /**
   * Changes the status only while it is still [from], so it cannot undo what
   * an admin or the automatic check did at the same moment.
   */
  private async changeOwnStatus(
    listing: { id: string; sellerId: string; status: ListingStatus },
    status: ListingStatus,
    data: Prisma.ListingUpdateManyMutationInput,
    reason: string,
  ): Promise<ListingDto> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.listing.updateMany({
        where: { id: listing.id, status: listing.status },
        data: { ...data, status },
      });
      if (count === 0) {
        throw new AppError(409, 'This ad was just changed. Please try again');
      }
      await tx.moderationHistory.create({
        data: {
          moderatorId: listing.sellerId,
          targetType: 'LISTING',
          targetId: listing.id,
          previousStatus: listing.status,
          newStatus: status,
          reason,
        },
      });
    });
    return toListingDto(
      await this.prisma.listing.findUniqueOrThrow({
        where: { id: listing.id },
        include: listingInclude,
      }),
    );
  }

  /** Ends the ad for buyers. Its seller can activate it again. */
  async deactivateListing(
    listingId: string,
    actorUserId: string,
    reason: string,
  ) {
    const existing = await this.getOwnedListingOrThrow(listingId, actorUserId);
    const isPaused = existing.status === ListingStatus.PAUSED;
    if (isPaused && existing.pausedByAdmin) {
      throw new AppError(
        403,
        'An admin paused this ad. Please contact support',
      );
    }
    if (
      !isPaused &&
      existing.status !== ListingStatus.APPROVED &&
      existing.status !== ListingStatus.PENDING
    ) {
      throw new AppError(
        400,
        `Cannot deactivate a listing with status ${existing.status}`,
      );
    }
    return this.changeOwnStatus(
      existing,
      ListingStatus.DEACTIVATED,
      {
        pausedFrom: isPaused ? existing.pausedFrom : existing.status,
        pausedByAdmin: false,
        deactivationReason: reason,
      },
      `Seller deactivated the ad: ${reason}`,
    );
  }

  async resumeListing(listingId: string, actorUserId: string) {
    const existing = await this.getOwnedListingOrThrow(listingId, actorUserId);
    if (
      existing.status !== ListingStatus.PAUSED &&
      existing.status !== ListingStatus.DEACTIVATED &&
      existing.status !== ListingStatus.EXPIRED
    ) {
      throw new AppError(
        400,
        `Only PAUSED, DEACTIVATED or EXPIRED listings can be resumed (current: ${existing.status})`,
      );
    }
    if (existing.status === ListingStatus.PAUSED && existing.pausedByAdmin) {
      throw new AppError(
        403,
        'An admin paused this ad. Please contact support to resume it',
      );
    }

    const moderation = await this.getModerationConfig();
    const shouldRefreshExpiry =
      existing.status === ListingStatus.EXPIRED ||
      !existing.expiresAt ||
      existing.expiresAt <= new Date();
    // An ad that was live and has not changed needs no second review.
    const wasLive =
      (existing.status === ListingStatus.PAUSED ||
        existing.status === ListingStatus.DEACTIVATED) &&
      existing.pausedFrom === ListingStatus.APPROVED;
    return this.changeOwnStatus(
      existing,
      wasLive || moderation.autoApprove
        ? ListingStatus.APPROVED
        : ListingStatus.PENDING,
      {
        pausedFrom: null,
        deactivationReason: null,
        ...(shouldRefreshExpiry
          ? {
              expiresAt: new Date(
                Date.now() + moderation.defaultExpiryDays * 24 * 60 * 60 * 1000,
              ),
            }
          : {}),
      },
      'Seller resumed the ad',
    );
  }

  async markAsSold(listingId: string, actorUserId: string) {
    const existing = await this.getOwnedListingOrThrow(listingId, actorUserId);
    if (
      existing.status !== ListingStatus.APPROVED &&
      existing.status !== ListingStatus.PAUSED &&
      existing.status !== ListingStatus.DEACTIVATED &&
      existing.status !== ListingStatus.EXPIRED
    ) {
      throw new AppError(
        400,
        `Cannot mark listing with status ${existing.status} as SOLD`,
      );
    }
    return this.changeOwnStatus(
      existing,
      ListingStatus.SOLD,
      { pausedFrom: null, pausedByAdmin: false, isFeatured: false },
      'Seller marked the ad as sold',
    );
  }

  async deleteListing(listingId: string, actorUserId: string) {
    const existing = await this.getOwnedListingOrThrow(listingId, actorUserId);
    const { unlimitedAds } = await this.getUserAdQuota(actorUserId);
    await this.prisma.$transaction(async (tx) => {
      // Deleting an ad does not give the free ad back. An approved ad has
      // already used one up; an ad still waiting for its review has not.
      const usesFreeAd =
        !unlimitedAds &&
        (await countAdsAwaitingFirstReview(tx, actorUserId, listingId)) > 0;
      const { count } = await tx.listing.updateMany({
        where: { id: listingId, status: existing.status, deletedAt: null },
        data: { deletedAt: new Date(), status: ListingStatus.PAUSED },
      });
      if (count === 0) {
        throw new AppError(409, 'This ad was just changed. Please try again');
      }
      if (usesFreeAd) {
        await tx.user.update({
          where: { id: actorUserId },
          data: { freeAdsUsed: { increment: 1 } },
        });
      }
    });
  }
}
