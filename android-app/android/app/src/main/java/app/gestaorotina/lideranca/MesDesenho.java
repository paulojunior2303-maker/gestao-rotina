package app.gestaorotina.lideranca;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * Desenha a grade do widget do mês: domingo primeiro, como no app. Com espaço, cada dia mostra os títulos;
 * sem espaço, mostra pontinhos. Medidas em dp.
 */
final class MesDesenho {
    static final float SEMANA = 18;   // altura da linha D S T Q Q S S (a mesma do vão no layout widget_mes.xml)

    /** dias = quadradinhos da grade (múltiplo de 7), em ordem; null nos títulos = dia sem nada. */
    static Bitmap desenhar(WidgetDados.DiaMes[] dias, WidgetTema t, float larg, float alt, float densidade, float letra) {
        Bitmap bmp = Bitmap.createBitmap(Math.max(1, Math.round(larg * densidade)), Math.max(1, Math.round(alt * densidade)), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        cv.scale(densidade, densidade);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), n = new Paint(Paint.ANTI_ALIAS_FLAG), x = new Paint(Paint.ANTI_ALIAS_FLAG);
        n.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        n.setTextAlign(Paint.Align.CENTER);
        letra = Math.max(.9f, Math.min(letra, 1.25f));
        float col = larg / 7, lin = (alt - SEMANA) / (dias.length / 7);

        n.setTextSize(11);
        n.setColor(t.apagado);
        String[] sem = { "D", "S", "T", "Q", "Q", "S", "S" };
        for (int i = 0; i < 7; i++) cv.drawText(sem[i], col * i + col / 2, 12, n);

        float num = Math.min(12 * letra, lin * .42f), cabec = num * 1.5f + 1, tit = 9.5f * letra, chip = tit * 1.38f;
        int cabem = (int) ((lin - cabec - 2) / (chip + 1));
        for (int i = 0; i < dias.length; i++) {
            WidgetDados.DiaMes d = dias[i];
            float x0 = col * (i % 7), y0 = SEMANA + lin * (i / 7), cx = x0 + col / 2;
            if (i >= 7 && i % 7 == 0) {
                p.setColor(t.linha);
                cv.drawRect(0, y0 - .5f, larg, y0 + .5f, p);
            }
            if (d.hoje) {
                float r = num * .78f;
                p.setColor(t.primaria);
                float meia = Math.max(r, r * 1.15f);
                cv.drawRoundRect(new RectF(cx - meia, y0 + cabec / 2 - r + 1, cx + meia, y0 + cabec / 2 + r + 1), r, r, p);
            }
            n.setTextSize(num);
            n.setColor(d.hoje ? 0xFFFFFFFF : d.fora ? alfa(t.apagado, .5f) : t.texto);
            cv.drawText(String.valueOf(d.numero), cx, y0 + cabec / 2 + 1 - (n.ascent() + n.descent()) / 2, n);
            if (d.fora || d.itens.isEmpty()) continue;

            float y = y0 + cabec + 1;
            if (cabem < 1) {   // pontinhos
                int q = Math.min(4, d.itens.size());
                float passo = 6, ini = cx - passo * (q - 1) / 2, py = Math.min(y + 2.5f, y0 + lin - 2.5f);
                for (int k = 0; k < q; k++) {
                    WidgetDados.ItemMes it = d.itens.get(k);
                    p.setColor(alfa(it.atrasado ? t.vermelho : t.doTipo(it.tipo), it.feito ? .4f : 1));
                    cv.drawCircle(ini + passo * k, py, 2.2f, p);
                }
                continue;
            }
            int mostra = Math.min(d.itens.size(), d.total > cabem ? cabem - 1 : cabem);
            if (mostra == 0) mostra = 1;   // só cabe uma linha: o título vale mais que o "+N"
            x.setTextSize(tit);
            for (int k = 0; k < mostra; k++, y += chip + 1) {
                WidgetDados.ItemMes it = d.itens.get(k);
                int cor = it.atrasado ? t.vermelho : t.doTipo(it.tipo);
                float a = x0 + 1.5f, b = x0 + col - 1.5f;
                p.setColor(alfa(cor, it.feito ? .1f : .24f));
                cv.drawRoundRect(new RectF(a, y, b, y + chip), 2.5f, 2.5f, p);
                p.setColor(alfa(cor, it.feito ? .5f : 1));
                cv.drawRect(a, y, a + 2, y + chip, p);
                x.setColor(it.feito ? alfa(t.texto, .5f) : t.texto);
                cv.save();
                cv.clipRect(a + 2, y, b - 1, y + chip);   // corta no fim do dia, como nos calendários do celular
                cv.drawText(it.titulo, a + 4, y + chip / 2 - (x.ascent() + x.descent()) / 2, x);
                cv.restore();
            }
            if (d.total > mostra && mostra < cabem) {
                n.setTextSize(tit);
                n.setColor(t.apagado);
                cv.drawText("+" + (d.total - mostra), cx, y + chip / 2 - (n.ascent() + n.descent()) / 2, n);
            }
        }
        return bmp;
    }

    private static int alfa(int c, float a) { return (c & 0xffffff) | (Math.round(a * 255) << 24); }

    private MesDesenho() {}
}
