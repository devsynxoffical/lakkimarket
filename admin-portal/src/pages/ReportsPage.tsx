import React, { useState } from 'react';
import { Ban, CheckCircle2, Flag, MessageSquare, Star, Trash2, XCircle } from 'lucide-react';
import { adminApi } from '../lib/api';
import { useLiveData } from '../hooks/useLiveData';
import { RestrictUserModal } from '../components/ModerationModals';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AdminReport, AdminReview } from '../types/admin';
import { Button, Card, PageShell, StatusBadge } from '../components/ui';

export function ReportsPage() {
  const { notify } = useToast();
  const { hasRole } = useAuth();
  const canRestrict = hasRole('ADMIN', 'SUPER_ADMIN');
  const [tab, setTab] = useState<'support' | 'listings' | 'users' | 'shops' | 'reviews'>('support');
  const [status, setStatus] = useState('OPEN');
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [restrictTarget, setRestrictTarget] = useState<{ id: string; name: string } | null>(null);

  const { loading, reload: load } = useLiveData(
    async () => {
      if (tab === 'reviews') {
        const { items } = await adminApi.listReviews({ limit: 50 });
        return () => setReviews(items);
      }
      const { items } = await adminApi.listReports(tab, {
        status: status || undefined,
        limit: 50,
      });
      return () => setReports(items);
    },
    (show) => show(),
    [tab, status],
    'Failed to load moderation queue',
  );

  const handleDeleteAd = async (id: string) => {
    if (!confirm('Delete this ad? Buyers and the seller will no longer see it.')) return;
    try {
      await adminApi.deleteListing(id);
      notify('Listing deleted', 'info');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleResolve = async (id: string, nextStatus: 'RESOLVED' | 'DISMISSED') => {
    if (tab === 'reviews') return;
    try {
      await adminApi.resolveReport(tab, id, { status: nextStatus });
      notify(`Report marked ${nextStatus}`, 'success');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDeleteReview = async (id: string) => {
    if (!confirm('Permanently delete this abusive review?')) return;
    try {
      await adminApi.deleteReview(id);
      notify('Review deleted', 'info');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <PageShell
      title="Support Messages, Reports & Reviews"
      subtitle="Read messages sent from the app's Help & Support screen, review and resolve user, listing, and shop abuse reports plus moderate seller reviews."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-white p-1.5 rounded-2xl border border-slate-200 gap-1">
          {[
            { id: 'support', label: 'Support Messages' },
            { id: 'listings', label: 'Listing Reports' },
            { id: 'users', label: 'User Reports' },
            { id: 'shops', label: 'Shop Reports' },
            { id: 'reviews', label: 'Reviews Moderation' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                tab === t.id
                  ? 'brand-gradient text-white shadow'
                  : 'text-slate-600 hover:text-[#14181c]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== 'reviews' && (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="OPEN">Open</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
            <option value="">All</option>
          </select>
        )}
      </div>

      {tab === 'reviews' ? (
        <div className="space-y-3">
          {loading ? (
            <Card className="p-8 text-center text-slate-500">Loading reviews...</Card>
          ) : reviews.length === 0 ? (
            <Card className="p-8 text-center text-slate-500">No reviews found.</Card>
          ) : (
            reviews.map((rev) => (
              <Card key={rev.id} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#14181c]">{rev.reviewer?.name}</span>
                    <span className="text-xs text-slate-400">reviewed</span>
                    <span className="font-bold text-[#176b45]">{rev.reviewee?.name}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-bold">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{rev.comment || 'No comment'}</p>
                  {rev.ownerReply && (
                    <p className="text-xs text-slate-500 italic">
                      Owner reply: “{rev.ownerReply}”
                    </p>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="crimson"
                  onClick={() => handleDeleteReview(rev.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </Button>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {loading ? (
            <Card className="p-8 text-center text-slate-500">Loading reports...</Card>
          ) : reports.length === 0 ? (
            <Card className="p-8 text-center text-slate-500">
              {tab === 'support' ? 'No support messages here.' : `No ${tab} reports in this queue.`}
            </Card>
          ) : (
            reports.map((r) => {
              const badUser = r.reportedUser ?? r.listing?.seller ?? r.shop?.owner;
              return (
              <Card key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {tab === 'support' ? (
                      <MessageSquare className="w-4 h-4 text-[#176b45]" />
                    ) : (
                      <Flag className="w-4 h-4 text-[#c81010]" />
                    )}
                    <span className="font-bold text-[#14181c]">
                      {tab === 'support'
                        ? r.reporter?.name || 'Guest'
                        : r.listing?.title || r.reportedUser?.name || r.shop?.name}
                    </span>
                    <StatusBadge status={r.status} />
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-50 text-[#c81010]">
                      {r.type ?? r.reason}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 whitespace-pre-wrap break-words">{r.details || 'No details provided'}</p>
                  <p className="text-xs text-slate-400">
                    {tab === 'support'
                      ? [r.reporter?.phone, r.reporter?.email, r.contact].filter(Boolean).join(' • ') ||
                        'No contact details'
                      : `Reported by ${r.reporter?.name ?? 'Unknown'}`}{' '}
                    • {r.createdAt.slice(0, 10)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canRestrict && r.listing && !r.listing.deletedAt && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDeleteAd(r.listing!.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#c81010]" />
                      Delete Ad
                    </Button>
                  )}
                  {canRestrict && badUser && badUser.status !== 'DELETED' && (
                    <Button
                      size="sm"
                      variant="crimson"
                      onClick={() => setRestrictTarget(badUser)}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Block or Delete User
                    </Button>
                  )}
                  {(r.status === 'OPEN' || r.status === 'UNDER_REVIEW') && (
                    <>
                    <Button size="sm" onClick={() => handleResolve(r.id, 'RESOLVED')}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleResolve(r.id, 'DISMISSED')}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Dismiss
                    </Button>
                    </>
                  )}
                </div>
              </Card>
              );
            })
          )}
        </div>
      )}
      <RestrictUserModal
        user={restrictTarget}
        onClose={() => setRestrictTarget(null)}
        onDone={() => void load()}
      />
    </PageShell>
  );
}
