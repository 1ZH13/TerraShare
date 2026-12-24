package terrashare.pantallas;

import net.serenitybdd.screenplay.targets.Target;

/** Localiza elementos por su `data-testid`. `{0}` se sustituye con `Target.of(...)`. */
final class Pantalla {

    private Pantalla() {}

    static Target elemento(String descripcion, String testId) {
        return Target.the(descripcion).locatedBy("[data-testid='" + testId + "']");
    }

    static Target dentroDe(String descripcion, String contenedor, String testId) {
        return Target.the(descripcion)
                .locatedBy("[data-testid='" + contenedor + "'] [data-testid='" + testId + "']");
    }
}
