package terrashare.pantallas;

import static terrashare.pantallas.Pantalla.elemento;

import net.serenitybdd.screenplay.targets.Target;

public final class Publicacion {

    public static final Target TITULO = elemento("el título", "publish-title-input");
    public static final Target AREA = elemento("el área", "publish-area-input");
    public static final Target GANADERIA = elemento("el uso ganadería", "publish-use-ganaderia");
    public static final Target PROVINCIA = elemento("la provincia", "publish-province-select");
    public static final Target DISTRITO = elemento("el distrito", "publish-district-select");
    public static final Target PRECIO = elemento("el precio", "publish-price-input");
    public static final Target SIGUIENTE = elemento("Siguiente", "publish-next-button");
    public static final Target PUBLICAR = elemento("Publicar", "publish-submit-button");
    public static final Target MIS_TERRENOS =
            Target.the("mis terrenos").locatedBy("css:a[data-testid^='my-land-']");

    private Publicacion() {}
}
