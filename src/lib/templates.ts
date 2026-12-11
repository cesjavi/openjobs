import { CATEGORY_NAMES, type Category, type Settings } from "./types";

// Plantilla de respaldo cuando no se usa la IA. Usa únicamente el perfil que configuró el usuario.
export function initialDraft(job: { title: string; category: Category }, s: Settings) {
  const stack = s.primarySkills.length ? s.primarySkills.slice(0, 5).join(", ") : CATEGORY_NAMES[job.category];
  const intro = s.bio.trim()
    ? s.bio.trim()
    : `I work as ${s.headline || "a software engineer"} with hands-on experience in ${stack}.`;
  return {
    subject: `Application: ${job.title} — ${s.name}`,
    body: `Hello,\n\nI would like to apply for the ${job.title} position. ${intro}\n\nPlease find my CV attached. I would be glad to discuss how I can contribute to your team.\n\nBest regards,\n\n${s.name}${s.phone ? `\n${s.phone}` : ""}${s.email ? `\n${s.email}` : ""}`
  };
}
