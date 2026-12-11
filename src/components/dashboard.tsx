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
  AREAS, CATEGORIES, CATEGORY_NAMES, CV_VARIANT_NAMES, CV_VARIANTS,
  SENIORITIES, SENIORITY_NAMES,
  type AiDraft, type Area, type Category, type DashboardData, type DeliveryInfo,
  type Draft, type Job, type SearchProfile, type Seniority, type Settings
} from "@/lib/types";

async function api<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const multipart = body instanceof FormData;
  const res = await fetch(`/api/${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: body && !multipart ? { "Content-Type": "application/json" } : {},
    body: body ? (multipart ? body : JSON.stringify(body)) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "No se pudo completar la operación.");
  return data;
}

const date = (s: string) =>
  new Date(s).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const PAY_LABEL = {
  usd_eur: "Paga en USD/EUR",
  otra: "Sueldo publicado",
  sin_informar: "Sueldo sin informar"
} as const;

type Tab = "ofertas" | "guardadas" | "historial" | "perfil";
const NAV: { id: Tab; label: string; icon: typeof Search }[] = [
  { id: "ofertas", label: "Oportunidades", icon: LayoutGrid },
  { id: "guardadas", label: "Guardadas", icon: Heart },
  { id: "historial", label: "Postulaciones", icon: Send },
  { id: "perfil", label: "Perfil y CV", icon: Settings2 }
];

const STACK_PRESETS: { label: string; headline: string; primarySkills: string[]; bonusSkills: string[]; categories: Category[] }[] = [
  { label: "React / Node / TS", headline: "Full Stack TypeScript Engineer", primarySkills: ["TypeScript", "React", "Node.js"], bonusSkills: ["Next.js", "PostgreSQL", "AWS"], categories: ["fullstack", "frontend", "backend"] },
  { label: ".NET / C# / SQL", headline: "Senior .NET Backend Engineer", primarySkills: [".NET", "C#", "SQL Server"], bonusSkills: ["Azure", "Fintech", "LLM"], categories: ["backend", "fullstack", "datos", "ia"] },
  { label: "Python / IA / Data", headline: "Python & AI Engineer", primarySkills: ["Python", "LLM", "FastAPI"], bonusSkills: ["PyTorch", "RAG", "Docker", "PostgreSQL"], categories: ["ia", "backend", "datos"] },
  { label: "Java / Spring", headline: "Senior Java Backend Engineer", primarySkills: ["Java", "Spring", "Spring Boot"], bonusSkills: ["Kafka", "Kubernetes", "PostgreSQL"], categories: ["backend", "fullstack"] },
  { label: "DevOps / Cloud", headline: "DevOps / SRE Engineer", primarySkills: ["Kubernetes", "Terraform", "AWS"], bonusSkills: ["Docker", "CI/CD", "Linux", "Go"], categories: ["devops", "backend"] },
  { label: "Mobile", headline: "Mobile Engineer", primarySkills: ["React Native", "Swift", "Kotlin"], bonusSkills: ["TypeScript", "Flutter", "GraphQL"], categories: ["mobile", "frontend"] }
];

const regionsLabel = (s: Settings) =>
  [
    s.remote && "Remoto",
    s.localCountry.trim() && s.localCountry.trim(),
    s.europe && "Europa",
    s.latam && "LATAM",
    s.usCanada && "EE.UU. / Canadá"
  ].filter(Boolean).join(" + ") || "Sin regiones";

const parseTags = (raw: string) =>
  [...new Set(raw.split(",").map(x => x.trim()).filter(Boolean))].slice(0, 25);

const GUEST_STORAGE_KEY = "openjobs_guest_profile_v1";

function loadGuestData(): DashboardData {
  if (typeof window === "undefined") return GUEST_DATA;
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return GUEST_DATA;
    const saved = JSON.parse(raw) as Partial<Settings>;
    return { ...GUEST_DATA, settings: { ...GUEST_DATA.settings, ...saved } };
  } catch {
    return GUEST_DATA;
  }
}

function saveGuestSettings(s: Settings) {
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore storage quota */
  }
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("ofertas");
  const [category, setCategory] = useState<Category | "todas">("todas");
  const [zone, setZone] = useState<Area | "todas">("todas");
  const [query, setQuery] = useState("");
  const [hardOnly, setHardOnly] = useState(false);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Job | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [retry, setRetry] = useState<DeliveryInfo | null>(null);
  const [quickSkills, setQuickSkills] = useState("");

  async function refresh() {
    const result = await api<DashboardData>("dashboard");
    setData(result);
    setQuickSkills(result.settings.primarySkills.join(", "));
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
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 9000);
    return () => clearTimeout(t);
  }, [toast]);

  async function runGuestSearch(overrideProfile?: Settings) {
    const current = overrideProfile || data?.settings || GUEST_DATA.settings;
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
      usWorkPermit: current.usWorkPermit
    };
    setBusy(true);
    try {
      const r = await api<{ state: string; jobs: Job[]; found: number; sources: string[]; detail: string }>(
        "public/search",
        "POST",
        profile
      );
      setData(prev => {
        if (!prev) return prev;
        const statusById = new Map(prev.jobs.map(j => [j.id, j.status]));
        const mergedJobs = r.jobs.map(j => ({ ...j, status: statusById.get(j.id) || j.status }));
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
      setToast(r.jobs.length ? `Encontramos ${r.jobs.length} ofertas compatibles con tu stack.` : "No hubo ofertas compatibles. Probá con otras tecnologías o regiones.");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "No se pudo completar la búsqueda.");
    } finally {
      setBusy(false);
    }
  }

  async function action(fn: () => Promise<unknown>, message: string) {
    if (data?.demo) {
      setToast("Creá una cuenta o ingresá para guardar CVs, borradores y envíos en tu cuenta.");
      return;
    }
    setBusy(true);
    try {
      await fn();
      await refresh();
      setToast(message);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "No se pudo completar.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="loading"><Sparkles size={32} /><p>Preparando tus oportunidades…</p></div>;
  if (showAuth || !data) {
    return (
      <AuthScreen
        onAuth={refresh}
        onGuest={() => {
          const guest = data || loadGuestData();
          setData(guest);
          setQuickSkills(guest.settings.primarySkills.join(", "));
          setShowAuth(false);
        }}
      />
    );
  }

  const saved = data.jobs.filter(j => j.status === "guardada").length;
  const fresh = data.jobs.filter(j => j.status === "nueva").length;
  const sent = data.deliveries.filter(d => d.kind === "application" && d.state === "sent").length;
  const filtered = data.jobs.filter(
    j =>
      j.status !== "descartada" &&
      (tab !== "guardadas" || j.status === "guardada") &&
      (category === "todas" || j.category === category) &&
      (zone === "todas" || j.area === zone) &&
      (!hardOnly || j.pay === "usd_eur") &&
      `${j.title} ${j.company} ${j.location}`.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es"))
  );
  const latest = data.runs[0];
  const firstName = data.settings.name.split(" ")[0] || "Hola";
  const primarySearchTerm = encodeURIComponent(data.settings.primarySkills[0] || "software developer");
  const stackEyebrow = data.settings.primarySkills.length
    ? data.settings.primarySkills.slice(0, 5).join(" · ")
    : "PERFIL IT CONFIGURABLE";

  return (
    <div className="shell">
      <aside className="sidebar">
        <a href="/" className="brand">
          <span className="brand-icon"><Code size={21} /></span>open<span className="brand-light">jobs</span><span className="brand-dot">.</span>
        </a>
        <div className="workspace-label">TU ESPACIO IT</div>
        <nav aria-label="Principal">
          {NAV.map(n => (
            <button key={n.id} className={`nav-item ${tab === n.id ? "active" : ""}`} onClick={() => setTab(n.id)}>
              <n.icon size={19} />
              {n.label}
              {n.id === "guardadas" && saved > 0 && <span className="nav-count">{saved}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="care-note">
            <ShieldCheck size={20} />
            <strong>Datos cifrados por usuario.</strong>
            <p>Tu perfil, email, CVs y borradores se guardan cifrados (AES-256-GCM); nadie puede verlos en texto plano y nada se envía sin tu aprobación.</p>
          </div>
          <div className="user-row">
            <span className="avatar">{(firstName[0] || "U").toUpperCase()}</span>
            <div>
              <strong>{data.demo ? "Modo sin registro" : data.settings.name}</strong>
              <small>{data.settings.headline || "Perfil IT"}</small>
            </div>
            {data.demo ? (
              <button className="icon-button" aria-label="Ingresar o crear cuenta" title="Ingresar o crear cuenta" onClick={() => setShowAuth(true)}>
                <ChevronRight size={17} />
              </button>
            ) : (
              <button
                className="icon-button"
                aria-label="Cerrar sesión"
                onClick={async () => {
                  await api("auth/logout", "POST");
                  const guest = loadGuestData();
                  setData(guest);
                  setQuickSkills(guest.settings.primarySkills.join(", "));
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
          <span><span className="live-dot" />{data.settings.remote ? "Remoto primero" : "Búsqueda personalizada"}</span>
          <span className="topbar-place"><Globe size={14} /> {regionsLabel(data.settings)}</span>
        </header>

        {data.demo && (
          <div className="demo-banner">
            <Sparkles size={17} />
            <span><strong>Búsqueda libre sin registro.</strong> Elegí tu stack y buscá ofertas reales ahora mismo. Si creás una cuenta, todos tus datos, CVs y borradores se guardan cifrados por usuario (AES-256-GCM) para que nadie pueda verlos.</span>
            <button onClick={() => setShowAuth(true)}>Ingresar / Crear cuenta <ChevronRight size={14} /></button>
          </div>
        )}

        <div className="page-head">
          <div>
            <p className="eyebrow"><Sun size={15} /> {stackEyebrow}</p>
            <h1>
              {tab === "perfil"
                ? "Perfil IT, stack y CV."
                : tab === "historial"
                ? "Postulaciones y búsquedas."
                : tab === "guardadas"
                ? "Las que te interesaron."
                : data.demo
                ? "Buscá tu próximo proyecto IT."
                : `Tu próximo proyecto, ${firstName}.`}
            </h1>
            <p className="subtitle">
              {tab === "perfil"
                ? "Configurá tus tecnologías, seniority, regiones y CV."
                : tab === "historial"
                ? "Revisá tus envíos y el estado de las búsquedas."
                : "Ordenadas automáticamente según tu stack, seniority y regiones."}
            </p>
          </div>
          {(tab === "ofertas" || tab === "guardadas") && (
            <button
              className="button primary"
              disabled={busy || (!data.demo && !data.ready.search)}
              onClick={() => {
                if (data.demo) {
                  const skills = parseTags(quickSkills);
                  const next = { ...data.settings, primarySkills: skills };
                  saveGuestSettings(next);
                  runGuestSearch(next);
                } else {
                  action(async () => {
                    const r = await api<{ state: string; added?: number; detail?: string }>("search", "POST");
                    if (r.state !== "completed") throw new Error(r.detail || "La búsqueda no se completó. Revisá el historial.");
                  }, "Búsqueda terminada. Las nuevas oportunidades ya están en el panel.");
                }
              }}
            >
              {busy ? <Loader2 className="spin" size={17} /> : <Search size={17} />}
              Buscar ahora
            </button>
          )}
        </div>

        {tab === "perfil" ? (
          <Profile
            data={data}
            busy={busy}
            onAction={action}
            onGuestSave={next => {
              saveGuestSettings(next);
              setData(prev => (prev ? { ...prev, settings: next } : prev));
              setQuickSkills(next.primarySkills.join(", "));
              setToast("Perfil guardado en este navegador. Ya podés buscar ofertas.");
            }}
          />
        ) : tab === "historial" ? (
          <History data={data} onRetry={setRetry} />
        ) : (
          <>
            {data.demo && tab === "ofertas" && (
              <section className="quick-search-card" aria-label="Búsqueda rápida por stack">
                <div className="quick-search-head">
                  <strong>Elegí tu stack y buscá sin registrarte</strong>
                  <small>Consulta en vivo en Jobicy, Remotive y Arbeitnow</small>
                </div>
                <div className="preset-row">
                  {STACK_PRESETS.map(p => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const next: Settings = { ...data.settings, headline: p.headline, primarySkills: p.primarySkills, bonusSkills: p.bonusSkills, categories: p.categories };
                        saveGuestSettings(next);
                        setData(prev => (prev ? { ...prev, settings: next } : prev));
                        setQuickSkills(p.primarySkills.join(", "));
                        runGuestSearch(next);
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <form
                  className="quick-search-row"
                  onSubmit={e => {
                    e.preventDefault();
                    const next: Settings = { ...data.settings, primarySkills: parseTags(quickSkills) };
                    saveGuestSettings(next);
                    setData(prev => (prev ? { ...prev, settings: next } : prev));
                    runGuestSearch(next);
                  }}
                >
                  <input
                    aria-label="Tecnologías principales"
                    value={quickSkills}
                    onChange={e => setQuickSkills(e.target.value)}
                    placeholder="Ej. TypeScript, React, Node.js (o Python, .NET, Java...)"
                  />
                  <select
                    aria-label="Seniority"
                    value={data.settings.seniority}
                    onChange={e => {
                      const next: Settings = { ...data.settings, seniority: e.target.value as Seniority };
                      saveGuestSettings(next);
                      setData(prev => (prev ? { ...prev, settings: next } : prev));
                    }}
                  >
                    {SENIORITIES.map(lvl => <option key={lvl} value={lvl}>{SENIORITY_NAMES[lvl]}</option>)}
                  </select>
                  <button className="button primary" disabled={busy}>
                    {busy ? <Loader2 className="spin" size={16} /> : <Search size={16} />}
                    Buscar trabajos
                  </button>
                </form>
              </section>
            )}
            <section className="stats" aria-label="Resumen">
              <Stat icon={<BriefcaseBusiness size={21} />} value={fresh} label="oportunidades nuevas" color="sage" />
              <Stat icon={<Heart size={21} />} value={saved} label="guardadas para después" color="peach" />
              <Stat icon={<Send size={21} />} value={sent} label="postulaciones enviadas" color="lavender" />
            </section>

            <div className="content-grid">
              <section className="offers-section">
                <div className="section-title">
                  <div>
                    <h2>{tab === "guardadas" ? "Tu selección" : "Oportunidades para vos"}</h2>
                    <p>Ordenadas por modalidad, stack y moneda de pago.</p>
                  </div>
                  <span className="result-count">{filtered.length} {filtered.length === 1 ? "oferta" : "ofertas"}</span>
                </div>

                <div className="filter-tabs" role="group" aria-label="Categoría">
                  <button className={category === "todas" ? "selected" : ""} onClick={() => setCategory("todas")}>Todas</button>
                  {data.settings.categories.map(c => (
                    <button key={c} className={category === c ? "selected" : ""} onClick={() => setCategory(c)}>
                      {CATEGORY_NAMES[c]}
                    </button>
                  ))}
                </div>

                <div className="filter-row">
                  <label className="search-field">
                    <Search size={16} />
                    <input
                      aria-label="Buscar en ofertas"
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Puesto, empresa o ubicación"
                    />
                  </label>
                  <select aria-label="Filtrar por región" value={zone} onChange={e => setZone(e.target.value as Area | "todas")}>
                    <option value="todas">Todas las regiones</option>
                    {AREAS.map(a => <option key={a}>{a}</option>)}
                  </select>
                </div>

                <label className="checkbox compact">
                  <input type="checkbox" checked={hardOnly} onChange={e => setHardOnly(e.target.checked)} />
                  Sólo ofertas que indican pago en USD o EUR
                </label>

                <div className="job-list">
                  {filtered.length ? (
                    filtered.map(j => (
                      <JobCard
                        key={j.id}
                        job={j}
                        onOpen={() => setSelected(j)}
                        disabled={busy}
                        onSave={() => {
                          if (data.demo) {
                            setData(prev => prev ? { ...prev, jobs: prev.jobs.map(x => x.id === j.id ? { ...x, status: x.status === "guardada" ? "nueva" : "guardada" } : x) } : prev);
                            setToast(j.status === "guardada" ? "Quitada de guardadas." : "Oferta guardada en esta sesión.");
                            return;
                          }
                          action(
                            () => api(`jobs/${j.id}`, "PATCH", { status: j.status === "guardada" ? "nueva" : "guardada" }),
                            j.status === "guardada" ? "Quitada de guardadas." : "Oferta guardada."
                          );
                        }}
                        onDiscard={() => {
                          if (data.demo) {
                            setData(prev => prev ? { ...prev, jobs: prev.jobs.map(x => x.id === j.id ? { ...x, status: "descartada" } : x) } : prev);
                            setToast("Oferta descartada.");
                            return;
                          }
                          action(() => api(`jobs/${j.id}`, "PATCH", { status: "descartada" }), "Oferta descartada.");
                        }}
                      />
                    ))
                  ) : (
                    <Empty hasJobs={data.jobs.length > 0} demo={!!data.demo} categories={data.settings.categories} />
                  )}
                </div>

                <button className="add-offer" onClick={() => setShowImport(true)}>
                  <Plus size={16} /> ¿Encontraste una oferta en LinkedIn u otro sitio? Agregala con su enlace
                </button>
              </section>

              <aside className="right-rail">
                <div className="daily-card">
                  <div className="daily-top">
                    <span className="sun-icon"><Sun size={24} /></span>
                    <span className="mini-label">BÚSQUEDA DIARIA</span>
                  </div>
                  <h2>Una vez por día.<br />Sin repetidos.</h2>
                  <div className="schedule-time">{data.searchTime}<span>horario programado</span></div>
                  <p>Fuentes: {data.sources.length ? data.sources.join(", ") : "ninguna habilitada"}.</p>
                  <div className="daily-state">
                    <span className={`live-dot ${data.ready.search ? "" : "muted"}`} />
                    {data.ready.search ? "Búsqueda programada habilitada" : "Pendiente de configurar"}
                  </div>
                  <small>Cada cuenta tiene su propio historial y deduplicación.</small>
                </div>

                <div className="rail-card">
                  <div className="rail-heading"><Bell size={18} /><h3>Las novedades, a tu email</h3></div>
                  <p>
                    {data.settings.alertsEnabled && data.ready.mail
                      ? `Alertas autorizadas a ${data.settings.email}.`
                      : "Activá las alertas cuando quieras. Cada postulación se aprueba por separado."}
                  </p>
                  <button className="text-button" onClick={() => setTab("perfil")}>Configurar perfil y alertas <ChevronRight size={15} /></button>
                </div>

                <div className="rail-card sources">
                  <h3>También podés explorar</h3>
                  <p>Se abren en cada sitio usando tu stack principal. Si te interesa un aviso, agregalo con su enlace.</p>
                  <SourceLink href={`https://www.linkedin.com/jobs/search/?keywords=${primarySearchTerm}&f_WT=2`}>LinkedIn (remoto)</SourceLink>
                  <SourceLink href="https://www.getonbrd.com/jobs">Get on Board (LATAM)</SourceLink>
                  <SourceLink href={`https://weworkremotely.com/remote-jobs/search?term=${primarySearchTerm}`}>We Work Remotely</SourceLink>
                  <SourceLink href={`https://www.google.com/search?q=${primarySearchTerm}+remote+jobs&ibp=htl;jobs`}>Google Jobs</SourceLink>
                </div>

                <div className="last-check">
                  <Clock3 size={14} />
                  <span>
                    {latest
                      ? `Última búsqueda: ${date(latest.started_at)} · ${
                          latest.state === "completed" ? "completada" :
                          latest.state === "partial" ? "parcial" :
                          latest.state === "running" ? "en curso / revisar" : "fallida"
                        }`
                      : "Todavía no se ejecutó la primera búsqueda."}
                  </span>
                </div>
              </aside>
            </div>
          </>
        )}

        <footer>
          <Code size={14} />
          <span>Stack configurable. Vos aprobás cada envío.</span>
          <span className="footer-right">Datos personales, CVs y borradores cifrados por usuario (AES-256-GCM)</span>
        </footer>
      </main>

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button className="icon-button" onClick={() => setToast("")} aria-label="Cerrar mensaje"><X size={16} /></button>
        </div>
      )}

      {selected && (
        <DraftModal
          job={selected}
          data={data}
          onClose={() => setSelected(null)}
          onOpenAuth={() => { setSelected(null); setShowAuth(true); }}
          onDone={async () => {
            await refresh();
            setSelected(null);
            setToast("Postulación confirmada por el proveedor. Podés verla en Postulaciones.");
          }}
          onError={setToast}
        />
      )}

      {showImport && (
        <ImportModal
          demo={!!data.demo}
          skills={data.settings.primarySkills}
          onClose={() => setShowImport(false)}
          onSave={async body => {
            await action(() => api("jobs/import", "POST", body), "Aviso procesado. Si ya existía, conservamos una sola copia.");
            setShowImport(false);
          }}
        />
      )}

      {retry && (
        <Modal title="Revisar el mismo envío" onClose={() => setRetry(null)}>
          <div className="review-box">
            <p><strong>Para:</strong> {retry.payload.to.join(", ")}</p>
            <p><strong>Asunto:</strong> {retry.payload.subject}</p>
            <pre>{retry.payload.text}</pre>
            {retry.payload.cvId && <a href={`/api/cvs/${retry.payload.cvId}`} target="_blank" rel="noreferrer">Descargar el CV aprobado</a>}
          </div>
          <p className="help">Se conserva exactamente el envío original. Sólo se permite reintentar dentro de las primeras 23 horas y después de 2 minutos.</p>
          <button
            className="button primary"
            disabled={busy}
            onClick={() =>
              action(async () => {
                await api(`deliveries/${retry.id}/retry`, "POST", { consent: "REINTENTAR EL MISMO ENVIO" });
                setRetry(null);
              }, "Envío confirmado.")
            }
          >
            Confirmo reintentar este envío
          </button>
        </Modal>
      )}
    </div>
  );
}

