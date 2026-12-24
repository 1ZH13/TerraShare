import qaGlobalSetup from "../qa/global-setup.js";

export default async function globalSetup() {
  if (!process.env.STRIPE_API_KEY?.startsWith("sk_test_")) {
    throw new Error("NO SE EJECUTÓ: lanza estas pruebas con «bun run qa:pago».");
  }
  await qaGlobalSetup();
  if (!process.env.CLERK_TESTING_TOKEN) {
    throw new Error("NO SE EJECUTÓ: faltan las claves de Clerk para entrar en la web.");
  }
}
