import { Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Db, InjectDb } from '../db/db.module';
import { files } from '../db/schema';
import { NotificationsService } from '../platform/notifications.service';
import { StorageService } from '../platform/storage.service';

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args);
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.slice(-800)))));
  });
}

interface Job {
  fileId: string;
  inputPath: string;
  ownerId: string;
}

/**
 * Converts uploaded videos to web-friendly MP4 (H.264 + AAC, max 720p, fast start) and grabs a thumbnail.
 * Runs one job at a time inside the API process so a single VPS is never overloaded.
 * Requires ffmpeg and ffprobe on the server (installed in the API Docker image).
 */
@Injectable()
export class VideoProcessor {
  private readonly logger = new Logger(VideoProcessor.name);
  private readonly queue: Job[] = [];
  private running = false;

  constructor(
    @InjectDb() private readonly db: Db,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  enqueue(job: Job) {
    this.queue.push(job);
    void this.drain();
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    while (this.queue.length) {
      const job = this.queue.shift()!;
      try {
        await this.process(job);
      } catch (e) {
        this.logger.error(`Video ${job.fileId} failed: ${(e as Error).message}`);
        await this.db.update(files).set({ status: 'FAILED' }).where(eq(files.id, job.fileId));
        await this.notifications.notify(job.ownerId, {
          type: 'media.failed',
          title: 'A video could not be processed',
          body: 'Please try a different file (MP4 or MOV usually work best).',
        });
      } finally {
        await fs.rm(job.inputPath, { force: true });
      }
    }
    this.running = false;
  }

  private async process({ fileId, inputPath }: Job) {
    const file = await this.db.query.files.findFirst({ where: eq(files.id, fileId) });
    if (!file) return;
    const work = await fs.mkdtemp(path.join(os.tmpdir(), 'wmd-video-'));
    try {
      const probe = JSON.parse(
        await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', inputPath]),
      ) as { format?: { duration?: string }; streams?: { codec_type: string; width?: number; height?: number }[] };
      const video = probe.streams?.find((s) => s.codec_type === 'video');
      if (!video) throw new Error('No video stream');
      const duration = Math.round(Number(probe.format?.duration ?? 0));

      const out = path.join(work, 'video.mp4');
      const thumb = path.join(work, 'thumb.jpg');
      await run('ffmpeg', [
        '-y', '-i', inputPath,
        '-map', '0:v:0', '-map', '0:a:0?',
        '-vf', "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        '-movflags', '+faststart',
        out,
      ]);
      await run('ffmpeg', [
        '-y', '-ss', String(Math.min(1, Math.max(0, duration - 0.1))), '-i', out,
        '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', thumb,
      ]);
      const outProbe = JSON.parse(
        await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-print_format', 'json', out]),
      ) as { streams?: { width?: number; height?: number }[] };

      const base = file.key.replace(/\.[^./]+$/, '');
      const videoKey = `${base}.mp4`;
      const thumbKey = `${base}.thumb.jpg`;
      const size = await this.storage.putFile(videoKey, out, 'video/mp4');
      await this.storage.putFile(thumbKey, thumb, 'image/jpeg');
      if (videoKey !== file.key) await this.storage.remove(file.key).catch(() => {});

      await this.db
        .update(files)
        .set({
          key: videoKey,
          mime: 'video/mp4',
          size,
          thumbKey,
          durationSec: duration,
          width: outProbe.streams?.[0]?.width ?? video.width,
          height: outProbe.streams?.[0]?.height ?? video.height,
          status: 'READY',
        })
        .where(eq(files.id, fileId));
      this.logger.log(`Video ${fileId} ready (${duration}s, ${Math.round(size / 1024)} KB)`);
    } finally {
      await fs.rm(work, { recursive: true, force: true });
    }
  }
}
