"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowUpRight, Bell, BriefcaseBusiness, Check, ChevronRight, Clock3, Code,
  FileText, Globe, Heart, LayoutGrid, Loader2, LogOut, MapPin, Plus, Search,
  Send, Settings2, ShieldCheck, Sparkles, Sun, WandSparkles, X
} from "lucide-react";
import { initialDraft } from "@/lib/templates";
import { GUEST_DATA } from "@/lib/demo";
import {
  DEFAULT_LOCALE, formatDate, formatRegions, loadLocale, MESSAGES, saveLocale,
  translateWarning, type Locale, type Messages
} from "@/lib/i18n";
import {
  AREAS, CATEGORIES, CV_VARIANTS, SENIORITIES,
  type AiDraft, type Area, type Category, type DashboardData, type DeliveryInfo,
  type Draft, type Job, type SearchProfile, type Seniority, type Settings
} from "@/lib/types";

async function api<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown, fallbackError = "Could not complete the operation."): Promise<T> {
  const multipart = body instanceof FormData;
  const res = await fetch(`/api/${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: body && !multipart ? { "Content-Type": "application/json" } : {},
    body: body ? (multipart ? body : JSON.stringify(body)) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || fallbackError);
  return data;
}

type Tab = "ofertas" | "guardadas" | "historial" | "perfil";
const NAV_ITEMS: { id: Tab; icon: typeof Search }[] = [
  { id: "ofertas", icon: LayoutGrid },
  { id: "guardadas", icon: Heart },
  { id: "historial", icon: Send },
  { id: "perfil", icon: Settings2 }
];

const JOB_PRESETS: { label: Record<Locale, string>; headline: string; primarySkills: string[]; bonusSkills: string[]; categories: Category[] }[] = [
  { label: { en: "Customer Service / Sales", es: "Atención al público / Ventas" }, headline: "Customer Service & Sales Representative", primarySkills: ["Atención al público", "Customer Service", "Ventas", "Caja", "Recepción"], bonusSkills: ["POS", "POS / Caja", "English", "Hospitality"], categories: ["atencion", "administracion"] },
  { label: { en: "Beauty / Manicurist", es: "Estética / Manicurista" }, headline: "Manicurist & Beauty Specialist", primarySkills: ["Manicurista", "Manicura", "Nail Technician", "Peluquería", "Estética"], bonusSkills: ["Semipermanente", "Uñas esculpidas", "Pedicura", "Spa"], categories: ["belleza", "atencion"] },
  { label: { en: "Trades / Sweeper / Cleaning", es: "Oficios / Barrendero / Limpieza" }, headline: "Maintenance, Cleaning & Street Sweeper", primarySkills: ["Barrendero", "Limpieza", "Mantenimiento", "Cleaner", "Electricista"], bonusSkills: ["Maestranza", "Jardinería", "Plomería", "Seguridad"], categories: ["oficios", "logistica"] },
  { label: { en: "Logistics / Delivery", es: "Logística / Reparto" }, headline: "Driver & Logistics Operator", primarySkills: ["Chofer", "Repartidor", "Depósito", "Delivery", "Driver"], bonusSkills: ["Autoelevador", "Licencia profesional", "Inventario"], categories: ["logistica", "oficios"] },
  { label: { en: "Admin / Health / Education", es: "Admin / Salud / Educación" }, headline: "Administrative & Care Assistant", primarySkills: ["Administrativo", "Recepcionista", "Enfermería", "Docente", "Admin"], bonusSkills: ["Excel", "Facturación", "RRHH"], categories: ["administracion", "atencion"] },
  { label: { en: "React / Node / TS", es: "React / Node / TS" }, headline: "Full Stack TypeScript Engineer", primarySkills: ["TypeScript", "React", "Node.js"], bonusSkills: ["Next.js", "PostgreSQL", "AWS"], categories: ["fullstack", "frontend", "backend"] },
  { label: { en: ".NET / C# / SQL", es: ".NET / C# / SQL" }, headline: "Senior .NET Backend Engineer", primarySkills: [".NET", "C#", "SQL Server"], bonusSkills: ["Azure", "Fintech", "LLM"], categories: ["backend", "fullstack", "datos", "ia"] },
  { label: { en: "Python / AI / Data", es: "Python / IA / Datos" }, headline: "Python & AI Engineer", primarySkills: ["Python", "LLM", "FastAPI"], bonusSkills: ["PyTorch", "RAG", "Docker", "PostgreSQL"], categories: ["ia", "backend", "datos"] },
  { label: { en: "Java / Spring", es: "Java / Spring" }, headline: "Senior Java Backend Engineer", primarySkills: ["Java", "Spring", "Spring Boot"], bonusSkills: ["Kafka", "Kubernetes", "PostgreSQL"], categories: ["backend", "fullstack"] },
  { label: { en: "DevOps / Cloud", es: "DevOps / Cloud" }, headline: "DevOps / SRE Engineer", primarySkills: ["Kubernetes", "Terraform", "AWS"], bonusSkills: ["Docker", "CI/CD", "Linux", "Go"], categories: ["devops", "backend"] },
  { label: { en: "Mobile", es: "Mobile" }, headline: "Mobile Engineer", primarySkills: ["React Native", "Swift", "Kotlin"], bonusSkills: ["TypeScript", "Flutter", "GraphQL"], categories: ["mobile", "frontend"] }
];

const parseTags = (raw: string) =>
  [...new Set(raw.split(",").map(x => x.trim()).filter(Boolean))].slice(0, 25);

const GUEST_STORAGE_KEY = "openjobs_guest_profile_v1";
const GUEST_JOBS_STORAGE_KEY = "openjobs_guest_jobs_v1";
const GUEST_LOCAL_CLEARED_KEY = "openjobs_local_cleared_v1";

function detectLocalCountry(): string {
  if (typeof window === "undefined") return "";
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (/^America\/(Argentina|Buenos_Aires|Cordoba|Rosario|Mendoza|Catamarca|Jujuy|Tucuman|Salta)/i.test(tz)) return "Argentina";
    if (/^America\/Montevideo/i.test(tz)) return "Uruguay";
    if (/^America\/Santiago/i.test(tz)) return "Chile";
    if (/^America\/Lima/i.test(tz)) return "Peru";
    if (/^America\/Bogota/i.test(tz)) return "Colombia";
    if (/^America\/(Mexico_City|Monterrey|Tijuana|Cancun|Merida|Chihuahua)/i.test(tz)) return "Mexico";
    if (/^America\/(Sao_Paulo|Fortaleza|Recife|Bahia|Manaus|Belem)/i.test(tz)) return "Brazil";
    if (/^America\/Guayaquil/i.test(tz)) return "Ecuador";
    if (/^America\/Costa_Rica/i.test(tz)) return "Costa Rica";
    if (/^Europe\/(Madrid|Canary)/i.test(tz)) return "Spain";
    if (/^Europe\/London/i.test(tz)) return "United Kingdom";
    if (/^Europe\/Berlin/i.test(tz)) return "Germany";
    if (/^Europe\/Paris/i.test(tz)) return "France";
    if (/^Europe\/Rome/i.test(tz)) return "Italy";
    if (/^Europe\/Lisbon/i.test(tz)) return "Portugal";
    if (/^Europe\/Amsterdam/i.test(tz)) return "Netherlands";
    if (/^Europe\/Dublin/i.test(tz)) return "Ireland";
    if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Montreal)/i.test(tz)) return "Canada";
    if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Miami)/i.test(tz)) return "United States";
    if (/^Australia\//i.test(tz)) return "Australia";

    const lang = (navigator.language || "").toUpperCase();
    if (lang.endsWith("-AR")) return "Argentina";
    if (lang.endsWith("-ES")) return "Spain";
    if (lang.endsWith("-MX")) return "Mexico";
    if (lang.endsWith("-CL")) return "Chile";
    if (lang.endsWith("-UY")) return "Uruguay";
    if (lang.endsWith("-PE")) return "Peru";
    if (lang.endsWith("-CO")) return "Colombia";
    if (lang.endsWith("-BR")) return "Brazil";
    if (lang.endsWith("-US")) return "United States";
    if (lang.endsWith("-GB")) return "United Kingdom";
    if (lang.endsWith("-CA")) return "Canada";
    if (lang.endsWith("-DE")) return "Germany";
    if (lang.endsWith("-FR")) return "France";
  } catch {
    /* ignore */
  }
  return "Argentina";
}

function loadGuestData(): DashboardData {
  if (typeof window === "undefined") return GUEST_DATA;
  let settings = GUEST_DATA.settings;
  let jobs: Job[] = GUEST_DATA.jobs;
  let explicitlyCleared = false;
  try {
    explicitlyCleared = window.localStorage.getItem(GUEST_LOCAL_CLEARED_KEY) === "1";
  } catch {
    /* ignore */
  }
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Settings>;
      settings = { ...GUEST_DATA.settings, ...saved };
    }
  } catch {
    /* ignore */
  }
  if (!settings.localCountry.trim() && !explicitlyCleared) {
    settings = { ...settings, localCountry: detectLocalCountry() };
  }
  try {
    const rawJobs = window.localStorage.getItem(GUEST_JOBS_STORAGE_KEY);
    if (rawJobs) {
      const parsed = JSON.parse(rawJobs);
      if (Array.isArray(parsed)) jobs = parsed as Job[];
    }
  } catch {
    /* ignore */
  }
  return { ...GUEST_DATA, settings, jobs };
}

function saveGuestSettings(s: Settings) {
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore storage quota */
  }
}

function saveGuestJobs(jobs: Job[]) {
  try {
    window.localStorage.setItem(GUEST_JOBS_STORAGE_KEY, JSON.stringify(jobs.slice(0, 150)));
  } catch {
    /* ignore storage quota */
  }
}

function inferManualCategory(title: string, description: string, selected?: Category): Category {
  if (selected) return selected;
  const text = `${title} ${description}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(manicur|pedicur|nail|unas|peluquer|barber|estetic|cosmetolog|maquill|spa|masaj|depilacion|pestanas)\b/.test(text)) return "belleza";
  if (/\b(barrender|sweeper|limpieza|cleaner|cleaning|janitor|maestranza|mantenimiento|electricist|plomer|carpinter|pintor|albanil|mecanico|jardiner|soldador|vigilador|conserje|portero)\b/.test(text)) return "oficios";
  if (/\b(atencion al publico|atencion al cliente|customer service|call center|vendedor|ventas|sales|retail|cajer|cashier|recepcion|mostrador|meser|mozo|camarer|waiter|barista|cociner|chef|repositor|gastronomia)\b/.test(text)) return "atencion";
  if (/\b(chofer|driver|conductor|repartidor|delivery|courier|cadete|fletero|deposito|warehouse|operario|autoelevador|forklift|logistica)\b/.test(text)) return "logistica";
  if (/\b(administrativ|secretari|facturacion|contable|rrhh|enfermer|nurse|cuidador|farmacia|docente|maestr|profesor|teacher|ninera)\b/.test(text)) return "administracion";
  if (/\b(ai|llm|machine learning|deep learning)\b/.test(text)) return "ia";
  if (/\b(mobile|ios|android|flutter|react native)\b/.test(text)) return "mobile";
  if (/\b(devops|sre|kubernetes|terraform)\b/.test(text)) return "devops";
  if (/\b(sql|data engineer|data analyst|bi developer|dba)\b/.test(text)) return "datos";
  if (/\b(full ?stack|fullstack)\b/.test(text)) return "fullstack";
  if (/\b(front ?end|frontend|react|angular|vue)\b/.test(text)) return "frontend";
  if (/\b(back ?end|backend|software engineer|software developer|desarrollador|programador)\b/.test(text)) return "backend";
  return "otros";
}