function AuthScreen({ onAuth, onGuest }: { onAuth: () => Promise<unknown>; onGuest: () => void }) {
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
        await api("auth/register", "POST", { name, email, password });
      } else {
        await api("auth/login", "POST", { email, password });
      }
      await onAuth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar el acceso.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-illustration">
        <span className="login-sparkle"><Code size={36} /></span>
        <p className="eyebrow">OPENJOBS · PLATAFORMA IT MULTI-USUARIO</p>
        <h1>Tu búsqueda<br />laboral IT,<br /><em>a tu medida.</em></h1>
        <p>Elegí tu stack, seniority y regiones. Filtrá ruido automáticamente,<br />redactá cartas con IA desde tu CV real y aprobá cada envío.</p>
        <div className="login-tags">
          <span><Globe size={14} /> Stack y regiones configurables</span>
          <span><ShieldCheck size={14} /> Datos y CVs cifrados por usuario (AES-256-GCM)</span>
          <span><WandSparkles size={14} /> Borradores con IA</span>
        </div>
      </div>

      <section className="login-panel">
        <div className="brand"><span className="brand-icon"><Code size={21} /></span>open<span className="brand-light">jobs</span><span className="brand-dot">.</span></div>
        <h2>{mode === "login" ? "Bienvenido." : "Creá tu cuenta."}</h2>
        <p>{mode === "login" ? "Ingresá con tu cuenta para ver tus oportunidades." : "Configurá tu perfil IT y empezá a buscar en minutos."}</p>

        <div className="auth-switch" role="tablist">
          <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Ingresar</button>
          <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>Crear cuenta</button>
        </div>

        <form onSubmit={submit}>
          {mode === "register" && (
            <label>
              Nombre y apellido
              <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Ana Gómez" />
            </label>
          )}
          <label>
            Email
            <input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@email.com" />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              required
              minLength={mode === "register" ? 8 : 1}
              maxLength={256}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={mode === "register" ? "Mínimo 8 caracteres" : "Ingresá tu contraseña"}
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary full" disabled={busy}>
            {busy ? <Loader2 className="spin" size={17} /> : <ChevronRight size={17} />}
            {mode === "login" ? "Entrar" : "Crear cuenta y entrar"}
          </button>
        </form>

        <button type="button" className="text-button demo-link" onClick={onGuest}>
          Buscar trabajos sin registrarse <ChevronRight size={15} />
        </button>
        <p className="help"><strong>Privacidad real:</strong> tu nombre, email, perfil, CVs y borradores se guardan cifrados con clave única por usuario (AES-256-GCM) y nunca en texto plano.</p>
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

