import "server-only";
import { z } from "zod";
import { canonicalUrl, plain } from "../rules";
import { rateLimit } from "../store";
import type { SearchProfile } from "../types";
import { emptyResult, today, type SourceResult } from "./common";

const responseSchema = z.object({
  data: z.array(z.unknown()).optional().default([])
});

const jobSchema = z.object({
  id: z.string(),
  attributes: z.object({
    title: z.string(),
    description: z.string().optional().default(""),
    functions: z.string().optional().default(""),
    benefits: z.string().optional().default(""),
    remote: z.boolean().optional().default(false),
    countries: z.array(z.string()).optional().default([]),
    min_salary: z.number().nullable().optional(),
    max_salary: z.number().nullable().optional(),
    published_at: z.number().nullable().optional(),
    company: z.object({
      data: z.object({
        attributes: z.object({
          name: z.string().optional().default("")
        }).optional()
      }).nullable().optional()
    }).optional()
  }),
  links: z.object({
    public_url: z.string()
  })
});

export function getOnBoardQueries(profile: SearchProfile): string[] {
  const skills = profile.primarySkills.map(s => s.trim()).filter(Boolean).slice(0, 2);
  if (skills.length) return skills;
  return ["ventas"];
}

export async function fetchGetOnBoard(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const r = emptyResult();
  for (const query of getOnBoardQueries(profile)) {
    if (Date.now() > deadline - 12000) {
      r.errors.push("Time budget reached; some queries were skipped.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`getonbrd:${today()}`, 60, 86400))) {
      r.errors.push("Daily limit for Get on Board reached.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      const params = new URLSearchParams({
        query,
        per_page: "25",
        expand: '["company"]'
      });
      const response = await fetch(`https://www.getonbrd.com/api/v0/search/jobs?${params.toString()}`, {
        headers: { "User-Agent": "OpenJobs/1.0" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) {
        r.errors.push(`Get on Board: HTTP ${response.status} for "${query}".`);
        continue;
      }
      const data = responseSchema.parse(await response.json());
      for (const raw of data.data.slice(0, 25)) {
        const parsed = jobSchema.safeParse(raw);
        if (!parsed.success) continue;
        const j = parsed.data;
        const a = j.attributes;
        try {
          const countries = a.countries.map(c => plain(c)).filter(c => c && !/^remote$/i.test(c));
          const locParts = [
            a.remote ? "Remote" : "",
            countries.length ? countries.join(", ") : a.remote ? "LATAM" : "LATAM"
          ].filter(Boolean);
          const salary =
            a.min_salary && a.max_salary
              ? `USD ${a.min_salary}-${a.max_salary}/month`
              : a.min_salary || a.max_salary
              ? `USD ${a.min_salary || a.max_salary}/month`
              : "";
          r.jobs.push({
            source: "Get on Board",
            sourceId: j.id,
            url: canonicalUrl(j.links.public_url),
            title: plain(a.title),
            company: plain(a.company?.data?.attributes?.name || ""),
            location: locParts.join(" · "),
            description: plain([a.description, a.functions, a.benefits].filter(Boolean).join(" ")),
            salary,
            publishedAt: a.published_at ? new Date(a.published_at * 1000).toISOString() : null
          });
        } catch {
          r.errors.push("Skipped a listing without a valid public HTTPS link.");
        }
      }
    } catch {
      r.errors.push(`Could not complete Get on Board query "${query}".`);
    }
  }
  return r;
}
