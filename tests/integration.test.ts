import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";

const pg = new PGlite();

vi.mock("@/lib/db", () => ({
  q: async <T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> => {
    const res = await pg.query<T>(text, params);
    return res.rows;
  }
}));

import { authenticateUser, createUser, dashboard, getSettings, ingest } from "@/lib/store";
import { saveDraft, approveApplication } from "@/lib/applications";
import { encryptCv, encryptText } from "@/lib/crypto";
import { hash, manualJobUrl } from "@/lib/rules";
import { q } from "@/lib/db";

beforeAll(async () => {
  process.env.APP_URL = "http://127.0.0.1:3000";
  process.env.SESSION_SECRET = "1".repeat(64);
  process.env.CV_ENCRYPTION_KEY = "2".repeat(64);
  process.env.EMAIL_DELIVERY_ENABLED = "true";
  process.env.RESEND_API_KEY = "re_test_key";
  process.env.EMAIL_FROM = "jobs@openjobs.test";

  const sql = readFileSync(path.resolve(__dirname, "../db/001_init.sql"), "utf8");
  await pg.exec(sql);
});

describe("multi-user isolation, encryption at rest & application flow", () => {
  it("encrypts all personal data in PostgreSQL and isolates users completely", async () => {
    const alice = await createUser("Alice Dev", "alice@example.com", "password123");
    const bob = await createUser("Bob Ops", "bob@example.com", "password456");

    expect(await authenticateUser("alice@example.com", "password123")).toEqual(alice);
    expect(await authenticateUser("alice@example.com", "wrong")).toBeNull();

    const aliceSettings = await getSettings(alice.id);
    const bobSettings = await getSettings(bob.id);

    const jobUrl = "https://jobs.example.com/ts-senior";
    const job = {
      source: "Remotive",
      sourceId: "r-100",
      url: jobUrl,
      title: "Senior TypeScript Engineer",
      company: "TechCo",
      location: "Remote · Worldwide",
      description: "TypeScript, Node.js, React and PostgreSQL. $110k USD.",
      salary: "$110k USD"
    };

    const aIngest = await ingest(alice.id, job, aliceSettings);
    const bIngest = await ingest(bob.id, job, bobSettings);
    expect(aIngest.added).toBe(true);
    expect(bIngest.added).toBe(true);
    expect(aIngest.id).not.toBe(bIngest.id);

    const aDup = await ingest(alice.id, job, aliceSettings);
    expect(aDup.added).toBe(false);

    // Upload encrypted CV for Alice only
    const pdf = Buffer.from("%PDF-1.7\nAlice Secret CV\n%%EOF");
    const cvId = "33333333-3333-4333-8333-333333333333";
    await q(
      "INSERT INTO cvs(id, user_id, category, filename_enc, sha256, encrypted) VALUES($1, $2, 'general', $3, $4, $5)",
      [cvId, alice.id, encryptText(alice.id, "cv:filename", "alice_resume.pdf"), hash(pdf), encryptCv(alice.id, pdf)]
    );

    // Bob cannot use Alice's CV or save a draft on Alice's job
    await expect(
      saveDraft(bob.id, aIngest.id!, {
        revision: 0,
        recipient: "hr@techco.com",
        contactSource: jobUrl,
        subject: "Application",
        body: "Hello, I would like to apply for this position.",
        cvId
      })
    ).rejects.toThrow();

    // Alice saves and approves her draft
    const draft = await saveDraft(alice.id, aIngest.id!, {
      revision: 0,
      recipient: "hr@techco.com",
      contactSource: jobUrl,
      subject: "Application: Senior TypeScript Engineer",
      body: "Hello, I would like to apply for the Senior TypeScript Engineer role with my secret CV attached.",
      cvId
    });
    expect(draft).not.toBeNull();
    expect(draft!.filename).toBe("alice_resume.pdf");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "resend_msg_1" }), { status: 200, headers: { "Content-Type": "application/json" } })
    );

    const sent = await approveApplication(alice.id, draft!.id, {
      revision: draft!.revision,
      reviewToken: draft!.reviewToken!,
      consent: "APRUEBO ESTA POSTULACION",
      contactVerified: true
    });
    expect(sent.state).toBe("sent");
    expect(sent.providerId).toBe("resend_msg_1");
    fetchSpy.mockRestore();

    // Verify zero plaintext PII anywhere in raw PostgreSQL tables
    const rawDump = JSON.stringify({
      users: await q("SELECT * FROM users"),
      settings: await q("SELECT * FROM settings"),
      cvs: await q("SELECT * FROM cvs"),
      drafts: await q("SELECT * FROM drafts"),
      deliveries: await q("SELECT * FROM deliveries")
    });
    expect(rawDump).not.toContain("alice@example.com");
    expect(rawDump).not.toContain("Alice Dev");
    expect(rawDump).not.toContain("bob@example.com");
    expect(rawDump).not.toContain("alice_resume.pdf");
    expect(rawDump).not.toContain("hr@techco.com");
    expect(rawDump).not.toContain("secret CV attached");

    // Dashboard still decrypts cleanly for each user
    const aliceDash = await dashboard(alice.id);
    const bobDash = await dashboard(bob.id);
    expect(aliceDash.user.email).toBe("alice@example.com");
    expect(aliceDash.cvs[0]?.filename).toBe("alice_resume.pdf");
    expect(aliceDash.deliveries[0]?.payload.to).toEqual(["hr@techco.com"]);
    expect(bobDash.user.email).toBe("bob@example.com");
    expect(bobDash.cvs).toHaveLength(0);
    expect(bobDash.deliveries).toHaveLength(0);

    // Manual entry of non-IT local jobs without external URLs persists cleanly in PostgreSQL
    const manualUrl = manualJobUrl("Manicurista", "Bella Studio", "Buenos Aires");
    const manualRes = await ingest(
      bob.id,
      {
        source: "Manual entry",
        sourceId: hash(manualUrl),
        url: manualUrl,
        title: "Manicurista",
        company: "Bella Studio",
        location: "Buenos Aires",
        description: "Manicura semipermanente y atención en salón.",
        salary: ""
      },
      bobSettings,
      true
    );
    expect(manualRes.added).toBe(true);
    const bobAfter = await dashboard(bob.id);
    expect(bobAfter.jobs.some(j => j.title === "Manicurista" && j.category === "belleza")).toBe(true);
  });
});
