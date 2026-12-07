'use client';

import { ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { fetcher } from '@/lib/api';
import { ToastProvider } from './ui';
import { ThemeProvider } from './theme';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={{ fetcher, revalidateOnFocus: false }}>
      <ThemeProvider><ToastProvider>{children}</ToastProvider></ThemeProvider>
    </SWRConfig>
  );
}
