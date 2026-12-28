import "server-only";
import { z } from "zod";
import { canonicalUrl, isItOnlyProfile, plain } from "../rules";
import type { SearchProfile } from "../types";
import { rateLimit } from "../store";
import { emptyResult, merge, today, type SourceResult } from "./common";

const responseSchema = z.object({
  error: z.string().optional(),
  jobs_results: z.array(z.unknown()).optional().default([])
});

const jobSchema = z.object({
  job_id: z.string().optional(),
  title: z.string(),
  company_name: z.string().optional().default(""),
  location: z.string().optional().default(""),
  via: z.string().optional().default(""),
  description: z.string().optional().default(""),
  share_link: z.string().optional(),
  apply_options: z.array(z.object({ title: z.string().optional(), link: z.string() })).optional().default([]),
  detected_extensions: z.object({
    salary: z.string().optional(),
    posted_at: z.string().optional(),
    work_from_home: z.boolean().optional()
  }).optional()
});

function pickUrl(applyOptions: { link: string }[], shareLink?: string): string | null {
  for (const opt of applyOptions) {
    try {
      return canonicalUrl(opt.link);
    } catch {
      /* probar siguiente */
    }
  }
  if (shareLink) {
    try {
      return canonicalUrl(shareLink);
    } catch {
      return null;
    }
  }
  return null;
}

export function googleQueries(profile: SearchProfile) {
  const skills = profile.primarySkills.map(s => s.trim()).filter(Boolean);
  const itOnly = isItOnlyProfile(profile);
  const main = skills.slice(0, 2).join(" ") || (itOnly ? "software" : "jobs");
  const suffix = itOnly ? " developer" : "";
  const prefix = profile.seniority === "senior" ? "senior " : profile.seniority === "lead" ? "lead " : "";
  const queries: { q: string; location: string; hl: string; remote?: boolean }[] = [];
  if (profile.remote) {
    queries.push({ q: `${prefix}${main}${suffix}`, location: profile.localCountry || "United States", hl: "en", remote: true });
  }
  if (profile.europe) {
    queries.push({ q: `${prefix}${main}${suffix}`, location: "Europe", hl: "en" });
  }
  if (profile.localCountry.trim()) {
    queries.push({ q: `${prefix}${main}${suffix}`, location: profile.localCountry.trim(), hl: "es" });
  }
  if (!queries.length) {
    queries.push({ q: `${prefix}${main}${suffix}`, location: "United States", hl: "en", remote: true });
  }
  return queries.slice(0, 4);
}

export async function fetchGoogleJobs(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) throw new Error("Missing SERPAPI_API_KEY for Google Jobs.");
  const dailyBudget = Math.max(2, Math.min(50, Number(process.env.SERPAPI_DAILY_BUDGET) || 8));
  const results = await Promise.all(
    googleQueries(profile).map(async (query): Promise<SourceResult> => {
      const r = emptyResult();
      if (Date.now() > deadline - 18000) {
        r.errors.push("Time budget reached; some queries were skipped.");
        r.truncated = true;
        return r;
      }
      if (!(await rateLimit(`serpapi:${today()}`, dailyBudget, 86400))) {
        r.errors.push("Daily budget for Google Jobs reached.");
        r.truncated = true;
        return r;
      }
      r.requests++;
      try {
        const params = new URLSearchParams({
          engine: "google_jobs",
          q: query.q,
          location: query.location,
          hl: query.hl,
          api_key: key
        });
        if (query.remote) params.set("ltype", "1");
        const response = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(40000)
        });
        if (!response.ok) {
          r.errors.push(`Google Jobs: HTTP ${response.status} for "${query.q}".`);
          if ([401, 403, 429].includes(response.status)) r.truncated = true;
          return r;
        }
        const data = responseSchema.parse(await response.json());
        if (data.error) {
          if (!/hasn't returned any results/i.test(data.error)) {
            r.errors.push(`Google Jobs: provider error for "${query.q}".`);
          }
          return r;
        }
        for (const raw of data.jobs_results.slice(0, 20)) {
          const parsed = jobSchema.safeParse(raw);
          if (!parsed.success) {
            r.errors.push(`Invalid listing format for "${query.q}".`);
            continue;
          }
          const j = parsed.data;
          const url = pickUrl(j.apply_options, j.share_link);
          if (!url) {
            r.errors.push("Skipped a listing without a valid public HTTPS link.");
            continue;
          }
          const via = plain(j.via).replace(/^(via|a través de)\s+/i, "").trim();
          const remote = query.remote || j.detected_extensions?.work_from_home;
          const location = [plain(j.location), remote ? "Remote" : ""].filter(Boolean).join(" · ");
          r.jobs.push({
            source: via ? `Google Jobs (${via})` : "Google Jobs",
            sourceId: j.job_id || url,
            url,
            title: plain(j.title),
            company: plain(j.company_name),
            location,
            description: plain(j.description),
            salary: j.detected_extensions?.salary || "",
            publishedAt: null
          });
        }
      } catch {
        r.errors.push(`Could not complete query "${query.q}".`);
      }
      return r;
    })
  );
  const out = emptyResult();
  for (const r of results) merge(out, r);
  return out;
}