function Empty({ hasJobs, demo, categories }: { hasJobs: boolean; demo: boolean; categories: Category[] }) {
  return (
    <div className="empty">
      <div className="empty-art">
        <span className="empty-orbit orbit-one" />
        <span className="empty-orbit orbit-two" />
        <div className="empty-paper"><span /><span /><span /><Search size={30} /></div>
        <span className="empty-check"><Check size={19} /></span>
        <Sparkles className="empty-star" size={23} />
      </div>
      <p className="eyebrow">PERFIL IT PERSONALIZADO</p>
      <h3>{hasJobs ? "Probá con otros filtros." : "Las oportunidades aparecen acá."}</h3>
      <p>
        {hasJobs
          ? "No hay ofertas que coincidan con esta selección."
          : demo
          ? "Elegí una plantilla o escribí tus tecnologías arriba y apretá «Buscar trabajos» para ver ofertas reales al instante."
          : "Ajustá tu stack en Perfil y CV, cargá tu currículum y ejecutá la primera búsqueda."}
      </p>
      <div className="empty-areas">{categories.map(c => <span key={c}>{CATEGORY_NAMES[c]}</span>)}</div>
    </div>
  );
}

function JobCard({ job: j, onOpen, onSave, onDiscard, disabled }: { job: Job; onOpen: () => void; onSave: () => void; onDiscard: () => void; disabled: boolean }) {
  return (
    <article className="job-card">
      <div className="job-top">
        <span>
          <span className={`category-pill ${j.category}`}>{CATEGORY_NAMES[j.category]}</span>
          <span className={`area-pill ${j.area}`}>{j.area}</span>
        </span>
        <span>
          <button className="icon-button" aria-label="Descartar oferta" disabled={disabled} onClick={onDiscard}><X size={17} /></button>
          <button
            className={`icon-button save-button ${j.status === "guardada" ? "saved" : ""}`}
            aria-label={j.status === "guardada" ? "Quitar de guardadas" : "Guardar oferta"}
            aria-pressed={j.status === "guardada"}
            disabled={disabled}
            onClick={onSave}
          >
            <Heart size={19} fill={j.status === "guardada" ? "currentColor" : "none"} />
          </button>
        </span>
      </div>
      <h3>{j.title}</h3>
      <p className="company">{j.company || "Empresa sin informar"}</p>
      <p className="location"><MapPin size={14} />{j.location}<span>Puntaje {j.score}</span></p>
      <div className="salary-row">
        <strong>{j.salary || "Sueldo a consultar"}</strong>
        <span className={`pay-pill ${j.pay}`}>{PAY_LABEL[j.pay]}</span>
      </div>
      {j.warnings.length > 0 && <p className="job-warning">{j.warnings[0]}</p>}
      <div className="job-bottom">
        <span>{j.source} · {date(j.first_seen)}</span>
        <button className="text-button" onClick={onOpen}>Ver y preparar <ArrowUpRight size={16} /></button>
      </div>
    </article>
  );
}

