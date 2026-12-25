package app.gestaorotina.lideranca;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

/**
 * Widget "Mês" (issue #2, Fase 7): o calendário do app na tela inicial, com as tarefas que só têm o dia.
 * As setas trocam de mês sem abrir o app; tocar num dia abre a aba Mês nele. Só leitura.
 */
public class MesWidget extends AppWidgetProvider {
    private static final String TIQUE = "app.gestaorotina.lideranca.MES_TIQUE", MUDAR = "app.gestaorotina.lideranca.MES_MUDAR";
    private static final int MARGEM = 16, TOPO = 40;   // dp, iguais aos de res/layout/widget_mes.xml

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (MUDAR.equals(a)) {
            int id = i.getIntExtra("id", 0), n = i.getIntExtra("n", 0);
            guardar(c, id, n == 0 ? 0 : deslocado(c, id) + n);
            atualizar(c);
        } else if (TIQUE.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) atualizar(c);
        else super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { atualizar(c); }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { atualizar(c); }

    @Override
    public void onDeleted(Context c, int[] ids) {
        SharedPreferences.Editor e = prefs(c).edit();
        for (int id : ids) e.remove("n" + id);
        e.apply();
    }

    @Override
    public void onDisabled(Context c) { ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(tique(c)); }

    static void atualizar(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        int[] ids = m.getAppWidgetIds(new ComponentName(c, MesWidget.class));
        if (ids.length == 0) return;
        for (int id : ids) {
            Bundle o = m.getAppWidgetOptions(id);
            int larg = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), alt = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            m.updateAppWidget(id, montar(c, id, larg > 0 ? larg : 320, alt > 0 ? alt : 300));
        }
        RelogioWidget.marcar(c, 1440, tique(c));   // vira o dia: muda o "hoje"
    }

    private static RemoteViews montar(Context c, int id, int larg, int alt) {
        Calendar hoje = Calendar.getInstance();
        WidgetDados.Mes dados = WidgetDados.lerMes(c);
        WidgetTema t = new WidgetTema(c, dados.tema);
        Calendar mes = (Calendar) hoje.clone();
        mes.set(Calendar.DAY_OF_MONTH, 1);
        mes.add(Calendar.MONTH, deslocado(c, id));
        String chave = formato("yyyy-MM", mes);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_mes);
        v.setInt(android.R.id.background, "setBackgroundResource", t.quadro);
        String nome = new SimpleDateFormat("MMMM yyyy", new Locale("pt", "BR")).format(mes.getTime());
        v.setTextViewText(R.id.wim_nome, nome.substring(0, 1).toUpperCase(new Locale("pt", "BR")) + nome.substring(1));
        v.setTextColor(R.id.wim_nome, t.texto);
        v.setOnClickPendingIntent(R.id.wim_nome, mudar(c, id, 0));
        seta(c, v, R.id.wim_antes, id, -1, dados.temMes(chave, -1), t);
        seta(c, v, R.id.wim_depois, id, 1, dados.temMes(chave, 1), t);

        // Semanas inteiras, começando no domingo
        int antes = mes.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY, noMes = mes.getActualMaximum(Calendar.DAY_OF_MONTH);
        WidgetDados.DiaMes[] dias = new WidgetDados.DiaMes[(antes + noMes + 6) / 7 * 7];
        String kHoje = formato("yyyy-MM-dd", hoje);
        Calendar d = (Calendar) mes.clone();
        d.add(Calendar.DAY_OF_MONTH, -antes);
        SimpleDateFormat falado = new SimpleDateFormat("d 'de' MMMM", new Locale("pt", "BR"));
        v.removeAllViews(R.id.wim_dias);
        RemoteViews semana = null;
        for (int i = 0; i < dias.length; i++, d.add(Calendar.DAY_OF_MONTH, 1)) {
            String k = formato("yyyy-MM-dd", d);
            dias[i] = dados.dia(k, kHoje);
            dias[i].numero = d.get(Calendar.DAY_OF_MONTH);
            dias[i].hoje = k.equals(kHoje);
            dias[i].fora = !k.startsWith(chave);
            // Por cima do desenho, um espaço invisível por dia: recebe o toque e é lido pelo leitor de tela
            if (i % 7 == 0) semana = new RemoteViews(c.getPackageName(), R.layout.widget_mes_semana);
            RemoteViews q = new RemoteViews(c.getPackageName(), R.layout.widget_mes_dia);
            Intent abre = new Intent(Intent.ACTION_VIEW, Uri.parse("flowfire://dia/" + k), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            q.setOnClickPendingIntent(R.id.wim_dia, PendingIntent.getActivity(c, 0, abre, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            int total = dias[i].total;
            q.setContentDescription(R.id.wim_dia, falado.format(d.getTime()) + (total > 0 ? ", " + c.getResources().getQuantityString(R.plurals.widget_itens, total, total) : ""));
            semana.addView(R.id.wim_semana, q);
            if (i % 7 == 6) v.addView(R.id.wim_dias, semana);
        }

        float den = c.getResources().getDisplayMetrics().density;
        v.setImageViewBitmap(R.id.wim_grade, MesDesenho.desenhar(dias, t, larg - MARGEM, Math.max(100, alt - MARGEM - TOPO), Math.min(den, 3), c.getResources().getConfiguration().fontScale));
        boolean vazio = !dados.temMes(formato("yyyy-MM", hoje), 0);
        v.setViewVisibility(R.id.wim_aviso, vazio ? View.VISIBLE : View.GONE);
        v.setTextColor(R.id.wim_aviso, t.texto);
        v.setInt(R.id.wim_aviso, "setBackgroundColor", t.fundo);
        return v;
    }

    private static void seta(Context c, RemoteViews v, int vista, int id, int n, boolean pode, WidgetTema t) {
        v.setInt(vista, "setColorFilter", t.texto);
        v.setViewVisibility(vista, pode ? View.VISIBLE : View.INVISIBLE);
        v.setOnClickPendingIntent(vista, mudar(c, id, n));
    }

    /* Mês à vista, contado a partir do mês atual. Vale só no dia em que a pessoa trocou: no dia seguinte volta ao mês atual */
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget_mes", Context.MODE_PRIVATE); }

    private static int deslocado(Context c, int id) {
        String[] p = prefs(c).getString("n" + id, "").split(" ");
        return p.length == 2 && p[0].equals(formato("yyyy-MM-dd", Calendar.getInstance())) ? Integer.parseInt(p[1]) : 0;
    }

    private static void guardar(Context c, int id, int n) {
        prefs(c).edit().putString("n" + id, formato("yyyy-MM-dd", Calendar.getInstance()) + " " + n).apply();
    }

    private static String formato(String f, Calendar q) { return new SimpleDateFormat(f, Locale.ROOT).format(q.getTime()); }

    private static PendingIntent mudar(Context c, int id, int n) {
        Intent i = new Intent(MUDAR, Uri.parse("flowfire://mes/" + id + "/" + n), c, MesWidget.class).putExtra("id", id).putExtra("n", n);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent tique(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(TIQUE, null, c, MesWidget.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
