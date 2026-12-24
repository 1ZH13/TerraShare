package terrashare.tareas;

import net.serenitybdd.screenplay.Performable;
import net.serenitybdd.screenplay.Task;
import net.serenitybdd.screenplay.actions.Click;
import terrashare.pantallas.Contrato;

public final class AvanzarElContrato {

    private AvanzarElContrato() {}

    public static Performable abriendolo(String contrato) {
        return Task.where("{0} abre el contrato desde su lista",
                Abrir.laPagina("/dashboard/contracts"), Click.on(Contrato.ABRIR.of(contrato)));
    }

    public static Performable firmandolo() {
        return Task.where("{0} firma el contrato", Click.on(Contrato.FIRMAR), Click.on(Contrato.CONFIRMAR));
    }

    public static Performable completandolo() {
        return Task.where("{0} completa el contrato", Click.on(Contrato.COMPLETAR), Click.on(Contrato.CONFIRMAR));
    }
}
