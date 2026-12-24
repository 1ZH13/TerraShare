import { useState } from "react";
import { useAuth, useClerk } from "@clerk/clerk-react";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export default function PrivacyPage() {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exportData, setExportData] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState("");

  const buildHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const token = await getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
    else if (import.meta.env.DEV) { headers["x-dev-user-id"] = "web_dev_user"; headers["x-dev-role"] = "user"; }
    return headers;
  };

  const handleExport = async () => {
    setExporting(true);
    setMsg("");
    try {
      const headers = await buildHeaders();
      const res = await fetch(`${BASE_URL}/api/v1/me/data-export`, { headers });
      const data = await res.json();
      setExportData(data?.data || data);
      setMsg("Datos exportados correctamente");
    } catch {
      setMsg("Error al exportar datos");
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setMsg("");
    try {
      const headers = await buildHeaders();
      const res = await fetch(`${BASE_URL}/api/v1/me`, {
        method: "DELETE",
        headers,
      });
      if (res.ok) {
        // La cuenta ya no existe: la sesión tampoco sirve, aunque cerrarla falle.
        await signOut().catch(() => {});
        window.location.assign("/");
        return;
      }
      const body = await res.json().catch(() => null);
      setMsg(body?.error?.message ?? "Error al eliminar cuenta");
    } catch {
      setMsg("Error al eliminar cuenta");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="section-header">
        <h1>Privacidad y datos</h1>
        <p>Gestiona tus datos personales y tu cuenta</p>
      </div>

      <div className="glass-panel" style={{ marginTop: "1.5rem" }}>
        <h3 style={{ margin: "0 0 0.5rem" }}>Exportar mis datos</h3>
        <p style={{ margin: "0 0 1rem", opacity: 0.7, fontSize: "0.9rem" }}>
          Descarga una copia de tus datos personales almacenados en la plataforma (RGPD).
        </p>
        <button data-testid="privacy-export-button" className="btn btn-primary" onClick={handleExport} disabled={exporting}>
          {exporting ? "Exportando..." : "Exportar datos"}
        </button>
        {exportData && (
          <div style={{ marginTop: "1rem" }}>
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Ver datos exportados</summary>
              <pre style={{
                marginTop: "0.5rem",
                padding: "1rem",
                background: "rgba(0,0,0,0.05)",
                borderRadius: "0.5rem",
                fontSize: "0.8rem",
                overflow: "auto",
                maxHeight: "300px",
              }}>
                {JSON.stringify(exportData, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </div>

      <div className="glass-panel" style={{ marginTop: "1.5rem", border: "1px solid rgba(239,68,68,0.3)" }}>
        <h3 style={{ margin: "0 0 0.5rem", color: "var(--danger)" }}>Eliminar mi cuenta</h3>
        <p style={{ margin: "0 0 1rem", opacity: 0.7, fontSize: "0.9rem" }}>
          Elimina tu cuenta de forma permanente. Tus datos personales se anonimizarán.
        </p>
        {!confirmDelete ? (
          <button data-testid="privacy-delete-button" className="btn btn-ghost" style={{ borderColor: "var(--danger)", color: "var(--danger)" }} onClick={() => setConfirmDelete(true)}>
            Eliminar cuenta
          </button>
        ) : (
          <>
          <p data-testid="privacy-delete-warning" style={{ margin: "0 0 1rem", fontWeight: 600 }}>
            Es definitivo: no podrás volver a entrar ni recuperar la cuenta, y tus terrenos se retirarán del catálogo.
          </p>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <span style={{ fontWeight: 600 }}>¿Estás seguro?</span>
            <button data-testid="privacy-delete-cancel-button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancelar
            </button>
            <button data-testid="privacy-delete-confirm-button" className="btn btn-primary" style={{ background: "var(--danger)" }} onClick={handleDelete} disabled={deleting}>
              {deleting ? "Eliminando..." : "Sí, eliminar"}
            </button>
          </div>
          </>
        )}
      </div>

      {msg && (
        <div className="glass-panel" role="status" data-testid="privacy-message" style={{ marginTop: "1rem" }}>
          <p>{msg}</p>
        </div>
      )}

      <div className="glass-panel" style={{ marginTop: "1.5rem" }}>
        <h3 style={{ margin: "0 0 0.5rem" }}>Retención de datos</h3>
        <ul style={{ margin: 0, paddingLeft: "1.5rem", opacity: 0.8 }}>
          <li>Tus datos de perfil se mantienen mientras tu cuenta esté activa.</li>
          <li>Los terrenos publicados se conservan según su estado.</li>
          <li>Las solicitudes y pagos se mantienen por razones legales (5 años).</li>
          <li>Al eliminar tu cuenta, tus datos personales se anonimizan.</li>
        </ul>
      </div>
    </div>
  );
}
