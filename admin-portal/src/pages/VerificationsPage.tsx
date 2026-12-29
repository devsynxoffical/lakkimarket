import React, { useEffect, useState } from 'react';
import { BadgeCheck, ShieldAlert, Store, UserCheck, XCircle } from 'lucide-react';
import { adminApi } from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { AdminVerificationItem } from '../types/admin';
import { Button, Card, Modal, PageShell, StatusBadge } from '../components/ui';

const ID_PHOTOS = [
  { label: 'CNIC Front', photo: 'cnic-front' },
  { label: 'CNIC Back', photo: 'cnic-back' },
  { label: 'Live Selfie', photo: 'selfie' },
] as const;

function IdPhoto({
  kind,
  id,
  photo,
  label,
}: {
  kind: 'shops' | 'users';
  id: string;
  photo: (typeof ID_PHOTOS)[number]['photo'];
  label: string;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let objectUrl = '';
    let active = true;
    adminApi
      .getIdPhoto(kind, id, photo)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load the photo');
        }
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [kind, id, photo]);

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
      <p className="font-bold text-slate-700 mb-1">{label}</p>
      {url ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="View full photo"
          className="block w-full cursor-pointer"
        >
          <img src={url} alt={label} className="w-full h-28 object-cover rounded-lg" />
        </button>
      ) : (
        <p className={error ? 'text-[#c81010]' : 'text-slate-500'}>
          {error || 'Loading...'}
        </p>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={label} maxWidth="max-w-4xl">
        <img src={url} alt={label} className="w-full max-h-[70vh] object-contain" />
      </Modal>
    </div>
  );
}

export function VerificationsPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'shops' | 'users'>('shops');
  const [status, setStatus] = useState('PENDING');
  const [items, setItems] = useState<AdminVerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectItem, setRejectItem] = useState<AdminVerificationItem | null>(null);
  const [reason, setReason] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res =
        tab === 'shops'
          ? await adminApi.listShopVerifications({ status: status || undefined })
          : await adminApi.listUserVerifications({ status: status || undefined });
      setItems(res.items);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load verification queue', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tab, status]);

  const handleReview = async (
    item: AdminVerificationItem,
    nextStatus: 'VERIFIED' | 'REJECTED',
    rejectionReason?: string,
  ) => {
    try {
      if (tab === 'shops' && item.shopId) {
        await adminApi.reviewShopVerification(item.shopId, {
          status: nextStatus,
          rejectionReason,
        });
      } else if (tab === 'users' && item.userId) {
        await adminApi.reviewUserVerification(item.userId, {
          status: nextStatus,
          rejectionReason,
        });
      }
      notify(`ID Verification marked ${nextStatus}`, 'success');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Verification review failed', 'error');
    }
  };

  return (
    <PageShell
      title="ID Verification Queue"
      subtitle="Inspect private CNIC Front, CNIC Back & Selfie submissions to grant blue verification ticks."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
          <button
            onClick={() => setTab('shops')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
              tab === 'shops'
                ? 'brand-gradient text-white shadow'
                : 'text-slate-600 hover:text-[#14181c]'
            }`}
          >
            <Store className="w-4 h-4" />
            Shop Verifications
          </button>
          <button
            onClick={() => setTab('users')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
              tab === 'users'
                ? 'brand-gradient text-white shadow'
                : 'text-slate-600 hover:text-[#14181c]'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            User Verifications
          </button>
        </div>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="PENDING">Pending Review</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
          <option value="">All Statuses</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <Card className="p-8 text-center text-slate-500 lg:col-span-2">
            Loading verification submissions...
          </Card>
        ) : items.length === 0 ? (
          <Card className="p-8 text-center text-slate-500 lg:col-span-2">
            No {tab} verification submissions in this queue.
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-base text-[#14181c]">
                    {tab === 'shops' ? item.shop?.name : item.user?.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {tab === 'shops'
                      ? `${item.shop?.city} • Owner: ${item.shop?.owner?.name}`
                      : `${item.user?.email || 'No email'} • ${item.user?.phone || 'No phone'}`}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {ID_PHOTOS.map(({ label, photo }) => (
                  <IdPhoto
                    key={photo}
                    kind={item.shopId ? 'shops' : 'users'}
                    id={item.id}
                    photo={photo}
                    label={label}
                  />
                ))}
              </div>

              {item.status === 'PENDING' && (
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    variant="crimson"
                    onClick={() => {
                      setRejectItem(item);
                      setReason('');
                    }}
                  >
                    <XCircle className="w-4 h-4" />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleReview(item, 'VERIFIED')}
                  >
                    <BadgeCheck className="w-4 h-4" />
                    Approve & Grant Blue Tick
                  </Button>
                </div>
              )}
            </Card>
          ))
        )}
      </div>

      <Modal
        open={Boolean(rejectItem)}
        onClose={() => setRejectItem(null)}
        title="Reject ID Verification"
      >
        <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 p-3 rounded-xl mb-3">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          The user will be notified and allowed to re-upload clearer CNIC/selfie documents.
        </div>
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. CNIC photo is blurry or selfie does not match..."
          className="w-full p-3 rounded-xl border border-slate-300 text-sm"
        />
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => setRejectItem(null)}>
            Cancel
          </Button>
          <Button
            variant="crimson"
            onClick={() => {
              if (rejectItem) {
                void handleReview(rejectItem, 'REJECTED', reason);
                setRejectItem(null);
              }
            }}
          >
            Confirm Rejection
          </Button>
        </div>
      </Modal>
    </PageShell>
  );
}
