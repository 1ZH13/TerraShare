package terrashare.tareas;

import static terrashare.tareas.Llamar.exigir;

import java.util.List;
import java.util.function.Consumer;
import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import terrashare.habilidades.TenerCuenta;

/** Deja listo el punto de partida de un recorrido. Los ids creados se entregan a quien llama. */
public final class Preparar {

    private Preparar() {}

    public static Performable unTerrenoPublicado(String titulo, Consumer<String> alCrear) {
        return Task.where("{0} tiene publicado «" + titulo + "»", actor -> {
            var cuenta = TenerCuenta.como(actor);
            String id = exigir(cuenta.pedir("POST", "/lands", """
                    {"title":"%s","area":5,"allowedUses":["ganaderia"],"availability":{},
                     "location":{"province":"Coclé","district":"Penonomé"},
                     "priceRule":{"currency":"USD","pricePerMonth":100}}""".formatted(titulo)), 201, "Crear el terreno").texto("id");
            exigir(cuenta.pedir("PATCH", "/lands/" + id + "/status", "{\"status\":\"active\"}"), 200, "Publicar el terreno");
            alCrear.accept(id);
        });
    }

    public static Performable unaSolicitud(String terreno, int anio, Consumer<String> alCrear) {
        return Task.where("{0} ha solicitado el terreno para " + anio, actor -> {
            String cuerpo = """
                    {"landId":"%s","operation":"alquiler","intendedUse":"ganaderia",
                     "period":{"startDate":"%d-01-01","endDate":"%d-06-30"}}""".formatted(terreno, anio, anio);
            alCrear.accept(exigir(TenerCuenta.como(actor).pedir("POST", "/rental-requests", cuerpo), 201, "Solicitar").texto("id"));
        });
    }

    /** Cancela las que sigan pendientes; las ya respondidas se dejan como están. */
    public static Performable sinSolicitudesPendientes(List<String> solicitudes) {
        return Task.where("{0} retira las solicitudes pendientes", actor -> {
            var cuenta = TenerCuenta.como(actor);
            for (String solicitud : solicitudes) {
                String ruta = "/rental-requests/" + solicitud;
                if ("pending_owner".equals(cuenta.pedir("GET", ruta, null).texto("status"))) {
                    exigir(cuenta.pedir("PATCH", ruta + "/status", "{\"status\":\"cancelled\"}"), 200, "Cancelar");
                }
            }
        });
    }

    public static Performable laAprobacionDe(String solicitud) {
        return Llamar.aLaApi("PATCH", "/rental-requests/" + solicitud + "/status", "{\"status\":\"approved\"}", 200);
    }

    /** QA no tiene Stripe: se inicia el pago y se simula el aviso de que se cobró. */
    public static Performable elPagoDe(String solicitud) {
        return Task.where("{0} ha pagado la solicitud", actor -> {
            String pago = exigir(TenerCuenta.como(actor).pedir("POST", "/payments/checkout-session", """
                    {"rentalRequestId":"%s","currency":"USD",
                     "successUrl":"http://localhost:8180/ok","cancelUrl":"http://localhost:8180/no"}""".formatted(solicitud)),
                    201, "Iniciar el pago").texto("paymentId");
            exigir(TenerCuenta.pedirSinSesion("POST", "/webhooks/stripe", """
                    {"id":"evt_%1$s","type":"checkout.session.completed",
                     "data":{"object":{"id":"cs_%1$s","client_reference_id":"%1$s","payment_status":"paid"}}}""".formatted(pago)),
                    200, "Avisar del pago");
        });
    }

    public static Performable laCuentaActiva(String usuario) {
        return Llamar.aLaApi("PATCH", "/admin/users/" + usuario + "/status", "{\"status\":\"active\"}", 200);
    }
}
