import { describe, expect, it } from "bun:test";

import { DEMO_ACCOUNTS, demoAccountId } from "../db/demo-accounts";
import { generatePassword, readPasswords, renderCredentials, setEnvVars } from "./credentials-file";

describe("accesos de prueba", () => {
  it("genera contraseñas largas y distintas", () => {
    const passwords = Array.from({ length: 50 }, generatePassword);
    expect(new Set(passwords).size).toBe(50);
    expect(passwords.every((p) => /^[\w-]{24}$/.test(p))).toBe(true);
  });

  it("conserva las contraseñas al volver a escribir el archivo", () => {
    const password = generatePassword();
    const markdown = renderCredentials([
      { account: DEMO_ACCOUNTS.admin, clerkUserId: "user_a", password },
      { account: DEMO_ACCOUNTS.bob, clerkUserId: "user_b" },
    ]);
    expect([...readPasswords(markdown)]).toEqual([[DEMO_ACCOUNTS.admin.email, password]]);
  });

  it("actualiza un .env sin tocar las demás variables", () => {
    expect(setEnvVars("A=1\n# nota\nB=2\n", { B: "3", C: "4" })).toBe("A=1\n# nota\nB=3\nC=4\n");
    expect(setEnvVars("", { A: "1" })).toBe("A=1\n");
  });

  it("los datos de ejemplo toman el id del entorno o uno ficticio", () => {
    const { bob } = DEMO_ACCOUNTS;
    const original = process.env[bob.idVar];
    process.env[bob.idVar] = "user_nuevo";
    expect(demoAccountId(bob)).toBe("user_nuevo");
    delete process.env[bob.idVar];
    expect(demoAccountId(bob)).toBe("demo_bob");
    if (original !== undefined) process.env[bob.idVar] = original;
  });
});
