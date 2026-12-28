import { z } from "zod";
import { canonicalUrl } from "./rules";
import { CATEGORIES, CV_VARIANTS, SENIORITIES } from "./types";

const line = (max: number) =>
  z.string().trim().min(1).max(max).refine(s => !/[\r\n\u0000]/.test(s), "Line breaks are not allowed.");

export const email = z
  .email()
  .max(254)
  .transform(s => s.trim().toLowerCase())
  .refine(s => !/[\r\n,;\u0000]/.test(s), "Enter a single email address.");

export const publicUrl = z.string().max(2048).transform((s, ctx) => {
  try {
    return canonicalUrl(s);
  } catch {
    ctx.addIssue({ code: "custom", message: "A public HTTPS link is required." });
    return z.NEVER;
  }
});

const skillList = z
  .array(z.string().trim().min(1).max(40).refine(s => !/[\r\n\u0000]/.test(s)))
  .max(25)
  .transform(arr => [...new Set(arr)]);

const atsBoardList = z
  .array(z.string().trim().min(1).max(160).refine(s => !/[\r\n\u0000]/.test(s)))
  .max(20)
  .transform(arr => [...new Set(arr)]);
export const registerSchema = z.object({
  name: line(100),
  email,
  password: z.string().min(8, "Password must be at least 8 characters long.").max(256)
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(256)
});

export const settingsSchema = z
  .object({
    name: line(100),
    email: z.union([email, z.literal("")]),
    phone: z.string().trim().max(50),
    headline: z.string().trim().max(100),
    bio: z.string().trim().max(600),
    alertsEnabled: z.boolean(),
    primarySkills: skillList,
    bonusSkills: skillList,
    excludeKeywords: skillList,
    categories: z.array(z.enum(CATEGORIES)).min(1, "Select at least one IT category."),
    seniority: z.enum(SENIORITIES),
    remote: z.boolean(),
    europe: z.boolean(),
    latam: z.boolean(),
    usCanada: z.boolean(),
    localCountry: z.string().trim().max(80),
    euWorkPermit: z.boolean(),
    usWorkPermit: z.boolean(),
    atsBoards: atsBoardList.optional().default([]),
    alertConsent: z.boolean().optional()
  })
  .refine(s => !s.alertsEnabled || !!s.email, "Enter your email address to receive alerts.")
  .refine(s => s.remote || s.europe || s.latam || s.usCanada || !!s.localCountry, "Enable at least one region or work mode.");

export const publicSearchSchema = z
  .object({
    primarySkills: skillList,
    bonusSkills: skillList,
    excludeKeywords: skillList,
    categories: z.array(z.enum(CATEGORIES)).min(1, "Select at least one IT category."),
    seniority: z.enum(SENIORITIES),
    remote: z.boolean(),
    europe: z.boolean(),
    latam: z.boolean(),
    usCanada: z.boolean(),
    localCountry: z.string().trim().max(80),
    euWorkPermit: z.boolean(),
    usWorkPermit: z.boolean(),
    atsBoards: atsBoardList.optional().default([])
  })
  .refine(s => s.remote || s.europe || s.latam || s.usCanada || !!s.localCountry, "Enable at least one region or work mode.");

export const draftSchema = z.object({
  revision: z.number().int().min(0),
  recipient: z.union([email, z.literal("")]),
  contactSource: z.union([publicUrl, z.literal("")]),
  subject: line(250),
  body: z.string().trim().min(20).max(12000),
  cvId: z.uuid()
});

export const approveSchema = z.object({
  revision: z.number().int().min(1),
  reviewToken: z.string().min(20).max(200),
  consent: z.enum(["APPROVE THIS APPLICATION", "APRUEBO ESTA POSTULACION"]),
  contactVerified: z.literal(true)
});

export const importSchema = z.object({
  url: z.union([publicUrl, z.literal("")]).default(""),
  title: line(250),
  company: z.string().trim().max(160).default(""),
  location: line(200),
  salary: z.string().trim().max(150).default(""),
  category: z.enum(CATEGORIES).optional(),
  description: z.string().trim().min(10).max(10000),
  sourceConsent: z.literal(true)
});

export const categorySchema = z.enum(CV_VARIANTS);

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function cvContentType(filename: string) {
  return filename.toLowerCase().endsWith(".docx") ? DOCX_MIME : "application/pdf";
}

export function validateCv(bytes: Buffer, filename: string) {
  const lower = filename.toLowerCase();
  if (bytes.length > 2 * 1024 * 1024 || bytes.length < 10) throw new Error("CV must be at most 2 MB.");
  if (lower.endsWith(".pdf")) {
    if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("Upload a valid PDF file.");
    if (!bytes.subarray(Math.max(0, bytes.length - 1024)).includes(Buffer.from("%%EOF"))) throw new Error("The PDF file appears incomplete.");
  } else if (lower.endsWith(".docx")) {
    if (bytes.length < 22 || !bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) throw new Error("Upload a valid DOCX file.");
    if (bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) === -1) throw new Error("The DOCX file appears incomplete.");
    if (!bytes.includes(Buffer.from("[Content_Types].xml")) || !bytes.includes(Buffer.from("word/"))) throw new Error("Upload a valid DOCX file.");
  } else {
    throw new Error("Upload a valid PDF or DOCX file.");
  }
  return filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
}