function inferManualArea(location: string, localCountry = ""): Area {
  const loc = location.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(remote|remoto|remota|teletrabajo|anywhere|worldwide)\b/.test(loc) && !/\b(hybrid|hibrid)\b/.test(loc)) return "Remoto";
  const local = localCountry.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (local && loc.includes(local)) return "Local";
  if (/\b(europe|europa|spain|espana|madrid|barcelona|germany|berlin|uk|london|france|italy|portugal|netherlands)\b/.test(loc)) return "Europa";
  if (/\b(latam|argentina|buenos aires|cordoba|rosario|mendoza|mexico|colombia|chile|uruguay|peru|brazil|brasil)\b/.test(loc)) return "Latinoamérica";
  if (/\b(united states|usa|canada|new york|toronto)\b/.test(loc)) return "EE.UU. / Canadá";
  return "Local";
}

function normalizeClient(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const CLIENT_ZONE_ALIASES: [RegExp, string[]][] = [
  [/\b(caba|capital federal|ciudad autonoma de buenos aires|palermo|belgrano|recoleta|almagro|caballito|flores|microcentro|san telmo|puerto madero|villa urquiza|villa devoto|villa crespo|colegiales|nunez|retiro|balvanera|boedo|barracas|liniers|mataderos|saavedra|chacarita|once)\b/, ["caba", "capital federal", "ciudad autonoma de buenos aires", "buenos aires"]],
  [/\b(zona oeste|moron|ramos mejia|ituzaingo|merlo|castelar|haedo|san justo|la matanza|tres de febrero|caseros|hurlingham|moreno)\b/, ["zona oeste", "moron", "ramos mejia", "ituzaingo", "merlo", "castelar", "haedo", "san justo", "la matanza", "tres de febrero", "hurlingham", "moreno", "buenos aires"]],
  [/\b(zona norte|vicente lopez|san isidro|tigre|olivos|martinez|pilar|san fernando|escobar|san martin)\b/, ["zona norte", "vicente lopez", "san isidro", "tigre", "olivos", "martinez", "pilar", "san fernando", "escobar", "san martin", "buenos aires"]],
  [/\b(zona sur|quilmes|avellaneda|lanus|lomas de zamora|berazategui|florencio varela|almirante brown|banfield|temperley|ezeiza|bernal)\b/, ["zona sur", "quilmes", "avellaneda", "lanus", "lomas de zamora", "berazategui", "florencio varela", "almirante brown", "banfield", "temperley", "ezeiza", "bernal", "buenos aires"]]
];

function matchesLocalRegion(j: Job, localCountry: string): boolean {
  if (j.area === "Local") return true;
  const norm = normalizeClient(localCountry.trim());
  if (!norm) return false;
  const text = normalizeClient(`${j.location} ${j.title} ${j.description}`);
  if (text.includes(norm)) return true;
  for (const [pattern, aliases] of CLIENT_ZONE_ALIASES) {
    if (pattern.test(norm) && aliases.some(a => text.includes(a))) return true;
  }
  return false;
}

function matchesFilterQuery(j: Job, rawQuery: string, categoryLabel: string): boolean {
  const tokens = normalizeClient(rawQuery).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = normalizeClient(`${j.title} ${j.company} ${j.location} ${j.description} ${categoryLabel} ${j.source}`);
  return tokens.every(tok => haystack.includes(tok));
}

function isAtsJob(j: Job): boolean {
  return /^ATS\b/i.test(j.source);
}

function atsBadgeLabel(j: Job): string | null {
  const m = j.source.match(/^ATS\s*\(([^)]+)\)/i);
  return m ? `ATS · ${m[1]}` : isAtsJob(j) ? "ATS" : null;
}

const DEFAULT_ATS_PREVIEW = ["Vercel", "Stripe", "GitLab", "Cloudflare", "Figma", "Linear", "Supabase", "Notion"];

function inferManualPay(salary: string, description: string): Job["pay"] {
  const all = `${salary} ${description}`.toLowerCase();
  if (/\b(usd|eur|euros?|dolares|dollars?)\b|us\$|u\$s|€|\$\s?\d{2,3}\s?k\b/.test(all)) return "usd_eur";
  return salary.trim() ? "otra" : "sin_informar";
}

function LanguageSwitch({ locale, onChange, ariaLabel }: { locale: Locale; onChange: (next: Locale) => void; ariaLabel: string }) {
  return (
    <div className="lang-switch" role="group" aria-label={ariaLabel}>
      <button type="button" className={locale === "en" ? "active" : ""} aria-pressed={locale === "en"} onClick={() => onChange("en")}>
        EN
      </button>
      <button type="button" className={locale === "es" ? "active" : ""} aria-pressed={locale === "es"} onClick={() => onChange("es")}>
        ES
      </button>
    </div>
  );
}

