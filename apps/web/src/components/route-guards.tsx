import { useEffect } from "react";
import type { ReactNode } from "react";
import { Navigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useUser } from "@clerk/clerk-react";
import { isAdminUser } from "./authDisplay";
import { takeReturnTo } from "../lib/return-to";

function Loading() {
  return (
    <div className="page-shell">
      <div className="panel" style={{ textAlign: "center", padding: "3rem" }}>
        <p>Cargando...</p>
      </div>
    </div>
  );
}

/** Va a /login recordando la pantalla, para volver a ella al entrar. */
function ToLogin() {
  const here = useRouterState({ select: (s) => s.location.pathname + s.location.searchStr });
  // Durante el propio salto la dirección ya es /login: no hay que apuntarla.
  if (here.startsWith("/login")) return null;
  return <Navigate to="/login" search={{ volver: here }} replace />;
}

/** Sale de la pantalla de acceso sin dejarla en el historial. */
function LeaveAccess({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => {
    takeReturnTo();
    router.history.replace(to);
  }, [router, to]);
  return <Loading />;
}

/** Redirige a /login si no hay sesión de Clerk. */
export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { isSignedIn } = useUser();

  if (isSignedIn === false) {
    return <ToLogin />;
  }
  if (isSignedIn === undefined) {
    return <Loading />;
  }
  return <>{children}</>;
}

/**
 * Solo para invitados: `/login` y `/register`. Si ya hay sesión, saca de la
 * pantalla de acceso hacia `returnTo`.
 *
 * El `replace` es la clave: sin guarda, `/login` se quedaba en el
 * historial tras iniciar sesión y, al pulsar «atrás», el `<SignIn>` de Clerk
 * detectaba la sesión y reenviaba adelante, dejando el botón atrás muerto.
 * Reemplazando la entrada, `/login` no queda como destino al que rebotar.
 */
export function GuestRoute({ children, returnTo }: { children?: ReactNode; returnTo?: string }) {
  const { isSignedIn } = useUser();

  if (isSignedIn === undefined) {
    return <Loading />;
  }
  if (isSignedIn) {
    return returnTo ? <LeaveAccess to={returnTo} /> : <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

/** Requiere sesión + rol admin. */
export function AdminRoute({ children }: { children?: ReactNode }) {
  const { isSignedIn, user } = useUser();

  if (isSignedIn === false) {
    return <ToLogin />;
  }
  if (isSignedIn === undefined) {
    return <Loading />;
  }
  if (!isAdminUser(user)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}
