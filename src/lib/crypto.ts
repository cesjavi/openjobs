import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Draft } from "./types";

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function secret(name: string, min = 32) {
  const s = process.env[name];
  if (!s || s.length < min) throw new Error(`Missing required env variable ${name}.`);
  return s;
}

export function sign(value: string) {
  return createHmac("sha256", secret("SESSION_SECRET")).update(value).digest("base64url");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function validPassword(password: string, stored: string) {
  try {
    const [algorithm, salt, expected] = stored.split(":");
    if (algorithm !== "scrypt" || !salt || !expected || expected.length !== 128) return false;
    return safeEqual(scryptSync(password, salt, 64).toString("hex"), expected);
  } catch {
    return false;
  }
}

export function issueSession(userId: string, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: now + 12 * 3600000, nonce: randomBytes(18).toString("hex") })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function parseSession(token: string, now = Date.now()): { userId: string } | null {
  try {
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra || !safeEqual(signature, sign(payload))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof data.uid !== "string" || !data.uid) return null;
    if (typeof data.exp !== "number" || data.exp <= now || data.exp > now + 12 * 3600000) return null;
    return { userId: data.uid };
  } catch {
    return null;
  }
}

function masterKey(): Buffer {
  const raw = process.env.DATA_ENCRYPTION_KEY || process.env.CV_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(raw)) {
    throw new Error("Configure DATA_ENCRYPTION_KEY or CV_ENCRYPTION_KEY (64 hex characters).");
  }
  return Buffer.from(raw, "hex");
}

// Clave única por usuario derivada con HKDF-SHA256: aisla criptográficamente los datos de cada cuenta.
function userKey(userId: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", masterKey(), Buffer.from(userId, "utf8"), Buffer.from(`openjobs:${purpose}:v1`, "utf8"), 32));
}

// Índice ciego determinístico (HMAC-SHA256) para buscar por email sin guardar el email en texto plano.
export function blindIndex(value: string, scope = "email"): string {
  const normalized = value.trim().toLowerCase();
  const key = Buffer.from(hkdfSync("sha256", masterKey(), Buffer.from("openjobs-index", "utf8"), Buffer.from(scope, "utf8"), 32));
  return createHmac("sha256", key).update(normalized).digest("hex");
}

export function encryptBytes(userId: string, purpose: string, bytes: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", userKey(userId, purpose), iv);
  cipher.setAAD(Buffer.from(`${userId}:${purpose}`, "utf8"));
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return `v1.${[iv, cipher.getAuthTag(), data].map(x => x.toString("base64")).join(".")}`;
}

export function decryptBytes(userId: string, purpose: string, value: string): Buffer {
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Invalid encrypted payload format.");
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv("aes-256-gcm", userKey(userId, purpose), Buffer.from(ivB64, "base64"));
  decipher.setAAD(Buffer.from(`${userId}:${purpose}`, "utf8"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]);
}

export function encryptText(userId: string, purpose: string, text: string): string {
  return encryptBytes(userId, purpose, Buffer.from(text, "utf8"));
}

export function decryptText(userId: string, purpose: string, value: string): string {
  return decryptBytes(userId, purpose, value).toString("utf8");
}

export function encryptJson(userId: string, purpose: string, data: unknown): string {
  return encryptText(userId, purpose, JSON.stringify(data));
}

export function decryptJson<T>(userId: string, purpose: string, value: string): T {
  return JSON.parse(decryptText(userId, purpose, value)) as T;
}

export function encryptCv(userId: string, bytes: Buffer): string {
  return encryptBytes(userId, "cv", bytes);
}

export function decryptCv(userId: string, value: string): Buffer {
  return decryptBytes(userId, "cv", value);
}

export function reviewToken(userId: string, d: Draft) {
  return sign(JSON.stringify(["approve-v2", userId, d.id, d.revision, d.recipient, d.contact_source, d.subject, d.body, d.cv_id, d.sha256, d.replyTo, d.from]));
}
