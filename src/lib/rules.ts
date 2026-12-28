import { createHash } from "node:crypto";
import type { Area, CandidateJob, Category, Pay, SearchProfile } from "./types";
import { DEFAULT_PROFILE, IT_CATEGORIES, defaultSettings } from "./types";

export { DEFAULT_PROFILE, defaultSettings };

const IT_CATEGORY_SET = new Set<Category>(IT_CATEGORIES);

export function isItOnlyProfile(profile: Pick<SearchProfile, "categories">): boolean {
  return profile.categories.length > 0 && profile.categories.every(c => IT_CATEGORY_SET.has(c));
}

export function manualJobUrl(title: string, company: string, location: string): string {
  const digest = hash(`manual:${normalize(title)}|${normalize(company)}|${normalize(location)}`).slice(0, 24);
  return `manual://local/${digest}`;
}

export function isManualUrl(url: string): boolean {
  return /^manual:\/\/local\/[a-f0-9]{16,64}$/.test(url);
}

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
    throw new Error("A public HTTPS link is required.");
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
    throw new Error("Link not allowed.");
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

const SKILL_SYNONYMS: [RegExp, string[]][] = [
  [/\b(manicurista|manicura|nail technician|nails?|peluqueria|peluquero|peluquera|barbero|barberia|estetica|esteticista|cosmetologa?)\b/, ["beauty", "salon", "cosmetology", "hair", "spa", "stylist", "esthetician", "wellness", "colorist", "manicura", "lashista", "depiladora", "depilacion", "pestanas", "cejas", "estetica", "peluqueria", "belleza"]],
  [/\b(barrendero|barrendera|street sweeper|limpieza|limpiador|limpiadora|maestranza|mantenimiento|electricista|plomero|carpintero|albanil|mecanico|jardinero|mucama|mucamo)\b/, ["maintenance", "cleaning", "cleaner", "facility", "facilities", "janitor", "housekeeping", "technician", "handyman", "mechanic", "electrician", "plumber", "limpieza", "maestranza", "mantenimiento", "higiene", "operario", "mucama", "mucamo"]],
  [/\b(atencion al publico|atencion al cliente|ventas|vendedor|vendedora|cajero|cajera|recepcion|recepcionista|mozo|camarero|camarera|mostrador|gastronomia|cocina|cocinero|cocinera|panadero|panaderia|barista|ropa|indumentaria|kiosco|local)\b/, ["customer service", "customer support", "sales", "retail", "receptionist", "hospitality", "support specialist", "cashier", "client services", "atencion al cliente", "atencion al publico", "vendedor", "vendedora", "ventas", "cajero", "cajera", "recepcionista", "mostrador", "comercial", "dependiente", "cocina", "cocinero", "gastronomia", "panaderia"]],
  [/\b(chofer|repartidor|repartidora|deposito|cadete|fletero|autoelevador|logistica|operario|operaria|camion|moto)\b/, ["driver", "delivery", "warehouse", "logistics", "supply chain", "dispatch", "courier", "fleet", "inventory", "chofer", "repartidor", "deposito", "logistica", "operario", "conductor"]],
  [/\b(administrativo|administrativa|secretaria|secretario|facturacion|contable|enfermeria|enfermero|enfermera|cuidador|cuidadora|docente|maestro|maestra|profesor|profesora|ninera)\b/, ["admin", "administrative", "office assistant", "receptionist", "accounting", "nurse", "nursing", "healthcare", "caregiver", "teacher", "tutor", "education", "administrativo", "administrativa", "recepcionista", "contable", "enfermero", "enfermera", "docente"]]
];

const STOP_WORDS = new Set([
  "de", "del", "la", "el", "los", "las", "en", "para", "con", "por", "un", "una", "unos", "unas",
  "y", "o", "a", "al", "se", "su", "sin", "sobre", "entre", "como", "mas", "muy",
  "busco", "buscar", "trabajo", "trabajar", "empleo", "puesto", "vacante", "oferta", "experiencia",
  "medio", "tiempo", "full", "part", "time", "turno", "manana", "tarde", "noche",
  "the", "and", "or", "for", "with", "in", "on", "at", "of", "to", "a", "an", "job", "jobs", "work"
]);

