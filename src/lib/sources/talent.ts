import "server-only";
import { z } from "zod";
import { canonicalUrl, extractQueryTokens, normalize, plain } from "../rules";
import { rateLimit } from "../store";
import type { SearchProfile } from "../types";
import { emptyResult, today, type SourceResult } from "./common";

const COUNTRY_HOSTS: [RegExp, { host: string; countryLabel: string; broadLocation: string; lang: "es" | "en" | "other" }][] = [
  [/\b(caba|capital federal|palermo|belgrano|recoleta|almagro|caballito|flores|microcentro|san telmo|puerto madero|villa urquiza|villa devoto|villa crespo|colegiales|nunez|retiro|balvanera|boedo|barracas|liniers|mataderos|saavedra|chacarita|once|zona oeste|zona norte|zona sur|gba|amba|quilmes|avellaneda|lanus|lomas de zamora|moron|ramos mejia|ituzaingo|merlo|castelar|haedo|san justo|la matanza|tres de febrero|caseros|hurlingham|moreno|vicente lopez|san isidro|tigre|olivos|martinez|pilar|san fernando|escobar|san martin|berazategui|florencio varela|almirante brown|banfield|temperley|ezeiza|monte grande|bernal)\b/, { host: "ar.talent.com", countryLabel: "Argentina", broadLocation: "Buenos Aires", lang: "es" }],
  [/\b(argentina|buenos aires|cordoba|rosario|mendoza|la plata|mar del plata|bahia blanca|tucuman|salta|neuquen|santa fe|bariloche|resistencia|corrientes|posadas|parana|san juan|san luis|jujuy|formosa|chaco|misiones|entre rios|chubut|rio negro|ushuaia|comodoro)\b/, { host: "ar.talent.com", countryLabel: "Argentina", broadLocation: "Argentina", lang: "es" }],
  [/\b(espana|spain|madrid|barcelona|valencia|sevilla|malaga|bilbao|zaragoza|alicante|murcia|granada)\b/, { host: "es.talent.com", countryLabel: "Spain", broadLocation: "Spain", lang: "es" }],
  [/\b(mexico|cdmx|ciudad de mexico|guadalajara|monterrey|puebla|tijuana|cancun|queretaro|merida)\b/, { host: "mx.talent.com", countryLabel: "Mexico", broadLocation: "Mexico", lang: "es" }],
  [/\b(chile|santiago|valparaiso|concepcion|vina del mar|antofagasta)\b/, { host: "cl.talent.com", countryLabel: "Chile", broadLocation: "Chile", lang: "es" }],
  [/\b(peru|lima|arequipa|trujillo|cusco)\b/, { host: "pe.talent.com", countryLabel: "Peru", broadLocation: "Peru", lang: "es" }],
  [/\b(uruguay|montevideo|punta del este|canelones|maldonado)\b/, { host: "uy.talent.com", countryLabel: "Uruguay", broadLocation: "Uruguay", lang: "es" }],
  [/\b(brasil|brazil|sao paulo|rio de janeiro|curitiba|belo horizonte|porto alegre|brasilia)\b/, { host: "br.talent.com", countryLabel: "Brazil", broadLocation: "Brazil", lang: "other" }],
  [/\b(uk|united kingdom|reino unido|london|londres|manchester|birmingham|edinburgh)\b/, { host: "uk.talent.com", countryLabel: "United Kingdom", broadLocation: "United Kingdom", lang: "en" }],
  [/\b(canada|toronto|vancouver|montreal|calgary|ottawa)\b/, { host: "ca.talent.com", countryLabel: "Canada", broadLocation: "Canada", lang: "en" }],
  [/\b(usa|united states|estados unidos|eeuu|new york|miami|austin|los angeles|chicago|san francisco|texas|california|florida)\b/, { host: "www.talent.com", countryLabel: "United States", broadLocation: "United States", lang: "en" }],
  [/\b(germany|alemania|deutschland|berlin|munich|hamburg|frankfurt)\b/, { host: "de.talent.com", countryLabel: "Germany", broadLocation: "Germany", lang: "other" }],
  [/\b(france|francia|paris|lyon|marseille)\b/, { host: "fr.talent.com", countryLabel: "France", broadLocation: "France", lang: "other" }],
  [/\b(italy|italia|milan|milano|roma|rome|turin)\b/, { host: "it.talent.com", countryLabel: "Italy", broadLocation: "Italy", lang: "other" }],
  [/\b(portugal|lisboa|lisbon|porto)\b/, { host: "pt.talent.com", countryLabel: "Portugal", broadLocation: "Portugal", lang: "other" }],
  [/\b(ecuador|quito|guayaquil)\b/, { host: "ec.talent.com", countryLabel: "Ecuador", broadLocation: "Ecuador", lang: "es" }],
  [/\b(costa rica|san jose)\b/, { host: "cr.talent.com", countryLabel: "Costa Rica", broadLocation: "Costa Rica", lang: "es" }],
  [/\b(netherlands|holanda|paises bajos|amsterdam|rotterdam)\b/, { host: "nl.talent.com", countryLabel: "Netherlands", broadLocation: "Netherlands", lang: "other" }],
  [/\b(ireland|irlanda|dublin)\b/, { host: "ie.talent.com", countryLabel: "Ireland", broadLocation: "Ireland", lang: "en" }],
  [/\b(australia|sydney|melbourne)\b/, { host: "au.talent.com", countryLabel: "Australia", broadLocation: "Australia", lang: "en" }]
];

