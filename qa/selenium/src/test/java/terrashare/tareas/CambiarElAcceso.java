package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.actions.Click;
import terrashare.pantallas.Administracion;

public final class CambiarElAcceso {

    private CambiarElAcceso() {}

    /** Bloquea a quien está activo y desbloquea a quien está bloqueado. */
    public static Performable de(String nombre, String usuario) {
        return Task.where("{0} cambia el acceso de " + nombre,
                Abrir.laPagina("/dashboard/admin/users"),
                Click.on(Administracion.CAMBIAR_ESTADO.of(usuario)));
    }
}