function Profile({ data, busy, onAction, onGuestSave }: { data: DashboardData; busy: boolean; onAction: (fn: () => Promise<unknown>, message: string) => Promise<void>; onGuestSave: (s: Settings) => void }) {
  const [s, setS] = useState<Settings>(data.settings);
  const [primaryText, setPrimaryText] = useState(data.settings.primarySkills.join(", "));
  const [bonusText, setBonusText] = useState(data.settings.bonusSkills.join(", "));
  const [excludeText, setExcludeText] = useState(data.settings.excludeKeywords.join(", "));
  const [consent, setConsent] = useState(false);

  function applyPreset(p: typeof STACK_PRESETS[number]) {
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
      excludeKeywords: parseTags(excludeText)
    };
    if (data.demo) {
      onGuestSave(nextSettings);
      return;
    }
    onAction(() => api("settings", "PUT", { ...nextSettings, alertConsent: consent }), "Perfil IT guardado.");
  }

  return (
    <div className="profile-grid">
      <section className="panel">
        <div className="section-title">
          <div>
            <h2>Tu perfil y stack IT</h2>
            <p>Usamos estas reglas para filtrar y puntuar ofertas.</p>
          </div>
          <span className="avatar">{(s.name[0] || "U").toUpperCase()}</span>
        </div>

        <p className="help"><strong>Plantillas rápidas de stack:</strong></p>
        <div className="preset-row">
          {STACK_PRESETS.map(p => (
            <button key={p.label} type="button" onClick={() => applyPreset(p)}>{p.label}</button>
          ))}
        </div>

        <form onSubmit={saveProfile}>
          <label>Nombre<input required maxLength={100} value={s.name} onChange={e => setS({ ...s, name: e.target.value })} /></label>
          <label>Rol / Titular<input maxLength={100} value={s.headline} placeholder="Ej. Senior Backend Engineer" onChange={e => setS({ ...s, headline: e.target.value })} /></label>
          <label>Tu email (para respuestas y alertas)<input type="email" maxLength={254} value={s.email} placeholder="tu@email.com" onChange={e => setS({ ...s, email: e.target.value })} /></label>
          <label>Teléfono (opcional)<input maxLength={50} value={s.phone} onChange={e => setS({ ...s, phone: e.target.value })} /></label>
          <label>Resumen breve (plantilla sin IA)<textarea maxLength={600} rows={3} value={s.bio} placeholder="Ej. 6 años construyendo APIs y aplicaciones web en TypeScript, Node.js y PostgreSQL." onChange={e => setS({ ...s, bio: e.target.value })} /></label>

          <label>
            Tecnologías principales (separadas por coma)
            <input value={primaryText} onChange={e => setPrimaryText(e.target.value)} placeholder="Ej. TypeScript, Node.js, React" />
          </label>
          <label>
            Tecnologías bonus (suman puntaje)
            <input value={bonusText} onChange={e => setBonusText(e.target.value)} placeholder="Ej. PostgreSQL, AWS, Docker, Fintech" />
          </label>
          <label>
            Palabras a excluir en títulos
            <input value={excludeText} onChange={e => setExcludeText(e.target.value)} placeholder="Ej. QA, Tester, WordPress" />
          </label>

          <label>
            Seniority buscado
            <select value={s.seniority} onChange={e => setS({ ...s, seniority: e.target.value as Seniority })}>
              {SENIORITIES.map(lvl => <option key={lvl} value={lvl}>{SENIORITY_NAMES[lvl]}</option>)}
            </select>
          </label>

          <p className="help"><strong>Categorías IT activas:</strong></p>
          <div className="chip-grid">
            {CATEGORIES.map(c => (
              <button key={c} type="button" className={`chip-toggle ${s.categories.includes(c) ? "on" : ""}`} onClick={() => toggleCategory(c)}>
                {CATEGORY_NAMES[c]}
              </button>
            ))}
          </div>

          <p className="help"><strong>Modalidad y regiones:</strong></p>
          <label className="checkbox"><input type="checkbox" checked={s.remote} onChange={e => setS({ ...s, remote: e.target.checked })} />Incluir puestos 100% remotos (siempre con prioridad)</label>
          <label className="checkbox"><input type="checkbox" checked={s.europe} onChange={e => setS({ ...s, europe: e.target.checked })} />Incluir Europa (presencial / híbrido)</label>
          <label className="checkbox"><input type="checkbox" checked={s.latam} onChange={e => setS({ ...s, latam: e.target.checked })} />Incluir Latinoamérica</label>
          <label className="checkbox"><input type="checkbox" checked={s.usCanada} onChange={e => setS({ ...s, usCanada: e.target.checked })} />Incluir EE. UU. / Canadá</label>
          <label>País o ciudad local (opcional)<input maxLength={80} value={s.localCountry} placeholder="Ej. Argentina, España, México, Madrid" onChange={e => setS({ ...s, localCountry: e.target.value })} /></label>

          <p className="help"><strong>Permisos de trabajo:</strong></p>
          <label className="checkbox"><input type="checkbox" checked={s.euWorkPermit} onChange={e => setS({ ...s, euWorkPermit: e.target.checked })} />Tengo permiso de trabajo en la Unión Europea</label>
          <label className="checkbox"><input type="checkbox" checked={s.usWorkPermit} onChange={e => setS({ ...s, usWorkPermit: e.target.checked })} />Tengo permiso de trabajo en EE. UU.</label>

          <label className="checkbox"><input type="checkbox" checked={s.alertsEnabled} onChange={e => setS({ ...s, alertsEnabled: e.target.checked })} />Recibir un resumen por email con nuevas ofertas</label>
          {s.alertsEnabled && (
            <label className="checkbox consent">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
              Autorizo alertas al correo indicado. Cada postulación requiere otra aprobación.
            </label>
          )}

          <button className="button primary" disabled={busy}>Guardar mi perfil</button>
        </form>
      </section>

      <section className="panel">
        <h2>Tus CV</h2>
        <p className="muted-text">Cargá hasta 3 variantes de tu CV en PDF o DOCX (general, internacional/inglés y especializado).</p>
        {CV_VARIANTS.map(c => {
          const cv = data.cvs.find(x => x.category === c);
          return (
            <div className="cv-upload" key={c}>
              <span className={`stat-icon ${c === "general" ? "sage" : c === "especializado" ? "peach" : "lavender"}`}><FileText size={20} /></span>
              <div>
                <strong>{CV_VARIANT_NAMES[c]}</strong>
                <small>{cv ? cv.filename : "Todavía sin archivo"}</small>
                {cv && <a href={`/api/cvs/${cv.id}`} target="_blank" rel="noreferrer">Descargar y revisar</a>}
              </div>
              <label className="button secondary upload-label">
                {cv ? "Cambiar" : "Cargar"}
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
                    onAction(() => api("cvs", "POST", form), "CV guardado de forma privada.");
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          );
        })}
        <p className="help">PDF o DOCX de hasta 2 MB. Se guardan cifrados con AES-256-GCM y sólo son accesibles desde tu cuenta.</p>
        <div className="profile-note">
          <WandSparkles size={20} />
          <p>Para redactar el borrador, la IA lee el CV elegido y el aviso. Sólo usa lo que figura en tu CV: lo que el aviso pide y tu CV no muestra aparece como brecha, no en la carta.</p>
        </div>
      </section>

      <section className="panel full-span">
        <h2>Estado de la configuración</h2>
        <div className="config-status">
          {([
            ["Base de datos", data.ready.database],
            ["Fuentes de búsqueda", data.ready.source],
            ["Búsqueda habilitada", data.ready.search],
            ["Redacción con IA", data.ready.ai],
            ["Correo habilitado", data.ready.mail],
            ["Cifrado de CV", data.ready.cvKey]
          ] as const).map(([label, ok]) => (
            <span key={label}><i className={`live-dot ${ok ? "" : "muted"}`} />{label}: {ok ? "listo" : "pendiente"}</span>
          ))}
        </div>
        <p className="help">Fuentes activas para tu perfil: {data.sources.join(", ") || "ninguna"}. Cuenta: {data.user.email}.</p>
      </section>
    </div>
  );
}

