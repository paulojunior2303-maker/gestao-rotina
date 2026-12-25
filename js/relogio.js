'use strict';
/* Contas do dia com horário: usadas em Hoje (Agora e Próxima) e no widget "Relógio da agenda" do Android.
   O relógio desenhado na Agenda saiu (repetia a linha do tempo); quem desenha hoje é só o widget (RelogioDesenho.java).
   Só mostra o que existe na agenda e nas tarefas: nada inventado. */
const Relogio = {
  MIN_FIM: 30,   // compromisso sem fim (e tarefa sem duração) ocupa 30 min no desenho, só para dar para ver

  /* Expediente de Configurações, em minutos: a volta inteira do relógio do widget */
  exp() {
    const s = U.toMin(S.settings.workStart || '08:00'), e = U.toMin(S.settings.workEnd || '18:00');
    return e > s ? { s, e } : { s: 480, e: 1080 };
  },

  /* Itens de hoje com horário: agenda (S.events) e tarefas (S.tasks) */
  itens(k = U.today()) {
    const out = [];
    S.events.filter(e => e.date === k && e.time).forEach(e => {
      const s = U.toMin(e.time);
      out.push({ k: 'e:' + e.id, id: e.id, tipo: 'agenda', title: e.title, s, e: s + this.MIN_FIM, fim: false, done: false, act: 'evView' });
    });
    [...S.tasks.filter(x => x.dueDate === k && x.status !== 'cancelada'), ...Tasks.previstas(k)].filter(x => x.dueTime).forEach(x => {
      const s = U.toMin(x.dueTime), d = Number(x.dur) || 0;
      out.push({ k: 't:' + x.id, id: x.id, tipo: 'tarefa', title: x.title, s, e: s + (d || this.MIN_FIM), fim: !!d, done: x.status === 'concluida', act: 'tkEdit' });
    });
    GCal.noDia(k).filter(e => e.time).forEach(e => { const s = U.toMin(e.time); out.push({ k: 'g:' + e.id, id: e.id, tipo: 'agenda', title: e.titulo, s, e: Math.max(U.toMin(e.end), s + 5), fim: true, done: false, act: 'gcView' }); });
    return out.sort((a, b) => a.s - b.s || a.e - b.e);
  },
  falta(i, agora = U.nowMin()) {
    if (i.done) return 'feita';
    if (i.s <= agora && agora < i.e) return 'acontecendo agora';
    if (i.s > agora) { const d = i.s - agora; return 'daqui a ' + (d >= 60 ? `${Math.floor(d / 60)}h${d % 60 ? U.pad(d % 60) : ''}` : `${d} min`); }
    return 'já passou';
  },
};
