'use client';

import { Flag } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from './ui';

export function ReportButton({ type, id, small = true }: { type: string; id: string; small?: boolean }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={`btn btn-ghost ${small ? '!h-8 !px-2.5 text-xs' : 'btn-sm'}`}
      onClick={async () => {
        const reason = window.prompt('Why are you reporting this? Our moderators will review it.');
        if (!reason || reason.trim().length < 3) return;
        try {
          await api('/reports', { method: 'POST', json: { targetType: type, targetId: id, reason } });
          toast('Reported. Thank you.');
        } catch (e) {
          toast((e as Error).message, 'error');
        }
      }}
    >
      <Flag className="h-3.5 w-3.5" /> Report
    </button>
  );
}
