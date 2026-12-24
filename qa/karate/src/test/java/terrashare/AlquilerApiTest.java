package terrashare;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.karatelabs.core.Runner;
import io.karatelabs.core.SuiteResult;
import org.junit.jupiter.api.Test;

/** Ejecuta todos los escenarios contra la API de QA. */
class AlquilerApiTest {

    @Test
    void apiDeAlquiler() {
        SuiteResult result = Runner.path("classpath:alquiler", "classpath:catalogo", "classpath:permisos")
                .outputJunitXml(true)
                .parallel(4);
        // Sin esto, una ruta mal escrita daría por buena una ejecución vacía.
        assertTrue(result.getScenarioCount() > 0, "No se ejecutó ningún escenario");
        assertEquals(0, result.getScenarioFailedCount(), String.join("\n", result.getErrors()));
    }
}
