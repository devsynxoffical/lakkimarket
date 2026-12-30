import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import {
  ListingCondition,
  ListingStatus,
  Prisma,
  PrismaClient,
  RoleName,
  UserStatus,
} from '@prisma/client';
import { createApp } from '../../src/app';
import {
  DecodedFirebaseUser,
  FirebaseAuthProvider,
} from '../../src/config/firebase';
import { AppError } from '../../src/middleware/error_handler';

interface ListingRow {
  id: string;
  sellerId: string;
  categoryId: string;
  subcategoryId: string | null;
  locationId: string | null;
  title: string;
  description: string;
  price: Prisma.Decimal;
  condition: ListingCondition;
  status: ListingStatus;
  isFeatured: boolean;
  isNegotiable: boolean;
  province: string;
  district: string;
  area: string;
  contactPhone: string | null;
  videoUrl: string | null;
  announcementColor: number | null;
  viewsCount: number;
  expiresAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function createMarketplaceMockPrisma() {
  const sellerId = 'aaaa1111-1111-4111-8111-111111111111';
  const buyerId = 'bbbb2222-2222-4222-8222-222222222222';
  const catMobilesId = '11111111-1111-4111-8111-111111111111';
  const subPhonesId = '22222222-2222-4222-8222-222222222222';
  const catAnnouncementId = '33333333-3333-4333-8333-333333333333';

  const users = new Map([
    [
      'fb-seller',
      {
        id: sellerId,
        firebaseUid: 'fb-seller',
        name: 'Seller Khan',
        email: 'seller@lakkimarket.pk',
        phone: '+923001112233',
        avatarUrl: null,
        status: UserStatus.ACTIVE,
        isVerified: true,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        roles: [{ role: { name: RoleName.USER } }],
        settings: { language: 'en', themeMode: 'light', notificationsEnabled: true },
      },
    ],
    [
      'fb-buyer',
      {
        id: buyerId,
        firebaseUid: 'fb-buyer',
        name: 'Buyer Ali',
        email: 'buyer@lakkimarket.pk',
        phone: '+923009998877',
        avatarUrl: null,
        status: UserStatus.ACTIVE,
        isVerified: true,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        roles: [{ role: { name: RoleName.USER } }],
        settings: { language: 'en', themeMode: 'light', notificationsEnabled: true },
      },
    ],
  ]);

  const categories = [
    { id: catMobilesId, parentId: null, name: 'Mobiles & Tablets', slug: 'mobiles-tablets', isActive: true },
    { id: subPhonesId, parentId: catMobilesId, name: 'Mobile Phones', slug: 'mobile-phones', isActive: true },
    { id: catAnnouncementId, parentId: null, name: 'Announcement', slug: 'announcement', isActive: true },
  ];

  const listings: ListingRow[] = [];
  const attributes = new Map<string, Array<{ attributeKey: string; attributeValue: string }>>();
  const favorites: Array<{ id: string; userId: string; listingId: string; createdAt: Date }> = [];
  const listingViews = new Set<string>();
  const appSettings: Record<string, unknown> = {
    listing_moderation: { autoApprove: true, defaultExpiryDays: 30 },
  };

  const hydrateListing = (row: ListingRow) => {
    const seller = Array.from(users.values()).find((u) => u.id === row.sellerId)!;
    const category = categories.find((c) => c.id === row.categoryId)!;
    const subcategory = row.subcategoryId
      ? categories.find((c) => c.id === row.subcategoryId) ?? null
      : null;

    return {
      ...row,
      seller: {
        id: seller.id,
        name: seller.name,
        avatarUrl: seller.avatarUrl,
        isVerified: seller.isVerified,
        status: seller.status,
        createdAt: seller.createdAt,
      },
      category: { id: category.id, name: category.name, slug: category.slug },
      subcategory: subcategory
        ? { id: subcategory.id, name: subcategory.name, slug: subcategory.slug }
        : null,
      images: [],
      attributes: attributes.get(row.id) ?? [],
    };
  };

  const filterListings = (where: Record<string, unknown>) => {
    return listings.filter((l) => {
      if (where.deletedAt === null && l.deletedAt !== null) return false;
      if (where.status && l.status !== where.status) return false;
      const statuses = where.OR as Array<{ status?: unknown }> | undefined;
      if (statuses?.some((c) => c.status === 'PENDING') && l.status !== 'PENDING') {
        return false;
      }
      if (where.sellerId && typeof where.sellerId === 'string' && l.sellerId !== where.sellerId) {
        return false;
      }
      if (where.categoryId && l.categoryId !== where.categoryId) return false;
      if (where.province && typeof where.province === 'object') {
        const eq = (where.province as { equals?: string }).equals;
        if (eq && l.province.toLowerCase() !== eq.toLowerCase()) return false;
      }
      if (where.AND && Array.isArray(where.AND)) {
        for (const clause of where.AND as Array<{ OR?: Array<Record<string, unknown>> }>) {
          if (!clause.OR) continue;
          const first = clause.OR[0];
          if (first && 'expiresAt' in first) {
            const gtCond = clause.OR[1]?.expiresAt as { gt?: Date } | undefined;
            if (l.expiresAt && gtCond?.gt && l.expiresAt <= gtCond.gt) return false;
            continue;
          }
          const titleCond = first?.title as { contains?: string } | undefined;
          if (titleCond?.contains) {
            const term = titleCond.contains.toLowerCase();
            const haystack = `${l.title} ${l.description} ${l.province} ${l.district} ${l.area}`.toLowerCase();
            if (!haystack.includes(term)) return false;
          }
        }
      }
      return true;
    });
  };

  const client = {
    $transaction: async <T>(fn: (tx: typeof client) => Promise<T>) => fn(client),
    user: {
      findUnique: async ({ where }: { where: { firebaseUid?: string; id?: string } }) => {
        if (where.firebaseUid) {
          const u = users.get(where.firebaseUid);
          return u ? { freeAdsUsed: 0, ...u } : null;
        }
        if (where.id) {
          const u = Array.from(users.values()).find((x) => x.id === where.id);
          return u ? { freeAdsUsed: 0, ...u } : null;
        }
        return null;
      },
      update: async ({ where }: { where: { id: string } }) => {
        const u = Array.from(users.values()).find((x) => x.id === where.id);
        return u ?? null;
      },
    },
    shop: {
      findUnique: async () => null,
    },
    appSetting: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        appSettings[where.key] !== undefined
          ? { value: appSettings[where.key] }
          : null,
    },
    category: {
      findFirst: async ({
        where,
      }: {
        where: { id?: string; isActive?: boolean };
      }) =>
        categories.find(
          (c) =>
            (!where.id || c.id === where.id) &&
            (where.isActive === undefined || c.isActive === where.isActive),
        ) ?? null,
    },
    userBlock: {
      findMany: async () => [],
    },
    listingAttribute: {
      deleteMany: async ({ where }: { where: { listingId: string } }) => {
        attributes.delete(where.listingId);
        return { count: 1 };
      },
      createMany: async ({
        data,
      }: {
        data: Array<{ listingId: string; attributeKey: string; attributeValue: string }>;
      }) => {
        if (data.length > 0) {
          attributes.set(
            data[0].listingId,
            data.map((d) => ({
              attributeKey: d.attributeKey,
              attributeValue: d.attributeValue,
            })),
          );
        }
        return { count: data.length };
      },
    },
    listing: {
      create: async ({
        data,
      }: {
        data: Omit<ListingRow, 'id' | 'viewsCount' | 'createdAt' | 'updatedAt' | 'isFeatured' | 'deletedAt'> & {
          attributes?: { create: Array<{ attributeKey: string; attributeValue: string }> };
        };
      }) => {
        const now = new Date();
        const id = crypto.randomUUID();
        const row: ListingRow = {
          id,
          sellerId: data.sellerId,
          categoryId: data.categoryId,
          subcategoryId: data.subcategoryId,
          locationId: data.locationId,
          title: data.title,
          description: data.description,
          price: data.price,
          condition: data.condition,
          status: data.status,
          isFeatured: false,
          isNegotiable: data.isNegotiable,
          province: data.province,
          district: data.district,
          area: data.area,
          contactPhone: data.contactPhone,
          videoUrl: null,
          announcementColor: data.announcementColor ?? null,
          viewsCount: 0,
          expiresAt: data.expiresAt,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        listings.push(row);
        if (data.attributes?.create) {
          attributes.set(id, data.attributes.create);
        }
        return hydrateListing(row);
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        filterListings(where).map(hydrateListing),
      count: async ({ where }: { where: Record<string, unknown> }) =>
        filterListings(where).length,
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) =>
        hydrateListing(listings.find((l) => l.id === where.id)!),
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status: string };
        data: Partial<ListingRow>;
      }) => {
        const row = listings.find(
          (l) => l.id === where.id && l.status === where.status,
        );
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = listings.find((l) => l.id === where.id);
        return row ? hydrateListing(row) : null;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const idx = listings.findIndex((l) => l.id === where.id);
        if (idx === -1) throw new Error('Listing not found');
        const current = listings[idx];
        const nextViews =
          typeof data.viewsCount === 'object' &&
          data.viewsCount !== null &&
          'increment' in data.viewsCount
            ? current.viewsCount + 1
            : current.viewsCount;

        listings[idx] = {
          ...current,
          ...(data as Partial<ListingRow>),
          viewsCount: nextViews,
          updatedAt: new Date(),
        };
        return hydrateListing(listings[idx]);
      },
    },
    listingView: {
      createMany: async ({
        data,
      }: {
        data: Array<{ listingId: string; userId: string }>;
      }) => {
        const key = `${data[0].listingId}:${data[0].userId}`;
        if (listingViews.has(key)) return { count: 0 };
        listingViews.add(key);
        return { count: 1 };
      },
    },
    moderationHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => data,
      findMany: async () => [],
    },
    favorite: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        favorites
          .filter((f) => f.userId === where.userId)
          .map((f) => {
            const listing = listings.find((l) => l.id === f.listingId)!;
            return { ...f, listing: hydrateListing(listing) };
          }),
      findUnique: async ({
        where,
      }: {
        where: { userId_listingId: { userId: string; listingId: string } };
      }) =>
        favorites.find(
          (f) =>
            f.userId === where.userId_listingId.userId &&
            f.listingId === where.userId_listingId.listingId,
        ) ?? null,
      create: async ({ data }: { data: { userId: string; listingId: string } }) => {
        const created = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        favorites.push(created);
        return created;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = favorites.findIndex((f) => f.id === where.id);
        if (idx !== -1) favorites.splice(idx, 1);
      },
      deleteMany: async ({
        where,
      }: {
        where: { userId: string; listingId: string };
      }) => {
        for (let i = favorites.length - 1; i >= 0; i--) {
          if (
            favorites[i].userId === where.userId &&
            favorites[i].listingId === where.listingId
          ) {
            favorites.splice(i, 1);
          }
        }
        return { count: 1 };
      },
    },
  };

  return {
    prisma: client as unknown as PrismaClient,
    appSettings,
    listings,
    catMobilesId,
    subPhonesId,
    catAnnouncementId,
  };
}

