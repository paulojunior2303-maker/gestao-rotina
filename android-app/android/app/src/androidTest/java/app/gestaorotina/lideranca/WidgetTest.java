package app.gestaorotina.lideranca;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.app.PendingIntent;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.junit.After;
import org.junit.Before;
import org.junit.FixMethodOrder;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.junit.runners.MethodSorters;

/**
 * Coloca o widget de verdade numa tela inicial simulada e confere o que aparece. Roda no emulador (tests/android/emulador.sh),
 * que antes abre o app e anota os itens: o primeiro teste usa os dados que o app web entregou.
 */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class WidgetTest {
    private final Instrumentation ins = InstrumentationRegistry.getInstrumentation();
    private final Context c = ins.getTargetContext();
    private final AppWidgetManager m = AppWidgetManager.getInstance(c);
    private AppWidgetHost host;
    private AppWidgetHostView vista;
    private int id;

    @Before
    public void colocar() { colocar(RelogioWidget.class); }

    private void colocar(Class<?> qual) {
        ins.runOnMainSync(() -> {
            host = new AppWidgetHost(c, 77);
            host.startListening();
            id = host.allocateAppWidgetId();
        });
        assertTrue("widget não registrado", m.bindAppWidgetIdIfAllowed(id, new ComponentName(c, qual)));
        ins.runOnMainSync(() -> vista = host.createView(c, id, m.getAppWidgetInfo(id)));
    }

    @After
    public void tirar() { ins.runOnMainSync(() -> host.deleteHost()); }

    @Test
    public void a_dadosDoApp() throws Exception {
        tamanho(340, 160);
        String t = foto("1-lado-4x2", 340, 160);
        assertTrue(t, t.contains("Conferir escala") && t.contains("11:00 – 12:00") && t.contains("2 sem horário"));
        assertFalse("o que já passou não fica na lista: " + t, t.contains("Reunião cedo"));
        tamanho(165, 165);
        t = foto("2-so-relogio-2x2", 165, 165);
        assertFalse(t, t.contains("Conferir escala"));
        tamanho(340, 420);
        t = foto("3-pilha-4x4", 340, 420);
        assertTrue(t, t.contains("Conferir escala") && t.contains("Visita ao cliente") && t.contains("Jantar"));
        assertTrue("toque sem ação", vista.findViewById(android.R.id.background).hasOnClickListeners());
        assertTrue("sem próxima atualização marcada", shell("dumpsys alarm").contains("WIDGET_TIQUE"));
    }

    @Test
    public void b_atualizaSozinhoEEstadosVazios() throws Exception {
        tamanho(340, 160);
        String hoje = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date());
        String base = "{\"v\":1,\"tema\":\"claro\",\"exp\":{\"s\":0,\"e\":1439},\"dias\":[{\"d\":\"%s\",\"util\":true,\"sem\":0,\"it\":[%s]}]}";
        // O alarme redesenha com o app fechado: troca os dados sem avisar o widget e dispara o alarme marcado
        WidgetDados.salvar(c, String.format(base, hoje, "{\"t\":\"Item novo com um título bem comprido que não cabe na linha\",\"tp\":\"tarefa\",\"s\":0,\"e\":1439,\"f\":true,\"ok\":false}"));
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, new Intent("app.gestaorotina.lideranca.WIDGET_TIQUE", null, c, RelogioWidget.class), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        assertNotNull("alarme não marcado", pi);
        pi.send();
        String t = foto("4-claro-agora", 340, 160);
        assertTrue(t, t.contains("Item novo") && t.contains("agora"));

        WidgetDados.salvar(c, String.format(base, hoje, "").replace("claro", "sol"));
        RelogioWidget.atualizar(c);
        t = foto("5-sol-vazio", 340, 160);
        assertTrue(t, t.contains("Nada com horário hoje."));

        WidgetDados.salvar(c, String.format(base, "2020-01-01", "").replace("claro", "escuro"));
        RelogioWidget.atualizar(c);
        t = foto("6-sem-dados", 340, 160);
        assertTrue(t, t.contains("Abra o FlowFire"));
        tamanho(165, 165);
        t = foto("7-sem-dados-2x2", 165, 165);
        assertTrue(t, t.contains("Abra o FlowFire"));

        // Dados quebrados não apagam os bons
        try { WidgetDados.salvar(c, "{quebrado"); assertTrue("aceitou texto quebrado", false); } catch (org.json.JSONException e) { /* esperado */ }
        assertEquals("escuro", WidgetDados.ler(c, "2020-01-01").tema);
        assertNotNull(WidgetDados.ler(c, "2020-01-01").dia);
    }

    @Test
    public void c_proximaAtualizacao() throws Exception {
        WidgetDados w = WidgetDados.montar("{\"exp\":{\"s\":480,\"e\":1080},\"dias\":[{\"d\":\"x\",\"util\":true,\"sem\":0,\"it\":[{\"t\":\"a\",\"tp\":\"agenda\",\"s\":1170,\"e\":1200}]}]}", "x");
        assertEquals("antes do expediente", 480, w.proximaMudanca(300));
        assertEquals("ponteiro a cada 5 min", 640, w.proximaMudanca(637));
        assertEquals("fim do expediente", 1080, w.proximaMudanca(1078));
        assertEquals("começo do item da noite", 1170, w.proximaMudanca(1100));
        assertEquals("fim do item", 1200, w.proximaMudanca(1170));
        assertEquals("meia-noite", 1440, w.proximaMudanca(1300));
        assertEquals(1, w.restantes(1199).size());
        assertEquals(0, w.restantes(1200).size());
    }

    @Test
    public void a_mes() throws Exception {   // antes de b_: ainda com os dados que o app entregou
        tirar();
        colocar(MesWidget.class);
        tamanho(340, 420);
        foto("mes-1-4x5", 340, 420);
        assertEquals("Novembro 2026", nomeDoMes());
        assertTrue("dia 11: " + dia("11 de novembro"), dia("11 de novembro").contentDescription().endsWith(", 7 itens"));
        assertTrue("tarefa só com o dia", dia("20 de novembro").contentDescription().endsWith(", 1 item"));
        assertTrue("dia sem toque", dia("20 de novembro").v.hasOnClickListeners());
        assertTrue("sem virada do dia marcada", shell("dumpsys alarm").contains("MES_TIQUE"));
        tamanho(340, 230);
        foto("mes-2-4x3-pontos", 340, 230);

        // Setas: vai até dois meses à frente (o que o app entregou) e o nome do mês volta ao atual
        for (String mes : new String[] { "Dezembro 2026", "Janeiro 2027" }) { tocar(R.id.wim_depois); assertEquals(mes, nomeDoMes()); }
        assertEquals("sem dados além de janeiro", View.INVISIBLE, vista.findViewById(R.id.wim_depois).getVisibility());
        tocar(R.id.wim_nome);
        assertEquals("Novembro 2026", nomeDoMes());
        tocar(R.id.wim_antes);
        assertEquals("Outubro 2026", nomeDoMes());
        assertEquals(View.INVISIBLE, vista.findViewById(R.id.wim_antes).getVisibility());
        tamanho(340, 420);
        foto("mes-3-outubro", 340, 420);
        tocar(R.id.wim_nome);

        WidgetDados.Mes m = WidgetDados.lerMes(c);
        assertTrue("tarefa aberta de ontem fica vermelha", m.dia("2026-11-10", "2026-11-11").itens.get(0).atrasado);
        assertFalse("no próprio dia ainda não", m.dia("2026-11-10", "2026-11-10").itens.get(0).atrasado);
    }

    @Test
    public void c_mesSemDados() throws Exception {
        WidgetDados.salvar(c, "{}");
        tirar();
        colocar(MesWidget.class);
        tamanho(340, 300);
        String t = foto("mes-4-sem-dados", 340, 300);
        assertTrue(t, t.contains("Abra o FlowFire"));
    }

    private static final class Achado {
        final View v;
        Achado(View v) { this.v = v; }
        String contentDescription() { return v == null ? "(não achei)" : String.valueOf(v.getContentDescription()); }
        @Override public String toString() { return contentDescription(); }
    }

    private Achado dia(String nome) {
        ViewGroup dias = vista.findViewById(R.id.wim_dias);
        for (int s = 0; s < dias.getChildCount(); s++) {
            ViewGroup sem = (ViewGroup) dias.getChildAt(s);
            assertEquals(7, sem.getChildCount());
            for (int i = 0; i < 7; i++) if (String.valueOf(sem.getChildAt(i).getContentDescription()).startsWith(nome)) return new Achado(sem.getChildAt(i));
        }
        return new Achado(null);
    }

    private String nomeDoMes() { return ((TextView) vista.findViewById(R.id.wim_nome)).getText().toString(); }

    private void tocar(int v) throws Exception {
        ins.runOnMainSync(() -> vista.findViewById(v).performClick());
        Thread.sleep(1500);
    }

    private void tamanho(int larg, int alt) {
        Bundle o = new Bundle();
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, larg);
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, larg);
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, alt);
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, alt);
        m.updateAppWidgetOptions(id, o);
    }

    /** Espera o widget atualizar, guarda a imagem em files/widget e devolve os textos à vista. Confere que nada sai do quadro. */
    private String foto(String nome, int larg, int alt) throws Exception {
        Thread.sleep(2500);
        final StringBuilder sb = new StringBuilder();
        final Throwable[] erro = new Throwable[1];
        ins.runOnMainSync(() -> {
            try {
                float d = c.getResources().getDisplayMetrics().density;
                int w = Math.round(larg * d), h = Math.round(alt * d);
                vista.setPadding(0, 0, 0, 0);
                vista.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
                vista.layout(0, 0, w, h);
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                vista.draw(new Canvas(b));
                File dir = new File(c.getFilesDir(), "widget");
                dir.mkdirs();
                try (FileOutputStream out = new FileOutputStream(new File(dir, nome + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
                View fundo = vista.findViewById(android.R.id.background);
                assertNotNull("o Android não conseguiu montar o widget", fundo);
                textos(fundo, 0, h, sb);
            } catch (Throwable e) { erro[0] = e; }
        });
        if (erro[0] != null) throw new AssertionError(nome, erro[0]);
        return sb.toString();
    }

    private void textos(View v, int topo, int alt, StringBuilder sb) {
        if (v.getVisibility() != View.VISIBLE) return;
        topo += v.getTop();
        if (v instanceof TextView && ((TextView) v).length() > 0) {
            sb.append(((TextView) v).getText()).append('\n');
            assertTrue("cortado: " + ((TextView) v).getText() + " (" + topo + "+" + v.getHeight() + " de " + alt + ")", topo >= 0 && topo + v.getHeight() <= alt);
        }
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) textos(((ViewGroup) v).getChildAt(i), topo, alt, sb);
    }

    private String shell(String cmd) throws Exception {
        try (InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(ins.getUiAutomation().executeShellCommand(cmd))) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
