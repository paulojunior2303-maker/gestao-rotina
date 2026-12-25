package app.gestaorotina.lideranca;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Recebe do app web (js/widget.js) o resumo dos próximos dias e redesenha o widget da tela inicial. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void salvar(PluginCall call) {
        String dados = call.getString("dados");
        if (dados == null) { call.reject("Sem dados"); return; }
        try {
            WidgetDados.salvar(getContext(), dados);
            RelogioWidget.atualizar(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Não foi possível atualizar o widget" : e.getMessage());
        }
    }
}
