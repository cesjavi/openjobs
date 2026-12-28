import { describe, expect, it } from "vitest";
import { classify, classifyManual, DEFAULT_PROFILE, canonicalUrl, identityKeys, manualJobUrl } from "@/lib/rules";
import { extractTalentJobs, resolveTalentTarget } from "@/lib/sources/talent";
import type { CandidateJob, SearchProfile } from "@/lib/types";

const makeJob = (overrides: Partial<CandidateJob> = {}): CandidateJob => ({
  source: "Remotive",
  sourceId: "1",
  url: "https://example.com/jobs/1?utm_source=test",
  title: "Senior TypeScript Backend Engineer",
  company: "Acme Corp",
  location: "Remote · Worldwide",
  description: "We are looking for a Senior Engineer with TypeScript, Node.js, PostgreSQL and AWS experience. Salary: $120k USD.",
  salary: "$120k USD",
  ...overrides
});

describe("IT configurable rules", () => {
  it("classifies a TypeScript/Node.js profile and boosts bonus skills + USD pay", () => {
    const res = classify(makeJob(), DEFAULT_PROFILE);
    expect(res).not.toBeNull();
    expect(res!.category).toBe("backend");
    expect(res!.area).toBe("Remoto");
    expect(res!.pay).toBe("usd_eur");
    expect(res!.score).toBeGreaterThanOrEqual(90);
  });

  it("adapts dynamically to a Python / AI profile", () => {
    const pyProfile: SearchProfile = {
      ...DEFAULT_PROFILE,
      primarySkills: ["Python", "LLM", "FastAPI"],
      bonusSkills: ["RAG", "PyTorch"],
      categories: ["ia", "backend"],
      seniority: "senior"
    };
    const aiJob = makeJob({
      title: "Senior AI Engineer (Python / LLM)",
      description: "Build RAG pipelines and multi-agent systems with Python, FastAPI and PyTorch."
    });
    const res = classify(aiJob, pyProfile);
    expect(res).not.toBeNull();
    expect(res!.category).toBe("ia");

    // Non-matching stack should be rejected
    const rubyJob = makeJob({ title: "Senior Ruby on Rails Developer", description: "Ruby, Rails, Sidekiq." });
    expect(classify(rubyJob, pyProfile)).toBeNull();
  });

  it("respects seniority and excludeKeywords", () => {
    const seniorProfile: SearchProfile = { ...DEFAULT_PROFILE, seniority: "senior", excludeKeywords: ["WordPress", "QA"] };
    expect(classify(makeJob({ title: "Junior TypeScript Developer" }), seniorProfile)).toBeNull();
    expect(classify(makeJob({ title: "QA Automation TypeScript" }), seniorProfile)).toBeNull();

    const juniorProfile: SearchProfile = { ...DEFAULT_PROFILE, seniority: "junior" };
    expect(classify(makeJob({ title: "Junior TypeScript Developer" }), juniorProfile)).not.toBeNull();
  });

  it("supports custom localCountry and work permits", () => {
    const spainProfile: SearchProfile = {
      ...DEFAULT_PROFILE,
      remote: false,
      europe: false,
      latam: false,
      localCountry: "Madrid",
      euWorkPermit: true
    };
    const madridJob = makeJob({ location: "Madrid, Spain (Hybrid)" });
    const res = classify(madridJob, spainProfile);
    expect(res).not.toBeNull();
    expect(res!.area).toBe("Local");
  });

  it("strips tracking params in canonicalUrl and generates stable identityKeys", () => {
    expect(canonicalUrl("https://example.com/jobs/1/?utm_source=x&fbclid=y")).toBe("https://example.com/jobs/1");
    const keys = identityKeys(makeJob());
    expect(keys.length).toBeGreaterThanOrEqual(2);
  });

  it("supports general non-IT jobs like barrendero, manicurista, and atención al público", () => {
    const tradesProfile: SearchProfile = {
      ...DEFAULT_PROFILE,
      primarySkills: ["Barrendero", "Limpieza"],
      bonusSkills: ["Turno mañana"],
      categories: ["oficios"],
      remote: false,
      latam: true,
      localCountry: "Buenos Aires"
    };
    const sweeper = classify(
      makeJob({
        title: "Barrendero / Limpieza Urbana",
        location: "Buenos Aires, Argentina",
        description: "Se busca barrendero para turno mañana en vía pública.",
        salary: ""
      }),
      tradesProfile
    );
    expect(sweeper).not.toBeNull();
    expect(sweeper!.category).toBe("oficios");

    const beautyManual = classifyManual(
      makeJob({
        url: manualJobUrl("Manicurista", "Studio Nails", "Córdoba, Argentina"),
        title: "Manicurista con experiencia en semipermanente",
        company: "Studio Nails",
        location: "Córdoba, Argentina",
        description: "Atención en salón de estética, uñas esculpidas y pedicura.",
        salary: ""
      }),
      DEFAULT_PROFILE
    );
    expect(beautyManual.category).toBe("belleza");
    expect(beautyManual.area).toBe("Latinoamérica");

    const csManual = classifyManual(
      makeJob({
        url: manualJobUrl("Atención al público", "Panadería Central", "Mendoza"),
        title: "Atención al público y caja",
        company: "Panadería Central",
        location: "Mendoza",
        description: "Atención al cliente en mostrador y manejo de caja.",
        salary: ""
      }),
      DEFAULT_PROFILE
    );
    expect(csManual.category).toBe("atencion");

    const customManual = classifyManual(
      makeJob({
        url: manualJobUrl("Paseador de perros", "", "Rosario"),
        title: "Paseador de perros",
        company: "",
        location: "Barrio Norte",
        description: "Paseo diario de mascotas en zona céntrica.",
        salary: ""
      }),
      DEFAULT_PROFILE
    );
    expect(customManual.category).toBe("otros");
    expect(customManual.area).toBe("Local");

    // Bilingual synonym matching: Spanish beauty preset matches live English beauty jobs from Himalayas
    const beautyProfile: SearchProfile = {
      ...DEFAULT_PROFILE,
      primarySkills: ["Manicurista", "Manicura", "Peluquería", "Estética"],
      categories: ["belleza", "atencion"],
      remote: true
    };
    const sallyJob = classify(
      makeJob({
        source: "Himalayas",
        title: "Licensed Colorist - Sally Beauty",
        company: "Sally Beauty",
        location: "Remote · Worldwide",
        description: "Valid cosmetology license required. Beauty salon consultations and customer service.",
        salary: ""
      }),
      beautyProfile
    );
    expect(sallyJob).not.toBeNull();
    expect(sallyJob!.category).toBe("belleza");
  });

  it("extracts Talent.com RSC jobs and resolves local country hosts", () => {
    expect(resolveTalentTarget({ ...DEFAULT_PROFILE, localCountry: "Buenos Aires" }).host).toBe("ar.talent.com");
    expect(resolveTalentTarget({ ...DEFAULT_PROFILE, localCountry: "Madrid" }).host).toBe("es.talent.com");
    expect(resolveTalentTarget({ ...DEFAULT_PROFILE, localCountry: "CDMX" }).host).toBe("mx.talent.com");

    const rscSnippet = String.raw`self.__next_f.push([1,"[\"$\",\"$L2d\",null,{\"jobs\":[{\"id\":\"534434827088693222\",\"source_title\":\"Manicura Lashista Depiladora\",\"source_location\":\"Almagro . CABA, Argentina\",\"enrich_company_name\":\"Consalida\",\"enrich_geo_region1\":\"Buenos Aires\",\"source_jobdesc_text\":\"SPA urbano en Almagro\"}]}]"])`;
    const extracted = extractTalentJobs(rscSnippet);
    expect(extracted).toHaveLength(1);
    expect((extracted[0] as { source_title: string }).source_title).toBe("Manicura Lashista Depiladora");
  });

  it("matches multi-word job descriptions, gender stems, and Argentine zones/neighborhoods", () => {
    const descProfile: SearchProfile = {
      ...DEFAULT_PROFILE,
      primarySkills: ["vendedor de ropa"],
      localCountry: "Palermo"
    };
    const vendedora = classify(
      makeJob({
        source: "Talent.com",
        title: "Vendedora Local de Indumentaria",
        location: "CABA, Buenos Aires, Argentina",
        description: "Atención al público y ventas en local de ropa en Palermo.",
        salary: "",
        localHint: true
      }),
      descProfile
    );
    expect(vendedora).not.toBeNull();
    expect(vendedora!.area).toBe("Local");
    expect(vendedora!.category).toBe("atencion");

    const zonaOesteProfile: SearchProfile = {
      ...DEFAULT_PROFILE,
      primarySkills: ["cajero"],
      localCountry: "Zona Oeste"
    };
    const cajeraMoron = classify(
      makeJob({
        source: "Talent.com",
        title: "Cajera para Supermercado",
        location: "Morón, Buenos Aires, Argentina",
        description: "Manejo de caja y atención en sucursal Morón.",
        salary: "",
        localHint: true
      }),
      zonaOesteProfile
    );
    expect(cajeraMoron).not.toBeNull();
    expect(cajeraMoron!.area).toBe("Local");

    const palermoTarget = resolveTalentTarget({ ...DEFAULT_PROFILE, localCountry: "Palermo" });
    expect(palermoTarget.host).toBe("ar.talent.com");
    expect(palermoTarget.broadLocation).toBe("Buenos Aires");

    const quilmesTarget = resolveTalentTarget({ ...DEFAULT_PROFILE, localCountry: "Quilmes" });
    expect(quilmesTarget.host).toBe("ar.talent.com");
    expect(quilmesTarget.broadLocation).toBe("Buenos Aires");
  });
});
