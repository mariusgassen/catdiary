import { NextResponse } from "next/server";
import { requireUserId, UnauthorizedError } from "@/lib/auth-helpers";
import { getAuthorizedPhoto } from "@/lib/photos";
import { isValidObjectKey } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  let viewerId: string;
  try {
    viewerId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }
    throw err;
  }

  const { key } = await params;
  const objectKey = key.join("/");
  if (!isValidObjectKey(objectKey)) {
    return new NextResponse(null, { status: 404 });
  }

  const object = await getAuthorizedPhoto(viewerId, objectKey);
  if (!object?.Body) {
    return new NextResponse(null, { status: 404 });
  }

  const headers = new Headers();
  if (object.ContentType) headers.set("Content-Type", object.ContentType);
  if (object.ContentLength) headers.set("Content-Length", String(object.ContentLength));
  headers.set("Cache-Control", "private, max-age=3600");

  return new NextResponse(object.Body.transformToWebStream(), { headers });
}
