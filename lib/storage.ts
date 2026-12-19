import { randomUUID } from "crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  type GetObjectCommandOutput,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import sharp from "sharp";

const BUCKET = process.env.S3_BUCKET ?? "cat-diary-photos";

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION ?? "garage",
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  },
});

const THUMBNAIL_WIDTH = 480;

export function generateObjectKey(ownerId: string, extension: string): string {
  return `cat-entries/${ownerId}/${randomUUID()}.${extension}`;
}

/** Validates that a storage key is a clean relative path with no traversal segments. */
export function isValidObjectKey(objectKey: string): boolean {
  if (!objectKey || objectKey.startsWith("/") || objectKey.endsWith("/")) return false;
  if (objectKey.includes("\\") || objectKey.includes("\0")) return false;
  const segments = objectKey.split("/");
  return segments.every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}

/** True when `objectKey` is a valid key scoped to `ownerId`'s cat-entries upload prefix. */
export function isOwnedCatEntryPhotoKey(ownerId: string, objectKey: string): boolean {
  return Boolean(ownerId) && isValidObjectKey(objectKey) && objectKey.startsWith(`cat-entries/${ownerId}/`);
}

export function thumbnailKeyFor(photoKey: string): string {
  return photoKey.replace(/(\.[^./]+)$/, "-thumb$1");
}

export async function uploadObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }));
}

export async function getObject(key: string): Promise<GetObjectCommandOutput> {
  return s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
}

export async function deleteObject(key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

export async function processAndStoreThumbnail(originalBuffer: Buffer, photoKey: string): Promise<string> {
  const thumbKey = thumbnailKeyFor(photoKey);
  const thumbnail = await sharp(originalBuffer)
    .rotate()
    .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

  await uploadObject(thumbKey, thumbnail, "image/jpeg");
  return thumbKey;
}

export function generateAvatarKey(userId: string): string {
  return `avatars/${userId}/${randomUUID()}.jpg`;
}

export async function processAndStoreAvatar(originalBuffer: Buffer, avatarKey: string): Promise<void> {
  const processed = await sharp(originalBuffer)
    .rotate()
    .resize({ width: 256, height: 256, fit: "cover", position: "centre" })
    .jpeg({ quality: 85 })
    .toBuffer();
  await uploadObject(avatarKey, processed, "image/jpeg");
}
