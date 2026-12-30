import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Flag,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  PauseCircle,
  Phone,
  Search,
  Star,
  Store,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../lib/api';
import { useLiveData, useDebounced } from '../hooks/useLiveData';
import { RejectModal, RestrictUserModal } from '../components/ModerationModals';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AdminListing, AdminListingDetail } from '../types/admin';
import { Button, Card, Modal, PageShell, StatusBadge } from '../components/ui';
import { formatDateTime } from '../lib/dates';

const STATUS_TABS = [
  { status: '', label: 'All Ads' },
  { status: 'PENDING', label: 'Pending Approval' },
  { status: 'APPROVED', label: 'Live' },
  { status: 'SOLD', label: 'Sold' },
  { status: 'PAUSED', label: 'Paused' },
  { status: 'REJECTED', label: 'Rejected' },
  { status: 'DEACTIVATED', label: 'Deactivated' },
  { status: 'PENDING_PAYMENT', label: 'Pending Payment' },
];
/** Only on a seller's profile, which shows everything they ever posted. */
const DELETED_TAB = { status: 'DELETED', label: 'Deleted' };

/** What an admin can still do with an ad; the server has the same rules. */
function actionsFor(ad: AdminListing) {
  // Rejections by the automatic check have a note and can be corrected.
  const isFinal =
    Boolean(ad.deletedAt) ||
    ad.status === 'SOLD' ||
    (ad.status === 'REJECTED' && !ad.autoReviewNote);
  const pausedBySeller =
    ad.status === 'PAUSED' && !ad.pausedByAdmin && Boolean(ad.pausedFrom);
  return {
    isFinal,
    pausedBySeller,
    approve:
      !isFinal &&
      (ad.status === 'PENDING' ||
        ad.status === 'REJECTED' ||
        (ad.status === 'PAUSED' && !pausedBySeller)),
    reject: !isFinal,
    pause: !isFinal && ad.status === 'APPROVED',
    feature: !isFinal && ad.status === 'APPROVED',
    edit: !isFinal,
    remove: !ad.deletedAt,
  };
}

/** An expired ad is a deactivated one; its note says that it expired. */
const shownStatus = (ad: AdminListing) =>
  ad.deletedAt
    ? 'DELETED'
    : ad.status === 'EXPIRED'
      ? 'DEACTIVATED'
      : ad.status;

const STATUS_DATE_LABELS: Record<string, string> = {
  APPROVED: 'Live since',
  SOLD: 'Sold on',
  DEACTIVATED: 'Deactivated on',
  PAUSED: 'Paused on',
  REJECTED: 'Rejected on',
  DELETED: 'Deleted on',
};

function statusNote(ad: AdminListing): string | null {
  if (ad.deletedAt) return null;
  if (ad.status === 'EXPIRED') return 'Reason: Expired';
  if (ad.status === 'DEACTIVATED') {
    return `Deactivated by the seller. Reason: ${ad.deactivationReason ?? 'Not given'}`;
  }
  if (ad.status === 'PAUSED') {
    if (ad.pausedByAdmin) return 'Paused by admin';
    return ad.pausedFrom ? 'Paused by the seller' : null;
  }
  if (!ad.autoReviewNote) return null;
  if (ad.status === 'PENDING') return `Please check: ${ad.autoReviewNote}`;
  if (ad.status === 'REJECTED') return `Rejected automatically: ${ad.autoReviewNote}`;
  return null;
}

function AdDate({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <p>
      <span className="text-slate-400">{label}</span>{' '}
      <span data-no-translate="true" dir="ltr" className="inline-block font-semibold">
        {formatDateTime(value)}
      </span>
    </p>
  );
}

