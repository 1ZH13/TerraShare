package terrashare.objetivos;

import static org.hamcrest.Matchers.equalTo;
import static terrashare.actores.Persona.DUENO;
import static terrashare.actores.Persona.INTERESADO;

import java.util.ArrayList;
import java.util.List;
import net.serenitybdd.screenplay.Actor;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import terrashare.preguntas.LaApi;
import terrashare.preguntas.LaWeb;
import terrashare.tareas.Abrir;
import terrashare.tareas.AvanzarElContrato;
import terrashare.tareas.Entrar;
import terrashare.tareas.Preparar;
import terrashare.tareas.PublicarUnTerreno;
import terrashare.tareas.Responder;
import terrashare.tareas.Solicitar;

@DisplayName("Alquilar un terreno")
class AlquilerTest extends Recorrido {

    private final List<String> terrenos = new ArrayList<>();
    private final List<String> solicitudes = new ArrayList<>();

    /** El inicio muestra primero las pendientes: las que sobren taparían las del siguiente recorrido. */
    @AfterEach
    void retirarLasPendientes() {
        actor(INTERESADO).attemptsTo(Preparar.sinSolicitudesPendientes(solicitudes));
    }

    /** Marta con un terreno publicado y Bob con una solicitud pendiente sobre él. */
    private void unaSolicitudPendiente(Actor marta, Actor bob) {
        marta.attemptsTo(Entrar.enModo("ofrezco"), Preparar.unTerrenoPublicado(tituloNuevo(), terrenos::add));
        bob.attemptsTo(Entrar.enModo("busco"), Preparar.unaSolicitud(terrenos.getFirst(), 2095, solicitudes::add));
    }

    @Test
    @DisplayName("ALQ-01: publicar, solicitar y aprobar")
    void alquilar() {
        var marta = actor(DUENO);
        var bob = actor(INTERESADO);
        String titulo = tituloNuevo();
        marta.attemptsTo(Entrar.enModo("ofrezco"), PublicarUnTerreno.llamado(titulo));
        String terreno = LaApi.idEn(marta, "/lands/me", "title", titulo);

        bob.attemptsTo(Entrar.enModo("busco"), Solicitar.elTerreno(terreno, "2095-01-01", "2095-12-31"));
        bob.should(veQue(LaWeb.direccion(), equalTo("/dashboard")));
        String solicitud = LaApi.idEn(bob, "/rental-requests", "landId", terreno);
        solicitudes.add(solicitud);
        bob.should(veQue(LaWeb.estadoDeLaEnviada(solicitud), equalTo("Pendiente")));

        marta.attemptsTo(Responder.aprobando(solicitud));
        marta.should(veQue(LaWeb.estadoDeLaRecibida(solicitud), equalTo("Aprobada")));

        bob.attemptsTo(Abrir.laPagina("/dashboard"));
        bob.should(veQue(LaWeb.estadoDeLaEnviada(solicitud), equalTo("Aprobada")));
        bob.should(veQue(LaApi.estadoGuardadoDe(solicitud), equalTo("approved")));
    }

    @Test
    @DisplayName("ALQ-02: con ocho solicitudes pendientes, el dueño ve y responde la más antigua")
    void verTodasLasPendientes() {
        var marta = actor(DUENO);
        var bob = actor(INTERESADO);
        unaSolicitudPendiente(marta, bob);
        for (int anio = 2096; anio < 2103; anio++) {
            bob.attemptsTo(Preparar.unaSolicitud(terrenos.getFirst(), anio, solicitudes::add));
        }

        marta.attemptsTo(Abrir.laPagina("/dashboard"));
        for (String solicitud : solicitudes) {
            marta.should(veQue(LaWeb.estadoDeLaRecibida(solicitud), equalTo("Pendiente")));
        }
        marta.attemptsTo(Responder.aprobando(solicitudes.getFirst()));
        marta.should(veQue(LaWeb.estadoDeLaRecibida(solicitudes.getFirst()), equalTo("Aprobada")));
        marta.should(veQue(LaApi.estadoGuardadoDe(solicitudes.getFirst()), equalTo("approved")));
    }

    @Test
    @DisplayName("ALQ-07: el dueño rechaza y el interesado recibe el aviso")
    void rechazar() {
        var marta = actor(DUENO);
        var bob = actor(INTERESADO);
        unaSolicitudPendiente(marta, bob);

        marta.attemptsTo(Responder.rechazando(solicitudes.getFirst()));
        marta.should(veQue(LaWeb.estadoDeLaRecibida(solicitudes.getFirst()), equalTo("Rechazada")));

        bob.attemptsTo(Abrir.laPagina("/dashboard"));
        bob.should(veQue(LaWeb.estadoDeLaEnviada(solicitudes.getFirst()), equalTo("Rechazada")));
        bob.attemptsTo(Abrir.laPagina("/dashboard/notifications"));
        bob.should(veQue(LaWeb.avisoMasReciente(), equalTo("Solicitud rechazada")));
    }

    @Test
    @DisplayName("ALQ-06: el interesado cancela y el dueño recibe el aviso")
    void cancelar() {
        var marta = actor(DUENO);
        var bob = actor(INTERESADO);
        unaSolicitudPendiente(marta, bob);

        bob.attemptsTo(Responder.cancelando(solicitudes.getFirst()));
        bob.should(veQue(LaWeb.estadoDeLaEnviada(solicitudes.getFirst()), equalTo("Cancelada")));

        marta.attemptsTo(Abrir.laPagina("/dashboard/notifications"));
        marta.should(veQue(LaWeb.avisoMasReciente(), equalTo("Solicitud cancelada")));
    }

    @Test
    @DisplayName("ALQ-09: el dueño firma el contrato pagado y lo completa")
    void firmarYCompletar() {
        var marta = actor(DUENO);
        var bob = actor(INTERESADO);
        unaSolicitudPendiente(marta, bob);
        marta.attemptsTo(Preparar.laAprobacionDe(solicitudes.getFirst()));
        bob.attemptsTo(Preparar.elPagoDe(solicitudes.getFirst()));
        String contrato = LaApi.idEn(marta, "/contracts", "rentalRequestId", solicitudes.getFirst());

        marta.attemptsTo(AvanzarElContrato.abriendolo(contrato));
        marta.should(veQue(LaWeb.estadoDelContrato(), equalTo("Pendiente de firma")));
        marta.attemptsTo(AvanzarElContrato.firmandolo());
        marta.should(veQue(LaWeb.estadoDelContrato(), equalTo("Activo")));
        marta.attemptsTo(AvanzarElContrato.completandolo());
        marta.should(veQue(LaWeb.estadoDelContrato(), equalTo("Completado")));

        bob.attemptsTo(AvanzarElContrato.abriendolo(contrato));
        bob.should(veQue(LaWeb.estadoDelContrato(), equalTo("Completado")));
    }
}
