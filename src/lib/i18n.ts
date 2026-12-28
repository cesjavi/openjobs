import type { Area, Category, CvVariant, Pay, Seniority, Settings } from "./types";

export type Locale = "en" | "es";

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_STORAGE_KEY = "openjobs_lang_v1";

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "es";
}

export function loadLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    /* ignore storage errors */
  }
  return DEFAULT_LOCALE;
}

export function saveLocale(locale: Locale) {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* ignore storage errors */
  }
}

export function formatDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(locale === "es" ? "es-AR" : "en-US", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

const WARNING_TRANSLATIONS: Record<string, Record<Locale, string>> = {
  // English canonical warnings
  "Remote possibly limited to US or Canada: confirm whether they hire from your country.": {
    en: "Remote possibly limited to US or Canada: confirm whether they hire from your country.",
    es: "Remoto posiblemente limitado a EE. UU. o Canadá: confirmar si contratan desde tu país."
  },
  "Remote for Europe: may require EU residency or work permit.": {
    en: "Remote for Europe: may require EU residency or work permit.",
    es: "Remoto para Europa: puede exigir residencia o permiso de trabajo en la UE."
  },
  "On-site or hybrid in Europe without relocation mentioned: confirm visa or work permit.": {
    en: "On-site or hybrid in Europe without relocation mentioned: confirm visa or work permit.",
    es: "Presencial o híbrido en Europa sin relocation mencionada: confirmar visa o permiso de trabajo."
  },
  "On-site or hybrid in US/Canada without sponsorship mentioned.": {
    en: "On-site or hybrid in US/Canada without sponsorship mentioned.",
    es: "Presencial o híbrido en EE. UU./Canadá sin sponsorship mencionado."
  },
  "Requires a local language (German, French, Dutch, or other): confirm requirement.": {
    en: "Requires a local language (German, French, Dutch, or other): confirm requirement.",
    es: "Pide un idioma local (alemán, francés, neerlandés u otro): confirmar requisito."
  },
  // Legacy Spanish warnings already persisted in DB
  "Remoto posiblemente limitado a EE. UU. o Canadá: confirmar si contratan desde tu país.": {
    en: "Remote possibly limited to US or Canada: confirm whether they hire from your country.",
    es: "Remoto posiblemente limitado a EE. UU. o Canadá: confirmar si contratan desde tu país."
  },
  "Remoto para Europa: puede exigir residencia o permiso de trabajo en la UE.": {
    en: "Remote for Europe: may require EU residency or work permit.",
    es: "Remoto para Europa: puede exigir residencia o permiso de trabajo en la UE."
  },
  "Presencial o híbrido en Europa sin relocation mencionada: confirmar visa o permiso de trabajo.": {
    en: "On-site or hybrid in Europe without relocation mentioned: confirm visa or work permit.",
    es: "Presencial o híbrido en Europa sin relocation mencionada: confirmar visa o permiso de trabajo."
  },
  "Presencial o híbrido en EE. UU./Canadá sin sponsorship mencionado.": {
    en: "On-site or hybrid in US/Canada without sponsorship mentioned.",
    es: "Presencial o híbrido en EE. UU./Canadá sin sponsorship mencionado."
  },
  "Pide un idioma local (alemán, francés, neerlandés u otro): confirmar requisito.": {
    en: "Requires a local language (German, French, Dutch, or other): confirm requirement.",
    es: "Pide un idioma local (alemán, francés, neerlandés u otro): confirmar requisito."
  }
};

export function translateWarning(warning: string, locale: Locale): string {
  return WARNING_TRANSLATIONS[warning]?.[locale] ?? warning;
}

export function formatRegions(s: Settings, locale: Locale): string {
  const t = MESSAGES[locale];
  return (
    [
      s.remote && t.areas.Remoto,
      s.localCountry.trim() && s.localCountry.trim(),
      s.europe && t.areas.Europa,
      s.latam && (locale === "es" ? "LATAM" : "LATAM"),
      s.usCanada && t.areas["EE.UU. / Canadá"]
    ]
      .filter(Boolean)
      .join(" + ") || t.regionsNone
  );
}

export interface Messages {
  docTitle: string;
  languageLabel: string;
  loading: string;
  genericError: string;
  categories: Record<Category, string>;
  seniorities: Record<Seniority, string>;
  areas: Record<Area, string>;
  cvVariants: Record<CvVariant, string>;
  payLabel: Record<Pay, string>;
  regionsNone: string;
  nav: {
    ariaLabel: string;
    workspace: string;
    ofertas: string;
    guardadas: string;
    historial: string;
    perfil: string;
  };
  sidebar: {
    careTitle: string;
    careBody: string;
    guestMode: string;
    defaultHeadline: string;
    signInOrUp: string;
    logout: string;
  };
  topbar: {
    localFirst: (place: string) => string;
    remoteFirst: string;
    customSearch: string;
  };
  demoBanner: {
    title: string;
    body: string;
    cta: string;
  };
  pageHead: {
    defaultEyebrow: string;
    titleProfile: string;
    titleHistory: string;
    titleSaved: string;
    titleGuest: string;
    titleUser: (name: string) => string;
    subProfile: string;
    subHistory: string;
    subDefault: string;
    searchNow: string;
    addJobBtn: string;
    greetingFallback: string;
  };
  quickSearch: {
    ariaLabel: string;
    titleGuest: string;
    titleUser: string;
    subtitle: string;
    skillsAria: string;
    skillsPlaceholder: string;
    localAria: string;
    localPlaceholder: string;
    seniorityAria: string;
    submit: string;
  };
  stats: {
    ariaLabel: string;
    fresh: string;
    saved: string;
    sent: string;
  };
  offers: {
    titleSaved: string;
    titleDefault: string;
    subtitle: string;
    count: (n: number) => string;
    categoryAria: string;
    allCategories: string;
    searchAria: string;
    searchPlaceholder: string;
    regionAria: string;
    allRegions: string;
    localOption: (place: string) => string;
    localBarLabel: string;
    localBarPlaceholder: string;
    localBarSave: string;
    hardCurrencyOnly: string;
    atsOnly: string;
    addOffer: string;
    emptyEyebrow: string;
    emptyHasJobsTitle: string;
    emptyNoJobsTitle: string;
    emptyHasJobsBody: string;
    clearFilters: string;
    emptyGuestBody: string;
    emptyUserBody: string;
  };
  jobCard: {
    discardAria: string;
    unsaveAria: string;
    saveAria: string;
    companyFallback: string;
    score: (n: number) => string;
    salaryFallback: string;
    viewAndPrepare: string;
  };
  rightRail: {
    dailyLabel: string;
    dailyTitleLine1: string;
    dailyTitleLine2: string;
    scheduleLabel: string;
    sourcesPrefix: string;
    sourcesNone: string;
    dailyEnabled: string;
    dailyPending: string;
    dailyNote: string;
    alertsTitle: string;
    alertsAuthorized: (email: string) => string;
    alertsHint: string;
    alertsCta: string;
    atsTitle: string;
    atsSummary: (count: number, customCount: number) => string;
    atsCta: string;
    exploreTitle: string;
    exploreBody: string;
    linkedinRemote: string;
    linkedinJobs: string;
    indeedJobs: string;
    computrabajo: string;
    getOnBoard: string;
    weWorkRemotely: string;
    googleJobs: string;
    lastCheck: (when: string, state: string) => string;
    lastCheckNone: string;
    runState: {
      completed: string;
      partial: string;
      running: string;
      failed: string;
    };
  };
  footer: {
    left: string;
    right: string;
  };
  toast: {
    closeAria: string;
    guestFound: (n: number) => string;
    guestFoundFallbackAll: (n: number, place: string) => string;
    guestNone: string;
    localSaved: (place: string) => string;
    localCleared: string;
    searchError: string;
    needAccount: string;
    actionError: string;
    searchFailedFallback: string;
    searchDone: string;
    guestProfileSaved: string;
    unsaved: string;
    savedGuest: string;
    saved: string;
    discarded: string;
    applicationConfirmed: string;
    importDone: string;
    guestImportDone: string;
    retryConfirmed: string;
    profileSaved: string;
    cvSaved: string;
  };
  auth: {
    eyebrow: string;
    heroLine1: string;
    heroLine2: string;
    heroEm: string;
    heroBodyLine1: string;
    heroBodyLine2: string;
    tagStack: string;
    tagEncrypted: string;
    tagAi: string;
    loginTitle: string;
    registerTitle: string;
    loginSub: string;
    registerSub: string;
    tabLogin: string;
    tabRegister: string;
    nameLabel: string;
    namePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholderNew: string;
    passwordPlaceholderCurrent: string;
    submitLogin: string;
    submitRegister: string;
    guestCta: string;
    privacyTitle: string;
    privacyBody: string;
    authError: string;
  };
  profile: {
    title: string;
    subtitle: string;
    presetsTitle: string;
    nameLabel: string;
    headlineLabel: string;
    headlinePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    phoneLabel: string;
    bioLabel: string;
    bioPlaceholder: string;
    primarySkillsLabel: string;
    primarySkillsPlaceholder: string;
    bonusSkillsLabel: string;
    bonusSkillsPlaceholder: string;
    excludeLabel: string;
    excludePlaceholder: string;
    atsBoardsLabel: string;
    atsBoardsPlaceholder: string;
    atsBoardsHelp: string;
    seniorityLabel: string;
    categoriesTitle: string;
    regionsTitle: string;
    remoteCheck: string;
    europeCheck: string;
    latamCheck: string;
    usCanadaCheck: string;
    localCountryLabel: string;
    localCountryPlaceholder: string;
    permitsTitle: string;
    euPermitCheck: string;
    usPermitCheck: string;
    alertsCheck: string;
    alertsConsent: string;
    saveBtn: string;
    cvsTitle: string;
    cvsSubtitle: string;
    noFileYet: string;
    downloadAndReview: string;
    replaceFile: string;
    uploadFile: string;
    cvHelp: string;
    aiNote: string;
    statusTitle: string;
    statusItems: {
      database: string;
      source: string;
      search: string;
      ai: string;
      mail: string;
      cvKey: string;
    };
    ready: string;
    pending: string;
    statusFooter: (sources: string, email: string) => string;
    sourcesNone: string;
  };
  history: {
    deliveriesTitle: string;
    deliveriesSubtitle: string;
    deliveriesEmpty: string;
    stateSent: string;
    stateUncertain: string;
    stateRunning: string;
    kindApplication: string;
    kindDigest: string;
    viewSentContent: string;
    downloadApprovedCv: string;
    reviewSafeRetry: string;
    resendId: (id: string) => string;
    referenceId: (id: string) => string;
    runsTitle: string;
    runsEmpty: string;
    runStateCompleted: string;
    runStatePartial: string;
    runStateFailed: string;
    runStateRunning: string;
    runsCounts: (found: number, added: number) => string;
    runsFallbackDetail: string;
  };
  modal: {
    closeAria: string;
  };
  retryModal: {
    title: string;
    to: string;
    subject: string;
    downloadCv: string;
    help: string;
    confirmBtn: string;
  };
  draftModal: {
    titlePreview: string;
    companyFallback: string;
    viewPosting: (source: string) => string;
    manualEntryBadge: string;
    guestNote: string;
    goToPosting: (source: string) => string;
    createOrSignIn: string;
    alreadyApproved: string;
    loadingDraft: string;
    to: string;
    missingRecipient: string;
    from: string;
    missingSender: string;
    replyTo: string;
    missingReplyTo: string;
    subject: string;
    cvVersion: (hashPrefix: string, rev: number) => string;
    consentText: string;
    mailDisabled: string;
    backToEdit: string;
    approveAndSend: string;
    portalHint: string;
    uploadCvFirst: string;
    cvSelectLabel: string;
    cvSelectPlaceholder: string;
    aiReadyHint: string;
    aiMissingKeyHint: string;
    aiRewrite: string;
    aiWrite: string;
    aiFitLabel: string;
    aiGapsLabel: string;
    recipientLabel: string;
    recipientPlaceholder: string;
    contactSourceLabel: string;
    subjectLabel: string;
    bodyLabel: string;
    saveAndPreview: string;
    notSentYet: string;
    saveError: string;
    approveError: string;
    aiError: string;
  };
  importModal: {
    title: string;
    helpBase: string;
    categoryLabel: string;
    categoryAuto: string;
    urlLabel: string;
    urlPlaceholder: string;
    titleLabel: string;
    titlePlaceholder: string;
    companyLabel: string;
    locationLabel: string;
    locationPlaceholder: string;
    salaryLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    consentText: string;
    submitBtn: string;
    invalidUrl: string;
  };
}

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    docTitle: "OpenJobs · Job Search",
    languageLabel: "Language",
    loading: "Preparing your opportunities…",
    genericError: "Could not complete the operation.",
    categories: {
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
    },
    seniorities: {
      any: "Any level",
      junior: "Junior / Trainee",
      mid: "Mid-Level",
      senior: "Senior",
      lead: "Lead / Staff / Architect"
    },
    areas: {
      Remoto: "Remote",
      Europa: "Europe",
      Latinoamérica: "Latin America",
      "EE.UU. / Canadá": "US / Canada",
      Local: "Local"
    },
    cvVariants: {
      general: "General CV",
      internacional: "International / English CV",
      especializado: "Specialized CV (AI / Data / Cloud)"
    },
    payLabel: {
      usd_eur: "Pays in USD/EUR",
      otra: "Salary listed",
      sin_informar: "Salary not listed"
    },
    regionsNone: "No regions",
    nav: {
      ariaLabel: "Main navigation",
      workspace: "YOUR WORKSPACE",
      ofertas: "Opportunities",
      guardadas: "Saved",
      historial: "Applications",
      perfil: "Profile & CV"
    },
    sidebar: {
      careTitle: "Per-user encrypted data.",
      careBody: "Your profile, email, CVs, and drafts are stored encrypted (AES-256-GCM); nobody can read them in plaintext and nothing is sent without your approval.",
      guestMode: "Guest mode",
      defaultHeadline: "Job Profile",
      signInOrUp: "Sign in or create account",
      logout: "Sign out"
    },
    topbar: {
      localFirst: place => `Local first (${place})`,
      remoteFirst: "Remote-first",
      customSearch: "Custom search"
    },
    demoBanner: {
      title: "Free search without signing up.",
      body: "Pick your stack and search live jobs right now. If you create an account, all your data, CVs, and drafts are stored encrypted per user (AES-256-GCM) so nobody else can read them.",
      cta: "Sign in / Create account"
    },
    pageHead: {
      defaultEyebrow: "CONFIGURABLE JOB PROFILE",
      titleProfile: "Job profile, skills & CV.",
      titleHistory: "Applications & searches.",
      titleSaved: "Jobs you saved.",
      titleGuest: "Find your next job.",
      titleUser: name => `Your next job, ${name}.`,
      subProfile: "Configure your roles, skills, seniority, regions, and CV.",
      subHistory: "Review your sent applications and search run status.",
      subDefault: "Automatically ranked by your roles, skills, seniority, and regions.",
      searchNow: "Search now",
      addJobBtn: "Add job",
      greetingFallback: "there"
    },
    quickSearch: {
      ariaLabel: "Quick search by role or skills",
      titleGuest: "Pick a role or stack and search without signing up",
      titleUser: "Quick search by role, description, or zone",
      subtitle: "Live search across Talent.com, ATS boards (Greenhouse / Ashby / Lever), Get on Board, Himalayas, Jobicy, Remotive, and Arbeitnow",
      skillsAria: "Job title, description, or skills",
      skillsPlaceholder: "Job or description (e.g. store clerk, kitchen helper, manicurist, React...)",
      localAria: "Local country, city, or zone",
      localPlaceholder: "City, zone, or country (e.g. Palermo, Zona Oeste, Córdoba, Argentina)",
      seniorityAria: "Seniority",
      submit: "Search jobs"
    },
    stats: {
      ariaLabel: "Summary",
      fresh: "new opportunities",
      saved: "saved for later",
      sent: "applications sent"
    },
    offers: {
      titleSaved: "Your shortlist",
      titleDefault: "Opportunities for you",
      subtitle: "Ranked by work mode, stack match, and pay currency.",
      count: n => `${n} ${n === 1 ? "job" : "jobs"}`,
      categoryAria: "Category",
      allCategories: "All",
      searchAria: "Filter jobs",
      searchPlaceholder: "Title, description, company, or zone",
      regionAria: "Filter by region",
      allRegions: "All regions",
      localOption: place => (place ? `Local (${place})` : "Local"),
      localBarLabel: "Your zone / city:",
      localBarPlaceholder: "Country, city, or zone (e.g. Palermo, Zona Oeste, Rosario, Argentina)",
      localBarSave: "Apply",
      hardCurrencyOnly: "Only jobs mentioning USD or EUR pay",
      atsOnly: "Only direct ATS jobs (Greenhouse / Ashby / Lever)",
      addOffer: "Want to add a job (street sweeper, manicurist, customer service, LinkedIn, etc.)? Add it here",
      emptyEyebrow: "PERSONALIZED JOB PROFILE",
      emptyHasJobsTitle: "Try different filters.",
      emptyNoJobsTitle: "Opportunities show up here.",
      emptyHasJobsBody: "No jobs match your current filters.",
      clearFilters: "Clear filters",
      emptyGuestBody: "Choose a preset or enter your roles/skills above to search live listings, or click “Add job” to log any local or online job.",
      emptyUserBody: "Set up your profile in Profile & CV, run a search, or click “Add job” to add any occupation."
    },
    jobCard: {
      discardAria: "Discard job",
      unsaveAria: "Remove from saved",
      saveAria: "Save job",
      companyFallback: "Company not listed",
      score: n => `Score ${n}`,
      salaryFallback: "Salary undisclosed",
      viewAndPrepare: "View & prepare"
    },
    rightRail: {
      dailyLabel: "DAILY SEARCH",
      dailyTitleLine1: "Once a day.",
      dailyTitleLine2: "No duplicates.",
      scheduleLabel: "scheduled time",
      sourcesPrefix: "Sources:",
      sourcesNone: "none enabled",
      dailyEnabled: "Scheduled search enabled",
      dailyPending: "Pending configuration",
      dailyNote: "Each account keeps its own history and deduplication.",
      alertsTitle: "Updates in your inbox",
      alertsAuthorized: email => `Alerts authorized for ${email}.`,
      alertsHint: "Enable alerts whenever you want. Every application is approved separately.",
      alertsCta: "Configure profile & alerts",
      atsTitle: "Direct ATS boards",
      atsSummary: (count, customCount) =>
        `${count} direct ATS listings on your board · 14 built-in companies${customCount > 0 ? ` + ${customCount} custom` : ""}.`,
      atsCta: "Manage ATS companies",
      exploreTitle: "You can also explore",
      exploreBody: "Opens each site using your primary stack. If a posting catches your eye, add it with its link.",
      linkedinRemote: "LinkedIn (remote)",
      linkedinJobs: "LinkedIn Jobs",
      indeedJobs: "Indeed",
      computrabajo: "Computrabajo (LATAM / Local)",
      getOnBoard: "Get on Board (LATAM)",
      weWorkRemotely: "We Work Remotely",
      googleJobs: "Google Jobs",
      lastCheck: (when, state) => `Last search: ${when} · ${state}`,
      lastCheckNone: "No search has run yet.",
      runState: {
        completed: "completed",
        partial: "partial",
        running: "in progress / review",
        failed: "failed"
      }
    },
    footer: {
      left: "Configurable stack. You approve every submission.",
      right: "Personal data, CVs, and drafts encrypted per user (AES-256-GCM)"
    },
    toast: {
      closeAria: "Close message",
      guestFound: n => `Found ${n} jobs matching your profile.`,
      guestFoundFallbackAll: (n, place) =>
        place
          ? `Found ${n} jobs (none matched "${place}" yet — showing all regions).`
          : `Found ${n} jobs (no local matches yet — showing all regions).`,
      guestNone: "No matching jobs found. Try different roles, skills, or regions.",
      localSaved: place => `Local region set to "${place}".`,
      localCleared: "Local region cleared.",
      searchError: "Could not complete the search.",
      needAccount: "Create an account or sign in to save CVs, drafts, and applications in your account.",
      actionError: "Could not complete the action.",
      searchFailedFallback: "Search did not complete. Check the history tab.",
      searchDone: "Search finished. New opportunities are now on your board.",
      guestProfileSaved: "Profile saved in this browser. You can now search jobs.",
      unsaved: "Removed from saved.",
      savedGuest: "Job saved for this session.",
      saved: "Job saved.",
      discarded: "Job discarded.",
      applicationConfirmed: "Application confirmed by the mail provider. You can view it under Applications.",
      importDone: "Job saved. If it already existed, a single copy was kept.",
      guestImportDone: "Job added to your board for this session.",
      retryConfirmed: "Delivery confirmed.",
      profileSaved: "Profile saved.",
      cvSaved: "CV saved privately."
    },
    auth: {
      eyebrow: "OPENJOBS · MULTI-USER JOB PLATFORM",
      heroLine1: "Your job",
      heroLine2: "search,",
      heroEm: "tailored to you.",
      heroBodyLine1: "Choose your roles, skills, and local or remote regions. Filter out noise automatically,",
      heroBodyLine2: "draft tailored AI cover letters from your real CV, and approve every send.",
      tagStack: "Local, remote & ATS boards",
      tagEncrypted: "Per-user encrypted data & CVs (AES-256-GCM)",
      tagAi: "AI-assisted drafts",
      loginTitle: "Welcome back.",
      registerTitle: "Create your account.",
      loginSub: "Sign in to your account to view your opportunities.",
      registerSub: "Set up your IT profile and start searching in minutes.",
      tabLogin: "Sign in",
      tabRegister: "Create account",
      nameLabel: "Full name",
      namePlaceholder: "e.g. Alex Taylor",
      emailLabel: "Email",
      emailPlaceholder: "you@email.com",
      passwordLabel: "Password",
      passwordPlaceholderNew: "At least 8 characters",
      passwordPlaceholderCurrent: "Enter your password",
      submitLogin: "Sign in",
      submitRegister: "Create account & sign in",
      guestCta: "Search jobs without signing up",
      privacyTitle: "Real privacy:",
      privacyBody: "your name, email, profile, CVs, and drafts are stored encrypted with a unique per-user key (AES-256-GCM) and never in plaintext.",
      authError: "Could not complete sign in."
    },
    profile: {
      title: "Your job profile & skills",
      subtitle: "We use these rules to filter and score opportunities across IT, trades, services, and more.",
      presetsTitle: "Quick role & stack presets:",
      nameLabel: "Name",
      headlineLabel: "Role / Headline",
      headlinePlaceholder: "e.g. Customer Service Rep, Manicurist, Street Sweeper, Backend Engineer",
      emailLabel: "Your email (for replies and alerts)",
      emailPlaceholder: "you@email.com",
      phoneLabel: "Phone (optional)",
      bioLabel: "Short summary (non-AI template)",
      bioPlaceholder: "e.g. 5 years of experience in customer service, beauty care, maintenance, or software.",
      primarySkillsLabel: "Primary roles / skills (comma-separated)",
      primarySkillsPlaceholder: "e.g. Customer Service, Manicurist, Street Sweeper, TypeScript",
      bonusSkillsLabel: "Bonus skills (add score)",
      bonusSkillsPlaceholder: "e.g. Cash handling, Gel nails, Driving license, AWS",
      excludeLabel: "Keywords to exclude in titles",
      excludePlaceholder: "e.g. Unpaid, Intern, WordPress",
      atsBoardsLabel: "Custom ATS company boards (Greenhouse / Ashby / Lever, comma-separated)",
      atsBoardsPlaceholder: "e.g. greenhouse:anthropic, ashby:openai, lever:company, or board URL",
      atsBoardsHelp: "We already search 14 curated Greenhouse & Ashby boards (Vercel, Stripe, GitLab, Cloudflare, Figma, Linear, Supabase, Notion, etc.). Add any extra companies here.",
      seniorityLabel: "Target experience level",
      categoriesTitle: "Active job categories:",
      regionsTitle: "Work mode & regions:",
      remoteCheck: "Include 100% remote roles (always prioritized)",
      europeCheck: "Include Europe (on-site / hybrid)",
      latamCheck: "Include Latin America",
      usCanadaCheck: "Include US / Canada",
      localCountryLabel: "Local country or city (optional)",
      localCountryPlaceholder: "e.g. Argentina, Spain, Mexico, Madrid",
      permitsTitle: "Work permits:",
      euPermitCheck: "I have a European Union work permit",
      usPermitCheck: "I have US work authorization",
      alertsCheck: "Receive an email digest with new opportunities",
      alertsConsent: "I authorize email alerts to the address above. Every job application still requires separate approval.",
      saveBtn: "Save my profile",
      cvsTitle: "Your CVs",
      cvsSubtitle: "Upload up to 3 CV variants in PDF or DOCX (general, international/English, and specialized).",
      noFileYet: "No file uploaded yet",
      downloadAndReview: "Download & review",
      replaceFile: "Replace",
      uploadFile: "Upload",
      cvHelp: "PDF or DOCX up to 2 MB. Stored encrypted with AES-256-GCM and accessible only from your account.",
      aiNote: "To draft your message, the AI reads your selected CV and the job posting. It only uses facts present in your CV: requirements missing from your CV appear as gaps, never invented in the letter.",
      statusTitle: "Configuration status",
      statusItems: {
        database: "Database",
        source: "Search sources",
        search: "Search enabled",
        ai: "AI drafting",
        mail: "Email enabled",
        cvKey: "CV encryption"
      },
      ready: "ready",
      pending: "pending",
      statusFooter: (sources, email) => `Active sources for your profile: ${sources}. Account: ${email || "—"}.`,
      sourcesNone: "none"
    },
    history: {
      deliveriesTitle: "Delivery history",
      deliveriesSubtitle: "Includes alerts and job applications you approved.",
      deliveriesEmpty: "No deliveries yet. Every sent application will appear here.",
      stateSent: "Accepted by provider",
      stateUncertain: "Uncertain result",
      stateRunning: "In progress / review",
      kindApplication: "Application",
      kindDigest: "Alert",
      viewSentContent: "View sent content",
      downloadApprovedCv: "Download approved CV",
      reviewSafeRetry: "Review safe retry",
      resendId: id => `Resend ID: ${id}`,
      referenceId: id => `Reference: ${id}`,
      runsTitle: "Search runs",
      runsEmpty: "Your first search run will appear here.",
      runStateCompleted: "Completed",
      runStatePartial: "Partial",
      runStateFailed: "Failed",
      runStateRunning: "In progress / review",
      runsCounts: (found, added) => `${found} fetched · ${added} new saved`,
      runsFallbackDetail: "If it has been running for more than 6 minutes, check logs and run the search again."
    },
    modal: {
      closeAria: "Close dialog"
    },
    retryModal: {
      title: "Review the exact same delivery",
      to: "To:",
      subject: "Subject:",
      downloadCv: "Download approved CV",
      help: "The exact original email payload is preserved. Retrying is only allowed within the first 23 hours and after 2 minutes.",
      confirmBtn: "Confirm retrying this delivery"
    },
    draftModal: {
      titlePreview: "Review before approving",
      companyFallback: "Company not listed",
      viewPosting: source => `View listing on ${source}`,
      manualEntryBadge: "Manual entry",
      guestNote: "You can apply directly on the original site using the link above. If you create an account, you can also store encrypted CVs, generate AI cover letters, and send applications from here.",
      goToPosting: source => `Go to listing on ${source}`,
      createOrSignIn: "Create account / Sign in",
      alreadyApproved: "This job already has an approved application. Check its status under Applications.",
      loadingDraft: "Loading draft…",
      to: "To:",
      missingRecipient: "Missing recipient",
      from: "From:",
      missingSender: "Sender not configured",
      replyTo: "Reply-To:",
      missingReplyTo: "Missing your email in Profile",
      subject: "Subject:",
      cvVersion: (hashPrefix, rev) => `CV version: ${hashPrefix} · Revision ${rev}`,
      consentText: "I verified that this email address was published by the employer and I approve sending only this message and CV to this recipient.",
      mailDisabled: "Email sending is disabled in the app configuration.",
      backToEdit: "Back to edit",
      approveAndSend: "Approve & send this application",
      portalHint: "If the listing only accepts applications on its own portal or LinkedIn, use the link above and copy your message. We never guess emails or auto-fill external forms.",
      uploadCvFirst: "Upload your CV first in Profile & CV.",
      cvSelectLabel: "CV for this application",
      cvSelectPlaceholder: "Choose a CV",
      aiReadyHint: "AI adapts the cover letter to this posting using only facts from your CV. You can edit it afterwards.",
      aiMissingKeyHint: "Set ANTHROPIC_API_KEY to draft with AI. In the meantime, you can use the template.",
      aiRewrite: "Regenerate with AI",
      aiWrite: "Draft with AI",
      aiFitLabel: "Match assessment:",
      aiGapsLabel: "Requested by the posting but not shown in your CV:",
      recipientLabel: "Employer's published email (optional to save)",
      recipientPlaceholder: "Copy it from the posting; never guessed or fabricated",
      contactSourceLabel: "URL where you verified this email",
      subjectLabel: "Subject",
      bodyLabel: "Your message",
      saveAndPreview: "Save & preview draft",
      notSentYet: "Nothing is sent at this step.",
      saveError: "Could not save draft.",
      approveError: "Check Applications history before retrying.",
      aiError: "Could not generate AI draft."
    },
    importModal: {
      title: "Add a job listing",
      helpBase: "Add any type of job — trades (street sweeper, cleaning, maintenance), beauty (manicurist, barber), customer service, logistics, admin, or IT. Paste the URL if online, or leave it blank for local/in-person postings.",
      categoryLabel: "Job category",
      categoryAuto: "Auto-detect from title & description",
      urlLabel: "Job posting URL (optional for local / in-person jobs)",
      urlPlaceholder: "https://… (optional)",
      titleLabel: "Job title",
      titlePlaceholder: "e.g. Street Sweeper, Manicurist, Customer Service, Software Engineer",
      companyLabel: "Company / Employer (optional)",
      locationLabel: "Location",
      locationPlaceholder: "e.g. Buenos Aires, Argentina / Madrid, Spain / Remote",
      salaryLabel: "Listed salary (optional)",
      descriptionLabel: "Description",
      descriptionPlaceholder: "Hours, requirements, tasks, shift, contact info...",
      consentText: "I confirm this is a real job posting and I have permission to save these notes.",
      submitBtn: "Save job",
      invalidUrl: "If provided, the URL must be a valid public HTTPS link."
    }
  },
  es: {
    docTitle: "OpenJobs · Búsqueda laboral",
    languageLabel: "Idioma",
    loading: "Preparando tus oportunidades…",
    genericError: "No se pudo completar la operación.",
    categories: {
      backend: "Backend",
      frontend: "Frontend",
      fullstack: "Full Stack",
      datos: "Datos / BI / SQL",
      devops: "DevOps / Cloud",
      mobile: "Mobile",
      ia: "IA / ML / LLM",
      atencion: "Atención al público y Ventas",
      oficios: "Oficios y Mantenimiento",
      belleza: "Estética y Cuidado Personal",
      logistica: "Logística y Reparto",
      administracion: "Administración, Salud y Educación",
      otros: "Otros rubros"
    },
    seniorities: {
      any: "Cualquier nivel",
      junior: "Junior / Trainee",
      mid: "Semi-Senior / Mid",
      senior: "Senior",
      lead: "Lead / Staff / Architect"
    },
    areas: {
      Remoto: "Remoto",
      Europa: "Europa",
      Latinoamérica: "Latinoamérica",
      "EE.UU. / Canadá": "EE.UU. / Canadá",
      Local: "Local"
    },
    cvVariants: {
      general: "CV general",
      internacional: "CV internacional / inglés",
      especializado: "CV especializado (IA / Datos / Cloud)"
    },
    payLabel: {
      usd_eur: "Paga en USD/EUR",
      otra: "Sueldo publicado",
      sin_informar: "Sueldo sin informar"
    },
    regionsNone: "Sin regiones",
    nav: {
      ariaLabel: "Principal",
      workspace: "TU ESPACIO",
      ofertas: "Oportunidades",
      guardadas: "Guardadas",
      historial: "Postulaciones",
      perfil: "Perfil y CV"
    },
    sidebar: {
      careTitle: "Datos cifrados por usuario.",
      careBody: "Tu perfil, email, CVs y borradores se guardan cifrados (AES-256-GCM); nadie puede verlos en texto plano y nada se envía sin tu aprobación.",
      guestMode: "Modo sin registro",
      defaultHeadline: "Perfil laboral",
      signInOrUp: "Ingresar o crear cuenta",
      logout: "Cerrar sesión"
    },
    topbar: {
      localFirst: place => `Local primero (${place})`,
      remoteFirst: "Remoto primero",
      customSearch: "Búsqueda personalizada"
    },
    demoBanner: {
      title: "Búsqueda libre sin registro.",
      body: "Elegí tu stack y buscá ofertas reales ahora mismo. Si creás una cuenta, todos tus datos, CVs y borradores se guardan cifrados por usuario (AES-256-GCM) para que nadie pueda verlos.",
      cta: "Ingresar / Crear cuenta"
    },
    pageHead: {
      defaultEyebrow: "PERFIL LABORAL CONFIGURABLE",
      titleProfile: "Perfil, rubros y CV.",
      titleHistory: "Postulaciones y búsquedas.",
      titleSaved: "Las que te interesaron.",
      titleGuest: "Buscá tu próximo trabajo.",
      titleUser: name => `Tu próximo trabajo, ${name}.`,
      subProfile: "Configurá tus oficios, habilidades, experiencia, regiones y CV.",
      subHistory: "Revisá tus envíos y el estado de las búsquedas.",
      subDefault: "Ordenadas automáticamente según tu perfil, rubros y regiones.",
      searchNow: "Buscar ahora",
      addJobBtn: "Agregar trabajo",
      greetingFallback: "Hola"
    },
    quickSearch: {
      ariaLabel: "Búsqueda rápida por rubro o habilidades",
      titleGuest: "Elegí tu rubro o stack y buscá sin registrarte",
      titleUser: "Búsqueda rápida por puesto, descripción o zona",
      subtitle: "Búsqueda en vivo en Talent.com, ATS (Greenhouse / Ashby / Lever), Get on Board, Himalayas, Jobicy, Remotive y Arbeitnow",
      skillsAria: "Puesto, descripción o habilidades",
      skillsPlaceholder: "Puesto o descripción (ej. vendedor de ropa, ayudante de cocina, manicurista...)",
      localAria: "País, ciudad o zona local",
      localPlaceholder: "Zona, ciudad o país (ej. Palermo, Zona Oeste, Córdoba, Argentina)",
      seniorityAria: "Experiencia",
      submit: "Buscar trabajos"
    },
    stats: {
      ariaLabel: "Resumen",
      fresh: "oportunidades nuevas",
      saved: "guardadas para después",
      sent: "postulaciones enviadas"
    },
    offers: {
      titleSaved: "Tu selección",
      titleDefault: "Oportunidades para vos",
      subtitle: "Ordenadas por modalidad, stack y moneda de pago.",
      count: n => `${n} ${n === 1 ? "oferta" : "ofertas"}`,
      categoryAria: "Categoría",
      allCategories: "Todas",
      searchAria: "Buscar en ofertas",
      searchPlaceholder: "Puesto, descripción, empresa o zona",
      regionAria: "Filtrar por región",
      allRegions: "Todas las regiones",
      localOption: place => (place ? `Local (${place})` : "Local"),
      localBarLabel: "Tu zona / ciudad:",
      localBarPlaceholder: "País, ciudad o zona (ej. Palermo, Zona Oeste, Rosario, Argentina)",
      localBarSave: "Aplicar",
      hardCurrencyOnly: "Sólo ofertas que indican pago en USD o EUR",
      atsOnly: "Sólo vacantes directas de ATS (Greenhouse / Ashby / Lever)",
      addOffer: "¿Querés cargar otro trabajo (barrendero, manicurista, atención al público, LinkedIn, etc.)? Agregalo acá",
      emptyEyebrow: "PERFIL LABORAL PERSONALIZADO",
      emptyHasJobsTitle: "Probá con otros filtros.",
      emptyNoJobsTitle: "Las oportunidades aparecen acá.",
      emptyHasJobsBody: "No hay ofertas que coincidan con esta selección.",
      clearFilters: "Limpiar filtros",
      emptyGuestBody: "Elegí una plantilla o escribí tus rubros arriba para buscar en vivo, o apretá «Agregar trabajo» para cargar cualquier puesto local u online.",
      emptyUserBody: "Ajustá tu perfil en Perfil y CV, ejecutá una búsqueda o apretá «Agregar trabajo» para cargar cualquier oficio o puesto."
    },
    jobCard: {
      discardAria: "Descartar oferta",
      unsaveAria: "Quitar de guardadas",
      saveAria: "Guardar oferta",
      companyFallback: "Empresa sin informar",
      score: n => `Puntaje ${n}`,
      salaryFallback: "Sueldo a consultar",
      viewAndPrepare: "Ver y preparar"
    },
    rightRail: {
      dailyLabel: "BÚSQUEDA DIARIA",
      dailyTitleLine1: "Una vez por día.",
      dailyTitleLine2: "Sin repetidos.",
      scheduleLabel: "horario programado",
      sourcesPrefix: "Fuentes:",
      sourcesNone: "ninguna habilitada",
      dailyEnabled: "Búsqueda programada habilitada",
      dailyPending: "Pendiente de configurar",
      dailyNote: "Cada cuenta tiene su propio historial y deduplicación.",
      alertsTitle: "Las novedades, a tu email",
      alertsAuthorized: email => `Alertas autorizadas a ${email}.`,
      alertsHint: "Activá las alertas cuando quieras. Cada postulación se aprueba por separado.",
      alertsCta: "Configurar perfil y alertas",
      atsTitle: "Boards directos de ATS",
      atsSummary: (count, customCount) =>
        `${count} vacantes directas de ATS en tu panel · 14 empresas base${customCount > 0 ? ` + ${customCount} propias` : ""}.`,
      atsCta: "Administrar empresas ATS",
      exploreTitle: "También podés explorar",
      exploreBody: "Se abren en cada sitio usando tu stack principal. Si te interesa un aviso, agregalo con su enlace.",
      linkedinRemote: "LinkedIn (remoto)",
      linkedinJobs: "LinkedIn Empleos",
      indeedJobs: "Indeed",
      computrabajo: "Computrabajo (Local / LATAM)",
      getOnBoard: "Get on Board (LATAM)",
      weWorkRemotely: "We Work Remotely",
      googleJobs: "Google Jobs",
      lastCheck: (when, state) => `Última búsqueda: ${when} · ${state}`,
      lastCheckNone: "Todavía no se ejecutó la primera búsqueda.",
      runState: {
        completed: "completada",
        partial: "parcial",
        running: "en curso / revisar",
        failed: "fallida"
      }
    },
    footer: {
      left: "Stack configurable. Vos aprobás cada envío.",
      right: "Datos personales, CVs y borradores cifrados por usuario (AES-256-GCM)"
    },
    toast: {
      closeAria: "Cerrar mensaje",
      guestFound: n => `Encontramos ${n} ofertas compatibles con tu perfil.`,
      guestFoundFallbackAll: (n, place) =>
        place
          ? `Encontramos ${n} ofertas (sin coincidencias locales en "${place}" por ahora; mostrando todas las regiones).`
          : `Encontramos ${n} ofertas (sin resultados locales por ahora; mostrando todas las regiones).`,
      guestNone: "No hubo ofertas compatibles. Probá con otros rubros, habilidades o regiones.",
      localSaved: place => `Región local configurada en "${place}".`,
      localCleared: "Se limpió la región local.",
      searchError: "No se pudo completar la búsqueda.",
      needAccount: "Creá una cuenta o ingresá para guardar CVs, borradores y envíos en tu cuenta.",
      actionError: "No se pudo completar.",
      searchFailedFallback: "La búsqueda no se completó. Revisá el historial.",
      searchDone: "Búsqueda terminada. Las nuevas oportunidades ya están en el panel.",
      guestProfileSaved: "Perfil guardado en este navegador. Ya podés buscar ofertas.",
      unsaved: "Quitada de guardadas.",
      savedGuest: "Oferta guardada en esta sesión.",
      saved: "Oferta guardada.",
      discarded: "Oferta descartada.",
      applicationConfirmed: "Postulación confirmada por el proveedor. Podés verla en Postulaciones.",
      importDone: "Trabajo guardado. Si ya existía, conservamos una sola copia.",
      guestImportDone: "Trabajo agregado al panel en esta sesión.",
      retryConfirmed: "Envío confirmado.",
      profileSaved: "Perfil guardado.",
      cvSaved: "CV guardado de forma privada."
    },
    auth: {
      eyebrow: "OPENJOBS · PLATAFORMA MULTI-USUARIO",
      heroLine1: "Tu búsqueda",
      heroLine2: "laboral,",
      heroEm: "a tu medida.",
      heroBodyLine1: "Elegí tus rubros, habilidades y zona local o remota. Filtrá ruido automáticamente,",
      heroBodyLine2: "redactá cartas con IA desde tu CV real y aprobá cada envío.",
      tagStack: "Búsqueda local, remota y ATS",
      tagEncrypted: "Datos y CVs cifrados por usuario (AES-256-GCM)",
      tagAi: "Borradores con IA",
      loginTitle: "Bienvenido.",
      registerTitle: "Creá tu cuenta.",
      loginSub: "Ingresá con tu cuenta para ver tus oportunidades.",
      registerSub: "Configurá tu perfil IT y empezá a buscar en minutos.",
      tabLogin: "Ingresar",
      tabRegister: "Crear cuenta",
      nameLabel: "Nombre y apellido",
      namePlaceholder: "Ej. Ana Gómez",
      emailLabel: "Email",
      emailPlaceholder: "tu@email.com",
      passwordLabel: "Contraseña",
      passwordPlaceholderNew: "Mínimo 8 caracteres",
      passwordPlaceholderCurrent: "Ingresá tu contraseña",
      submitLogin: "Entrar",
      submitRegister: "Crear cuenta y entrar",
      guestCta: "Buscar trabajos sin registrarse",
      privacyTitle: "Privacidad real:",
      privacyBody: "tu nombre, email, perfil, CVs y borradores se guardan cifrados con clave única por usuario (AES-256-GCM) y nunca en texto plano.",
      authError: "No se pudo completar el acceso."
    },
    profile: {
      title: "Tu perfil laboral y rubros",
      subtitle: "Usamos estas reglas para filtrar y puntuar ofertas de IT, oficios, estética, atención al público y más.",
      presetsTitle: "Plantillas rápidas de rubros y stacks:",
      nameLabel: "Nombre",
      headlineLabel: "Rol / Oficio / Titular",
      headlinePlaceholder: "Ej. Atención al público, Manicurista, Barrendero, Backend Engineer",
      emailLabel: "Tu email (para respuestas y alertas)",
      emailPlaceholder: "tu@email.com",
      phoneLabel: "Teléfono (opcional)",
      bioLabel: "Resumen breve (plantilla sin IA)",
      bioPlaceholder: "Ej. 5 años de experiencia en atención al público, estética, mantenimiento o desarrollo.",
      primarySkillsLabel: "Oficios o habilidades principales (separadas por coma)",
      primarySkillsPlaceholder: "Ej. Atención al público, Manicurista, Barrendero, TypeScript",
      bonusSkillsLabel: "Habilidades extra (suman puntaje)",
      bonusSkillsPlaceholder: "Ej. Manejo de caja, Uñas esculpidas, Registro de conducir, AWS",
      excludeLabel: "Palabras a excluir en títulos",
      excludePlaceholder: "Ej. Ad honorem, Pasantía, WordPress",
      atsBoardsLabel: "Empresas en ATS (Greenhouse / Ashby / Lever, separadas por coma)",
      atsBoardsPlaceholder: "Ej. greenhouse:anthropic, ashby:openai, lever:empresa o URL del board",
      atsBoardsHelp: "Ya consultamos 14 boards reales de Greenhouse y Ashby (Vercel, Stripe, GitLab, Cloudflare, Figma, Linear, Supabase, Notion, etc.). Sumá acá cualquier empresa extra que quieras seguir.",
      seniorityLabel: "Nivel de experiencia buscado",
      categoriesTitle: "Rubros y categorías activas:",
      regionsTitle: "Modalidad y regiones:",
      remoteCheck: "Incluir puestos 100% remotos (siempre con prioridad)",
      europeCheck: "Incluir Europa (presencial / híbrido)",
      latamCheck: "Incluir Latinoamérica",
      usCanadaCheck: "Incluir EE. UU. / Canadá",
      localCountryLabel: "País o ciudad local (opcional)",
      localCountryPlaceholder: "Ej. Argentina, España, México, Madrid",
      permitsTitle: "Permisos de trabajo:",
      euPermitCheck: "Tengo permiso de trabajo en la Unión Europea",
      usPermitCheck: "Tengo permiso de trabajo en EE. UU.",
      alertsCheck: "Recibir un resumen por email con nuevas ofertas",
      alertsConsent: "Autorizo alertas al correo indicado. Cada postulación requiere otra aprobación.",
      saveBtn: "Guardar mi perfil",
      cvsTitle: "Tus CV",
      cvsSubtitle: "Cargá hasta 3 variantes de tu CV en PDF o DOCX (general, internacional/inglés y especializado).",
      noFileYet: "Todavía sin archivo",
      downloadAndReview: "Descargar y revisar",
      replaceFile: "Cambiar",
      uploadFile: "Cargar",
      cvHelp: "PDF o DOCX de hasta 2 MB. Se guardan cifrados con AES-256-GCM y sólo son accesibles desde tu cuenta.",
      aiNote: "Para redactar el borrador, la IA lee el CV elegido y el aviso. Sólo usa lo que figura en tu CV: lo que el aviso pide y tu CV no muestra aparece como brecha, no en la carta.",
      statusTitle: "Estado de la configuración",
      statusItems: {
        database: "Base de datos",
        source: "Fuentes de búsqueda",
        search: "Búsqueda habilitada",
        ai: "Redacción con IA",
        mail: "Correo habilitado",
        cvKey: "Cifrado de CV"
      },
      ready: "listo",
      pending: "pendiente",
      statusFooter: (sources, email) => `Fuentes activas para tu perfil: ${sources}. Cuenta: ${email || "—"}.`,
      sourcesNone: "ninguna"
    },
    history: {
      deliveriesTitle: "Historial de envíos",
      deliveriesSubtitle: "Incluye alertas y postulaciones que aprobaste.",
      deliveriesEmpty: "Todavía no hay envíos. Cada postulación aparecerá acá.",
      stateSent: "Aceptado por el proveedor",
      stateUncertain: "Resultado incierto",
      stateRunning: "En curso / revisar",
      kindApplication: "Postulación",
      kindDigest: "Alerta",
      viewSentContent: "Ver contenido enviado",
      downloadApprovedCv: "Descargar el CV aprobado",
      reviewSafeRetry: "Revisar reintento seguro",
      resendId: id => `ID de Resend: ${id}`,
      referenceId: id => `Referencia: ${id}`,
      runsTitle: "Búsquedas realizadas",
      runsEmpty: "Tu primera búsqueda aparecerá acá.",
      runStateCompleted: "Completada",
      runStatePartial: "Parcial",
      runStateFailed: "Fallida",
      runStateRunning: "En curso / revisar",
      runsCounts: (found, added) => `${found} recibidos · ${added} nuevos guardados`,
      runsFallbackDetail: "Si lleva más de 6 minutos, revisá los registros y repetí la búsqueda."
    },
    modal: {
      closeAria: "Cerrar ventana"
    },
    retryModal: {
      title: "Revisar el mismo envío",
      to: "Para:",
      subject: "Asunto:",
      downloadCv: "Descargar el CV aprobado",
      help: "Se conserva exactamente el envío original. Sólo se permite reintentar dentro de las primeras 23 horas y después de 2 minutos.",
      confirmBtn: "Confirmo reintentar este envío"
    },
    draftModal: {
      titlePreview: "Revisá antes de aprobar",
      companyFallback: "Empresa sin informar",
      viewPosting: source => `Ver aviso en ${source}`,
      manualEntryBadge: "Carga manual",
      guestNote: "Podés postularte directo en el sitio original usando el enlace de arriba. Si creás una cuenta, también podés guardar tus CVs cifrados, redactar cartas con IA y enviar postulaciones desde acá.",
      goToPosting: source => `Ir al aviso en ${source}`,
      createOrSignIn: "Crear cuenta / Ingresar",
      alreadyApproved: "Esta oferta ya tiene una postulación aprobada. Revisá su estado en Postulaciones.",
      loadingDraft: "Cargando borrador…",
      to: "Para:",
      missingRecipient: "Falta un destinatario",
      from: "De:",
      missingSender: "Falta configurar el remitente",
      replyTo: "Responder a:",
      missingReplyTo: "Falta tu email en Perfil",
      subject: "Asunto:",
      cvVersion: (hashPrefix, rev) => `Versión del CV: ${hashPrefix} · Revisión ${rev}`,
      consentText: "Verifiqué que este email está publicado por el empleador y apruebo enviar únicamente este texto y este CV a este destinatario.",
      mailDisabled: "Los envíos de correo están desactivados en la configuración de la app.",
      backToEdit: "Volver a editar",
      approveAndSend: "Aprobar y enviar esta postulación",
      portalHint: "Si el aviso sólo permite postularse en su portal o en LinkedIn, usá el enlace de arriba y copiá la carta. No inventamos emails ni completamos formularios externos.",
      uploadCvFirst: "Cargá primero tu CV en Perfil y CV.",
      cvSelectLabel: "CV para esta postulación",
      cvSelectPlaceholder: "Elegí un CV",
      aiReadyHint: "La IA adapta la carta a este aviso usando sólo lo que dice tu CV. Después podés editarla.",
      aiMissingKeyHint: "Configurá ANTHROPIC_API_KEY para redactar con IA. Mientras tanto, usá la plantilla.",
      aiRewrite: "Volver a redactar",
      aiWrite: "Redactar con IA",
      aiFitLabel: "Compatibilidad:",
      aiGapsLabel: "Lo que el aviso pide y tu CV no muestra:",
      recipientLabel: "Email publicado por el empleador (opcional para guardar)",
      recipientPlaceholder: "Copialo del aviso; no se deduce ni se inventa",
      contactSourceLabel: "Enlace donde verificaste ese email",
      subjectLabel: "Asunto",
      bodyLabel: "Tu mensaje",
      saveAndPreview: "Guardar y ver borrador",
      notSentYet: "Este paso todavía no envía nada.",
      saveError: "No se pudo guardar.",
      approveError: "Revisá el historial antes de reintentar.",
      aiError: "No se pudo generar el borrador."
    },
    importModal: {
      title: "Agregar un trabajo",
      helpBase: "Cargá cualquier tipo de trabajo: oficios (barrendero, limpieza, mantenimiento), estética (manicurista, peluquería), atención al público, logística, administración o IT. Pegá el enlace si es online o dejalo vacío si es un aviso local.",
      categoryLabel: "Rubro / Categoría",
      categoryAuto: "Detectar automáticamente según título y descripción",
      urlLabel: "Enlace del aviso (opcional para trabajos locales o presenciales)",
      urlPlaceholder: "https://… (opcional)",
      titleLabel: "Puesto / Oficio",
      titlePlaceholder: "Ej. Barrendero, Manicurista, Atención al público, Software Engineer",
      companyLabel: "Empresa / Comercio / Empleador (opcional)",
      locationLabel: "Ubicación",
      locationPlaceholder: "Ej. Buenos Aires, Argentina / Madrid, España / Remoto",
      salaryLabel: "Sueldo publicado (opcional)",
      descriptionLabel: "Descripción",
      descriptionPlaceholder: "Horarios, tareas, requisitos, turno, datos de contacto…",
      consentText: "Confirmo que es un aviso real y tengo permiso para guardar esta información.",
      submitBtn: "Guardar trabajo",
      invalidUrl: "Si ingresás un enlace, debe ser una URL HTTPS pública válida."
    }
  }
};
