'use strict';
/* Widget "Relógio da agenda" do Android (issue #2, Fase 7). O widget é desenhado pelo Android (RelogioWidget.java), com o
   app fechado; aqui o app só entrega um resumo dos próximos dias, a partir das mesmas contas do relógio da Agenda (Relogio.itens).
   O resumo fica só no aparelho, fora dos dados do app (S), da conta e do backup. Sem efeito no navegador. */
const Widget = {
  DIAS: 14,      // sem abrir o app por mais tempo que isso, o widget pede para abrir
  timer: null,

  plugin() { return Native.available() ? Native.P().Widget : null; },

  /* Resumo enviado (puro: fácil de testar). s/e em minutos do dia; f = o fim foi definido pela pessoa; ok = já feito */
  dados(hoje = U.today()) {
    const dias = [];
    for (let i = 0; i < this.DIAS; i++) {
      const d = U.addDays(hoje, i);
      dias.push({
        d, util: D.isWorkday(d),
        sem: S.tasks.filter(x => OPEN(x.status) && x.dueDate === d && !x.dueTime).length,   // tarefas do dia sem horário
        it: Relogio.itens(d).map(x => ({ t: String(x.title || '').replace(/\s+/g, ' ').trim().slice(0, 120), tp: x.tipo, s: x.s, e: x.e, f: x.fim, ok: x.done })),
      });
    }
    return { v: 1, tema: S.settings.theme || 'escuro', exp: Relogio.exp(), dias };
  },

  /* Chamado a cada gravação (espera curta para juntar várias mudanças) */
  agendar() {
    if (!this.plugin()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.enviar(), 400);
  },
  enviar() {
    clearTimeout(this.timer); this.timer = null;
    const P = this.plugin(); if (!P) return;
    try { Promise.resolve(P.salvar({ dados: JSON.stringify(this.dados()) })).catch(e => console.warn('widget', e)); } catch (e) { console.warn('widget', e); }
  },
  /* O app foi para o fundo: manda já o que estava esperando, porque a pessoa vai olhar o widget agora */
  descarregar() { if (this.timer) this.enviar(); },

  /* Toque no widget: abre a Agenda no dia de hoje (não tira a pessoa de uma janela aberta) */
  abrir(url) {
    if (!/^flowfire:\/\/agenda\/?$/.test(String(url || '')) || document.querySelector('.modal-wrap')) return;
    App.ui.agendaDate = U.today();
    App.go('agenda');
  },
};