function History({ data, onRetry }: { data: DashboardData; onRetry: (d: DeliveryInfo) => void }) {
  return (
    <div className="history-grid">
      <section className="panel">
        <h2>Historial de envíos</h2>
        <p className="muted-text">Incluye alertas y postulaciones que aprobaste.</p>
        {!data.deliveries.length && <div className="simple-empty"><Send size={25} /><p>Todavía no hay envíos. Cada postulación aparecerá acá.</p></div>}
        {data.deliveries.map(d => (
          <article className="history-item" key={d.id}>
            <div>
              <span className={`status-badge ${d.state}`}>{d.state === "sent" ? "Aceptado por el proveedor" : d.state === "uncertain" ? "Resultado incierto" : "En curso / revisar"}</span>
              <small>{d.kind === "application" ? "Postulación" : "Alerta"} · {date(d.created_at)}</small>
            </div>
            <h3>{d.payload.subject}</h3>
            <p>{d.payload.to.join(", ")}</p>
            {d.last_error && <p className="form-error">{d.last_error}</p>}
            <details>
              <summary>Ver contenido enviado</summary>
              <pre>{d.payload.text}</pre>
              {d.payload.cvId && <a href={`/api/cvs/${d.payload.cvId}`} target="_blank" rel="noreferrer">Descargar el CV aprobado</a>}
            </details>
            {d.state !== "sent" && <button className="text-button" onClick={() => onRetry(d)}>Revisar reintento seguro <ChevronRight size={15} /></button>}
            <small className="help">{d.provider_id ? `ID de Resend: ${d.provider_id}` : `Referencia: ${d.id}`}</small>
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>Búsquedas realizadas</h2>
        {!data.runs.length && <div className="simple-empty"><Search size={25} /><p>Tu primera búsqueda aparecerá acá.</p></div>}
        {data.runs.map(r => (
          <article className="history-item" key={r.id}>
            <span className={`status-badge ${r.state}`}>{r.state === "completed" ? "Completada" : r.state === "partial" ? "Parcial" : r.state === "failed" ? "Fallida" : "En curso / revisar"}</span>
            <h3>{date(r.started_at)}</h3>
            <p>{r.found} recibidos · {r.added} nuevos guardados</p>
            <p className="help">{r.detail || "Si lleva más de 6 minutos, revisá los registros y repetí la búsqueda."}</p>
          </article>
        ))}
      </section>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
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
          <button autoFocus className="icon-button" onClick={onClose} aria-label="Cerrar ventana"><X size={21} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

function DraftModal({ job, data, onClose, onOpenAuth, onDone, onError }: { job: Job; data: DashboardData; onClose: () => void; onOpenAuth: () => void; onDone: () => Promise<void>; onError: (s: string) => void }) {
  const preferred =
    job.category === "ia" || job.category === "datos" || job.category === "devops"
      ? "especializado"
      : job.area === "Europa" || job.area === "EE.UU. / Canadá"
      ? "internacional"
      : "general";
  const currentCv = data.cvs.find(c => c.category === preferred) || data.cvs[0];
  const starting = initialDraft(job, data.settings);
  const [form, setForm] = useState({ revision: 0, recipient: "", contactSource: job.url, subject: starting.subject, body: starting.body, cvId: currentCv?.id || "" });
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
    api<{ draft: Draft | null }>(`jobs/${job.id}/draft`)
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
  }, [job.id, data.demo]);

  const approved = data.deliveries.some(d => d.job_id === job.id && d.kind === "application");

  async function save(e: FormEvent) {
    e.preventDefault();
    if (data.demo) return;
    setBusy(true);
    setError("");
    try {
      const { draft } = await api<{ draft: Draft }>(`jobs/${job.id}/draft`, "PUT", form);
      setForm({ ...form, revision: draft.revision });
      setPreview(draft);
      setConsent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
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
        consent: "APRUEBO ESTA POSTULACION",
        contactVerified: true
      });
      await onDone();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Revisá el historial antes de reintentar.";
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
      const r = await api<AiDraft>(`jobs/${job.id}/ai-draft`, "POST", { cvId: form.cvId });
      setAi(r);
      setForm(f => ({ ...f, subject: r.subject, body: r.body }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el borrador.");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <Modal title={preview ? "Revisá antes de aprobar" : job.title} onClose={onClose}>
      <div className="offer-meta">
        <span>{job.company || "Empresa sin informar"}</span>
        <span><MapPin size={14} />{job.location}</span>
        <span><Globe size={14} />{job.area}</span>
        <a href={job.url} target="_blank" rel="noopener noreferrer">Ver aviso en {job.source} <ArrowUpRight size={15} /></a>
      </div>
      {job.warnings.map(w => <p className="job-warning" key={w}>{w}</p>)}
      <p className="offer-description">{job.description}</p>

      {data.demo ? (
        <>
          <div className="profile-note">
            <Sparkles size={20} />
            <p>Podés postularte directo en el sitio original usando el enlace de arriba. Si creás una cuenta, también podés guardar tus CVs cifrados, redactar cartas con IA y enviar postulaciones desde acá.</p>
          </div>
          <div className="modal-actions">
            <a className="button primary" href={job.url} target="_blank" rel="noopener noreferrer">
              Ir al aviso en {job.source} <ArrowUpRight size={16} />
            </a>
            <button type="button" className="button secondary" onClick={onOpenAuth}>
              Crear cuenta / Ingresar
            </button>
          </div>
        </>
      ) : approved ? (
        <div className="profile-note"><ShieldCheck size={20} /><p>Esta oferta ya tiene una postulación aprobada. Revisá su estado en Postulaciones.</p></div>
      ) : loading ? (
        <p>Cargando borrador…</p>
      ) : preview ? (
        <>
          <div className="review-box">
            <p><strong>Para:</strong> {preview.recipient || "Falta un destinatario"}</p>
            <p><strong>De:</strong> {preview.from || "Falta configurar el remitente"}</p>
            <p><strong>Responder a:</strong> {preview.replyTo || "Falta tu email en Perfil"}</p>
            <p><strong>Asunto:</strong> {preview.subject}</p>
            <pre>{preview.body}</pre>
            <p><FileText size={16} /> <a href={`/api/cvs/${preview.cv_id}`} target="_blank" rel="noreferrer">{preview.filename}</a></p>
            <small>Versión del CV: {preview.sha256.slice(0, 16)} · Revisión {preview.revision}</small>
          </div>
          <label className="checkbox consent">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            Verifiqué que este email está publicado por el empleador y apruebo enviar únicamente este texto y este CV a este destinatario.
          </label>
          {!data.ready.mail && <p className="form-error">Los envíos de correo están desactivados en la configuración de la app.</p>}
          <div className="modal-actions">
            <button className="button secondary" disabled={busy} onClick={() => { setPreview(null); setConsent(false); }}>Volver a editar</button>
            <button
              className="button primary"
              disabled={!consent || busy || !preview.recipient || !preview.contact_source || !data.ready.mail || !data.settings.email}
              onClick={approve}
            >
              {busy ? <Loader2 className="spin" size={17} /> : <Send size={17} />}
              Aprobar y enviar esta postulación
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          <p className="help">Si el aviso sólo permite postularse en su portal o en LinkedIn, usá el enlace de arriba y copiá la carta. No inventamos emails ni completamos formularios externos.</p>
          {!currentCv && <p className="form-error">Cargá primero tu CV en Perfil y CV.</p>}
          <label>
            CV para esta postulación
            <select required value={form.cvId} onChange={e => setForm({ ...form, cvId: e.target.value })}>
              <option value="">Elegí un CV</option>
              {data.cvs.map(c => <option key={c.id} value={c.id}>{CV_VARIANT_NAMES[c.category]} · {c.filename}</option>)}
            </select>
          </label>
          <div className="ai-box">
            <div className="ai-head">
              <p>{data.ready.ai ? "La IA adapta la carta a este aviso usando sólo lo que dice tu CV. Después podés editarla." : "Configurá ANTHROPIC_API_KEY para redactar con IA. Mientras tanto, usá la plantilla."}</p>
              <button type="button" className="button secondary" disabled={aiBusy || !data.ready.ai || !form.cvId || !!data.demo} onClick={writeWithAi}>
                {aiBusy ? <Loader2 className="spin" size={17} /> : <WandSparkles size={17} />}
                {ai ? "Volver a redactar" : "Redactar con IA"}
              </button>
            </div>
            {ai && (
              <div className="ai-result">
                <strong>Compatibilidad:</strong> {ai.fit}
                {ai.gaps.length > 0 && (
                  <>
                    <br />
                    <strong>Lo que el aviso pide y tu CV no muestra:</strong>
                    <ul>{ai.gaps.map(g => <li key={g}>{g}</li>)}</ul>
                  </>
                )}
              </div>
            )}
          </div>
          <label>Email publicado por el empleador (opcional para guardar)<input type="email" value={form.recipient} onChange={e => setForm({ ...form, recipient: e.target.value })} placeholder="Copialo del aviso; no se deduce ni se inventa" /></label>
          <label>Enlace donde verificaste ese email<input type="url" value={form.contactSource} onChange={e => setForm({ ...form, contactSource: e.target.value })} /></label>
          <label>Asunto<input required maxLength={250} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} /></label>
          <label>Tu mensaje<textarea required rows={12} minLength={20} maxLength={12000} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} /></label>
          <div className="modal-actions">
            <button className="button primary" disabled={busy || !currentCv || !!data.demo}>{busy ? <Loader2 className="spin" size={17} /> : <FileText size={17} />}Guardar y ver borrador</button>
            <small>Este paso todavía no envía nada.</small>
          </div>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </Modal>
  );
}

function ImportModal({ demo, skills, onClose, onSave }: { demo: boolean; skills: string[]; onClose: () => void; onSave: (data: unknown) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await onSave({
        url: f.get("url"),
        title: f.get("title"),
        company: f.get("company"),
        location: f.get("location"),
        salary: f.get("salary"),
        description: f.get("description"),
        sourceConsent: f.get("sourceConsent") === "on"
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Agregar una oferta real" onClose={onClose}>
      <p className="help">
        Pegá el enlace real y la descripción del aviso. No se visita ni se extrae contenido de la página.
        {skills.length > 0 ? ` Debe coincidir con tu stack (${skills.slice(0, 4).join(", ")}) y regiones activas.` : ""}
      </p>
      <form onSubmit={submit}>
        <label>Enlace del aviso<input name="url" type="url" required placeholder="https://…" /></label>
        <label>Puesto<input name="title" required maxLength={250} placeholder="Ej. Senior Software Engineer" /></label>
        <label>Empresa (si se informa)<input name="company" maxLength={160} /></label>
        <label>Ubicación<input name="location" required placeholder="Ej. Remote / Madrid, Spain / Buenos Aires, Argentina" /></label>
        <label>Sueldo publicado (opcional)<input name="salary" maxLength={150} /></label>
        <label>Descripción<textarea name="description" required minLength={20} maxLength={10000} rows={6} /></label>
        <label className="checkbox"><input type="checkbox" name="sourceConsent" required />Tengo permiso para guardar este contenido y copié el enlace del aviso original.</label>
        <button className="button primary" disabled={busy || demo}><Plus size={17} />Guardar oferta</button>
      </form>
    </Modal>
  );
}
