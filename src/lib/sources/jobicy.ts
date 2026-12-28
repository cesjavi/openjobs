import "server-only";
import { z } from "zod";
import { canonicalUrl, englishQueryTerms, isItOnlyProfile, plain } from "../rules";
import { rateLimit } from "../store";
import type { SearchProfile } from "../types";
import { emptyResult, today, type SourceResult } from "./common";

const responseSchema = z.object({ jobs: z.array(z.unknown()).optional().default([]) });
const jobSchema = z.object({
  id: z.union([z.number(), z.string()]),
  url: z.string(),
  jobTitle: z.string(),
  companyName: z.string().optional().default(""),
  jobGeo: z.string().optional().default(""),
  jobDescription: z.string().optional().default(""),
  jobExcerpt: z.string().optional().default(""),
  pubDate: z.string().optional(),
  salaryMin: z.union([z.number(), z.string()]).optional().nullable(),
  salaryMax: z.union([z.number(), z.string()]).optional().nullable(),
  salaryCurrency: z.string().optional().nullable(),
  salaryPeriod: z.string().optional().nullable()
});

function formatSalary(j: z.infer<typeof jobSchema>): string {
  const min = j.salaryMin ? String(j.salaryMin).trim() : "";
  const max = j.salaryMax ? String(j.salaryMax).trim() : "";
  const cur = (j.salaryCurrency || "").trim();
  const per = (j.salaryPeriod || "").trim();
  if (!min && !max) return "";
  const range = min && max ? `${min}-${max}` : (min || max);
  return [cur, range, per ? `/${per}` : ""].filter(Boolean).join(" ").replace(" /", "/").trim();
}

export function jobicyQueries(profile: SearchProfile): { label: string; params: Record<string, string> }[] {
  const tags = englishQueryTerms(profile.primarySkills)
    .map(s => s.trim().toLowerCase())
    .filter(s => s && !/\s/.test(s))
    .slice(0, 2);
  const queries: { label: string; params: Record<string, string> }[] = tags.map(tag => ({
    label: tag,
    params: { count: "50", tag }
  }));
  const industries = new Set<string>();
  if (isItOnlyProfile(profile)) {
    industries.add("dev");
  } else {
    if (profile.categories.includes("atencion")) {
      industries.add("supporting");
      industries.add("seller");
    }
    if (profile.categories.includes("administracion")) {
      industries.add("hr");
      industries.add("business");
    }
    if (profile.categories.some(c => ["backend", "frontend", "fullstack", "datos", "devops", "mobile", "ia"].includes(c))) {
      industries.add("dev");
    }
    if (!industries.size) industries.add("business");
  }
  for (const industry of [...industries].slice(0, 2)) {
    queries.push({ label: industry, params: { count: "50", industry } });
  }
  return queries.slice(0, 4);
}

export async function fetchJobicy(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const r = emptyResult();
  for (const query of jobicyQueries(profile)) {
    if (Date.now() > deadline - 15000) {
      r.errors.push("Time budget reached; some queries were skipped.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`jobicy:${today()}`, 60, 86400))) {
      r.errors.push("Daily limit for Jobicy reached.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      const params = new URLSearchParams(query.params);
      const response = await fetch(`https://jobicy.com/api/v2/remote-jobs?${params.toString()}`, {
        headers: { "User-Agent": "OpenJobs/1.0" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        r.errors.push(`Jobicy: HTTP ${response.status} for "${query.label}".`);
        continue;
      }
      const data = responseSchema.parse(await response.json());
      for (const raw of data.jobs.slice(0, 50)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) {
          r.errors.push("Invalid listing format in Jobicy.");
          continue;
        }
        const j = parsed.data;
        try {
          const geo = plain(j.jobGeo);
          const loc = ["Remote", geo && !/^anywhere$/i.test(geo) ? geo : "Worldwide"].filter(Boolean).join(" · ");
          r.jobs.push({
            source: "Jobicy",
            sourceId: String(j.id),
            url: canonicalUrl(j.url),
            title: plain(j.jobTitle),
            company: plain(j.companyName),
            location: loc,
            description: plain(j.jobDescription || j.jobExcerpt),
            salary: formatSalary(j),
            publishedAt: j.pubDate && Number.isFinite(Date.parse(j.pubDate)) ? new Date(j.pubDate).toISOString() : null
          });
        } catch {
          r.errors.push("Skipped a listing without a valid public HTTPS link.");
        }
      }
    } catch {
      r.errors.push(`Could not complete Jobicy query "${query.label}".`);
    }
  }
  return r;
}
