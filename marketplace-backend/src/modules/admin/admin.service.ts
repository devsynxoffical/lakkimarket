import {
  ListingStatus,
  ListingVisibility,
  NotificationType,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
  PrismaClient,
  PromotionStatus,
  ReferralStatus,
  ReportStatus,
  RoleName,
  ShopApprovalStatus,
  ShopSubscriptionStatus,
  ShopVerificationStatus,
  UserStatus,
} from '@prisma/client';
import { CloudinaryProvider } from '../../config/cloudinary';
import {
  FirebaseAuthProvider,
  FirebaseMessagingProvider,
} from '../../config/firebase';
import { isAdminUser } from '../../utils/admin_user';
import { AppError } from '../../middleware/error_handler';
import {
  getMonetizationConfig,
  hasPaidActiveShopSubscription,
} from '../../utils/payment_receipt';
import {
  assertCanModerate,
  findAdsAwaitingFirstReview,
  wasListingApprovedBefore,
} from '../listings/listing_review';
import { NotificationService } from '../notifications/notification.service';
import {
  AdminCreateUserInput,
  AdminListingsQuery,
  AdminLogsQuery,
  AdminPaymentsQuery,
  AdminPromotionsQuery,
  AdminReferralsQuery,
  AdminReportsQuery,
  AdminReviewsQuery,
  AdminShopsQuery,
  AdminUpdateListingInput,
  AdminUpdatePromotionInput,
  AdminUpdateReferralInput,
  AdminUpdateShopSubscriptionInput,
  AdminUsersQuery,
  AdminVerificationsQuery,
  BroadcastNotificationInput,
  BulkModerateListingsInput,
  ModerateListingInput,
  ResolveReportInput,
  UpdateUserQuotaInput,
  UpdateUserRolesInput,
  UpdateUserStatusInput,
  VerifyPaymentInput,
} from './admin.validation';

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecordNotFound(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025'
  );
}

/** Extends the ad when it would expire before [until]. Never shortens it. */
async function keepListingUntil(
  tx: Prisma.TransactionClient,
  listingId: string,
  until: Date,
) {
  await tx.listing.updateMany({
    where: { id: listingId, expiresAt: { lt: until } },
    data: { expiresAt: until },
  });
}

