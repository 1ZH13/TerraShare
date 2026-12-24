package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.actions.Click;
import terrashare.pantallas.Solicitud;

public final class Solicitar {

    private Solicitar() {}

    public static Performable elTerreno(String terreno, String desde, String hasta) {
        return Task.where("{0} solicita el terreno del " + desde + " al " + hasta,
                Abrir.laPagina("/lands/" + terreno),
                Click.on(Solicitud.ALQUILAR),
                Escribir.laFecha(desde, Solicitud.DESDE),
                Escribir.laFecha(hasta, Solicitud.HASTA),
                Click.on(Solicitud.ENVIAR));
    }
}
