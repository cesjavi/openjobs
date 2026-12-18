import "server-only";
import { z } from "zod";
import { parseSession } from "./crypto";

export const SESSION_COOKIE = "openjobs_session";

export class HttpError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function checkOrigin(req: Request) {
  let expected: string;
  try {
    expected = new URL(process.env.APP_URL || "").origin;
  } catch {
    throw new HttpError("Configure APP_URL with this app's domain.", 503);
  }
  if (req.headers.get("origin") !== expected) {
    throw new HttpError("Invalid request origin. Open the app from its configured domain.", 403);
  }
}

export function requireSession(req: Request): { userId: string } {
  const token = (req.headers.get("cookie") || "")
    .split(";")
    .map(x => x.trim())
    .find(x => x.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1) || "";
  const session = parseSession(token);
  if (!session) throw new HttpError("Sign in to continue.", 401);
  return session;
}

export async function readBody(req: Request, limit = 65536) {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > limit) throw new HttpError("The file or form exceeds the maximum allowed size.", 413);
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new HttpError("The file or form exceeds the maximum allowed size.", 413);
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(parts);
}

export async function jsonInput<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError("Request body must be JSON.");
  }
  let data: unknown;
  try {
    data = JSON.parse((await readBody(req)).toString("utf8"));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError("Invalid JSON payload.");
  }
  return schema.parse(data);
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store, private", ...headers } });
}