export const ZONE_ALIASES: [RegExp, string[]][] = [
  [/\b(caba|capital federal|ciudad autonoma de buenos aires|palermo|belgrano|recoleta|almagro|caballito|flores|microcentro|san telmo|puerto madero|villa urquiza|villa devoto|villa crespo|colegiales|nunez|retiro|balvanera|boedo|barracas|parque patricios|liniers|mataderos|saavedra|chacarita|constitucion|once)\b/, ["caba", "capital federal", "ciudad autonoma de buenos aires", "buenos aires"]],
  [/\b(zona oeste|moron|ramos mejia|ituzaingo|merlo|castelar|haedo|san justo|la matanza|tres de febrero|caseros|ciudadela|hurlingham|moreno|paso del rey|el palomar|villa luzuriaga|lomas del mirador)\b/, ["zona oeste", "moron", "ramos mejia", "ituzaingo", "merlo", "castelar", "haedo", "san justo", "la matanza", "tres de febrero", "caseros", "hurlingham", "moreno", "buenos aires"]],
  [/\b(zona norte|vicente lopez|san isidro|tigre|olivos|martinez|munro|florida|pilar|san fernando|escobar|san martin|beccar|nordelta|don torcuato|boulogne|villa ballester|garin|campana|zarate)\b/, ["zona norte", "vicente lopez", "san isidro", "tigre", "olivos", "martinez", "pilar", "san fernando", "escobar", "san martin", "buenos aires"]],
  [/\b(zona sur|quilmes|avellaneda|lanus|lomas de zamora|berazategui|florencio varela|almirante brown|adrogue|banfield|temperley|ezeiza|montegrande|monte grande|bernal|wilde|sarandi|gerli|burzaco|esteban echeverria)\b/, ["zona sur", "quilmes", "avellaneda", "lanus", "lomas de zamora", "berazategui", "florencio varela", "almirante brown", "banfield", "temperley", "ezeiza", "bernal", "buenos aires"]],
  [/\b(gba|gran buenos aires|amba|provincia de buenos aires|la plata|mar del plata|bahia blanca)\b/, ["buenos aires", "gba", "amba", "caba", "capital federal"]],
  [/\b(cordoba|villa carlos paz|rio cuarto)\b/, ["cordoba", "argentina"]],
  [/\b(rosario|santa fe|venado tuerto|rafaela)\b/, ["rosario", "santa fe", "argentina"]],
  [/\b(mendoza|godoy cruz|guaymallen|lujan de cuyo)\b/, ["mendoza", "argentina"]],
  [/\b(tucuman|san miguel de tucuman)\b/, ["tucuman", "argentina"]],
  [/\b(cdmx|ciudad de mexico|df)\b/, ["cdmx", "ciudad de mexico", "mexico"]],
  [/\b(madrid|barcelona|valencia|sevilla|malaga|bilbao|zaragoza)\b/, ["espana", "spain"]]
];

export function zoneTerms(rawLocal: string): { exact: string; related: string[] } {
  const exact = normalize(rawLocal);
  if (!exact) return { exact: "", related: [] };
  const related = new Set<string>([exact]);
  for (const [pattern, aliases] of ZONE_ALIASES) {
    if (pattern.test(exact)) {
      for (const a of aliases) related.add(a);
    }
  }
  return { exact, related: [...related] };
}

export function extractQueryTokens(raw: string): string[] {
  const norm = normalize(raw);
  if (!norm) return [];
  const words = norm.split(/\s+/).filter(w => w.length >= 2 && !STOP_WORDS.has(w));
  return [...new Set(words)];
}

/**
 * Stem-aware matcher for a single token or phrase:
 * - Short tokens (<= 4 chars, e.g. "sql", "aws", "go", "c#", "qa", "ruby") require exact word boundary.
 * - Longer natural-language words (>= 5 chars, e.g. "vendedor", "cajero", "cocinero", "panadero", "limpieza")
 *   also match gender/plural/inflection variants (vendedora, cajera, cocinera, panaderia, electricistas).
 */
