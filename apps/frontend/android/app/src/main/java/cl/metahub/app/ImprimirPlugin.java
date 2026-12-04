package cl.metahub.app;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Imprime la página visible con el servicio de impresión de Android, que ofrece «Guardar como PDF».
 * En el WebView de la app, window.print() no hace nada; el informe de la sesión usa este plugin en su lugar.
 */
@CapacitorPlugin(name = "Imprimir")
public class ImprimirPlugin extends Plugin {

    @PluginMethod
    public void imprimir(PluginCall call) {
        String titulo = call.getString("titulo", "Informe VeloPist");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                pm.print(titulo, webView.createPrintDocumentAdapter(titulo),
                        new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                call.resolve();
            } catch (Exception e) {
                call.reject("No se pudo abrir la impresión: " + e.getMessage());
            }
        });
    }
}
