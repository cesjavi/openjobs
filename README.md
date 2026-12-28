# OpenJobs

Multi-user job search platform for IT, trades, and general services built for Vercel and PostgreSQL (Neon), with an English-first UI and a built-in language selector (English / Spanish).

- **Independent accounts & per-user encryption:** Email and password authentication (`scrypt`). Each user has isolated jobs, IT profile, encrypted CVs (AES-256-GCM with per-user HKDF keys), drafts, deliveries, and search history.
- **Configurable job profile:** Define your primary skills/roles, bonus skills, excluded keywords, categories (IT: `Backend`, `Frontend`, `Full Stack`, `Data / BI / SQL`, `DevOps / Cloud`, `Mobile`, `AI / ML / LLM`; plus general roles: `Customer Service & Sales`, `Trades & Maintenance` like street sweeper or cleaner, `Beauty & Personal Care` like manicurist or stylist, `Logistics & Delivery`, `Admin, Health & Education`, and `Other Jobs`), target seniority, and regions (`Remote`, `Europe`, `Latin America`, `US / Canada`, and local country/city), with quick presets and manual job entry for any local or online listing.
- **Live dynamic job sources & ATS boards:** Direct public ATS connectors for **Greenhouse, Ashby, and Lever** (curated companies + custom user-followed boards), plus **Talent.com** (local & on-site roles by country/city/zone), **Get on Board** (LATAM), **Himalayas**, **Remotive**, **Jobicy**, and **Arbeitnow** (all keyless), as well as optional Google Jobs via SerpAPI and Jooble.
- **AI cover letter drafting (Claude):** Generates tailored application emails using only real facts from the uploaded CV (PDF or DOCX), along with a match assessment and missing-requirement gaps.
- **Explicit per-application approval:** Nothing is sent automatically. Every application requires previewing and individual confirmation, with Resend idempotency keys.

## Local development

Requires Node.js 22+ and a PostgreSQL database (e.g., Neon):

```sh
npm ci
npm run setup
```

`npm run setup` generates `.env.local` with random secrets (`SESSION_SECRET`, `CV_ENCRYPTION_KEY`, `CRON_SECRET`). Fill in `DATABASE_URL` (and optionally `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`), then run:

```sh
npm run db:migrate
npm run dev
```

Open `http://127.0.0.1:3000`, create an account under **Create account** (or try live guest search without signing up), configure your stack in **Profile & CV**, and set `SEARCH_ENABLED=true` in `.env.local` for authenticated searches.

## Verification

```sh
npm run typecheck
npm test
npm run build
```

Tests run against embedded PostgreSQL (`PGlite`) and verify configurable IT matching rules, per-user CV encryption, multi-user isolation, and the full application approval flow without external API calls.

## License

This project is licensed under the [MIT License](LICENSE).
