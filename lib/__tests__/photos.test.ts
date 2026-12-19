import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GetObjectCommandOutput } from "@aws-sdk/client-s3";
import { canViewPhotoObject, getAuthorizedPhoto, type PhotoDeps } from "@/lib/photos";
import { isOwnedCatEntryPhotoKey, isValidObjectKey } from "@/lib/storage";

function makeDeps(overrides: Partial<PhotoDeps> = {}): PhotoDeps {
  return {
    hasActiveAvatar: async () => false,
    findPhotoEntryOwnerIds: async () => [],
    canViewCatEntry: async () => false,
    getObject: async () => ({ Body: {} as GetObjectCommandOutput["Body"] }) as GetObjectCommandOutput,
    ...overrides,
  };
}

describe("storage key validation", () => {
  it("accepts clean relative storage keys", () => {
    assert.equal(isValidObjectKey("cat-entries/user-1/photo.jpg"), true);
    assert.equal(isValidObjectKey("avatars/user-1/avatar.jpg"), true);
    assert.equal(isValidObjectKey("seed/placeholder.jpg"), true);
  });

  it("rejects traversal, slashes, backslashes, and NUL bytes", () => {
    assert.equal(isValidObjectKey(""), false);
    assert.equal(isValidObjectKey("/cat-entries/user-1/photo.jpg"), false);
    assert.equal(isValidObjectKey("cat-entries/user-1/"), false);
    assert.equal(isValidObjectKey("cat-entries/user-1/../user-2/photo.jpg"), false);
    assert.equal(isValidObjectKey("cat-entries/./photo.jpg"), false);
    assert.equal(isValidObjectKey("cat-entries//photo.jpg"), false);
    assert.equal(isValidObjectKey("cat-entries\\user-1\\photo.jpg"), false);
    assert.equal(isValidObjectKey("cat-entries/user-1/photo.jpg\0"), false);
  });

  it("checks exact owner prefix for cat-entry photo keys", () => {
    assert.equal(isOwnedCatEntryPhotoKey("user-1", "cat-entries/user-1/photo.jpg"), true);
    assert.equal(isOwnedCatEntryPhotoKey("user-1", "cat-entries/user-10/photo.jpg"), false);
    assert.equal(isOwnedCatEntryPhotoKey("user-1", "cat-entries/user-1/../user-2/photo.jpg"), false);
    assert.equal(isOwnedCatEntryPhotoKey("", "cat-entries//photo.jpg"), false);
  });
});

describe("canViewPhotoObject", () => {
  it("denies empty viewerId or invalid keys", async () => {
    assert.equal(await canViewPhotoObject("", "cat-entries/user-1/photo.jpg", makeDeps()), false);
    assert.equal(
      await canViewPhotoObject("user-1", "cat-entries/user-1/../user-2/photo.jpg", makeDeps()),
      false,
    );
  });

  it("allows active avatars for signed-in users and denies inactive avatar keys", async () => {
    const active = makeDeps({ hasActiveAvatar: async (key) => key === "avatars/u2/current.jpg" });
    assert.equal(await canViewPhotoObject("u1", "avatars/u2/current.jpg", active), true);
    assert.equal(await canViewPhotoObject("u1", "avatars/u2/old.jpg", active), false);
  });

  it("enforces entry visibility for attached entry photos", async () => {
    const deps = makeDeps({
      findPhotoEntryOwnerIds: async () => ["owner-1"],
      canViewCatEntry: async (viewerId, ownerId) => viewerId === "follower-1" && ownerId === "owner-1",
    });

    assert.equal(await canViewPhotoObject("follower-1", "cat-entries/owner-1/a.jpg", deps), true);
    assert.equal(await canViewPhotoObject("stranger", "cat-entries/owner-1/a.jpg", deps), false);
  });

  it("denies attached photos if key uploader prefix is not visible to viewer", async () => {
    const deps = makeDeps({
      findPhotoEntryOwnerIds: async () => ["attacker"],
      canViewCatEntry: async (_viewerId, ownerId) => ownerId === "attacker",
    });

    assert.equal(await canViewPhotoObject("attacker", "cat-entries/victim/secret.jpg", deps), false);
  });

  it("allows unattached uploads only for their own uploader", async () => {
    const deps = makeDeps();
    assert.equal(await canViewPhotoObject("u1", "cat-entries/u1/pending.jpg", deps), true);
    assert.equal(await canViewPhotoObject("u2", "cat-entries/u1/pending.jpg", deps), false);
    assert.equal(await canViewPhotoObject("u1", "private/backup.tar.gz", deps), false);
  });
});

describe("getAuthorizedPhoto", () => {
  it("does not fetch from storage when access is denied", async () => {
    let fetched = false;
    const deps = makeDeps({
      findPhotoEntryOwnerIds: async () => ["owner-1"],
      canViewCatEntry: async () => false,
      getObject: async () => {
        fetched = true;
        return {} as GetObjectCommandOutput;
      },
    });

    const result = await getAuthorizedPhoto("stranger", "cat-entries/owner-1/a.jpg", deps);
    assert.equal(result, null);
    assert.equal(fetched, false);
  });

  it("returns null on NoSuchKey and rethrows unexpected storage errors", async () => {
    const missingDeps = makeDeps({
      hasActiveAvatar: async () => true,
      getObject: async () => {
        throw Object.assign(new Error("missing"), { Code: "NoSuchKey" });
      },
    });
    assert.equal(await getAuthorizedPhoto("u1", "avatars/u2/a.jpg", missingDeps), null);

    const brokenDeps = makeDeps({
      hasActiveAvatar: async () => true,
      getObject: async () => {
        throw new Error("S3 unreachable");
      },
    });
    await assert.rejects(() => getAuthorizedPhoto("u1", "avatars/u2/a.jpg", brokenDeps), /S3 unreachable/);
  });
});
