import { createHash } from "node:crypto";

import mongoose from "mongoose";

/** Única base que el entorno de QA puede vaciar. */
export const QA_DATABASE = "terrashare_qa";

/** Impide vaciar por error una base que no sea la de QA. */
export function assertQaDatabase(name: string, nodeEnv = process.env.NODE_ENV): void {
  if (nodeEnv === "production") throw new Error("[qa] Abortado: NODE_ENV=production");
  if (name !== QA_DATABASE) {
    throw new Error(`[qa] Abortado: la base es «${name}» y solo se puede reiniciar «${QA_DATABASE}»`);
  }
}

// Llevan la hora real en la que se ejecutan; no son datos de prueba.
const VOLATILE_COLLECTIONS = new Set(["_migrations"]);

/** Huella de todos los documentos: dos siembras iguales dan la misma. */
export async function databaseFingerprint(): Promise<string> {
  const db = mongoose.connection.db;
  if (!db) throw new Error("[qa] No hay conexión a MongoDB");
  const names = (await db.listCollections().toArray())
    .map((c) => c.name)
    .filter((name) => !VOLATILE_COLLECTIONS.has(name))
    .sort();
  const hash = createHash("sha256");
  for (const name of names) {
    // La hora de subida la pone GridFS y el id de cada trozo también.
    const projection = name === "landPhotos.files" ? { uploadDate: 0 } : name === "landPhotos.chunks" ? { _id: 0 } : {};
    const sort: Record<string, 1> = name === "landPhotos.chunks" ? { files_id: 1, n: 1 } : { _id: 1 };
    const docs = await db.collection(name).find({}, { projection }).sort(sort).toArray();
    if (docs.length > 0) hash.update(name).update(mongoose.mongo.BSON.EJSON.stringify(docs));
  }
  return hash.digest("hex").slice(0, 16);
}
