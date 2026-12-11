import "server-only";
import { z } from "zod";
import { canonicalUrl, plain } from "../rules";
import { rateLimit } from "../store";
import { emptyResult, today, type SourceResult } from "./common";

const ARBEITNOW_MAX_PAGES = 5;
const responseSchema = z.object({
  data: z.array(z.unknown()),
  links: z.object({ next: z.string().nullable().optional() }).optional()
});
const jobSchema = z.object({
  slug: z.string(),
  url: z.string(),
  title: z.string(),
  company_name: z.string().optional().default(""),
  location: z.string().optional().default(""),
  remote: z.boolean().optional().default(false),
  description: z.string().optional().default(""),
  created_at: z.number().optional()
});

export async function fetchArbeitnow(deadline: number, maxPages = ARBEITNOW_MAX_PAGES): Promise<SourceResult> {
  const r = emptyResult();
  if (Date.now() > deadline - 15000) {
    r.errors.push("Se alcanzó el presupuesto de tiempo; faltan consultas.");
    r.truncated = true;
    return r;
  }
  if (!(await rateLimit(`arbeitnow:${today()}`, 30, 86400))) {
    r.errors.push("Se alcanzó el límite diario de Arbeitnow.");
    r.truncated = true;
    return r;
  }
  for (let page = 1; page <= maxPages; page++) {
    if (Date.now() > deadline - 20000) {
      r.truncated = true;
      break;
    }
    r.requests++;
    try {
      const response = await fetch(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        r.errors.push(`Arbeitnow: HTTP ${response.status} (pág. ${page}).`);
        break;
      }
      const data = responseSchema.parse(await response.json());
      if (!data.data.length) break;
      for (const raw of data.data.slice(0, 300)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) continue;
        const j = parsed.data;
        try {
          r.jobs.push({
            source: "Arbeitnow",
            sourceId: j.slug,
            url: canonicalUrl(j.url),
            title: plain(j.title),
            company: plain(j.company_name),
            location: [plain(j.location), j.remote ? "Remote · Europe" : "Europe"].filter(Boolean).join(" · "),
            description: plain(j.description),
            salary: "",
            publishedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null
          });
        } catch {
          r.errors.push("Se omitió un aviso sin enlace HTTPS público válido.");
        }
      }
      if (!data.links?.next) break;
    } catch {
      r.errors.push(`No se pudo completar la consulta a Arbeitnow (pág. ${page}).`);
      break;
    }
  }
  return r;
}