const mockFirebaseAuth: FirebaseAuthProvider = {
  isConfigured: () => true,
  verifyIdToken: async (token: string): Promise<DecodedFirebaseUser> => {
    if (token === 'seller-token') {
      return {
        uid: 'fb-seller',
        email: 'seller@lakkimarket.pk',
        emailVerified: true,
        name: 'Seller Khan',
        picture: null,
        phoneNumber: null,
        signInProvider: 'password',
      };
    }
    if (token === 'buyer-token') {
      return {
        uid: 'fb-buyer',
        email: 'buyer@lakkimarket.pk',
        emailVerified: true,
        name: 'Buyer Ali',
        picture: null,
        phoneNumber: null,
        signInProvider: 'password',
      };
    }
    throw new AppError(401, 'Invalid token');
  },
  revokeRefreshTokens: async () => {},
  deleteUser: async () => {},
};

test('Listings, Search & Favorites APIs: create, search, ownership, lifecycle, and favorites', async () => {
  const mock = createMarketplaceMockPrisma();
  const app = createApp({ prisma: mock.prisma, firebaseAuth: mockFirebaseAuth });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // 1. Seller creates mobile listing (autoApprove = true)
    const createRes = await fetch(`${baseUrl}/api/v1/listings`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer seller-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        categoryId: mock.catMobilesId,
        subcategoryId: mock.subPhonesId,
        title: 'Samsung Galaxy A54 5G',
        description: 'Mint condition 8GB/256GB PTA approved phone',
        price: 78000,
        condition: 'LIKE_NEW',
        isNegotiable: true,
        province: 'KPK',
        district: 'Lakki Marwat',
        area: 'Lakki City',
        contactPhone: '+923001112233',
        attributes: [{ key: 'Brand', value: 'Samsung' }],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      data: { id: string; status: string; price: number };
    };
    const listingId = createdBody.data.id;
    assert.equal(createdBody.data.status, 'APPROVED');
    assert.equal(createdBody.data.price, 78000);

    // 2. Seller creates free Announcement (price = 0) with Facebook card color
    const announceRes = await fetch(`${baseUrl}/api/v1/listings`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer seller-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        categoryId: mock.catAnnouncementId,
        title: 'House needed on rent in Lakki City',
        description: 'Looking for 2-bedroom house near Main Bazar',
        price: 0,
        condition: 'NOT_APPLICABLE',
        province: 'KPK',
        district: 'Lakki Marwat',
        area: 'Lakki City',
        announcementColor: 0xff1877f2,
      }),
    });
    assert.equal(announceRes.status, 201);
    const announceBody = (await announceRes.json()) as {
      data: { announcementColor: number | null };
    };
    assert.equal(announceBody.data.announcementColor, 0xff1877f2);

    // 3. Public search matches query + province filter
    const searchRes = await fetch(
      `${baseUrl}/api/v1/listings?q=Samsung+Galaxy&province=KPK`,
    );
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as {
      data: { items: Array<{ id: string; title: string }> };
    };
    assert.equal(searchBody.data.items.length, 1);
    assert.equal(searchBody.data.items[0].id, listingId);

    // 4. Buyer cannot update seller listing -> 403
    const forbiddenUpdate = await fetch(`${baseUrl}/api/v1/listings/${listingId}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer buyer-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Hacked title' }),
    });
    assert.equal(forbiddenUpdate.status, 403);

    // 5. Buyer adds & toggles favorite (prevents duplicates)
    const favAdd1 = await fetch(`${baseUrl}/api/v1/favorites/${listingId}`, {
      method: 'POST',
      headers: { Authorization: 'Bearer buyer-token' },
    });
    assert.equal(favAdd1.status, 201);

    const favAddDup = await fetch(`${baseUrl}/api/v1/favorites/${listingId}`, {
      method: 'POST',
      headers: { Authorization: 'Bearer buyer-token' },
    });
    assert.equal(favAddDup.status, 200);

    const favList = await fetch(`${baseUrl}/api/v1/favorites`, {
      headers: { Authorization: 'Bearer buyer-token' },
    });
    assert.equal(favList.status, 200);
    const favBody = (await favList.json()) as { data: Array<unknown> };
    assert.equal(favBody.data.length, 1);

    // 6. Buyer views listing detail -> viewsCount increments
    const detailRes = await fetch(`${baseUrl}/api/v1/listings/${listingId}`, {
      headers: { Authorization: 'Bearer buyer-token' },
    });
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      data: { viewsCount: number; isFavorited: boolean };
    };
    assert.equal(detailBody.data.viewsCount, 1);

    // 6b. Same account again, the owner, and guests do not add views
    for (const token of ['buyer-token', 'seller-token', null]) {
      const res = await fetch(`${baseUrl}/api/v1/listings/${listingId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const body = (await res.json()) as { data: { viewsCount: number } };
      assert.equal(body.data.viewsCount, 1);
    }

    // 6c. With manual approval, only content edits send an ad back for review
    const editListing = async (payload: Record<string, unknown>) => {
      const res = await fetch(`${baseUrl}/api/v1/listings/${listingId}`, {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer seller-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 200);
      return ((await res.json()) as { data: { status: string; price: number } })
        .data;
    };
    mock.appSettings.listing_moderation = { autoApprove: false };
    const priceEdit = await editListing({
      title: 'Samsung Galaxy A54 5G',
      price: 70000,
    });
    assert.equal(priceEdit.price, 70000);
    assert.equal(priceEdit.status, 'APPROVED');
    const titleEdit = await editListing({ title: 'Something else entirely' });
    assert.equal(titleEdit.status, 'PENDING');
    mock.appSettings.listing_moderation = { autoApprove: true };

    // 6d. "Do not show my number" hides both numbers from everyone but the owner
    const readPhones = async (token: string) => {
      const res = await fetch(`${baseUrl}/api/v1/listings/${listingId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const { data } = (await res.json()) as {
        data: { contactPhone: string | null; whatsappPhone: string | null };
      };
      return [data.contactPhone, data.whatsappPhone];
    };
    const numbers = {
      contactPhone: '03001234567',
      whatsappPhone: '03007654321',
      sameAsContactWhatsapp: false,
    };
    await editListing({ ...numbers, hidePhone: true });
    mock.listings.forEach((l) => (l.status = 'APPROVED'));
    assert.deepEqual(await readPhones('buyer-token'), [null, null]);
    assert.ok((await readPhones('seller-token')).every(Boolean));
    await editListing({ hidePhone: false });
    assert.ok((await readPhones('buyer-token')).every(Boolean));
    assert.equal(detailBody.data.isFavorited, true);

    // 7. Seller cannot pause, but deactivates, activates again, marks as sold, and deletes
    const pauseRes = await fetch(`${baseUrl}/api/v1/listings/${listingId}/pause`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer seller-token' },
    });
    assert.equal(pauseRes.status, 403);

    const deactivate = (body: object) =>
      fetch(`${baseUrl}/api/v1/listings/${listingId}/deactivate`, {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer seller-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    assert.equal((await deactivate({})).status, 400);
    const deactivateRes = await deactivate({ reason: 'I will post a new ad' });
    assert.equal(deactivateRes.status, 200);
    assert.equal((await deactivateRes.json()).data.status, 'DEACTIVATED');

    const resumeRes = await fetch(`${baseUrl}/api/v1/listings/${listingId}/resume`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer seller-token' },
    });
    assert.equal(resumeRes.status, 200);

    const soldRes = await fetch(`${baseUrl}/api/v1/listings/${listingId}/sold`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer seller-token' },
    });
    assert.equal(soldRes.status, 200);

    const myRes = await fetch(`${baseUrl}/api/v1/listings/my`, {
      headers: { Authorization: 'Bearer seller-token' },
    });
    assert.equal(myRes.status, 200);
    const myBody = (await myRes.json()) as { data: { items: Array<unknown> } };
    assert.equal(myBody.data.items.length, 2);

    const delRes = await fetch(`${baseUrl}/api/v1/listings/${listingId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer seller-token' },
    });
    assert.equal(delRes.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
