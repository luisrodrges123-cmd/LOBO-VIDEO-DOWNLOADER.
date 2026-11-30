import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

export const r2Configured = Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET_NAME);
const client = r2Configured ? new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY }
}) : null;

function requireR2() {
  if (!client) throw new Error('Cloudflare R2 no está configurado.');
  return client;
}

export async function createUploadUrl({ key, mimeType, sizeBytes }) {
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME, Key: key, ContentType: mimeType, ContentLength: sizeBytes
  });
  const url = await getSignedUrl(requireR2(), command, { expiresIn: 300 });
  return { url, headers: { 'Content-Type': mimeType } };
}

export async function createDownloadUrl({ key, mimeType, filename }) {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 150) || 'media-file';
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME, Key: key, ResponseContentType: mimeType,
    ResponseContentDisposition: `attachment; filename="${safeName}"`
  });
  return getSignedUrl(requireR2(), command, { expiresIn: 120 });
}

export async function createPreviewUrl({ key, mimeType }) {
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME, Key: key, ResponseContentType: mimeType,
    ResponseContentDisposition: 'inline'
  });
  return getSignedUrl(requireR2(), command, { expiresIn: 120 });
}

export async function getObjectMetadata(key) {
  return requireR2().send(new HeadObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }));
}

export async function deleteObject(key) {
  return requireR2().send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }));
}
