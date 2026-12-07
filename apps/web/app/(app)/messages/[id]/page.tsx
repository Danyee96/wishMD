'use client';

import { useParams } from 'next/navigation';
import { RequireAuth } from '@/components/guards';
import { Messenger } from '@/components/messenger';

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  return <RequireAuth>{() => <Messenger activeId={id} />}</RequireAuth>;
}
