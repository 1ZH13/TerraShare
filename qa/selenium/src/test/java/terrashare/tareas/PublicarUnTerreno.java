package terrashare.tareas;

import static net.serenitybdd.screenplay.matchers.WebElementStateMatchers.isVisible;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.actions.Click;
import net.serenitybdd.screenplay.actions.Enter;
import net.serenitybdd.screenplay.actions.SelectFromOptions;
import net.serenitybdd.screenplay.waits.WaitUntil;
import terrashare.pantallas.Publicacion;

public final class PublicarUnTerreno {

    private PublicarUnTerreno() {}

    public static Performable llamado(String titulo) {
        return Task.where("{0} publica «" + titulo + "»",
                Abrir.laPagina("/dashboard/lands/new"),
                Enter.theValue(titulo).into(Publicacion.TITULO),
                Enter.theValue("12").into(Publicacion.AREA),
                Click.on(Publicacion.GANADERIA),
                Click.on(Publicacion.SIGUIENTE),
                SelectFromOptions.byVisibleText("Coclé").from(Publicacion.PROVINCIA),
                SelectFromOptions.byVisibleText("Penonomé").from(Publicacion.DISTRITO),
                Click.on(Publicacion.SIGUIENTE),
                Enter.theValue("450").into(Publicacion.PRECIO),
                Click.on(Publicacion.SIGUIENTE),
                Click.on(Publicacion.PUBLICAR),
                WaitUntil.the(Publicacion.MIS_TERRENOS, isVisible()).forNoMoreThan(15).seconds());
    }
}