const LOCAL_QUERY_EXPANSIONS: [RegExp, string[]][] = [
  [/\b(barrendero|barrendera|street sweeper)\b/, ["limpieza", "mantenimiento"]],
  [/\b(manicurista|nail technician)\b/, ["manicura", "estetica", "peluqueria"]],
  [/\b(atencion al publico)\b/, ["atencion al publico", "vendedor", "cajero"]],
  [/\b(repartidor|repartidora)\b/, ["repartidor", "chofer", "deposito"]],
  [/\b(panadero|panadera|pastelero|pastelera)\b/, ["panaderia", "cocina", "gastronomia"]],
  [/\b(ninera|cuidado de ninos|babysitter)\b/, ["ninera", "cuidadora", "acompanante"]]
];

const talentJobSchema = z.object({
  id: z.union([z.string(), z.number()]),
  source_title: z.string().optional().default(""),
  distilled_title: z.string().optional().default(""),
  source_link: z.string().optional().default(""),
  source_location: z.string().optional().default(""),
  source_jobdesc_text: z.string().optional().default(""),
  enrich_salary_snippet: z.string().optional().default(""),
  enrich_company_name: z.string().optional().default(""),
  system_company_name: z.string().optional().default(""),
  enrich_geo_city: z.string().optional().default(""),
  enrich_geo_region1: z.string().optional().default(""),
  enrich_geo_remote: z.string().optional().default("no"),
  enrich_salary_min: z.number().optional().nullable(),
  enrich_salary_max: z.number().optional().nullable(),
  enrich_salary_currency: z.string().optional().nullable(),
  system_date_found: z.string().optional().nullable()
});

export function resolveTalentTarget(profile: SearchProfile): { host: string; locationParam: string; broadLocation: string; countryLabel: string } {
  const rawLocal = profile.localCountry.trim();
  if (rawLocal) {
    const norm = normalize(rawLocal);
    for (const [pattern, target] of COUNTRY_HOSTS) {
      if (pattern.test(norm)) {
        return { host: target.host, locationParam: rawLocal, broadLocation: target.broadLocation, countryLabel: target.countryLabel };
      }
    }
    if (profile.latam) return { host: "ar.talent.com", locationParam: rawLocal, broadLocation: "Argentina", countryLabel: "Argentina" };
    if (profile.europe) return { host: "es.talent.com", locationParam: rawLocal, broadLocation: "Spain", countryLabel: "Spain" };
    return { host: "www.talent.com", locationParam: rawLocal, broadLocation: "United States", countryLabel: "United States" };
  }
  if (profile.latam) return { host: "ar.talent.com", locationParam: "Argentina", broadLocation: "Argentina", countryLabel: "Argentina" };
  if (profile.europe) return { host: "es.talent.com", locationParam: "Spain", broadLocation: "Spain", countryLabel: "Spain" };
  return { host: "www.talent.com", locationParam: "United States", broadLocation: "United States", countryLabel: "United States" };
}

