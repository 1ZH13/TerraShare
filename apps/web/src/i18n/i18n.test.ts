import { afterAll, describe, expect, it } from "bun:test";

import en from "./en.json";
import es from "./es.json";
import i18n from "./index";

const claves = (node: object, prefix = ""): string[] =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : claves(value, `${prefix}${key}.`),
  );

describe("idiomas (HU-62)", () => {
  afterAll(() => i18n.changeLanguage("es"));

  it("español e inglés tienen los mismos textos, ninguno vacío", () => {
    expect(claves(en).sort()).toEqual(claves(es).sort());
    for (const lng of ["es", "en"]) {
      for (const clave of claves(es)) expect(i18n.t(clave, { lng }).trim(), `${lng}: ${clave}`).not.toBe("");
    }
  });

  it("empieza en español y cambia al inglés", async () => {
    expect(i18n.t("privacy.title")).toBe(es.privacy.title);
    await i18n.changeLanguage("en");
    expect(i18n.t("privacy.title")).toBe(en.privacy.title);
    expect(en.privacy.title).not.toBe(es.privacy.title);
  });
});
