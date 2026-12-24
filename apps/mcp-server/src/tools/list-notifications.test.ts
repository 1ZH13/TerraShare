import { describe, expect, it } from "bun:test";

import { Notification } from "@backend/db/schemas";
import { listNotifications, listNotificationsTool } from "./list-notifications";

describe("list_notifications tool (HU-85)", () => {
  it("devuelve notificaciones del usuario autenticado", async () => {
    const result = await listNotifications({
      actingUserId: "user_seed",
    });
    const notifs = (result as { items: unknown[] }).items;
    expect(Array.isArray(notifs)).toBe(true);
    expect(notifs.length).toBe(2);
    expect(notifs.every((n: unknown) => (n as { userId: string }).userId === "user_seed")).toBe(true);
  });

  it("un administrador solo ve las suyas, como en la web", async () => {
    await Notification.create({
      id: "notif_admin_own",
      userId: "user_admin",
      type: "system",
      title: "Aviso para el admin",
      read: false,
    });
    const result = await listNotificationsTool.handler({}, {
      actingUser: { id: "user_admin", role: "admin", status: "active" },
    } as never);
    await Notification.deleteOne({ id: "notif_admin_own" });

    const notifs = (result as { items: { userId: string }[] }).items;
    expect(notifs.length).toBeGreaterThan(0);
    expect(notifs.every((n) => n.userId === "user_admin")).toBe(true);
  });

  it("filtra por unreadOnly", async () => {
    const result = await listNotifications({
      actingUserId: "user_seed",
      unreadOnly: true,
    });
    const notifs = (result as { items: { read: boolean }[] }).items;
    expect(notifs.every((n) => n.read === false)).toBe(true);
  });

  it("devuelve array vacío si el usuario no tiene notificaciones", async () => {
    const result = await listNotifications({
      actingUserId: "user_no_notifs",
    });
    const notifs = (result as { items: unknown[] }).items;
    expect(notifs.length).toBe(0);
  });

  it("no expone campos internos de Mongo (_id, __v)", async () => {
    const result = await listNotifications({
      actingUserId: "user_seed",
    });
    const notifs = (result as { items: Record<string, unknown>[] }).items;
    expect(notifs.every((n) => !("_id" in n) && !("__v" in n))).toBe(true);
  });

  it("lanza error cuando no hay usuario autenticado", async () => {
    await expect(
      listNotifications({
        actingUserId: null,
      })
    ).rejects.toThrow("Se requiere un usuario autenticado");
  });

  it("incluye campos relevantes en cada notificación", async () => {
    const result = await listNotifications({
      actingUserId: "user_seed",
    });
    const notifs = (result as { items: Record<string, unknown>[] }).items;
    expect(notifs.length).toBeGreaterThan(0);
    const notif = notifs[0];
    expect(notif).toHaveProperty("id");
    expect(notif).toHaveProperty("userId");
    expect(notif).toHaveProperty("type");
    expect(notif).toHaveProperty("title");
    expect(notif).toHaveProperty("read");
    expect(notif).toHaveProperty("createdAt");
  });
});