export class AdminService {
  private readonly notifications: NotificationService;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly firebaseMessaging?: FirebaseMessagingProvider,
    private readonly cloudinary?: CloudinaryProvider,
    private readonly firebaseAuth?: FirebaseAuthProvider,
  ) {
    this.notifications = new NotificationService(prisma, firebaseMessaging);
  }

  async createUserByAdmin(
    actorAdminId: string,
    actorRoles: RoleName[],
    input: AdminCreateUserInput,
  ) {
    if (
      (input.role === RoleName.SUPER_ADMIN || input.role === RoleName.ADMIN) &&
      !actorRoles.includes(RoleName.SUPER_ADMIN)
    ) {
      throw new AppError(
        403,
        'Only a Super Admin can create Admin or Super Admin accounts',
      );
    }

    if (!this.firebaseAuth?.createOrUpdateUser) {
      throw new AppError(503, 'Firebase Admin SDK is not available');
    }

    const email = input.email.trim().toLowerCase();
    const fbUser = await this.firebaseAuth.createOrUpdateUser({
      email,
      password: input.password,
      displayName: input.name.trim(),
    });

    const isStaff = input.role !== RoleName.USER;
    const existingByUid = await this.prisma.user.findUnique({
      where: { firebaseUid: fbUser.uid },
    });
    const existingByEmail = await this.prisma.user.findUnique({
      where: { email },
    });

    let user;
    if (existingByUid) {
      user = await this.prisma.user.update({
        where: { id: existingByUid.id },
        data: {
          name: input.name.trim(),
          email,
          phone: input.phone ?? existingByUid.phone,
          isVerified: input.isVerified ?? isStaff,
          status: UserStatus.ACTIVE,
        },
      });
    } else if (existingByEmail) {
      user = await this.prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          firebaseUid: fbUser.uid,
          name: input.name.trim(),
          phone: input.phone ?? existingByEmail.phone,
          isVerified: input.isVerified ?? isStaff,
          status: UserStatus.ACTIVE,
        },
      });
    } else {
      user = await this.prisma.user.create({
        data: {
          firebaseUid: fbUser.uid,
          name: input.name.trim(),
          email,
          phone: input.phone ?? null,
          isVerified: input.isVerified ?? isStaff,
          emailVerified: true,
          status: UserStatus.ACTIVE,
        },
      });
    }

    const roleRecord = await this.prisma.role.upsert({
      where: { name: input.role },
      update: {},
      create: { name: input.role, description: `${input.role} role` },
    });

    await this.prisma.userRole.upsert({
      where: {
        userId_roleId: { userId: user.id, roleId: roleRecord.id },
      },
      update: {},
      create: { userId: user.id, roleId: roleRecord.id },
    });

    await this.prisma.adminLog.create({
      data: {
        adminId: actorAdminId,
        action: 'ADMIN_CREATE_USER',
        targetType: 'USER',
        targetId: user.id,
        metadata: { email, role: input.role },
      },
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      isVerified: user.isVerified,
      roles: [input.role],
    };
  }

  async getDashboardStats() {
    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const safeCount = async (fn?: () => Promise<number>): Promise<number> => {
      if (!fn) return 0;
      try {
        return await fn();
      } catch {
        return 0;
      }
    };

    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      blockedUsers,
      verifiedUsers,
      totalListings,
      pendingListings,
      pendingPaymentListings,
      approvedListings,
      rejectedListings,
      soldListings,
      expiredListings,
      featuredListings,
      openListingReports,
      openUserReports,
      openShopReports,
      openSupportMessages,
      pendingPayments,
      verifiedPaymentsCount,
      totalShops,
      pendingShops,
      approvedShops,
      activeShops,
      expiringSoonShops,
      pendingShopKyc,
      pendingUserKyc,
      activePromotions,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      safeCount(() =>
        this.prisma.user.count({
          where: { deletedAt: null, status: UserStatus.ACTIVE },
        }),
      ),
      safeCount(() =>
        this.prisma.user.count({
          where: { deletedAt: null, status: UserStatus.SUSPENDED },
        }),
      ),
      safeCount(() =>
        this.prisma.user.count({
          where: { deletedAt: null, status: UserStatus.BLOCKED },
        }),
      ),
      safeCount(() =>
        this.prisma.user.count({
          where: { deletedAt: null, isVerified: true },
        }),
      ),
      this.prisma.listing.count({ where: { deletedAt: null } }),
      this.prisma.listing.count({
        where: { deletedAt: null, status: ListingStatus.PENDING },
      }),
      safeCount(() =>
        this.prisma.listing.count({
          where: { deletedAt: null, status: ListingStatus.PENDING_PAYMENT },
        }),
      ),
      this.prisma.listing.count({
        where: { deletedAt: null, status: ListingStatus.APPROVED },
      }),
      safeCount(() =>
        this.prisma.listing.count({
          where: { deletedAt: null, status: ListingStatus.REJECTED },
        }),
      ),
      safeCount(() =>
        this.prisma.listing.count({
          where: { deletedAt: null, status: ListingStatus.SOLD },
        }),
      ),
      safeCount(() =>
        this.prisma.listing.count({
          where: { deletedAt: null, status: ListingStatus.EXPIRED },
        }),
      ),
      safeCount(() =>
        this.prisma.listing.count({
          where: { deletedAt: null, isFeatured: true },
        }),
      ),
      this.prisma.listingReport.count({
        where: { status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] } },
      }),
      this.prisma.userReport.count({
        where: { status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] } },
      }),
      safeCount(
        this.prisma.shopReport && typeof this.prisma.shopReport.count === 'function'
          ? () =>
              this.prisma.shopReport.count({
                where: {
                  status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] },
                },
              })
          : undefined,
      ),
      safeCount(() =>
        this.prisma.supportMessage.count({
          where: { status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] } },
        }),
      ),
      this.prisma.payment.count({ where: { status: PaymentStatus.PENDING } }),
      safeCount(() =>
        this.prisma.payment.count({ where: { status: PaymentStatus.VERIFIED } }),
      ),
      safeCount(
        this.prisma.shop && typeof this.prisma.shop.count === 'function'
          ? () => this.prisma.shop.count()
          : undefined,
      ),
      safeCount(
        this.prisma.shop && typeof this.prisma.shop.count === 'function'
          ? () =>
              this.prisma.shop.count({
                where: { approvalStatus: ShopApprovalStatus.PENDING },
              })
          : undefined,
      ),
      safeCount(
        this.prisma.shop && typeof this.prisma.shop.count === 'function'
          ? () =>
              this.prisma.shop.count({
                where: { approvalStatus: ShopApprovalStatus.APPROVED },
              })
          : undefined,
      ),
      safeCount(
        this.prisma.shop && typeof this.prisma.shop.count === 'function'
          ? () =>
              this.prisma.shop.count({
                where: {
                  approvalStatus: ShopApprovalStatus.APPROVED,
                  subscriptionStatus: ShopSubscriptionStatus.ACTIVE,
                  isTemporarilyDeactivated: false,
                },
              })
          : undefined,
      ),
      safeCount(
        this.prisma.shop && typeof this.prisma.shop.count === 'function'
          ? () =>
              this.prisma.shop.count({
                where: {
                  subscriptionStatus: ShopSubscriptionStatus.ACTIVE,
                  subscriptionExpiresAt: { gt: now, lte: sevenDaysFromNow },
                },
              })
          : undefined,
      ),
      safeCount(
        this.prisma.shopVerification &&
          typeof this.prisma.shopVerification.count === 'function'
          ? () =>
              this.prisma.shopVerification.count({
                where: { status: ShopVerificationStatus.PENDING },
              })
          : undefined,
      ),
      safeCount(
        this.prisma.userVerification &&
          typeof this.prisma.userVerification.count === 'function'
          ? () =>
              this.prisma.userVerification.count({
                where: { status: ShopVerificationStatus.PENDING },
              })
          : undefined,
      ),
      safeCount(
        this.prisma.listingPromotion &&
          typeof this.prisma.listingPromotion.count === 'function'
          ? () =>
              this.prisma.listingPromotion.count({
                where: { status: PromotionStatus.ACTIVE },
              })
          : undefined,
      ),
    ]);

    let totalVerifiedRevenuePkr = 0;
    if (typeof this.prisma.payment.aggregate === 'function') {
      try {
        const rev = await this.prisma.payment.aggregate({
          where: { status: PaymentStatus.VERIFIED },
          _sum: { amount: true },
        });
        totalVerifiedRevenuePkr = Number(rev._sum.amount ?? 0);
      } catch {
        totalVerifiedRevenuePkr = 0;
      }
    }

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        suspended: suspendedUsers,
        blocked: blockedUsers,
        verified: verifiedUsers,
      },
      listings: {
        total: totalListings,
        pending: pendingListings,
        pendingPayment: pendingPaymentListings,
        approved: approvedListings,
        rejected: rejectedListings,
        sold: soldListings,
        expired: expiredListings,
        featured: featuredListings,
      },
      shops: {
        total: totalShops,
        pending: pendingShops,
        approved: approvedShops,
        active: activeShops,
        expiringSoon: expiringSoonShops,
      },
      verifications: {
        pendingShops: pendingShopKyc,
        pendingUsers: pendingUserKyc,
        totalPending: pendingShopKyc + pendingUserKyc,
      },
      reports: {
        openListingReports,
        openUserReports,
        openShopReports,
        openSupportMessages,
      },
      payments: {
        pending: pendingPayments,
        verified: verifiedPaymentsCount,
        totalVerifiedRevenuePkr,
      },
      promotions: {
        active: activePromotions,
      },
    };
  }

  async listListings(query: AdminListingsQuery) {
    const where: Prisma.ListingWhereInput = {
      ...(query.deleted === 'include'
        ? {}
        : { deletedAt: query.deleted === 'only' ? { not: null } : null }),
      ...(query.status === ListingStatus.DEACTIVATED
        ? // An expired ad is deactivated too.
          {
            status: { in: [ListingStatus.DEACTIVATED, ListingStatus.EXPIRED] },
          }
        : query.status
          ? { status: query.status }
          : {}),
      ...(query.visibility ? { visibility: query.visibility } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.sellerId ? { sellerId: query.sellerId } : {}),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.isFeatured !== undefined ? { isFeatured: query.isFeatured } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          seller: { select: { id: true, name: true, email: true } },
          category: { select: { id: true, name: true, slug: true } },
          images: {
            orderBy: [{ isMain: 'desc' }, { sortOrder: 'asc' }],
            take: 4,
            select: { id: true, url: true, isMain: true, sortOrder: true },
          },
        },
      }),
      this.prisma.listing.count({ where }),
    ]);

    // When each ad got its current status, such as when it was sold.
    const changes = query.sellerId
      ? await this.prisma.moderationHistory.findMany({
          where: { targetType: 'LISTING', targetId: { in: items.map((l) => l.id) } },
          orderBy: { createdAt: 'desc' },
          select: { targetId: true, newStatus: true, createdAt: true },
        })
      : [];

    return {
      items: items.map((l) => ({
        ...l,
        price: Number(l.price),
        statusChangedAt:
          l.deletedAt ??
          (l.status === ListingStatus.EXPIRED
            ? l.expiresAt
            : (changes.find((c) => c.targetId === l.id && c.newStatus === l.status)
                ?.createdAt ?? null)),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getListingDetail(listingId: string) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: {
        seller: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            isVerified: true,
          },
        },
        shop: { select: { id: true, name: true, city: true } },
        category: { select: { id: true, name: true, slug: true } },
        subcategory: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        attributes: true,
        reports: {
          orderBy: { createdAt: 'desc' },
          include: { reporter: { select: { id: true, name: true } } },
        },
      },
    });
    // A deleted ad can still be looked at from its seller's profile.
    if (!listing) throw new AppError(404, 'Listing not found');

    const moderationHistory = await this.prisma.moderationHistory.findMany({
      where: { targetType: 'LISTING', targetId: listingId },
      orderBy: { createdAt: 'desc' },
      include: { moderator: { select: { id: true, name: true, email: true } } },
    });

    return {
      ...listing,
      price: Number(listing.price),
      moderationHistory,
    };
  }

  async adminUpdateListing(
    listingId: string,
    adminId: string,
    input: AdminUpdateListingInput,
  ) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.listing.findUnique({
        where: { id: listingId },
        select: { id: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new AppError(404, 'Listing not found');
      }

      const updated = await tx.listing.update({
        where: { id: listingId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.price !== undefined
            ? { price: new Prisma.Decimal(input.price) }
            : {}),
          ...(input.isFeatured !== undefined
            ? { isFeatured: input.isFeatured }
            : {}),
          ...(input.expiresAt !== undefined
            ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null }
            : {}),
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
        },
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'LISTING_ADMIN_UPDATED',
          targetType: 'LISTING',
          targetId: listingId,
          metadata: input as Prisma.InputJsonValue,
        },
      });

      return { ...updated, price: Number(updated.price) };
    });
  }

  async adminDeleteListing(listingId: string, adminId: string) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.listing.findUnique({
        where: { id: listingId },
        select: { id: true, title: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new AppError(404, 'Listing not found');
      }

      await tx.listing.update({
        where: { id: listingId },
        data: { deletedAt: new Date(), status: ListingStatus.PAUSED },
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'LISTING_ADMIN_DELETED',
          targetType: 'LISTING',
          targetId: listingId,
          metadata: { title: existing.title } as Prisma.InputJsonValue,
        },
      });

      return { deleted: true, listingId };
    });
  }

  async adminDeleteListingImage(
    listingId: string,
    imageId: string,
    adminId: string,
  ) {
    if (!uuidRegex.test(listingId) || !uuidRegex.test(imageId)) {
      throw new AppError(400, 'Invalid listing or image ID');
    }

    const image = await this.prisma.listingImage.findFirst({
      where: { id: imageId, listingId },
    });
    if (!image) throw new AppError(404, 'Listing image not found');

    await this.prisma.listingImage.delete({ where: { id: imageId } });

    if (image.publicId && this.cloudinary?.isConfigured()) {
      await this.cloudinary.deleteImage(image.publicId).catch(() => {});
    }

    await this.prisma.adminLog.create({
      data: {
        adminId,
        action: 'LISTING_IMAGE_ADMIN_DELETED',
        targetType: 'LISTING',
        targetId: listingId,
        metadata: { imageId } as Prisma.InputJsonValue,
      },
    });

    return { deleted: true, imageId };
  }

  async adminDeleteListingVideo(listingId: string, adminId: string) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, videoPublicId: true, deletedAt: true },
    });
    if (!listing || listing.deletedAt !== null) {
      throw new AppError(404, 'Listing not found');
    }

    await this.prisma.listing.update({
      where: { id: listingId },
      data: { videoUrl: null, videoPublicId: null, videoDurationSeconds: null },
    });

    if (listing.videoPublicId && this.cloudinary?.isConfigured() && this.cloudinary.deleteVideo) {
      await this.cloudinary.deleteVideo(listing.videoPublicId).catch(() => {});
    }

    await this.prisma.adminLog.create({
      data: {
        adminId,
        action: 'LISTING_VIDEO_ADMIN_DELETED',
        targetType: 'LISTING',
        targetId: listingId,
      },
    });

    return { deleted: true, listingId };
  }

  async bulkModerateListings(
    moderatorId: string,
    input: BulkModerateListingsInput,
  ) {
    const results: Array<{ listingId: string; status: string; error?: string }> =
      [];
    for (const listingId of input.listingIds) {
      try {
        await this.moderateListing(listingId, moderatorId, {
          status: input.status,
          reason: input.reason,
        });
        results.push({ listingId, status: 'OK' });
      } catch (err) {
        results.push({
          listingId,
          status: 'FAILED',
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }
    return {
      processed: results.length,
      succeeded: results.filter((r) => r.status === 'OK').length,
      failed: results.filter((r) => r.status === 'FAILED').length,
      results,
    };
  }

  /**
   * Decision of the automatic check. Returns false and changes nothing when
   * the ad is no longer the version that was checked.
   */
  async autoModerateListing(
    checked: { id: string; status: ListingStatus; updatedAt: Date },
    status: typeof ListingStatus.APPROVED | typeof ListingStatus.REJECTED,
    reason: string,
  ): Promise<boolean> {
    try {
      await this.moderateListing(
        checked.id,
        null,
        { status, reason: reason.slice(0, 500) },
        checked,
      );
      return true;
    } catch (err) {
      if (isRecordNotFound(err)) return false;
      throw err;
    }
  }

  /** [moderatorId] is null for the automatic check. */
  async moderateListing(
    listingId: string,
    moderatorId: string | null,
    input: ModerateListingInput,
    checked?: { status: ListingStatus; updatedAt: Date },
  ) {
    try {
      return await this.applyModeration(listingId, moderatorId, input, checked);
    } catch (err) {
      if (moderatorId && isRecordNotFound(err)) {
        throw new AppError(409, 'This ad was just changed. Please try again');
      }
      throw err;
    }
  }

  private async applyModeration(
    listingId: string,
    moderatorId: string | null,
    input: ModerateListingInput,
    checked?: { status: ListingStatus; updatedAt: Date },
  ) {
    if (!uuidRegex.test(listingId)) {
      throw new AppError(400, 'Invalid listing ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.listing.findUnique({
        where: { id: listingId },
        select: {
          id: true,
          sellerId: true,
          title: true,
          status: true,
          visibility: true,
          deletedAt: true,
          autoReviewNote: true,
          pausedFrom: true,
          pausedByAdmin: true,
        },
      });

      if (!existing || existing.deletedAt !== null) {
        throw new AppError(404, 'Listing not found');
      }
      assertCanModerate(existing, input.status);

      const updated = await tx.listing.update({
        where: {
          id: listingId,
          // Fails when someone else changed the ad in the meantime.
          status: checked?.status ?? existing.status,
          ...(checked ? { updatedAt: checked.updatedAt } : {}),
        },
        data: {
          status: input.status,
          // Shows admins why an ad was rejected without them.
          autoReviewNote:
            !moderatorId && input.status === ListingStatus.REJECTED
              ? (input.reason ?? null)
              : null,
          pausedByAdmin: input.status === ListingStatus.PAUSED,
          pausedFrom:
            input.status === ListingStatus.PAUSED ? existing.status : null,
        },
      });

      if (
        input.status === ListingStatus.APPROVED &&
        existing.status !== ListingStatus.APPROVED &&
        existing.visibility === ListingVisibility.MARKETPLACE
      ) {
        const shop =
          tx.shop && typeof tx.shop.findUnique === 'function'
            ? await tx.shop.findUnique({
                where: { ownerId: existing.sellerId },
              })
            : null;
        const hasPaidShop = shop ? hasPaidActiveShopSubscription(shop) : false;
        // Re-approving an edited ad must not use up another free ad.
        if (
          !hasPaidShop &&
          !(await isAdminUser(tx, existing.sellerId)) &&
          !(await wasListingApprovedBefore(tx, listingId))
        ) {
          await tx.user.update({
            where: { id: existing.sellerId },
            data: { freeAdsUsed: { increment: 1 } },
          });
        }
      }

      await tx.moderationHistory.create({
        data: {
          moderatorId: moderatorId ?? existing.sellerId,
          targetType: 'LISTING',
          targetId: listingId,
          previousStatus: existing.status,
          newStatus: input.status,
          reason: input.reason ?? null,
        },
      });

      if (moderatorId) {
        await tx.adminLog.create({
          data: {
            adminId: moderatorId,
            action: 'LISTING_MODERATED',
            targetType: 'LISTING',
            targetId: listingId,
            metadata: {
              previousStatus: existing.status,
              newStatus: input.status,
              reason: input.reason ?? null,
            } as Prisma.InputJsonValue,
          },
        });
      }

      const reason = input.reason ? ` Reason: ${input.reason}` : '';
      const notice =
        input.status === ListingStatus.APPROVED
          ? {
              type: NotificationType.LISTING_APPROVED,
              title: 'Listing Approved',
              body: `Your listing "${existing.title}" is now live.`,
            }
          : input.status === ListingStatus.REJECTED
            ? {
                type: NotificationType.LISTING_REJECTED,
                title: 'Listing Rejected',
                body: `Your listing "${existing.title}" was rejected.${reason}`,
              }
            : input.status === ListingStatus.PAUSED
              ? {
                  type: NotificationType.LISTING_REJECTED,
                  title: 'Listing Paused',
                  body: `Your listing "${existing.title}" was paused by an admin.${reason}`,
                }
              : null;
      if (notice) {
        await tx.notification.create({
          data: { userId: existing.sellerId, ...notice, data: { listingId } },
        });
      }

      return { ...updated, price: Number(updated.price) };
    });
  }

  async listUsers(query: AdminUsersQuery) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.isVerified !== undefined ? { isVerified: query.isVerified } : {}),
      ...(query.role
        ? { roles: { some: { role: { name: query.role } } } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { phone: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          roles: { include: { role: { select: { name: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    const adQuotas = await this.adQuotasOf(items);

    return {
      items: items.map((u) => ({
        id: u.id,
        firebaseUid: u.firebaseUid,
        name: u.name,
        email: u.email,
        phone: u.phone,
        status: u.status,
        isVerified: u.isVerified,
        verificationStatus: u.verificationStatus,
        freeAdsUsed: u.freeAdsUsed,
        freeAdsBonus: u.freeAdsBonus,
        adQuota: adQuotas.get(u.id),
        isProtected: this.isProtectedSuperAdmin(u),
        roles: u.roles.map((r) => r.role.name),
        createdAt: u.createdAt.toISOString(),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  /** Free ads per user, counted the way posting a new ad counts them. */
  private async adQuotasOf(
    users: Array<{
      id: string;
      freeAdsUsed: number;
      freeAdsBonus: number;
      roles: Array<{ role: { name: RoleName } }>;
    }>,
  ) {
    const ids = users.map((u) => u.id);
    const [{ freeAdsQuota }, shops, waitingAds] = await Promise.all([
      getMonetizationConfig(this.prisma),
      this.prisma.shop.findMany({ where: { ownerId: { in: ids } } }),
      findAdsAwaitingFirstReview(this.prisma, { sellerId: { in: ids } }),
    ]);
    const paidShopOwners = new Set(
      shops.filter((s) => hasPaidActiveShopSubscription(s)).map((s) => s.ownerId),
    );
    return new Map(
      users.map((u) => {
        const isAdmin = u.roles.some(
          ({ role }) =>
            role.name === RoleName.ADMIN || role.name === RoleName.SUPER_ADMIN,
        );
        const waiting = waitingAds.filter((l) => l.sellerId === u.id).length;
        return [
          u.id,
          {
            limit: freeAdsQuota + u.freeAdsBonus,
            used: u.freeAdsUsed + waiting,
            waiting,
            unlimitedBecause: isAdmin
              ? ('ADMIN' as const)
              : paidShopOwners.has(u.id)
                ? ('SHOP' as const)
                : null,
          },
        ];
      }),
    );
  }

  async getUserDetail(userId: string) {
    if (!uuidRegex.test(userId)) {
      throw new AppError(400, 'Invalid user ID');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: { include: { role: { select: { name: true } } } },
        shop: {
          select: {
            id: true,
            name: true,
            approvalStatus: true,
            subscriptionStatus: true,
          },
        },
        addresses: { include: { location: true }, orderBy: { isDefault: 'desc' } },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            purpose: true,
            amount: true,
            status: true,
            referenceCode: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            listings: true,
            payments: true,
            reviewsReceived: true,
            referralsSent: true,
            userReportsReceived: true,
          },
        },
      },
    });
    if (!user) throw new AppError(404, 'User not found');

    const [byStatus, deletedAds, contacts, rating, accountHistory] =
      await Promise.all([
        this.prisma.listing.groupBy({
          by: ['status'],
          where: { sellerId: userId, deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.listing.count({
          where: { sellerId: userId, deletedAt: { not: null } },
        }),
        this.prisma.listing.findMany({
          where: { sellerId: userId },
          orderBy: { createdAt: 'desc' },
          select: { contactPhone: true, whatsappPhone: true },
        }),
        this.prisma.review.aggregate({
          where: { revieweeId: userId },
          _avg: { rating: true },
        }),
        this.prisma.adminLog.findMany({
          where: { targetType: 'USER', targetId: userId },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            action: true,
            metadata: true,
            createdAt: true,
            admin: { select: { name: true } },
          },
        }),
      ]);
    const countOf = (...statuses: ListingStatus[]) =>
      byStatus
        .filter((g) => statuses.includes(g.status))
        .reduce((sum, g) => sum + g._count._all, 0);

    return {
      id: user.id,
      firebaseUid: user.firebaseUid,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      status: user.status,
      isVerified: user.isVerified,
      verificationStatus: user.verificationStatus,
      verificationRejectionReason: user.verificationRejectionReason,
      emailVerified: user.emailVerified,
      referralCode: user.referralCode,
      freeAdsUsed: user.freeAdsUsed,
      freeAdsBonus: user.freeAdsBonus,
      adQuota: (await this.adQuotasOf([user])).get(user.id),
      roles: user.roles.map((r) => r.role.name),
      isProtected: this.isProtectedSuperAdmin(user),
      shop: user.shop,
      counts: user._count,
      ads: {
        posted: user._count.listings,
        live: countOf(ListingStatus.APPROVED),
        pending: countOf(ListingStatus.PENDING, ListingStatus.PENDING_PAYMENT),
        sold: countOf(ListingStatus.SOLD),
        // An expired ad is deactivated too.
        deactivated: countOf(ListingStatus.DEACTIVATED, ListingStatus.EXPIRED),
        paused: countOf(ListingStatus.PAUSED),
        rejected: countOf(ListingStatus.REJECTED),
        deleted: deletedAds,
      },
      // Many users give a number only in their ads.
      adPhones: [
        ...new Set(contacts.flatMap((c) => [c.contactPhone, c.whatsappPhone])),
      ].filter((p): p is string => Boolean(p)),
      addresses: user.addresses.map((a) =>
        [a.street, a.location?.area, a.location?.district, a.location?.province]
          .filter(Boolean)
          .join(', '),
      ).filter(Boolean),
      rating: rating._avg.rating,
      payments: user.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
      accountHistory: accountHistory.map((h) => ({
        id: h.id,
        action: h.action,
        metadata: h.metadata,
        createdAt: h.createdAt,
        adminName: h.admin.name,
      })),
      createdAt: user.createdAt.toISOString(),
      deletedAt: user.deletedAt ? user.deletedAt.toISOString() : null,
    };
  }

  async updateUserQuota(
    targetUserId: string,
    actorId: string,
    input: UpdateUserQuotaInput,
  ) {
    if (!uuidRegex.test(targetUserId)) {
      throw new AppError(400, 'Invalid user ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          deletedAt: true,
          freeAdsBonus: true,
          freeAdsUsed: true,
          isVerified: true,
        },
      });
      if (!target || target.deletedAt !== null) {
        throw new AppError(404, 'User not found');
      }

      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: {
          ...(input.freeAdsBonus !== undefined
            ? { freeAdsBonus: input.freeAdsBonus }
            : {}),
          ...(input.freeAdsUsed !== undefined
            ? { freeAdsUsed: input.freeAdsUsed }
            : {}),
          ...(input.isVerified !== undefined
            ? {
                isVerified: input.isVerified,
                verificationStatus: input.isVerified
                  ? ShopVerificationStatus.VERIFIED
                  : ShopVerificationStatus.NOT_SUBMITTED,
              }
            : {}),
        },
      });

      await tx.adminLog.create({
        data: {
          adminId: actorId,
          action: 'USER_QUOTA_UPDATED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: {
            previous: {
              freeAdsBonus: target.freeAdsBonus,
              freeAdsUsed: target.freeAdsUsed,
              isVerified: target.isVerified,
            },
            next: input,
          } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  private isProtectedSuperAdmin(
    target: { email?: string | null; firebaseUid?: string | null },
  ): boolean {
    const seedEmails = (process.env.SEED_SUPER_ADMIN_EMAIL ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const seedUids = (process.env.SEED_SUPER_ADMIN_UID ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (target.email && seedEmails.includes(target.email.toLowerCase())) {
      return true;
    }
    if (target.firebaseUid && seedUids.includes(target.firebaseUid)) {
      return true;
    }
    return false;
  }

  async adminDeleteUser(
    targetUserId: string,
    actorId: string,
    actorRoles: RoleName[],
  ) {
    if (!uuidRegex.test(targetUserId)) {
      throw new AppError(400, 'Invalid user ID');
    }
    if (targetUserId === actorId) {
      throw new AppError(400, 'You cannot delete your own admin account');
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        include: { roles: { include: { role: { select: { name: true } } } } },
      });
      if (!target || target.deletedAt !== null) {
        throw new AppError(404, 'User not found');
      }
      const targetRoles = target.roles.map((r) => r.role.name);
      if (this.isProtectedSuperAdmin(target)) {
        throw new AppError(
          403,
          'Forbidden: Root Super Admin accounts cannot be deleted',
        );
      }
      if (
        (targetRoles.includes(RoleName.SUPER_ADMIN) ||
          targetRoles.includes(RoleName.ADMIN)) &&
        !actorRoles.includes(RoleName.SUPER_ADMIN)
      ) {
        throw new AppError(
          403,
          'Forbidden: only SUPER_ADMIN can delete an ADMIN or SUPER_ADMIN account',
        );
      }

      const now = new Date();
      await tx.user.update({
        where: { id: targetUserId },
        data: { status: UserStatus.DELETED, deletedAt: now },
      });
      await tx.listing.updateMany({
        where: {
          sellerId: targetUserId,
          status: { in: [ListingStatus.PENDING, ListingStatus.APPROVED] },
        },
        data: { status: ListingStatus.PAUSED },
      });
      if (tx.shop && typeof tx.shop.updateMany === 'function') {
        await tx.shop.updateMany({
          where: { ownerId: targetUserId },
          data: {
            isTemporarilyDeactivated: true,
            subscriptionStatus: ShopSubscriptionStatus.SUSPENDED,
            deactivatedAt: now,
          },
        });
      }
      await tx.adminLog.create({
        data: {
          adminId: actorId,
          action: 'USER_ADMIN_DELETED',
          targetType: 'USER',
          targetId: targetUserId,
        },
      });

      return { deleted: true, userId: targetUserId };
    });
  }

  async updateUserStatus(
    targetUserId: string,
    actorId: string,
    actorRoles: RoleName[],
    input: UpdateUserStatusInput,
  ) {
    if (!uuidRegex.test(targetUserId)) {
      throw new AppError(400, 'Invalid user ID');
    }
    if (targetUserId === actorId) {
      throw new AppError(400, 'You cannot change your own account status');
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        include: { roles: { include: { role: { select: { name: true } } } } },
      });
      if (!target || target.deletedAt !== null) {
        throw new AppError(404, 'User not found');
      }

      const targetRoles = target.roles.map((r) => r.role.name);
      if (
        this.isProtectedSuperAdmin(target) &&
        input.status !== UserStatus.ACTIVE
      ) {
        throw new AppError(
          403,
          'Forbidden: Root Super Admin accounts cannot be suspended or blocked',
        );
      }
      if (
        (targetRoles.includes(RoleName.SUPER_ADMIN) ||
          targetRoles.includes(RoleName.ADMIN)) &&
        !actorRoles.includes(RoleName.SUPER_ADMIN)
      ) {
        throw new AppError(
          403,
          'Forbidden: only SUPER_ADMIN can modify an ADMIN or SUPER_ADMIN account',
        );
      }

      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { status: input.status },
      });

      await tx.adminLog.create({
        data: {
          adminId: actorId,
          action: 'USER_STATUS_UPDATED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: {
            previousStatus: target.status,
            newStatus: input.status,
            reason: input.reason ?? null,
          } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async updateUserRoles(
    targetUserId: string,
    actorId: string,
    input: UpdateUserRolesInput,
  ) {
    if (!uuidRegex.test(targetUserId)) {
      throw new AppError(400, 'Invalid user ID');
    }

    const uniqueRoles = Array.from(new Set(input.roles));
    if (
      targetUserId === actorId &&
      !uniqueRoles.includes(RoleName.SUPER_ADMIN)
    ) {
      throw new AppError(
        400,
        'SUPER_ADMIN cannot remove their own SUPER_ADMIN role',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        include: { roles: { include: { role: { select: { name: true } } } } },
      });
      if (!target || target.deletedAt !== null) {
        throw new AppError(404, 'User not found');
      }

      if (
        this.isProtectedSuperAdmin(target) &&
        !uniqueRoles.includes(RoleName.SUPER_ADMIN)
      ) {
        throw new AppError(
          403,
          'Forbidden: Root Super Admin role cannot be removed',
        );
      }

      await tx.userRole.deleteMany({ where: { userId: targetUserId } });

      for (const roleName of uniqueRoles) {
        const role = await tx.role.upsert({
          where: { name: roleName },
          update: {},
          create: { name: roleName },
        });
        await tx.userRole.create({
          data: { userId: targetUserId, roleId: role.id },
        });
      }

      await tx.adminLog.create({
        data: {
          adminId: actorId,
          action: 'USER_ROLES_UPDATED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: { roles: uniqueRoles } as Prisma.InputJsonValue,
        },
      });

      return { userId: targetUserId, roles: uniqueRoles };
    });
  }

  async listShops(query: AdminShopsQuery) {
    const where: Prisma.ShopWhereInput = {
      ...(query.approvalStatus ? { approvalStatus: query.approvalStatus } : {}),
      ...(query.subscriptionStatus
        ? { subscriptionStatus: query.subscriptionStatus }
        : {}),
      ...(query.verificationStatus
        ? { verificationStatus: query.verificationStatus }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { city: { contains: query.q, mode: 'insensitive' } },
              { category: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.shop.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          owner: { select: { id: true, name: true, email: true, phone: true } },
          _count: {
            select: {
              // Deleted ads are not listed, so they do not count.
              listings: { where: { deletedAt: null } },
              followers: true,
              reports: true,
            },
          },
        },
      }),
      this.prisma.shop.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getShopDetail(shopId: string) {
    if (!uuidRegex.test(shopId)) {
      throw new AppError(400, 'Invalid shop ID');
    }

    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isVerified: true,
          },
        },
        subscriptions: { orderBy: { createdAt: 'desc' }, take: 10 },
        payments: { orderBy: { createdAt: 'desc' }, take: 10 },
        _count: {
            select: {
              // Deleted ads are not listed, so they do not count.
              listings: { where: { deletedAt: null } },
              followers: true,
              reports: true,
            },
          },
      },
    });
    if (!shop) throw new AppError(404, 'Shop not found');

    return {
      ...shop,
      payments: shop.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
      subscriptions: shop.subscriptions.map((s) => ({
        ...s,
        amount: Number(s.amount),
      })),
    };
  }

  async updateShopSubscription(
    shopId: string,
    adminId: string,
    input: AdminUpdateShopSubscriptionInput,
  ) {
    if (!uuidRegex.test(shopId)) {
      throw new AppError(400, 'Invalid shop ID');
    }

    const config = await getMonetizationConfig(this.prisma);
    const days = input.durationDays ?? config.shopSubscriptionDurationDays;

    const updated = await this.prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findUnique({ where: { id: shopId } });
      if (!shop) throw new AppError(404, 'Shop not found');

      const now = new Date();
      let data: Prisma.ShopUpdateInput = {};

      if (input.action === 'ACTIVATE' || input.action === 'EXTEND') {
        const base =
          input.action === 'EXTEND' &&
          shop.subscriptionExpiresAt &&
          shop.subscriptionExpiresAt.getTime() > now.getTime()
            ? shop.subscriptionExpiresAt.getTime()
            : now.getTime();
        const nextExpiry = new Date(base + days * 24 * 60 * 60 * 1000);
        data = {
          approvalStatus: ShopApprovalStatus.APPROVED,
          subscriptionStatus: ShopSubscriptionStatus.ACTIVE,
          subscriptionStartedAt: shop.subscriptionStartedAt ?? now,
          subscriptionExpiresAt: nextExpiry,
          isTemporarilyDeactivated: false,
          deactivatedAt: null,
          reminder7DaySentFor: null,
          reminder1DaySentFor: null,
          expiredNoticeSentFor: null,
        };
      } else if (input.action === 'SUSPEND') {
        data = {
          subscriptionStatus: ShopSubscriptionStatus.SUSPENDED,
          isTemporarilyDeactivated: true,
          deactivatedAt: now,
          rejectionReason: input.reason ?? shop.rejectionReason,
        };
      } else if (input.action === 'DEACTIVATE') {
        data = {
          isTemporarilyDeactivated: true,
          deactivatedAt: now,
        };
      } else if (input.action === 'REACTIVATE') {
        data = {
          subscriptionStatus: ShopSubscriptionStatus.ACTIVE,
          isTemporarilyDeactivated: false,
          deactivatedAt: null,
        };
      }

      const nextShop = await tx.shop.update({ where: { id: shopId }, data });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'SHOP_SUBSCRIPTION_ADMIN_UPDATED',
          targetType: 'SHOP',
          targetId: shopId,
          metadata: {
            action: input.action,
            durationDays: days,
            reason: input.reason ?? null,
          } as Prisma.InputJsonValue,
        },
      });

      return nextShop;
    });

    await this.notifications.createAndDispatch({
      userId: updated.ownerId,
      type: NotificationType.ACCOUNT,
      title: 'Shop Subscription Updated',
      body: `An administrator updated your shop "${updated.name}" (${input.action}).`,
      data: { shopId: updated.id, action: input.action },
    });

    return updated;
  }

  async listShopVerifications(query: AdminVerificationsQuery) {
    const where: Prisma.ShopVerificationWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.shopVerification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          shop: {
            select: {
              id: true,
              name: true,
              city: true,
              category: true,
              owner: { select: { id: true, name: true, email: true, phone: true } },
            },
          },
        },
      }),
      this.prisma.shopVerification.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async listUserVerifications(query: AdminVerificationsQuery) {
    const where: Prisma.UserVerificationWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.userVerification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              isVerified: true,
            },
          },
        },
      }),
      this.prisma.userVerification.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async listListingReports(query: AdminReportsQuery) {
    const where: Prisma.ListingReportWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.listingReport.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          reporter: { select: { id: true, name: true } },
          listing: {
            select: {
              id: true,
              title: true,
              status: true,
              deletedAt: true,
              seller: { select: { id: true, name: true, status: true } },
            },
          },
        },
      }),
      this.prisma.listingReport.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async resolveListingReport(
    reportId: string,
    adminId: string,
    input: ResolveReportInput,
  ) {
    if (!uuidRegex.test(reportId)) {
      throw new AppError(400, 'Invalid report ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.listingReport.findUnique({
        where: { id: reportId },
      });
      if (!existing) throw new AppError(404, 'Listing report not found');

      const updated = await tx.listingReport.update({
        where: { id: reportId },
        data: {
          status: input.status,
          resolvedById: adminId,
          resolutionNote: input.resolutionNote ?? null,
          resolvedAt: new Date(),
        },
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'LISTING_REPORT_RESOLVED',
          targetType: 'LISTING_REPORT',
          targetId: reportId,
          metadata: { status: input.status } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async listUserReports(query: AdminReportsQuery) {
    const where: Prisma.UserReportWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.userReport.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          reporter: { select: { id: true, name: true } },
          reportedUser: { select: { id: true, name: true, status: true } },
        },
      }),
      this.prisma.userReport.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async resolveUserReport(
    reportId: string,
    adminId: string,
    input: ResolveReportInput,
  ) {
    if (!uuidRegex.test(reportId)) {
      throw new AppError(400, 'Invalid report ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.userReport.findUnique({
        where: { id: reportId },
      });
      if (!existing) throw new AppError(404, 'User report not found');

      const updated = await tx.userReport.update({
        where: { id: reportId },
        data: {
          status: input.status,
          resolvedById: adminId,
          resolutionNote: input.resolutionNote ?? null,
          resolvedAt: new Date(),
        },
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'USER_REPORT_RESOLVED',
          targetType: 'USER_REPORT',
          targetId: reportId,
          metadata: { status: input.status } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async listShopReports(query: AdminReportsQuery) {
    const where: Prisma.ShopReportWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.shopReport.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          reporter: { select: { id: true, name: true } },
          shop: {
            select: {
              id: true,
              name: true,
              city: true,
              approvalStatus: true,
              owner: { select: { id: true, name: true, status: true } },
            },
          },
        },
      }),
      this.prisma.shopReport.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async resolveShopReport(
    reportId: string,
    adminId: string,
    input: ResolveReportInput,
  ) {
    if (!uuidRegex.test(reportId)) {
      throw new AppError(400, 'Invalid report ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.shopReport.findUnique({
        where: { id: reportId },
      });
      if (!existing) throw new AppError(404, 'Shop report not found');

      const updated = await tx.shopReport.update({
        where: { id: reportId },
        data: {
          status: input.status,
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'SHOP_REPORT_RESOLVED',
          targetType: 'SHOP_REPORT',
          targetId: reportId,
          metadata: {
            status: input.status,
            resolutionNote: input.resolutionNote ?? null,
          } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async listSupportMessages(query: AdminReportsQuery) {
    const where: Prisma.SupportMessageWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.supportMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          reporter: {
            select: { id: true, name: true, phone: true, email: true },
          },
        },
      }),
      this.prisma.supportMessage.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async resolveSupportMessage(
    reportId: string,
    adminId: string,
    input: ResolveReportInput,
  ) {
    if (!uuidRegex.test(reportId)) {
      throw new AppError(400, 'Invalid report ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.supportMessage.findUnique({
        where: { id: reportId },
      });
      if (!existing) throw new AppError(404, 'Support message not found');

      const updated = await tx.supportMessage.update({
        where: { id: reportId },
        data: {
          status: input.status,
          resolvedById: adminId,
          resolutionNote: input.resolutionNote ?? null,
          resolvedAt: new Date(),
        },
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'SUPPORT_MESSAGE_RESOLVED',
          targetType: 'SUPPORT_MESSAGE',
          targetId: reportId,
          metadata: { status: input.status } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async getConversationForModeration(conversationId: string) {
    if (!uuidRegex.test(conversationId)) {
      throw new AppError(400, 'Invalid conversation ID');
    }

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        listing: { select: { id: true, title: true } },
        buyer: { select: { id: true, name: true, email: true } },
        seller: { select: { id: true, name: true, email: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 200,
          include: { sender: { select: { id: true, name: true } } },
        },
      },
    });
    if (!conversation) throw new AppError(404, 'Conversation not found');
    return conversation;
  }

  async listReviews(query: AdminReviewsQuery) {
    const where: Prisma.ReviewWhereInput = query.q
      ? {
          OR: [
            { comment: { contains: query.q, mode: 'insensitive' } },
            { ownerReply: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          reviewer: { select: { id: true, name: true } },
          reviewee: { select: { id: true, name: true } },
          listing: { select: { id: true, title: true } },
        },
      }),
      this.prisma.review.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async deleteReview(reviewId: string, adminId: string) {
    if (!uuidRegex.test(reviewId)) {
      throw new AppError(400, 'Invalid review ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.review.findUnique({ where: { id: reviewId } });
      if (!existing) throw new AppError(404, 'Review not found');

      await tx.review.delete({ where: { id: reviewId } });
      await tx.adminLog.create({
        data: {
          adminId,
          action: 'REVIEW_ADMIN_DELETED',
          targetType: 'REVIEW',
          targetId: reviewId,
          metadata: {
            reviewerId: existing.reviewerId,
            revieweeId: existing.revieweeId,
            rating: existing.rating,
          } as Prisma.InputJsonValue,
        },
      });

      return { deleted: true, reviewId };
    });
  }

  async listPayments(query: AdminPaymentsQuery) {
    const where: Prisma.PaymentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.purpose ? { purpose: query.purpose } : {}),
      ...(query.q
        ? {
            OR: [
              { referenceCode: { contains: query.q, mode: 'insensitive' } },
              { user: { name: { contains: query.q, mode: 'insensitive' } } },
              { user: { email: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
          package: {
            select: { id: true, name: true, durationDays: true, isFeatured: true },
          },
          listing: { select: { id: true, title: true } },
          shop: { select: { id: true, name: true, city: true } },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      items: items.map((p) => ({ ...p, amount: Number(p.amount) })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async verifyPayment(
    paymentId: string,
    adminId: string,
    input: VerifyPaymentInput,
  ) {
    if (!uuidRegex.test(paymentId)) {
      throw new AppError(400, 'Invalid payment ID');
    }

    const config = await getMonetizationConfig(this.prisma);

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          package: true,
          shop: true,
          shopSubscription: true,
          listing: { select: { id: true, title: true } },
        },
      });
      if (!payment) {
        throw new AppError(404, 'Payment record not found');
      }

      const now = new Date();
      const updated = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: input.status,
          rejectionReason:
            input.status === PaymentStatus.REJECTED ? (input.note ?? null) : null,
          verifiedById: adminId,
          verifiedAt: now,
        },
      });

      if (
        input.status === PaymentStatus.VERIFIED &&
        payment.listingId &&
        payment.package
      ) {
        if (payment.package.isFeatured) {
          await tx.listing.update({
            where: { id: payment.listingId },
            data: { isFeatured: true },
          });
        }
        await keepListingUntil(
          tx,
          payment.listingId,
          new Date(
            now.getTime() + payment.package.durationDays * 24 * 60 * 60 * 1000,
          ),
        );
      }

      if (
        payment.purpose === PaymentPurpose.SHOP_APPLICATION &&
        payment.shopId
      ) {
        const durationDays =
          payment.shopSubscription?.durationDays ??
          config.shopSubscriptionDurationDays;
        const expiresAt = new Date(
          now.getTime() + durationDays * 24 * 60 * 60 * 1000,
        );
        if (input.status === PaymentStatus.VERIFIED) {
          await tx.shop.update({
            where: { id: payment.shopId },
            data: {
              approvalStatus: ShopApprovalStatus.APPROVED,
              subscriptionStatus: ShopSubscriptionStatus.ACTIVE,
              subscriptionStartedAt: now,
              subscriptionExpiresAt: expiresAt,
              isTemporarilyDeactivated: false,
              deactivatedAt: null,
              rejectionReason: null,
              reminder7DaySentFor: null,
              reminder1DaySentFor: null,
              expiredNoticeSentFor: null,
            },
          });
          if (payment.shopSubscriptionId) {
            await tx.shopSubscription.update({
              where: { id: payment.shopSubscriptionId },
              data: {
                status: ShopSubscriptionStatus.ACTIVE,
                startsAt: now,
                expiresAt,
                approvedById: adminId,
                approvedAt: now,
              },
            });
          }
          await tx.notification.create({
            data: {
              userId: payment.userId,
              type: NotificationType.SHOP_APPROVED,
              title: 'Shop Approved & Activated',
              body: `Your shop "${payment.shop?.name ?? 'Shop'}" is now active for ${durationDays} days with unlimited product ads.`,
              data: { shopId: payment.shopId, paymentId },
            },
          });
        } else if (input.status === PaymentStatus.REJECTED) {
          await tx.shop.update({
            where: { id: payment.shopId },
            data: {
              approvalStatus: ShopApprovalStatus.REJECTED,
              subscriptionStatus: ShopSubscriptionStatus.REJECTED,
              rejectionReason: input.note ?? 'Payment verification rejected',
            },
          });
          if (payment.shopSubscriptionId) {
            await tx.shopSubscription.update({
              where: { id: payment.shopSubscriptionId },
              data: {
                status: ShopSubscriptionStatus.REJECTED,
                rejectedReason: input.note ?? 'Payment verification rejected',
              },
            });
          }
          await tx.notification.create({
            data: {
              userId: payment.userId,
              type: NotificationType.SHOP_REJECTED,
              title: 'Shop Application Rejected',
              body: `Your shop application payment was rejected.${input.note ? ` Reason: ${input.note}` : ''}`,
              data: { shopId: payment.shopId, paymentId },
            },
          });
        }
      }

      if (payment.purpose === PaymentPurpose.SHOP_RENEWAL && payment.shopId) {
        const durationDays =
          payment.shopSubscription?.durationDays ??
          config.shopSubscriptionDurationDays;
        const baseTime =
          payment.shop?.subscriptionExpiresAt &&
          payment.shop.subscriptionExpiresAt.getTime() > now.getTime()
            ? payment.shop.subscriptionExpiresAt.getTime()
            : now.getTime();
        const nextExpiry = new Date(
          baseTime + durationDays * 24 * 60 * 60 * 1000,
        );

        if (input.status === PaymentStatus.VERIFIED) {
          await tx.shop.update({
            where: { id: payment.shopId },
            data: {
              approvalStatus: ShopApprovalStatus.APPROVED,
              subscriptionStatus: ShopSubscriptionStatus.ACTIVE,
              subscriptionStartedAt: now,
              subscriptionExpiresAt: nextExpiry,
              isTemporarilyDeactivated: false,
              deactivatedAt: null,
              reminder7DaySentFor: null,
              reminder1DaySentFor: null,
              expiredNoticeSentFor: null,
            },
          });
          if (payment.shopSubscriptionId) {
            await tx.shopSubscription.update({
              where: { id: payment.shopSubscriptionId },
              data: {
                status: ShopSubscriptionStatus.ACTIVE,
                startsAt: now,
                expiresAt: nextExpiry,
                approvedById: adminId,
                approvedAt: now,
              },
            });
          }
          await tx.notification.create({
            data: {
              userId: payment.userId,
              type: NotificationType.SHOP_SUBSCRIPTION_RENEWED,
              title: 'Shop Subscription Renewed',
              body: `Your shop "${payment.shop?.name ?? 'Shop'}" subscription has been renewed until ${nextExpiry.toISOString().slice(0, 10)}.`,
              data: { shopId: payment.shopId, paymentId },
            },
          });
        } else if (input.status === PaymentStatus.REJECTED) {
          if (payment.shopSubscriptionId) {
            await tx.shopSubscription.update({
              where: { id: payment.shopSubscriptionId },
              data: {
                status: ShopSubscriptionStatus.REJECTED,
                rejectedReason: input.note ?? 'Renewal payment rejected',
              },
            });
          }
          await tx.notification.create({
            data: {
              userId: payment.userId,
              type: NotificationType.PAYMENT_REJECTED,
              title: 'Shop Renewal Rejected',
              body: `Your shop renewal payment was rejected.${input.note ? ` Reason: ${input.note}` : ''}`,
              data: { shopId: payment.shopId, paymentId },
            },
          });
        }
      }

      if (payment.purpose === PaymentPurpose.PAID_AD && payment.listingId) {
        if (input.status === PaymentStatus.VERIFIED) {
          const { count } = await tx.listing.updateMany({
            where: {
              id: payment.listingId,
              status: ListingStatus.PENDING_PAYMENT,
            },
            data: { status: ListingStatus.APPROVED },
          });
          // An ad that was rejected in the meantime stays rejected.
          if (count > 0) await tx.notification.create({
            data: {
              userId: payment.userId,
              type: NotificationType.LISTING_APPROVED,
              title: 'Paid Ad Approved & Published',
              body: `Payment verified! Your advertisement "${payment.listing?.title ?? 'Listing'}" is now live.`,
              data: { listingId: payment.listingId, paymentId },
            },
          });
        } else if (input.status === PaymentStatus.REJECTED) {
          const { count } = await tx.listing.updateMany({
            where: {
              id: payment.listingId,
              status: ListingStatus.PENDING_PAYMENT,
            },
            data: { status: ListingStatus.REJECTED },
          });
          if (count > 0) {
            await tx.moderationHistory.create({
              data: {
                moderatorId: adminId,
                targetType: 'LISTING',
                targetId: payment.listingId,
                previousStatus: ListingStatus.PENDING_PAYMENT,
                newStatus: ListingStatus.REJECTED,
                reason: input.note
                  ? `Payment rejected: ${input.note}`
                  : 'Payment rejected',
              },
            });
          }
          await tx.notification.create({
            data: {
              userId: payment.userId,
              type: NotificationType.PAYMENT_REJECTED,
              title: 'Ad Payment Rejected',
              body: `Your Rs. ${Number(payment.amount)} payment for "${payment.listing?.title ?? 'Listing'}" was rejected.${input.note ? ` Reason: ${input.note}` : ''}`,
              data: { listingId: payment.listingId, paymentId },
            },
          });
        }
      }

      if (
        payment.purpose === PaymentPurpose.LISTING_PROMOTION &&
        payment.listingId
      ) {
        const promo = await tx.listingPromotion.findUnique({
          where: { paymentId },
        });
        if (promo) {
          if (input.status === PaymentStatus.VERIFIED) {
            const pkg = await tx.package.findUnique({
              where: { id: promo.packageId },
            });
            const durationDays = pkg?.durationDays ?? 7;
            const expiresAt = new Date(
              now.getTime() + durationDays * 24 * 60 * 60 * 1000,
            );
            await tx.listingPromotion.update({
              where: { id: promo.id },
              data: {
                status: PromotionStatus.ACTIVE,
                startsAt: now,
                expiresAt,
              },
            });
            await tx.listing.update({
              where: { id: payment.listingId },
              data: { isFeatured: true },
            });
          } else if (input.status === PaymentStatus.REJECTED) {
            await tx.listingPromotion.update({
              where: { id: promo.id },
              data: { status: PromotionStatus.REJECTED },
            });
          }
        }
      }

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'PAYMENT_VERIFICATION_UPDATED',
          targetType: 'PAYMENT',
          targetId: paymentId,
          metadata: {
            previousStatus: payment.status,
            newStatus: input.status,
            note: input.note ?? null,
          } as Prisma.InputJsonValue,
        },
      });

      return { ...updated, amount: Number(updated.amount) };
    });
  }

  async listPromotions(query: AdminPromotionsQuery) {
    const where: Prisma.ListingPromotionWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.listingPromotion.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          listing: { select: { id: true, title: true, isFeatured: true, status: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      }),
      this.prisma.listingPromotion.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async updatePromotion(
    promotionId: string,
    adminId: string,
    input: AdminUpdatePromotionInput,
  ) {
    if (!uuidRegex.test(promotionId)) {
      throw new AppError(400, 'Invalid promotion ID');
    }

    return this.prisma.$transaction(async (tx) => {
      const promo = await tx.listingPromotion.findUnique({
        where: { id: promotionId },
      });
      if (!promo) throw new AppError(404, 'Promotion not found');

      const now = new Date();
      let startsAt = promo.startsAt;
      let expiresAt = promo.expiresAt;

      if (input.status === PromotionStatus.ACTIVE) {
        const pkg = await tx.package.findUnique({
          where: { id: promo.packageId },
        });
        const days = input.durationDays ?? pkg?.durationDays ?? 7;
        startsAt = startsAt ?? now;
        expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      }

      const updated = await tx.listingPromotion.update({
        where: { id: promotionId },
        data: {
          status: input.status,
          startsAt,
          expiresAt,
        },
      });

      if (input.status === PromotionStatus.ACTIVE) {
        await tx.listing.update({
          where: { id: promo.listingId },
          data: { isFeatured: true },
        });
        if (expiresAt) await keepListingUntil(tx, promo.listingId, expiresAt);
      } else {
        const otherActive = await tx.listingPromotion.count({
          where: {
            listingId: promo.listingId,
            id: { not: promo.id },
            status: PromotionStatus.ACTIVE,
          },
        });
        if (otherActive === 0) {
          await tx.listing.update({
            where: { id: promo.listingId },
            data: { isFeatured: false },
          });
        }
      }

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'PROMOTION_ADMIN_UPDATED',
          targetType: 'LISTING_PROMOTION',
          targetId: promotionId,
          metadata: {
            previousStatus: promo.status,
            newStatus: input.status,
          } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async listReferrals(query: AdminReferralsQuery) {
    const where: Prisma.ReferralWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.referral.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          inviter: { select: { id: true, name: true, email: true, freeAdsBonus: true } },
          referredUser: {
            select: { id: true, name: true, email: true, isVerified: true },
          },
        },
      }),
      this.prisma.referral.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async updateReferral(
    referralId: string,
    adminId: string,
    input: AdminUpdateReferralInput,
  ) {
    if (!uuidRegex.test(referralId)) {
      throw new AppError(400, 'Invalid referral ID');
    }

    const config = await getMonetizationConfig(this.prisma);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.referral.findUnique({
        where: { id: referralId },
      });
      if (!existing) throw new AppError(404, 'Referral not found');

      const now = new Date();
      const updated = await tx.referral.update({
        where: { id: referralId },
        data: {
          status: input.status,
          rewardGrantedAt:
            input.status === ReferralStatus.REWARDED ? now : null,
        },
      });

      if (
        existing.status !== ReferralStatus.REWARDED &&
        input.status === ReferralStatus.REWARDED &&
        config.referralBonusAds > 0
      ) {
        await tx.user.update({
          where: { id: existing.inviterId },
          data: { freeAdsBonus: { increment: config.referralBonusAds } },
        });
      }

      await tx.adminLog.create({
        data: {
          adminId,
          action: 'REFERRAL_ADMIN_UPDATED',
          targetType: 'REFERRAL',
          targetId: referralId,
          metadata: {
            previousStatus: existing.status,
            newStatus: input.status,
          } as Prisma.InputJsonValue,
        },
      });

      return updated;
    });
  }

  async broadcastNotification(
    adminId: string,
    input: BroadcastNotificationInput,
  ) {
    let targetUserIds: string[] = [];

    if (input.audience === 'SPECIFIC') {
      if (!input.userIds || input.userIds.length === 0) {
        throw new AppError(400, 'Provide at least one userId for SPECIFIC audience');
      }
      targetUserIds = Array.from(new Set(input.userIds));
    } else if (input.audience === 'SHOP_OWNERS') {
      const shops = await this.prisma.shop.findMany({
        select: { ownerId: true },
      });
      targetUserIds = shops.map((s) => s.ownerId);
    } else if (input.audience === 'VERIFIED_USERS') {
      const users = await this.prisma.user.findMany({
        where: { deletedAt: null, status: UserStatus.ACTIVE, isVerified: true },
        select: { id: true },
      });
      targetUserIds = users.map((u) => u.id);
    } else {
      const users = await this.prisma.user.findMany({
        where: { deletedAt: null, status: UserStatus.ACTIVE },
        select: { id: true },
      });
      targetUserIds = users.map((u) => u.id);
    }

    if (targetUserIds.length > 0) {
      await this.prisma.notification.createMany({
        data: targetUserIds.map((userId) => ({
          userId,
          type: NotificationType.ANNOUNCEMENT,
          title: input.title,
          body: input.body,
          data: (input.data ?? {}) as Prisma.InputJsonValue,
        })),
      });

      if (this.firebaseMessaging?.isConfigured()) {
        const tokens = await this.prisma.deviceToken.findMany({
          where: { userId: { in: targetUserIds } },
          select: { token: true },
        });
        const rawTokens = tokens.map((t) => t.token);
        for (let i = 0; i < rawTokens.length; i += 500) {
          const chunk = rawTokens.slice(i, i + 500);
          await this.firebaseMessaging
            .sendMulticast(chunk, {
              title: input.title,
              body: input.body,
              data: { type: NotificationType.ANNOUNCEMENT },
            })
            .catch(() => {});
        }
      }
    }

    await this.prisma.adminLog.create({
      data: {
        adminId,
        action: 'NOTIFICATION_BROADCAST',
        targetType: 'NOTIFICATION',
        targetId: input.audience,
        metadata: {
          title: input.title,
          recipientCount: targetUserIds.length,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      audience: input.audience,
      recipientCount: targetUserIds.length,
    };
  }

  async listAdminLogs(query: AdminLogsQuery) {
    const where: Prisma.AdminLogWhereInput = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
      ...(query.adminId ? { adminId: query.adminId } : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.adminLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          admin: { select: { id: true, name: true, email: true } },
        },
      }),
      this.prisma.adminLog.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }
}
