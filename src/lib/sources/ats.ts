import "server-only";
import { z } from "zod";
import { canonicalUrl, plain } from "../rules";
import { rateLimit } from "../store";
import type { SearchProfile } from "../types";
import { emptyResult, today, type SourceResult } from "./common";

export type AtsProvider = "greenhouse" | "lever" | "ashby";

export interface AtsBoard {
  provider: AtsProvider;
  slug: string;
  company: string;
}

const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;

export const DEFAULT_ATS_BOARDS: AtsBoard[] = [
  { provider: "greenhouse", slug: "vercel", company: "Vercel" },
  { provider: "greenhouse", slug: "gitlab", company: "GitLab" },
  { provider: "greenhouse", slug: "cloudflare", company: "Cloudflare" },
  { provider: "greenhouse", slug: "stripe", company: "Stripe" },
  { provider: "greenhouse", slug: "figma", company: "Figma" },
  { provider: "greenhouse", slug: "intercom", company: "Intercom" },
  { provider: "greenhouse", slug: "duolingo", company: "Duolingo" },
  { provider: "ashby", slug: "linear", company: "Linear" },
  { provider: "ashby", slug: "supabase", company: "Supabase" },
  { provider: "ashby", slug: "resend", company: "Resend" },
  { provider: "ashby", slug: "posthog", company: "PostHog" },
  { provider: "ashby", slug: "replit", company: "Replit" },
  { provider: "ashby", slug: "notion", company: "Notion" },
  { provider: "ashby", slug: "elevenlabs", company: "ElevenLabs" }
];

function titleCaseSlug(slug: string): string {
  return slug
    .split(/[-_.]+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Parses a user-entered ATS board spec:
 * - "greenhouse:stripe" / "gh:vercel"
 * - "ashby:linear" / "ab:supabase"
 * - "lever:company" / "lv:company"
 * - Full URLs like "https://boards.greenhouse.io/stripe", "https://job-boards.greenhouse.io/vercel",
 *   "https://jobs.ashbyhq.com/linear", "https://jobs.lever.co/company"
 */
export function parseAtsBoard(raw: string): AtsBoard | null {
  const input = raw.trim();
  if (!input) return null;

  // Full URL form
  if (/^https?:\/\//i.test(input)) {
    try {
      const u = new URL(input);
      const host = u.hostname.toLowerCase();
      const seg = u.pathname.split("/").filter(Boolean)[0] || "";
      if (!SLUG_RE.test(seg)) return null;
      if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
        return { provider: "greenhouse", slug: seg.toLowerCase(), company: titleCaseSlug(seg) };
      }
      if (host === "jobs.ashbyhq.com") {
        return { provider: "ashby", slug: seg.toLowerCase(), company: titleCaseSlug(seg) };
      }
      if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
        return { provider: "lever", slug: seg.toLowerCase(), company: titleCaseSlug(seg) };
      }
      return null;
    } catch {
      return null;
    }
  }

  // Prefixed form: provider:slug
  const colon = input.indexOf(":");
  if (colon > 0) {
    const rawProv = input.slice(0, colon).trim().toLowerCase();
    const slug = input.slice(colon + 1).trim().toLowerCase();
    if (!SLUG_RE.test(slug)) return null;
    if (rawProv === "greenhouse" || rawProv === "gh") {
      return { provider: "greenhouse", slug, company: titleCaseSlug(slug) };
    }
    if (rawProv === "ashby" || rawProv === "ab") {
      return { provider: "ashby", slug, company: titleCaseSlug(slug) };
    }
    if (rawProv === "lever" || rawProv === "lv") {
      return { provider: "lever", slug, company: titleCaseSlug(slug) };
    }
  }
  return null;
}