function skillRegex(raw: string): RegExp | null {
  const cleaned = lowerText(raw).trim();
  if (!cleaned) return null;
  if (!cleaned.includes(" ") && cleaned.length >= 5 && /^[a-z]+$/.test(cleaned)) {
    const stem = cleaned.replace(/(istas?|adoras?|adores?|erias?|eria|eros?|eras?|oras?|ores?|as|os|es|a|o)$/, "");
    const base = stem.length >= 4 ? stem : cleaned;
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(base)}[a-z]{0,5}(?![a-z0-9])`, "g");
  }
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(cleaned)}(?![a-z0-9])`, "g");
}

export function expandSearchTerms(skills: string[]): string[] {
  const out: string[] = [];
  for (const raw of skills) {
    const clean = raw.trim();
    if (!clean) continue;
    out.push(clean);
    const norm = normalize(clean);
    // Also add meaningful individual tokens from multi-word job descriptions (e.g. "vendedor de ropa" -> "vendedor", "ropa")
    const tokens = extractQueryTokens(clean);
    if (tokens.length > 1) {
      for (const tok of tokens) {
        if (tok.length >= 3) out.push(tok);
      }
    }
    for (const [pattern, syns] of SKILL_SYNONYMS) {
      if (pattern.test(norm)) out.push(...syns);
    }
  }
  return [...new Set(out)];
}

