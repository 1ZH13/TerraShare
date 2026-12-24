import { describe, expect, it } from "bun:test";

import { isAdminUser } from "./authDisplay";

describe("isAdminUser", () => {
  it("reconoce al administrador por su rol en Clerk", () => {
    expect(isAdminUser({ publicMetadata: { role: "admin" } })).toBe(true);
    expect(isAdminUser({ publicMetadata: { role: "user" } })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
  });

  it("ningún correo da el rol por sí solo", () => {
    const emailAddresses = [{ emailAddress: "terradmin@gmail.com" }];
    expect(isAdminUser({ emailAddresses, publicMetadata: {} })).toBe(false);
  });
});
