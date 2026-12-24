package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.actions.Click;
import terrashare.pantallas.Solicitud;

/** Lo que cada parte puede hacer con una solicitud desde su inicio. */
public final class Responder {

    private Responder() {}

    public static Performable aprobando(String solicitud) {
        return Task.where("{0} aprueba la solicitud",
                Abrir.laPagina("/dashboard"), Click.on(Solicitud.APROBAR.of(solicitud)));
    }

    public static Performable rechazando(String solicitud) {
        return Task.where("{0} rechaza la solicitud",
                Abrir.laPagina("/dashboard"), Click.on(Solicitud.RECHAZAR.of(solicitud)));
    }

    public static Performable cancelando(String solicitud) {
        return Task.where("{0} cancela su solicitud",
                Abrir.laPagina("/dashboard"),
                Click.on(Solicitud.CANCELAR.of(solicitud)),
                Click.on(Solicitud.CONFIRMAR_CANCELACION.of(solicitud)));
    }
}
