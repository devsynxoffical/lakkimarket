import React, { useState } from 'react';
import { BadgeCheck, User } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { adminApi } from '../lib/api';
import { formatDateTime } from '../lib/dates';
import { useLiveData } from '../hooks/useLiveData';
import type { AdminUserDetail } from '../types/admin';
import { Button, Card, PageShell, StatusBadge } from '../components/ui';
import { ListingsPage } from './ListingsPage';

const HISTORY_LABELS: Record<string, string> = {
  ADMIN_CREATE_USER: 'Account created by an admin',
  USER_QUOTA_UPDATED: 'Free ads or blue tick changed',
  USER_STATUS_UPDATED: 'Account status changed',
  USER_ROLES_UPDATED: 'Roles changed',
  USER_VERIFICATION_REVIEWED: 'ID verification reviewed',
  USER_ADMIN_DELETED: 'Account deleted',
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <div className="mt-0.5 text-sm font-semibold text-[#14181c] break-words">
        {children}
      </div>
    </div>
  );
}

function historyNote(meta: Record<string, unknown> | null): string {
  if (!meta) return '';
  const change =
    typeof meta.previousStatus === 'string' && typeof meta.newStatus === 'string'
      ? `${meta.previousStatus} → ${meta.newStatus}`
      : '';
  return [change, typeof meta.reason === 'string' ? meta.reason : '']
    .filter(Boolean)
    .join(' • ');
}

/** One user: the account, what happened to it, and every ad it posted. */
export function UserDetailPage() {
  const { id = '' } = useParams();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const { loading } = useLiveData(
    () => adminApi.getUser(id),
    setUser,
    [id],
    'Failed to load user',
  );

  if (!user || user.id !== id) {
    return (
      <PageShell title="User Profile">
        <Card className="p-8 text-center text-sm text-slate-500">
          <p>{loading ? 'Loading user...' : 'User not found.'}</p>
          {!loading && (
            <Link to="/users" className="font-semibold text-[#176B45]">
              All Users
            </Link>
          )}
        </Card>
      </PageShell>
    );
  }

  const stats = [
    { label: 'Ads Posted', value: user.ads.posted },
    { label: 'Live Now', value: user.ads.live },
    { label: 'Pending', value: user.ads.pending },
    { label: 'Sold', value: user.ads.sold },
    { label: 'Deactivated', value: user.ads.deactivated },
    { label: 'Paused', value: user.ads.paused },
    { label: 'Rejected', value: user.ads.rejected },
    { label: 'Deleted', value: user.ads.deleted },
  ];

  return (
    <ListingsPage
      key={user.id}
      sellerId={user.id}
      header={
        <>
          <Card className="p-5 space-y-5">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="w-16 h-16 shrink-0 rounded-full border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 data-no-translate="true" className="text-lg font-bold text-[#14181c]">
                    {user.name}
                  </h2>
                  {user.isVerified && <BadgeCheck className="w-5 h-5 text-blue-600" />}
                  <StatusBadge status={user.deletedAt ? 'DELETED' : user.status} />
                  {user.roles.map((r) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600"
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <p className="text-sm text-slate-600">
                  <span>Joined on</span>{' '}
                  <span data-no-translate="true" dir="ltr" className="inline-block font-semibold">
                    {formatDateTime(user.createdAt)}
                  </span>
                </p>
              </div>
              <Link to="/users" className="shrink-0">
                <Button size="sm" variant="outline">
                  All Users
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
              <Field label="Email">
                {user.email ? (
                  <span data-no-translate="true">{user.email}</span>
                ) : (
                  <span>Not given</span>
                )}
                {user.email && (
                  <p className="text-xs font-medium text-slate-500">
                    {user.emailVerified ? 'Email confirmed' : 'Email not confirmed'}
                  </p>
                )}
              </Field>
              <Field label="Phone">
                {user.phone ? (
                  <span data-no-translate="true">{user.phone}</span>
                ) : (
                  <span>Not given</span>
                )}
              </Field>
              <Field label="Numbers Used in Ads">
                {user.adPhones.length ? (
                  <span data-no-translate="true">{user.adPhones.join(', ')}</span>
                ) : (
                  <span>None</span>
                )}
              </Field>
              <Field label="ID Verification">
                <StatusBadge status={user.verificationStatus ?? 'NOT_SUBMITTED'} />
                {user.verificationStatus === 'REJECTED' &&
                  user.verificationRejectionReason && (
                    <p className="text-xs font-medium text-[#c81010]">
                      {user.verificationRejectionReason}
                    </p>
                  )}
              </Field>
              <Field label="Free Ads">
                <span>Used</span>{' '}
                <span data-no-translate="true">{user.freeAdsUsed ?? 0}</span>
                {' • '}
                <span>Bonus</span>{' '}
                <span data-no-translate="true">+{user.freeAdsBonus ?? 0}</span>
              </Field>
              <Field label="Shop">
                {user.shop ? (
                  <Link
                    to={`/shops/${user.shop.id}`}
                    data-no-translate="true"
                    className="text-[#176B45] hover:underline"
                  >
                    {user.shop.name}
                  </Link>
                ) : (
                  <span>No shop</span>
                )}
              </Field>
              <Field label="Seller Reviews">
                <span data-no-translate="true">
                  {user.counts.reviewsReceived}
                  {user.rating !== null && ` • ★ ${user.rating.toFixed(1)}`}
                </span>
              </Field>
              <Field label="Reports Against User">
                <span
                  data-no-translate="true"
                  className={user.counts.userReportsReceived ? 'text-[#c81010]' : ''}
                >
                  {user.counts.userReportsReceived}
                </span>
              </Field>
              {user.addresses.length > 0 && (
                <Field label="Address">
                  <span data-no-translate="true">{user.addresses.join(' | ')}</span>
                </Field>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            {stats.map((s) => (
              <Card key={s.label} className="p-4">
                <p className="text-xs font-medium text-[#5B616A]">{s.label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#111315]">
                  {s.value}
                </p>
              </Card>
            ))}
          </div>

          {(user.payments.length > 0 || user.accountHistory.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {user.payments.length > 0 && (
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#14181c]">Recent Payments</h3>
                  {user.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div data-no-translate="true">
                        <p className="font-semibold text-slate-800">
                          PKR {p.amount.toLocaleString('en-US')} •{' '}
                          {p.purpose.replace(/_/g, ' ')}
                        </p>
                        <p className="text-slate-500">
                          {[formatDateTime(p.createdAt), p.referenceCode]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  ))}
                </Card>
              )}
              {user.accountHistory.length > 0 && (
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#14181c]">Account History</h3>
                  {user.accountHistory.map((h) => (
                    <div key={h.id} className="text-xs">
                      <p className="font-semibold text-slate-800">
                        {HISTORY_LABELS[h.action] ?? h.action.replace(/_/g, ' ')}
                      </p>
                      <p className="text-slate-500" data-no-translate="true">
                        {[historyNote(h.metadata), h.adminName, formatDateTime(h.createdAt)]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                  ))}
                </Card>
              )}
            </div>
          )}
        </>
      }
    />
  );
}
