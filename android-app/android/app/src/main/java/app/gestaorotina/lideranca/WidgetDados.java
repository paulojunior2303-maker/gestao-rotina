package app.gestaorotina.lideranca;

import android.content.Context;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Resumo dos próximos dias entregue pelo app web (js/widget.js) e lido pelo widget com o app fechado.
 * Fica numa pasta que o backup do Android não copia.
 */
final class WidgetDados {
    static final class Item {
        String titulo;
        boolean tarefa, temFim, feito;
        int s, e;   // minutos do dia
    }

    static final class Dia {
        boolean util;
        int semHorario;
        final List<Item> itens = new ArrayList<>();
    }

    String tema = "escuro";
    int ini = 480, fim = 1080;   // expediente
    Dia dia;                     // hoje; null = sem dados para hoje (app nunca aberto ou parado há muitos dias)

    private static File arquivo(Context c) {
        return new File(c.getNoBackupFilesDir(), "widget.json");
    }

    static synchronized void salvar(Context c, String json) throws Exception {
        new JSONObject(json);   // texto quebrado não substitui o que já funcionava
        File novo = new File(c.getNoBackupFilesDir(), "widget.json.novo");
        try (FileOutputStream out = new FileOutputStream(novo)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
        }
        if (!novo.renameTo(arquivo(c))) throw new Exception("Não foi possível guardar os dados do widget");
    }

    static synchronized WidgetDados ler(Context c, String hoje) {
        try (FileInputStream in = new FileInputStream(arquivo(c))) {
            byte[] b = new byte[(int) arquivo(c).length()];
            int lido = 0, n;
            while (lido < b.length && (n = in.read(b, lido, b.length - lido)) > 0) lido += n;
            return montar(new String(b, 0, lido, StandardCharsets.UTF_8), hoje);
        } catch (Exception e) {
            return new WidgetDados();
        }
    }

    static WidgetDados montar(String json, String hoje) throws Exception {
        WidgetDados w = new WidgetDados();
        JSONObject o = new JSONObject(json);
        w.tema = o.optString("tema", "escuro");
        JSONObject x = o.getJSONObject("exp");
        w.ini = x.getInt("s");
        w.fim = x.getInt("e");
        if (w.fim <= w.ini) { w.ini = 480; w.fim = 1080; }
        JSONArray dias = o.getJSONArray("dias");
        for (int i = 0; i < dias.length(); i++) {
            JSONObject d = dias.getJSONObject(i);
            if (!hoje.equals(d.getString("d"))) continue;
            Dia dia = new Dia();
            dia.util = d.optBoolean("util");
            dia.semHorario = d.optInt("sem");
            JSONArray its = d.getJSONArray("it");
            for (int j = 0; j < its.length(); j++) {
                JSONObject t = its.getJSONObject(j);
                Item it = new Item();
                it.titulo = t.optString("t");
                it.tarefa = "tarefa".equals(t.optString("tp"));
                it.s = t.getInt("s");
                it.e = t.getInt("e");
                it.temFim = t.optBoolean("f");
                it.feito = t.optBoolean("ok");
                dia.itens.add(it);
            }
            w.dia = dia;
            break;
        }
        return w;
    }

    /** O que ainda falta hoje: acontecendo agora ou mais tarde, e não feito. A lista já vem em ordem de horário. */
    List<Item> restantes(int agora) {
        List<Item> l = new ArrayList<>();
        if (dia != null) for (Item i : dia.itens) if (!i.feito && i.e > agora) l.add(i);
        return l;
    }

    /** Próximo minuto do dia em que o desenho muda (1440 = meia-noite). O ponteiro anda de 5 em 5 minutos no expediente. */
    int proximaMudanca(int agora) {
        int p = 1440;
        if (dia == null) return p;
        if (dia.util) {
            if (agora < ini) p = Math.min(p, ini);
            else if (agora < fim) p = Math.min(p, Math.min(fim, (agora / 5 + 1) * 5));
        }
        for (Item i : dia.itens) {
            if (i.s > agora) p = Math.min(p, i.s);
            if (i.e > agora) p = Math.min(p, i.e);
        }
        return p;
    }

    static String hora(int m) {
        return String.format(java.util.Locale.ROOT, "%02d:%02d", (m / 60) % 24, m % 60);
    }
}
