import "server-only";
import { neon } from "@neondatabase/serverless";

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (!process.env.DATABASE_URL) throw new Error("Configurá DATABASE_URL y ejecutá la migración.");
  return await neon(process.env.DATABASE_URL).query(text, params, {
    fetchOptions: { signal: AbortSignal.timeout(12000) }
  }) as T[];
}
