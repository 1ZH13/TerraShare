package terrashare.pantallas;

import static terrashare.pantallas.Pantalla.elemento;

import net.serenitybdd.screenplay.targets.Target;

public final class Contrato {

    public static final Target ABRIR = elemento("el contrato en la lista", "contract-{0}-link");
    public static final Target ESTADO = elemento("el estado del contrato", "contract-status");
    public static final Target FIRMAR = elemento("Firmar contrato", "contract-sign-button");
    public static final Target COMPLETAR = elemento("Completar contrato", "contract-complete-button");
    public static final Target CONFIRMAR = elemento("la confirmación", "contract-confirm-button");
    public static final Target RESENA = elemento("Dejar una reseña", "contract-review-button");

    private Contrato() {}
}
