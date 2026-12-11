import { describe, expect, it, beforeAll } from "vitest";
import {
  blindIndex,
  decryptCv,
  decryptText,
  encryptCv,
  encryptText,
  hashPassword,
  issueSession,
  parseSession,
  validPassword
} from "@/lib/crypto";

beforeAll(() => {
  process.env.SESSION_SECRET = "a".repeat(64);
  process.env.CV_ENCRYPTION_KEY = "b".repeat(64);
});

describe("crypto & per-user encryption", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const h = hashPassword("SuperSecret123!");
    expect(h.startsWith("scrypt:")).toBe(true);
    expect(validPassword("SuperSecret123!", h)).toBe(true);
    expect(validPassword("WrongPassword", h)).toBe(false);
  });

  it("issues and parses user-scoped sessions", () => {
    const uid = "11111111-1111-4111-8111-111111111111";
    const token = issueSession(uid);
    expect(parseSession(token)).toEqual({ userId: uid });
    expect(parseSession(`${token}tampered`)).toBeNull();
  });

  it("encrypts CVs and text with per-user HKDF keys and blocks cross-user decryption", () => {
    const alice = "11111111-1111-4111-8111-111111111111";
    const bob = "22222222-2222-4222-8222-222222222222";

    const raw = Buffer.from("%PDF-1.7\nhello world\n%%EOF");
    const encCv = encryptCv(alice, raw);
    expect(encCv).not.toContain("hello world");
    expect(decryptCv(alice, encCv).equals(raw)).toBe(true);
    expect(() => decryptCv(bob, encCv)).toThrow();

    const encEmail = encryptText(alice, "user:email", "alice@example.com");
    expect(encEmail).not.toContain("alice@example.com");
    expect(decryptText(alice, "user:email", encEmail)).toBe("alice@example.com");
    expect(() => decryptText(bob, "user:email", encEmail)).toThrow();

    expect(blindIndex("Alice@Example.com")).toBe(blindIndex("alice@example.com"));
    expect(blindIndex("alice@example.com")).not.toContain("alice");
  });
});
