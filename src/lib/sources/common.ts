import type { CandidateJob, SearchProfile } from "../types";

export interface SourceResult {
  jobs: CandidateJob[];
  errors: string[];
  requests: number;
  truncated: boolean;
}

export const emptyResult = (): SourceResult => ({ jobs: [], errors: [], requests: 0, truncated: false });

export function merge(into: SourceResult, r: SourceResult) {
  into.jobs.push(...r.jobs);
  into.errors.push(...r.errors);
  into.requests += r.requests;
  into.truncated ||= r.truncated;
}

export const today = () => new Date().toISOString().slice(0, 10);

export function configuredSources(profile: Pick<SearchProfile, "europe" | "remote" | "latam" | "usCanada" | "localCountry" | "atsBoards">) {
  const list: ("google" | "jooble" | "talent" | "ats" | "getonbrd" | "himalayas" | "jobicy" | "remotive" | "arbeitnow")[] = [];
  if (process.env.SERPAPI_API_KEY) list.push("google");
  if (process.env.JOOBLE_API_KEY) list.push("jooble");
  if (process.env.TALENT_ENABLED !== "false" && (profile.localCountry.trim() || profile.latam || profile.europe || profile.usCanada)) {
    list.push("talent");
  }
  if (process.env.ATS_ENABLED !== "false" && ((profile.atsBoards && profile.atsBoards.length > 0) || profile.remote || profile.europe || profile.usCanada || profile.latam)) {
    list.push("ats");
  }
  if (process.env.GETONBRD_ENABLED !== "false" && (profile.latam || profile.remote || profile.localCountry.trim())) {
    list.push("getonbrd");
  }
  if (process.env.HIMALAYAS_ENABLED !== "false") list.push("himalayas");
  if (process.env.JOBICY_ENABLED !== "false" && profile.remote) list.push("jobicy");
  if (process.env.REMOTIVE_ENABLED !== "false" && profile.remote) list.push("remotive");
  if (process.env.ARBEITNOW_ENABLED !== "false" && (profile.europe || profile.remote)) list.push("arbeitnow");
  return list;
}

export const SOURCE_NAMES = {
  google: "Google Jobs (SerpAPI)",
  jooble: "Jooble",
  talent: "Talent.com",
  ats: "ATS (Greenhouse / Ashby / Lever)",
  getonbrd: "Get on Board",
  himalayas: "Himalayas",
  jobicy: "Jobicy",
  remotive: "Remotive",
  arbeitnow: "Arbeitnow"
} as const;
