package terrashare.preguntas;

import java.net.URI;
import net.serenitybdd.screenplay.Question;
import net.serenitybdd.screenplay.abilities.BrowseTheWeb;
import net.serenitybdd.screenplay.questions.Text;
import terrashare.pantallas.Acceso;
import terrashare.pantallas.Administracion;
import terrashare.pantallas.Avisos;
import terrashare.pantallas.Contrato;
import terrashare.pantallas.Solicitud;

/** Lo que una persona ve en su pantalla. */
public final class LaWeb {

    private LaWeb() {}

    public static Question<String> direccion() {
        return Question.about("la página en la que está")
                .answeredBy(actor -> URI.create(BrowseTheWeb.as(actor).getDriver().getCurrentUrl()).getPath());
    }

    public static Question<String> errorDeAcceso() {
        return Question.about("el error al entrar").answeredBy(Text.of(Acceso.ERROR)::answeredBy);
    }

    public static Question<String> estadoDeLaEnviada(String solicitud) {
        return Question.about("el estado de su solicitud")
                .answeredBy(Text.of(Solicitud.ENVIADA_ESTADO.of(solicitud))::answeredBy);
    }

    public static Question<String> estadoDeLaRecibida(String solicitud) {
        return Question.about("el estado de la solicitud recibida")
                .answeredBy(Text.of(Solicitud.RECIBIDA_ESTADO.of(solicitud))::answeredBy);
    }

    public static Question<String> estadoDelContrato() {
        return Question.about("el estado del contrato").answeredBy(Text.of(Contrato.ESTADO)::answeredBy);
    }

    public static Question<String> avisoMasReciente() {
        return Question.about("el aviso más reciente").answeredBy(Text.of(Avisos.TEXTOS)::answeredBy);
    }

    public static Question<String> accionSobre(String usuario) {
        return Question.about("la acción disponible sobre la cuenta")
                .answeredBy(Text.of(Administracion.CAMBIAR_ESTADO.of(usuario))::answeredBy);
    }
}
