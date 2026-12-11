import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenJobs · Búsqueda laboral IT",
  description: "Plataforma multi-usuario para búsqueda laboral en tecnología: stack configurable, múltiples fuentes, borradores con IA y aprobación individual de cada postulación.",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es"><body>{children}</body></html>;
}
