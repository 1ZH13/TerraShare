import { createFileRoute } from "@tanstack/react-router";
import Login from "../components/Login";
import { GuestRoute } from "../components/route-guards";
import { safeReturnTo } from "../lib/return-to";

// GuestRoute: con sesión activa, /login no debe mostrarse ni quedar en el
// historial como destino al que rebotar.
export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { volver?: string } => ({
    ...search,
    volver: safeReturnTo(search.volver),
  }),
  component: LoginRoute,
});

function LoginRoute() {
  const { volver } = Route.useSearch();
  return (
    <GuestRoute returnTo={volver}>
      <Login returnTo={volver} />
    </GuestRoute>
  );
}
