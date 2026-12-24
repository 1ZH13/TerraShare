package terrashare.pantallas;

import static terrashare.pantallas.Pantalla.elemento;

import net.serenitybdd.screenplay.targets.Target;

public final class Administracion {

    public static final Target CAMBIAR_ESTADO = elemento("el botón de bloqueo", "admin-user-{0}-status-button");

    private Administracion() {}
}
