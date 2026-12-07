'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import useSWR from 'swr';
import { ApiError, fetcher } from './api';
import type { Me, Specialty } from './types';

/** The signed-in person, or null when logged out. */
export function useMe() {
  const { data, error, isLoading, mutate } = useSWR<Me | null>(
    '/auth/me',
    async (p: string) => {
      try {
        return await fetcher<Me>(p);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    { revalidateOnFocus: true, shouldRetryOnError: false },
  );
  return { me: data ?? null, loading: isLoading, error, mutate };
}

export function useSpecialties() {
  const { data } = useSWR<Specialty[]>('/public/specialties', fetcher, { revalidateOnFocus: false });
  return data ?? [];
}

let socket: Socket | null = null;

/** One shared Socket.IO connection; subscribe to an event for the lifetime of a component. */
export function useSocketEvent<T>(event: string, handler: (data: T) => void, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    socket ??= io(process.env.NEXT_PUBLIC_SOCKET_URL || undefined, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    const fn = (d: T) => ref.current(d);
    socket.on(event, fn);
    return () => {
      socket?.off(event, fn);
    };
  }, [event, enabled]);
}
