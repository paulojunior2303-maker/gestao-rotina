package app.gestaorotina.lideranca;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Liga a tela (js/gravador.js) ao gravador do Android (GravacaoService). A tela pode fechar e abrir de novo: ela pergunta o estado,
 * reassume a gravação em andamento e busca o áudio, que só é apagado daqui quando ela confirma que guardou.
 */
@CapacitorPlugin(name = "Gravacao", permissions = @Permission(alias = "microfone", strings = { Manifest.permission.RECORD_AUDIO }))
public class GravacaoPlugin extends Plugin {
    private static GravacaoPlugin atual;
    static boolean visivel;   // o app está na frente? (a pessoa já vê o que aconteceu: não precisa de aviso)
    private final Handler principal = new Handler(Looper.getMainLooper());

    static void avisar(String id, String estado, long ms, boolean mudo, String motivo) {
        if (atual == null) return;
        JSObject o = new JSObject();
        o.put("id", id); o.put("estado", estado); o.put("ms", ms); o.put("mudo", mudo); o.put("motivo", motivo);
        atual.notifyListeners("estado", o);
    }

    @Override
    public void load() { atual = this; visivel = true; GravacaoService.limparAviso(getContext()); }
    @Override
    protected void handleOnResume() { visivel = true; GravacaoService.limparAviso(getContext()); }
    @Override
    protected void handleOnPause() { visivel = false; }
    @Override
    protected void handleOnDestroy() {
        if (atual != this) return;
        atual = null; visivel = false;
        GravacaoService.telaFechou(getContext());   // era a causa da notificação presa: a tela acabava e o serviço ficava
    }

    @PluginMethod
    public void iniciar(PluginCall call) {
        String id = call.getString("id");
        if (!GravacaoArquivo.idBom(id)) { call.reject("Gravação sem número"); return; }
        Context c = getContext();
        if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { call.reject("Sem permissão do microfone", "SEM_MICROFONE"); return; }
        principal.post(() -> {
            GravacaoService.aoIniciar = erro -> { if (erro == null) call.resolve(); else call.reject(erro); };
            try {
                Intent i = new Intent(GravacaoService.INICIAR, null, c, GravacaoService.class).putExtra("id", id);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(i); else c.startService(i);
            } catch (Exception e) {
                GravacaoService.aoIniciar = null;
                call.reject(e.getMessage() == null ? "O Android não deixou gravar agora" : e.getMessage());
            }
        });
    }

    @PluginMethod
    public void pausar(PluginCall call) { mandar(GravacaoService.PAUSAR, call); }
    @PluginMethod
    public void continuar(PluginCall call) { mandar(GravacaoService.CONTINUAR, call); }
    @PluginMethod
    public void encerrar(PluginCall call) { mandar(GravacaoService.ENCERRAR, call); }

    private void mandar(String acao, PluginCall call) {
        principal.post(() -> { GravacaoService.mandar(acao); call.resolve(agora()); });
    }

    /** O que está gravando agora e o que já terminou e ainda não foi buscado. */
    @PluginMethod
    public void estado(PluginCall call) {
        principal.post(() -> {
            GravacaoService.conferir(getContext());
            JSObject r = agora();
            JSArray l = new JSArray();
            for (GravacaoArquivo a : GravacaoArquivo.todas(getContext())) {
                if (a.id.equals(GravacaoService.id())) continue;
                JSObject o = new JSObject();
                o.put("id", a.id); o.put("estado", a.estado()); o.put("motivo", a.dados.optString("motivo"));
                o.put("inicio", a.dados.optLong("inicio")); o.put("fim", a.dados.optLong("fim"));
                l.put(o);
            }
            r.put("guardadas", l);
            call.resolve(r);
        });
    }

    private JSObject agora() {
        JSObject r = new JSObject();
        r.put("id", GravacaoService.id());
        r.put("estado", !GravacaoService.gravando() ? "" : GravacaoService.pausada() ? "pausada" : "gravando");
        r.put("ms", GravacaoService.ms());
        r.put("mudo", GravacaoService.mudo());
        r.put("inicio", GravacaoService.inicio());
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        r.put("avisos", nm.areNotificationsEnabled());
        return r;
    }

    /** Um trecho do áudio, em blocos inteiros. "fim": aceita um trecho menor que "ms" (a gravação já terminou). */
    @PluginMethod
    public void ler(PluginCall call) {
        GravacaoArquivo a = GravacaoArquivo.abrir(getContext(), call.getString("id"));
        if (a == null) { call.reject("Áudio não encontrado", "SEM_AUDIO"); return; }
        long ms = Math.min(call.getData().optLong("ms", 600000), 1800000L);
        try {
            GravacaoArquivo.Trecho t = a.ler(Math.max(0, call.getData().optLong("de", 0)), ms);
            JSObject r = new JSObject();
            boolean serve = t.bytes.length > 0 && (t.ms >= ms || Boolean.TRUE.equals(call.getBoolean("fim", false)));
            r.put("dados", serve ? Base64.encodeToString(t.bytes, Base64.NO_WRAP) : "");
            r.put("ate", t.ate); r.put("ms", Math.round(t.ms)); r.put("acabou", t.acabou);
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage() == null ? "Não foi possível ler o áudio" : e.getMessage()); }
    }

    /** O app já guardou tudo (ou a pessoa descartou). Nunca apaga a que está gravando. */
    @PluginMethod
    public void apagar(PluginCall call) {
        principal.post(() -> {
            String id = call.getString("id");
            GravacaoArquivo a = GravacaoArquivo.abrir(getContext(), id);
            if (a != null && !a.id.equals(GravacaoService.id())) a.apagar();
            call.resolve();
        });
    }
}
