'use client';

import clsx from 'clsx';
import { Download, FileSpreadsheet, FileText, Loader2, Presentation, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, formatBytes, MediaFile } from '@/lib/api';

/** Polls a processing video until it is ready (or failed). */
export function useReadyMedia(initial: MediaFile) {
  const [file, setFile] = useState(initial);
  useEffect(() => setFile(initial), [initial]);
  useEffect(() => {
    if (file.status !== 'PROCESSING') return;
    const t = setInterval(async () => {
      try {
        const next = await api<MediaFile>(`/files/${file.id}/meta`);
        if (next.status !== 'PROCESSING') setFile(next);
      } catch {
        /* keep polling */
      }
    }, 4000);
    return () => clearInterval(t);
  }, [file.id, file.status]);
  return file;
}

const duration = (s: number | null) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

export function VideoPlayer({ media, className }: { media: MediaFile; className?: string }) {
  const f = useReadyMedia(media);
  if (f.status === 'PROCESSING') {
    return (
      <div className={clsx('flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl bg-ink/5 text-ink-3', className)}>
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
        <p className="text-sm">Preparing video…</p>
      </div>
    );
  }
  if (f.status === 'FAILED') {
    return (
      <div className={clsx('flex aspect-video w-full items-center justify-center gap-2 rounded-2xl bg-danger-subtle text-sm text-bad', className)}>
        <TriangleAlert className="h-5 w-5" /> This video could not be processed
      </div>
    );
  }
  return (
    <video
      controls
      playsInline
      preload="metadata"
      poster={f.thumbUrl ?? undefined}
      className={clsx('max-h-[520px] w-full rounded-2xl bg-black', className)}
      aria-label={f.name}
    >
      <source src={f.url} type="video/mp4" />
    </video>
  );
}

function DocIcon({ mime }: { mime: string }) {
  if (mime.includes('sheet') || mime.includes('excel')) return <FileSpreadsheet className="h-5 w-5" />;
  if (mime.includes('presentation') || mime.includes('powerpoint')) return <Presentation className="h-5 w-5" />;
  return <FileText className="h-5 w-5" />;
}

export function DocumentChip({ media }: { media: MediaFile }) {
  const ext = media.name.split('.').pop()?.toUpperCase();
  return (
    <a
      href={media.url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-3 rounded-2xl border border-line bg-surface/70 px-4 py-3 transition hover:bg-surface"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint text-brand">
        <DocIcon mime={media.mime} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{media.name}</span>
        <span className="text-xs text-ink-3">
          {ext} · {formatBytes(media.size)}
        </span>
      </span>
      <Download className="h-4 w-4 shrink-0 text-ink-3" />
    </a>
  );
}

/** Renders a post's / case's attachments: image grid with lightbox, videos, then documents. */
export function MediaGallery({ media }: { media: MediaFile[] }) {
  const [open, setOpen] = useState<MediaFile | null>(null);
  const images = media.filter((m) => m.kind === 'image');
  const videos = media.filter((m) => m.kind === 'video');
  const docs = media.filter((m) => m.kind === 'document');
  if (media.length === 0) return null;

  return (
    <div className="mt-4 space-y-2">
      {videos.map((v) => (
        <VideoPlayer key={v.id} media={v} />
      ))}
      {images.length > 0 && (
        <div className={clsx('grid gap-2', images.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
          {images.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setOpen(m)}
              className={clsx('overflow-hidden rounded-2xl', images.length === 3 && i === 0 && 'col-span-2')}
              aria-label={`Open ${m.name}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt="" className={clsx('w-full object-cover', images.length === 1 ? 'max-h-[520px]' : 'aspect-square')} />
            </button>
          ))}
        </div>
      )}
      {docs.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {docs.map((d) => (
            <DocumentChip key={d.id} media={d} />
          ))}
        </div>
      )}
      {open && (
        <div
          role="dialog"
          aria-modal
          aria-label={open.name}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setOpen(null)}
        >
          <button className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white" aria-label="Close" onClick={() => setOpen(null)}>
            <X className="h-6 w-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open.url} alt="" className="max-h-full max-w-full rounded-xl" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