export function ListingsPage({
  shopId,
  sellerId,
  header,
}: {
  /** Shows only the ads of this shop. */
  shopId?: string;
  /** Shows everything this user posted, with the dates. */
  sellerId?: string;
  header?: React.ReactNode;
}) {
  const { hasRole } = useAuth();
  const { notify } = useToast();
  const [items, setItems] = useState<AdminListing[]>([]);
  const [status, setStatus] = useState('');
  const [visibility, setVisibility] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);

  const [rejectTarget, setRejectTarget] = useState<{ ids: string[]; title: string } | null>(null);
  const [restrictTarget, setRestrictTarget] = useState<{ id: string; name: string } | null>(null);
  const [editTarget, setEditTarget] = useState<AdminListing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');

  // Full Ad Preview Modal State
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<AdminListingDetail | null>(null);
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  const search = useDebounced(q);
  const { loading, reload: load } = useLiveData(
    () => adminApi.listListings({
        shopId,
        sellerId,
        status: status === 'DELETED' ? '' : status,
        deleted:
          status === 'DELETED' ? 'only' : sellerId && !status ? 'include' : undefined,
        visibility,
        q: search,
        page,
        limit: shopId ? 100 : 50,
      }),
    ({ items: next, pagination }) => {
      setPages(pagination.totalPages);
      if (page > pagination.totalPages) setPage(pagination.totalPages);
      setItems(next);
      setSelected((prev) => prev.filter((id) => next.some((l) => l.id === id)));
      setDetail((prev) => {
        const fresh = prev && next.find((l) => l.id === prev.id);
        // The list holds fewer photos and less about the seller.
        return fresh
          ? { ...prev, ...fresh, images: prev.images, seller: prev.seller }
          : prev;
      });
    },
    [shopId, sellerId, status, visibility, search, page],
    'Failed to load listings',
  );

  useEffect(() => setPage(1), [shopId, sellerId, status, visibility, search]);

  const openFullDetail = async (listing: AdminListing) => {
    setActiveImgIdx(0);
    setDetail(listing);
    setDetailLoading(true);
    try {
      const full = await adminApi.getListingDetail(listing.id);
      setDetail(full);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load full details', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleModerate = async (id: string, nextStatus: string, reason?: string) => {
    try {
      await adminApi.moderateListing(id, { status: nextStatus, reason });
      notify(`Listing marked ${nextStatus}`, 'success');
      if (detail?.id === id) {
        const full = await adminApi.getListingDetail(id);
        setDetail((prev) => (prev?.id === id ? full : prev));
      }
      void load();
    } catch (err) {
      void load();
      notify(err instanceof Error ? err.message : 'Moderation failed', 'error');
    }
  };

  const handleBulk = async (ids: string[], nextStatus: string, reason?: string) => {
    if (ids.length === 0) return;
    try {
      const res = await adminApi.bulkModerateListings({
        listingIds: ids,
        status: nextStatus,
        reason,
      });
      notify(`${res.succeeded} listings marked ${nextStatus}`, 'success');
      if (res.failed > 0) {
        notify(
          `${res.failed} could not be changed: ${res.results.find((r) => r.error)?.error}`,
          'error',
        );
      }
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk action failed', 'error');
    }
  };

  const handleToggleFeatured = async (item: AdminListing) => {
    try {
      await adminApi.updateListing(item.id, { isFeatured: !item.isFeatured });
      notify(item.isFeatured ? 'Removed Featured badge' : 'Marked as Featured!', 'success');
      if (detail?.id === item.id) {
        setDetail((prev) => (prev ? { ...prev, isFeatured: !prev.isFeatured } : null));
      }
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    try {
      await adminApi.updateListing(editTarget.id, {
        title: editTitle,
        price: Number(editPrice),
      });
      notify('Listing updated', 'success');
      setEditTarget(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this ad? Buyers and the seller will no longer see it.')) return;
    try {
      await adminApi.deleteListing(id);
      notify('Listing deleted', 'info');
      if (detail?.id === id) setDetail(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleRemoveImage = async (listingId: string, imageId: string) => {
    if (!confirm('Remove this image from the listing?')) return;
    try {
      await adminApi.deleteListingImage(listingId, imageId);
      notify('Image removed from listing', 'info');
      setDetail((prev) => {
        if (!prev) return null;
        const nextImages = (prev.images ?? []).filter((img) => img.id !== imageId);
        return { ...prev, images: nextImages };
      });
      setActiveImgIdx(0);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove image', 'error');
    }
  };

  const handleRemoveVideo = async (listingId: string) => {
    if (!confirm('Remove the video from this listing?')) return;
    try {
      await adminApi.deleteListingVideo(listingId);
      notify('Video removed from listing', 'info');
      setDetail((prev) => (prev ? { ...prev, videoUrl: null } : null));
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove video', 'error');
    }
  };

  const toggleSelect = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const detailImages = detail?.images ?? [];
  const detailCan = detail ? actionsFor(detail) : null;
  const currentImg = detailImages[activeImgIdx] ?? detailImages[0];

  return (
    <PageShell
      backTo={shopId ? '/shops' : sellerId ? '/users' : undefined}
      title={
        shopId
          ? 'Shop Details'
          : sellerId
            ? 'User Profile'
            : 'Listings & Ad Moderation'
      }
      subtitle={
        shopId
          ? 'The shop and all its ads.'
          : sellerId
            ? 'The account and every ad it has posted.'
            : 'View listing photos, inspect complete user-style ad details, and moderate every marketplace or shop ad.'
      }
      actions={
        selected.length > 0 && (
          <div className="flex items-center gap-2 bg-[#14181c] text-white px-3 py-1.5 rounded-2xl">
            <span className="text-xs font-bold px-2">{selected.length} selected</span>
            <Button size="sm" onClick={() => handleBulk(selected, 'APPROVED')}>
              Approve All
            </Button>
            <Button size="sm" variant="crimson" onClick={() => setRejectTarget({ ids: selected, title: `${selected.length} listings` })}>
              Reject All
            </Button>
          </div>
        )
      }
    >
      {header}

      <div className="flex flex-wrap items-center gap-2">
        {(sellerId ? [...STATUS_TABS, DELETED_TAB] : STATUS_TABS).map((tab) => (
          <button
            key={tab.status}
            type="button"
            onClick={() => setStatus(tab.status)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              status === tab.status
                ? 'bg-[#176B45] text-white border-[#176B45]'
                : 'bg-white text-[#272B30] border-[#E5E6E1] hover:bg-[#F6F6F4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search listing title or description..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#176b45]"
            />
          </div>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">All Visibility</option>
            <option value="MARKETPLACE">Marketplace</option>
            <option value="SHOP_ONLY">Shop Only</option>
          </select>
          <Button onClick={() => void load()}>Search</Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="p-4 w-10">
                  <input
                    type="checkbox"
                    checked={
                      selected.length > 0 &&
                      selected.length === items.filter((i) => !i.deletedAt).length
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? items.filter((i) => !i.deletedAt).map((i) => i.id)
                          : [],
                      )
                    }
                  />
                </th>
                <th className="p-4">Photo & Listing</th>
                <th className="p-4">{sellerId ? 'Dates' : 'Seller'}</th>
                <th className="p-4">Price (PKR)</th>
                {!sellerId && <th className="p-4">Visibility</th>}
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    Loading listings...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    No listings match your filters.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const thumb = item.images?.[0]?.url;
                  const imgCount = item.images?.length ?? 0;
                  const can = actionsFor(item);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4">
                        <input
                          type="checkbox"
                          checked={selected.includes(item.id)}
                          disabled={Boolean(item.deletedAt)}
                          onChange={() => toggleSelect(item.id)}
                        />
                      </td>
                      <td className={`p-4 max-w-sm ${sellerId ? 'min-w-[230px]' : ''}`}>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void openFullDetail(item)}
                            className="relative w-16 h-14 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 group cursor-pointer"
                            title="View Complete Ad"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={item.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                            )}
                            {imgCount > 1 && (
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold">
                                +{imgCount - 1}
                              </span>
                            )}
                          </button>

                          <div className="min-w-0" data-no-translate="true">
                            <button
                              type="button"
                              onClick={() => void openFullDetail(item)}
                              className={`text-start font-bold text-[#14181c] hover:text-[#176b45] transition-colors cursor-pointer ${
                                sellerId ? 'line-clamp-2' : 'line-clamp-1'
                              }`}
                            >
                              {item.title}
                            </button>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="text-xs text-slate-500">
                                {item.category?.name} • {item.area}, {item.district}
                              </span>
                              {item.isFeatured && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#d99a35]/20 text-[#9a6700]">
                                  FEATURED
                                </span>
                              )}
                            </div>
                            {statusNote(item) && (
                              <p className="mt-1 text-xs font-semibold text-[#c81010]">
                                {statusNote(item)}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      {sellerId ? (
                        <td className="p-4 text-xs text-slate-600 whitespace-nowrap">
                          <AdDate label="Posted on" value={item.createdAt} />
                          {STATUS_DATE_LABELS[shownStatus(item)] && (
                            <AdDate
                              label={STATUS_DATE_LABELS[shownStatus(item)]}
                              value={item.statusChangedAt}
                            />
                          )}
                          {item.status === 'APPROVED' && !item.deletedAt && (
                            <AdDate label="Expires on" value={item.expiresAt} />
                          )}
                        </td>
                      ) : (
                        <td className="p-4" data-no-translate="true">
                          <p className="font-semibold text-slate-800">{item.seller?.name}</p>
                          <p className="text-xs text-slate-500">{item.seller?.email}</p>
                        </td>
                      )}
                      <td className="p-4 font-bold text-[#176b45] whitespace-nowrap">
                        PKR {item.price.toLocaleString('en-US')}
                      </td>
                      {!sellerId && (
                        <td className="p-4">
                          <StatusBadge status={item.visibility} />
                        </td>
                      )}
                      <td className="p-4">
                        <StatusBadge status={shownStatus(item)} />
                        {sellerId && item.visibility === 'SHOP_ONLY' && (
                          <div className="mt-1">
                            <StatusBadge status={item.visibility} />
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => void openFullDetail(item)}
                            title="View Full Ad Detail"
                            className="p-1.5 rounded-lg text-[#176b45] hover:bg-emerald-50 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {can.approve && (
                            <button
                              onClick={() => handleModerate(item.id, 'APPROVED')}
                              title={item.status === 'PAUSED' ? 'Resume' : 'Approve'}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {can.reject && (
                            <button
                              onClick={() => {
                                setRejectTarget({ ids: [item.id], title: item.title });
                              }}
                              title="Reject"
                              className="p-1.5 rounded-lg text-[#c81010] hover:bg-red-50 cursor-pointer"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          {can.pause && (
                            <button
                              onClick={() => handleModerate(item.id, 'PAUSED')}
                              title="Pause"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <PauseCircle className="w-4 h-4" />
                            </button>
                          )}
                          {can.feature && (
                            <button
                              onClick={() => handleToggleFeatured(item)}
                              title="Toggle Featured"
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                item.isFeatured
                                  ? 'text-[#d99a35] bg-amber-50'
                                  : 'text-slate-400 hover:bg-slate-100'
                              }`}
                            >
                              <Star className="w-4 h-4" />
                            </button>
                          )}
                          {can.edit && (
                            <button
                              onClick={() => {
                                setEditTarget(item);
                                setEditTitle(item.title);
                                setEditPrice(String(item.price));
                              }}
                              title="Edit"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {can.remove && (
                            <button
                              onClick={() => handleDelete(item.id)}
                              title="Delete"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#c81010] hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-end gap-3 p-3 border-t border-slate-200 text-xs font-semibold text-slate-600">
            <span data-no-translate="true">
              {page} / {pages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Card>

      {/* Complete User-Style Listing Detail Preview Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Complete Listing Preview"
        maxWidth="max-w-4xl"
      >
        {detail && detailCan && (
          <div className="space-y-6">
            {/* Gallery + Key Pricing & Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Left: Photo Carousel & Video */}
              <div className="lg:col-span-3 space-y-3">
                <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#14181c] border border-slate-200">
                  {currentImg ? (
                    <>
                      <img
                        src={currentImg.url}
                        alt={detail.title}
                        className="w-full h-full object-contain"
                      />
                      {detailImages.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveImgIdx(
                                (i) => (i - 1 + detailImages.length) % detailImages.length,
                              )
                            }
                            className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveImgIdx((i) => (i + 1) % detailImages.length)
                            }
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </>
                      )}
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-xs font-bold">
                          {activeImgIdx + 1} / {detailImages.length}
                        </span>
                        {currentImg.isMain && (
                          <span className="px-2.5 py-1 rounded-full bg-[#176b45] text-white text-[10px] font-bold">
                            MAIN PHOTO
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(detail.id, currentImg.id)}
                        className="absolute top-3 right-3 px-2.5 py-1.5 rounded-xl bg-[#c81010]/90 hover:bg-[#c81010] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Photo
                      </button>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                      <ImageIcon className="w-10 h-10" />
                      <span className="text-xs font-medium">No photos uploaded</span>
                    </div>
                  )}
                </div>

                {/* Thumbnail Strip */}
                {detailImages.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {detailImages.map((img, idx) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setActiveImgIdx(idx)}
                        className={`w-16 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                          idx === activeImgIdx
                            ? 'border-[#176b45] scale-105'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={img.url} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Video Preview if attached */}
                {detail.videoUrl && (
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#14181c] flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-[#176b45]" />
                        Attached Video
                      </span>
                      <Button
                        size="sm"
                        variant="crimson"
                        onClick={() => handleRemoveVideo(detail.id)}
                      >
                        Remove Video
                      </Button>
                    </div>
                    <video
                      src={detail.videoUrl}
                      controls
                      className="w-full max-h-56 rounded-xl bg-black"
                    />
                  </div>
                )}
              </div>

              {/* Right: Ad Summary, Price, Location, Seller */}
              <div className="lg:col-span-2 space-y-4">
                <div className="p-4 rounded-2xl bg-[#ECEFE9]/70 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={shownStatus(detail)} />
                    <StatusBadge status={detail.visibility} />
                    {detail.isFeatured && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#d99a35]/20 text-[#9a6700]">
                        FEATURED
                      </span>
                    )}
                  </div>
                  <p className="text-2xl font-extrabold text-[#176b45]">
                    PKR {detail.price.toLocaleString('en-US')}
                    {detail.isNegotiable && (
                      <span className="ml-2 text-xs font-semibold text-slate-500">
                        (Negotiable)
                      </span>
                    )}
                  </p>
                  <h4
                    data-no-translate="true"
                    className="text-base font-bold text-[#14181c] leading-snug"
                  >
                    {detail.title}
                  </h4>
                  {detail.titleUr && (
                    <p
                      data-no-translate="true"
                      dir="rtl"
                      className="text-sm font-semibold text-slate-700"
                    >
                      {detail.titleUr}
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2 text-slate-700" data-no-translate="true">
                    <MapPin className="w-4 h-4 text-[#176b45] shrink-0" />
                    <span className="font-semibold">
                      {detail.area}, {detail.district}, {detail.province}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Posted {formatDateTime(detail.createdAt)} •{' '}
                      {detail.viewsCount} views
                    </span>
                  </div>
                  {detail.contactPhone && (
                    <div className="flex items-center gap-2 text-slate-700">
                      <Phone className="w-4 h-4 text-[#176b45] shrink-0" />
                      <span>Call: {detail.contactPhone}</span>
                    </div>
                  )}
                  {detail.whatsappPhone && (
                    <div className="flex items-center gap-2 text-slate-700">
                      <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>WhatsApp: {detail.whatsappPhone}</span>
                    </div>
                  )}
                </div>

                {/* Seller Card */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Seller Information
                  </p>
                  <div className="flex items-center gap-1.5" data-no-translate="true">
                    <span className="font-bold text-sm text-[#14181c]">
                      {detail.seller?.name}
                    </span>
                    {detail.seller?.isVerified && (
                      <BadgeCheck className="w-4 h-4 text-blue-600" />
                    )}
                  </div>
                  <p className="text-xs text-slate-500" data-no-translate="true">
                    {detail.seller?.email || 'No email'}
                    {detail.seller?.phone ? ` • ${detail.seller.phone}` : ''}
                  </p>
                  {detail.shop && (
                    <p
                      data-no-translate="true"
                      className="text-xs font-semibold text-[#176b45] flex items-center gap-1 pt-1"
                    >
                      <Store className="w-3.5 h-3.5" />
                      {detail.shop.name}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Description & Attributes */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Description
                </h5>
                <p
                  data-no-translate="true"
                  className="text-sm text-slate-800 whitespace-pre-line leading-relaxed"
                >
                  {detail.description}
                </p>
                {detail.descriptionUr && (
                  <p
                    data-no-translate="true"
                    dir="rtl"
                    className="text-sm text-slate-700 pt-2 border-t border-slate-200 leading-relaxed"
                  >
                    {detail.descriptionUr}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Specifications
                </h5>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Category</span>
                    <span className="font-bold text-[#14181c]" data-no-translate="true">
                      {detail.category?.name}
                      {detail.subcategory ? ` / ${detail.subcategory.name}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Condition</span>
                    <span className="font-bold text-[#14181c]" data-no-translate="true">{detail.condition}</span>
                  </div>
                  {detail.brand && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Brand</span>
                      <span className="font-bold text-[#14181c]" data-no-translate="true">{detail.brand}</span>
                    </div>
                  )}
                  {(detail.attributes ?? []).map((attr, idx) => (
                    <div key={idx} className="flex justify-between" data-no-translate="true">
                      <span className="text-slate-500">{attr.attributeKey}</span>
                      <span className="font-bold text-[#14181c]">
                        {attr.attributeValue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {statusNote(detail) && (
              <div className="p-4 rounded-2xl bg-red-50/60 border border-red-200 text-xs font-semibold text-[#c81010]">
                {statusNote(detail)}
              </div>
            )}

            {/* Reports & Moderation History */}
            {!detailLoading &&
              ((detail.reports && detail.reports.length > 0) ||
                (detail.moderationHistory && detail.moderationHistory.length > 0)) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {detail.reports && detail.reports.length > 0 && (
                    <div className="p-4 rounded-2xl bg-red-50/60 border border-red-200 space-y-2">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-[#c81010] flex items-center gap-1.5">
                        <Flag className="w-3.5 h-3.5" />
                        Filed Reports ({detail.reports.length})
                      </h5>
                      {detail.reports.map((r) => (
                        <div key={r.id} className="text-xs bg-white p-2.5 rounded-xl border border-red-100">
                          <span className="font-bold text-[#c81010]">{r.reason}</span>:{' '}
                          {r.details || 'No details'}
                        </div>
                      ))}
                    </div>
                  )}
                  {detail.moderationHistory && detail.moderationHistory.length > 0 && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Moderation History
                      </h5>
                      {detail.moderationHistory.map((m) => (
                        <div key={m.id} className="text-xs flex justify-between gap-2">
                          <span>
                            <strong>{m.previousStatus}</strong> →{' '}
                            <strong className="text-[#176b45]">{m.newStatus}</strong>
                            {m.reason ? ` (${m.reason})` : ''}
                          </span>
                          <span className="text-slate-400">
                            {formatDateTime(m.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            {/* Direct Admin Control Footer */}
            {detailCan.isFinal && (
              <p className="text-xs font-semibold text-slate-500">
                {detail.deletedAt
                  ? 'This ad was deleted.'
                  : detail.status === 'SOLD'
                  ? 'This ad is sold. Its status cannot be changed.'
                  : 'This ad was rejected. The seller has to publish a new ad.'}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200">
              <div className="flex flex-wrap gap-2">
                {detailCan.approve && (
                  <Button onClick={() => handleModerate(detail.id, 'APPROVED')}>
                    <CheckCircle2 className="w-4 h-4" />
                    {detail.status === 'PAUSED' ? 'Resume Ad' : 'Approve Ad'}
                  </Button>
                )}
                {detailCan.reject && (
                  <Button
                    variant="crimson"
                    onClick={() =>
                      setRejectTarget({ ids: [detail.id], title: detail.title })
                    }
                  >
                    <XCircle className="w-4 h-4" />
                    Reject Ad
                  </Button>
                )}
                {detailCan.feature && (
                  <Button variant="outline" onClick={() => handleToggleFeatured(detail)}>
                    <Star className="w-4 h-4 text-[#d99a35]" />
                    {detail.isFeatured ? 'Unfeature' : 'Mark Featured'}
                  </Button>
                )}
                {detailCan.pause && (
                  <Button
                    variant="outline"
                    onClick={() => handleModerate(detail.id, 'PAUSED')}
                  >
                    <PauseCircle className="w-4 h-4" />
                    Pause
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {hasRole('ADMIN', 'SUPER_ADMIN') && detail.seller && (
                  <Button variant="outline" onClick={() => setRestrictTarget(detail.seller)}>
                    <Ban className="w-4 h-4 text-[#c81010]" />
                    Block or Delete Seller
                  </Button>
                )}
                {detailCan.remove && (
                  <Button variant="ghost" onClick={() => handleDelete(detail.id)}>
                    <Trash2 className="w-4 h-4 text-[#c81010]" />
                    Delete Ad
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <RejectModal
        title={rejectTarget?.title ?? null}
        onClose={() => setRejectTarget(null)}
        onReject={(reason) => {
          const ids = rejectTarget?.ids ?? [];
          setRejectTarget(null);
          if (ids.length === 1) void handleModerate(ids[0], 'REJECTED', reason);
          else void handleBulk(ids, 'REJECTED', reason);
        }}
      />

      <RestrictUserModal
        user={restrictTarget}
        onClose={() => setRestrictTarget(null)}
        onDone={() => void load()}
      />

      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Admin Quick Edit Listing"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Title</label>
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Price (PKR)</label>
            <input
              type="number"
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit}>Save Changes</Button>
          </div>
        </div>
      </Modal>
    </PageShell>
  );
}
