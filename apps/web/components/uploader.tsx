'use client';

import { FileText, Film, Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { fileUrl, formatBytes, MediaFile, upload } from '@/lib/api';
import { Spinner, useToast } from './ui';

export type Uploaded = Pick<MediaFile, 'id' | 'name' | 'mime'> & Partial<MediaFile>;

export const ACCEPT_MEDIA =
  'image/*,video/mp4,video/quicktime,video/webm,video/3gpp,.mov,.mp4,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx';

interface Pending {
  key: string;
  name: string;
  pct: number;
}

/** Multi-file picker that uploads immediately (with progress) and keeps a list of uploaded files. */
export function Uploader({
  purpose,
  value,
  onChange,
  max = 5,
  label = 'Attach files',
  accept = 'image/*,application/pdf',
  maxVideos,
}: {
  purpose: string;
  value: Uploaded[];
  onChange: (v: Uploaded[]) => void;
  max?: number;
  label?: string;
  accept?: string;
  /** Limit on videos in this list (posts allow one). */
  maxVideos?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const toast = useToast();

  async function pick(list: FileList | null) {
    if (!list) return;
    const chosen = Array.from(list).slice(0, max - value.length - pending.length);
    let videos = value.filter((v) => v.mime.startsWith('video/')).length;
    const added: Uploaded[] = [];
    for (const f of chosen) {
      if (f.type.startsWith('video/') && maxVideos != null && videos >= maxVideos) {
        toast(`Only ${maxVideos} video allowed here`, 'error');
        continue;
      }
      if (f.type.startsWith('video/')) videos++;
      const key = `${f.name}-${f.size}-${Math.random()}`;
      setPending((p) => [...p, { key, name: f.name, pct: 0 }]);
      try {
        const r = await upload(f, purpose, (pct) => setPending((p) => p.map((x) => (x.key === key ? { ...x, pct } : x))));
        added.push(r);
        onChange([...value, ...added]);
      } catch (e) {
        toast(`${f.name}: ${(e as Error).message}`, 'error');
      } finally {
        setPending((p) => p.filter((x) => x.key !== key));
      }
    }
    if (input.current) input.current.value = '';
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((f) => (
          <span key={f.id} className="chip !h-auto py-1.5 pl-1.5">
            {f.mime.startsWith('image/') ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fileUrl(f.id)!} alt="" className="h-8 w-8 rounded-lg object-cover" />
            ) : f.mime.startsWith('video/') ? (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-solid text-white">
                <Film className="h-4 w-4" />
              </span>
            ) : (
              <FileText className="h-5 w-5 text-ink-3" />
            )}
            <span className="max-w-40 truncate">{f.name}</span>
            {f.size != null && <span className="text-xs text-ink-3">{formatBytes(f.size)}</span>}
            <button
              type="button"
              onClick={() => onChange(value.filter((x) => x.id !== f.id))}
              className="rounded-full p-0.5 hover:bg-black/5"
              aria-label={`Remove ${f.name}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        {pending.map((p) => (
          <span key={p.key} className="chip !h-auto min-w-44 flex-col !items-stretch gap-1 py-2">
            <span className="flex items-center gap-2">
              <Spinner className="h-4 w-4" />
              <span className="max-w-32 truncate">{p.name}</span>
              <span className="ml-auto text-xs text-ink-3">{p.pct}%</span>
            </span>
            <span className="h-1 overflow-hidden rounded-full bg-ink/10">
              <span className="block h-full bg-brand transition-all" style={{ width: `${p.pct}%` }} />
            </span>
          </span>
        ))}
        {value.length + pending.length < max && (
          <button type="button" onClick={() => input.current?.click()} className="btn btn-glass btn-sm">
            <Paperclip className="h-4 w-4" /> {label}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        multiple={max > 1}
        accept={accept}
        className="hidden"
        onChange={(e) => pick(e.target.files)}
      />
    </div>
  );
}

/** Single document slot, used for verification documents. */
export function DocSlot({
  label,
  hint,
  value,
  onChange,
  purpose = 'VERIFICATION',
  required,
}: {
  label: string;
  hint?: string;
  value?: Uploaded;
  onChange: (v?: Uploaded) => void;
  purpose?: string;
  required?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const toast = useToast();
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface/60 p-4">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-tint text-brand">
        {value?.mime.startsWith('image/') ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fileUrl(value.id)!} alt="" className="h-full w-full object-cover" />
        ) : (
          <FileText className="h-5 w-5" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {label} {required && <span className="text-bad">*</span>}
        </p>
        <p className="truncate text-sm text-ink-3">{pct != null ? `Uploading ${pct}%` : value ? value.name : hint}</p>
      </div>
      <button type="button" className="btn btn-glass btn-sm" onClick={() => input.current?.click()} disabled={pct != null}>
        {pct != null ? <Spinner className="h-4 w-4" /> : value ? 'Replace' : 'Upload'}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setPct(0);
          try {
            onChange(await upload(f, purpose, setPct));
          } catch (err) {
            toast((err as Error).message, 'error');
          } finally {
            setPct(null);
          }
        }}
      />
    </div>
  );
}
