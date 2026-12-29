import React, { useEffect, useState } from 'react';
import { adminApi } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Button, Modal } from './ui';

const REJECT_REASONS = [
  'This item is not allowed on Lakki Market.',
  'The photos are not clear or do not show the item.',
  'The price is not real.',
  'The title or description is wrong or incomplete.',
  'The ad is in the wrong category.',
  'You already posted this ad.',
  'The ad contains offensive words or pictures.',
  'This looks like a fake or misleading ad.',
];

const BLOCK_REASONS = [
  'Scam or fraud',
  'Fake or prohibited ads',
  'Abusive behaviour',
  'Repeated spam ads',
];

const MAX_REASON = 500;

function ReasonField({
  suggestions,
  value,
  onChange,
  placeholder,
}: {
  suggestions: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange(s)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-start transition-colors cursor-pointer ${
              value === s
                ? 'bg-[#c81010] text-white border-[#c81010]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {s}
          </button>
        ))}
      </div>
      <textarea
        rows={3}
        maxLength={MAX_REASON}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#c81010]"
      />
    </div>
  );
}

/** Asks why an ad is rejected. The seller sees exactly this text in the app. */
export function RejectModal({
  title,
  onClose,
  onReject,
}: {
  /** What is rejected; the window is closed when this is null. */
  title: string | null;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => setReason(''), [title]);

  return (
    <Modal open={title !== null} onClose={onClose} title="Reject Listing">
      <p className="text-sm text-slate-600 mb-3">
        Why do you reject <strong data-no-translate="true">{title}</strong>? The
        seller will see this reason in the app.
      </p>
      <ReasonField
        suggestions={REJECT_REASONS}
        value={reason}
        onChange={setReason}
        placeholder="Choose a reason above or write your own..."
      />
      <p className="mt-3 text-xs font-semibold text-[#c81010]">
        This is final. The ad cannot be approved again; the seller has to publish
        a new ad.
      </p>
      <div className="flex justify-end gap-2 mt-4">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="crimson"
          disabled={!reason.trim()}
          onClick={() => onReject(reason.trim())}
        >
          Confirm Rejection
        </Button>
      </div>
    </Modal>
  );
}

type AccountAction = 'SUSPENDED' | 'BLOCKED' | 'DELETED';

const ACCOUNT_ACTIONS: Array<{ id: AccountAction; label: string; hint: string }> = [
  {
    id: 'SUSPENDED',
    label: 'Suspend',
    hint: 'For a while. They are signed out and their ads are hidden until you activate them again.',
  },
  {
    id: 'BLOCKED',
    label: 'Block',
    hint: 'For bad users. They are signed out and their ads are hidden. You can unblock them later.',
  },
  {
    id: 'DELETED',
    label: 'Delete account',
    hint: 'Cannot be undone. Their ads and shop are removed and they cannot sign in again.',
  },
];

/** Suspends, blocks or deletes a user. */
export function RestrictUserModal({
  user,
  onClose,
  onDone,
}: {
  user: { id: string; name: string } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { notify } = useToast();
  const [action, setAction] = useState<AccountAction>('BLOCKED');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setAction('BLOCKED');
    setReason('');
  }, [user?.id]);

  const confirmAction = async () => {
    if (!user) return;
    setSaving(true);
    try {
      if (action === 'DELETED') await adminApi.deleteUser(user.id);
      else {
        await adminApi.updateUserStatus(user.id, {
          status: action,
          reason: reason.trim(),
        });
      }
      notify(
        action === 'DELETED'
          ? 'Account deleted'
          : action === 'BLOCKED'
            ? 'User blocked'
            : 'User suspended',
        'success',
      );
      onClose();
      onDone();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={user !== null} onClose={onClose} title="Block or Delete User">
      <p className="text-sm text-slate-600 mb-3">
        What should happen to <strong data-no-translate="true">{user?.name}</strong>?
      </p>
      <div className="space-y-2 mb-4">
        {ACCOUNT_ACTIONS.map((a) => (
          <label
            key={a.id}
            className={`flex gap-3 p-3 rounded-xl border cursor-pointer ${
              action === a.id ? 'border-[#c81010] bg-red-50/60' : 'border-slate-200'
            }`}
          >
            <input
              type="radio"
              name="account-action"
              checked={action === a.id}
              onChange={() => setAction(a.id)}
            />
            <span>
              <span className="block text-sm font-bold text-[#14181c]">{a.label}</span>
              <span className="block text-xs text-slate-500">{a.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {action !== 'DELETED' && (
        <ReasonField
          suggestions={BLOCK_REASONS}
          value={reason}
          onChange={setReason}
          placeholder="Reason, saved in the audit log..."
        />
      )}
      <div className="flex justify-end gap-2 mt-4">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="crimson"
          disabled={saving || (action !== 'DELETED' && !reason.trim())}
          onClick={() => void confirmAction()}
        >
          {ACCOUNT_ACTIONS.find((a) => a.id === action)?.label}
        </Button>
      </div>
    </Modal>
  );
}
