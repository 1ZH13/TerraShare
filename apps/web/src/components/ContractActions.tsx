import { useState } from "react";
import { CheckCircle2, PenLine } from "lucide-react";
import type { ContractDto } from "@terrashare/shared";
import { nextContractAction } from "../lib/contract-status";
import { completeContract, getContract, signContract } from "../services/api";
import { BUTTON_STYLE, PRIMARY_BUTTON_STYLE } from "./modal-styles";

interface ContractActionsProps {
  contract: ContractDto;
  userId: string | undefined;
  onChange: (contract: ContractDto) => void;
}

const copy = {
  sign: {
    button: "Firmar contrato",
    confirm: "Sí, firmar",
    busy: "Firmando…",
    warning:
      "Al firmar aceptas los términos y el contrato pasa a estar activo para ambas partes. La firma no se puede deshacer.",
    run: signContract,
  },
  complete: {
    button: "Completar contrato",
    confirm: "Sí, completar",
    busy: "Completando…",
    warning:
      "Completa el contrato cuando el acuerdo haya terminado. No se puede reabrir; después, ambas partes podrán dejar una reseña.",
    run: completeContract,
  },
} as const;

/** Firma y cierre del contrato, con confirmación previa: ambos son definitivos. */
export default function ContractActions({ contract, userId, onChange }: ContractActionsProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const action = nextContractAction(contract, userId);

  const run = async () => {
    if (!action) return;
    setBusy(true);
    setError("");
    try {
      onChange(await copy[action].run(contract.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el contrato");
      // La otra parte pudo adelantarse: se muestra el estado real en vez del error.
      const latest = await getContract(contract.id).catch(() => null);
      if (latest && latest.status !== contract.status) {
        onChange(latest);
        setError("El contrato cambió mientras lo revisabas. Este es su estado actual.");
      }
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div style={{ marginTop: "1rem" }}>
      {action && !confirming && (
        <button data-testid={`contract-${action}-button`} type="button" style={PRIMARY_BUTTON_STYLE} onClick={() => setConfirming(true)}>
          {action === "sign" ? <PenLine size={16} /> : <CheckCircle2 size={16} />} {copy[action].button}
        </button>
      )}

      {action && confirming && (
        <div
          role="group"
          aria-label={copy[action].button}
          style={{ padding: "1rem", borderRadius: "8px", border: "1px solid var(--ts-border)" }}
        >
          <p style={{ margin: "0 0 0.75rem", fontSize: "0.9rem" }}>{copy[action].warning}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button data-testid="contract-confirm-button" type="button" style={PRIMARY_BUTTON_STYLE} onClick={run} disabled={busy}>
              {busy ? copy[action].busy : copy[action].confirm}
            </button>
            <button data-testid="contract-cancel-button" type="button" style={BUTTON_STYLE} onClick={() => setConfirming(false)} disabled={busy}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {!action && contract.status === "active" && (
        <p style={{ margin: 0, fontSize: "0.85rem", opacity: 0.75 }}>
          El propietario lo marcará como completado cuando termine el acuerdo.
        </p>
      )}

      {error && (
        <p role="alert" style={{ color: "var(--danger, #dc2626)", fontSize: "0.85rem", margin: "0.5rem 0 0" }}>
          {error}
        </p>
      )}
    </div>
  );
}
