package app.gestaorotina.lideranca;

import android.content.Context;
import android.content.res.Configuration;

/** Cores dos widgets, conforme o tema escolhido no app (Configurações → Aparência). "auto" segue o celular. */
final class WidgetTema {
    /** Ordem de res/values/widget_cores.xml */
    final int fundo, borda, texto, apagado, ponteiro, dia, noite, reuniao, tarefa, destaque, primaria, vermelho, evento, gravacao, google, linha;
    final int quadro;   // desenho do fundo, com borda e cantos

    WidgetTema(Context c, String tema) {
        boolean escuroNoCelular = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int lista;
        if ("sol".equals(tema)) { lista = R.array.widget_sol; quadro = R.drawable.widget_fundo_sol; }
        else if ("claro".equals(tema) || ("auto".equals(tema) && !escuroNoCelular)) { lista = R.array.widget_claro; quadro = R.drawable.widget_fundo_claro; }
        else { lista = R.array.widget_escuro; quadro = R.drawable.widget_fundo_escuro; }
        int[] v = c.getResources().getIntArray(lista);
        fundo = v[0]; borda = v[1]; texto = v[2]; apagado = v[3]; ponteiro = v[4]; dia = v[5]; noite = v[6]; reuniao = v[7];
        tarefa = v[8]; destaque = v[9]; primaria = v[10]; vermelho = v[11]; evento = v[12]; gravacao = v[13]; google = v[14]; linha = v[15];
    }

    /** Cor de cada tipo de item do calendário (as mesmas classes t-* do app) */
    int doTipo(String tipo) {
        switch (tipo) {
            case "tarefa": return tarefa;
            case "reuniao": return reuniao;
            case "gravacao": return gravacao;
            case "google": return google;
            case "imprevisto": return vermelho;
            default: return evento;
        }
    }
}
