package terrashare.objetivos;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.emptyOrNullString;
import static terrashare.actores.Persona.ADMINISTRADORA;
import static terrashare.actores.Persona.INTERESADO;
import static terrashare.actores.Persona.VECINA;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import terrashare.habilidades.TenerCuenta;
import terrashare.preguntas.LaApi;
import terrashare.preguntas.LaWeb;
import terrashare.tareas.Abrir;
import terrashare.tareas.CambiarElAcceso;
import terrashare.tareas.Entrar;
import terrashare.tareas.Preparar;

@DisplayName("Acceso y permisos")
class AccesoTest extends Recorrido {

    @Test
    @DisplayName("SES-01: el inicio pide sesión, rechaza un correo desconocido y admite una cuenta")
    void iniciarSesion() {
        var bob = actor(INTERESADO);
        bob.attemptsTo(Abrir.laPagina("/dashboard"));
        bob.should(veQue(LaWeb.direccion(), equalTo("/login")));

        bob.attemptsTo(Entrar.conElCorreo("nadie.terrashare@example.com"));
        bob.should(veQue(LaWeb.errorDeAcceso(), not(emptyOrNullString())));

        bob.attemptsTo(Entrar.enSuCuenta(), Abrir.laPagina("/dashboard"));
        bob.should(veQue(LaWeb.direccion(), equalTo("/dashboard")));
        bob.should(veQue(LaApi.respuestaA("/auth/me"), equalTo(200)));
    }

    @Test
    @DisplayName("PER-02: quien no administra vuelve a su inicio al abrir el panel")
    void panelReservado() {
        var bob = actor(INTERESADO);
        bob.attemptsTo(Entrar.enSuCuenta(), Abrir.laPagina("/dashboard/admin"));
        bob.should(veQue(LaWeb.direccion(), equalTo("/dashboard")));
        bob.should(veQue(LaApi.respuestaA("/admin/users"), equalTo(403)));
    }

    @Test
    @DisplayName("PER-07: la administradora bloquea una cuenta desde el panel y le devuelve el acceso")
    void bloquearUnaCuenta() {
        var alice = actor(VECINA);
        var vero = actor(ADMINISTRADORA);
        alice.attemptsTo(Entrar.enSuCuenta());
        String usuario = TenerCuenta.como(alice).id();
        // Su primera petición la da de alta en QA; una ejecución interrumpida pudo dejarla bloqueada.
        TenerCuenta.como(alice).pedir("GET", "/auth/me", null);
        vero.attemptsTo(Entrar.enSuCuenta(), Preparar.laCuentaActiva(usuario));
        alice.should(veQue(LaApi.respuestaA("/rental-requests"), equalTo(200)));

        vero.attemptsTo(CambiarElAcceso.de("Alice", usuario));
        vero.should(veQue(LaWeb.accionSobre(usuario), equalTo("Desbloquear")));
        alice.should(veQue(LaApi.respuestaA("/rental-requests"), equalTo(403)));

        vero.attemptsTo(CambiarElAcceso.de("Alice", usuario));
        vero.should(veQue(LaWeb.accionSobre(usuario), equalTo("Bloquear")));
        alice.should(veQue(LaApi.respuestaA("/rental-requests"), equalTo(200)));
    }
}
