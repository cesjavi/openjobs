import { createHash } from "node:crypto";
import type { Area, CandidateJob, Category, Pay, SearchProfile } from "./types";
import { DEFAULT_PROFILE, defaultSettings } from "./types";

export { DEFAULT_PROFILE, defaultSettings };

export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const lowerText = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const hash = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

export const plain = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

export function canonicalUrl(raw: string): string {
  const u = new URL(raw);
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.hostname.length > 253) {
    throw new Error("Se requiere un enlace HTTPS público.");
  }
  const host = u.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":")
  ) {
    throw new Error("Enlace no permitido.");
  }
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(k)) u.searchParams.delete(k);
  }
  u.searchParams.sort();
  u.pathname = u.pathname.replace(/\/$/, "") || "/";
  return u.toString();
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function skillRegex(raw: string): RegExp | null {
  const cleaned = lowerText(raw).trim();
  if (!cleaned) return null;
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(cleaned)}(?![a-z0-9])`, "g");
}

function countSkill(textLower: string, skill: string): number {
  const re = skillRegex(skill);
  if (!re) return 0;
  return (textLower.match(re) || []).length;
}

const JUNIOR = /\b(junior|jr|intern|internship|trainee|pasante|pasantia|praktikum|werkstudent|student|estudiante|becario)\b/;
const INTERN = /\b(intern|internship|trainee|pasante|pasantia|praktikum|werkstudent|becario)\b/;
const SENIOR = /\b(senior|sr|staff|principal)\b/;
const LEAD = /\b(lead|tech lead|lider tecnico|staff|principal|architect|arquitecto|head of|manager)\b/;
const MID = /\b(mid|semi senior|ssr|pleno)\b/;

const AI_TITLE = /\b(ai|llm|llms|genai|generative ai|agentic|ai agents?|applied ai|mlops|machine learning|ml engineer|deep learning|nlp)\b/;
const AI_ROLE = /\b(engineer|developer|desarrollador|ingeniero|architect|arquitecto|scientist|researcher|specialist|lead|staff|principal)\b/;
const AI_EXCLUDE = /\b(trainer|annotator|annotation|rater|labeling|evaluator|transcription|content|copywriter|writer|marketing|sales|recruiter|account|legal|linguistic|linguist|tutor|teacher|culture expert|support|adjudicator)\b/;
const AI_BODY = /\b(llms?|large language models?|rag|retrieval augmented|ai agents?|agentic|multi ?agent|langchain|langgraph|llamaindex|openai|anthropic|claude|vllm|hugging ?face|fine ?tun(ing|ed)|prompt engineering|vector (database|db|search)|pgvector|mcp|pytorch|tensorflow)\b/g;

const FULLSTACK = /\b(full ?stack|fullstack)\b/;
const FRONTEND = /\b(front ?end|frontend|ui engineer|ui developer|react|angular|vue|next\.?js|svelte|css)\b/;
const MOBILE = /\b(mobile|ios|android|swift|kotlin|flutter|react native)\b/;
const DEVOPS = /\b(devops|sre|site reliability|platform engineer|cloud engineer|infrastructure|kubernetes|k8s|terraform|ci cd)\b/;
const DATA_TITLE = /\b(sql|database|dba|bases? de datos|data engineer|data analyst|bi developer|etl|analytics engineer|dbt|snowflake|spark|airflow)\b/;
const BACKEND = /\b(back ?end|backend|api|microservices|server|software engineer|software developer|desarrollador|ingeniero|programador|architect|arquitecto)\b/;

const REMOTE_LOC = /\b(remote|remoto|remota|teletrabajo|home office|work from home|wfh|anywhere|worldwide|distributed)\b/;
const REMOTE_TEXT = /\b(fully remote|100 remote|remote first|remote position|remote role|remote job|work from home|trabajo remoto|100 remoto|modalidad remota|teletrabajo)\b/;
const HYBRID = /\b(hybrid|hibrido|hibrida|on site|onsite|presencial|in office)\b/;

const EUROPE = /\b(europe|europa|european union|eu|emea|cet|cest|germany|deutschland|alemania|berlin|munich|munchen|hamburg|frankfurt|cologne|koln|stuttgart|dusseldorf|netherlands|amsterdam|rotterdam|spain|espana|madrid|barcelona|valencia|malaga|portugal|lisbon|lisboa|porto|ireland|dublin|poland|warsaw|krakow|wroclaw|austria|vienna|wien|graz|croatia|hrvatska|croacia|zagreb|split|slovenia|ljubljana|italy|italia|milan|rome|roma|france|paris|belgium|brussels|czech|czechia|prague|praha|brno|denmark|copenhagen|sweden|stockholm|finland|helsinki|estonia|tallinn|lithuania|vilnius|latvia|riga|romania|bucharest|cluj|bulgaria|sofia|greece|athens|hungary|budapest|slovakia|bratislava|luxembourg|malta|cyprus|uk|united kingdom|london|switzerland|zurich)\b/;
const LATAM = /\b(latam|latin america|latinoamerica|south america|americas|argentina|buenos aires|cordoba|rosario|mendoza|mexico|cdmx|guadalajara|monterrey|colombia|bogota|medellin|chile|santiago|uruguay|montevideo|peru|lima|brazil|brasil|sao paulo|costa rica|ecuador|paraguay|bolivia)\b/;
const US_CANADA = /\b(united states|usa|us|u s|canada|new york|san francisco|austin|seattle|toronto|vancouver|montreal)\b/;

const US_ONLY = /\b(us|usa|u s|united states) only\b|\bonly (us|usa|united states)\b|must (be|reside|live) (located |based )?in the (us|usa|united states)|\b(us|u s) citizens?(hip)?\b|green card|security clearance|\bw ?2 only\b|authorized to work in the (us|united states)/;
const EU_ONLY = /\b(eu|europe|european|uk|emea) (only|residents?|based)\b|right to work in the (eu|uk|european union)|\b(eu|european) work permit|must (be|reside|live) (located |based )?in (the )?(eu|europe|uk)|\beu citizens?(hip)?\b/;
const RELOCATION = /\b(relocation|relocate|visa sponsorship|sponsorship|sponsor visa|reubicacion|relocalizacion)\b/;
const LOCAL_LANGUAGE = /\b(german|deutsch|dutch|french|polish|croatian|hrvatski|italian) (is )?(required|mandatory|fluent|c1|b2|native)\b|\b(fluent|native|c1|b2) (in )?(german|deutsch|dutch|french|polish|croatian|italian)\b|deutschkenntnisse|fliessend deutsch|german speaking/;

function detectCategory(title: string, body: string, allowed: Category[]): Category | null {
  const t = normalize(title);
  const b = normalize(body);
  let detected: Category | null = null;

  if (AI_TITLE.test(t) && AI_ROLE.test(t) && !AI_EXCLUDE.test(t)) detected = "ia";
  else if (MOBILE.test(t)) detected = "mobile";
  else if (DEVOPS.test(t)) detected = "devops";
  else if (DATA_TITLE.test(t)) detected = "datos";
  else if (FULLSTACK.test(t)) detected = "fullstack";
  else if (FRONTEND.test(t)) detected = "frontend";
  else if (BACKEND.test(t)) detected = "backend";
  else if (!AI_EXCLUDE.test(t) && new Set(b.match(AI_BODY) || []).size >= 2) detected = "ia";
  else detected = "backend";

  if (!allowed.length) return detected;
  if (allowed.includes(detected)) return detected;
  // Si el título es genérico ("Software Engineer") y coincide con skills del usuario, usar su categoría preferida.
  if (detected === "backend" && !/\b(back ?end|backend)\b/.test(t)) return allowed[0];
  return null;
}

export function categorize(title: string, description: string, profile: SearchProfile = DEFAULT_PROFILE): Category | null {
  const t = normalize(title);
  const tl = lowerText(title);
  const body = plain(description);
  const bl = lowerText(body);

  // Filtro por seniority configurado
  if ((profile.seniority === "senior" || profile.seniority === "lead") && JUNIOR.test(t)) return null;
  if (profile.seniority === "mid" && INTERN.test(t)) return null;

  // Filtro por palabras excluidas del usuario
  for (const ex of profile.excludeKeywords) {
    if (countSkill(tl, ex) > 0) return null;
  }

  const primary = profile.primarySkills.map(s => s.trim()).filter(Boolean);
  if (primary.length > 0) {
    const titleHits = primary.filter(s => countSkill(tl, s) > 0);
    const bodyHits = primary.filter(s => countSkill(bl, s) > 0);
    if (!titleHits.length && !bodyHits.length) return null;
    // Si el skill no está en el título, pedir al menos un título IT reconocible.
    if (!titleHits.length && !BACKEND.test(t) && !FRONTEND.test(t) && !FULLSTACK.test(t) && !DATA_TITLE.test(t) && !DEVOPS.test(t) && !MOBILE.test(t) && !AI_TITLE.test(t)) {
      return null;
    }
  }

  return detectCategory(title, body, profile.categories);
}

export function searchArea(j: Pick<CandidateJob, "title" | "location" | "description">, profile: SearchProfile = DEFAULT_PROFILE): Area | null {
  const loc = normalize(j.location);
  const title = normalize(j.title);
  const text = normalize(plain(j.description));
  const hybrid = HYBRID.test(loc) || HYBRID.test(title);
  const remote = !hybrid && (REMOTE_LOC.test(loc) || REMOTE_LOC.test(title) || (REMOTE_TEXT.test(text) && !HYBRID.test(text)));

  if (remote && profile.remote) return "Remoto";
  const local = normalize(profile.localCountry || "");
  if (local && (loc.includes(local) || title.includes(local))) return "Local";
  if (EUROPE.test(loc) && profile.europe) return "Europa";
  if (LATAM.test(loc) && profile.latam) return "Latinoamérica";
  if (US_CANADA.test(loc) && profile.usCanada) return "EE.UU. / Canadá";
  return null;
}

export function payOf(j: Pick<CandidateJob, "description" | "salary">): Pay {
  const all = lowerText(`${plain(j.description)} ${j.salary}`);
  if (/\b(usd|eur|euros?|dolares|dollars?)\b|us\$|u\$s|€|\$\s?\d{2,3}\s?k\b/.test(all)) return "usd_eur";
  return j.salary.trim() ? "otra" : "sin_informar";
}

export function classify(
  j: CandidateJob,
  profile: SearchProfile = DEFAULT_PROFILE
): { category: Category; pay: Pay; score: number; warnings: string[]; area: Area } | null {
  const category = categorize(j.title, j.description, profile);
  if (!category) return null;
  const area = searchArea(j, profile);
  if (!area) return null;

  const loc = normalize(j.location);
  const title = normalize(j.title);
  const body = plain(j.description);
  const allLower = lowerText(`${j.title} ${body}`);
  const titleLower = lowerText(j.title);
  const text = normalize(`${j.title} ${body}`);
  const pay = payOf(j);
  const warnings: string[] = [];

  let score =
    area === "Remoto" ? 50 :
    area === "Local" ? 40 :
    area === "Europa" || area === "Latinoamérica" ? 35 : 30;

  const primary = profile.primarySkills.map(s => s.trim()).filter(Boolean);
  const primaryInTitle = primary.filter(s => countSkill(titleLower, s) > 0).length;
  const primaryInAll = primary.filter(s => countSkill(allLower, s) > 0).length;
  if (primaryInTitle > 0) score += 20;
  score += Math.min(15, Math.max(0, primaryInAll - 1) * 5);

  const bonusHits = profile.bonusSkills.filter(s => countSkill(allLower, s) > 0).length;
  score += Math.min(24, bonusHits * 8);

  if (
    (profile.seniority === "senior" && SENIOR.test(title)) ||
    (profile.seniority === "lead" && LEAD.test(title)) ||
    (profile.seniority === "mid" && MID.test(title)) ||
    (profile.seniority === "junior" && JUNIOR.test(title))
  ) {
    score += 5;
  }

  if (pay === "usd_eur") score += 10;

  if (area === "Remoto") {
    const worldwide = /\b(worldwide|anywhere|global|latam|latin america)\b/.test(`${loc} ${text}`);
    if ((US_ONLY.test(text) || (!worldwide && US_CANADA.test(loc))) && !profile.usWorkPermit) {
      warnings.push("Remoto posiblemente limitado a EE. UU. o Canadá: confirmar si contratan desde tu país.");
      score -= 30;
    } else if ((EU_ONLY.test(text) || (!worldwide && EUROPE.test(loc))) && !profile.euWorkPermit) {
      warnings.push("Remoto para Europa: puede exigir residencia o permiso de trabajo en la UE.");
      score -= 20;
    } else if (worldwide) {
      score += 10;
    }
  }

  if (area === "Europa") {
    if (RELOCATION.test(text)) score += 10;
    else if (!profile.euWorkPermit) {
      warnings.push("Presencial o híbrido en Europa sin relocation mencionada: confirmar visa o permiso de trabajo.");
    }
  }

  if (area === "EE.UU. / Canadá" && !profile.usWorkPermit && !RELOCATION.test(text)) {
    warnings.push("Presencial o híbrido en EE. UU./Canadá sin sponsorship mencionado.");
  }

  if (LOCAL_LANGUAGE.test(text)) {
    warnings.push("Pide un idioma local (alemán, francés, neerlandés u otro): confirmar requisito.");
    score -= 15;
  }

  return { category, pay, score: Math.max(0, score), warnings, area };
}

export function identityKeys(j: CandidateJob): string[] {
  const keys = [hash(`url:${canonicalUrl(j.url)}`), hash(`source:${j.source}:${j.sourceId}`)];
  if (j.company.trim() && !/^(confidencial|confidential|empresa|company|a convenir)$/i.test(j.company.trim())) {
    keys.push(
      hash(
        `content:${normalize(j.title)}|${normalize(j.company)}|${normalize(j.location)
          .replace(/\b(remote|remoto|anywhere|worldwide)\b/g, "")
          .replace(/\s+/g, " ")
          .trim()}`
      )
    );
  }
  return [...new Set(keys)];
}
