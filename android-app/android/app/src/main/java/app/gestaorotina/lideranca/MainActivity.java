package app.gestaorotina.lideranca;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrinterPlugin.class);
        registerPlugin(SistemaPlugin.class);
        registerPlugin(GravacaoPlugin.class);
        registerPlugin(GooglePlugin.class);
        registerPlugin(CompartilharPlugin.class);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
