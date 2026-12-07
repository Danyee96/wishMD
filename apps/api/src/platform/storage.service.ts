import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Private object storage. Uses any S3-compatible service (MinIO on the VPS, Cloudflare R2, AWS S3)
 * when S3_ENDPOINT is set; otherwise stores files on local disk for development.
 * Files are streamed in and out, so large videos never sit fully in memory.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: S3Client | null = null;
  private readonly bucket: string;
  private readonly localDir: string;

  constructor(config: ConfigService) {
    this.bucket = config.get('S3_BUCKET') ?? 'wishmd';
    this.localDir = path.resolve(config.get('UPLOAD_DIR') ?? './uploads');
    const endpoint = config.get<string>('S3_ENDPOINT');
    if (endpoint) {
      this.s3 = new S3Client({
        endpoint,
        region: config.get('S3_REGION') ?? 'us-east-1',
        forcePathStyle: config.get('S3_FORCE_PATH_STYLE') !== 'false',
        credentials: {
          accessKeyId: config.getOrThrow('S3_ACCESS_KEY'),
          secretAccessKey: config.getOrThrow('S3_SECRET_KEY'),
        },
      });
    } else {
      this.logger.warn(`S3 not configured, storing uploads in ${this.localDir}`);
    }
  }

  /** Stores a file that is already on local disk (multer temp file or ffmpeg output). */
  async putFile(key: string, filePath: string, contentType: string) {
    const { size } = await fs.stat(filePath);
    if (this.s3) {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: createReadStream(filePath),
          ContentLength: size,
          ContentType: contentType,
        }),
      );
      return size;
    }
    const target = path.join(this.localDir, key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await pipeline(createReadStream(filePath), createWriteStream(target));
    return size;
  }

  async get(key: string, range?: ByteRange): Promise<Readable> {
    if (this.s3) {
      const res = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Range: range ? `bytes=${range.start}-${range.end}` : undefined,
        }),
      );
      return res.Body as Readable;
    }
    return createReadStream(path.join(this.localDir, key), range ? { start: range.start, end: range.end } : {});
  }

  async remove(key: string) {
    if (this.s3) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
      return;
    }
    await fs.rm(path.join(this.localDir, key), { force: true });
  }
}
