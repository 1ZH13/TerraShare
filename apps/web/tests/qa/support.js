export const API_URL = process.env.QA_API_URL || "http://localhost:3400/api/v1";

/** Personas sembradas por `qa:reset`; se actúa como ellas con `x-dev-user-id`. */
export const PERSONAS = {
  dueno: "demo_main",
  interesado: "demo_bob",
  ajeno: "demo_diego",
  admin: "demo_admin",
  bloqueado: "demo_user_08",
};

export const como = (persona) => ({ "x-dev-user-id": PERSONAS[persona] });
