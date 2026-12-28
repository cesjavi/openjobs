import "server-only";
import { z } from "zod";
import { canonicalUrl, englishQueryTerms, plain } from "../rules";
import { rateLimit } from "../store";
import type { SearchProfile } from "../types";
import { emptyResult, today, type SourceResult } from "./common";

const responseSchema = z.object({
  jobs: z.array(z.unknown()).optional().default([])
});

const jobSchema = z.object({
  guid: z.string().optional(),
  title: z.string(),
  companyName: z.string().optional().default(""),
  excerpt: z.string().optional().default(""),
  description: z.string().optional().default(""),
  applicationLink: z.string(),
  locationRestrictions: z.array(z.string()).optional().default([]),
  minSalary: z.number().nullable().optional(),
  maxSalary: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  salaryPeriod: z.string().nullable().optional(),
  pubDate: z.number().optional()
});

function formatSalary(j: z.infer<typeof jobSchema>): string {
  if (!j.minSalary && !j.maxSalary) return "";
  const cur = (j.currency || "USD").trim();
  const range = j.minSalary && j.maxSalary ? `${j.minSalary}-${j.maxSalary}` : String(j.minSalary || j.maxSalary);
  const period = j.salaryPeriod ? `/${j.salaryPeriod}` : "";
  return `${cur} ${range}${period}`.trim();
}

export function himalayasQueries(profile: SearchProfile): string[] {
  const terms = englishQueryTerms(profile.primarySkills).slice(0, 3);
  return terms.length ? terms : ["customer service"];
}

export async function fetchHimalayas(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const r = emptyResult();
  for (const term of himalayasQueries(profile)) {
    if (Date.now() > deadline - 12000) {
      r.errors.push("Time budget reached; some queries were skipped.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`himalayas:${today()}`, 60, 86400))) {
      r.errors.push("Daily limit for Himalayas reached.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      const params = new URLSearchParams({ q: term, limit: "25" });
      const response = await fetch(`https://himalayas.app/jobs/api/search?${params.toString()}`, {
        headers: { "User-Agent": "OpenJobs/1.0" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        r.errors.push(`Himalayas: HTTP ${response.status} for "${term}".`);
        continue;
      }
      const data = responseSchema.parse(await response.json());
      for (const raw of data.jobs.slice(0, 25)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) continue;
        const j = parsed.data;
        try {
          const restrictions = j.locationRestrictions.map(x => plain(x)).filter(Boolean);
          const location = ["Remote", restrictions.length ? restrictions.slice(0, 3).join(", ") : "Worldwide"].join(" · ");
          r.jobs.push({
            source: "Himalayas",
            sourceId: j.guid || j.applicationLink,
            url: canonicalUrl(j.applicationLink),
            title: plain(j.title),
            company: plain(j.companyName),
            location,
            description: plain(j.description || j.excerpt),
            salary: formatSalary(j),
            publishedAt: j.pubDate ? new Date(j.pubDate * 1000).toISOString() : null
          });
        } catch {
          r.errors.push("Skipped a listing without a valid public HTTPS link.");
        }
      }
    } catch {
      r.errors.push(`Could not complete Himalayas query "${term}".`);
    }
  }
  return r;
}
