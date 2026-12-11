# OpenJobs

Plataforma **multi-usuario** para búsqueda laboral en tecnología (IT), preparada para Vercel y PostgreSQL (Neon).

- **Cuentas independientes:** registro e inicio de sesión por email y contraseña (`scrypt`). Cada usuario tiene sus propias ofertas, perfil IT, CVs cifrados, borradores, envíos e historial aislados en la base de datos.
- **Perfil IT configurable:** cada persona define su stack principal, skills bonus, exclusiones, categorías (`Backend`, `Frontend`, `Full Stack`, `Datos / BI / SQL`, `DevOps / Cloud`, `Mobile`, `IA / ML / LLM`), seniority y regiones (`Remoto`, `Europa`, `Latinoamérica`, `EE.UU. / Canadá` y país/ciudad local), con plantillas rápidas de stack.
- **Fuentes dinámicas:** Remotive, Jobicy y Arbeitnow (públicas, sin clave), más Google Jobs vía SerpAPI y Jooble (opcionales), consultando dinámicamente según el stack de cada usuario.
- **Redacción con IA (Claude):** carta adaptada a cada aviso usando sólo hechos reales del CV cargado (PDF o DOCX), con análisis de compatibilidad y brechas.
- **Aprobación explícita para cada envío:** nada se envía automáticamente. Cada postulación requiere revisión de vista previa y confirmación individual, con idempotencia en Resend.

## Empezar en local

Necesitás Node.js 22+ y una base PostgreSQL (por ejemplo en Neon):

```sh
npm ci
npm run setup
```

`npm run setup` genera `.env.local` con secretos aleatorios (`SESSION_SECRET`, `CV_ENCRYPTION_KEY`, `CRON_SECRET`). Completá `DATABASE_URL` (y opcionalmente `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`) y luego ejecutá:

```sh
npm run db:migrate
npm run dev
```

Abrí `http://127.0.0.1:3000`, creá tu cuenta en **Crear cuenta**, elegí tu stack en **Perfil y CV** y activá `SEARCH_ENABLED=true` en `.env.local` para buscar ofertas reales.

## Comprobar el código

```sh
npm run typecheck
npm test
npm run build
```

Las pruebas usan PostgreSQL embebido (`PGlite`) y verifican reglas IT multi-stack, cifrado de CVs, aislamiento entre usuarios y flujo completo de aprobación sin realizar llamadas externas.
