import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useUser } from "@clerk/clerk-react";
import type { ContractDto } from "@terrashare/shared";
import { shortId } from "../lib/short-id";
import { contractStatusConfig, nextContractAction } from "../lib/contract-status";
import { PRIMARY_BUTTON_STYLE } from "../components/modal-styles";
import { listContracts } from "../services/api";

const steps = ["Borrador", "Firma", "Activo", "Completado"];

const actionLabel = { sign: "Revisar y firmar", complete: "Revisar y completar" } as const;

export default function ContractsPage() {
  const { user } = useUser();
  const [contracts, setContracts] = useState<ContractDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    listContracts()
      .then(setContracts)
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudieron cargar los contratos"))
      .finally(() => setLoading(false));
  }, [user]);

  if (loading) {
    return (
      <div>
        <div className="section-header">
          <h1>Mis Contratos</h1>
          <p>Seguimiento de contratos de alquiler y compraventa</p>
        </div>
        <div className="glass-panel" style={{ marginTop: "1.5rem", textAlign: "center", padding: "3rem" }}>
          Cargando contratos...
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="section-header">
        <h1>Mis Contratos</h1>
        <p>Seguimiento de contratos de alquiler y compraventa</p>
      </div>

      {error && (
        <div className="glass-panel" style={{ marginTop: "1.5rem", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)" }}>
          <p style={{ color: "var(--danger, #dc2626)" }}>{error}</p>
        </div>
      )}

      {error ? null : contracts.length === 0 ? (
        <div className="glass-panel" style={{ marginTop: "1.5rem" }}>
          <p>No tienes contratos aún.</p>
          <p style={{ opacity: 0.7, marginTop: "0.5rem" }}>Los contratos se generan cuando una solicitud es aprobada.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", marginTop: "1.5rem" }}>
          {contracts.map((contract) => {
            const status = contractStatusConfig[contract.status];
            const action = nextContractAction(contract, user?.id);
            return (
              <div key={contract.id} className="glass-panel">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: "1rem" }}>
                  <div>
                    <h3 style={{ margin: 0 }}>Contrato #{shortId(contract.id)}</h3>
                    <p style={{ margin: "0.25rem 0", opacity: 0.6, fontSize: "0.85rem" }}>
                      Solicitud: {shortId(contract.rentalRequestId)}
                    </p>
                  </div>
                  <span style={{
                    padding: "0.25rem 0.75rem",
                    borderRadius: "999px",
                    background: status.bg,
                    color: status.color,
                    fontWeight: 600,
                    fontSize: "0.85rem",
                  }}>
                    {status.label}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0", margin: "1rem 0", position: "relative" }}>
                  {steps.map((step, i) => {
                    const isActive = status.step >= i + 1;
                    const isCurrent = status.step === i + 1;
                    return (
                      <div key={step} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
                        <div style={{
                          width: "2rem",
                          height: "2rem",
                          borderRadius: "999px",
                          background: isActive ? "var(--leaf-700, #059669)" : "#e5e7eb",
                          color: isActive ? "white" : "#9ca3af",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 700,
                          fontSize: "0.8rem",
                          border: isCurrent ? "3px solid var(--leaf-500, #10b981)" : "none",
                          zIndex: 1,
                        }}>
                          {i + 1}
                        </div>
                        <span style={{ fontSize: "0.7rem", marginTop: "0.25rem", opacity: isActive ? 1 : 0.5 }}>
                          {step}
                        </span>
                        {i < steps.length - 1 && (
                          <div style={{
                            position: "absolute",
                            top: "1rem",
                            left: "50%",
                            width: "100%",
                            height: "2px",
                            background: isActive ? "var(--leaf-700, #059669)" : "#e5e7eb",
                            zIndex: 0,
                          }} />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>
                  <p style={{ margin: "0.25rem 0" }}>
                    <strong>Período:</strong> {contract.terms?.startsAt || "—"} → {contract.terms?.endsAt || "—"}
                  </p>
                  <p style={{ margin: "0.25rem 0" }}>
                    <strong>Creado:</strong> {contract.createdAt ? new Date(contract.createdAt).toLocaleDateString("es-PA", { dateStyle: "medium" }) : "—"}
                  </p>
                </div>

                <Link data-testid={`contract-${contract.id}-link`}
                  to="/dashboard/contracts/$id"
                  params={{ id: contract.id }}
                  style={{ ...PRIMARY_BUTTON_STYLE, marginTop: "1rem", textDecoration: "none" }}
                >
                  {action ? actionLabel[action] : "Ver contrato"}
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
