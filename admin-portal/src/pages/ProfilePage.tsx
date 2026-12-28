import React, { useState } from 'react';
import {
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Save,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { Button, Card, PageShell } from '../components/ui';

export function ProfilePage() {
  const { admin, updateDisplayName, changePassword, sendResetEmail } = useAuth();
  const { isUrdu } = usePreferences();
  const { notify } = useToast();

  const [displayName, setDisplayName] = useState(admin?.name || '');
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [changingPass, setChangingPass] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try {
      await updateDisplayName(displayName);
      notify(
        isUrdu ? 'پروفائل کا نام اپڈیٹ ہو گیا' : 'Profile name updated',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update name', 'error');
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notify(
        isUrdu
          ? 'نیا پاس ورڈ اور تصدیقی پاس ورڈ ایک جیسے نہیں ہیں'
          : 'New password and confirmation do not match',
        'error',
      );
      return;
    }
    setChangingPass(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify(
        isUrdu ? 'پاس ورڈ کامیابی سے تبدیل ہو گیا' : 'Password updated successfully',
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not change password',
        'error',
      );
    } finally {
      setChangingPass(false);
    }
  };

  const handleSendReset = async () => {
    if (!admin?.email) return;
    setSendingReset(true);
    try {
      await sendResetEmail(admin.email);
      notify(
        isUrdu
          ? `پاس ورڈ ری سیٹ لنک ${admin.email} پر بھیج دیا گیا`
          : `Password reset link sent to ${admin.email}`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not send reset email',
        'error',
      );
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <PageShell
      title={isUrdu ? 'ایڈمن پروفائل اور سیکیورٹی' : 'Admin Profile & Security'}
      subtitle={
        isUrdu
          ? 'اپنے ایڈمن اکاؤنٹ کی تفصیلات اور پاس ورڈ کا انتظام کریں۔'
          : 'Manage your administrator account details and password security.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Account Overview & Display Name */}
        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#176B45] text-white flex items-center justify-center text-xl font-bold shrink-0">
              {(admin?.name || 'A').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2
                  className="text-lg font-bold text-[#111315] truncate"
                  data-no-translate="true"
                >
                  {admin?.name}
                </h2>
                <BadgeCheck className="w-4 h-4 text-blue-600 shrink-0" />
              </div>
              <p
                className="text-xs text-[#6B7280] truncate"
                data-no-translate="true"
              >
                {admin?.email}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(admin?.roles ?? []).map((role) => (
                  <span
                    key={role}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#176B45]/10 text-[#176B45]"
                  >
                    <Shield className="w-3 h-3" />
                    {role}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="space-y-4 pt-3 border-t border-[#E5E6E1]">
            <div>
              <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                {isUrdu ? 'ظاہری نام' : 'Display Name'}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  minLength={2}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                {isUrdu ? 'رجسٹرڈ ای میل' : 'Registered Email'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={admin?.email || ''}
                  disabled
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[#E5E6E1] bg-[#F6F6F4] text-sm text-[#6B7280] cursor-not-allowed"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={savingName}>
                <Save className="w-4 h-4" />
                {savingName
                  ? isUrdu
                    ? 'محفوظ ہو رہا ہے...'
                    : 'Saving...'
                  : isUrdu
                    ? 'پروفائل محفوظ کریں'
                    : 'Save Profile'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Change Password (Requires Current Password Verification) */}
        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#111315] text-white flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111315]">
                {isUrdu ? 'پاس ورڈ تبدیل کریں' : 'Change Password'}
              </h2>
              <p className="text-xs text-[#6B7280]">
                {isUrdu
                  ? 'نیا پاس ورڈ سیٹ کرنے سے پہلے موجودہ پاس ورڈ کی تصدیق ضروری ہے۔'
                  : 'Verify your current password before setting a new password.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                {isUrdu ? 'موجودہ پاس ورڈ' : 'Current Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8E95A0] hover:text-[#111315] cursor-pointer"
                >
                  {showCurrent ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                {isUrdu ? 'نیا پاس ورڈ' : 'New Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={isUrdu ? 'کم از کم 6 حروف' : 'At least 6 characters'}
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45]"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8E95A0] hover:text-[#111315] cursor-pointer"
                >
                  {showNew ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                {isUrdu ? 'نئے پاس ورڈ کی تصدیق' : 'Confirm New Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleSendReset()}
                disabled={sendingReset}
                className="text-xs font-semibold text-[#176B45] hover:underline cursor-pointer disabled:opacity-50"
              >
                {sendingReset
                  ? isUrdu
                    ? 'لنک بھیجا جا رہا ہے...'
                    : 'Sending reset link...'
                  : isUrdu
                    ? 'ای میل کے ذریعے پاس ورڈ ری سیٹ لنک بھیجیں'
                    : 'Send Password Reset Email'}
              </button>
              <Button type="submit" disabled={changingPass}>
                <KeyRound className="w-4 h-4" />
                {changingPass
                  ? isUrdu
                    ? 'تصدیق ہو رہی ہے...'
                    : 'Verifying...'
                  : isUrdu
                    ? 'پاس ورڈ اپڈیٹ کریں'
                    : 'Update Password'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
