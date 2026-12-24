package terrashare.objetivos;

import static net.serenitybdd.screenplay.EventualConsequence.eventually;
import static net.serenitybdd.screenplay.GivenWhenThen.seeThat;

import java.util.UUID;
import net.serenitybdd.junit5.SerenityJUnit5Extension;
import net.serenitybdd.screenplay.Actor;
import net.serenitybdd.screenplay.Consequence;
import net.serenitybdd.screenplay.Question;
import net.serenitybdd.screenplay.actors.OnStage;
import net.serenitybdd.screenplay.actors.OnlineCast;
import org.hamcrest.Matcher;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.extension.ExtendWith;
import terrashare.actores.Persona;
import terrashare.habilidades.TenerCuenta;

/** Base de los recorridos: cada actor tiene su propio navegador y su cuenta. */
@ExtendWith(SerenityJUnit5Extension.class)
abstract class Recorrido {

    @BeforeEach
    void abrirEscenario() {
        OnStage.setTheStage(new OnlineCast());
    }

    @AfterEach
    void cerrarEscenario() {
        OnStage.drawTheCurtain();
    }

    static Actor actor(Persona persona) {
        Actor actor = OnStage.theActorCalled(persona.nombre);
        return actor.can(TenerCuenta.de(persona, actor));
    }

    static String tituloNuevo() {
        return "Finca Selenium " + UUID.randomUUID().toString().substring(0, 8);
    }

    /** Espera a que se cumpla, sin pausas fijas. */
    static <T> Consequence<T> veQue(Question<T> pregunta, Matcher<T> esperado) {
        return eventually(seeThat(pregunta, esperado)).waitingForNoLongerThan(15).seconds();
    }
}
