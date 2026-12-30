/** Shim @/db untuk uji audit form: PGlite lokal in-memory, BUKAN database live. */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../src/db/schema";

export const __client = new PGlite();
export const db = drizzle(__client, { schema });
export const hasDb = true;
export { schema };
