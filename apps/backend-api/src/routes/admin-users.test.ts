import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createApp } from "../app";
import { User } from "../db/schemas";

const ID = "panel_usuario";
const admin = { "x-dev-user-id": "admin_panel", "x-dev-role": "admin", "Content-Type": "application/json" };
const app = createApp();
const data = async (path: string, init: RequestInit = {}) =>
  ((await (await app.request(`/api/v1${path}`, { headers: admin, ...init })).json()) as { data: any }).data;

beforeEach(async () => {
  await User.create({ clerkUserId: ID, email: "panel@example.com", role: "user", status: "active", profile: { fullName: "Panel" } });
});
afterEach(async () => {
  await User.deleteOne({ clerkUserId: ID });
});

describe("usuarios del panel de administración", () => {
  it("la lista trae el id con el que se bloquea la cuenta", async () => {
    const { items } = await data("/admin/users?search=panel@example.com");
    expect(items[0].id).toBe(ID);

    const blocked = await data(`/admin/users/${items[0].id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "blocked" }),
    });
    expect(blocked).toMatchObject({ id: ID, status: "blocked" });
    expect(await data(`/admin/users/${ID}`)).toMatchObject({ id: ID, status: "blocked" });
  });
});
