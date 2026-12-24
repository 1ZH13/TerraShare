import { beforeEach, describe, expect, it } from "bun:test";

import mongoose from "@backend/db/mongoose";
import { AuditEvent, Land, Notification, SavedSearch } from "@backend/db/schemas";
import { deleteLand } from "./delete-land";
import { ToolError } from "./define-tool";
import { setLandStatus } from "./set-land-status";

describe("set_land_status tool (HU-67)", () => {
  it("cambia el estado de un terreno a active", async () => {
    const result = await setLandStatus({
      landId: "land_a",
      status: "active",
      actingUserId: "user_seed",
    });
    expect(result).toBeDefined();
    expect((result as { id: string }).id).toBe("land_a");
    expect((result as { status: string }).status).toBe("active");
  });

  it("cambia el estado de un terreno a inactive", async () => {
    const result = await setLandStatus({
      landId: "land_a",
      status: "inactive",
      actingUserId: "user_seed",
    });
    expect(result).toBeDefined();
    expect((result as { id: string }).id).toBe("land_a");
    expect((result as { status: string }).status).toBe("inactive");
  });

  it("cambia el estado de un terreno a draft", async () => {
    const result = await setLandStatus({
      landId: "land_a",
      status: "draft",
      actingUserId: "user_seed",
    });
    expect(result).toBeDefined();
    expect((result as { id: string }).id).toBe("land_a");
    expect((result as { status: string }).status).toBe("draft");
  });

  it("lanza error cuando el terreno no existe", async () => {
    await expect(
      setLandStatus({
        landId: "nonexistent",
        status: "active",
        actingUserId: "user_seed",
      })
    ).rejects.toThrow("Terreno no encontrado");
  });

  it("permite a un administrador modificar terrenos que no posee", async () => {
    const result = await setLandStatus({
      landId: "land_a",
      status: "inactive",
      actingUserId: "user_admin",
      actingUserRole: "admin",
    });
    expect(result).toBeDefined();
    expect((result as { id: string }).id).toBe("land_a");
    expect((result as { status: string }).status).toBe("inactive");
  });

  it("lanza error cuando el usuario no es el dueño ni administrador", async () => {
    await expect(
      setLandStatus({
        landId: "land_a",
        status: "active",
        actingUserId: "user_other",
        actingUserRole: "user",
      })
    ).rejects.toThrow("No autorizado");
  });

  it("lanza error cuando el estado no es válido (validación Zod)", async () => {
    // Note: Invalid status is caught by Zod validation at the SDK level
    // This test verifies the input schema rejects invalid values
    const { setLandStatusInput } = await import("./set-land-status");
    const { z } = await import("zod");
    const schema = z.object(setLandStatusInput);
    expect(() => schema.parse({ landId: "land_a", status: "invalid_status" })).toThrow();
  });

  it("lanza error cuando no hay usuario autenticado", async () => {
    await expect(
      setLandStatus({
        landId: "land_a",
        status: "active",
        actingUserId: null,
      })
    ).rejects.toThrow("Se requiere un usuario autenticado");
  });

  it("actualiza el campo updatedAt", async () => {
    const before = new Date().toISOString();
    const result = await setLandStatus({
      landId: "land_b",
      status: "inactive",
      actingUserId: "user_seed",
    });
    const updatedAt = (result as { updatedAt: string }).updatedAt;
    expect(new Date(updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(before).getTime());
  });

  it("no reactiva un terreno borrado", async () => {
    await deleteLand({ landId: "land_a" }, { id: "user_seed", role: "user" });
    const before = await Land.findOne({ id: "land_a" }).lean();

    // Se captura el rechazo a mano: con Bun en Windows, `expect(...).rejects`
    // justo después de otra operación de Mongo bloquea la conexión.
    const error = await setLandStatus({
      landId: "land_a",
      status: "active",
      actingUserId: "user_seed",
    }).then(
      () => null,
      (err: unknown) => err,
    );

    expect(error).toBeInstanceOf(ToolError);
    expect((error as Error).message).toBe("Terreno no encontrado");
    expect(await Land.findOne({ id: "land_a" }).lean()).toEqual(before);
  });
});

describe("set_land_status: auditoría y avisos, como en la API", () => {
  beforeEach(async () => {
    await SavedSearch.deleteMany({});
    await mongoose.connection.db!.collection("savedsearches").insertMany([
      { id: "ss_1", userId: "user_regular", name: "Terrenos en Panamá", filters: { province: "Panamá" } },
    ]);
  });

  const alerts = () => Notification.countDocuments({ userId: "user_regular", type: "saved_search_match" });

  it("registra quién cambió el estado y a cuál", async () => {
    await setLandStatus({ landId: "land_a", status: "inactive", actingUserId: "user_admin", actingUserRole: "admin" });

    const event = await AuditEvent.findOne({ entityId: "land_a", action: "status_changed" }).lean();
    expect(event).toMatchObject({ entity: "land", actorId: "user_admin", actorRole: "admin", metadata: { status: "inactive" } });
  });

  it("al publicar avisa a quien guardó una búsqueda que coincide", async () => {
    await setLandStatus({ landId: "land_inactive", status: "active", actingUserId: "user_seed" });
    expect(await alerts()).toBe(1);
  });

  it("no repite el aviso si el terreno ya estaba publicado", async () => {
    await setLandStatus({ landId: "land_inactive", status: "active", actingUserId: "user_seed" });
    await setLandStatus({ landId: "land_inactive", status: "active", actingUserId: "user_seed" });
    expect(await alerts()).toBe(1);
  });
});
