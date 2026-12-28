import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  CreditCard,
  Flag,
  RefreshCw,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { adminApi } from '../lib/api';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import type { DashboardStats } from '../types/admin';
import { AnimatedNumber, Button, Card, PageShell } from '../components/ui';

const revenueTrend = [
  { day: 'Mon', revenue: 1450, ads: 34 },
  { day: 'Tue', revenue: 2100, ads: 48 },
  { day: 'Wed', revenue: 1850, ads: 41 },
  { day: 'Thu', revenue: 3200, ads: 62 },
  { day: 'Fri', revenue: 4100, ads: 78 },
  { day: 'Sat', revenue: 3750, ads: 71 },
  { day: 'Sun', revenue: 4950, ads: 89 },
];

export function DashboardPage() {
  const { notify } = useToast();
  const { isUrdu, t } = usePreferences();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningJob, setRunningJob] = useState(false);

  const load = async (manual = false) => {
    setLoading(true);
    const startedAt = Date.now();
    try {
      const data = await adminApi.getDashboard();
      if (manual) {
        const elapsed = Date.now() - startedAt;
        if (elapsed < 500) {
          await new Promise((r) => setTimeout(r, 500 - elapsed));
        }
        window.dispatchEvent(new Event('admin:counts-changed'));
        notify(isUrdu ? 'ڈیش بورڈ تازہ ہو گیا' : 'Overview refreshed', 'success');
      }
      setStats(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load overview', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, []);

  const handleRunExpiry = async () => {
    setRunningJob(true);
    const startedAt = Date.now();
    try {
      const res = await adminApi.runExpiryChecks();
      const elapsed = Date.now() - startedAt;
      if (elapsed < 450) {
        await new Promise((r) => setTimeout(r, 450 - elapsed));
      }
      const shops = res.expiredCount ?? 0;
      const listings = res.expiredListingsCount ?? 0;
      const promos = res.expiredPromotionsCount ?? 0;
      if (shops + listings + promos === 0) {
        notify(
          isUrdu
            ? 'میعاد چیک مکمل: تمام فعال دکانیں، اشتہارات اور پروموشنز درست ہیں (0 ختم شدہ)۔'
            : 'Expiry check completed: all active shops, listings & promotions are valid (0 expired).',
          'success',
        );
      } else {
        notify(
          isUrdu
            ? `میعاد چیک مکمل: ${shops} دکانیں، ${listings} اشتہارات، ${promos} پروموشنز ختم قرار دیے گئے۔`
            : `Expiry check completed: ${shops} shops, ${listings} listings, ${promos} promotions marked expired.`,
          'success',
        );
      }
      void load(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Expiry check failed', 'error');
    } finally {
      setRunningJob(false);
    }
  };

  const listingBreakdown = stats
    ? [
        { name: t('Approved'), count: stats.listings.approved },
        { name: t('Pending'), count: stats.listings.pending },
        { name: t('Paid Wait'), count: stats.listings.pendingPayment },
        { name: t('Featured'), count: stats.listings.featured },
        { name: t('Sold'), count: stats.listings.sold },
      ]
    : [];

  const queues = [
    {
      to: '/listings',
      label: 'Ads awaiting review',
      count: (stats?.listings.pending ?? 0) + (stats?.listings.pendingPayment ?? 0),
      icon: ShoppingBag,
      urgent: (stats?.listings.pending ?? 0) > 0,
    },
    {
      to: '/payments',
      label: 'Receipts to verify',
      count: stats?.payments.pending ?? 0,
      icon: CreditCard,
      urgent: (stats?.payments.pending ?? 0) > 0,
    },
    {
      to: '/verifications',
      label: 'ID verifications',
      count: stats?.verifications.totalPending ?? 0,
      icon: BadgeCheck,
      urgent: (stats?.verifications.totalPending ?? 0) > 0,
    },
    {
      to: '/reports',
      label: 'Open abuse reports',
      count:
        (stats?.reports.openListingReports ?? 0) +
        (stats?.reports.openUserReports ?? 0) +
        (stats?.reports.openShopReports ?? 0),
      icon: Flag,
      urgent:
        (stats?.reports.openListingReports ?? 0) +
          (stats?.reports.openUserReports ?? 0) +
          (stats?.reports.openShopReports ?? 0) >
        0,
    },
  ];

  return (
    <PageShell
      title="Overview"
      subtitle="Marketplace activity, pending verifications, and PKR billing summary."
      actions={
        <>
          <Button variant="outline" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="dark" onClick={handleRunExpiry} disabled={runningJob}>
            <Clock className={`w-3.5 h-3.5 ${runningJob ? 'animate-spin' : ''}`} />
            {runningJob ? 'Running...' : 'Run Expiry Check'}
          </Button>
        </>
      }
    >
      {/* Unified Financial-Ledger KPI Strip */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E6E1]">
          {[
            {
              label: 'Verified Revenue',
              value: stats?.payments.totalVerifiedRevenuePkr ?? 0,
              prefix: 'PKR ',
              meta: isUrdu
                ? `${stats?.payments.verified ?? 0} تصدیق شدہ • ${stats?.payments.pending ?? 0} زیر التواء`
                : `${stats?.payments.verified ?? 0} verified • ${stats?.payments.pending ?? 0} pending`,
              icon: CreditCard,
            },
            {
              label: 'Registered Users',
              value: stats?.users.total ?? 0,
              meta: isUrdu
                ? `${stats?.users.verified ?? 0} تصدیق شدہ • ${stats?.users.suspended ?? 0} معطل`
                : `${stats?.users.verified ?? 0} verified • ${stats?.users.suspended ?? 0} suspended`,
              icon: Users,
            },
            {
              label: 'Marketplace Listings',
              value: stats?.listings.total ?? 0,
              meta: isUrdu
                ? `${stats?.listings.approved ?? 0} لائیو • ${stats?.listings.featured ?? 0} فیچرڈ`
                : `${stats?.listings.approved ?? 0} live • ${stats?.listings.featured ?? 0} featured`,
              icon: ShoppingBag,
            },
            {
              label: 'Active Digital Shops',
              value: stats?.shops.active ?? 0,
              meta: isUrdu
                ? `${stats?.shops.pending ?? 0} زیر التواء • ${stats?.shops.expiringSoon ?? 0} جلد ختم ہونے والی`
                : `${stats?.shops.pending ?? 0} pending • ${stats?.shops.expiringSoon ?? 0} expiring in 7d`,
              icon: Store,
            },
          ].map((metric) => {
            const Icon = metric.icon;
            return (
              <div key={metric.label} className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#5B616A]">
                  <span>{metric.label}</span>
                  <Icon className="w-4 h-4 text-[#8E95A0]" />
                </div>
                <p className="text-2xl font-bold text-[#111315] mt-2 tracking-tight tabular-nums">
                  <AnimatedNumber value={metric.value} prefix={metric.prefix} />
                </p>
                <p className="text-[12px] text-[#6B7280] mt-1">{metric.meta}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Workbench: Revenue Chart (Left) + Needs Attention Queue (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#111315]">
                Weekly Revenue (PKR)
              </h2>
              <p className="text-xs text-[#6B7280]">
                Paid ads, featured boosts &amp; monthly shop renewals
              </p>
            </div>
            <span className="text-xs font-mono font-medium text-[#176B45] bg-[#EDF5F0] px-2.5 py-1 rounded-md">
              {isUrdu
                ? `${stats?.promotions.active ?? 0} فعال بوسٹس`
                : `${stats?.promotions.active ?? 0} active boosts`}
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrend}>
                <defs>
                  <linearGradient id="emeraldMuted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#176B45" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#176B45" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 4" stroke="#ECEEE9" vertical={false} />
                <XAxis dataKey="day" stroke="#8E95A0" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#8E95A0" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E5E6E1',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue (PKR)"
                  stroke="#176B45"
                  strokeWidth={2}
                  fill="url(#emeraldMuted)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Needs Attention Action List */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#111315]">Needs Attention</h2>
            <p className="text-xs text-[#6B7280] mb-4">
              Pending items waiting for admin review
            </p>
            <div className="divide-y divide-[#ECEEE9]">
              {queues.map((q) => {
                const Icon = q.icon;
                return (
                  <Link
                    key={q.to}
                    to={q.to}
                    className="group py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAF8] -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[#5B616A] shrink-0" />
                      <span className="text-[13px] font-medium text-[#111315] truncate">
                        {q.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md tabular-nums ${
                          q.urgent
                            ? 'bg-[#FEF2F2] text-[#B91C1C]'
                            : 'bg-[#F4F5F2] text-[#5B616A]'
                        }`}
                      >
                        {q.count}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:text-[#111315] group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-[#ECEEE9] flex items-center justify-between text-xs text-[#6B7280]">
            <span>All queues synced with backend</span>
            <Link to="/audit-logs" className="font-semibold text-[#176B45] hover:underline">
              Audit Logs
            </Link>
          </div>
        </Card>
      </div>

      {/* Inventory Breakdown */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-[#111315]">
              Inventory by Status
            </h2>
            <p className="text-xs text-[#6B7280]">
              Current distribution of marketplace &amp; shop listings
            </p>
          </div>
          <Link
            to="/listings"
            className="text-xs font-semibold text-[#176B45] hover:underline"
          >
            Manage Listings →
          </Link>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={listingBreakdown}>
              <CartesianGrid strokeDasharray="2 4" stroke="#ECEEE9" vertical={false} />
              <XAxis dataKey="name" stroke="#5B616A" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#8E95A0" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: 10,
                  border: '1px solid #E5E6E1',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="count" fill="#176B45" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </PageShell>
  );
}
