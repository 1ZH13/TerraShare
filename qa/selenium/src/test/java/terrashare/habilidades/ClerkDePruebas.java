package terrashare.habilidades;

import com.google.gson.JsonParser;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;

/** Pide a Clerk pases de un solo uso, para abrir sesión sin manejar contraseñas. */
final class ClerkDePruebas {

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private ClerkDePruebas() {}

    static String pasePara(String correo) {
        // Codificado: en una dirección, «+» significa espacio.
        String filtro = URLEncoder.encode(correo, StandardCharsets.UTF_8);
        String usuarios = enviar(peticion("/users?email_address=" + filtro).GET());
        var lista = JsonParser.parseString(usuarios).getAsJsonArray();
        if (lista.isEmpty()) {
            throw new IllegalStateException("No existe la cuenta de prueba " + correo + ": créala con «bun run usuarios:prueba»");
        }
        String id = lista.get(0).getAsJsonObject().get("id").getAsString();
        String cuerpo = "{\"user_id\":\"" + id + "\",\"expires_in_seconds\":60}";
        String pase = enviar(peticion("/sign_in_tokens").POST(HttpRequest.BodyPublishers.ofString(cuerpo)));
        return JsonParser.parseString(pase).getAsJsonObject().get("token").getAsString();
    }

    private static HttpRequest.Builder peticion(String ruta) {
        String clave = System.getenv("CLERK_SECRET_KEY");
        // Solo instancias de desarrollo: estas pruebas no deben tocar cuentas de verdad.
        if (clave == null || !clave.startsWith("sk_test_")) {
            throw new IllegalStateException("Falta CLERK_SECRET_KEY de una instancia de desarrollo de Clerk");
        }
        return HttpRequest.newBuilder(URI.create("https://api.clerk.com/v1" + ruta))
                .header("Authorization", "Bearer " + clave)
                .header("Content-Type", "application/json");
    }

    private static String enviar(HttpRequest.Builder peticion) {
        try {
            HttpResponse<String> respuesta = HTTP.send(peticion.build(), HttpResponse.BodyHandlers.ofString());
            if (respuesta.statusCode() != 200) {
                throw new IllegalStateException("Clerk respondió " + respuesta.statusCode());
            }
            return respuesta.body();
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo hablar con Clerk", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
