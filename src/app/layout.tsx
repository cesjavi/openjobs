import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenJobs · IT Job Search",
  description: "Multi-user platform for IT job search: configurable tech stack, multiple live job sources, AI-assisted cover letters, and explicit per-application approval.",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
