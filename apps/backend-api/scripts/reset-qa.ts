/**
 * Vacía la base de QA y vuelve a sembrarla con los mismos datos.
 * Lo ejecuta `bun run qa:reset` dentro del contenedor `qa-api`.
 */
import mongoose from "mongoose";

import { connectMongoose, disconnectMongoose } from "../src/db/mongoose";
import { assertQaDatabase, databaseFingerprint } from "../src/db/qa-database";
import { migrateUp } from "../src/lib/migrator";

if (!process.env.SEED_BASE_DATE) throw new Error("[qa] Falta SEED_BASE_DATE: las fechas no serían repetibles");

// Los índices los crea la API al arrancar; aquí chocarían con el borrado.
mongoose.set("autoIndex", false);
await connectMongoose();
assertQaDatabase(mongoose.connection.name);
await mongoose.connection.db!.dropDatabase();
await migrateUp(mongoose.connection.db!);

const { seedDemoDatabase } = await import("../src/db/seed-demo");
const { counts } = await seedDemoDatabase();
console.log(`[qa] ${Object.entries(counts).map(([name, n]) => `${name}=${n}`).join(" ")}`);
console.log(`[qa] huella=${await databaseFingerprint()}`);
await disconnectMongoose();
