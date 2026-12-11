import "server-only";
import { randomUUID } from "node:crypto";
import { q } from "./db";
import { blindIndex, decryptCv, decryptJson, decryptText, encryptJson } from "./crypto";
import { hash } from "./rules";
import { email } from "./validation";
import { getSettings } from "./store";
import type { Job } from "./types";

export interface MailPayload {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  text: string;
  cvId?: string;
  cvHash?: string;
  jobIds?: string[];
}

interface DeliveryRow {
  id: string;
  user_id: string;
  kind: "application" | "digest";
  state: string;
  payload_enc: string;
  approval_enc: string | null;
  approved: boolean;
  created_at: string;
  provider_id: string | null;
}

export function mailConfig() {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    throw new Error("Los envíos están bloqueados en despliegues de prueba.");
  }
  if (process.env.EMAIL_DELIVERY_ENABLED !== "true") {
    throw new Error("Los envíos están desactivados. Habilitá EMAIL_DELIVERY_ENABLED sólo cuando autorices operar el correo.");
  }
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || /[\r\n]/.test(process.env.EMAIL_FROM)) {
    throw new Error("Configurá Resend y el remitente de un dominio verificado.");
  }
  return { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM };
}

export async function transmit(id: string) {
  const { key } = mailConfig();
  const [row] = await q<DeliveryRow>("SELECT * FROM deliveries WHERE id=$1", [id]);
  if (!row) throw new Error("No se encontró el envío.");
  if (row.state === "sent") return { id, state: "sent", providerId: row.provider_id };
  if (Date.now() - Date.parse(row.created_at) >= 23 * 3600000) {
    throw new Error("Envío bloqueado: pasaron 23 horas. Revisá el registro de Resend antes de cualquier intervención manual.");
  }

  const p = decryptJson<MailPayload>(row.user_id, "delivery:payload", row.payload_enc);
  if (row.kind === "application") {
    const approval = row.approval_enc ? decryptJson<{ consent: string }>(row.user_id, "delivery:approval", row.approval_enc) : null;
    if (!row.approved || approval?.consent !== "APRUEBO ESTA POSTULACION") {
      throw new Error("Falta la aprobación individual.");
    }
  }
  if (row.kind === "digest") {
    const settings = await getSettings(row.user_id);
    if (!settings.alertsEnabled || p.to[0] !== settings.email) {
      throw new Error("La alerta ya no tiene autorización para este destinatario.");
    }
  }

  const { cvId, cvHash, jobIds, ...wire } = p;
  void jobIds;
  let attachments: { filename: string; content: string }[] | undefined;
  try {
    if (row.kind === "application") {
      if (!cvId || !cvHash || !p.reply_to) throw new Error("Envío incompleto.");
      email.parse(p.reply_to);
      const [cv] = await q<{ encrypted: string; filename_enc: string; sha256: string }>(
        "SELECT encrypted, filename_enc, sha256 FROM cvs WHERE id=$1 AND user_id=$2",
        [cvId, row.user_id]
      );
      if (!cv || cv.sha256 !== cvHash) throw new Error("El CV aprobado no coincide.");
      const bytes = decryptCv(row.user_id, cv.encrypted);
      if (hash(bytes) !== cvHash) throw new Error("No se pudo verificar el CV aprobado.");
      const filename = decryptText(row.user_id, "cv:filename", cv.filename_enc);
      attachments = [{ filename, content: bytes.toString("base64") }];
    }
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `openjobs/${id}` },
      body: JSON.stringify({ ...wire, ...(attachments ? { attachments } : {}) })
    });
    if (!result.ok) throw new Error(`El proveedor respondió HTTP ${result.status}; verificar antes de reintentar.`);
    const data = (await result.json()) as { id?: string };
    if (!data.id) throw new Error("Respuesta de correo sin identificador.");
    await q("UPDATE deliveries SET state='sent', provider_id=$2, sent_at=now(), last_error=NULL WHERE id=$1", [id, data.id]);
    return { id, state: "sent", providerId: data.id };
  } catch (error) {
    const detail = error instanceof Error && !error.message.includes(key) ? error.message : "Resultado de envío incierto. Consultá Resend.";
    await q("UPDATE deliveries SET state='uncertain', last_error=$2 WHERE id=$1 AND state<>'sent'", [id, detail.slice(0, 300)]).catch(() => {});
    throw new Error("El envío no quedó confirmado. Revisá Historial; cualquier reintento conserva el mismo contenido y la misma clave.");
  }
}

