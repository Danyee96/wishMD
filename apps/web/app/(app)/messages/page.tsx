'use client';

import { RequireAuth } from '@/components/guards';
import { Messenger } from '@/components/messenger';

export default function MessagesPage() {
  return <RequireAuth>{() => <Messenger />}</RequireAuth>;
}
