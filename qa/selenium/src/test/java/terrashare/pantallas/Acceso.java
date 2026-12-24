package terrashare.pantallas;

import net.serenitybdd.screenplay.targets.Target;

/** Formulario de Clerk: no es nuestro, así que se localiza por nombre de campo y clases de Clerk. */
public final class Acceso {

    public static final Target CORREO = Target.the("el correo").locatedBy("css:input[name='identifier']");
    public static final Target CONTINUAR = Target.the("Continuar").locatedBy(".cl-formButtonPrimary");
    public static final Target ERROR = Target.the("el error del formulario").locatedBy(".cl-formFieldErrorText");

    private Acceso() {}
}
