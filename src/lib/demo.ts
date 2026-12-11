import { defaultSettings, type DashboardData } from "./types";

export const GUEST_DATA: DashboardData = {
  demo: true,
  user: { id: "guest", email: "", name: "Invitado" },
  settings: defaultSettings("Invitado", ""),
  jobs: [],
  cvs: [],
  deliveries: [],
  runs: [],
  sources: ["Jobicy", "Remotive", "Arbeitnow"],
  ready: { database: false, source: true, search: true, mail: false, cvKey: false, ai: false, registration: true },
  searchTime: "08:00"
};

export const DEMO = GUEST_DATA;