export function talentQueries(profile: SearchProfile): string[] {
  const raw = profile.primarySkills.map(s => s.trim()).filter(Boolean);
  if (!raw.length) return ["atencion al publico", "ventas", "limpieza"];
  const expanded: string[] = [];
  for (const s of raw.slice(0, 3)) {
    const norm = normalize(s);
    let added = false;
    for (const [pattern, alts] of LOCAL_QUERY_EXPANSIONS) {
      if (pattern.test(norm)) {
        expanded.push(...alts);
        added = true;
      }
    }
    if (!added) {
      // If user typed a long sentence/description (4+ words), distill meaningful keywords
      const tokens = extractQueryTokens(s);
      if (s.split(/\s+/).length >= 4 && tokens.length >= 2) {
        expanded.push(tokens.slice(0, 2).join(" "));
      } else {
        expanded.push(s);
      }
    }
  }
  return [...new Set(expanded)].slice(0, 3);
}

/**
 * Extracts the embedded Next.js RSC `"jobs":[...]` JSON array from Talent.com SSR pages.
 * Handles both unescaped `"jobs":[{` and RSC-escaped `\"jobs\":[{` payloads.
 */
export function extractTalentJobs(html: string): unknown[] {
  const markers = ['\\"jobs\\":[{', '"jobs":[{'];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx < 0) continue;
    const escaped = marker.startsWith("\\");
    const arrStart = idx + marker.length - 2; // points to '['
    let depth = 0;
    let inString = false;
    let end = -1;
    // When inside a JS string literal (RSC push), quotes are escaped as \" and backslashes as \\
    if (escaped) {
      let i = arrStart;
      while (i < html.length && i < arrStart + 450_000) {
        const ch = html[i];
        if (ch === "\\" && i + 1 < html.length) {
          const next = html[i + 1];
          if (next === '"') {
            inString = !inString;
            i += 2;
            continue;
          }
          if (next === "\\") {
            // Skip escaped backslash (e.g. \\" inside a string value)
            if (html[i + 2] === "\\" && html[i + 3] === '"') {
              i += 4;
              continue;
            }
            i += 2;
            continue;
          }
          i += 2;
          continue;
        }
        if (!inString) {
          if (ch === "[") depth++;
          else if (ch === "]") {
            depth--;
            if (depth === 0) {
              end = i + 1;
              break;
            }
          }
        }
        i++;
      }
      if (end > arrStart) {
        try {
          const rawSlice = html.slice(arrStart, end);
          // Unescape the outer JS string literal by wrapping in quotes and JSON.parsing once
          const unescaped = JSON.parse(`"${rawSlice}"`) as string;
          const parsed = JSON.parse(unescaped);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          /* try next marker */
        }
      }
    } else {
      let i = arrStart;
      while (i < html.length && i < arrStart + 450_000) {
        const ch = html[i];
        if (ch === "\\" && inString) {
          i += 2;
          continue;
        }
        if (ch === '"') inString = !inString;
        else if (!inString) {
          if (ch === "[") depth++;
          else if (ch === "]") {
            depth--;
            if (depth === 0) {
              end = i + 1;
              break;
            }
          }
        }
        i++;
      }
      if (end > arrStart) {
        try {
          const parsed = JSON.parse(html.slice(arrStart, end));
          if (Array.isArray(parsed)) return parsed;
        } catch {
          /* continue */
        }
      }
    }
  }
  return [];
}

function formatLocation(j: z.infer<typeof talentJobSchema>, countryLabel: string): string {
  const parts: string[] = [];
  const srcLoc = plain(j.source_location);
  const city = plain(j.enrich_geo_city);
  const region = plain(j.enrich_geo_region1);
  if (srcLoc) parts.push(srcLoc);
  if (city && !normalize(parts.join(" ")).includes(normalize(city))) parts.push(city);
  if (region && !normalize(parts.join(" ")).includes(normalize(region))) parts.push(region);
  if (countryLabel && !normalize(parts.join(" ")).includes(normalize(countryLabel))) parts.push(countryLabel);
  if (j.enrich_geo_remote && /^(yes|true|remote)$/i.test(j.enrich_geo_remote.trim())) {
    parts.unshift("Remote");
  }
  return parts.filter(Boolean).join(", ") || countryLabel;
}

