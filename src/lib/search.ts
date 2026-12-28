import "server-only";
import { randomUUID } from "node:crypto";
import { q } from "./db";
import { fetchJooble } from "./sources/jooble";
import { fetchGoogleJobs } from "./sources/google-jobs";
import { fetchTalent } from "./sources/talent";
import { fetchAtsBoards } from "./sources/ats";
import { fetchGetOnBoard } from "./sources/getonbrd";
import { fetchHimalayas } from "./sources/himalayas";
import { fetchJobicy } from "./sources/jobicy";
import { fetchRemotive } from "./sources/remotive";
import { fetchArbeitnow } from "./sources/arbeitnow";
import { configuredSources, emptyResult, merge, SOURCE_NAMES, type SourceResult } from "./sources/common";
import { getSettings, ingest, lock, unlock } from "./store";
import { sendDigest } from "./mail";
import { canonicalUrl, classify, hash, plain } from "./rules";
import type { Job, SearchProfile } from "./types";

export const utcDay = (now = new Date()) => now.toISOString().slice(0, 10);

export async function runSearchForUser(userId: string, scheduled: boolean) {
  if (process.env.SEARCH_ENABLED !== "true") {
    return { state: "disabled", message: "Search is disabled in configuration." };
  }
  const token = await lock(`ingest:${userId}`);
  if (!token) return { state: "busy", message: "A search or import is already in progress." };
  const id = randomUUID();
  const day = utcDay();
  let runCreated = false;
  try {
    if (scheduled && (await q("SELECT day FROM cron_days WHERE user_id=$1 AND day=$2", [userId, day])).length) {
      return { state: "already_completed" };
    }
    await q("INSERT INTO search_runs(id, user_id) VALUES($1, $2)", [id, userId]);
    runCreated = true;
    const deadline = Date.now() + 235000;
    const settings = await getSettings(userId);
    const sources = configuredSources(settings);
    if (!sources.length) throw new Error("No search sources are enabled.");
    const source = emptyResult();
    const tasks: Promise<SourceResult>[] = [];
    if (sources.includes("google")) tasks.push(fetchGoogleJobs(deadline - 45000, settings));
    if (sources.includes("jooble")) tasks.push(fetchJooble(deadline - 45000, settings));
    if (sources.includes("talent")) tasks.push(fetchTalent(deadline - 45000, settings));
    if (sources.includes("ats")) tasks.push(fetchAtsBoards(deadline - 45000, settings));
    if (sources.includes("getonbrd")) tasks.push(fetchGetOnBoard(deadline - 45000, settings));
    if (sources.includes("himalayas")) tasks.push(fetchHimalayas(deadline - 45000, settings));
    if (sources.includes("jobicy")) tasks.push(fetchJobicy(deadline - 45000, settings));
    if (sources.includes("remotive")) tasks.push(fetchRemotive(deadline - 45000, settings));
    if (sources.includes("arbeitnow")) tasks.push(fetchArbeitnow(deadline - 45000));
    for (const r of await Promise.all(tasks)) merge(source, r);
    const seen = new Set<string>();
    let added = 0;
    let examined = 0;
    const candidates = source.jobs
      .filter(j => {
        const key = canonicalUrl(j.url);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(j => ({ job: j, match: classify(j, settings) }))
      .filter(x => x.match)
      .sort((a, b) => b.match!.score - a.match!.score);

    for (const { job } of candidates) {
      if (Date.now() > deadline - 35000) {
        source.errors.push("Ingestion reached the time limit; some listings were left unprocessed.");
        break;
      }
      const r = await ingest(userId, job, settings);
      examined++;
      if (r.added) added++;
    }
    const state = source.errors.length ? "partial" : "completed";
    const detail = `${source.requests} requests; ${source.jobs.length} listings fetched; ${examined} matching processed. ${source.truncated ? "Coverage limited to configured pages. " : ""}${[...new Set(source.errors)].join(" ")}`;
    await q("UPDATE search_runs SET state=$2, found=$3, added=$4, detail=$5, finished_at=now() WHERE id=$1", [
      id,
      state,
      source.jobs.length,
      added,
      detail.slice(0, 2000)
    ]);
    if (scheduled && state === "completed") {
      await q("INSERT INTO cron_days(user_id, day) VALUES($1, $2) ON CONFLICT DO NOTHING", [userId, day]);
    }
    const alert = await sendDigest(userId).catch(() => ({ state: "needs_review" }));
    await q("DELETE FROM rate_limits WHERE reset_at<now()-interval '1 day'").catch(() => {});
    return { state, found: source.jobs.length, added, detail, alert };
  } catch {
    if (runCreated) {
      await q(
        "UPDATE search_runs SET state='failed', detail='Could not complete. Check sources and database connection.', finished_at=now() WHERE id=$1",
        [id]
      ).catch(() => {});
    }
    throw new Error("Could not complete the search. Check sources and history, then try again.");
  } finally {
    await unlock(`ingest:${userId}`, token).catch(() => {});
  }
}

export async function runScheduledSearchAll() {
  if (process.env.SEARCH_ENABLED !== "true") {
    return { state: "disabled", processed: 0 };
  }
  const users = await q<{ id: string }>("SELECT id FROM users ORDER BY created_at ASC LIMIT 100");
  const results: { userId: string; state: string }[] = [];
  for (const u of users) {
    try {
      const r = await runSearchForUser(u.id, true);
      results.push({ userId: u.id, state: r.state });
    } catch {
      results.push({ userId: u.id, state: "failed" });
    }
  }
  const hasIssues = results.some(r => r.state === "partial" || r.state === "failed");
  return { state: hasIssues ? "partial" : "completed", processed: results.length, results };
}

export async function runPublicSearch(profile: SearchProfile) {
  if (process.env.PUBLIC_SEARCH_ENABLED === "false") {
    return { state: "disabled", jobs: [] as Job[], found: 0, sources: [] as string[], detail: "Public search is disabled." };
  }
  // Generous deadline (55s) so public sources can respond reliably.
  const deadline = Date.now() + 55000;
  const active: ("talent" | "ats" | "getonbrd" | "himalayas" | "jobicy" | "remotive" | "arbeitnow" | "jooble" | "google")[] = [];
  if (process.env.TALENT_ENABLED !== "false" && (profile.localCountry.trim() || profile.latam || profile.europe || profile.usCanada)) {
    active.push("talent");
  }
  if (process.env.ATS_ENABLED !== "false" && ((profile.atsBoards && profile.atsBoards.length > 0) || profile.remote || profile.europe || profile.usCanada || profile.latam)) {
    active.push("ats");
  }
  if (process.env.GETONBRD_ENABLED !== "false" && (profile.latam || profile.remote || profile.localCountry.trim())) {
    active.push("getonbrd");
  }
  if (process.env.HIMALAYAS_ENABLED !== "false") active.push("himalayas");
  if (process.env.JOBICY_ENABLED !== "false" && profile.remote) active.push("jobicy");
  if (process.env.REMOTIVE_ENABLED !== "false" && profile.remote) active.push("remotive");
  if (process.env.ARBEITNOW_ENABLED !== "false" && (profile.europe || profile.remote)) active.push("arbeitnow");
  if (process.env.JOOBLE_API_KEY) active.push("jooble");
  if (process.env.SERPAPI_API_KEY) active.push("google");

  const source = emptyResult();
  const tasks: Promise<SourceResult>[] = [];
  if (active.includes("talent")) tasks.push(fetchTalent(deadline, profile));
  if (active.includes("ats")) tasks.push(fetchAtsBoards(deadline, profile));
  if (active.includes("getonbrd")) tasks.push(fetchGetOnBoard(deadline, profile));
  if (active.includes("himalayas")) tasks.push(fetchHimalayas(deadline, profile));
  if (active.includes("jobicy")) tasks.push(fetchJobicy(deadline, profile));
  if (active.includes("remotive")) tasks.push(fetchRemotive(deadline, profile));
  if (active.includes("arbeitnow")) tasks.push(fetchArbeitnow(deadline, 2));
  if (active.includes("jooble")) tasks.push(fetchJooble(deadline, profile));
  if (active.includes("google")) tasks.push(fetchGoogleJobs(deadline, profile));
  for (const r of await Promise.all(tasks)) merge(source, r);

  const seen = new Set<string>();
  const now = new Date().toISOString();
  const jobs: Job[] = [];
  for (const raw of source.jobs) {
    let url: string;
    try {
      url = canonicalUrl(raw.url);
    } catch {
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    const cleaned = {
      ...raw,
      url,
      title: plain(raw.title).slice(0, 250),
      company: plain(raw.company).slice(0, 160),
      location: plain(raw.location).slice(0, 200),
      description: plain(raw.description).slice(0, 4000),
      salary: plain(raw.salary).slice(0, 150)
    };
    const match = classify(cleaned, profile);
    if (!match) continue;
    jobs.push({
      id: hash(`pub:${url}`).slice(0, 32),
      source: cleaned.source,
      source_id: cleaned.sourceId,
      url: cleaned.url,
      title: cleaned.title,
      company: cleaned.company,
      location: cleaned.location,
      description: cleaned.description,
      salary: cleaned.salary,
      category: match.category,
      pay: match.pay,
      score: match.score,
      area: match.area,
      warnings: match.warnings,
      status: "nueva",
      first_seen: cleaned.publishedAt || now,
      last_seen: now,
      published_at: cleaned.publishedAt || null
    });
  }
  jobs.sort((a, b) => b.score - a.score);
  const state = source.errors.length && !jobs.length ? "partial" : "completed";
  const detail = `${source.requests} requests; ${source.jobs.length} listings fetched; ${jobs.length} matching your stack.`;
  return {
    state,
    jobs: jobs.slice(0, 120),
    found: source.jobs.length,
    sources: active.map(s => SOURCE_NAMES[s]),
    detail
  };
}
