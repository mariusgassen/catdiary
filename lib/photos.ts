import type { GetObjectCommandOutput } from "@aws-sdk/client-s3";
import { canViewCatEntry } from "@/lib/catEntries";
import { db } from "@/lib/db";
import { getObject, isOwnedCatEntryPhotoKey, isValidObjectKey } from "@/lib/storage";

export type PhotoDeps = {
  hasActiveAvatar: (avatarKey: string) => Promise<boolean>;
  findPhotoEntryOwnerIds: (objectKey: string) => Promise<string[]>;
  canViewCatEntry: (viewerId: string | null, ownerId: string) => Promise<boolean>;
  getObject: (objectKey: string) => Promise<GetObjectCommandOutput>;
};

const defaultPhotoDeps: PhotoDeps = {
  async hasActiveAvatar(avatarKey) {
    const user = await db.user.findFirst({ where: { avatarKey }, select: { id: true } });
    return Boolean(user);
  },
  async findPhotoEntryOwnerIds(objectKey) {
    const rows = await db.catEntryPhoto.findMany({
      where: { OR: [{ photoKey: objectKey }, { thumbKey: objectKey }] },
      select: { catEntry: { select: { ownerId: true } } },
    });
    return rows.map((row) => row.catEntry.ownerId);
  },
  canViewCatEntry,
  getObject,
};

function catEntryKeyUploaderId(objectKey: string): string | null {
  if (!objectKey.startsWith("cat-entries/")) return null;
  const [, uploaderId, rest] = objectKey.split("/");
  return uploaderId && rest ? uploaderId : null;
}

/**
 * Enforces photo read access for an authenticated viewer:
 * - Active user avatars (`avatars/...` matching `User.avatarKey`) are readable by any signed-in user.
 * - Entry photos (`CatEntryPhoto`) follow `canViewCatEntry` (self, public diary, or approved follower).
 * - Unattached uploads under `cat-entries/<viewerId>/...` are readable only by their uploader.
 * - Any other or unknown S3 key is denied.
 */
export async function canViewPhotoObject(
  viewerId: string,
  objectKey: string,
  deps: PhotoDeps = defaultPhotoDeps,
): Promise<boolean> {
  if (!viewerId || !isValidObjectKey(objectKey)) return false;

  if (objectKey.startsWith("avatars/")) {
    return deps.hasActiveAvatar(objectKey);
  }

  const ownerIds = await deps.findPhotoEntryOwnerIds(objectKey);
  if (ownerIds.length > 0) {
    // Defense-in-depth: if the key itself carries an uploader prefix, also require
    // visibility against that uploader so cross-user keys can never leak.
    const uploaderId = catEntryKeyUploaderId(objectKey);
    if (uploaderId && !(await deps.canViewCatEntry(viewerId, uploaderId))) {
      return false;
    }

    for (const ownerId of new Set(ownerIds)) {
      if (await deps.canViewCatEntry(viewerId, ownerId)) {
        return true;
      }
    }
    return false;
  }

  return isOwnedCatEntryPhotoKey(viewerId, objectKey);
}

/** Fetches a storage object only if `viewerId` is allowed to see it; returns null when denied or missing. */
export async function getAuthorizedPhoto(
  viewerId: string,
  objectKey: string,
  deps: PhotoDeps = defaultPhotoDeps,
): Promise<GetObjectCommandOutput | null> {
  if (!(await canViewPhotoObject(viewerId, objectKey, deps))) {
    return null;
  }

  try {
    return await deps.getObject(objectKey);
  } catch (err: unknown) {
    const code = (err as { Code?: string; name?: string }).Code ?? (err as { name?: string }).name;
    if (code === "NoSuchKey") return null;
    throw err;
  }
}
