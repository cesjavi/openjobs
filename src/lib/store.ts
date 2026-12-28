import "server-only";
import { randomUUID } from "node:crypto";
import { q } from "./db";
import { canonicalUrl, classify, classifyManual, defaultSettings, identityKeys, isManualUrl, plain } from "./rules";
import { configuredSources, SOURCE_NAMES } from "./sources/common";
import { aiConfigured } from "./ai";
import {
  blindIndex,
  decryptJson,
  decryptText,
  encryptJson,
  encryptText,
  hashPassword,
  reviewToken,
  validPassword
} from "./crypto";
import { HttpError } from "./http";
import type { CandidateJob, CvInfo, CvVariant, DashboardData, DeliveryInfo, Draft, Job, SearchProfile, SearchRun, Settings } from "./types";

interface EncryptedUserRow {
  id: string;
  email_enc: string;
  name_enc: string;
  password_hash?: string;
}

interface EncryptedDraftRow {
  id: string;
  job_id: string;
  revision: number;
  payload_enc: string;
  cv_id: string;
  filename_enc: string;
  sha256: string;
  category: CvVariant;
  settings_enc: string;
}

export interface DraftSecretPayload {
  recipient: string;
  contact_source: string;
  subject: string;
  body: string;
}

export async function createUser(name: string, email: string, password: string): Promise<{ id: string; email: string; name: string }> {
  const id = randomUUID();
  const normalizedEmail = email.trim().toLowerCase();
  const emailHash = blindIndex(normalizedEmail, "email");
  const emailEnc = encryptText(id, "user:email", normalizedEmail);
  const nameEnc = encryptText(id, "user:name", name);
  const hash = hashPassword(password);
  const initial = defaultSettings(name, normalizedEmail);
  const settingsEnc = encryptJson(id, "settings", initial);

  const rows = await q<{ id: string }>(
    `WITH u AS (
      INSERT INTO users(id, email_hash, email_enc, name_enc, password_hash)
      VALUES($1, $2, $3, $4, $5)
      ON CONFLICT (email_hash) DO NOTHING
      RETURNING id
    ), s AS (
      INSERT INTO settings(user_id, data_enc)
      SELECT id, $6 FROM u
    )
    SELECT id FROM u`,
    [id, emailHash, emailEnc, nameEnc, hash, settingsEnc]
  );
  if (!rows.length) throw new HttpError("An account with that email already exists.", 409);
  return { id, email: normalizedEmail, name };
}

export async function authenticateUser(email: string, password: string): Promise<{ id: string; email: string; name: string } | null> {
  const emailHash = blindIndex(email, "email");
  const [user] = await q<EncryptedUserRow>(
    "SELECT id, email_enc, name_enc, password_hash FROM users WHERE email_hash=$1",
    [emailHash]
  );
  if (!user || !user.password_hash || !validPassword(password, user.password_hash)) return null;
  return {
    id: user.id,
    email: decryptText(user.id, "user:email", user.email_enc),
    name: decryptText(user.id, "user:name", user.name_enc)
  };
}

export async function getUser(userId: string) {
  const [user] = await q<EncryptedUserRow>("SELECT id, email_enc, name_enc FROM users WHERE id=$1", [userId]);
  if (!user) throw new HttpError("Invalid session. Please sign in again.", 401);
  return {
    id: user.id,
    email: decryptText(user.id, "user:email", user.email_enc),
    name: decryptText(user.id, "user:name", user.name_enc)
  };
}

export async function getSettings(userId: string): Promise<Settings> {
  const [row] = await q<{ data_enc: string; name_enc: string; email_enc: string }>(
    "SELECT s.data_enc, u.name_enc, u.email_enc FROM settings s JOIN users u ON u.id=s.user_id WHERE s.user_id=$1",
    [userId]
  );
  if (!row) throw new HttpError("User profile not found.", 404);
  const name = decryptText(userId, "user:name", row.name_enc);
  const email = decryptText(userId, "user:email", row.email_enc);
  const stored = decryptJson<Partial<Settings>>(userId, "settings", row.data_enc);
  return { ...defaultSettings(name, email), ...stored };
}

