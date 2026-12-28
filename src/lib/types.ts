export const IT_CATEGORIES = ["backend", "frontend", "fullstack", "datos", "devops", "mobile", "ia"] as const;
export const GENERAL_CATEGORIES = ["atencion", "oficios", "belleza", "logistica", "administracion", "otros"] as const;
export const CATEGORIES = [...IT_CATEGORIES, ...GENERAL_CATEGORIES] as const;
export type Category = typeof CATEGORIES[number];
export const CATEGORY_NAMES: Record<Category, string> = {
  backend: "Backend",
  frontend: "Frontend",
  fullstack: "Full Stack",
  datos: "Data / BI / SQL",
  devops: "DevOps / Cloud",
  mobile: "Mobile",
  ia: "AI / ML / LLM",
  atencion: "Customer Service & Sales",
  oficios: "Trades & Maintenance",
  belleza: "Beauty & Personal Care",
  logistica: "Logistics & Delivery",
  administracion: "Admin, Health & Education",
  otros: "Other Jobs"
};

export const SENIORITIES = ["any", "junior", "mid", "senior", "lead"] as const;
export type Seniority = typeof SENIORITIES[number];
export const SENIORITY_NAMES: Record<Seniority, string> = {
  any: "Any level",
  junior: "Junior / Trainee",
  mid: "Mid-Level",
  senior: "Senior",
  lead: "Lead / Staff / Architect"
};

export const AREAS = ["Remoto", "Europa", "Latinoamérica", "EE.UU. / Canadá", "Local"] as const;
export type Area = typeof AREAS[number];

export const CV_VARIANTS = ["general", "internacional", "especializado"] as const;
export type CvVariant = typeof CV_VARIANTS[number];
export const CV_VARIANT_NAMES: Record<CvVariant, string> = {
  general: "General CV",
  internacional: "International / English CV",
  especializado: "Specialized CV (AI / Data / Cloud)"
};

export type Pay = "usd_eur" | "otra" | "sin_informar";

export interface Job {
  id: string;
  user_id?: string;
  source: string;
  source_id: string;
  url: string;
  title: string;
  company: string;
  location: string;
  description: string;
  salary: string;
  category: Category;
  pay: Pay;
  score: number;
  area: Area;
  warnings: string[];
  status: "nueva" | "guardada" | "descartada";
  first_seen: string;
  last_seen: string;
  published_at: string | null;
}

export interface CandidateJob {
  source: string;
  sourceId: string;
  url: string;
  title: string;
  company: string;
  location: string;
  description: string;
  salary: string;
  publishedAt?: string | null;
  categoryHint?: Category;
  localHint?: boolean;
}

export interface SearchProfile {
  primarySkills: string[];
  bonusSkills: string[];
  excludeKeywords: string[];
  categories: Category[];
  seniority: Seniority;
  remote: boolean;
  europe: boolean;
  latam: boolean;
  usCanada: boolean;
  localCountry: string;
  euWorkPermit: boolean;
  usWorkPermit: boolean;
  atsBoards?: string[];
}

export interface Settings extends SearchProfile {
  name: string;
  email: string;
  phone: string;
  headline: string;
  bio: string;
  alertsEnabled: boolean;
}

export const DEFAULT_PROFILE: SearchProfile = {
  primarySkills: ["TypeScript", "Node.js", "React"],
  bonusSkills: ["PostgreSQL", "AWS", "Docker"],
  excludeKeywords: ["QA", "Tester", "WordPress"],
  categories: [...CATEGORIES],
  seniority: "any",
  remote: true,
  europe: true,
  latam: true,
  usCanada: false,
  localCountry: "",
  euWorkPermit: false,
  usWorkPermit: false,
  atsBoards: []
};

export function defaultSettings(name: string, email: string): Settings {
  return {
    name,
    email,
    phone: "",
    headline: "Software Engineer",
    bio: "",
    alertsEnabled: false,
    ...DEFAULT_PROFILE
  };
}

export interface CvInfo {
  id: string;
  category: CvVariant;
  filename: string;
  sha256: string;
  created_at: string;
  active: boolean;
}

export interface Draft {
  id: string;
  job_id: string;
  revision: number;
  recipient: string;
  contact_source: string;
  subject: string;
  body: string;
  cv_id: string;
  filename: string;
  sha256: string;
  category: CvVariant;
  replyTo: string;
  from: string;
  reviewToken?: string;
}

export interface AiDraft {
  subject: string;
  body: string;
  fit: string;
  gaps: string[];
}

export interface DeliveryInfo {
  id: string;
  kind: "application" | "digest";
  state: "sending" | "sent" | "uncertain";
  created_at: string;
  last_error: string | null;
  provider_id: string | null;
  payload: { to: string[]; subject: string; text: string; cvId?: string };
  job_id: string | null;
}

export interface SearchRun {
  id: string;
  started_at: string;
  finished_at: string | null;
  state: string;
  found: number;
  added: number;
  detail: string;
}

export interface DashboardData {
  user: { id: string; email: string; name: string };
  settings: Settings;
  jobs: Job[];
  cvs: CvInfo[];
  deliveries: DeliveryInfo[];
  runs: SearchRun[];
  ready: {
    database: boolean;
    source: boolean;
    search: boolean;
    mail: boolean;
    cvKey: boolean;
    ai: boolean;
    registration: boolean;
  };
  sources: string[];
  searchTime: string;
  demo?: boolean;
}
