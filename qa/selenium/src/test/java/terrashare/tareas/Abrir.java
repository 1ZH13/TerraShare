package terrashare.tareas;

import java.time.Duration;
import net.serenitybdd.model.environment.ConfiguredEnvironment;
import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.abilities.BrowseTheWeb;
import net.serenitybdd.screenplay.actions.Open;
import org.openqa.selenium.By;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

public final class Abrir {

    private static final By LISTA = By.cssSelector("html[data-app-ready='true']");

    private Abrir() {}

    /** Abre la página y espera a que atienda clics: el HTML del servidor se ve antes. */
    public static Performable laPagina(String ruta) {
        String base = ConfiguredEnvironment.getEnvironmentVariables().getProperty("webdriver.base.url");
        return Task.where("{0} abre " + ruta,
                Open.url(base + ruta),
                Task.where("{0} espera a que la página atienda clics", actor ->
                        new WebDriverWait(BrowseTheWeb.as(actor).getDriver(), Duration.ofSeconds(15))
                                .until(ExpectedConditions.presenceOfElementLocated(LISTA))));
    }
}
