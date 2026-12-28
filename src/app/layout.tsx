import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenJobs · Job Search",
  description: "Multi-user job search platform for IT and general roles (customer service, trades, beauty, logistics, admin, and more): configurable profile, live job sources, AI-assisted cover letters, and explicit per-application approval.",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
