import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, Languages, Lock, Mail, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';

export function LoginPage() {
  const { loginWithEmail, loginWithGoogle, sendResetEmail, firebaseReady } = useAuth();
  const { isDark, isUrdu, toggleTheme, toggleLang, t } = usePreferences();
  const { notify } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await sendResetEmail(resetEmail);
      setResetSent(true);
      notify(
        isUrdu
          ? 'پاس ورڈ ری سیٹ لنک آپ کے ای میل پر بھیج دیا گیا ہے۔'
          : 'Password reset link sent to your email. Check your inbox & spam folder.',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to send reset link', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await loginWithEmail(email, password);
      notify('Signed in to Lakki Market Admin', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-in failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await loginWithGoogle();
      notify('Signed in with Google', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google sign-in failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F6F4]">
      {/* Left Editorial Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#111315] text-white flex-col justify-between p-10 xl:p-14 border-r border-white/10">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white keep-light-surface p-1.5">
              <img
                src="/logo.png"
                alt="Lakki Market"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="font-bold text-base tracking-tight leading-none">
                <span className="text-[#22C55E]">LAKKI</span> MARKET
              </p>
              <p className="text-xs text-[#8E95A0] mt-1">
                Marketplace Administration
              </p>
            </div>
          </div>

          <div className="mt-16 max-w-sm">
            <div className="flex items-center gap-1.5 mb-5">
              <span className="h-1 w-8 rounded-full bg-[#176B45]" />
              <span className="h-1 w-3 rounded-full bg-[#B91C1C]" />
              <span className="h-1 w-3 rounded-full bg-white/30" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight leading-snug text-white">
              One workspace to operate Lakki Market across Pakistan.
            </h2>
            <p className="text-sm text-[#9CA3AF] mt-4 leading-relaxed">
              Moderate listings, verify EasyPaisa &amp; Raast receipts, review ID
              verifications, manage digital shops, and push live app updates
              without releasing a new mobile build.
            </p>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 flex items-center justify-between text-xs text-[#7C838E]">
          <span>Lakki Marwat • KPK • Pakistan</span>
          <span className="font-mono">v1.0</span>
        </div>
      </div>

      {/* Right Sign-In Workspace */}
      <div className="relative lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="absolute top-4 end-4 sm:top-6 sm:end-6 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            title={isUrdu ? t('Switch to English') : t('Switch to Urdu')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E6E1] bg-white hover:bg-[#F6F6F4] text-[#111315] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#176B45]" />
            <span>{isUrdu ? 'EN' : 'اردو'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? t('Switch to light mode') : t('Switch to dark mode')}
            className="p-2 rounded-lg border border-[#E5E6E1] bg-white hover:bg-[#F6F6F4] text-[#4B525B] hover:text-[#111315] transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="w-full max-w-md bg-white rounded-2xl border border-[#E5E6E1] p-7 sm:p-9"
        >
          {/* Mobile Logo */}
          <div className="flex lg:hidden items-center gap-3 mb-7">
            <div className="w-10 h-10 rounded-lg bg-[#F6F6F4] border border-[#E5E6E1] p-1">
              <img
                src="/logo.png"
                alt="Lakki Market"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="font-bold text-sm text-[#111315]">
                <span className="text-[#176B45]">LAKKI</span> MARKET
              </p>
              <p className="text-[11px] text-[#6B7280]">Admin Console</p>
            </div>
          </div>

          {resetMode ? (
            <>
              <h1 className="text-2xl font-bold text-[#111315] tracking-tight">
                {isUrdu ? 'پاس ورڈ ری سیٹ کریں' : 'Reset Password'}
              </h1>
              <p className="text-[13px] text-[#5B616A] mt-1 mb-6">
                {isUrdu
                  ? 'اپنا رجسٹرڈ ایڈمن ای میل درج کریں۔ ہم آپ کو نیا پاس ورڈ سیٹ کرنے کا لنک بھیجیں گے۔'
                  : 'Enter your registered admin email. We will send you a link to set a new password.'}
              </p>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                    {isUrdu ? 'ای میل ایڈریس' : 'Email address'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="lakkimarket786@gmail.com"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45] focus:ring-2 focus:ring-[#176B45]/12"
                    />
                  </div>
                </div>

                {resetSent && (
                  <div className="p-3 rounded-lg bg-[#EDF5F0] text-[#176B45] text-xs font-medium">
                    {isUrdu
                      ? 'ری سیٹ لنک بھیج دیا گیا ہے! ای میل میں لنک کھول کر نیا پاس ورڈ سیٹ کریں اور پھر سائن ان کریں۔'
                      : 'Reset link sent! Open the link in your email to set a new password, then sign in below.'}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-lg bg-[#176B45] hover:bg-[#115234] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? isUrdu
                      ? 'بھیجا جا رہا ہے...'
                      : 'Sending...'
                    : isUrdu
                      ? 'ری سیٹ لنک بھیجیں'
                      : 'Send Reset Link'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setResetSent(false);
                }}
                className="w-full mt-4 py-2 text-xs font-semibold text-[#5B616A] hover:text-[#111315] cursor-pointer"
              >
                {isUrdu ? '← سائن ان پر واپس جائیں' : '← Back to Sign in'}
              </button>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-[#111315] tracking-tight">
                Admin Sign in
              </h1>
              <p className="text-[13px] text-[#5B616A] mt-1 mb-6">
                Enter your administrator credentials to continue.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#272B30] mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="lakkimarket786@gmail.com"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45] focus:ring-2 focus:ring-[#176B45]/12"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#272B30]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setResetSent(false);
                        setResetMode(true);
                      }}
                      className="text-xs font-semibold text-[#176B45] hover:underline cursor-pointer"
                    >
                      {isUrdu ? 'پاس ورڈ بھول گئے؟' : 'Forgot password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8E95A0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[#D4D7D0] text-sm focus:outline-none focus:border-[#176B45] focus:ring-2 focus:ring-[#176B45]/12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#8E95A0] hover:text-[#111315] transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-lg bg-[#176B45] hover:bg-[#115234] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Signing in...' : 'Sign in'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {firebaseReady && (
                <>
                  <div className="relative my-5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#E5E6E1]" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="px-3 bg-white text-[#8E95A0]">or</span>
                    </div>
                  </div>

                  <button
                    onClick={handleGoogle}
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-white border border-[#D4D7D0] text-[#111315] font-semibold text-sm hover:bg-[#F6F6F4] transition-colors cursor-pointer"
                  >
                    Continue with Google
                  </button>
                </>
              )}
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
