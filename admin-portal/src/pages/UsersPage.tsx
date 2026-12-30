import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Search,
  Shield,
  ShieldPlus,
  Sliders,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { adminApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useLiveData, useDebounced } from '../hooks/useLiveData';
import { RestrictUserModal } from '../components/ModerationModals';
import { FreeAds } from '../components/FreeAds';
import { useToast } from '../context/ToastContext';
import type { AdminUser, RoleName } from '../types/admin';
import { Button, Card, Modal, PageShell, StatusBadge } from '../components/ui';

const ALL_ROLES: RoleName[] = ['USER', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN'];
const STAFF_ROLES: RoleName[] = ['MODERATOR', 'ADMIN', 'SUPER_ADMIN'];

function isStaffUser(u: AdminUser): boolean {
  return u.roles.some((r) => STAFF_ROLES.includes(r));
}

export function UsersPage() {
  const { hasRole } = useAuth();
  const { isUrdu } = usePreferences();
  const { notify } = useToast();
  const [items, setItems] = useState<AdminUser[]>([]);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'CUSTOMERS' | 'ADMINS'>('ALL');

  const [quotaTarget, setQuotaTarget] = useState<AdminUser | null>(null);
  const [bonusAds, setBonusAds] = useState('0');
  const [usedAds, setUsedAds] = useState('0');
  const [isVerified, setIsVerified] = useState(false);

  const [restrictTarget, setRestrictTarget] = useState<AdminUser | null>(null);
  const [roleTarget, setRoleTarget] = useState<AdminUser | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<RoleName[]>([]);

  // Create User / Admin Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<RoleName>('USER');
  const [showNewPass, setShowNewPass] = useState(false);
  const [creating, setCreating] = useState(false);

  const openCreateModal = (defaultRole: RoleName) => {
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewPhone('');
    setNewRole(defaultRole);
    setShowNewPass(false);
    setCreateOpen(true);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await adminApi.createUser({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        phone: newPhone.trim() || undefined,
        role: newRole,
        isVerified: newRole !== 'USER',
      });
      notify(
        newRole === 'USER'
          ? isUrdu
            ? 'صارف کا اکاؤنٹ بن گیا'
            : 'Customer account created successfully'
          : isUrdu
            ? 'ایڈمن اکاؤنٹ بن گیا'
            : `Admin account (${newRole}) created successfully`,
        'success',
      );
      setCreateOpen(false);
      void load();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to create account',
        'error',
      );
    } finally {
      setCreating(false);
    }
  };

  const customersCount = useMemo(
    () => items.filter((u) => !isStaffUser(u)).length,
    [items],
  );
  const adminsCount = useMemo(
    () => items.filter((u) => isStaffUser(u)).length,
    [items],
  );
  const filteredItems = useMemo(() => {
    if (activeTab === 'CUSTOMERS') return items.filter((u) => !isStaffUser(u));
    if (activeTab === 'ADMINS') return items.filter((u) => isStaffUser(u));
    return items;
  }, [items, activeTab]);

  const search = useDebounced(q);
  const { loading, reload: load } = useLiveData(
    () => adminApi.listUsers({ status, q: search, limit: 50 }),
    (res) => setItems(res.items),
    [status, search],
    'Failed to load users',
  );

  const handleStatus = async (id: string, nextStatus: 'ACTIVE') => {
    try {
      await adminApi.updateUserStatus(id, { status: nextStatus });
      notify(`User status set to ${nextStatus}`, 'success');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleSaveQuota = async () => {
    if (!quotaTarget) return;
    try {
      await adminApi.updateUserQuota(quotaTarget.id, {
        freeAdsBonus: Number(bonusAds),
        freeAdsUsed: Number(usedAds),
        isVerified,
      });
      notify('User quota & verification updated', 'success');
      setQuotaTarget(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleSaveRoles = async () => {
    if (!roleTarget || selectedRoles.length === 0) return;
    try {
      await adminApi.updateUserRoles(roleTarget.id, selectedRoles);
      notify('Staff roles updated', 'success');
      setRoleTarget(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Role update failed', 'error');
    }
  };

  return (
    <PageShell
      title="Users & Staff RBAC"
      subtitle="Manage accounts, grant blue verification ticks, adjust free-ad quotas, and assign staff roles."
      actions={
        <>
          <Button variant="outline" onClick={() => openCreateModal('USER')}>
            <UserPlus className="w-4 h-4" />
            {isUrdu ? 'نیا صارف شامل کریں' : 'Add User'}
          </Button>
          {hasRole('SUPER_ADMIN') && (
            <Button onClick={() => openCreateModal('ADMIN')}>
              <ShieldPlus className="w-4 h-4" />
              {isUrdu ? 'نیا ایڈمن شامل کریں' : 'Add Admin'}
            </Button>
          )}
        </>
      }
    >
      {/* Separate Tabs: All Users / Customers / Admins & Staff */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            {
              key: 'ALL',
              label: isUrdu ? 'تمام اکاؤنٹس' : 'All Registered',
              count: items.length,
            },
            {
              key: 'CUSTOMERS',
              label: isUrdu ? 'صارفین / گاہک' : 'App Users & Customers',
              count: customersCount,
            },
            {
              key: 'ADMINS',
              label: isUrdu ? 'ایڈمنز اور اسٹاف' : 'Admins & Staff',
              count: adminsCount,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#176B45] text-white border-[#176B45]'
                  : 'bg-white text-[#272B30] border-[#E5E6E1] hover:bg-[#F6F6F4]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                  active ? 'bg-white/20 text-white' : 'bg-[#F4F5F2] text-[#5B616A]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, email, or phone..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#176b45]"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="BLOCKED">Blocked</option>
          </select>
          <Button onClick={() => void load()}>Search</Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="p-4">User</th>
                <th className="p-4">Roles</th>
                <th className="p-4">Free Ads</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    Loading users...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    {isUrdu ? 'اس ٹیب میں کوئی اکاؤنٹ نہیں ملا۔' : 'No accounts found in this tab.'}
                  </td>
                </tr>
              ) : (
                filteredItems.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80">
                    <td className="p-4" data-no-translate="true">
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/users/${u.id}`}
                          className="font-bold text-[#14181c] hover:text-[#176b45]"
                        >
                          {u.name}
                        </Link>
                        {u.isVerified && (
                          <BadgeCheck className="w-4 h-4 text-blue-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {u.email || 'No email'} • {u.phone || 'No phone'}
                      </p>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span
                            key={r}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              r === 'SUPER_ADMIN'
                                ? 'bg-[#c81010] text-white'
                                : r === 'ADMIN'
                                  ? 'bg-[#176b45] text-white'
                                  : r === 'MODERATOR'
                                    ? 'bg-[#14181c] text-white'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-4 text-xs text-slate-700 font-semibold">
                      <FreeAds user={u} />
                    </td>
                    <td className="p-4">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/users/${u.id}`}
                          title="View Profile & Ads"
                          aria-label="View Profile & Ads"
                          className="p-1.5 rounded-lg text-[#176b45] hover:bg-emerald-50"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {u.isProtected ? (
                          <span
                            title={
                              isUrdu
                                ? 'محفوظ سپر ایڈمن اکاؤنٹ (حذف یا معطل نہیں ہو سکتا)'
                                : 'Protected Super Admin (cannot be deleted or suspended)'
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#F4F5F2] text-[#5B616A] border border-[#E5E6E1]"
                          >
                            <Lock className="w-3 h-3" />
                            {isUrdu ? 'محفوظ' : 'Protected'}
                          </span>
                        ) : (
                          <>
                            {u.status !== 'ACTIVE' ? (
                              <button
                                onClick={() => handleStatus(u.id, 'ACTIVE')}
                                title="Activate"
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => setRestrictTarget(u)}
                                title="Block or Delete User"
                                className="p-1.5 rounded-lg text-[#c81010] hover:bg-red-50 cursor-pointer"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setQuotaTarget(u);
                                setBonusAds(String(u.freeAdsBonus ?? 0));
                                setUsedAds(String(u.freeAdsUsed ?? 0));
                                setIsVerified(u.isVerified);
                              }}
                              title="Quota & Verification"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Sliders className="w-4 h-4" />
                            </button>
                            {hasRole('SUPER_ADMIN') && (
                              <button
                                onClick={() => {
                                  setRoleTarget(u);
                                  setSelectedRoles([...u.roles]);
                                }}
                                title="Assign Roles"
                                className="p-1.5 rounded-lg text-[#176b45] hover:bg-emerald-50 cursor-pointer"
                              >
                                <Shield className="w-4 h-4" />
                              </button>
                            )}
                            {u.status !== 'ACTIVE' && (
                              <button
                                onClick={() => setRestrictTarget(u)}
                                title="Delete User"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#c81010] hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(quotaTarget)}
        onClose={() => setQuotaTarget(null)}
        title={`Quota & Verification — ${quotaTarget?.name}`}
      >
        <div className="space-y-4">
          {(quotaTarget?.adQuota?.waiting ?? 0) > 0 && (
            <p className="text-xs text-slate-500">
              Ads waiting for approval are counted on top of this number.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Free Ads Used
              </label>
              <input
                type="number"
                value={usedAds}
                onChange={(e) => setUsedAds(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Bonus Free Ads
              </label>
              <input
                type="number"
                value={bonusAds}
                onChange={(e) => setBonusAds(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isVerified}
              onChange={(e) => setIsVerified(e.target.checked)}
              className="w-4 h-4 accent-[#176b45]"
            />
            <span className="text-sm font-semibold text-slate-800">
              Verified Blue Tick Badge
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setQuotaTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveQuota}>Save Changes</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title={`Assign Staff Roles — ${roleTarget?.name}`}
      >
        <div className="space-y-2.5">
          {ALL_ROLES.map((r) => (
            <label
              key={r}
              className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedRoles.includes(r)}
                onChange={(e) =>
                  setSelectedRoles((prev) =>
                    e.target.checked ? [...prev, r] : prev.filter((x) => x !== r),
                  )
                }
                className="w-4 h-4 accent-[#176b45]"
              />
              <span className="text-sm font-bold text-[#14181c]">{r}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <Button variant="outline" onClick={() => setRoleTarget(null)}>
            Cancel
          </Button>
          <Button onClick={handleSaveRoles}>Update Roles</Button>
        </div>
      </Modal>

      {/* Add User / Admin Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={
          newRole === 'USER'
            ? isUrdu
              ? 'نیا صارف شامل کریں'
              : 'Add New User (Customer)'
            : isUrdu
              ? 'نیا ایڈمن شامل کریں'
              : 'Add New Administrator'
        }
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isUrdu ? 'مکمل نام' : 'Full Name'}
            </label>
            <input
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={isUrdu ? 'مثلاً علی خان' : 'e.g. Ali Khan'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isUrdu ? 'جی میل / ای میل ایڈریس' : 'Gmail / Email Address'}
            </label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isUrdu ? 'پاس ورڈ' : 'Password'}
            </label>
            <div className="relative">
              <input
                type={showNewPass ? 'text' : 'password'}
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={isUrdu ? 'کم از کم 6 حروف' : 'At least 6 characters'}
                className="w-full pl-3 pr-10 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowNewPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showNewPass ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {isUrdu ? 'فون نمبر (اختیاری)' : 'Phone (Optional)'}
              </label>
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="0300-0000000"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {isUrdu ? 'اکاؤنٹ رول' : 'Account Role'}
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as RoleName)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="USER">
                  {isUrdu ? 'صارف / گاہک (USER)' : 'Customer (USER)'}
                </option>
                <option value="MODERATOR">
                  {isUrdu ? 'ماڈریٹر (MODERATOR)' : 'Moderator (MODERATOR)'}
                </option>
                {hasRole('SUPER_ADMIN') && (
                  <>
                    <option value="ADMIN">
                      {isUrdu ? 'ایڈمن (ADMIN)' : 'Admin (ADMIN)'}
                    </option>
                    <option value="SUPER_ADMIN">
                      {isUrdu ? 'سپر ایڈمن (SUPER_ADMIN)' : 'Super Admin (SUPER_ADMIN)'}
                    </option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating
                ? isUrdu
                  ? 'بنایا جا رہا ہے...'
                  : 'Creating...'
                : isUrdu
                  ? 'اکاؤنٹ بنائیں'
                  : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>
      <RestrictUserModal
        user={restrictTarget}
        onClose={() => setRestrictTarget(null)}
        onDone={() => void load()}
      />
    </PageShell>
  );
}
