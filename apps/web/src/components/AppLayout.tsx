import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useClerk, useUser } from "@clerk/clerk-react";
import { Button, Navbar } from "./ui";
import type { BuscoOfrezcoMode } from "./ui";
import ThemeToggle from "./ThemeToggle";
import BackLink from "./BackLink";
import { getDisplayName, isAdminUser } from "./authDisplay";
import { useAskForSession } from "../hooks/useAskForSession";
import { useMarketMode } from "../hooks/useMarketMode";
import type { UserMenuItem } from "./ui";
import "../pages/app-shell.css";

export interface AppLayoutContext {
  mode: BuscoOfrezcoMode;
  setMode: (mode: BuscoOfrezcoMode) => void;
}

const AppModeContext = createContext<AppLayoutContext | null>(null);

/** Modo Busco/Ofrezco compartido por la Navbar y las páginas hijas. */
export function useAppMode(): AppLayoutContext {
  const ctx = useContext(AppModeContext);
  if (!ctx) throw new Error("useAppMode debe usarse dentro de <AppLayout>");
  return ctx;
}

function BrandMark({ to }: { to: "/" | "/dashboard" }) {
  return (
    <Link to={to} className="ds-navbar__brand" aria-label="TerraShare, inicio">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
        <path d="M2 21c0-3 1.85-5.36 5.08-6" />
      </svg>
      TerraShare
    </Link>
  );
}

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export default function AppLayout({
  children,
  backTo,
}: {
  children?: ReactNode;
  /** Si se indica, se pinta un control de «volver» sobre el contenido.
   *  El inicio lo omite: no hay pantalla anterior a la raíz de la cuenta. */
  backTo?: string;
}) {
  const navigate = useNavigate();
  const { isSignedIn, user } = useUser();
  const askForSession = useAskForSession();
  const { signOut } = useClerk();
  const { mode, setMode: saveMode } = useMarketMode();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const here = useRouterState({ select: (s) => s.location.pathname + s.location.searchStr });

  const setMode = (next: BuscoOfrezcoMode) => {
    saveMode(next);
    // Solo el inicio pinta algo distinto según el modo. Desde el catálogo el
    // conmutador parecía roto: cambiaba de pestaña activa y nada más.
    // Estando ya en el inicio no se navega, o cada clic apilaría una entrada
    // en el historial y el «volver» del navegador se llenaría de basura.
    if (pathname !== "/dashboard") navigate({ to: "/dashboard" });
  };

  const context: AppLayoutContext = { mode, setMode };

  const userMenuItems: UserMenuItem[] = [
    { label: "Mi perfil", onClick: () => navigate({ to: "/dashboard/profile" }) },
    { label: "Mis terrenos", onClick: () => navigate({ to: "/dashboard/lands" }) },
    { label: "Pagos", onClick: () => navigate({ to: "/dashboard/payments" }) },
  ];
  // El acceso al panel admin solo se ofrece a cuentas admin.
  if (isAdminUser(user)) {
    userMenuItems.push({ label: "Panel admin", onClick: () => navigate({ to: "/dashboard/admin" }) });
  }

  const actions = (
    <>
      <ThemeToggle className="ds-navbar__icon" />
      {isSignedIn === false && (
        <Button size="sm" onClick={() => askForSession(here)}>
          Iniciar sesión
        </Button>
      )}
      {isSignedIn && (
        <>
          <Link to="/dashboard/notifications" className="ds-navbar__icon" aria-label="Notificaciones">
            <BellIcon />
          </Link>
          <Link to="/dashboard/chats" className="ds-navbar__icon" aria-label="Chats">
            <ChatIcon />
          </Link>
        </>
      )}
    </>
  );

  return (
    <div className="app-shell">
      <a href="#contenido" className="ts-skip-link">Saltar al contenido</a>
      <Navbar
        brand={<BrandMark to={isSignedIn ? "/dashboard" : "/"} />}
        mode={mode}
        onModeChange={isSignedIn ? setMode : undefined}
        userName={isSignedIn ? getDisplayName(user) : undefined}
        actions={actions}
        userMenuItems={userMenuItems}
        onSignOut={() => signOut({ redirectUrl: "/" })}
      />
      <main id="contenido" className="app-main">
        {backTo && <BackLink fallbackTo={isSignedIn ? backTo : "/"} />}
        <AppModeContext.Provider value={context}>{children}</AppModeContext.Provider>
      </main>
    </div>
  );
}
