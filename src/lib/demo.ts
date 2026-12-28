import { defaultSettings, type DashboardData } from "./types";

export const GUEST_DATA: DashboardData = {
  demo: true,
  user: { id: "guest", email: "", name: "Guest" },
  settings: defaultSettings("Guest", ""),
  jobs: [],
  cvs: [],
  deliveries: [],
  runs: [],
  sources: ["Talent.com", "ATS (Greenhouse / Ashby / Lever)", "Get on Board", "Himalayas", "Jobicy", "Remotive", "Arbeitnow"],
  ready: { database: false, source: true, search: true, mail: false, cvKey: false, ai: false, registration: true },
  searchTime: "08:00"
};

export const DEMO = GUEST_DATA;
