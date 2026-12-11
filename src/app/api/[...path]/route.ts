import { randomUUID } from "node:crypto";
import { z } from "zod";
import { q } from "@/lib/db";
import {
  approveSchema,
  categorySchema,
  cvContentType,
  draftSchema,
  importSchema,
  loginSchema,
  publicSearchSchema,
  registerSchema,
  settingsSchema,
  validateCv
} from "@/lib/validation";
import { decryptCv, decryptText, encryptCv, encryptJson, encryptText, issueSession, safeEqual } from "@/lib/crypto";
import {
  authenticateUser,
  createUser,
  dashboard,
  getDraft,
  getSettings,
  ingest,
  lock,
  memoryRateLimit,
  rateLimit,
  unlock
} from "@/lib/store";
import { classify, hash } from "@/lib/rules";
import { approveApplication, saveDraft } from "@/lib/applications";
import { runPublicSearch, runScheduledSearchAll, runSearchForUser } from "@/lib/search";
import { retryDelivery } from "@/lib/mail";
import { generateDraft } from "@/lib/ai";
import type { Job } from "@/lib/types";
import { checkOrigin, HttpError, json, jsonInput, readBody, requireSession, SESSION_COOKIE } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const uuid = z.uuid();
type Context = { params: Promise<{ path: string[] }> };

function sessionCookie(userId: string) {
  let secure = "";
  try {
    if (new URL(process.env.APP_URL || "").protocol === "https:") secure = "; Secure";
  } catch {
    /* ignore */
  }
  return `${SESSION_COOKIE}=${issueSession(userId)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=43200${secure}`;
}