function formatSalary(j: z.infer<typeof talentJobSchema>): string {
  const min = j.enrich_salary_min && j.enrich_salary_min > 0 ? j.enrich_salary_min : 0;
  const max = j.enrich_salary_max && j.enrich_salary_max > 0 ? j.enrich_salary_max : 0;
  if (!min && !max) return "";
  const cur = (j.enrich_salary_currency || "").trim();
  const range = min && max && min !== max ? `${min}-${max}` : String(min || max);
  return [cur, range].filter(Boolean).join(" ");
}

async function queryTalentPage(host: string, q: string, loc: string): Promise<{ ok: boolean; status: number; jobs: unknown[] }> {
  const params = new URLSearchParams({ k: q, l: loc });
  const response = await fetch(`https://${host}/jobs?${params.toString()}`, {
    headers: {
      "User-Agent": "OpenJobs/1.0",
      Accept: "text/html,application/xhtml+xml"
    },
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(18000)
  });
  if (!response.ok) return { ok: false, status: response.status, jobs: [] };
  const html = await response.text();
  return { ok: true, status: response.status, jobs: extractTalentJobs(html) };
}

export async function fetchTalent(deadline: number, profile: SearchProfile): Promise<SourceResult> {
  const r = emptyResult();
  const target = resolveTalentTarget(profile);
  const queries = talentQueries(profile);

  for (const q of queries) {
    if (Date.now() > deadline - 12000) {
      r.errors.push("Time budget reached; some queries were skipped.");
      r.truncated = true;
      return r;
    }
    if (!(await rateLimit(`talent:${today()}`, 120, 86400))) {
      r.errors.push("Daily limit for Talent.com reached.");
      r.truncated = true;
      return r;
    }
    r.requests++;
    try {
      let page = await queryTalentPage(target.host, q, target.locationParam);
      if (!page.ok) {
        r.errors.push(`Talent.com: HTTP ${page.status} for "${q}".`);
        continue;
      }
      // If a narrow neighborhood/city returned 0 jobs, retry with the broader province/country so the user sees nearby local jobs.
      if (!page.jobs.length && normalize(target.locationParam) !== normalize(target.broadLocation) && Date.now() < deadline - 14000) {
        r.requests++;
        const broader = await queryTalentPage(target.host, q, target.broadLocation);
        if (broader.ok && broader.jobs.length) page = broader;
      }
      // If a multi-word description still returned 0 jobs, retry with the first meaningful keyword.
      if (!page.jobs.length && Date.now() < deadline - 14000) {
        const tokens = extractQueryTokens(q);
        if (tokens.length > 1) {
          r.requests++;
          const simpler = await queryTalentPage(target.host, tokens[0], target.broadLocation);
          if (simpler.ok && simpler.jobs.length) page = simpler;
        }
      }
      for (const raw of page.jobs.slice(0, 25)) {
        const parsed = talentJobSchema.safeParse(raw);
        if (!parsed.success) continue;
        const j = parsed.data;
        const title = plain(j.distilled_title || j.source_title);
        if (!title) continue;
        const fallbackUrl = `https://${target.host}/view?id=${encodeURIComponent(String(j.id))}`;
        let url: string;
        try {
          url = j.source_link ? canonicalUrl(j.source_link) : canonicalUrl(fallbackUrl);
        } catch {
          try {
            url = canonicalUrl(fallbackUrl);
          } catch {
            continue;
          }
        }
        r.jobs.push({
          source: "Talent.com",
          sourceId: String(j.id),
          url,
          title,
          company: plain(j.enrich_company_name || j.system_company_name),
          location: formatLocation(j, target.countryLabel),
          description: plain(j.source_jobdesc_text || j.enrich_salary_snippet || title),
          salary: formatSalary(j),
          publishedAt: j.system_date_found && Number.isFinite(Date.parse(j.system_date_found))
            ? new Date(j.system_date_found).toISOString()
            : null,
          localHint: true
        });
      }
    } catch {
      r.errors.push(`Could not complete Talent.com query "${q}".`);
    }
  }
  return r;
}
