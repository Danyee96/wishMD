import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createId } from '@paralleldrive/cuid2';
import { IsIn } from 'class-validator';
import { and, eq, exists, inArray, sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import multer from 'multer';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import { AuthUser, CurrentUser, Public } from '../common/auth.decorators';
import { postVisibleTo } from '../common/visibility';
import { Db, InjectDb } from '../db/db.module';
import { conversationMembers, files, messages, posts } from '../db/schema';
import { StorageService } from '../platform/storage.service';
import { VideoProcessor } from './video.processor';

const PURPOSES = ['AVATAR', 'COVER', 'VERIFICATION', 'POST_MEDIA', 'MESSAGE_ATTACHMENT', 'ARTICLE_IMAGE'] as const;
type Purpose = (typeof PURPOSES)[number];

const MB = 1024 * 1024;
const IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif'];
const PDF = ['application/pdf'];
const OFFICE = [
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
const VIDEO = ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp', 'video/x-m4v', 'video/x-matroska'];

type Kind = 'image' | 'video' | 'document';
const kindOf = (mime: string): Kind | null =>
  IMAGE.includes(mime) ? 'image' : VIDEO.includes(mime) ? 'video' : [...PDF, ...OFFICE].includes(mime) ? 'document' : null;

/** What each upload purpose accepts, and the size limit per kind. */
const RULES: Record<Purpose, Partial<Record<Kind, number>> & { pdfOnly?: boolean }> = {
  AVATAR: { image: 10 * MB },
  COVER: { image: 10 * MB },
  VERIFICATION: { image: 10 * MB, document: 10 * MB, pdfOnly: true },
  POST_MEDIA: { image: 15 * MB, video: 200 * MB, document: 25 * MB },
  MESSAGE_ATTACHMENT: { image: 15 * MB, video: 200 * MB, document: 25 * MB },
  ARTICLE_IMAGE: { image: 10 * MB },
};
export const MAX_UPLOAD = 200 * MB;

class UploadDto {
  @IsIn(PURPOSES as unknown as string[])
  purpose: Purpose;
}

export const fileView = (f: typeof files.$inferSelect) => ({
  id: f.id,
  name: f.name,
  mime: f.mime,
  size: f.size,
  status: f.status,
  kind: kindOf(f.mime) ?? 'document',
  durationSec: f.durationSec,
  width: f.width,
  height: f.height,
  url: `/api/files/${f.id}`,
  thumbUrl: f.thumbKey ? `/api/files/${f.id}/thumb` : null,
});

@Injectable()
export class FilesService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly storage: StorageService,
    private readonly video: VideoProcessor,
  ) {}

  async upload(user: AuthUser, file: Express.Multer.File, purpose: Purpose) {
    if (!file) throw new BadRequestException('No file');
    try {
      const kind = kindOf(file.mimetype);
      const rule = RULES[purpose];
      if (!kind || !rule[kind] || (kind === 'document' && rule.pdfOnly && file.mimetype !== 'application/pdf')) {
        throw new BadRequestException('This file type is not allowed here');
      }
      if (file.size > rule[kind]!) {
        throw new BadRequestException(`File is larger than ${Math.round(rule[kind]! / MB)} MB`);
      }
      const ext = (file.originalname.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
      const key = `${purpose.toLowerCase()}/${user.id}/${createId()}.${ext}`;
      const base = {
        ownerId: user.id,
        key,
        mime: file.mimetype,
        size: file.size,
        name: file.originalname.slice(0, 200),
        purpose,
      };

      if (kind === 'video') {
        // keep the temp file; the processor converts it, stores the MP4 and deletes the temp file
        const [row] = await this.db.insert(files).values({ ...base, status: 'PROCESSING' }).returning();
        this.video.enqueue({ fileId: row.id, inputPath: file.path, ownerId: user.id });
        return fileView(row);
      }

      await this.storage.putFile(key, file.path, file.mimetype);
      await fs.rm(file.path, { force: true });
      const [row] = await this.db.insert(files).values(base).returning();
      return fileView(row);
    } catch (e) {
      await fs.rm(file.path, { force: true }).catch(() => {});
      throw e;
    }
  }

  async canRead(user: AuthUser | undefined, file: typeof files.$inferSelect) {
    if (file.purpose === 'AVATAR' || file.purpose === 'COVER' || file.purpose === 'ARTICLE_IMAGE') return true;
    if (file.purpose === 'POST_MEDIA') {
      if (user && (file.ownerId === user.id || user.staffRole)) return true;
      // readable when at least one post the viewer can see carries it
      const [row] = await this.db
        .select({ id: posts.id })
        .from(posts)
        .where(and(sql`${file.id} = any(${posts.mediaIds})`, postVisibleTo(user)))
        .limit(1);
      return !!row;
    }
    if (!user) return false;
    if (file.ownerId === user.id) return true;
    const staff = user.staffRole;
    switch (file.purpose) {
      case 'VERIFICATION':
        return staff === 'ADMIN' || staff === 'VERIFIER';
      case 'MESSAGE_ATTACHMENT': {
        const [row] = await this.db
          .select({ ok: sql<number>`1` })
          .from(messages)
          .where(
            and(
              eq(messages.fileId, file.id),
              exists(
                this.db
                  .select({ one: sql`1` })
                  .from(conversationMembers)
                  .where(
                    and(
                      eq(conversationMembers.conversationId, messages.conversationId),
                      eq(conversationMembers.userId, user.id),
                    ),
                  ),
              ),
            ),
          )
          .limit(1);
        return !!row || staff === 'ADMIN' || staff === 'MODERATOR';
      }
      default:
        return false;
    }
  }

  async find(id: string) {
    const file = await this.db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) throw new NotFoundException();
    return file;
  }

  /** Display info for a list of file ids, in the same order. */
  async views(ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db.select().from(files).where(inArray(files.id, ids));
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ids.map((id) => byId.get(id)).filter((r): r is typeof files.$inferSelect => !!r).map(fileView);
  }
}

