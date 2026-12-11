import { neon } from "@neondatabase/serverless";
import { readFile } from "node:fs/promises";

if (!process.env.DATABASE_URL) throw new Error("Completá DATABASE_URL en .env.local.");
const migration = await readFile(new URL("../db/001_init.sql", import.meta.url), "utf8");
const statements = migration.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(s => s && !/^(BEGIN|COMMIT)$/i.test(s));
const sql = neon(process.env.DATABASE_URL);
await sql.transaction(statements.map(text => sql.query(text)));
console.log("Base de datos preparada. Migración 001 aplicada de forma idempotente.");
