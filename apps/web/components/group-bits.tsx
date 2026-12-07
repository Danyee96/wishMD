'use client';

import { Globe, Lock, ShieldCheck } from 'lucide-react';
import type { Group } from '@/lib/types';

export function GroupTypeChip({ type }: { type: Group['type'] }) {
  if (type === 'HCP_ONLY') return <span className="chip chip-blue !h-6 text-[12px]"><ShieldCheck className="h-3.5 w-3.5" /> Verified HCPs only</span>;
  if (type === 'PRIVATE') return <span className="chip !h-6 text-[12px]"><Lock className="h-3.5 w-3.5" /> Private</span>;
  return <span className="chip !h-6 text-[12px]"><Globe className="h-3.5 w-3.5" /> Public</span>;
}
