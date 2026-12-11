import { randomBytes } from "node:crypto";
import { readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";

const target = path.resolve(".env.local");
try {
  await access(target);
  console.error("Ya existe .env.local. Se conserva sin cambios. Editala para completar las claves.");
  process.exit(1);
} catch (e) {
  if (e?.code !== "ENOENT") throw e;
}

const template = await readFile(path.resolve(".env.example"), "utf8");
const values = {
  SESSION_SECRET: randomBytes(32).toString("hex"),
  CV_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
  CRON_SECRET: randomBytes(32).toString("hex")
};

let output = template;
for (const [key, value] of Object.entries(values)) {
  output = output.replace(new RegExp(`^${key}=.*$`, "m"), `${key}='${value}'`);
}

await writeFile(target, output, { flag: "wx", mode: 0o600 });
console.log("Se creó .env.local con secretos nuevos. Los envíos y la búsqueda siguen desactivados.");
console.log("Completá DATABASE_URL y luego ejecutá npm run db:migrate. No subas .env.local a Git.");
