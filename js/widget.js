'use strict';
/* Widgets do Android (issue #2, Fase 7): "Relógio da agenda" (RelogioWidget.java) e "Mês" (MesWidget.java). Quem desenha é o
   Android, com o app fechado; aqui o app só entrega um resumo, a partir das mesmas contas de Agora e Próxima (Relogio.itens) e do calendário (Cal.itemsOn).
   O resumo fica só no aparelho, fora dos dados do app (S), da conta e do backup. Sem efeito no navegador. */
const Widget = {
  DIAS: 14,      // sem abrir o app por mais tempo que isso, o widget pede para abrir
  MESES: [-1, 2],   // widget do mês: do mês passado até dois à frente (o Google é lido até 92 dias à frente)
  POR_DIA: 6,       // títulos por dia no widget do mês; o resto vira "+N"
  timer: null,

  plugin() { return Native.available() ? Native.P().Widget : null; },

  /* Resumo enviado (puro: fácil de testar). s/e em minutos do dia; f = o fim foi definido pela pessoa; ok = já feito */
  dados(hoje = U.today()) {
    const dias = [];
    for (let i = 0; i < this.DIAS; i++) {
      const d = U.addDays(hoje, i);
      dias.push({
        d, util: D.isWorkday(d),
        sem: [...S.tasks.filter(x => OPEN(x.status) && x.dueDate === d), ...Tasks.previstas(d)].filter(x => !x.dueTime).length,   // tarefas do dia sem horário
        it: Relogio.itens(d).map(x => ({ t: String(x.title || '').replace(/\s+/g, ' ').trim().slice(0, 120), tp: x.tipo, s: x.s, e: x.e, f: x.fim, ok: x.done })),
      });
    }
    return { v: 1, tema: S.settings.theme || 'escuro', exp: Relogio.exp(), dias, mes: this.mes(hoje) };
  },
  /* Dias com algo marcado, inclusive tarefa só com o dia. As atrasadas ficam no dia delas (o widget pinta de vermelho) */
  mes(hoje) {
    const m = U.monthKey(hoje), de = U.addMonths(m, this.MESES[0]), ate = U.addMonths(m, this.MESES[1]), dias = {};
    const fim = U.addDays(Cal.inicioSemana(U.monthEnd(ate)), 6);
    for (let k = Cal.inicioSemana(U.monthStart(de)); k <= fim; k = U.addDays(k, 1)) {
      const l = Cal.itemsOn(k).filter(i => !i.semData);
      if (l.length) dias[k] = { n: l.length, it: l.slice(0, this.POR_DIA).map(i => ({ t: String(i.label || '').replace(/\s+/g, ' ').trim().slice(0, 40), tp: i.type, ok: Cal.feito(i) === 'done', ab: !i.done && !i.prevista && ['tarefa', 'imprevisto'].includes(i.type) })) };
    }
    return { de, ate, dias };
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

  /* Toque no widget: o relógio abre a linha do tempo de Hoje; o mês abre o dia tocado (hoje na tela Hoje, os outros em Tarefas → Mês; não tira a pessoa de uma janela aberta) */
  abrir(url) {
    const dia = /^flowfire:\/\/dia\/(\d{4}-\d{2}-\d{2})$/.exec(String(url || ''));
    if ((!dia && !/^flowfire:\/\/agenda\/?$/.test(String(url || ''))) || document.querySelector('.modal-wrap')) return;
    if (dia) {
      if (U.key(U.parse(dia[1])) !== dia[1]) return;
      if (dia[1] === U.today()) { App.ui.hjTl = false; App.go('dashboard'); return; }
      const s = Cal.st(); s.sel = s.anchor = dia[1];
      App.ui.tkAba = 'mes'; App.go('tarefas');
      return;
    }
    Agenda.abrir();
  },
};
