package terrashare.preguntas;

import com.google.gson.JsonObject;
import net.serenitybdd.screenplay.Actor;
import net.serenitybdd.screenplay.Question;
import terrashare.habilidades.TenerCuenta;

/** Lo que quedó guardado, consultado con la sesión de quien pregunta. */
public final class LaApi {

    private LaApi() {}

    public static Question<Integer> respuestaA(String ruta) {
        return Question.about("la respuesta de la API a " + ruta)
                .answeredBy(actor -> TenerCuenta.como(actor).pedir("GET", ruta, null).estado());
    }

    public static Question<String> estadoGuardadoDe(String solicitud) {
        return Question.about("el estado guardado de la solicitud")
                .answeredBy(actor -> TenerCuenta.como(actor).pedir("GET", "/rental-requests/" + solicitud, null).texto("status"));
    }

    /** Id del primer elemento de una lista cuyo campo tiene ese valor. */
    public static String idEn(Actor actor, String lista, String campo, String valor) {
        for (var elemento : TenerCuenta.como(actor).pedir("GET", lista, null).datos().getAsJsonArray()) {
            JsonObject dato = elemento.getAsJsonObject();
            if (dato.has(campo) && valor.equals(dato.get(campo).getAsString())) return dato.get("id").getAsString();
        }
        throw new AssertionError("Ningún elemento de " + lista + " tiene " + campo + " = " + valor);
    }
}
