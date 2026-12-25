package app.gestaorotina.lideranca;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/**
 * Widget "Relógio da agenda" (issue #2, Fase 7): o relógio do expediente e o que falta hoje, na tela inicial do celular.
 * Só leitura: o toque abre a Agenda. Funciona com o app fechado e sem internet, com o resumo guardado por WidgetDados.
 */
public class RelogioWidget extends AppWidgetProvider {
    private static final String TIQUE = "app.gestaorotina.lideranca.WIDGET_TIQUE";
    private static final int MARGEM = 24;   // dp: 12 de cada lado (res/layout/widget_*.xml)

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (TIQUE.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) atualizar(c);
        else super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { atualizar(c); }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { atualizar(c); }

    @Override
    public void onDisabled(Context c) { ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(tique(c)); }

    /** Redesenha todos os widgets na tela e marca a próxima atualização. Sem widget na tela, não faz nada. */
    static void atualizar(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;   // aparelho sem suporte a widgets
        int[] ids = m.getAppWidgetIds(new ComponentName(c, RelogioWidget.class));
        if (ids.length == 0) return;
        Calendar cal = Calendar.getInstance();
        int agora = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        WidgetDados w = WidgetDados.ler(c, new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(cal.getTime()));
        for (int id : ids) {
            Bundle o = m.getAppWidgetOptions(id);
            // Em pé: largura mínima e altura máxima
            int larg = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), alt = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            m.updateAppWidget(id, montar(c, w, agora, larg > 0 ? larg : 320, alt > 0 ? alt : 150));
        }
        marcar(c, w.proximaMudanca(agora));
    }

    static RemoteViews montar(Context c, WidgetDados w, int agora, int larg, int alt) {
        boolean lado = larg >= 230 && larg >= alt * 1.25f, pilha = !lado && larg >= 150 && alt >= larg + 70;
        RemoteViews v = new RemoteViews(c.getPackageName(), lado ? R.layout.widget_lado : pilha ? R.layout.widget_pilha : R.layout.widget_so);
        Tema t = new Tema(c, w.tema);
        v.setInt(android.R.id.background, "setBackgroundResource", t.fundo);
        v.setOnClickPendingIntent(android.R.id.background, abrir(c));

        // Tamanho do relógio, em dp
        int tam = lado ? Math.min(alt - MARGEM, Math.round(larg * .46f)) : pilha ? Math.min(larg - MARGEM, Math.round(alt * .56f)) : Math.min(larg, alt) - MARGEM;
        tam = Math.max(80, Math.min(tam, 260));
        float den = c.getResources().getDisplayMetrics().density;
        v.setImageViewBitmap(R.id.wid_relogio, RelogioDesenho.desenhar(w, agora, t.cores, Math.min(780, Math.round(tam * den)), den));

        List<WidgetDados.Item> faltam = w.restantes(agora);
        String resumo = w.dia == null ? c.getString(R.string.widget_sem_dados)
            : !faltam.isEmpty() ? c.getResources().getQuantityString(R.plurals.widget_faltam, faltam.size(), faltam.size())
            : c.getString(w.dia.itens.isEmpty() ? R.string.widget_nada : R.string.widget_nada_mais);
        v.setContentDescription(R.id.wid_relogio, c.getString(R.string.widget_descricao_relogio, WidgetDados.hora(w.ini), WidgetDados.hora(w.fim), resumo));
        if (!lado && !pilha) {
            v.setViewVisibility(R.id.wid_aviso, w.dia == null ? View.VISIBLE : View.GONE);
            v.setTextColor(R.id.wid_aviso, t.cores.texto);
            v.setInt(R.id.wid_aviso, "setBackgroundResource", t.fundo);
            return v;
        }

        // Lista do que falta: quantas linhas cabem, contando o tamanho de letra escolhido no celular
        float letra = c.getResources().getConfiguration().fontScale;
        String data = new SimpleDateFormat("EEE, d MMM", new Locale("pt", "BR")).format(new java.util.Date()).replace(".", "");
        v.setTextViewText(R.id.wid_data, data);
        v.setTextColor(R.id.wid_data, t.cores.apagado);
        float livre = (lado ? alt - MARGEM : alt - MARGEM - tam - 8) - 20 * letra;
        int linha = Math.round(37 * letra) + 4;
        int cabem = Math.max(1, (int) ((livre - (w.dia != null && w.dia.semHorario > 0 ? 18 * letra : 0)) / linha));
        if (faltam.size() > cabem) cabem = Math.max(1, (int) ((livre - 18 * letra) / linha));   // reserva a linha do rodapé
        v.removeAllViews(R.id.wid_lista);
        for (int n = 0; n < Math.min(cabem, faltam.size()); n++) {
            WidgetDados.Item i = faltam.get(n);
            RemoteViews l = new RemoteViews(c.getPackageName(), R.layout.widget_linha);
            l.setInt(R.id.wid_cor, "setColorFilter", i.tarefa ? t.cores.tarefa : t.cores.agenda);
            boolean agoraMesmo = i.s <= agora;
            l.setTextViewText(R.id.wid_hora, WidgetDados.hora(i.s) + (i.temFim ? " – " + WidgetDados.hora(i.e) : "") + (agoraMesmo ? " · " + c.getString(R.string.widget_agora) : ""));
            l.setTextColor(R.id.wid_hora, agoraMesmo ? t.destaque : t.cores.apagado);
            l.setTextViewText(R.id.wid_titulo, i.titulo);
            l.setTextColor(R.id.wid_titulo, t.cores.texto);
            v.addView(R.id.wid_lista, l);
        }
        v.setViewVisibility(R.id.wid_vazio, faltam.isEmpty() ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.wid_vazio, resumo);
        v.setTextColor(R.id.wid_vazio, t.cores.texto);

        int mais = faltam.size() - Math.min(cabem, faltam.size()), sem = w.dia == null ? 0 : w.dia.semHorario;
        String rodape = (mais > 0 ? c.getString(R.string.widget_mais, mais) : "") + (mais > 0 && sem > 0 ? " · " : "")
            + (sem > 0 ? c.getResources().getQuantityString(R.plurals.widget_sem_horario, sem, sem) : "");
        v.setViewVisibility(R.id.wid_rodape, rodape.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.wid_rodape, rodape);
        v.setTextColor(R.id.wid_rodape, t.cores.apagado);
        return v;
    }

    /** Cores do tema escolhido no app (Configurações → Aparência). "auto" segue o celular. */
    private static final class Tema {
        final RelogioDesenho.Cores cores = new RelogioDesenho.Cores();
        final int fundo, destaque;

        Tema(Context c, String tema) {
            boolean noite = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            int lista;
            if ("sol".equals(tema)) { lista = R.array.widget_sol; fundo = R.drawable.widget_fundo_sol; }
            else if ("claro".equals(tema) || ("auto".equals(tema) && !noite)) { lista = R.array.widget_claro; fundo = R.drawable.widget_fundo_claro; }
            else { lista = R.array.widget_escuro; fundo = R.drawable.widget_fundo_escuro; }
            int[] v = c.getResources().getIntArray(lista);
            cores.fundo = v[0]; cores.borda = v[1]; cores.texto = v[2]; cores.apagado = v[3]; cores.ponteiro = v[4];
            cores.dia = v[5]; cores.noite = v[6]; cores.agenda = v[7]; cores.tarefa = v[8];
            destaque = v[9];
        }
    }

    private static PendingIntent abrir(Context c) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("flowfire://agenda"), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent tique(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(TIQUE, null, c, RelogioWidget.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Alarme que não acorda o celular: com a tela apagada, espera ela acender. */
    private static void marcar(Context c, int minuto) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        Calendar q = Calendar.getInstance();
        q.set(Calendar.HOUR_OF_DAY, 0); q.set(Calendar.MINUTE, 0); q.set(Calendar.SECOND, 1); q.set(Calendar.MILLISECOND, 0);
        if (minuto >= 1440) q.add(Calendar.DAY_OF_MONTH, 1);
        else { q.set(Calendar.HOUR_OF_DAY, minuto / 60); q.set(Calendar.MINUTE, minuto % 60); }
        PendingIntent pi = tique(c);
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) am.setExact(AlarmManager.RTC, q.getTimeInMillis(), pi);
            else am.setWindow(AlarmManager.RTC, q.getTimeInMillis(), 10 * 60000L, pi);
        } catch (SecurityException e) {
            am.set(AlarmManager.RTC, q.getTimeInMillis(), pi);
        }
    }
}
