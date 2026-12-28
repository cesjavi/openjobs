import "server-only";
import { z } from "zod";
import { canonicalUrl, englishQueryTerms, isItOnlyProfile, plain } from "../rules";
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

export function remotiveSearches(profile: SearchProfile): { search: string; category?: string }[] {
  const itOnly = isItOnlyProfile(profile);
  const terms = englishQueryTerms(profile.primarySkills).slice(0, 2);
  if (itOnly) {
    return (terms.length ? terms : ["developer"]).map(search => ({ search, category: "software-dev" }));
  }
  const queries: { search: string; category?: string }[] = terms.map(search => ({ search }));
  if (profile.categories.includes("atencion")) queries.push({ search: "", category: "customer-support" });
  if (profile.categories.includes("administracion")) queries.push({ search: "", category: "human-resources" });
  if (!queries.length) queries.push({ search: "", category: "all-others" });
  return queries.slice(0, 3);
}

export async function fetchRemotive(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const r = emptyResult();
  for (const item of remotiveSearches(profile)) {
    const label = item.search || item.category || "all";
    if (Date.now() > deadline - 15000) {
      r.errors.push("Time budget reached; some queries were skipped.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`remotive:${today()}`, 30, 86400))) {
      r.errors.push("Daily limit for Remotive reached.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (item.category) params.set("category", item.category);
      if (item.search) params.set("search", item.search);
      const response = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        r.errors.push(`Remotive: HTTP ${response.status} for "${label}".`);
        continue;
      }
      const data = responseSchema.parse(await response.json());
      for (const raw of data.jobs.slice(0, 50)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) {
          r.errors.push("Invalid listing format in Remotive.");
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
          r.errors.push("Skipped a listing without a valid public HTTPS link.");
        }
      }
    } catch {
      r.errors.push(`Could not complete Remotive query "${label}".`);
    }
  }
  return r;
}
