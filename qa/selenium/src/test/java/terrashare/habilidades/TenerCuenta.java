package terrashare.habilidades;

import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import net.serenitybdd.model.environment.ConfiguredEnvironment;
import net.serenitybdd.screenplay.Ability;
import net.serenitybdd.screenplay.Actor;
import net.serenitybdd.screenplay.abilities.BrowseTheWeb;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import terrashare.actores.Persona;

/** Permite entrar con una cuenta de prueba y usar la API con la sesión de su navegador. */
public final class TenerCuenta implements Ability {

    private static final HttpClient HTTP = HttpClient.newHttpClient();
    private static final String API = ConfiguredEnvironment.getEnvironmentVariables().getProperty("qa.api.url");

    /** Respuesta de la API: estado y contenido de `data`. */
    public record Respuesta(int estado, JsonElement datos) {
        public String texto(String campo) {
            return datos.getAsJsonObject().get(campo).getAsString();
        }
    }

    private final Persona persona;
    private final WebDriver navegador;

    private TenerCuenta(Persona persona, WebDriver navegador) {
        this.persona = persona;
        this.navegador = navegador;
    }

    public static TenerCuenta de(Persona persona, Actor actor) {
        return new TenerCuenta(persona, BrowseTheWeb.as(actor).getDriver());
    }

    public static TenerCuenta como(Actor actor) {
        return actor.abilityTo(TenerCuenta.class);
    }

    /** Abre la sesión en la página actual, que ya debe tener la aplicación cargada. */
    public void entrar() {
        String resultado = ejecutar(
                """
                const [pase, fin] = arguments;
                (async () => {
                  while (!window.Clerk?.loaded) await new Promise((r) => setTimeout(r, 50));
                  const intento = await Clerk.client.signIn.create({ strategy: "ticket", ticket: pase });
                  await Clerk.setActive({ session: intento.createdSessionId });
                  return "ok";
                })().then(fin, (e) => fin(String(e.message)));
                """,
                ClerkDePruebas.pasePara(persona.correo));
        if (!"ok".equals(resultado)) throw new IllegalStateException("No se pudo iniciar sesión: " + resultado);
    }

    public String id() {
        return ejecutar("arguments[0](Clerk.user.id)");
    }

    public Respuesta pedir(String metodo, String ruta, String cuerpo) {
        String token = ejecutar("Clerk.session.getToken().then(arguments[0])");
        return enviar(metodo, ruta, cuerpo, token);
    }

    /** Petición sin sesión, como los avisos que manda Stripe. */
    public static Respuesta pedirSinSesion(String metodo, String ruta, String cuerpo) {
        return enviar(metodo, ruta, cuerpo, null);
    }

    private static Respuesta enviar(String metodo, String ruta, String cuerpo, String token) {
        var peticion = HttpRequest.newBuilder(URI.create(API + ruta))
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "application/json")
                .method(metodo, cuerpo == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(cuerpo));
        if (token != null) peticion.header("Authorization", "Bearer " + token);
        try {
            var respuesta = HTTP.send(peticion.build(), HttpResponse.BodyHandlers.ofString());
            var json = JsonParser.parseString(respuesta.body()).getAsJsonObject();
            return new Respuesta(respuesta.statusCode(), json.has("data") ? json.get("data") : JsonNull.INSTANCE);
        } catch (IOException e) {
            throw new IllegalStateException("La API de QA no responde en " + API + ": levántala con «bun run qa:up»", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    private String ejecutar(String script, Object... argumentos) {
        navegador.manage().timeouts().scriptTimeout(Duration.ofSeconds(20));
        return (String) ((JavascriptExecutor) navegador).executeAsyncScript(script, argumentos);
    }

    @Override
    public String toString() {
        return "tener la cuenta de " + persona.nombre;
    }
}
