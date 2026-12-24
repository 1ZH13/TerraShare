import { expect, it } from "bun:test";

import { createSimulatedClerk } from "./clerk-simulated";

it("el Clerk de mentira solo da el rol de administrador a la cuenta indicada", async () => {
  const roleOf = async (adminId: string | undefined, id: string) =>
    (await createSimulatedClerk(adminId).users.getUser(id)).publicMetadata.role;
  expect(await roleOf("vero", "vero")).toBe("admin");
  expect(await roleOf("vero", "bob")).toBeUndefined();
  expect(await roleOf(undefined, "bob")).toBeUndefined();
});
