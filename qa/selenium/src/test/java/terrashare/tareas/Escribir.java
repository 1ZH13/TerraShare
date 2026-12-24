package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.abilities.BrowseTheWeb;
import net.serenitybdd.screenplay.targets.Target;
import org.openqa.selenium.JavascriptExecutor;

final class Escribir {

    private Escribir() {}

    /** Las teclas de un campo de fecha dependen del idioma del equipo: se pone el valor y se avisa a React. */
    static Performable laFecha(String fecha, Target campo) {
        return Task.where("{0} elige " + fecha + " en " + campo.getName(), actor -> {
            var elemento = campo.waitingForNoMoreThan(java.time.Duration.ofSeconds(10)).resolveFor(actor).getElement();
            ((JavascriptExecutor) BrowseTheWeb.as(actor).getDriver()).executeScript(
                    """
                    const [campo, valor] = arguments;
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(campo, valor);
                    campo.dispatchEvent(new Event("input", { bubbles: true }));
                    """, elemento, fecha);
        });
    }
}
