import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";

import { rememberAction, type PendingAction } from "../lib/return-to";

/** Lleva a iniciar sesión y, al terminar, devuelve a `volver` para seguir con la acción. */
export function useAskForSession() {
  const navigate = useNavigate();
  return useCallback(
    (volver: string, action?: PendingAction, landId?: string) => {
      if (action) rememberAction(action, landId);
      navigate({ to: "/login", search: { volver } });
    },
    [navigate],
  );
}
