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

    private static synchronized String texto(Context c) throws Exception {
        try (FileInputStream in = new FileInputStream(arquivo(c))) {
            byte[] b = new byte[(int) arquivo(c).length()];
            int lido = 0, n;
            while (lido < b.length && (n = in.read(b, lido, b.length - lido)) > 0) lido += n;
            return new String(b, 0, lido, StandardCharsets.UTF_8);
        }
    }

    static WidgetDados ler(Context c, String hoje) {
        try {
            return montar(texto(c), hoje);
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

    // ---------- Widget do mês ----------
    static final class ItemMes {
        String titulo, tipo;
        boolean feito, atrasado;
    }

    static final class DiaMes {
        int numero, total;
        boolean hoje, fora;
        final List<ItemMes> itens = new ArrayList<>();
    }

    static final class Mes {
        String tema = "escuro", de = "", ate = "";   // meses que o app entregou (aaaa-mm); vazio = app nunca aberto
        JSONObject dias = new JSONObject();

        /** O app entregou o mês que fica n meses depois deste? */
        boolean temMes(String chave, int n) {
            int m = Integer.parseInt(chave.substring(0, 4)) * 12 + Integer.parseInt(chave.substring(5)) - 1 + n;
            String k = String.format(java.util.Locale.ROOT, "%04d-%02d", m / 12, m % 12 + 1);
            return !de.isEmpty() && k.compareTo(de) >= 0 && k.compareTo(ate) <= 0;
        }

        DiaMes dia(String k, String hoje) {
            DiaMes d = new DiaMes();
            JSONObject o = dias.optJSONObject(k);
            JSONArray l = o == null ? null : o.optJSONArray("it");
            if (l == null) return d;
            d.total = o.optInt("n");
            for (int i = 0; i < l.length(); i++) {
                JSONObject t = l.optJSONObject(i);
                if (t == null) continue;
                ItemMes it = new ItemMes();
                it.titulo = t.optString("t");
                it.tipo = t.optString("tp");
                it.feito = t.optBoolean("ok");
                it.atrasado = t.optBoolean("ab") && k.compareTo(hoje) < 0;   // em aberto e o dia já passou
                d.itens.add(it);
            }
            return d;
        }
    }

    static Mes lerMes(Context c) {
        Mes m = new Mes();
        try {
            JSONObject o = new JSONObject(texto(c));
            m.tema = o.optString("tema", "escuro");
            JSONObject x = o.getJSONObject("mes");
            m.dias = x.getJSONObject("dias");
            m.ate = x.getString("ate");
            m.de = x.getString("de");
        } catch (Exception e) { /* sem dados: o widget pede para abrir o app */ }
        return m;
    }
}
