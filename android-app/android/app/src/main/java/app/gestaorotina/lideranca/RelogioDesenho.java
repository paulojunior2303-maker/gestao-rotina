package app.gestaorotina.lideranca;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import java.util.List;

/**
 * Desenha o relógio do expediente do widget. Mesmas regras de js/relogio.js: o círculo inteiro é o expediente
 * (início e fim juntos no topo), cada item com horário é um arco e o ponteiro só aparece no expediente de dia útil.
 * Medidas na escala 320×320 do app; letras e traços crescem quando o widget é pequeno.
 */
final class RelogioDesenho {
    static final class Cores {
        int fundo, borda, texto, apagado, ponteiro, dia, noite, agenda, tarefa;
    }

    private static final float C = 160, R = 138;

    static Bitmap desenhar(WidgetDados w, int agora, Cores cor, int px, float densidade) {
        Bitmap bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        cv.scale(px / 320f, px / 320f);
        float dp = 320f * densidade / px;                       // 1 dp do celular na escala do desenho
        float grosso = Math.min(1.7f, Math.max(1, dp * .8f));   // traços um pouco mais fortes no tamanho pequeno
        float letra = Math.max(15, 11 * dp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        RectF anel = new RectF(C - R, C - R, C + R, C + R);
        float span = w.fim - w.ini;

        // Anel por hora, com uma fresta entre as horas
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(7 * grosso);
        for (int h = w.ini / 60; h * 60 < w.fim; h++) {
            float a = ang(Math.max(w.ini, h * 60), w), b = ang(Math.min(w.fim, h * 60 + 60), w);
            p.setColor(comAlfa(ehDia(h) ? cor.dia : cor.noite, .7f));
            cv.drawArc(anel, a + .7f - 90, Math.max(.5f, b - a - 1.4f), false, p);
        }

        // Marcas de hora e meia hora
        p.setStrokeCap(Paint.Cap.ROUND);
        float r1 = R - 12 * grosso;
        for (int m = (w.ini + 29) / 30 * 30; m < w.fim; m += 30) {
            boolean cheia = m % 60 == 0;
            p.setColor(comAlfa(cor.apagado, cheia ? .9f : .55f));
            p.setStrokeWidth((cheia ? 1.8f : 1f) * grosso);
            float a = ang(m, w), r2 = r1 - (cheia ? 8 : 4);
            cv.drawLine(x(r1, a), y(r1, a), x(r2, a), y(r2, a), p);
        }

        // Números: de 1 em 1 hora se couber; senão de 2 em 2, 3 em 3…
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        t.setTextSize(letra);
        t.setTextAlign(Paint.Align.CENTER);
        float meio = -(t.ascent() + t.descent()) / 2, rn = r1 - 10 - letra * .8f;
        float porHora = (float) (2 * Math.PI * rn * 60 / span);
        int passo = 1;
        while (passo < 6 && porHora * passo < letra * 1.7f) passo++;
        String fim = curta(w.fim), sep = " · ", ini = curta(w.ini);
        float topoY = C - rn, larg = t.measureText(fim + sep + ini);
        int h0 = (w.ini + 59) / 60;
        for (int h = h0; h * 60 < w.fim; h++) {
            if (h * 60 == w.ini || (h - h0) % passo != 0) continue;
            float a = ang(h * 60, w), nx = x(rn, a), ny = y(rn, a);
            if (Math.abs(nx - C) < larg / 2 + letra * .9f && ny < topoY + letra * 1.3f) continue;   // não encosta nas horas do topo
            t.setColor(ehDia(h % 24) ? cor.dia : cor.noite);
            cv.drawText(dois(h % 24), nx, ny + meio, t);
        }
        // Topo: fim e início juntos ("18 · 08")
        t.setTextAlign(Paint.Align.LEFT);
        float tx = C - larg / 2;
        t.setColor(ehDia(w.fim / 60 % 24) ? cor.dia : cor.noite);
        cv.drawText(fim, tx, topoY + meio, t);
        tx += t.measureText(fim);
        t.setColor(cor.apagado);
        cv.drawText(sep, tx, topoY + meio, t);
        tx += t.measureText(sep);
        t.setColor(ehDia(w.ini / 60) ? cor.dia : cor.noite);
        cv.drawText(ini, tx, topoY + meio, t);

        // Arcos dos itens: o próximo por cima e mais grosso; o que passou ou já foi feito, apagado
        if (w.dia != null) {
            List<WidgetDados.Item> faltam = w.restantes(agora);
            WidgetDados.Item prox = null;
            for (WidgetDados.Item i : faltam) if (i.s >= w.ini && i.s < w.fim) { prox = i; break; }
            for (WidgetDados.Item i : w.dia.itens) if (i != prox) arco(cv, p, anel, i, w, agora, cor, 13 * grosso);
            if (prox != null) arco(cv, p, anel, prox, w, agora, cor, 19 * Math.min(grosso, 1.4f));

            // Ponteiro da hora
            if (w.dia.util && agora >= w.ini && agora < w.fim) {
                float a = ang(agora, w), rp = rn - letra * .9f;
                p.setColor(cor.ponteiro);
                p.setStrokeWidth(6 * grosso);
                cv.drawLine(C, C, x(rp, a), y(rp, a), p);
                p.setStyle(Paint.Style.FILL);
                p.setColor(cor.fundo);
                cv.drawCircle(x(R, a), y(R, a), 10 * grosso, p);
                p.setColor(cor.ponteiro);
                cv.drawCircle(x(R, a), y(R, a), 7 * grosso, p);
            }
        }
        p.setStyle(Paint.Style.FILL);
        p.setColor(cor.fundo);
        cv.drawCircle(C, C, 7 * grosso, p);
        p.setColor(cor.texto);
        cv.drawCircle(C, C, 5 * grosso, p);
        return bmp;
    }

    private static void arco(Canvas cv, Paint p, RectF anel, WidgetDados.Item i, WidgetDados w, int agora, Cores cor, float larg) {
        if (i.s < w.ini || i.s >= w.fim) return;   // fora do expediente: só na lista
        float a1 = ang(i.s, w) + .4f, a2 = Math.max(ang(Math.min(i.e, w.fim), w) - .4f, a1 + 1.1f);
        int c = i.tarefa ? cor.tarefa : cor.agenda;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(larg);
        p.setColor(i.feito || i.e <= agora ? comAlfa(c, .32f) : c);
        cv.drawArc(anel, a1 - 90, a2 - a1, false, p);
    }

    static float ang(int min, WidgetDados w) { return (min - w.ini) * 360f / (w.fim - w.ini); }
    private static float x(float r, float a) { return C + r * (float) Math.sin(Math.toRadians(a)); }
    private static float y(float r, float a) { return C - r * (float) Math.cos(Math.toRadians(a)); }
    private static boolean ehDia(int h) { return h >= 6 && h < 18; }
    private static String dois(int n) { return n < 10 ? "0" + n : "" + n; }
    private static String curta(int m) { return m % 60 != 0 ? WidgetDados.hora(m) : dois(m / 60 % 24); }
    private static int comAlfa(int c, float a) { return (c & 0xffffff) | (Math.round(a * 255) << 24); }

    private RelogioDesenho() {}
}