export function englishQueryTerms(skills: string[]): string[] {
  const out: string[] = [];
  for (const raw of skills) {
    const clean = raw.trim();
    if (!clean) continue;
    const norm = normalize(clean);
    let matchedSyn = false;
    for (const [pattern, syns] of SKILL_SYNONYMS) {
      if (pattern.test(norm)) {
        out.push(syns[0], syns[1]);
        matchedSyn = true;
      }
    }
    if (!matchedSyn) out.push(clean);
  }
  return [...new Set(out.filter(Boolean))];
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

const BELLEZA = /\b(manicurista|manicura|manicurist|pedicurista|pedicura|nail tech|nail technician|nails?|unas|esculpidas|peluquer[oa]|peluqueria|barber[oa]?|barberia|hairdresser|stylist|estilista|esteticista|estetica|cosmetolog[oa]|cosmetology|colorist|beauty|belleza|salon|hair|maquillador[a]?|makeup|spa|masajista|massage|depilacion|depiladora|lashista|pestanas|lash|cejas|brow|wellness)\b/;
const OFICIOS = /\b(barrendero|barrendera|street sweeper|sweeper|limpieza|cleaner|cleaning|janitor|housekeeping|mucama|maestranza|mantenimiento|maintenance|facility|facilities|electricista|electrician|plomero|plumber|fontanero|carpintero|carpenter|pintor|painter|albanil|construction|obra|mecanico|mechanic|jardinero|gardener|paisajista|soldador|welder|herrero|cerrajero|techista|vigilador|seguridad privada|guardia|portero|encargado de edificio|conserje|handyman)\b/;
const ATENCION = /\b(atencion al publico|atencion al cliente|customer service|customer support|customer success|client services|support specialist|support representative|call center|vendedor[a]?|ventas|sales|retail|cajero|cajera|cashier|recepcionista|receptionist|mostrador|mesero|mesera|mozo|camarero|camarera|waiter|waitress|barista|bartender|cocinero|cocinera|ayudante de cocina|chef|bachero|panadero|pastelero|repositor|store clerk|shop assistant|hostess|anfitrion|telemarketer|promotor[a]?|gastronomia|hospitality|hotel|servicemitarbeiter)\b/;
const LOGISTICA = /\b(chofer|driver|conductor|repartidor|delivery|courier|cadete|mensajero|fletero|camionero|truck driver|deposito|warehouse|almacen|operario|autoelevador|clarkista|forklift|logistica|logistics|supply chain|dispatch|fleet|despachante|stock|inventario|empaque|picker|packing)\b/;
const ADMINISTRACION = /\b(administrativo|administrativa|administrative|admin assistant|office assistant|office manager|secretaria|secretario|asistente administrativo|facturacion|contable|contador|accounting|recursos humanos|rrhh|human resources|recruiter|enfermero|enfermera|nurse|nursing|cuidador[a]?|caregiver|acompanante terapeutico|farmacia|odontolog[oa]|medico|healthcare|docente|maestro|maestra|profesor[a]?|teacher|tutor|education|ninera|babysitter|nanny)\b/;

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

export function detectCategory(title: string, body: string, allowed: Category[], categoryHint?: Category): Category | null {
  if (categoryHint) {
    if (!allowed.length || allowed.includes(categoryHint)) return categoryHint;
    return categoryHint;
  }
  const t = normalize(title);
  const b = normalize(body);
  let detected: Category;

  if (AI_TITLE.test(t) && AI_ROLE.test(t) && !AI_EXCLUDE.test(t)) detected = "ia";
  else if (BELLEZA.test(t)) detected = "belleza";
  else if (OFICIOS.test(t)) detected = "oficios";
  else if (ATENCION.test(t)) detected = "atencion";
  else if (LOGISTICA.test(t)) detected = "logistica";
  else if (ADMINISTRACION.test(t)) detected = "administracion";
  else if (MOBILE.test(t)) detected = "mobile";
  else if (DEVOPS.test(t)) detected = "devops";
  else if (DATA_TITLE.test(t)) detected = "datos";
  else if (FULLSTACK.test(t)) detected = "fullstack";
  else if (FRONTEND.test(t)) detected = "frontend";
  else if (BACKEND.test(t)) detected = "backend";
  else if (!AI_EXCLUDE.test(t) && new Set(b.match(AI_BODY) || []).size >= 2) detected = "ia";
  else if (BELLEZA.test(b)) detected = "belleza";
  else if (OFICIOS.test(b)) detected = "oficios";
  else if (ATENCION.test(b)) detected = "atencion";
  else if (LOGISTICA.test(b)) detected = "logistica";
  else if (ADMINISTRACION.test(b)) detected = "administracion";
  else detected = "otros";

  if (!allowed.length) return detected;
  if (allowed.includes(detected)) return detected;
  // If the title is generic ("Software Engineer") and matches user skills, use their preferred IT category.
  if (detected === "backend" && !/\b(back ?end|backend)\b/.test(t)) {
    const preferredIt = allowed.find(c => IT_CATEGORY_SET.has(c));
    if (preferredIt) return preferredIt;
  }
  if (detected === "otros" && allowed.includes("otros")) return "otros";
  return null;
}

export function categorize(title: string, description: string, profile: SearchProfile = DEFAULT_PROFILE, categoryHint?: Category): Category | null {
  const t = normalize(title);
  const tl = lowerText(title);
  const body = plain(description);
  const bl = lowerText(body);

  // Filter by configured seniority
  if ((profile.seniority === "senior" || profile.seniority === "lead") && JUNIOR.test(t)) return null;
  if (profile.seniority === "mid" && INTERN.test(t)) return null;

  // Filter by user-excluded keywords
  for (const ex of profile.excludeKeywords) {
    if (countSkill(tl, ex) > 0) return null;
  }

  const primary = expandSearchTerms(profile.primarySkills);
  if (primary.length > 0) {
    const titleHits = primary.filter(s => countSkill(tl, s) > 0);
    const bodyHits = primary.filter(s => countSkill(bl, s) > 0);
    if (!titleHits.length && !bodyHits.length) return null;
    // If the skill isn't in the title, require a recognizable role title unless "otros" is enabled.
    const recognizedTitle =
      BACKEND.test(t) ||
      FRONTEND.test(t) ||
      FULLSTACK.test(t) ||
      DATA_TITLE.test(t) ||
      DEVOPS.test(t) ||
      MOBILE.test(t) ||
      AI_TITLE.test(t) ||
      ATENCION.test(t) ||
      OFICIOS.test(t) ||
      BELLEZA.test(t) ||
      LOGISTICA.test(t) ||
      ADMINISTRACION.test(t);
    if (!titleHits.length && !recognizedTitle && !profile.categories.includes("otros")) {
      return null;
    }
  }

  return detectCategory(title, body, profile.categories, categoryHint);
}

export function searchArea(
  j: Pick<CandidateJob, "title" | "location" | "description" | "localHint">,
  profile: SearchProfile = DEFAULT_PROFILE
): Area | null {
  const loc = normalize(j.location);
  const title = normalize(j.title);
  const text = normalize(plain(j.description));
  const hybrid = HYBRID.test(loc) || HYBRID.test(title);
  const remote = !hybrid && (REMOTE_LOC.test(loc) || REMOTE_LOC.test(title) || (REMOTE_TEXT.test(text) && !HYBRID.test(text)));

  const { exact, related } = zoneTerms(profile.localCountry || "");
  if (exact && related.some(term => loc.includes(term) || title.includes(term))) return "Local";
  if (j.localHint && exact && !remote) return "Local";
  if (remote && profile.remote) return "Remoto";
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
  let category = categorize(j.title, j.description, profile, j.categoryHint);
  // If a local query source (Talent.com) already matched the user's search query and all categories are open (or "otros" is enabled),
  // keep the listing even when the posting uses different phrasing than the user's description.
  if (!category && j.localHint && profile.categories.includes("otros")) {
    const t = normalize(j.title);
    const tl = lowerText(j.title);
    const excluded = profile.excludeKeywords.some(ex => countSkill(tl, ex) > 0);
    const seniorityBlocked =
      ((profile.seniority === "senior" || profile.seniority === "lead") && JUNIOR.test(t)) ||
      (profile.seniority === "mid" && INTERN.test(t));
    if (!excluded && !seniorityBlocked) {
      category = detectCategory(j.title, plain(j.description), profile.categories, j.categoryHint) || "otros";
    }
  }
  if (!category) return null;
  const area = searchArea(j, profile);
  if (!area) return null;

  return scoreAndWarn(j, profile, category, area);
}

export function classifyManual(
  j: CandidateJob,
  profile: SearchProfile = DEFAULT_PROFILE
): { category: Category; pay: Pay; score: number; warnings: string[]; area: Area } {
  const category =
    detectCategory(j.title, plain(j.description), [], j.categoryHint) ||
    j.categoryHint ||
    "otros";
  const area =
    searchArea(j, { ...profile, remote: true, europe: true, latam: true, usCanada: true }) ||
    "Local";
  return scoreAndWarn(j, profile, category, area);
}

function scoreAndWarn(
  j: CandidateJob,
  profile: SearchProfile,
  category: Category,
  area: Area
): { category: Category; pay: Pay; score: number; warnings: string[]; area: Area } {

  const loc = normalize(j.location);
  const title = normalize(j.title);
  const body = plain(j.description);
  const allLower = lowerText(`${j.title} ${body}`);
  const titleLower = lowerText(j.title);
  const text = normalize(`${j.title} ${body}`);
  const pay = payOf(j);
  const warnings: string[] = [];

  let score =
    area === "Local" ? 60 :
    area === "Remoto" ? 50 :
    area === "Europa" || area === "Latinoamérica" ? 35 : 30;

  // Boost exact zone/city matches above broader province/country matches
  const { exact: exactZone } = zoneTerms(profile.localCountry || "");
  if (area === "Local" && exactZone) {
    if (loc.includes(exactZone) || title.includes(exactZone)) score += 20;
  }

  const primary = expandSearchTerms(profile.primarySkills);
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
      warnings.push("Remote possibly limited to US or Canada: confirm whether they hire from your country.");
      score -= 30;
    } else if ((EU_ONLY.test(text) || (!worldwide && EUROPE.test(loc))) && !profile.euWorkPermit) {
      warnings.push("Remote for Europe: may require EU residency or work permit.");
      score -= 20;
    } else if (worldwide) {
      score += 10;
    }
  }

  if (area === "Europa") {
    if (RELOCATION.test(text)) score += 10;
    else if (!profile.euWorkPermit) {
      warnings.push("On-site or hybrid in Europe without relocation mentioned: confirm visa or work permit.");
    }
  }

  if (area === "EE.UU. / Canadá" && !profile.usWorkPermit && !RELOCATION.test(text)) {
    warnings.push("On-site or hybrid in US/Canada without sponsorship mentioned.");
  }

  if (LOCAL_LANGUAGE.test(text)) {
    warnings.push("Requires a local language (German, French, Dutch, or other): confirm requirement.");
    score -= 15;
  }

  return { category, pay, score: Math.max(0, score), warnings, area };
}

export function identityKeys(j: CandidateJob): string[] {
  const urlKey = isManualUrl(j.url) ? j.url : canonicalUrl(j.url);
  const keys = [hash(`url:${urlKey}`), hash(`source:${j.source}:${j.sourceId}`)];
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
