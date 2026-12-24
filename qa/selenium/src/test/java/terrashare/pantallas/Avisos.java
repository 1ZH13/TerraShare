package terrashare.pantallas;

import net.serenitybdd.screenplay.targets.Target;

public final class Avisos {

    public static final Target TEXTOS = Target.the("los avisos").locatedBy("[data-testid='notification-title']");

    private Avisos() {}
}