export async function dashboard(userId: string): Promise<DashboardData> {
  const [user, settings, jobs, rawCvs, rawDeliveries, runs] = await Promise.all([
    getUser(userId),
    getSettings(userId),
    q<Job>("SELECT * FROM jobs WHERE user_id=$1 ORDER BY score DESC, first_seen DESC LIMIT 500", [userId]),
    q<{ id: string; category: CvVariant; filename_enc: string; sha256: string; created_at: string; active: boolean }>(
      "SELECT id, category, filename_enc, sha256, created_at, active FROM cvs WHERE user_id=$1 AND active ORDER BY category",
      [userId]
    ),
    q<{ id: string; kind: "application" | "digest"; state: "sending" | "sent" | "uncertain"; created_at: string; last_error: string | null; provider_id: string | null; job_id: string | null; payload_enc: string }>(
      "SELECT id, kind, state, created_at, last_error, provider_id, job_id, payload_enc FROM deliveries WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",
      [userId]
    ),
    q<SearchRun>("SELECT * FROM search_runs WHERE user_id=$1 ORDER BY started_at DESC LIMIT 12", [userId])
  ]);

  const cvs: CvInfo[] = rawCvs.map(c => ({
    id: c.id,
    category: c.category,
    filename: decryptText(userId, "cv:filename", c.filename_enc),
    sha256: c.sha256,
    created_at: c.created_at,
    active: c.active
  }));

  const deliveries: DeliveryInfo[] = rawDeliveries.map(d => {
    const p = decryptJson<{ to: string[]; subject: string; text: string; cvId?: string }>(userId, "delivery:payload", d.payload_enc);
    return {
      id: d.id,
      kind: d.kind,
      state: d.state,
      created_at: d.created_at,
      last_error: d.last_error,
      provider_id: d.provider_id,
      job_id: d.job_id,
      payload: { to: p.to, subject: p.subject, text: p.text, ...(p.cvId ? { cvId: p.cvId } : {}) }
    };
  });

  const sources = configuredSources(settings);
  const hasSource = sources.length > 0;
  return {
    user,
    settings,
    jobs,
    cvs,
    deliveries,
    runs,
    sources: sources.map(s => SOURCE_NAMES[s]),
    ready: {
      database: true,
      source: hasSource,
      search: process.env.SEARCH_ENABLED === "true" && hasSource,
      mail: process.env.EMAIL_DELIVERY_ENABLED === "true" && !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM,
      cvKey: /^[a-f0-9]{64}$/i.test(process.env.DATA_ENCRYPTION_KEY || process.env.CV_ENCRYPTION_KEY || ""),
      ai: aiConfigured(),
      registration: process.env.REGISTRATION_ENABLED !== "false"
    },
    searchTime: process.env.SEARCH_TIME_LABEL || "08:00"
  };
}

export async function ingest(userId: string, raw: CandidateJob, profile: SearchProfile, manual = false): Promise<{ added: boolean; id?: string }> {
  const job = {
    ...raw,
    title: plain(raw.title).slice(0, 250),
    company: plain(raw.company).slice(0, 160),
    location: plain(raw.location).slice(0, 200),
    description: plain(raw.description).slice(0, 10000),
    salary: plain(raw.salary).slice(0, 150),
    url: manual && isManualUrl(raw.url) ? raw.url : canonicalUrl(raw.url)
  };
  const match = manual ? classifyManual(job, profile) : classify(job, profile);
  if (!match) return { added: false };
  const keys = identityKeys(job);
  const existing = await q<{ job_id: string }>(
    "SELECT job_id FROM job_keys WHERE user_id=$1 AND key=ANY($2::text[]) LIMIT 1",
    [userId, keys]
  );
  if (existing[0]) {
    await q("UPDATE jobs SET last_seen=now() WHERE id=$1 AND user_id=$2", [existing[0].job_id, userId]);
    await q(
      "INSERT INTO job_keys(user_id, key, job_id) SELECT $1::uuid, unnest($2::text[]), $3::uuid ON CONFLICT DO NOTHING",
      [userId, keys, existing[0].job_id]
    );
    return { added: false, id: existing[0].job_id };
  }
  const id = randomUUID();
  const rows = await q<{ id: string }>(
    `WITH inserted AS (
      INSERT INTO jobs(id, user_id, source, source_id, url, title, company, location, description, salary, category, pay, score, warnings, published_at, area)
      VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, $15::timestamptz, $17)
      ON CONFLICT (user_id, url) DO NOTHING RETURNING id
    ), keys AS (
      INSERT INTO job_keys(user_id, key, job_id) SELECT $2::uuid, unnest($16::text[]), id FROM inserted ON CONFLICT DO NOTHING
    ) SELECT id FROM inserted`,
    [
      id,
      userId,
      job.source,
      job.sourceId,
      job.url,
      job.title,
      job.company,
      job.location,
      job.description,
      job.salary,
      match.category,
      match.pay,
      match.score,
      JSON.stringify(match.warnings),
      job.publishedAt || null,
      keys,
      match.area
    ]
  );
  return { added: rows.length === 1, id: rows[0]?.id };
}

