import { districtCenter, approximatePosition, SPREAD_DEGREES } from "@terrashare/shared";

import type { Migration } from "./types";
import { Land } from "../db/schemas";

/** Guarda el punto anterior de cada terreno movido, para poder revertir. */
const BACKUP_COLLECTION = "_migration_003_locations";

/** Ids que solo generan los seeds; los publicados de verdad son `land_<uuid>`. */
const SEEDED_ID = /^land_(\d{4}|demo_\d{3}|(me|alice|bob)_\d{2})$/;

interface LandDoc {
  id: string;
  location?: { province?: string; district?: string; lat?: number; lng?: number };
}

interface BackupDoc {
  landId: string;
  lat?: number;
  lng?: number;
}

/**
 * Recoloca los terrenos de ejemplo en su distrito.
 *
 * Los seeds les daban coordenadas al azar dentro de un rectángulo, así que
 * muchos aparecían en el mar o en otra provincia. Los terrenos publicados por
 * usuarios no se tocan.
 */
export const migration: Migration = {
  id: "003",
  name: "relocate-seeded-lands",
  async up(db) {
    const lands = db.collection<LandDoc>(Land.collection.name);
    const backup = db.collection<BackupDoc>(BACKUP_COLLECTION);

    for (const land of await lands.find({ id: SEEDED_ID }).toArray()) {
      const { lat, lng, ...place } = land.location ?? {};
      const target = approximatePosition(place, land.id);
      const center = districtCenter(place)?.center;
      if (!target || !center) continue;
      if (
        lat != null && lng != null &&
        Math.hypot(lat - center[0], lng - center[1]) <= SPREAD_DEGREES * 1.01
      ) continue;

      // Si una pasada anterior se cortó a medias, vale el punto que ya guardó.
      await backup.updateOne({ landId: land.id }, { $setOnInsert: { lat, lng } }, { upsert: true });
      await lands.updateOne(
        { id: land.id },
        { $set: { "location.lat": target.position[0], "location.lng": target.position[1] } },
      );
    }
  },
  async down(db) {
    const lands = db.collection<LandDoc>(Land.collection.name);
    const backup = db.collection<BackupDoc>(BACKUP_COLLECTION);

    for (const { landId, lat, lng } of await backup.find().toArray()) {
      await lands.updateOne(
        { id: landId },
        lat != null && lng != null
          ? { $set: { "location.lat": lat, "location.lng": lng } }
          : { $unset: { "location.lat": "", "location.lng": "" } },
      );
    }
    await backup.deleteMany({});
  },
};
