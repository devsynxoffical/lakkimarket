import React, { useState } from 'react';
import { FolderTree, MapPin, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { shrinkImage } from '../lib/shrinkImage';
import { adminApi } from '../lib/api';
import { useLiveData, useDebounced } from '../hooks/useLiveData';
import { useToast } from '../context/ToastContext';
import type { AdminBanner, AdminCategory, AdminLocation } from '../types/admin';
import { Button, Card, Modal, PageShell, StatusBadge } from '../components/ui';

const EMPTY_BANNER = {
  title: '',
  titleUr: '',
  subtitle: '',
  subtitleUr: '',
  badgeText: '',
  imageUrl: '',
  imagePublicId: null as string | null,
  actionType: 'NONE' as AdminBanner['actionType'],
  actionTarget: '',
  colorFrom: '#176B45',
  colorTo: '#0C3B26',
  sortOrder: '0',
};

const bannerColors = (value: string | null) => {
  const [from = '#176B45', to = from] = (value || '#176B45').split('|');
  return { from, to };
};

const BANNER_INPUT = 'w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white';

function BannerField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-bold text-slate-600 mb-1">{label}</span>
      {children}
    </label>
  );
}

export function BannersPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<AdminBanner[]>([]);
  // 'NEW' while adding a banner.
  const [target, setTarget] = useState<AdminBanner | 'NEW' | null>(null);
  const [form, setForm] = useState(EMPTY_BANNER);
  const set = (changes: Partial<typeof EMPTY_BANNER>) =>
    setForm((current) => ({ ...current, ...changes }));
  const [uploading, setUploading] = useState(false);

  const { loading, reload: load } = useLiveData(
    () => adminApi.listBanners(),
    setItems,
    [],
    'Failed to load banners',
  );

  const openNew = () => {
    const last = Math.max(-1, ...items.map((b) => b.sortOrder));
    setForm({ ...EMPTY_BANNER, sortOrder: String(last + 1) });
    setTarget('NEW');
  };

  const openEdit = (b: AdminBanner) => {
    const { from, to } = bannerColors(b.backgroundColor);
    setForm({
      title: b.title,
      titleUr: b.titleUr ?? '',
      subtitle: b.subtitle ?? '',
      subtitleUr: b.subtitleUr ?? '',
      badgeText: b.badgeText ?? '',
      imageUrl: b.imageUrl,
      imagePublicId: b.imagePublicId,
      actionType: b.actionType,
      actionTarget: b.actionTarget ?? '',
      colorFrom: from,
      colorTo: to,
      sortOrder: String(b.sortOrder),
    });
    setTarget(b);
  };

  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      notify(done, 'success');
      setTarget(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handlePicture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Lets the same file be chosen again after an error.
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const { url, publicId } = await adminApi.uploadBannerImage(await shrinkImage(file));
      set({ imageUrl: url, imagePublicId: publicId });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    if (!form.imageUrl) {
      notify('Please choose a picture', 'error');
      return;
    }
    const { colorFrom, colorTo, sortOrder, ...rest } = form;
    const payload = {
      ...rest,
      backgroundColor: `${colorFrom}|${colorTo}`,
      sortOrder: Number(sortOrder) || 0,
    };
    void run(
      () =>
        target === 'NEW' || !target
          ? adminApi.createBanner({ ...payload, isActive: true })
          : adminApi.updateBanner(target.id, payload),
      'Banner saved',
    );
  };

  return (
    <PageShell
      title="Promotional Banners & Sliders"
      subtitle="The slides on the app's Home screen, in the order users see them."
      actions={
        <Button onClick={openNew}>
          <Plus className="w-4 h-4" />
          New Banner
        </Button>
      }
    >
      {items.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-500">
          {loading ? 'Loading banners...' : 'No banners. The app shows no slides on Home.'}
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {items.map((b, index) => {
          const { from, to } = bannerColors(b.backgroundColor);
          return (
            <Card key={b.id} className="overflow-hidden">
              <div
                className={`p-4 text-white flex items-center gap-4 ${b.isActive ? '' : 'opacity-50'}`}
                style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
              >
                <div className="flex-1 min-w-0" data-no-translate="true">
                  {b.badgeText && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white/20 mb-2">
                      {b.badgeText}
                    </span>
                  )}
                  <h3 dir="auto" className="text-lg font-extrabold">{b.title}</h3>
                  {b.subtitle && (
                    <p dir="auto" className="text-sm text-white/85 mt-0.5">{b.subtitle}</p>
                  )}
                  {b.titleUr && b.titleUr !== b.title && (
                    <p dir="rtl" className="text-sm text-white/85 mt-2">{b.titleUr}</p>
                  )}
                </div>
                <img
                  src={b.imageUrl}
                  alt=""
                  className="w-32 h-24 sm:w-40 sm:h-28 shrink-0 rounded-xl object-cover bg-white/10"
                />
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-white">
                <div className="flex items-center gap-2">
                  <span>
                    <span>Slide</span>{' '}
                    <strong data-no-translate="true">{index + 1}</strong>
                  </span>
                  <StatusBadge status={b.isActive ? 'ACTIVE' : 'HIDDEN'} />
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(b)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      run(
                        () => adminApi.updateBanner(b.id, { isActive: !b.isActive }),
                        b.isActive ? 'Banner hidden' : 'Banner shown',
                      )
                    }
                  >
                    {b.isActive ? 'Hide' : 'Show'}
                  </Button>
                  <Button
                    size="sm"
                    variant="crimson"
                    title="Delete"
                    onClick={() => {
                      if (window.confirm(`Delete the banner "${b.title}"?`)) {
                        void run(() => adminApi.deleteBanner(b.id), 'Banner deleted');
                      }
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title={target === 'NEW' ? 'Create Promotional Banner' : 'Edit Banner'}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BannerField label="Title">
              <input className={BANNER_INPUT} value={form.title} onChange={(e) => set({ title: e.target.value })} />
            </BannerField>
            <BannerField label="Title in Urdu">
              <input dir="rtl" className={BANNER_INPUT} value={form.titleUr} onChange={(e) => set({ titleUr: e.target.value })} />
            </BannerField>
            <BannerField label="Subtitle">
              <input className={BANNER_INPUT} value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} />
            </BannerField>
            <BannerField label="Subtitle in Urdu">
              <input dir="rtl" className={BANNER_INPUT} value={form.subtitleUr} onChange={(e) => set({ subtitleUr: e.target.value })} />
            </BannerField>
          </div>
          <div>
            <span className="block text-xs font-bold text-slate-600 mb-1">Picture</span>
            <div className="flex items-center gap-3">
              {form.imageUrl ? (
                <img
                  src={form.imageUrl}
                  alt=""
                  className="w-32 h-24 shrink-0 rounded-xl object-cover border border-slate-200"
                />
              ) : (
                <div className="w-32 h-24 shrink-0 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                  No picture
                </div>
              )}
              <div className="space-y-1.5">
                <label
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold focus-within:ring-2 focus-within:ring-[#176B45] ${uploading ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? 'Uploading...' : 'Choose Picture'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={uploading}
                    onChange={handlePicture}
                  />
                </label>
                <p className="text-xs text-slate-500">A wide picture looks best.</p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <BannerField label="Badge">
              <input className={BANNER_INPUT} value={form.badgeText} onChange={(e) => set({ badgeText: e.target.value })} />
            </BannerField>
            <BannerField label="First color">
              <input type="color" className="w-full h-10 rounded-xl border border-slate-300 p-1" value={form.colorFrom} onChange={(e) => set({ colorFrom: e.target.value })} />
            </BannerField>
            <BannerField label="Second color">
              <input type="color" className="w-full h-10 rounded-xl border border-slate-300 p-1" value={form.colorTo} onChange={(e) => set({ colorTo: e.target.value })} />
            </BannerField>
            <BannerField label="Order (lowest first)">
              <input type="number" min={0} className={BANNER_INPUT} value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
            </BannerField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BannerField label="When tapped">
              <select
                className={BANNER_INPUT}
                value={form.actionType}
                onChange={(e) => set({ actionType: e.target.value as AdminBanner['actionType'] })}
              >
                <option value="NONE">No Action</option>
                <option value="CATEGORY">Open Category</option>
                <option value="SHOP">Open Shop</option>
                <option value="LISTING">Open Listing</option>
                <option value="URL">External URL</option>
              </select>
            </BannerField>
            {form.actionType !== 'NONE' && (
              <BannerField label="Category name, ID or link">
                <input className={BANNER_INPUT} value={form.actionTarget} onChange={(e) => set({ actionTarget: e.target.value })} />
              </BannerField>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button onClick={handleSave} disabled={uploading}>Save Banner</Button>
          </div>
        </div>
      </Modal>
    </PageShell>
  );
}

export function CategoriesPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<AdminCategory[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [parentId, setParentId] = useState('');
  const [editTarget, setEditTarget] = useState<AdminCategory | null>(null);
  const [editName, setEditName] = useState('');
  const [sortOrder, setSortOrder] = useState('0');

  const { reload: load } = useLiveData(
    () => adminApi.listCategories(),
    setItems,
    [],
    'Failed to load categories',
  );

  const saveCategory = async (
    id: string,
    changes: { name?: string; isActive?: boolean },
  ) => {
    try {
      await adminApi.updateCategory(id, changes);
      notify('Category updated', 'success');
      setEditTarget(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleCreate = async () => {
    try {
      await adminApi.createCategory({
        name,
        slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        parentId: parentId || null,
        sortOrder: Number(sortOrder) || 0,
      });
      notify('Category added!', 'success');
      setOpen(false);
      setName('');
      setSlug('');
      setParentId('');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Create failed', 'error');
    }
  };

  return (
    <PageShell
      title="Categories & Subcategories"
      subtitle="Full control over marketplace category hierarchy, sort order, and active state."
      actions={
        <Button onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" />
          Add Category
        </Button>
      }
    >
      <div className="space-y-3">
        {items.map((cat) => (
          <Card key={cat.id} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#176b45]/10 text-[#176b45]">
                  <FolderTree className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-[#14181c]">{cat.name}</h3>
                    <span className="font-mono text-xs text-slate-400">/{cat.slug}</span>
                    <StatusBadge status={cat.isActive ? 'ACTIVE' : 'PAUSED'} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Sort Order: {cat.sortOrder} • {cat.subcategories?.length ?? 0} subcategories
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void saveCategory(cat.id, { isActive: !cat.isActive })}
              >
                {cat.isActive ? 'Disable' : 'Enable'}
              </Button>
            </div>
            {cat.subcategories && cat.subcategories.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                {cat.subcategories.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    title="Rename or hide"
                    onClick={() => {
                      setEditTarget(sub);
                      setEditName(sub.name);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer hover:bg-slate-200 ${
                      sub.isActive
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-white text-slate-400 line-through border border-dashed border-slate-300'
                    }`}
                  >
                    {sub.name}
                    <Pencil className="w-3 h-3 text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      <Modal
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title="Edit Subcategory"
      >
        <div className="space-y-3">
          <input
            value={editName}
            maxLength={80}
            onChange={(e) => setEditName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() =>
                void saveCategory(editTarget!.id, { isActive: !editTarget!.isActive })
              }
            >
              {editTarget?.isActive ? 'Hide in App' : 'Show in App'}
            </Button>
            <Button
              disabled={editName.trim().length < 2}
              onClick={() => void saveCategory(editTarget!.id, { name: editName.trim() })}
            >
              Save Name
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Category / Subcategory">
        <div className="space-y-3">
          <input
            placeholder="Category Name (e.g. Solar Panels)"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <input
            placeholder="URL Slug (lowercase-with-hyphens)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
          />
          <select
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">Top-Level Category</option>
            {items.map((c) => (
              <option key={c.id} value={c.id}>
                Subcategory of: {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Sort Order"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate}>Create</Button>
          </div>
        </div>
      </Modal>
    </PageShell>
  );
}

export function LocationsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<AdminLocation[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    province: 'KPK',
    district: 'Lakki Marwat',
    city: 'Lakki Marwat',
    area: '',
    latitude: '32.6079',
    longitude: '70.9114',
  });

  const search = useDebounced(q);
  const { reload: load } = useLiveData(
    () => adminApi.listLocations({ q: search }),
    setItems,
    [search],
    'Failed to load locations',
  );

  const handleCreate = async () => {
    try {
      await adminApi.createLocation({
        province: form.province,
        district: form.district,
        city: form.city,
        area: form.area,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        isActive: true,
      });
      notify('Location added!', 'success');
      setOpen(false);
      setForm({ ...form, area: '' });
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Create failed', 'error');
    }
  };

  return (
    <PageShell
      title="Pakistan Locations Directory"
      subtitle="Add, edit, or deactivate provinces, districts, cities, and areas without releasing an app update."
      actions={
        <Button onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" />
          Add Area
        </Button>
      }
    >
      <Card className="p-4 flex gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search province, district, city, or area..."
          className="flex-1 px-4 py-2 rounded-xl border border-slate-300 text-sm"
        />
        <Button onClick={() => void load()}>Search</Button>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="p-4">Province</th>
                <th className="p-4">District</th>
                <th className="p-4">City / Area</th>
                <th className="p-4">Coordinates</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((loc) => (
                <tr key={loc.id} className="hover:bg-slate-50">
                  <td className="p-4 font-semibold">{loc.province}</td>
                  <td className="p-4">{loc.district}</td>
                  <td className="p-4">
                    <span className="font-bold text-[#14181c]">{loc.area}</span>
                    <span className="text-xs text-slate-500 ml-1.5">({loc.city})</span>
                  </td>
                  <td className="p-4 font-mono text-xs text-slate-500">
                    {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                  </td>
                  <td className="p-4">
                    <StatusBadge status={loc.isActive ? 'ACTIVE' : 'PAUSED'} />
                  </td>
                  <td className="p-4 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await adminApi.updateLocation(loc.id, { isActive: !loc.isActive });
                        notify('Location updated', 'success');
                        void load();
                      }}
                    >
                      {loc.isActive ? 'Disable' : 'Enable'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Pakistan Location">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Province"
              value={form.province}
              onChange={(e) => setForm({ ...form, province: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              placeholder="District"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              placeholder="Area / Town"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.0001"
              placeholder="Latitude"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              type="number"
              step="0.0001"
              placeholder="Longitude"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate}>
              <MapPin className="w-4 h-4" />
              Save Location
            </Button>
          </div>
        </div>
      </Modal>
    </PageShell>
  );
}
