import { useEffect, useState } from "react";
import { useUser } from "@clerk/clerk-react";
import { Link } from "@tanstack/react-router";
import type { PaymentDto } from "@terrashare/shared";
import { Check, Clock, Lock } from "lucide-react";
import { confirmPayment, getPaymentsByRequest, getRentalRequestById } from "../services/api";
import { paidMessage } from "../lib/payment-text";
import "./checkout.css";

type Verify = "checking" | "paid" | "pending" | "error";

export default function PaymentSuccessPage() {
  const searchParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const requestId = searchParams.get("requestId");
  const { isLoaded } = useUser();
  const [verify, setVerify] = useState<Verify>("checking");
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [operation, setOperation] = useState<string | undefined>();

  useEffect(() => {
    if (!requestId) {
      setVerify("error");
      return;
    }
    // Stripe vuelve con una carga completa: hasta que Clerk no recupera la sesión,
    // la petición saldría sin identificar y un pago hecho se vería como pendiente.
    if (!isLoaded) return;

    let active = true;
    // Confirmamos primero contra Stripe (no dependemos de que el webhook haya
    // llegado en local); luego leemos el pago para mostrar el detalle.
    confirmPayment(requestId)
      .catch(() => null)
      .then(() =>
        Promise.all([
          getPaymentsByRequest(requestId),
          getRentalRequestById(requestId).catch(() => null),
        ]),
      )
      .then(([payments, request]) => {
        if (!active) return;
        setOperation(request?.operation);
        const paid = payments.find((p) => p.status === "paid");
        setPayment(paid ?? payments[0] ?? null);
        setVerify(paid ? "paid" : "pending");
      })
      .catch(() => active && setVerify("error"));
    return () => {
      active = false;
    };
  }, [requestId, isLoaded]);

  const isPaid = verify === "paid";

  return (
    <div className="co">
      <div className="co-card">
        <div className={`co-icon ${isPaid ? "" : "co-icon--wait"}`}>
          {isPaid ? <Check size={42} strokeWidth={2.5} /> : <Clock size={40} strokeWidth={2.2} />}
        </div>

        <h1 data-testid="payment-result-title" className="co-title">{isPaid ? "¡Pago confirmado!" : verify === "checking" ? "Verificando pago…" : "Pago en proceso"}</h1>
        <p className="co-text">
          {isPaid ? (
            paidMessage(operation)
          ) : verify === "error" ? (
            "No pudimos verificar el pago. Si ya pagaste, recibirás un correo de confirmación."
          ) : (
            "Estamos confirmando tu pago con Stripe. Esto puede tardar unos segundos."
          )}
        </p>

        {payment && (
          <div className="co-details">
            <div className="co-detail">
              <span className="co-detail__k">Monto</span>
              <span className="co-detail__v">
                ${payment.amount?.toLocaleString("es-PA")} {payment.currency ?? "USD"}
              </span>
            </div>
            <div className="co-detail">
              <span className="co-detail__k">Estado</span>
              <span className="co-detail__v">{isPaid ? "Pagado" : "Pendiente"}</span>
            </div>
            <div className="co-detail">
              <span className="co-detail__k">Referencia</span>
              <span className="co-detail__v co-detail__v--mono">{payment.id}</span>
            </div>
          </div>
        )}

        <div className="co-actions">
          <Link to="/dashboard/payments" className="co-btn co-btn--primary">
            Ver mis pagos
          </Link>
          <Link to="/dashboard" className="co-btn co-btn--ghost">
            Ir al inicio
          </Link>
        </div>

        <div className="co-secure">
          <Lock size={13} /> Procesado de forma segura con Stripe
        </div>
      </div>
    </div>
  );
}
