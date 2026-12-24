import { afterAll, describe, expect, it } from "bun:test";

import mongoose from "mongoose";

import { assertQaDatabase, databaseFingerprint, QA_DATABASE } from "./qa-database";
import { seedDemoDatabase } from "./seed-demo";

afterAll(async () => {
  const db = mongoose.connection.db!;
  for (const { name } of await db.listCollections().toArray()) await db.collection(name).deleteMany({});
});

describe("base de QA", () => {
  it("se niega a vaciar otra base o a correr en producción", () => {
    expect(() => assertQaDatabase("terrashare", "development")).toThrow(/solo se puede reiniciar/);
    expect(() => assertQaDatabase(QA_DATABASE, "production")).toThrow(/production/);
    expect(() => assertQaDatabase(QA_DATABASE, "development")).not.toThrow();
  });

  it("dos siembras seguidas dejan los mismos documentos", async () => {
    await seedDemoDatabase();
    const first = await databaseFingerprint();
    await seedDemoDatabase();
    expect(await databaseFingerprint()).toBe(first);
  }, 60_000);

  it("la huella cambia si cambia un dato", async () => {
    await seedDemoDatabase();
    const before = await databaseFingerprint();
    await mongoose.connection.db!.collection("lands").updateOne({ id: "land_me_01" }, { $set: { title: "Otro" } });
    expect(await databaseFingerprint()).not.toBe(before);
  }, 60_000);
});