export async function lock(name: string, seconds = 360) {
  const token = randomUUID();
  const rows = await q(
    `INSERT INTO locks(name, token, expires_at) VALUES($1, $2, now()+make_interval(secs=>$3))
     ON CONFLICT(name) DO UPDATE SET token=excluded.token, expires_at=excluded.expires_at
     WHERE locks.expires_at<now() RETURNING token`,
    [name, token, seconds]
  );
  return rows.length ? token : null;
}

export async function unlock(name: string, token: string) {
  await q("DELETE FROM locks WHERE name=$1 AND token=$2", [name, token]);
}

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export function memoryRateLimit(bucket: string, max: number, seconds: number) {
  const now = Date.now();
  const current = memoryBuckets.get(bucket);
  if (!current || current.resetAt <= now) {
    memoryBuckets.set(bucket, { count: 1, resetAt: now + seconds * 1000 });
    return true;
  }
  current.count += 1;
  return current.count <= max;
}

export async function rateLimit(bucket: string, max: number, seconds: number) {
  if (!process.env.DATABASE_URL) return memoryRateLimit(bucket, max, seconds);
  const [r] = await q<{ count: number }>(
    `INSERT INTO rate_limits(bucket, count, reset_at) VALUES($1, 1, now()+make_interval(secs=>$2))
     ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_limits.reset_at<now() THEN 1 ELSE rate_limits.count+1 END,
     reset_at=CASE WHEN rate_limits.reset_at<now() THEN excluded.reset_at ELSE rate_limits.reset_at END RETURNING count`,
    [bucket, seconds]
  );
  return r.count <= max;
}

function hydrateDraft(userId: string, row: EncryptedDraftRow, includeToken: boolean): Draft {
  const secret = decryptJson<DraftSecretPayload>(userId, "draft", row.payload_enc);
  const settings = decryptJson<Partial<Settings>>(userId, "settings", row.settings_enc);
  const draft: Draft = {
    id: row.id,
    job_id: row.job_id,
    revision: row.revision,
    recipient: secret.recipient,
    contact_source: secret.contact_source,
    subject: secret.subject,
    body: secret.body,
    cv_id: row.cv_id,
    filename: decryptText(userId, "cv:filename", row.filename_enc),
    sha256: row.sha256,
    category: row.category,
    replyTo: settings.email || "",
    from: process.env.EMAIL_FROM || ""
  };
  if (includeToken) draft.reviewToken = reviewToken(userId, draft);
  return draft;
}

export async function getDraft(userId: string, jobId: string) {
  const [row] = await q<EncryptedDraftRow>(
    `SELECT d.id, d.job_id, d.revision, d.payload_enc, d.cv_id, c.filename_enc, c.sha256, c.category, s.data_enc AS settings_enc
     FROM drafts d
     JOIN cvs c ON c.id=d.cv_id AND c.user_id=$1
     JOIN settings s ON s.user_id=$1
     WHERE d.job_id=$2 AND d.user_id=$1`,
    [userId, jobId]
  );
  return row ? hydrateDraft(userId, row, true) : null;
}

export async function currentDraft(userId: string, id: string) {
  const [row] = await q<EncryptedDraftRow>(
    `SELECT d.id, d.job_id, d.revision, d.payload_enc, d.cv_id, c.filename_enc, c.sha256, c.category, s.data_enc AS settings_enc
     FROM drafts d
     JOIN cvs c ON c.id=d.cv_id AND c.user_id=$1
     JOIN settings s ON s.user_id=$1
     WHERE d.id=$2 AND d.user_id=$1`,
    [userId, id]
  );
  return row ? hydrateDraft(userId, row, false) : null;
}