export function resolveAtsBoards(profile: SearchProfile): AtsBoard[] {
  const custom = (profile.atsBoards || [])
    .map(parseAtsBoard)
    .filter((b): b is AtsBoard => b !== null);
  const seen = new Set<string>();
  const merged: AtsBoard[] = [];
  for (const b of [...custom, ...DEFAULT_ATS_BOARDS]) {
    const key = `${b.provider}:${b.slug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(b);
  }
  return merged.slice(0, 20);
}

const ghResponseSchema = z.object({
  jobs: z.array(
    z.object({
      id: z.union([z.number(), z.string()]),
      title: z.string(),
      absolute_url: z.string(),
      updated_at: z.string().optional().nullable(),
      location: z.object({ name: z.string().optional().default("") }).optional(),
      departments: z.array(z.object({ name: z.string().optional().default("") })).optional().default([])
    })
  ).optional().default([])
});

const ashbyResponseSchema = z.object({
  jobs: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      jobUrl: z.string(),
      location: z.string().optional().default(""),
      isRemote: z.boolean().optional().nullable(),
      department: z.string().optional().nullable(),
      team: z.string().optional().nullable(),
      descriptionPlain: z.string().optional().default(""),
      publishedAt: z.string().optional().nullable()
    })
  ).optional().default([])
});

const leverResponseSchema = z.array(
  z.object({
    id: z.string(),
    text: z.string(),
    hostedUrl: z.string(),
    workplaceType: z.string().optional().nullable(),
    categories: z.object({
      location: z.string().optional().default(""),
      team: z.string().optional().default(""),
      department: z.string().optional().default("")
    }).optional(),
    descriptionPlain: z.string().optional().default(""),
    createdAt: z.number().optional().nullable()
  })
);

async function fetchOneBoard(board: AtsBoard, deadline: number): Promise<SourceResult> {
  const r = emptyResult();
  if (Date.now() > deadline - 12000) {
    r.truncated = true;
    return r;
  }
  r.requests++;
  try {
    if (board.provider === "greenhouse") {
      const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.slug)}/jobs`, {
        headers: { "User-Agent": "OpenJobs/1.0" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        r.errors.push(`Greenhouse (${board.slug}): HTTP ${response.status}.`);
        return r;
      }
      const data = ghResponseSchema.parse(await response.json());
      for (const j of data.jobs.slice(0, 120)) {
        try {
          const loc = plain(j.location?.name || "");
          const depts = j.departments.map(d => plain(d.name)).filter(Boolean).join(" · ");
          r.jobs.push({
            source: "ATS (Greenhouse)",
            sourceId: `gh:${board.slug}:${j.id}`,
            url: canonicalUrl(j.absolute_url),
            title: plain(j.title),
            company: board.company,
            location: loc || "Remote",
            description: [plain(j.title), depts, loc, board.company].filter(Boolean).join(" · "),
            salary: "",
            publishedAt: j.updated_at && Number.isFinite(Date.parse(j.updated_at)) ? new Date(j.updated_at).toISOString() : null
          });
        } catch {
          /* skip invalid url */
        }
      }
      return r;
    }

    if (board.provider === "ashby") {
      const response = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.slug)}`, {
        headers: { "User-Agent": "OpenJobs/1.0" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        r.errors.push(`Ashby (${board.slug}): HTTP ${response.status}.`);
        return r;
      }
      const data = ashbyResponseSchema.parse(await response.json());
      for (const j of data.jobs.slice(0, 100)) {
        try {
          const baseLoc = plain(j.location);
          const location = j.isRemote && !/remote/i.test(baseLoc) ? ["Remote", baseLoc].filter(Boolean).join(" · ") : baseLoc || (j.isRemote ? "Remote" : "");
          const meta = [j.department, j.team].filter(Boolean).join(" · ");
          const desc = plain(j.descriptionPlain).slice(0, 2500) || [plain(j.title), meta, location].filter(Boolean).join(" · ");
          r.jobs.push({
            source: "ATS (Ashby)",
            sourceId: `ab:${board.slug}:${j.id}`,
            url: canonicalUrl(j.jobUrl),
            title: plain(j.title),
            company: board.company,
            location: location || "Remote",
            description: desc,
            salary: "",
            publishedAt: j.publishedAt && Number.isFinite(Date.parse(j.publishedAt)) ? new Date(j.publishedAt).toISOString() : null
          });
        } catch {
          /* skip invalid url */
        }
      }
      return r;
    }

    // Lever
    const response = await fetch(`https://api.lever.co/v0/postings/${encodeURIComponent(board.slug)}?mode=json`, {
      headers: { "User-Agent": "OpenJobs/1.0" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) {
      r.errors.push(`Lever (${board.slug}): HTTP ${response.status}.`);
      return r;
    }
    const data = leverResponseSchema.parse(await response.json());
    for (const j of data.slice(0, 100)) {
      try {
        const baseLoc = plain(j.categories?.location || "");
        const isRemote = /remote/i.test(`${j.workplaceType || ""} ${baseLoc}`);
        const location = isRemote && !/remote/i.test(baseLoc) ? ["Remote", baseLoc].filter(Boolean).join(" · ") : baseLoc || (isRemote ? "Remote" : "");
        const meta = [j.categories?.department, j.categories?.team].filter(Boolean).join(" · ");
        const desc = plain(j.descriptionPlain).slice(0, 2500) || [plain(j.text), meta, location].filter(Boolean).join(" · ");
        r.jobs.push({
          source: "ATS (Lever)",
          sourceId: `lv:${board.slug}:${j.id}`,
          url: canonicalUrl(j.hostedUrl),
          title: plain(j.text),
          company: board.company,
          location: location || "Remote",
          description: desc,
          salary: "",
          publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null
        });
      } catch {
        /* skip invalid url */
      }
    }
  } catch {
    r.errors.push(`Could not reach ${board.provider} board "${board.slug}".`);
  }
  return r;
}

export async function fetchAtsBoards(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const out = emptyResult();
  if (!(await rateLimit(`ats:${today()}`, 120, 86400))) {
    out.errors.push("Daily limit for ATS boards reached.");
    out.truncated = true;
    return out;
  }
  const boards = resolveAtsBoards(profile);
  // Fetch in parallel batches of 6 to stay fast and gentle on network/memory
  for (let i = 0; i < boards.length; i += 6) {
    if (Date.now() > deadline - 12000) {
      out.truncated = true;
      break;
    }
    const batch = boards.slice(i, i + 6);
    const results = await Promise.all(batch.map(b => fetchOneBoard(b, deadline)));
    for (const r of results) {
      out.jobs.push(...r.jobs);
      out.errors.push(...r.errors);
      out.requests += r.requests;
      out.truncated ||= r.truncated;
    }
  }
  return out;
}
