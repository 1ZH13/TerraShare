package terrashare.pantallas;

import static terrashare.pantallas.Pantalla.dentroDe;
import static terrashare.pantallas.Pantalla.elemento;

import net.serenitybdd.screenplay.targets.Target;

/** Formulario de solicitud y tarjetas del inicio, tanto enviadas como recibidas. */
public final class Solicitud {

    public static final Target ALQUILAR = elemento("Solicitar alquiler", "land-rent-button");
    public static final Target DESDE = elemento("la fecha de inicio", "reserve-start-input");
    public static final Target HASTA = elemento("la fecha de fin", "reserve-end-input");
    public static final Target ENVIAR = elemento("Enviar solicitud", "reserve-submit-button");

    public static final Target ENVIADA_ESTADO =
            dentroDe("el estado de la solicitud enviada", "sent-request-{0}", "sent-request-status");
    public static final Target CANCELAR =
            dentroDe("Cancelar solicitud", "sent-request-{0}", "sent-request-cancel-button");
    public static final Target CONFIRMAR_CANCELACION =
            dentroDe("Sí, cancelar", "sent-request-{0}", "sent-request-cancel-confirm-button");

    public static final Target RECIBIDA_ESTADO =
            dentroDe("el estado de la solicitud recibida", "received-request-{0}", "received-request-status");
    public static final Target APROBAR =
            dentroDe("Aprobar", "received-request-{0}", "received-request-approve-button");
    public static final Target RECHAZAR =
            dentroDe("Rechazar", "received-request-{0}", "received-request-reject-button");

    private Solicitud() {}
}