@Controller('files')
export class FilesController {
  constructor(
    private readonly service: FilesService,
    private readonly storage: StorageService,
  ) {}

  /** Files go to a temp folder on disk first, so large videos never sit in memory. */
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.diskStorage({ destination: os.tmpdir() }),
      limits: { fileSize: MAX_UPLOAD },
    }),
  )
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File, @Body() dto: UploadDto) {
    return this.service.upload(user, file, dto.purpose);
  }

  /** Processing status for videos (the web app polls this after upload). */
  @Get(':id/meta')
  async meta(@Param('id') id: string, @Req() req: Request & { user?: AuthUser }) {
    const file = await this.service.find(id);
    if (!(await this.service.canRead(req.user, file))) throw new ForbiddenException();
    return fileView(file);
  }

  @Public()
  @Get(':id/thumb')
  async thumb(@Param('id') id: string, @Req() req: Request & { user?: AuthUser }, @Res() res: Response) {
    const file = await this.service.find(id);
    if (!file.thumbKey || !(await this.service.canRead(req.user, file))) throw new NotFoundException();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    const stream = await this.storage.get(file.thumbKey);
    stream.on('error', () => res.status(404).end());
    stream.pipe(res);
  }

  /** Streams a stored file after checking the reader may see it. Supports Range for video seeking. */
  @Public()
  @Get(':id')
  async read(@Param('id') id: string, @Req() req: Request & { user?: AuthUser }, @Res() res: Response) {
    const file = await this.service.find(id);
    if (!(await this.service.canRead(req.user, file))) throw new ForbiddenException();
    if (file.status !== 'READY') {
      res.status(409).json({ message: file.status === 'PROCESSING' ? 'Video is still processing' : 'File failed to process' });
      return;
    }
    const inline = file.mime.startsWith('image/') || file.mime.startsWith('video/') || file.mime === 'application/pdf';
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', file.purpose === 'AVATAR' ? 'public, max-age=86400' : 'private, max-age=300');
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    );

    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && file.size > 0) {
      let start = range[1] ? Number(range[1]) : 0;
      let end = range[2] ? Number(range[2]) : file.size - 1;
      if (!range[1] && range[2]) {
        start = Math.max(0, file.size - Number(range[2]));
        end = file.size - 1;
      }
      end = Math.min(end, file.size - 1);
      if (start > end || start >= file.size) {
        res.status(416).setHeader('Content-Range', `bytes */${file.size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${file.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      const stream = await this.storage.get(file.key, { start, end });
      stream.on('error', () => res.end());
      stream.pipe(res);
      return;
    }
    res.setHeader('Content-Length', String(file.size));
    const stream = await this.storage.get(file.key);
    stream.on('error', () => res.status(404).end());
    stream.pipe(res);
  }
}

@Module({
  controllers: [FilesController],
  providers: [FilesService, VideoProcessor],
  exports: [FilesService],
})
export class FilesModule {}