export async function retryDelivery(userId: string, id: string, kind: "application" | "digest") {
  mailConfig();
  const [r] = await q<{ id: string }>(
    `UPDATE deliveries SET state='sending', lease_until=now()+interval '2 minutes'
     WHERE id=$1 AND user_id=$2 AND kind=$3 AND state<>'sent' AND lease_until<now() AND created_at>now()-interval '23 hours'
     RETURNING id`,
    [id, userId, kind]
  );
  if (!r) throw new Error("No se puede reintentar: puede estar en curso, confirmado o fuera de la ventana segura de 23 horas.");
  return transmit(r.id);
}

export async function sendDigest(userId: string) {
  const settings = await getSettings(userId);
  if (!settings.alertsEnabled || !settings.email || process.env.EMAIL_DELIVERY_ENABLED !== "true") return { state: "disabled" };
  const { from } = mailConfig();
  email.parse(settings.email);
  const recipientHash = blindIndex(settings.email, "recipient");
  const [pending] = await q<{ id: string; created_at: string }>(
    `SELECT id, created_at FROM deliveries
     WHERE user_id=$1 AND kind='digest' AND state<>'sent' AND created_at>now()-interval '23 hours' AND recipient_hash=$2
     ORDER BY created_at LIMIT 1`,
    [userId, recipientHash]
  );
  if (pending) {
    if (Date.now() - Date.parse(pending.created_at) >= 23 * 3600000) return { state: "needs_review", id: pending.id };
    await retryDelivery(userId, pending.id, "digest");
    return { state: "retried", id: pending.id };
  }
  const jobs = await q<Job>(
    "SELECT * FROM jobs WHERE user_id=$1 AND notified_at IS NULL AND status<>'descartada' ORDER BY score DESC, first_seen DESC LIMIT 30",
    [userId]
  );
  if (!jobs.length) return { state: "empty" };
  const base = new URL(process.env.APP_URL || "http://127.0.0.1:3000");
  const text =
    `Hola ${settings.name},\n\nHay ${jobs.length} ofertas nuevas para revisar, ordenadas según tu perfil IT. ¿Querés postularte a alguna? Entrá al panel, prepará el borrador y aprobá cada correo después de revisarlo.\n\n` +
    jobs
      .map(
        (j, i) =>
          `${i + 1}. ${j.title}\n${j.company || "Empresa sin informar"} · ${j.area} · ${j.location}\n${j.salary || "Sueldo sin informar"}${j.pay === "usd_eur" ? " · USD/EUR" : ""}\n${j.url}\nRevisar: ${new URL(`/?oferta=${j.id}`, base).toString()}\n${j.warnings.join(" ")}`
      )
      .join("\n\n") +
    `\n\nNo se envió ninguna postulación. Los enlaces sólo abren el panel. Podés desactivar estas alertas en Perfil y CV.`;
  const id = randomUUID();
  const payload: MailPayload = {
    from,
    to: [settings.email],
    subject: `OpenJobs · ${jobs.length} ofertas nuevas`,
    text,
    jobIds: jobs.map(j => j.id)
  };
  const payloadEnc = encryptJson(userId, "delivery:payload", payload);
  const [created] = await q<{ id: string }>(
    `WITH d AS (
      INSERT INTO deliveries(id, user_id, kind, dedupe_key, recipient_hash, payload_enc)
      VALUES($1, $2, 'digest', $3, $4, $5)
      ON CONFLICT DO NOTHING RETURNING id
    ), marked AS (
      UPDATE jobs SET notified_at=now() WHERE user_id=$2 AND id=ANY($6::uuid[]) AND EXISTS(SELECT 1 FROM d)
    ) SELECT id FROM d`,
    [id, userId, `digest:${userId}:${hash(jobs.map(j => j.id).sort().join(","))}`, recipientHash, payloadEnc, jobs.map(j => j.id)]
  );
  if (created) await transmit(id);
  return { state: created ? "sent" : "duplicate", id };
}
