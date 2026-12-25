import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import { districtCenter } from "@terrashare/shared";
import mongoose from "mongoose";

import { Land } from "../db/schemas";
import { migration } from "./003-relocate-seeded-lands";

const SEEDED = "land_demo_991";
const REAL = "land_3f0c1c1e-0000-4000-8000-000000000003";
const sea = { province: "Chiriquí", district: "Boquete", lat: 7.55, lng: -79.2 };
const db = () => mongoose.connection.db!;
const locationOf = async (id: string) =>
  (await db().collection(Land.collection.name).findOne({ id }))!.location;

const clean = async () => {
  await db().collection(Land.collection.name).deleteMany({ id: { $in: [SEEDED, REAL] } });
  await db().collection("_migration_003_locations").deleteMany({});
};

describe("migración 003 — recolocar los terrenos de ejemplo", () => {
  beforeEach(async () => {
    await clean();
    await db().collection(Land.collection.name).insertMany([
      { id: SEEDED, location: { ...sea } },
      { id: REAL, location: { ...sea } },
    ]);
  });
  afterAll(clean);

  it("lleva el de ejemplo a su distrito y no toca el publicado por un usuario", async () => {
    await migration.up(db());
    const [lat, lng] = districtCenter(sea)!.center;
    const moved = await locationOf(SEEDED);
    expect(Math.abs(moved.lat - lat)).toBeLessThan(0.01);
    expect(Math.abs(moved.lng - lng)).toBeLessThan(0.01);
    expect(await locationOf(REAL)).toEqual(sea);
  });

  it("repetirla no cambia nada y revertirla devuelve el punto original", async () => {
    await migration.up(db());
    const before = await locationOf(SEEDED);
    expect(before).not.toEqual(sea);
    await migration.up(db());
    expect(await locationOf(SEEDED)).toEqual(before);
    await migration.down(db());
    expect(await locationOf(SEEDED)).toEqual(sea);
  });
});
