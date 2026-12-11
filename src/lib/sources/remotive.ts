import "server-only";
import { z } from "zod";
import { canonicalUrl, plain } from "../rules";
import { rateLimit } from "../store";
import type { SearchProfile } from "../types";
import { emptyResult, today, type SourceResult } from "./common";

const responseSchema = z.object({ jobs: z.array(z.unknown()) });
const jobSchema = z.object({
  id: z.union([z.number(), z.string()]),
  url: z.string(),
  title: z.string(),
  company_name: z.string().optional().default(""),
  candidate_required_location: z.string().optional().default(""),
  salary: z.string().optional().default(""),
  description: z.string().optional().default(""),
  publication_date: z.string().optional()
});

export function remotiveSearches(profile: SearchProfile): string[] {
  const skills = profile.primarySkills.map(s => s.trim()).filter(Boolean).slice(0, 2);
  return skills.length ? skills : ["developer"];
}

export async function fetchRemotive(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const r = emptyResult();
  for (const search of remotiveSearches(profile)) {
    if (Date.now() > deadline - 15000) {
      r.errors.push("Se alcanzó el presupuesto de tiempo; faltan consultas.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`remotive:${today()}`, 20, 86400))) {
      r.errors.push("Se alcanzó el límite diario de Remotive.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      const params = new URLSearchParams({ category: "software-dev", search, limit: "50" });
      const response = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        r.errors.push(`Remotive: HTTP ${response.status} en «${search}».`);
        continue;
      }
      const data = responseSchema.parse(await response.json());
      for (const raw of data.jobs.slice(0, 50)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) {
          r.errors.push("Aviso con formato inválido en Remotive.");
          continue;
        }
        const j = parsed.data;
        try {
          r.jobs.push({
            source: "Remotive",
            sourceId: String(j.id),
            url: canonicalUrl(j.url),
            title: plain(j.title),
            company: plain(j.company_name),
            location: ["Remote", plain(j.candidate_required_location)].filter(Boolean).join(" · "),
            description: plain(j.description),
            salary: plain(j.salary),
            publishedAt: j.publication_date && Number.isFinite(Date.parse(j.publication_date))
              ? new Date(j.publication_date).toISOString()
              : null
          });
        } catch {
          r.errors.push("Se omitió un aviso sin enlace HTTPS público válido.");
        }
      }
    } catch {
      r.errors.push(`No se pudo completar la consulta «${search}» en Remotive.`);
    }
  }
  return r;
}
