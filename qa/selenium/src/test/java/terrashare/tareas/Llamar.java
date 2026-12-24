package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import terrashare.habilidades.TenerCuenta;
import terrashare.habilidades.TenerCuenta.Respuesta;

/** Prepara datos por la API, para que cada recorrido solo use la web en lo que comprueba. */
public final class Llamar {

    private Llamar() {}

    static Performable aLaApi(String metodo, String ruta, String cuerpo, int esperado) {
        return Task.where("{0} prepara los datos: " + metodo + " " + ruta,
                actor -> exigir(TenerCuenta.como(actor).pedir(metodo, ruta, cuerpo), esperado, metodo + " " + ruta));
    }

    static Respuesta exigir(Respuesta respuesta, int esperado, String que) {
        if (respuesta.estado() != esperado) {
            throw new IllegalStateException(que + " respondió " + respuesta.estado() + " y no " + esperado);
        }
        return respuesta;
    }
}
