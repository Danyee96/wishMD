'use client';

import clsx from 'clsx';
import { Loader2, Star } from 'lucide-react';
import Link from 'next/link';
import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { initials } from '@/lib/format';

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span
      className={clsx('font-display leading-none select-none', className)}
      aria-label="WishMD"
    >
      <span className={clsx('italic', light ? 'text-white' : 'text-navy')}>Wish</span>
      <span className={light ? 'text-white' : 'text-brand'}>MD</span>
    </span>
  );
}

export function Card({
  children,
  className,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'aside';
}) {
  return <Tag className={clsx('glass p-5 sm:p-6', className)}>{children}</Tag>;
}

export function Avatar({
  name,
  fileId,
  size = 40,
  className,
}: {
  name?: string | null;
  fileId?: string | null;
  size?: number;
  className?: string;
}) {
  const url = fileUrl(fileId);
  return (
    <span
      className={clsx(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-brand',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: 'linear-gradient(135deg, rgba(30,63,208,0.14), rgba(56,189,248,0.16))',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.8)',
      }}
      aria-hidden
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('h-5 w-5 animate-spin text-brand', className)} aria-label="Loading" />;
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="h-7 w-7" />
    </div>
  );
}

export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="glass flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-4 rounded-2xl bg-surface/70 p-3 text-brand shadow-sm">{icon}</div>}
      <h3 className="text-lg font-semibold">{title}</h3>
      {body && <p className="mt-1.5 max-w-md text-[15px] text-ink-3">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-ink-3">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-2">
      <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden />
      <span className="font-semibold text-ink">{value ? value.toFixed(1) : 'New'}</span>
      {count != null && count > 0 && <span className="text-ink-3">({count})</span>}
    </span>
  );
}

export function VerifiedBadge({ label = 'Verified' }: { label?: string }) {
  return (
    <span className="chip chip-blue !h-6 !px-2 text-[12px]">
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
        <path d="M10 1.5l2.2 1.6 2.7-.2.9 2.6 2.3 1.4-.6 2.6.6 2.6-2.3 1.4-.9 2.6-2.7-.2L10 18.5l-2.2-1.6-2.7.2-.9-2.6-2.3-1.4.6-2.6-.6-2.6 2.3-1.4.9-2.6 2.7.2L10 1.5zm-1.1 11.3l5-5-1.2-1.2-3.8 3.8-1.8-1.8-1.2 1.2 3 3z" />
      </svg>
      {label}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx('block', className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[13px] text-ink-3">{hint}</span>}
    </label>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-danger-subtle px-4 py-3 text-sm text-bad">
      {children}
    </p>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; count?: number }[];
}) {
  return (
    <div role="tablist" className="glass inline-flex gap-1 !rounded-full p-1">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={clsx(
            'h-9 rounded-full px-4 text-sm font-semibold transition',
            value === it.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink',
          )}
        >
          {it.label}
          {it.count != null && <span className="ml-1.5 text-ink-3">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-brand hover:underline">
      {children}
    </Link>
  );
}

// ---------- toasts ----------
type Toast = { id: number; text: string; tone: 'ok' | 'error' };
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t, { id, text, tone }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={clsx(
              'glass-strong pointer-events-auto rounded-full px-5 py-3 text-sm font-medium',
              t.tone === 'error' ? 'text-bad' : 'text-ink',
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