export default function Dashboard() {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [data, setData] = useState<DashboardData | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("ofertas");
  const [category, setCategory] = useState<Category | "todas">("todas");
  const [zone, setZone] = useState<Area | "todas">("Local");
  const [query, setQuery] = useState("");
  const [hardOnly, setHardOnly] = useState(false);
  const [atsOnly, setAtsOnly] = useState(false);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Job | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [retry, setRetry] = useState<DeliveryInfo | null>(null);
  const [quickSkills, setQuickSkills] = useState("");
  const [quickLocal, setQuickLocal] = useState("");

  const t = MESSAGES[locale];

  useEffect(() => {
    setLocale(loadLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = MESSAGES[locale].docTitle;
  }, [locale]);

  function changeLocale(next: Locale) {
    setLocale(next);
    saveLocale(next);
  }

  async function refresh() {
    const result = await api<DashboardData>("dashboard", "GET", undefined, t.genericError);
    setData(result);
    setQuickSkills(result.settings.primarySkills.join(", "));
    setQuickLocal(result.settings.localCountry || "");
    setShowAuth(false);
    return result;
  }

  useEffect(() => {
    refresh()
      .then(d => {
        const id = new URLSearchParams(window.location.search).get("oferta");
        if (id) setSelected(d.jobs.find(j => j.id === id) || null);
      })
      .catch(() => {
        const guest = loadGuestData();
        setData(guest);
        setQuickSkills(guest.settings.primarySkills.join(", "));
        setQuickLocal(guest.settings.localCountry || "");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 9000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function runAuthenticatedSearch(overrideSettings?: Settings) {
    if (!data || data.demo) return;
    setBusy(true);
    try {
      const target = overrideSettings || data.settings;
      if (overrideSettings) {
        await api("settings", "PUT", { ...overrideSettings, alertConsent: false }, t.genericError);
      }
      const r = await api<{ state: string; added?: number; detail?: string }>("search", "POST", undefined, t.genericError);
      if (r.state !== "completed" && r.state !== "partial") {
        throw new Error(r.detail || t.toast.searchFailedFallback);
      }
      const updated = await refresh();
      setCategory("todas");
      setQuery("");
      setHardOnly(false);
      setAtsOnly(false);
      const localMatchCount = updated.jobs.filter(j => j.status !== "descartada" && matchesLocalRegion(j, target.localCountry)).length;
      if (localMatchCount > 0) setZone("Local");
      else if (updated.jobs.some(j => j.status !== "descartada")) setZone("todas");
      setToast(t.toast.searchDone);
    } catch (e) {
      setToast(e instanceof Error ? e.message : t.toast.searchError);
    } finally {
      setBusy(false);
    }
  }

  async function saveLocalRegion(rawPlace: string) {
    if (!data) return;
    const place = rawPlace.trim().slice(0, 80);
    setQuickLocal(place);
    try {
      if (place) window.localStorage.removeItem(GUEST_LOCAL_CLEARED_KEY);
      else window.localStorage.setItem(GUEST_LOCAL_CLEARED_KEY, "1");
    } catch {
      /* ignore */
    }
    const nextSettings: Settings = { ...data.settings, localCountry: place };
    if (data.demo) {
      saveGuestSettings(nextSettings);
      setData(prev => (prev ? { ...prev, settings: nextSettings } : prev));
      if (place) {
        await runGuestSearch(nextSettings);
      } else {
        setToast(t.toast.localCleared);
      }
      return;
    }
    if (place && data.ready.search) {
      await runAuthenticatedSearch(nextSettings);
      return;
    }
    await action(
      () => api("settings", "PUT", { ...nextSettings, alertConsent: false }, t.genericError),
      place ? t.toast.localSaved(place) : t.toast.localCleared
    );
  }

  async function runGuestSearch(overrideProfile?: Settings) {
    const current = overrideProfile || data?.settings || GUEST_DATA.settings;
    setCategory("todas");
    setQuery("");
    setHardOnly(false);
    setAtsOnly(false);
    const profile: SearchProfile = {
      primarySkills: current.primarySkills,
      bonusSkills: current.bonusSkills,
      excludeKeywords: current.excludeKeywords,
      categories: current.categories,
      seniority: current.seniority,
      remote: current.remote,
      europe: current.europe,
      latam: current.latam,
      usCanada: current.usCanada,
      localCountry: current.localCountry,
      euWorkPermit: current.euWorkPermit,
      usWorkPermit: current.usWorkPermit,
      atsBoards: current.atsBoards || []
    };
    setBusy(true);
    try {
      const r = await api<{ state: string; jobs: Job[]; found: number; sources: string[]; detail: string }>(
        "public/search",
        "POST",
        profile,
        t.genericError
      );
      const localMatchCount = r.jobs.filter(j => matchesLocalRegion(j, current.localCountry)).length;
      const shouldFallbackToAll = r.jobs.length > 0 && localMatchCount === 0;
      if (localMatchCount > 0) setZone("Local");
      else if (shouldFallbackToAll) setZone("todas");
      setData(prev => {
        if (!prev) return prev;
        const statusById = new Map(prev.jobs.map(j => [j.id, j.status]));
        const manualJobs = prev.jobs.filter(j => j.source === "Manual entry");
        const fetchedIds = new Set(r.jobs.map(j => j.id));
        const mergedJobs = [
          ...manualJobs.filter(j => !fetchedIds.has(j.id)),
          ...r.jobs.map(j => ({ ...j, status: statusById.get(j.id) || j.status }))
        ];
        saveGuestJobs(mergedJobs);
        return {
          ...prev,
          settings: current,
          jobs: mergedJobs,
          sources: r.sources.length ? r.sources : prev.sources,
          runs: [
            {
              id: String(Date.now()),
              started_at: new Date().toISOString(),
              finished_at: new Date().toISOString(),
              state: r.state,
              found: r.found,
              added: r.jobs.length,
              detail: r.detail
            },
            ...prev.runs
          ].slice(0, 12)
        };
      });
      setToast(
        !r.jobs.length
          ? t.toast.guestNone
          : shouldFallbackToAll
          ? t.toast.guestFoundFallbackAll(r.jobs.length, current.localCountry.trim())
          : t.toast.guestFound(r.jobs.length)
      );
    } catch (e) {
      setToast(e instanceof Error ? e.message : t.toast.searchError);
    } finally {
      setBusy(false);
    }
  }

  async function action(fn: () => Promise<unknown>, message: string) {
    if (data?.demo) {
      setToast(t.toast.needAccount);
      return;
    }
    setBusy(true);
    try {
      await fn();
      await refresh();
      setToast(message);
    } catch (e) {
      setToast(e instanceof Error ? e.message : t.toast.actionError);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="loading"><Sparkles size={32} /><p>{t.loading}</p></div>;
  if (showAuth || !data) {
    return (
      <AuthScreen
        locale={locale}
        t={t}
        onChangeLocale={changeLocale}
        onAuth={refresh}
        onGuest={() => {
          const guest = data || loadGuestData();
          setData(guest);
          setQuickSkills(guest.settings.primarySkills.join(", "));
          setQuickLocal(guest.settings.localCountry || "");
          setShowAuth(false);
        }}
      />
    );
  }

  const saved = data.jobs.filter(j => j.status === "guardada").length;
  const fresh = data.jobs.filter(j => j.status === "nueva").length;
  const sent = data.deliveries.filter(d => d.kind === "application" && d.state === "sent").length;
  const atsCount = data.jobs.filter(j => j.status !== "descartada" && isAtsJob(j)).length;
  const filtered = data.jobs.filter(
    j =>
      j.status !== "descartada" &&
      (tab !== "guardadas" || j.status === "guardada") &&
      (category === "todas" || j.category === category) &&
      (zone === "todas" || (zone === "Local" ? matchesLocalRegion(j, data.settings.localCountry) : j.area === zone)) &&
      (!hardOnly || j.pay === "usd_eur") &&
      (!atsOnly || isAtsJob(j)) &&
      matchesFilterQuery(j, query, t.categories[j.category])
  );
  const latest = data.runs[0];
  const firstName = data.settings.name.split(" ")[0] || t.pageHead.greetingFallback;
  const primaryTermRaw = data.settings.primarySkills[0] || "software developer";
  const primarySearchTerm = encodeURIComponent(primaryTermRaw);
  const localTermRaw = data.settings.localCountry.trim();
  const isGeneralProfile = data.settings.categories.some(c => ["atencion", "oficios", "belleza", "logistica", "administracion", "otros"].includes(c));
  const googleJobsQuery = encodeURIComponent([primaryTermRaw, localTermRaw || (isGeneralProfile ? "trabajo empleo" : "remote jobs")].filter(Boolean).join(" "));
  const computrabajoSlug = primaryTermRaw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "trabajo";
  const stackEyebrow = data.settings.primarySkills.length
    ? data.settings.primarySkills.slice(0, 5).join(" · ")
    : t.pageHead.defaultEyebrow;

  return (
    <div className="shell">
      <aside className="sidebar">
        <a href="/" className="brand">
          <span className="brand-icon"><Code size={21} /></span>open<span className="brand-light">jobs</span><span className="brand-dot">.</span>
        </a>
        <div className="workspace-label">{t.nav.workspace}</div>
        <nav aria-label={t.nav.ariaLabel}>
          {NAV_ITEMS.map(n => (
            <button key={n.id} className={`nav-item ${tab === n.id ? "active" : ""}`} onClick={() => setTab(n.id)}>
              <n.icon size={19} />
              {t.nav[n.id]}
              {n.id === "guardadas" && saved > 0 && <span className="nav-count">{saved}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="care-note">
            <ShieldCheck size={20} />
            <strong>{t.sidebar.careTitle}</strong>
            <p>{t.sidebar.careBody}</p>
          </div>
          <div className="user-row">
            <span className="avatar">{(firstName[0] || "U").toUpperCase()}</span>
            <div>
              <strong>{data.demo ? t.sidebar.guestMode : data.settings.name}</strong>
              <small>{data.settings.headline || t.sidebar.defaultHeadline}</small>
            </div>
            {data.demo ? (
              <button className="icon-button" aria-label={t.sidebar.signInOrUp} title={t.sidebar.signInOrUp} onClick={() => setShowAuth(true)}>
                <ChevronRight size={17} />
              </button>
            ) : (
              <button
                className="icon-button"
                aria-label={t.sidebar.logout}
                onClick={async () => {
                  await api("auth/logout", "POST", undefined, t.genericError);
                  const guest = loadGuestData();
                  setData(guest);
                  setQuickSkills(guest.settings.primarySkills.join(", "));
                  setQuickLocal(guest.settings.localCountry || "");
                }}
              >
                <LogOut size={17} />
              </button>
            )}
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <span>
            <span className="live-dot" />
            {data.settings.localCountry.trim()
              ? t.topbar.localFirst(data.settings.localCountry.trim())
              : data.settings.remote
              ? t.topbar.remoteFirst
              : t.topbar.customSearch}
          </span>
          <div className="topbar-right">
            <span className="topbar-place"><Globe size={14} /> {formatRegions(data.settings, locale)}</span>
            <LanguageSwitch locale={locale} onChange={changeLocale} ariaLabel={t.languageLabel} />
          </div>
        </header>

        {data.demo && (
          <div className="demo-banner">
            <Sparkles size={17} />
            <span><strong>{t.demoBanner.title}</strong> {t.demoBanner.body}</span>
            <button onClick={() => setShowAuth(true)}>{t.demoBanner.cta} <ChevronRight size={14} /></button>
          </div>
        )}

        <div className="page-head">
          <div>
            <p className="eyebrow"><Sun size={15} /> {stackEyebrow}</p>
            <h1>
              {tab === "perfil"
                ? t.pageHead.titleProfile
                : tab === "historial"
                ? t.pageHead.titleHistory
                : tab === "guardadas"
                ? t.pageHead.titleSaved
                : data.demo
                ? t.pageHead.titleGuest
                : t.pageHead.titleUser(firstName)}
            </h1>
            <p className="subtitle">
              {tab === "perfil"
                ? t.pageHead.subProfile
                : tab === "historial"
                ? t.pageHead.subHistory
                : t.pageHead.subDefault}
            </p>
          </div>
          {(tab === "ofertas" || tab === "guardadas") && (
            <div className="page-head-actions">
              <button className="button secondary" type="button" onClick={() => setShowImport(true)}>
                <Plus size={17} />
                {t.pageHead.addJobBtn}
              </button>
              <button
                className="button primary"
                disabled={busy || (!data.demo && !data.ready.search)}
                onClick={() => {
                  const skills = parseTags(quickSkills);
                  const next: Settings = {
                    ...data.settings,
                    primarySkills: skills,
                    categories: [...CATEGORIES],
                    localCountry: quickLocal.trim().slice(0, 80)
                  };
                  if (data.demo) {
                    saveGuestSettings(next);
                    runGuestSearch(next);
                  } else {
                    runAuthenticatedSearch(next);
                  }
                }}
              >
                {busy ? <Loader2 className="spin" size={17} /> : <Search size={17} />}
                {t.pageHead.searchNow}
              </button>
            </div>
          )}
        </div>

        {tab === "perfil" ? (
          <Profile
            data={data}
            busy={busy}
            locale={locale}
            t={t}
            onAction={action}
            onGuestSave={next => {
              saveGuestSettings(next);
              setData(prev => (prev ? { ...prev, settings: next } : prev));
              setQuickSkills(next.primarySkills.join(", "));
              setQuickLocal(next.localCountry || "");
              setToast(t.toast.guestProfileSaved);
            }}
          />
        ) : tab === "historial" ? (
          <History data={data} locale={locale} t={t} onRetry={setRetry} />
        ) : (
          <>
            {tab === "ofertas" && (
              <section className="quick-search-card" aria-label={t.quickSearch.ariaLabel}>
                <div className="quick-search-head">
                  <strong>{data.demo ? t.quickSearch.titleGuest : t.quickSearch.titleUser}</strong>
                  <small>{t.quickSearch.subtitle}</small>
                </div>
                <div className="preset-row">
                  {JOB_PRESETS.map(p => (
                    <button
                      key={p.label.en}
                      type="button"
                      disabled={busy || (!data.demo && !data.ready.search)}
                      onClick={() => {
                        const next: Settings = { ...data.settings, headline: p.headline, primarySkills: p.primarySkills, bonusSkills: p.bonusSkills, categories: p.categories, localCountry: quickLocal.trim().slice(0, 80) };
                        setQuickSkills(p.primarySkills.join(", "));
                        if (data.demo) {
                          saveGuestSettings(next);
                          setData(prev => (prev ? { ...prev, settings: next } : prev));
                          runGuestSearch(next);
                        } else {
                          runAuthenticatedSearch(next);
                        }
                      }}
                    >
                      {p.label[locale]}
                    </button>
                  ))}
                </div>
                <form
                  className="quick-search-row"
                  onSubmit={e => {
                    e.preventDefault();
                    const next: Settings = {
                      ...data.settings,
                      primarySkills: parseTags(quickSkills),
                      categories: [...CATEGORIES],
                      localCountry: quickLocal.trim().slice(0, 80)
                    };
                    if (data.demo) {
                      saveGuestSettings(next);
                      setData(prev => (prev ? { ...prev, settings: next } : prev));
                      runGuestSearch(next);
                    } else {
                      runAuthenticatedSearch(next);
                    }
                  }}
                >
                  <input
                    aria-label={t.quickSearch.skillsAria}
                    value={quickSkills}
                    onChange={e => setQuickSkills(e.target.value)}
                    placeholder={t.quickSearch.skillsPlaceholder}
                  />
                  <input
                    className="quick-local-input"
                    aria-label={t.quickSearch.localAria}
                    maxLength={80}
                    value={quickLocal}
                    onChange={e => setQuickLocal(e.target.value)}
                    placeholder={t.quickSearch.localPlaceholder}
                  />
                  <select
                    aria-label={t.quickSearch.seniorityAria}
                    value={data.settings.seniority}
                    onChange={e => {
                      const next: Settings = { ...data.settings, seniority: e.target.value as Seniority };
                      if (data.demo) saveGuestSettings(next);
                      setData(prev => (prev ? { ...prev, settings: next } : prev));
                    }}
                  >
                    {SENIORITIES.map(lvl => <option key={lvl} value={lvl}>{t.seniorities[lvl]}</option>)}
                  </select>
                  <button className="button primary" disabled={busy || (!data.demo && !data.ready.search)}>
                    {busy ? <Loader2 className="spin" size={16} /> : <Search size={16} />}
                    {t.quickSearch.submit}
                  </button>
                </form>
              </section>
            )}
            <section className="stats" aria-label={t.stats.ariaLabel}>
              <Stat icon={<BriefcaseBusiness size={21} />} value={fresh} label={t.stats.fresh} color="sage" />
              <Stat icon={<Heart size={21} />} value={saved} label={t.stats.saved} color="peach" />
              <Stat icon={<Send size={21} />} value={sent} label={t.stats.sent} color="lavender" />
            </section>

            <div className="content-grid">
              <section className="offers-section">
                <div className="section-title">
                  <div>
                    <h2>{tab === "guardadas" ? t.offers.titleSaved : t.offers.titleDefault}</h2>
                    <p>{t.offers.subtitle}</p>
                  </div>
                  <span className="result-count">{t.offers.count(filtered.length)}</span>
                </div>

                <div className="filter-tabs" role="group" aria-label={t.offers.categoryAria}>
                  <button className={category === "todas" ? "selected" : ""} onClick={() => setCategory("todas")}>{t.offers.allCategories}</button>
                  {[...new Set([...data.settings.categories, ...data.jobs.filter(j => j.status !== "descartada").map(j => j.category)])].map(c => (
                    <button key={c} className={category === c ? "selected" : ""} onClick={() => setCategory(c)}>
                      {t.categories[c]}
                    </button>
                  ))}
                </div>

                <div className="filter-row">
                  <label className="search-field">
                    <Search size={16} />
                    <input
                      aria-label={t.offers.searchAria}
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder={t.offers.searchPlaceholder}
                    />
                  </label>
                  <select aria-label={t.offers.regionAria} value={zone} onChange={e => setZone(e.target.value as Area | "todas")}>
                    <option value="Local">{t.offers.localOption(data.settings.localCountry.trim())}</option>
                    <option value="todas">{t.offers.allRegions}</option>
                    {AREAS.filter(a => a !== "Local").map(a => <option key={a} value={a}>{t.areas[a]}</option>)}
                  </select>
                </div>

                {zone === "Local" && (
                  <form
                    className="local-region-bar"
                    onSubmit={e => {
                      e.preventDefault();
                      saveLocalRegion(quickLocal);
                    }}
                  >
                    <MapPin size={14} />
                    <label htmlFor="local-region-input">{t.offers.localBarLabel}</label>
                    <input
                      id="local-region-input"
                      maxLength={80}
                      value={quickLocal}
                      onChange={e => setQuickLocal(e.target.value)}
                      placeholder={t.offers.localBarPlaceholder}
                    />
                    <button type="submit" className="button secondary" disabled={busy}>
                      {t.offers.localBarSave}
                    </button>
                  </form>
                )}

                <div className="filter-checks">
                  <label className="checkbox compact">
                    <input type="checkbox" checked={hardOnly} onChange={e => setHardOnly(e.target.checked)} />
                    {t.offers.hardCurrencyOnly}
                  </label>
                  <label className="checkbox compact">
                    <input type="checkbox" checked={atsOnly} onChange={e => setAtsOnly(e.target.checked)} />
                    {t.offers.atsOnly}
                  </label>
                </div>

                <div className="job-list">
                  {filtered.length ? (
                    filtered.map(j => (
                      <JobCard
                        key={j.id}
                        job={j}
                        locale={locale}
                        t={t}
                        onOpen={() => setSelected(j)}
                        disabled={busy}
                        onSave={() => {
                          if (data.demo) {
                            setData(prev => {
                              if (!prev) return prev;
                              const nextJobs = prev.jobs.map(x => x.id === j.id ? { ...x, status: x.status === "guardada" ? "nueva" as const : "guardada" as const } : x);
                              saveGuestJobs(nextJobs);
                              return { ...prev, jobs: nextJobs };
                            });
                            setToast(j.status === "guardada" ? t.toast.unsaved : t.toast.savedGuest);
                            return;
                          }
                          action(
                            () => api(`jobs/${j.id}`, "PATCH", { status: j.status === "guardada" ? "nueva" : "guardada" }, t.genericError),
                            j.status === "guardada" ? t.toast.unsaved : t.toast.saved
                          );
                        }}
                        onDiscard={() => {
                          if (data.demo) {
                            setData(prev => {
                              if (!prev) return prev;
                              const nextJobs = prev.jobs.map(x => x.id === j.id ? { ...x, status: "descartada" as const } : x);
                              saveGuestJobs(nextJobs);
                              return { ...prev, jobs: nextJobs };
                            });
                            setToast(t.toast.discarded);
                            return;
                          }
                          action(() => api(`jobs/${j.id}`, "PATCH", { status: "descartada" }, t.genericError), t.toast.discarded);
                        }}
                      />
                    ))
                  ) : (
                    <Empty
                      hasJobs={data.jobs.filter(j => j.status !== "descartada").length > 0}
                      demo={!!data.demo}
                      categories={data.settings.categories}
                      t={t}
                      onClearFilters={() => {
                        setCategory("todas");
                        setZone("todas");
                        setQuery("");
                        setHardOnly(false);
                        setAtsOnly(false);
                      }}
                    />
                  )}
                </div>

                <button className="add-offer" onClick={() => setShowImport(true)}>
                  <Plus size={16} /> {t.offers.addOffer}
                </button>
              </section>

              <aside className="right-rail">
                <div className="daily-card">
                  <div className="daily-top">
                    <span className="sun-icon"><Sun size={24} /></span>
                    <span className="mini-label">{t.rightRail.dailyLabel}</span>
                  </div>
                  <h2>{t.rightRail.dailyTitleLine1}<br />{t.rightRail.dailyTitleLine2}</h2>
                  <div className="schedule-time">{data.searchTime}<span>{t.rightRail.scheduleLabel}</span></div>
                  <p>{t.rightRail.sourcesPrefix} {data.sources.length ? data.sources.join(", ") : t.rightRail.sourcesNone}.</p>
                  <div className="daily-state">
                    <span className={`live-dot ${data.ready.search ? "" : "muted"}`} />
                    {data.ready.search ? t.rightRail.dailyEnabled : t.rightRail.dailyPending}
                  </div>
                  <small>{t.rightRail.dailyNote}</small>
                </div>

                <div className="rail-card">
                  <div className="rail-heading"><BriefcaseBusiness size={18} /><h3>{t.rightRail.atsTitle}</h3></div>
                  <p>{t.rightRail.atsSummary(atsCount, (data.settings.atsBoards || []).length)}</p>
                  <div className="ats-tags">
                    {[...(data.settings.atsBoards || []).slice(0, 4), ...DEFAULT_ATS_PREVIEW].slice(0, 8).map(item => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                  <button className="text-button" onClick={() => setTab("perfil")}>{t.rightRail.atsCta} <ChevronRight size={15} /></button>
                </div>

                <div className="rail-card">
                  <div className="rail-heading"><Bell size={18} /><h3>{t.rightRail.alertsTitle}</h3></div>
                  <p>
                    {data.settings.alertsEnabled && data.ready.mail
                      ? t.rightRail.alertsAuthorized(data.settings.email)
                      : t.rightRail.alertsHint}
                  </p>
                  <button className="text-button" onClick={() => setTab("perfil")}>{t.rightRail.alertsCta} <ChevronRight size={15} /></button>
                </div>

                <div className="rail-card sources">
                  <h3>{t.rightRail.exploreTitle}</h3>
                  <p>{t.rightRail.exploreBody}</p>
                  <SourceLink href={`https://www.google.com/search?q=${googleJobsQuery}&ibp=htl;jobs`}>{t.rightRail.googleJobs}</SourceLink>
                  {isGeneralProfile ? (
                    <>
                      <SourceLink href={`https://ar.computrabajo.com/trabajo-de-${computrabajoSlug}`}>{t.rightRail.computrabajo}</SourceLink>
                      <SourceLink href={`https://www.indeed.com/jobs?q=${primarySearchTerm}${localTermRaw ? `&l=${encodeURIComponent(localTermRaw)}` : ""}`}>{t.rightRail.indeedJobs}</SourceLink>
                      <SourceLink href={`https://www.linkedin.com/jobs/search/?keywords=${primarySearchTerm}${localTermRaw ? `&location=${encodeURIComponent(localTermRaw)}` : ""}`}>{t.rightRail.linkedinJobs}</SourceLink>
                    </>
                  ) : (
                    <>
                      <SourceLink href={`https://www.linkedin.com/jobs/search/?keywords=${primarySearchTerm}&f_WT=2`}>{t.rightRail.linkedinRemote}</SourceLink>
                      <SourceLink href="https://www.getonbrd.com/jobs">{t.rightRail.getOnBoard}</SourceLink>
                      <SourceLink href={`https://weworkremotely.com/remote-jobs/search?term=${primarySearchTerm}`}>{t.rightRail.weWorkRemotely}</SourceLink>
                    </>
                  )}
                </div>

                <div className="last-check">
                  <Clock3 size={14} />
                  <span>
                    {latest
                      ? t.rightRail.lastCheck(
                          formatDate(latest.started_at, locale),
                          latest.state === "completed" ? t.rightRail.runState.completed :
                          latest.state === "partial" ? t.rightRail.runState.partial :
                          latest.state === "running" ? t.rightRail.runState.running : t.rightRail.runState.failed
                        )
                      : t.rightRail.lastCheckNone}
                  </span>
                </div>
              </aside>
            </div>
          </>
        )}

        <footer>
          <Code size={14} />
          <span>{t.footer.left}</span>
          <span className="footer-right">{t.footer.right}</span>
        </footer>
      </main>

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button className="icon-button" onClick={() => setToast("")} aria-label={t.toast.closeAria}><X size={16} /></button>
        </div>
      )}

      {selected && (
        <DraftModal
          job={selected}
          data={data}
          locale={locale}
          t={t}
          onClose={() => setSelected(null)}
          onOpenAuth={() => { setSelected(null); setShowAuth(true); }}
          onDone={async () => {
            await refresh();
            setSelected(null);
            setToast(t.toast.applicationConfirmed);
          }}
          onError={setToast}
        />
      )}

      {showImport && (
        <ImportModal
          t={t}
          onClose={() => setShowImport(false)}
          onSave={async body => {
            if (data.demo) {
              const now = new Date().toISOString();
              const cat = inferManualCategory(body.title, body.description, body.category);
              const area = inferManualArea(body.location, data.settings.localCountry);
              const pay = inferManualPay(body.salary, body.description);
              const newJob: Job = {
                id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                source: "Manual entry",
                source_id: `manual-${Date.now()}`,
                url: body.url || "",
                title: body.title,
                company: body.company,
                location: body.location,
                description: body.description,
                salary: body.salary,
                category: cat,
                pay,
                score: area === "Remoto" ? 60 : 50,
                area,
                warnings: [],
                status: "nueva",
                first_seen: now,
                last_seen: now,
                published_at: now
              };
              setData(prev => {
                if (!prev) return prev;
                const nextJobs = [newJob, ...prev.jobs];
                saveGuestJobs(nextJobs);
                return { ...prev, jobs: nextJobs };
              });
              setShowImport(false);
              setToast(t.toast.guestImportDone);
              return;
            }
            await action(() => api("jobs/import", "POST", body, t.genericError), t.toast.importDone);
            setShowImport(false);
          }}
        />
      )}

      {retry && (
        <Modal title={t.retryModal.title} closeAria={t.modal.closeAria} onClose={() => setRetry(null)}>
          <div className="review-box">
            <p><strong>{t.retryModal.to}</strong> {retry.payload.to.join(", ")}</p>
            <p><strong>{t.retryModal.subject}</strong> {retry.payload.subject}</p>
            <pre>{retry.payload.text}</pre>
            {retry.payload.cvId && <a href={`/api/cvs/${retry.payload.cvId}`} target="_blank" rel="noreferrer">{t.retryModal.downloadCv}</a>}
          </div>
          <p className="help">{t.retryModal.help}</p>
          <button
            className="button primary"
            disabled={busy}
            onClick={() =>
              action(async () => {
                await api(`deliveries/${retry.id}/retry`, "POST", { consent: "RETRY THE SAME DELIVERY" }, t.genericError);
                setRetry(null);
              }, t.toast.retryConfirmed)
            }
          >
            {t.retryModal.confirmBtn}
          </button>
        </Modal>
      )}
    </div>
  );
}

function AuthScreen({
  locale,
  t,
  onChangeLocale,
  onAuth,
  onGuest
}: {
  locale: Locale;
  t: Messages;
  onChangeLocale: (next: Locale) => void;
  onAuth: () => Promise<unknown>;
  onGuest: () => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "register") {
        await api("auth/register", "POST", { name, email, password }, t.genericError);
      } else {
        await api("auth/login", "POST", { email, password }, t.genericError);
      }
      await onAuth();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.auth.authError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-illustration">
        <span className="login-sparkle"><Code size={36} /></span>
        <p className="eyebrow">{t.auth.eyebrow}</p>
        <h1>{t.auth.heroLine1} <br />{t.auth.heroLine2} <br /><em>{t.auth.heroEm}</em></h1>
        <p>{t.auth.heroBodyLine1} <br />{t.auth.heroBodyLine2}</p>
        <div className="login-tags">
          <span><Globe size={14} /> {t.auth.tagStack}</span>
          <span><ShieldCheck size={14} /> {t.auth.tagEncrypted}</span>
          <span><WandSparkles size={14} /> {t.auth.tagAi}</span>
        </div>
      </div>

      <section className="login-panel">
        <div className="auth-top">
          <div className="brand"><span className="brand-icon"><Code size={21} /></span>open<span className="brand-light">jobs</span><span className="brand-dot">.</span></div>
          <LanguageSwitch locale={locale} onChange={onChangeLocale} ariaLabel={t.languageLabel} />
        </div>
        <h2>{mode === "login" ? t.auth.loginTitle : t.auth.registerTitle}</h2>
        <p>{mode === "login" ? t.auth.loginSub : t.auth.registerSub}</p>

        <div className="auth-switch" role="tablist">
          <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>{t.auth.tabLogin}</button>
          <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>{t.auth.tabRegister}</button>
        </div>

        <form onSubmit={submit}>
          {mode === "register" && (
            <label>
              {t.auth.nameLabel}
              <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder={t.auth.namePlaceholder} />
            </label>
          )}
          <label>
            {t.auth.emailLabel}
            <input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder={t.auth.emailPlaceholder} />
          </label>
          <label>
            {t.auth.passwordLabel}
            <input
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              required
              minLength={mode === "register" ? 8 : 1}
              maxLength={256}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={mode === "register" ? t.auth.passwordPlaceholderNew : t.auth.passwordPlaceholderCurrent}
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary full" disabled={busy}>
            {busy ? <Loader2 className="spin" size={17} /> : <ChevronRight size={17} />}
            {mode === "login" ? t.auth.submitLogin : t.auth.submitRegister}
          </button>
        </form>

        <button type="button" className="text-button demo-link" onClick={onGuest}>
          {t.auth.guestCta} <ChevronRight size={15} />
        </button>
        <p className="help"><strong>{t.auth.privacyTitle}</strong> {t.auth.privacyBody}</p>
      </section>
    </main>
  );
}

function Stat({ icon, value, label, color }: { icon: ReactNode; value: number; label: string; color: string }) {
  return <div className="stat"><span className={`stat-icon ${color}`}>{icon}</span><div><strong>{value.toString().padStart(2, "0")}</strong><span>{label}</span></div></div>;
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={15} /></a>;
}

function Empty({ hasJobs, demo, categories, t, onClearFilters }: { hasJobs: boolean; demo: boolean; categories: Category[]; t: Messages; onClearFilters: () => void }) {
  return (
    <div className="empty">
      <div className="empty-art">
        <span className="empty-orbit orbit-one" />
        <span className="empty-orbit orbit-two" />
        <div className="empty-paper"><span /><span /><span /><Search size={30} /></div>
        <span className="empty-check"><Check size={19} /></span>
        <Sparkles className="empty-star" size={23} />
      </div>
      <p className="eyebrow">{t.offers.emptyEyebrow}</p>
      <h3>{hasJobs ? t.offers.emptyHasJobsTitle : t.offers.emptyNoJobsTitle}</h3>
      <p>
        {hasJobs
          ? t.offers.emptyHasJobsBody
          : demo
          ? t.offers.emptyGuestBody
          : t.offers.emptyUserBody}
      </p>
      {hasJobs && (
        <button type="button" className="button secondary" style={{ marginTop: 16 }} onClick={onClearFilters}>
          {t.offers.clearFilters}
        </button>
      )}
      <div className="empty-areas">{categories.map(c => <span key={c}>{t.categories[c]}</span>)}</div>
    </div>
  );
}

function JobCard({
  job: j,
  locale,
  t,
  onOpen,
  onSave,
  onDiscard,
  disabled
}: {
  job: Job;
  locale: Locale;
  t: Messages;
  onOpen: () => void;
  onSave: () => void;
  onDiscard: () => void;
  disabled: boolean;
}) {
  return (
    <article className="job-card">
      <div className="job-top">
        <span>
          <span className={`category-pill ${j.category}`}>{t.categories[j.category]}</span>
          <span className={`area-pill ${j.area}`}>{t.areas[j.area]}</span>
          {atsBadgeLabel(j) && <span className="ats-pill">{atsBadgeLabel(j)}</span>}
        </span>
        <span>
          <button className="icon-button" aria-label={t.jobCard.discardAria} disabled={disabled} onClick={onDiscard}><X size={17} /></button>
          <button
            className={`icon-button save-button ${j.status === "guardada" ? "saved" : ""}`}
            aria-label={j.status === "guardada" ? t.jobCard.unsaveAria : t.jobCard.saveAria}
            aria-pressed={j.status === "guardada"}
            disabled={disabled}
            onClick={onSave}
          >
            <Heart size={19} fill={j.status === "guardada" ? "currentColor" : "none"} />
          </button>
        </span>
      </div>
      <h3>{j.title}</h3>
      <p className="company">{j.company || t.jobCard.companyFallback}</p>
      <p className="location"><MapPin size={14} />{j.location}<span>{t.jobCard.score(j.score)}</span></p>
      <div className="salary-row">
        <strong>{j.salary || t.jobCard.salaryFallback}</strong>
        <span className={`pay-pill ${j.pay}`}>{t.payLabel[j.pay]}</span>
      </div>
      {j.warnings.length > 0 && <p className="job-warning">{translateWarning(j.warnings[0], locale)}</p>}
      <div className="job-bottom">
        <span>{j.source} · {formatDate(j.first_seen, locale)}</span>
        <button className="text-button" onClick={onOpen}>{t.jobCard.viewAndPrepare} <ArrowUpRight size={16} /></button>
      </div>
    </article>
  );
}

function Profile({
  data,
  busy,
  locale,
  t,
  onAction,
  onGuestSave
}: {
  data: DashboardData;
  busy: boolean;
  locale: Locale;
  t: Messages;
  onAction: (fn: () => Promise<unknown>, message: string) => Promise<void>;
  onGuestSave: (s: Settings) => void;
}) {
  const [s, setS] = useState<Settings>(data.settings);
  const [primaryText, setPrimaryText] = useState(data.settings.primarySkills.join(", "));
  const [bonusText, setBonusText] = useState(data.settings.bonusSkills.join(", "));
  const [excludeText, setExcludeText] = useState(data.settings.excludeKeywords.join(", "));
  const [atsText, setAtsText] = useState((data.settings.atsBoards || []).join(", "));
  const [consent, setConsent] = useState(false);

  function applyPreset(p: typeof JOB_PRESETS[number]) {
    setS(prev => ({ ...prev, headline: p.headline, primarySkills: p.primarySkills, bonusSkills: p.bonusSkills, categories: p.categories }));
    setPrimaryText(p.primarySkills.join(", "));
    setBonusText(p.bonusSkills.join(", "));
  }

  function toggleCategory(c: Category) {
    setS(prev => {
      const exists = prev.categories.includes(c);
      if (exists && prev.categories.length === 1) return prev;
      return { ...prev, categories: exists ? prev.categories.filter(x => x !== c) : [...prev.categories, c] };
    });
  }

  function saveProfile(e: FormEvent) {
    e.preventDefault();
    const nextSettings: Settings = {
      ...s,
      primarySkills: parseTags(primaryText),
      bonusSkills: parseTags(bonusText),
      excludeKeywords: parseTags(excludeText),
      atsBoards: parseTags(atsText).slice(0, 20)
    };
    if (data.demo) {
      onGuestSave(nextSettings);
      return;
    }
    onAction(() => api("settings", "PUT", { ...nextSettings, alertConsent: consent }, t.genericError), t.toast.profileSaved);
  }

  return (
    <div className="profile-grid">
      <section className="panel">
        <div className="section-title">
          <div>
            <h2>{t.profile.title}</h2>
            <p>{t.profile.subtitle}</p>
          </div>
          <span className="avatar">{(s.name[0] || "U").toUpperCase()}</span>
        </div>

        <p className="help"><strong>{t.profile.presetsTitle}</strong></p>
        <div className="preset-row">
          {JOB_PRESETS.map(p => (
            <button key={p.label.en} type="button" onClick={() => applyPreset(p)}>{p.label[locale]}</button>
          ))}
        </div>

        <form onSubmit={saveProfile}>
          <label>{t.profile.nameLabel}<input required maxLength={100} value={s.name} onChange={e => setS({ ...s, name: e.target.value })} /></label>
          <label>{t.profile.headlineLabel}<input maxLength={100} value={s.headline} placeholder={t.profile.headlinePlaceholder} onChange={e => setS({ ...s, headline: e.target.value })} /></label>
          <label>{t.profile.emailLabel}<input type="email" maxLength={254} value={s.email} placeholder={t.profile.emailPlaceholder} onChange={e => setS({ ...s, email: e.target.value })} /></label>
          <label>{t.profile.phoneLabel}<input maxLength={50} value={s.phone} onChange={e => setS({ ...s, phone: e.target.value })} /></label>
          <label>{t.profile.bioLabel}<textarea maxLength={600} rows={3} value={s.bio} placeholder={t.profile.bioPlaceholder} onChange={e => setS({ ...s, bio: e.target.value })} /></label>

          <label>
            {t.profile.primarySkillsLabel}
            <input value={primaryText} onChange={e => setPrimaryText(e.target.value)} placeholder={t.profile.primarySkillsPlaceholder} />
          </label>
          <label>
            {t.profile.bonusSkillsLabel}
            <input value={bonusText} onChange={e => setBonusText(e.target.value)} placeholder={t.profile.bonusSkillsPlaceholder} />
          </label>
          <label>
            {t.profile.excludeLabel}
            <input value={excludeText} onChange={e => setExcludeText(e.target.value)} placeholder={t.profile.excludePlaceholder} />
          </label>
          <label>
            {t.profile.atsBoardsLabel}
            <input value={atsText} onChange={e => setAtsText(e.target.value)} placeholder={t.profile.atsBoardsPlaceholder} />
          </label>
          <p className="help">{t.profile.atsBoardsHelp}</p>

          <label>
            {t.profile.seniorityLabel}
            <select value={s.seniority} onChange={e => setS({ ...s, seniority: e.target.value as Seniority })}>
              {SENIORITIES.map(lvl => <option key={lvl} value={lvl}>{t.seniorities[lvl]}</option>)}
            </select>
          </label>

          <p className="help"><strong>{t.profile.categoriesTitle}</strong></p>
          <div className="chip-grid">
            {CATEGORIES.map(c => (
              <button key={c} type="button" className={`chip-toggle ${s.categories.includes(c) ? "on" : ""}`} onClick={() => toggleCategory(c)}>
                {t.categories[c]}
              </button>
            ))}
          </div>

          <p className="help"><strong>{t.profile.regionsTitle}</strong></p>
          <label className="checkbox"><input type="checkbox" checked={s.remote} onChange={e => setS({ ...s, remote: e.target.checked })} />{t.profile.remoteCheck}</label>
          <label className="checkbox"><input type="checkbox" checked={s.europe} onChange={e => setS({ ...s, europe: e.target.checked })} />{t.profile.europeCheck}</label>
          <label className="checkbox"><input type="checkbox" checked={s.latam} onChange={e => setS({ ...s, latam: e.target.checked })} />{t.profile.latamCheck}</label>
          <label className="checkbox"><input type="checkbox" checked={s.usCanada} onChange={e => setS({ ...s, usCanada: e.target.checked })} />{t.profile.usCanadaCheck}</label>
          <label>{t.profile.localCountryLabel}<input maxLength={80} value={s.localCountry} placeholder={t.profile.localCountryPlaceholder} onChange={e => setS({ ...s, localCountry: e.target.value })} /></label>

          <p className="help"><strong>{t.profile.permitsTitle}</strong></p>
          <label className="checkbox"><input type="checkbox" checked={s.euWorkPermit} onChange={e => setS({ ...s, euWorkPermit: e.target.checked })} />{t.profile.euPermitCheck}</label>
          <label className="checkbox"><input type="checkbox" checked={s.usWorkPermit} onChange={e => setS({ ...s, usWorkPermit: e.target.checked })} />{t.profile.usPermitCheck}</label>

          <label className="checkbox"><input type="checkbox" checked={s.alertsEnabled} onChange={e => setS({ ...s, alertsEnabled: e.target.checked })} />{t.profile.alertsCheck}</label>
          {s.alertsEnabled && (
            <label className="checkbox consent">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
              {t.profile.alertsConsent}
            </label>
          )}

          <button className="button primary" disabled={busy}>{t.profile.saveBtn}</button>
        </form>
      </section>

      <section className="panel">
        <h2>{t.profile.cvsTitle}</h2>
        <p className="muted-text">{t.profile.cvsSubtitle}</p>
        {CV_VARIANTS.map(c => {
          const cv = data.cvs.find(x => x.category === c);
          return (
            <div className="cv-upload" key={c}>
              <span className={`stat-icon ${c === "general" ? "sage" : c === "especializado" ? "peach" : "lavender"}`}><FileText size={20} /></span>
              <div>
                <strong>{t.cvVariants[c]}</strong>
                <small>{cv ? cv.filename : t.profile.noFileYet}</small>
                {cv && <a href={`/api/cvs/${cv.id}`} target="_blank" rel="noreferrer">{t.profile.downloadAndReview}</a>}
              </div>
              <label className="button secondary upload-label">
                {cv ? t.profile.replaceFile : t.profile.uploadFile}
                <input
                  type="file"
                  accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"
                  disabled={busy}
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const form = new FormData();
                    form.set("category", c);
                    form.set("file", f);
                    onAction(() => api("cvs", "POST", form, t.genericError), t.toast.cvSaved);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          );
        })}
        <p className="help">{t.profile.cvHelp}</p>
        <div className="profile-note">
          <WandSparkles size={20} />
          <p>{t.profile.aiNote}</p>
        </div>
      </section>

      <section className="panel full-span">
        <h2>{t.profile.statusTitle}</h2>
        <div className="config-status">
          {([
            [t.profile.statusItems.database, data.ready.database],
            [t.profile.statusItems.source, data.ready.source],
            [t.profile.statusItems.search, data.ready.search],
            [t.profile.statusItems.ai, data.ready.ai],
            [t.profile.statusItems.mail, data.ready.mail],
            [t.profile.statusItems.cvKey, data.ready.cvKey]
          ] as const).map(([label, ok]) => (
            <span key={label}><i className={`live-dot ${ok ? "" : "muted"}`} />{label}: {ok ? t.profile.ready : t.profile.pending}</span>
          ))}
        </div>
        <p className="help">{t.profile.statusFooter(data.sources.join(", ") || t.profile.sourcesNone, data.user.email)}</p>
      </section>
    </div>
  );
}

function History({ data, locale, t, onRetry }: { data: DashboardData; locale: Locale; t: Messages; onRetry: (d: DeliveryInfo) => void }) {
  return (
    <div className="history-grid">
      <section className="panel">
        <h2>{t.history.deliveriesTitle}</h2>
        <p className="muted-text">{t.history.deliveriesSubtitle}</p>
        {!data.deliveries.length && <div className="simple-empty"><Send size={25} /><p>{t.history.deliveriesEmpty}</p></div>}
        {data.deliveries.map(d => (
          <article className="history-item" key={d.id}>
            <div>
              <span className={`status-badge ${d.state}`}>{d.state === "sent" ? t.history.stateSent : d.state === "uncertain" ? t.history.stateUncertain : t.history.stateRunning}</span>
              <small>{d.kind === "application" ? t.history.kindApplication : t.history.kindDigest} · {formatDate(d.created_at, locale)}</small>
            </div>
            <h3>{d.payload.subject}</h3>
            <p>{d.payload.to.join(", ")}</p>
            {d.last_error && <p className="form-error">{d.last_error}</p>}
            <details>
              <summary>{t.history.viewSentContent}</summary>
              <pre>{d.payload.text}</pre>
              {d.payload.cvId && <a href={`/api/cvs/${d.payload.cvId}`} target="_blank" rel="noreferrer">{t.history.downloadApprovedCv}</a>}
            </details>
            {d.state !== "sent" && <button className="text-button" onClick={() => onRetry(d)}>{t.history.reviewSafeRetry} <ChevronRight size={15} /></button>}
            <small className="help">{d.provider_id ? t.history.resendId(d.provider_id) : t.history.referenceId(d.id)}</small>
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>{t.history.runsTitle}</h2>
        {!data.runs.length && <div className="simple-empty"><Search size={25} /><p>{t.history.runsEmpty}</p></div>}
        {data.runs.map(r => (
          <article className="history-item" key={r.id}>
            <span className={`status-badge ${r.state}`}>{r.state === "completed" ? t.history.runStateCompleted : r.state === "partial" ? t.history.runStatePartial : r.state === "failed" ? t.history.runStateFailed : t.history.runStateRunning}</span>
            <h3>{formatDate(r.started_at, locale)}</h3>
            <p>{t.history.runsCounts(r.found, r.added)}</p>
            <p className="help">{r.detail || t.history.runsFallbackDetail}</p>
          </article>
        ))}
      </section>
    </div>
  );
}

function Modal({ title, closeAria, onClose, children }: { title: string; closeAria: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    const focused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const items = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]');
        if (!items?.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !dialog.current?.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", f);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", f);
      focused?.focus();
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop">
      <section ref={dialog} className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button autoFocus className="icon-button" onClick={onClose} aria-label={closeAria}><X size={21} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

function DraftModal({
  job,
  data,
  locale,
  t,
  onClose,
  onOpenAuth,
  onDone,
  onError
}: {
  job: Job;
  data: DashboardData;
  locale: Locale;
  t: Messages;
  onClose: () => void;
  onOpenAuth: () => void;
  onDone: () => Promise<void>;
  onError: (s: string) => void;
}) {
  const preferred =
    job.category === "ia" || job.category === "datos" || job.category === "devops"
      ? "especializado"
      : job.area === "Europa" || job.area === "EE.UU. / Canadá"
      ? "internacional"
      : "general";
  const hasExternalUrl = /^https:\/\//i.test(job.url);
  const currentCv = data.cvs.find(c => c.category === preferred) || data.cvs[0];
  const starting = initialDraft(job, data.settings);
  const [form, setForm] = useState({ revision: 0, recipient: "", contactSource: hasExternalUrl ? job.url : "", subject: starting.subject, body: starting.body, cvId: currentCv?.id || "" });
  const [preview, setPreview] = useState<Draft | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ai, setAi] = useState<AiDraft | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (data.demo) {
      setLoading(false);
      return;
    }
    let live = true;
    api<{ draft: Draft | null }>(`jobs/${job.id}/draft`, "GET", undefined, t.genericError)
      .then(({ draft: d }) => {
        if (d && live) setForm({ revision: d.revision, recipient: d.recipient, contactSource: d.contact_source, subject: d.subject, body: d.body, cvId: d.cv_id });
      })
      .catch(e => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => { live = false; };
  }, [job.id, data.demo, t.genericError]);

  const approved = data.deliveries.some(d => d.job_id === job.id && d.kind === "application");

  async function save(e: FormEvent) {
    e.preventDefault();
    if (data.demo) return;
    setBusy(true);
    setError("");
    try {
      const { draft } = await api<{ draft: Draft }>(`jobs/${job.id}/draft`, "PUT", form, t.genericError);
      setForm({ ...form, revision: draft.revision });
      setPreview(draft);
      setConsent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.draftModal.saveError);
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!preview || !consent) return;
    setBusy(true);
    setError("");
    try {
      await api(`drafts/${preview.id}/approve`, "POST", {
        revision: preview.revision,
        reviewToken: preview.reviewToken,
        consent: "APPROVE THIS APPLICATION",
        contactVerified: true
      }, t.genericError);
      await onDone();
    } catch (e) {
      const message = e instanceof Error ? e.message : t.draftModal.approveError;
      setError(message);
      onError(message);
    } finally {
      setBusy(false);
    }
  }

  async function writeWithAi() {
    if (data.demo || !form.cvId) return;
    setAiBusy(true);
    setError("");
    try {
      const r = await api<AiDraft>(`jobs/${job.id}/ai-draft`, "POST", { cvId: form.cvId, lang: locale }, t.genericError);
      setAi(r);
      setForm(f => ({ ...f, subject: r.subject, body: r.body }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.draftModal.aiError);
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <Modal title={preview ? t.draftModal.titlePreview : job.title} closeAria={t.modal.closeAria} onClose={onClose}>
      <div className="offer-meta">
        <span>{job.company || t.draftModal.companyFallback}</span>
        <span><MapPin size={14} />{job.location}</span>
        <span><Globe size={14} />{t.areas[job.area]}</span>
        {hasExternalUrl ? (
          <a href={job.url} target="_blank" rel="noopener noreferrer">{t.draftModal.viewPosting(job.source)} <ArrowUpRight size={15} /></a>
        ) : (
          <span>{t.draftModal.manualEntryBadge}</span>
        )}
      </div>
      {job.warnings.map(w => <p className="job-warning" key={w}>{translateWarning(w, locale)}</p>)}
      <p className="offer-description">{job.description}</p>

      {data.demo ? (
        <>
          <div className="profile-note">
            <Sparkles size={20} />
            <p>{t.draftModal.guestNote}</p>
          </div>
          <div className="modal-actions">
            {hasExternalUrl && (
              <a className="button primary" href={job.url} target="_blank" rel="noopener noreferrer">
                {t.draftModal.goToPosting(job.source)} <ArrowUpRight size={16} />
              </a>
            )}
            <button type="button" className={hasExternalUrl ? "button secondary" : "button primary"} onClick={onOpenAuth}>
              {t.draftModal.createOrSignIn}
            </button>
          </div>
        </>
      ) : approved ? (
        <div className="profile-note"><ShieldCheck size={20} /><p>{t.draftModal.alreadyApproved}</p></div>
      ) : loading ? (
        <p>{t.draftModal.loadingDraft}</p>
      ) : preview ? (
        <>
          <div className="review-box">
            <p><strong>{t.draftModal.to}</strong> {preview.recipient || t.draftModal.missingRecipient}</p>
            <p><strong>{t.draftModal.from}</strong> {preview.from || t.draftModal.missingSender}</p>
            <p><strong>{t.draftModal.replyTo}</strong> {preview.replyTo || t.draftModal.missingReplyTo}</p>
            <p><strong>{t.draftModal.subject}</strong> {preview.subject}</p>
            <pre>{preview.body}</pre>
            <p><FileText size={16} /> <a href={`/api/cvs/${preview.cv_id}`} target="_blank" rel="noreferrer">{preview.filename}</a></p>
            <small>{t.draftModal.cvVersion(preview.sha256.slice(0, 16), preview.revision)}</small>
          </div>
          <label className="checkbox consent">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            {t.draftModal.consentText}
          </label>
          {!data.ready.mail && <p className="form-error">{t.draftModal.mailDisabled}</p>}
          <div className="modal-actions">
            <button className="button secondary" disabled={busy} onClick={() => { setPreview(null); setConsent(false); }}>{t.draftModal.backToEdit}</button>
            <button
              className="button primary"
              disabled={!consent || busy || !preview.recipient || !preview.contact_source || !data.ready.mail || !data.settings.email}
              onClick={approve}
            >
              {busy ? <Loader2 className="spin" size={17} /> : <Send size={17} />}
              {t.draftModal.approveAndSend}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          <p className="help">{t.draftModal.portalHint}</p>
          {!currentCv && <p className="form-error">{t.draftModal.uploadCvFirst}</p>}
          <label>
            {t.draftModal.cvSelectLabel}
            <select required value={form.cvId} onChange={e => setForm({ ...form, cvId: e.target.value })}>
              <option value="">{t.draftModal.cvSelectPlaceholder}</option>
              {data.cvs.map(c => <option key={c.id} value={c.id}>{t.cvVariants[c.category]} · {c.filename}</option>)}
            </select>
          </label>
          <div className="ai-box">
            <div className="ai-head">
              <p>{data.ready.ai ? t.draftModal.aiReadyHint : t.draftModal.aiMissingKeyHint}</p>
              <button type="button" className="button secondary" disabled={aiBusy || !data.ready.ai || !form.cvId || !!data.demo} onClick={writeWithAi}>
                {aiBusy ? <Loader2 className="spin" size={17} /> : <WandSparkles size={17} />}
                {ai ? t.draftModal.aiRewrite : t.draftModal.aiWrite}
              </button>
            </div>
            {ai && (
              <div className="ai-result">
                <strong>{t.draftModal.aiFitLabel}</strong> {ai.fit}
                {ai.gaps.length > 0 && (
                  <>
                    <br />
                    <strong>{t.draftModal.aiGapsLabel}</strong>
                    <ul>{ai.gaps.map(g => <li key={g}>{g}</li>)}</ul>
                  </>
                )}
              </div>
            )}
          </div>
          <label>{t.draftModal.recipientLabel}<input type="email" value={form.recipient} onChange={e => setForm({ ...form, recipient: e.target.value })} placeholder={t.draftModal.recipientPlaceholder} /></label>
          <label>{t.draftModal.contactSourceLabel}<input type="url" value={form.contactSource} onChange={e => setForm({ ...form, contactSource: e.target.value })} /></label>
          <label>{t.draftModal.subjectLabel}<input required maxLength={250} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} /></label>
          <label>{t.draftModal.bodyLabel}<textarea required rows={12} minLength={20} maxLength={12000} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} /></label>
          <div className="modal-actions">
            <button className="button primary" disabled={busy || !currentCv || !!data.demo}>{busy ? <Loader2 className="spin" size={17} /> : <FileText size={17} />}{t.draftModal.saveAndPreview}</button>
            <small>{t.draftModal.notSentYet}</small>
          </div>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </Modal>
  );
}

interface ImportPayload {
  url: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  category?: Category;
  description: string;
  sourceConsent: boolean;
}

function ImportModal({ t, onClose, onSave }: { t: Messages; onClose: () => void; onSave: (data: ImportPayload) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const rawUrl = String(f.get("url") || "").trim();
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== "https:") throw new Error("https");
      } catch {
        setError(t.importModal.invalidUrl);
        return;
      }
    }
    const rawCat = String(f.get("category") || "").trim();
    setError("");
    setBusy(true);
    try {
      await onSave({
        url: rawUrl,
        title: String(f.get("title") || "").trim(),
        company: String(f.get("company") || "").trim(),
        location: String(f.get("location") || "").trim(),
        salary: String(f.get("salary") || "").trim(),
        category: rawCat ? (rawCat as Category) : undefined,
        description: String(f.get("description") || "").trim(),
        sourceConsent: f.get("sourceConsent") === "on"
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t.importModal.title} closeAria={t.modal.closeAria} onClose={onClose}>
      <p className="help">{t.importModal.helpBase}</p>
      <form onSubmit={submit}>
        <label>
          {t.importModal.categoryLabel}
          <select name="category" defaultValue="">
            <option value="">{t.importModal.categoryAuto}</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{t.categories[c]}</option>)}
          </select>
        </label>
        <label>{t.importModal.titleLabel}<input name="title" required maxLength={250} placeholder={t.importModal.titlePlaceholder} /></label>
        <label>{t.importModal.companyLabel}<input name="company" maxLength={160} /></label>
        <label>{t.importModal.locationLabel}<input name="location" required placeholder={t.importModal.locationPlaceholder} /></label>
        <label>{t.importModal.salaryLabel}<input name="salary" maxLength={150} /></label>
        <label>{t.importModal.urlLabel}<input name="url" type="url" placeholder={t.importModal.urlPlaceholder} /></label>
        <label>{t.importModal.descriptionLabel}<textarea name="description" required minLength={10} maxLength={10000} rows={5} placeholder={t.importModal.descriptionPlaceholder} /></label>
        <label className="checkbox"><input type="checkbox" name="sourceConsent" required />{t.importModal.consentText}</label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}><Plus size={17} />{t.importModal.submitBtn}</button>
      </form>
    </Modal>
  );
}
