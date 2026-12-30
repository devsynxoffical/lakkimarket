import React from 'react';
import type { AdminUser } from '../types/admin';

const Num = ({ children }: { children: React.ReactNode }) => (
  <span data-no-translate="true" dir="ltr" className="inline-block">
    {children}
  </span>
);

/** How many free ads a user has used, and what that means for the next ad. */
export function FreeAds({ user }: { user: AdminUser }) {
  const quota = user.adQuota;
  if (!quota) return <span>—</span>;
  const { limit, waiting, unlimitedBecause } = quota;
  if (unlimitedBecause) {
    return (
      <div>
        <p>Unlimited ads</p>
        <p className="text-xs font-medium text-slate-500">
          {unlimitedBecause === 'ADMIN' ? 'Admin account' : 'Paid shop'}
        </p>
      </div>
    );
  }
  const used = Math.min(quota.used, limit);
  const left = limit - used;
  const bonus = user.freeAdsBonus ?? 0;
  return (
    <div>
      <p>
        <Num>
          {used} / {limit}
        </Num>{' '}
        <span>free ads used</span>
      </p>
      <p
        className={`text-xs font-medium ${left > 0 ? 'text-slate-500' : 'text-[#AD0101]'}`}
      >
        {left > 0 ? (
          <>
            <Num>{left}</Num> <span>left</span>
          </>
        ) : (
          'Must pay for the next ad'
        )}
      </p>
      {waiting > 0 && (
        <p className="text-xs font-medium text-slate-500">
          <Num>{waiting}</Num> <span>waiting for approval</span>
        </p>
      )}
      {bonus > 0 && (
        <p className="text-xs font-medium text-slate-500">
          <Num>{bonus}</Num> <span>bonus ads included</span>
        </p>
      )}
    </div>
  );
}
