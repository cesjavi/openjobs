import "server-only";
import { z } from "zod";
import { canonicalUrl, isItOnlyProfile, plain } from "../rules";
import type { SearchProfile } from "../types";
import { rateLimit } from "../store";
import { emptyResult, today, type SourceResult } from "./common";

const responseSchema = z.object({ totalCount: z.number().optional(), jobs: z.array(z.unknown()) });
const jobSchema = z.object({
  id: z.union([z.number(), z.string()]),
  title: z.string(),
  link: z.string(),
  company: z.string().optional().default(""),
  location: z.string(),
  snippet: z.string().optional().default(""),
  salary: z.string().optional().default(""),
  type: z.string().optional().default(""),
  updated: z.string().optional()
});

export function joobleTerms(profile: SearchProfile): string[] {
  const skills = profile.primarySkills.map(s => s.trim()).filter(Boolean).slice(0, 3);
  const itOnly = isItOnlyProfile(profile);
  if (!skills.length) return [itOnly ? "software developer remote" : "jobs"];
  const suffix = itOnly ? " developer" : "";
  const terms: string[] = [];
  if (profile.remote) terms.push(`${skills.slice(0, 2).join(" ")} remote`);
  if (profile.localCountry || !profile.remote) terms.push(`${skills[0]}${suffix}`);
  if (skills[1]) terms.push(`${skills[1]}${suffix}${profile.remote ? " remote" : ""}`);
  return [...new Set(terms)].slice(0, 3);
}

export async function fetchJooble(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const key = process.env.JOOBLE_API_KEY;
  if (!key) throw new Error("Missing Jooble API key.");
  const r = emptyResult();
  const terms = joobleTerms(profile);
  const location = profile.localCountry.trim() || "Remote";
  const dailyBudget = Math.max(2, Math.min(100, Number(process.env.JOOBLE_DAILY_BUDGET) || 20));
  for (const term of terms) {
    if (Date.now() > deadline - 18000) {
      r.errors.push("Time budget reached; some queries were skipped.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`jooble:${today()}`, dailyBudget, 86400))) {
      r.errors.push("Daily budget for Jooble reached.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      const response = await fetch(`https://jooble.org/api/${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords: term, location, page: "1", ResultOnPage: 20, companysearch: false }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) {
        r.errors.push(`Jooble: HTTP ${response.status} for "${term}".`);
        if (response.status === 403 || response.status === 429) {
          r.truncated = true;
          return r;
        }
        continue;
      }
      const data = responseSchema.parse(await response.json());
      for (const raw of data.jobs.slice(0, 20)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) {
          r.errors.push(`Invalid listing format for "${term}".`);
          continue;
        }
        const j = parsed.data;
        try {
          const remote = /remot|home office|teletrabajo/i.test(`${j.type} ${j.title} ${j.location}`);
          r.jobs.push({
            source: "Jooble",
            sourceId: String(j.id),
            url: canonicalUrl(j.link),
            title: plain(j.title),
            company: plain(j.company),
            location: [plain(j.location), remote ? "Remote" : ""].filter(Boolean).join(" · "),
            description: plain(j.snippet),
            salary: j.salary,
            publishedAt: j.updated && Number.isFinite(Date.parse(j.updated)) ? new Date(j.updated).toISOString() : null
          });
        } catch {
          r.errors.push("Skipped a listing without a valid public HTTPS link.");
        }
      }
      if ((data.totalCount || 0) > 20) r.truncated = true;
    } catch {
      r.errors.push(`Could not complete query "${term}".`);
    }
  }
  return r;
}
