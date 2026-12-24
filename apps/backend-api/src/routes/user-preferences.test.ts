import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

import { env } from "../config/env";
import { Chat, Notification, SavedSearch, User } from "../db/schemas";
import type { ILand } from "../db/schemas";
import * as email from "../lib/email";
import { requestJson } from "../lib/http-test-utils";
import { matchSavedSearches } from "../lib/match-saved-searches";
import { getStore } from "../store/in-memory-db";

const OWNER = "pref_owner_01";
const TENANT = "pref_tenant_01";
const ADMIN = "pref_admin_01";
const PHONE = "+50761234567";

const patchProfile = (userId: string, body: unknown) =>
  requestJson("/api/v1/auth/profile", {
    method: "PATCH",
    headers: { "x-dev-user-id": userId },
    body,
  });

/** Olvida a los usuarios en memoria, como al reiniciar el proceso. */
const forgetUsers = () => {
  for (const id of [OWNER, TENANT, ADMIN]) getStore().users.delete(id);
};

beforeEach(async () => {
  forgetUsers();
  await User.deleteMany({ clerkUserId: { $in: [OWNER, TENANT, ADMIN] } });
});

describe("preferencias del perfil", () => {
  it("se guardan en la base y `/auth/me` las devuelve", async () => {
    const { response } = await patchProfile(OWNER, { emailNotifications: false, showPhone: true });
    expect(response.status).toBe(200);

    const saved = await User.findOne({ clerkUserId: OWNER }).lean();
    expect(saved?.profile.emailNotifications).toBe(false);
    expect(saved?.profile.showPhone).toBe(true);

    const me = await requestJson("/api/v1/auth/me", { headers: { "x-dev-user-id": OWNER } });
    expect(me.payload.data.profile).toMatchObject({ emailNotifications: false, showPhone: true });
  });

  it("cambiar una no borra el resto del perfil", async () => {
    await patchProfile(OWNER, { phone: PHONE, showPhone: true });
    await patchProfile(OWNER, { emailNotifications: false });

    const saved = await User.findOne({ clerkUserId: OWNER }).lean();
    expect(saved?.profile).toMatchObject({ phone: PHONE, showPhone: true, emailNotifications: false });
  });

  it("rechaza un valor que no es booleano", async () => {
    const { response } = await patchProfile(OWNER, { showPhone: "no" });
    expect(response.status).toBe(400);
  });
});

describe("teléfono del propietario en el chat", () => {
  const originalFlag = env.whatsappContactEnabled;
  const contactAs = async (userId: string, role = "user") => {
    const { payload } = await requestJson("/api/v1/chats/chat_pref/external-contact", {
      headers: { "x-dev-user-id": userId, "x-dev-role": role },
    });
    return payload.data.contact;
  };

  beforeEach(async () => {
    env.whatsappContactEnabled = true;
    await Chat.create({
      id: "chat_pref",
      landId: "land_pref",
      participants: [
        { userId: OWNER, role: "owner" },
        { userId: TENANT, role: "tenant" },
      ],
      status: "active",
    });
    await patchProfile(OWNER, { phone: PHONE });
  });

  afterEach(() => {
    env.whatsappContactEnabled = originalFlag;
  });

  it("no se comparte si el propietario no lo ha activado", async () => {
    const contact = await contactAs(TENANT);
    expect(contact.phone).toBeNull();
    expect(contact.available).toBe(false);
  });

  it("se comparte al activarlo y deja de verse al desactivarlo", async () => {
    await patchProfile(OWNER, { showPhone: true });
    expect((await contactAs(TENANT)).phone).toBe(PHONE);

    await patchProfile(OWNER, { showPhone: false });
    expect((await contactAs(TENANT)).phone).toBeNull();
    expect((await contactAs(ADMIN, "admin")).phone).toBeNull();
  });

  it("respeta lo guardado aunque el proceso se reinicie", async () => {
    await patchProfile(OWNER, { showPhone: true });
    forgetUsers();
    expect((await contactAs(TENANT)).phone).toBe(PHONE);
  });

  it("el propietario siempre ve el suyo", async () => {
    expect((await contactAs(OWNER)).phone).toBe(PHONE);
  });
});

describe("avisos por correo de búsquedas guardadas", () => {
  const land = {
    id: "land_pref",
    ownerId: OWNER,
    title: "Finca de prueba",
    operation: "alquiler",
    location: { province: "Chiriquí", district: "Boquete" },
    priceRule: { currency: "USD", pricePerMonth: 500 },
  } as unknown as ILand;
  let sendEmail: ReturnType<typeof spyOn>;

  beforeEach(async () => {
    sendEmail = spyOn(email, "sendEmail").mockResolvedValue(true);
    await SavedSearch.deleteMany({});
    await Notification.deleteMany({ userId: TENANT });
    await SavedSearch.create({
      id: "search_pref",
      userId: TENANT,
      name: "Boquete",
      filters: { province: "Chiriquí" },
    });
  });

  afterEach(() => {
    sendEmail.mockRestore();
  });

  it("se envían mientras no se desactiven", async () => {
    await patchProfile(TENANT, { phone: PHONE });
    await matchSavedSearches(land);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("desactivados no se envían, pero el aviso sigue en la aplicación", async () => {
    await patchProfile(TENANT, { emailNotifications: false });
    await matchSavedSearches(land);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await Notification.countDocuments({ userId: TENANT })).toBe(1);
  });
});