async function route(req: Request, context: Context) {
  const { path } = await context.params;
  const key = path.join("/");
  const method = req.method;

  if (key === "cron/search" && method === "GET") {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 32 || !safeEqual(req.headers.get("authorization") || "", `Bearer ${secret}`)) {
      throw new HttpError("No autorizado.", 401);
    }
    if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return json({ state: "preview_disabled" });
    const result = await runScheduledSearchAll();
    return json(result, result.state === "partial" ? 503 : 200);
  }

  if (!["GET", "HEAD"].includes(method)) checkOrigin(req);

  if (key === "public/search" && method === "POST") {
    const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") || "unknown" : "local";
    if (!memoryRateLimit(`pub-search:${hash(ip)}`, 12, 600)) {
      throw new HttpError("Demasiadas búsquedas seguidas. Esperá unos minutos o creá tu cuenta.", 429);
    }
    const profile = await jsonInput(req, publicSearchSchema);
    return json(await runPublicSearch(profile));
  }

  if (key === "auth/register" && method === "POST") {
    if (process.env.REGISTRATION_ENABLED === "false") {
      throw new HttpError("El registro de nuevas cuentas está deshabilitado en esta instancia.", 403);
    }
    if (!process.env.SESSION_SECRET || !process.env.DATABASE_URL) {
      throw new HttpError("Completá la configuración inicial de la app. Podés ver la demostración mientras tanto.", 503);
    }
    const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") || "unknown" : "local";
    if (!(await rateLimit(`register:${hash(ip)}`, 10, 3600))) {
      throw new HttpError("Demasiados registros recientes. Esperá un momento.", 429);
    }
    const data = await jsonInput(req, registerSchema);
    const user = await createUser(data.name, data.email, data.password);
    return json({ ok: true, user }, 201, { "Set-Cookie": sessionCookie(user.id) });
  }

  if (key === "auth/login" && method === "POST") {
    if (!process.env.SESSION_SECRET || !process.env.DATABASE_URL) {
      throw new HttpError("Completá la configuración inicial de la app. Podés ver la demostración mientras tanto.", 503);
    }
    const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") || "unknown" : "local";
    const [globalOk, ipOk] = await Promise.all([rateLimit("login:global", 100, 900), rateLimit(`login:${hash(ip)}`, 15, 900)]);
    if (!globalOk || !ipOk) throw new HttpError("Demasiados intentos. Esperá 15 minutos.", 429);
    const data = await jsonInput(req, loginSchema);
    const user = await authenticateUser(data.email, data.password);
    if (!user) throw new HttpError("El email o la contraseña no son correctos.", 401);
    return json({ ok: true, user }, 200, { "Set-Cookie": sessionCookie(user.id) });
  }

  if (key === "auth/logout" && method === "POST") {
    return json({ ok: true }, 200, { "Set-Cookie": `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0` });
  }

  const { userId } = requireSession(req);

  if (key === "dashboard" && method === "GET") return json(await dashboard(userId));

  if (key === "settings" && method === "PUT") {
    const data = await jsonInput(req, settingsSchema);
    const old = await getSettings(userId);
    if (data.alertsEnabled && (!old.alertsEnabled || old.email !== data.email) && data.alertConsent !== true) {
      throw new HttpError("Confirmá que autorizás las alertas a este correo.");
    }
    const { alertConsent, ...settings } = data;
    void alertConsent;
    await q(
      "UPDATE settings SET data_enc=$1, updated_at=now(), alert_consent_at=CASE WHEN $2 THEN now() ELSE alert_consent_at END WHERE user_id=$3",
      [encryptJson(userId, "settings", settings), settings.alertsEnabled && data.alertConsent === true, userId]
    );
    await q("UPDATE users SET name_enc=$1 WHERE id=$2", [encryptText(userId, "user:name", settings.name), userId]);
    return json({ ok: true });
  }

  if (key === "search" && method === "POST") {
    if (!(await rateLimit(`search:manual:${userId}`, 3, 3600))) {
      throw new HttpError("Ya hiciste tres búsquedas manuales esta hora. Volvé a intentar más tarde.", 429);
    }
    return json(await runSearchForUser(userId, false));
  }

  if (key === "jobs/import" && method === "POST") {
    const data = await jsonInput(req, importSchema);
    const settings = await getSettings(userId);
    const candidate = { ...data, source: "Carga manual", sourceId: hash(data.url) };
    if (!classify(candidate, settings)) {
      throw new HttpError("El aviso no coincide con tu perfil IT (stack, categorías o regiones activadas). Ajustá tu perfil o revisá la ubicación.");
    }
    const token = await lock(`ingest:${userId}`);
    if (!token) throw new HttpError("Hay una búsqueda en curso. Intentá al terminar.", 409);
    try {
      return json(await ingest(userId, candidate, settings));
    } finally {
      await unlock(`ingest:${userId}`, token);
    }
  }

  if (path[0] === "jobs" && path.length === 2 && method === "PATCH") {
    uuid.parse(path[1]);
    const data = await jsonInput(req, z.object({ status: z.enum(["nueva", "guardada", "descartada"]) }));
    const rows = await q("UPDATE jobs SET status=$2 WHERE id=$1 AND user_id=$3 RETURNING id", [path[1], data.status, userId]);
    if (!rows.length) throw new HttpError("Oferta no encontrada.", 404);
    return json({ ok: true });
  }

  if (path[0] === "jobs" && path[2] === "draft" && path.length === 3) {
    uuid.parse(path[1]);
    if (method === "GET") return json({ draft: await getDraft(userId, path[1]) });
    if (method === "PUT") return json({ draft: await saveDraft(userId, path[1], await jsonInput(req, draftSchema)) });
  }

  if (path[0] === "jobs" && path[2] === "ai-draft" && path.length === 3 && method === "POST") {
    uuid.parse(path[1]);
    const { cvId } = await jsonInput(req, z.object({ cvId: z.uuid() }));
    const dailyLimit = Math.max(1, Math.min(200, Number(process.env.AI_DAILY_LIMIT) || 30));
    if (!(await rateLimit(`ai:day:${userId}`, dailyLimit, 86400))) {
      throw new HttpError("Alcanzaste el límite diario de borradores con IA.", 429);
    }
    const [job] = await q<Job>("SELECT * FROM jobs WHERE id=$1 AND user_id=$2", [path[1], userId]);
    if (!job) throw new HttpError("Oferta no encontrada.", 404);
    const [cv] = await q<{ encrypted: string; filename_enc: string; sha256: string }>(
      "SELECT encrypted, filename_enc, sha256 FROM cvs WHERE id=$1 AND user_id=$2 AND active",
      [cvId, userId]
    );
    if (!cv) throw new HttpError("Seleccioná uno de tus CV activos.");
    const bytes = decryptCv(userId, cv.encrypted);
    if (hash(bytes) !== cv.sha256) throw new HttpError("El archivo no pudo verificarse.", 500);
    const filename = decryptText(userId, "cv:filename", cv.filename_enc);
    return json(await generateDraft(job, await getSettings(userId), { bytes, filename }));
  }

  if (path[0] === "drafts" && path[2] === "approve" && path.length === 3 && method === "POST") {
    uuid.parse(path[1]);
    return json(await approveApplication(userId, path[1], await jsonInput(req, approveSchema)));
  }

  if (path[0] === "deliveries" && path[2] === "retry" && path.length === 3 && method === "POST") {
    uuid.parse(path[1]);
    await jsonInput(req, z.object({ consent: z.literal("REINTENTAR EL MISMO ENVIO") }));
    const [row] = await q<{ kind: "application" | "digest" }>(
      "SELECT kind FROM deliveries WHERE id=$1 AND user_id=$2",
      [path[1], userId]
    );
    if (!row) throw new HttpError("Envío no encontrado.", 404);
    return json(await retryDelivery(userId, path[1], row.kind));
  }

  if (key === "cvs" && method === "POST") {
    const bytes = await readBody(req, 2 * 1024 * 1024 + 16384);
    const form = await new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": req.headers.get("content-type") || "" }
    }).formData();
    const category = categorySchema.parse(form.get("category"));
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError("Seleccioná un archivo PDF o DOCX.");
    const buffer = Buffer.from(await file.arrayBuffer());
    let filename: string;
    try {
      filename = validateCv(buffer, file.name);
    } catch (e) {
      throw new HttpError(e instanceof Error ? e.message : "Cargá un archivo PDF o DOCX válido.", 400);
    }
    const id = randomUUID();
    await q(
      `WITH deactivated AS (
        UPDATE cvs SET active=false WHERE user_id=$1 AND category=$2 AND active RETURNING id
      )
      INSERT INTO cvs(id, user_id, category, filename_enc, sha256, encrypted)
      SELECT $3, $1, $2, $4, $5, $6 WHERE (SELECT count(*) FROM deactivated)>=0`,
      [userId, category, id, encryptText(userId, "cv:filename", filename), hash(buffer), encryptCv(userId, buffer)]
    );
    return json({ id, filename });
  }

  if (path[0] === "cvs" && path.length === 2 && method === "GET") {
    uuid.parse(path[1]);
    const [cv] = await q<{ encrypted: string; filename_enc: string; sha256: string }>(
      "SELECT encrypted, filename_enc, sha256 FROM cvs WHERE id=$1 AND user_id=$2",
      [path[1], userId]
    );
    if (!cv) throw new HttpError("CV no encontrado.", 404);
    const data = decryptCv(userId, cv.encrypted);
    if (hash(data) !== cv.sha256) throw new HttpError("El archivo no pudo verificarse.", 500);
    const filename = decryptText(userId, "cv:filename", cv.filename_enc);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": cvContentType(filename),
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }

  throw new HttpError("Ruta no encontrada.", 404);
}

async function handle(req: Request, ctx: Context) {
  try {
    return await route(req, ctx);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError) return json({ error: e.issues[0]?.message || "Revisá los datos del formulario." }, 400);
    const reference = randomUUID().slice(0, 8);
    console.error(`OpenJobs ${reference}: operación fallida (${e instanceof Error ? e.name : "Error"}).`);
    return json(
      { error: "No se pudo completar la operación. Revisá la configuración o el historial antes de reintentar.", reference },
      503
    );
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH };
