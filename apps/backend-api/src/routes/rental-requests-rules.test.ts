import { beforeEach, describe, expect, it } from "bun:test";

import { Land, Notification, RentalRequest } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";

const OWNER = "notify_owner";
const TENANT = "notify_tenant";

const as = (id: string, method: string, path: string, body: unknown) =>
  requestJson(path, { method, headers: { "x-dev-user-id": id }, body });

const create = async () =>
  (
    await as(TENANT, "POST", "/api/v1/rental-requests", {
      landId: "notify_land",
      operation: "alquiler",
      period: { startDate: "2099-01-01", endDate: "2099-06-30" },
      intendedUse: "ganaderia",
    })
  ).payload.data.id as string;

const noticesOf = async (userId: string) =>
  (await Notification.find({ userId }).lean()).map((n) => n.type);

beforeEach(async () => {
  await Notification.deleteMany({ userId: { $in: [OWNER, TENANT] } });
  await RentalRequest.deleteMany({ tenantId: TENANT });
  await Land.deleteMany({ id: "notify_land" });
  await Land.collection.insertOne({
    id: "notify_land", ownerId: OWNER, title: "Finca avisos", status: "active",
    allowedUses: ["ganaderia"], operation: "alquiler", deletedAt: null,
  } as never);
});

it("nadie puede solicitar su propio terreno", async () => {
  const { response } = await as(OWNER, "POST", "/api/v1/rental-requests", {
    landId: "notify_land",
    operation: "alquiler",
    period: { startDate: "2099-01-01", endDate: "2099-06-30" },
    intendedUse: "ganaderia",
  });
  expect(response.status).toBe(422);
  expect(await RentalRequest.countDocuments({ tenantId: OWNER })).toBe(0);
});

it("rechaza un alquiler que empieza en el pasado", async () => {
  const { response, payload } = await as(TENANT, "POST", "/api/v1/rental-requests", {
    landId: "notify_land",
    operation: "alquiler",
    period: { startDate: "2020-01-01", endDate: "2099-06-30" },
    intendedUse: "ganaderia",
  });
  expect(response.status).toBe(400);
  expect(payload.error.message).toBe("La fecha de inicio no puede ser anterior a hoy.");
  expect(await RentalRequest.countDocuments({ tenantId: TENANT })).toBe(0);
});

describe("avisos de solicitudes (SOL-02)", () => {
  it("avisa al dueño cuando recibe una solicitud", async () => {
    await create();
    expect(await noticesOf(OWNER)).toEqual(["request_received"]);
    expect(await noticesOf(TENANT)).toEqual([]);
    expect((await Notification.findOne({ userId: OWNER }).lean())?.body).toContain("Finca avisos");
  });

  for (const status of ["approved", "rejected"]) {
    it(`avisa al interesado cuando pasa a ${status}`, async () => {
      const id = await create();
      await as(OWNER, "PATCH", `/api/v1/rental-requests/${id}/status`, { status });
      expect(await noticesOf(TENANT)).toEqual([`request_${status}`]);
    });
  }

  it("avisa a la otra parte cuando el interesado cancela", async () => {
    const id = await create();
    await as(TENANT, "PATCH", `/api/v1/rental-requests/${id}/status`, { status: "cancelled" });
    expect((await noticesOf(OWNER)).sort()).toEqual(["request_cancelled", "request_received"]);
    expect(await noticesOf(TENANT)).toEqual([]);
  });
});
