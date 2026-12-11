import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { q } from "./db";
import { blindIndex, encryptJson, safeEqual, reviewToken } from "./crypto";
import { currentDraft, getDraft, type DraftSecretPayload } from "./store";
import { canonicalUrl } from "./rules";
import { approveSchema, draftSchema, email } from "./validation";
import { mailConfig, transmit, type MailPayload } from "./mail";
import { HttpError } from "./http";
import type { Job } from "./types";

export async function saveDraft(userId: string, jobId: string, input: z.infer<typeof draftSchema>) {
  const [job] = await q<Job>("SELECT * FROM jobs WHERE id=$1 AND user_id=$2", [jobId, userId]);
  if (!job) throw new HttpError("Oferta no encontrada.", 404);
  const [cv] = await q("SELECT id FROM cvs WHERE id=$1 AND user_id=$2 AND active", [input.cvId, userId]);
  if (!cv) throw new HttpError("Seleccioná uno de tus CV activos.");

  const secretPayload: DraftSecretPayload = {
    recipient: input.recipient,
    contact_source: input.contactSource,
    subject: input.subject,
    body: input.body
  };
  const payloadEnc = encryptJson(userId, "draft", secretPayload);

  if (input.revision > 0) {
    const rows = await q(
      `UPDATE drafts SET revision=revision+1, payload_enc=$3, cv_id=$4, updated_at=now()
       WHERE job_id=$1 AND user_id=$5 AND revision=$2 AND NOT EXISTS(SELECT 1 FROM deliveries WHERE job_id=$1)
       RETURNING id`,
      [jobId, input.revision, payloadEnc, input.cvId, userId]
    );
    if (!rows.length) throw new HttpError("El borrador cambió o ya tiene un envío aprobado. Actualizá el panel.", 409);
  } else {
    const [saved] = await q<{ id: string }>(
      `INSERT INTO drafts(id, user_id, job_id, revision, payload_enc, cv_id)
       SELECT $1, $2, $3, 1, $4, $5
       WHERE NOT EXISTS(SELECT 1 FROM deliveries WHERE job_id=$3)
       ON CONFLICT(job_id) DO NOTHING RETURNING id`,
      [randomUUID(), userId, jobId, payloadEnc, input.cvId]
    );
    if (!saved) throw new HttpError("Ya existe un borrador o un envío aprobado. Actualizá el panel.", 409);
  }
  return getDraft(userId, jobId);
}

export async function approveApplication(userId: string, draftId: string, input: z.infer<typeof approveSchema>) {
  const { from } = mailConfig();
  const d = await currentDraft(userId, draftId);
  if (!d) throw new HttpError("Borrador no encontrado.", 404);
  if (input.revision !== d.revision || !safeEqual(input.reviewToken, reviewToken(userId, d))) {
    throw new HttpError("La vista previa cambió. Volvé a revisarla antes de aprobar.", 409);
  }
  if (!d.recipient || !d.contact_source) {
    throw new HttpError("Completá el email publicado por el empleador y el enlace donde lo verificaste.");
  }
  email.parse(d.recipient);
  canonicalUrl(d.contact_source);
  email.parse(d.replyTo);
  const id = randomUUID();
  const payload: MailPayload = {
    from,
    to: [d.recipient],
    reply_to: d.replyTo,
    subject: d.subject,
    text: d.body,
    cvId: d.cv_id,
    cvHash: d.sha256
  };
  const approval = {
    consent: input.consent,
    contactVerified: input.contactVerified,
    draftId,
    revision: d.revision,
    cvHash: d.sha256,
    contactSource: d.contact_source,
    approvedAt: new Date().toISOString()
  };
  const payloadEnc = encryptJson(userId, "delivery:payload", payload);
  const approvalEnc = encryptJson(userId, "delivery:approval", approval);
  const recipientHash = blindIndex(d.recipient, "recipient");

  const rows = await q<{ id: string }>(
    `INSERT INTO deliveries(id, user_id, kind, job_id, dedupe_key, recipient_hash, payload_enc, approval_enc, approved)
     SELECT $1, $2, 'application', d.job_id, $3, $4, $5, $6, true
     FROM drafts d JOIN cvs c ON c.id=d.cv_id AND c.user_id=$2
     WHERE d.id=$7 AND d.user_id=$2 AND d.revision=$8 AND c.sha256=$9
     ON CONFLICT DO NOTHING RETURNING id`,
    [id, userId, `application:${userId}:${d.job_id}`, recipientHash, payloadEnc, approvalEnc, d.id, d.revision, d.sha256]
  );
  if (!rows.length) {
    throw new HttpError("Esta oferta ya tiene un envío aprobado o el borrador cambió. Revisá Historial.", 409);
  }
  return transmit(id);
}
