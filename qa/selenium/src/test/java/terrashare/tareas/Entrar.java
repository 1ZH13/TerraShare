package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.actions.Click;
import net.serenitybdd.screenplay.actions.Enter;
import terrashare.habilidades.TenerCuenta;
import terrashare.pantallas.Acceso;

public final class Entrar {

    private Entrar() {}

    /** Con un pase de un solo uso de Clerk, sin escribir la contraseña. */
    public static Performable enSuCuenta() {
        return Task.where("{0} entra en su cuenta",
                Abrir.laPagina("/"),
                Task.where("{0} usa su pase de Clerk", actor -> TenerCuenta.como(actor).entrar()));
    }

    /** `busco` o `ofrezco`: decide qué solicitudes muestra el inicio. */
    public static Performable enModo(String modo) {
        return Task.where("{0} entra en su cuenta en modo " + modo,
                enSuCuenta(),
                Llamar.aLaApi("PATCH", "/auth/profile", "{\"marketPreference\":\"" + modo + "\"}", 200));
    }

    public static Performable conElCorreo(String correo) {
        return Task.where("{0} intenta entrar con " + correo,
                Enter.theValue(correo).into(Acceso.CORREO),
                Click.on(Acceso.CONTINUAR));
    }
}
