import React, { useState } from 'react';
import { BadgeCheck, MapPin, Phone, Store, User } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { adminApi } from '../lib/api';
import { useLiveData } from '../hooks/useLiveData';
import type { AdminShop } from '../types/admin';
import { Button, Card, PageShell, StatusBadge } from '../components/ui';
import { ListingsPage } from './ListingsPage';

/** One shop with all its ads, which can be moderated right here. */
export function ShopDetailPage() {
  const { id = '' } = useParams();
  const [shop, setShop] = useState<AdminShop | null>(null);
  const { loading } = useLiveData(
    () => adminApi.getShop(id),
    setShop,
    [id],
    'Failed to load shop',
  );

  if (!shop) {
    return (
      <PageShell title="Shop Details">
        <Card className="p-8 text-center text-sm text-slate-500">
          <p>{loading ? 'Loading shop...' : 'Shop not found.'}</p>
          {!loading && (
            <Link to="/shops" className="font-semibold text-[#176B45]">
              All Shops
            </Link>
          )}
        </Card>
      </PageShell>
    );
  }

  return (
    <ListingsPage
      shopId={shop.id}
      header={
        <Card className="overflow-hidden">
          {shop.coverUrl && (
            <img src={shop.coverUrl} alt="" className="w-full h-40 object-cover" />
          )}
          <div className="p-5 flex flex-col sm:flex-row gap-4">
            <div className="w-16 h-16 shrink-0 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
              {shop.logoUrl ? (
                <img src={shop.logoUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <Store className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 data-no-translate="true" className="text-lg font-bold text-[#14181c]">
                  {shop.name}
                </h2>
                {shop.isVerified && <BadgeCheck className="w-5 h-5 text-blue-600" />}
                <StatusBadge status={shop.approvalStatus} />
                <StatusBadge status={shop.subscriptionStatus} />
              </div>
              {shop.rejectionReason && shop.approvalStatus === 'REJECTED' && (
                <p className="text-xs font-semibold text-[#c81010]">
                  {shop.rejectionReason}
                </p>
              )}
              <p
                data-no-translate="true"
                className="text-sm text-slate-600 whitespace-pre-wrap break-words"
              >
                {shop.description}
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5" />
                  {[shop.owner?.name, shop.owner?.email].filter(Boolean).join(' • ')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" />
                  {shop.contactPhone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {[shop.address, shop.city].filter(Boolean).join(', ')}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-700">
                {shop.category} • {shop._count?.listings ?? 0} ads •{' '}
                {shop._count?.followers ?? 0} followers
                {shop.subscriptionExpiresAt &&
                  ` • Expires ${shop.subscriptionExpiresAt.slice(0, 10)}`}
              </p>
            </div>
            <Link to="/shops" className="shrink-0">
              <Button size="sm" variant="outline">
                All Shops
              </Button>
            </Link>
          </div>
        </Card>
      }
    />
  );
}
