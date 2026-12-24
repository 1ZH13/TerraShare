import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/clerk-react";
import { getMe, updateMyProfile } from "../services/api";

export type MarketMode = "busco" | "ofrezco";

const STORAGE_KEY = "terrashare-mode";

const readStored = (): MarketMode =>
  typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEY) === "ofrezco"
    ? "ofrezco"
    : "busco";

// Cada pantalla monta su propio layout: el perfil se consulta una vez por usuario.
let syncedUserId: string | null = null;

/**
 * Modo Busco/Ofrezco. Manda el que el usuario guardó en su perfil; la copia local
 * solo evita que la pantalla parpadee mientras llega.
 */
export function useMarketMode() {
  const { user } = useUser();
  const [mode, setModeState] = useState<MarketMode>(readStored);
  const userId = user?.id;

  useEffect(() => {
    if (!userId || syncedUserId === userId) return;
    let active = true;
    getMe()
      .then((me) => {
        // Si el usuario ya cambió de modo mientras cargaba, gana su elección.
        if (!active || !me || syncedUserId === userId) return;
        syncedUserId = userId;
        const saved = me.profile?.marketPreference === "ofrezco" ? "ofrezco" : "busco";
        window.localStorage.setItem(STORAGE_KEY, saved);
        setModeState(saved);
      })
      .catch(() => {
        // Sin perfil se sigue con la copia local; se reintenta en la próxima pantalla.
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const setMode = useCallback(
    (next: MarketMode) => {
      syncedUserId = userId ?? null;
      window.localStorage.setItem(STORAGE_KEY, next);
      setModeState(next);
      if (userId) updateMyProfile({ marketPreference: next }).catch(() => {});
    },
    [userId],
  );

  return { mode, setMode };
}
