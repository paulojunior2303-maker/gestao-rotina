'use strict';
/* Relógio do expediente (pedido do usuário): o círculo inteiro é só o expediente de Configurações (Entrada → Saída),
   com início e fim juntos no topo. Compromissos e tarefas com horário de hoje viram arcos sobre o anel.
   Ponteiro da hora = agora dentro do expediente (some fora dele); ponteiro dos segundos = volta a cada 60 s.
   Só mostra o que existe na agenda e nas tarefas: nada inventado. */
const Relogio = {
  C: 160, R: 138, timer: null,
  MIN_FIM: 30,   // compromisso sem fim (e tarefa sem duração) aparece com 30 min no anel, só para dar para ver e tocar

  exp() {
    const s = U.toMin(S.settings.workStart || '08:00'), e = U.toMin(S.settings.workEnd || '18:00');
    return e > s ? { s, e } : { s: 480, e: 1080 };
  },
  /* ângulo = (hora - início) / (fim - início) × 360°, a partir do topo */
  ang(min, x = this.exp()) { return (min - x.s) / (x.e - x.s) * 360; },
  pt(r, a) { const t = a * Math.PI / 180; return [+(this.C + r * Math.sin(t)).toFixed(2), +(this.C - r * Math.cos(t)).toFixed(2)]; },
  arco(r, a1, a2) {
    a2 = Math.min(a2, a1 + 359.9);
    const [x1, y1] = this.pt(r, a1), [x2, y2] = this.pt(r, a2);
    return `M${x1} ${y1}A${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  },
  dia(h) { return h >= 6 && h < 18; },   // cor de dia (06h–18h) ou de noite
  hh(m) { return m % 60 ? U.fromMin(m) : U.pad(Math.floor(m / 60) % 24); },

  /* Itens de hoje com horário: agenda (S.events) e tarefas (S.tasks) */
  itens(k = U.today()) {
    const out = [];
    S.events.filter(e => e.date === k && e.time).forEach(e => {
      const s = U.toMin(e.time);
      out.push({ k: 'e:' + e.id, id: e.id, tipo: 'agenda', title: e.title, s, e: s + this.MIN_FIM, fim: false, done: false, act: 'evView' });
    });
    S.tasks.filter(x => x.dueDate === k && x.dueTime && x.status !== 'cancelada').forEach(x => {
      const s = U.toMin(x.dueTime), d = Number(x.dur) || 0;
      out.push({ k: 't:' + x.id, id: x.id, tipo: 'tarefa', title: x.title, s, e: s + (d || this.MIN_FIM), fim: !!d, done: x.status === 'concluida', act: 'tkEdit' });
    });
    return out.sort((a, b) => a.s - b.s || a.e - b.e);
  },
  /* Próximo item do dia: o que está acontecendo ou o primeiro que ainda vai começar */
  proximo(lista, agora = U.nowMin()) { return lista.find(i => !i.done && i.e > agora) || null; },
  falta(i, agora = U.nowMin()) {
    if (i.done) return 'feita';
    if (i.s <= agora && agora < i.e) return 'acontecendo agora';
    if (i.s > agora) { const d = i.s - agora; return 'daqui a ' + (d >= 60 ? `${Math.floor(d / 60)}h${d % 60 ? U.pad(d % 60) : ''}` : `${d} min`); }
    return 'já passou';
  },

  html() {
    const x = this.exp(), t = U.today(), agora = U.nowMin(), C = this.C, R = this.R;
    const todos = this.itens(t);
    const dentro = todos.filter(i => i.s >= x.s && i.s < x.e), fora = todos.filter(i => !(i.s >= x.s && i.s < x.e));
    const prox = this.proximo(dentro, agora);
    const sel = dentro.find(i => i.k === App.ui.rlxSel) || prox;
    const span = x.e - x.s, passo = span > 720 ? 2 : 1;

    // Anel dividido por hora (dia âmbar, noite azul), com uma fresta entre as horas
    const anel = [];
    for (let h = Math.floor(x.s / 60); h * 60 < x.e; h++) {
      const a = Math.max(x.s, h * 60), b = Math.min(x.e, h * 60 + 60);
      anel.push(`<path class="rlx-hr ${this.dia(h) ? 'd' : 'n'}" d="${this.arco(R, this.ang(a, x) + .7, this.ang(b, x) - .7)}"/>`);
    }
    // Marcas de hora e meia hora (entre o anel e os números) e os números
    const marcas = [], nums = [];
    const h0 = Math.ceil(x.s / 60);
    for (let m = Math.ceil(x.s / 30) * 30; m < x.e; m += 30) {
      const a = this.ang(m, x), cheia = m % 60 === 0;
      const [x1, y1] = this.pt(R - 12, a), [x2, y2] = this.pt(R - (cheia ? 20 : 16), a);
      marcas.push(`<line class="rlx-tk ${cheia ? 'h' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
      const h = m / 60;
      if (cheia && m > x.s && (h - h0) % passo === 0 && a > 28 && a < 332) {
        const [nx, ny] = this.pt(R - 36, a);
        nums.push(`<text class="rlx-num ${this.dia(h % 24) ? 'd' : 'n'}" x="${nx}" y="${ny}">${U.pad(h % 24)}</text>`);
      }
    }
    // Topo: fim e início juntos ("18 · 08")
    const fimH = Math.floor(x.e / 60) % 24, iniH = Math.floor(x.s / 60);
    const topo = `<text class="rlx-num rlx-topo" x="${C}" y="${C - R + 40}"><tspan class="${this.dia(fimH) ? 'd' : 'n'}">${this.hh(x.e)}</tspan><tspan class="sep"> · </tspan><tspan class="${this.dia(iniH) ? 'd' : 'n'}">${this.hh(x.s)}</tspan></text>`;

    // Arcos dos itens (o selecionado por cima e mais grosso) + área de toque mais larga e invisível
    const arcos = dentro.slice().sort((a, b) => (a === sel) - (b === sel)).map(i => {
      const a1 = this.ang(i.s, x), a2 = this.ang(Math.min(i.e, x.e), x), meio = (a1 + a2) / 2, larg = Math.max(a2 - a1, 12);
      const passou = i.done || i.e <= agora;
      const rot = `${i.tipo === 'agenda' ? 'Compromisso' : 'Tarefa'}: ${i.title}, ${U.fromMin(i.s)}`;
      return `<g class="rlx-it ${i.tipo} ${passou ? 'past' : ''} ${i === sel ? 'sel' : ''}" data-act="rlxSel" data-k="${U.esc(i.k)}" role="button" tabindex="0" aria-label="${U.esc(rot)}" aria-pressed="${i === sel}">
        <path class="rlx-hit" d="${this.arco(R, meio - larg / 2, meio + larg / 2)}"/><path class="rlx-arc" d="${this.arco(R, a1 + .4, Math.max(a2 - .4, a1 + 1.5))}"/></g>`;
    }).join('');

    // Ponteiros: hora (só no expediente de um dia útil) e segundos (sempre)
    const noExp = D.isWorkday(t) && agora >= x.s && agora < x.e;
    const [px, py] = this.pt(R, 0);
    const hora = noExp ? `<g id="rlx-hora" class="rlx-hora" transform="rotate(${this.angSeg(x).toFixed(2)} ${C} ${C})">
        <line x1="${C}" y1="${C}" x2="${C}" y2="${C - R + 56}"/><circle cx="${px}" cy="${py}" r="7"/></g>` : '';
    const seg = new Date().getSeconds() * 6;
    const segundos = `<g id="rlx-seg" class="rlx-seg" transform="rotate(${seg} ${C} ${C})"><line x1="${C}" y1="${C + 22}" x2="${C}" y2="${C - R + 30}"/></g>`;

    const card = sel ? this.card(sel, sel === prox, agora) : '';
    const semHora = S.tasks.filter(y => y.dueDate === t && !y.dueTime && OPEN(y.status));
    this.ligar();
    return `<section class="rlx" aria-label="Relógio do expediente">
      <div class="rlx-wrap"><svg class="rlx-svg" viewBox="0 0 320 320" role="img" aria-label="Expediente das ${U.fromMin(x.s)} às ${U.fromMin(x.e)}${dentro.length ? `, ${U.plural(dentro.length, 'item', 'itens')} com horário` : ''}">
        <circle class="rlx-fundo" cx="${C}" cy="${C}" r="${R + 14}"/>
        ${anel.join('')}${marcas.join('')}${nums.join('')}${topo}${arcos}${hora}${segundos}
        <circle class="rlx-eixo" cx="${C}" cy="${C}" r="5"/></svg></div>
      ${dentro.length ? `<div class="rlx-leg"><span><i class="agenda"></i>Agenda</span><span><i class="tarefa"></i>Tarefa</span></div>` : `<p class="rlx-vazio">Nada com horário no expediente de hoje.</p>`}
      ${card}
      ${fora.length ? `<p class="rlx-fora">Fora do expediente: ${fora.map(i => `<span>${U.fromMin(i.s)} ${U.esc(i.title)}</span>`).join(' · ')}</p>` : ''}
      ${semHora.length ? `<div class="rlx-sem"><h3 class="rlx-sem-t">Sem horário</h3><ul>${semHora.map(y => `<li><button class="rlx-ck" data-act="rlxFeita" data-id="${y.id}" aria-label="Marcar como feita: ${U.esc(y.title)}"><span></span></button><span class="rlx-sem-n">${U.esc(y.title)}</span></li>`).join('')}</ul></div>` : ''}
    </section>`;
  },
  card(i, eProx, agora) {
    const tipo = i.tipo === 'tarefa' ? 'Tarefa' : eProx ? 'Próximo compromisso' : 'Agenda';
    const quando = U.fromMin(i.s) + (i.tipo === 'tarefa' && i.fim ? ' – ' + U.fromMin(i.e) : '');
    const falta = this.falta(i, agora);
    return `<div class="rlx-card ${i.tipo}" aria-live="polite">
      <div class="rlx-card-tx"><small>${tipo}</small><strong>${U.esc(i.title)}</strong><span>${quando} · <b class="${falta === 'acontecendo agora' ? 'agora' : ''}">${falta}</b></span></div>
      <div class="rlx-card-bt">${i.tipo === 'tarefa' && !i.done ? `<button class="btn primary sm" data-act="rlxFeita" data-id="${i.id}">${U.icon('check', 15)} Marcar como feita</button>` : ''}
        <button class="btn ghost sm" data-act="${i.act}" data-id="${i.id}">Abrir</button></div></div>`;
  },
  /* Ângulo do ponteiro da hora com os segundos, para andar suave */
  angSeg(x = this.exp()) { const d = new Date(); return this.ang(d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60, x); },

  /* Atualiza os ponteiros a cada segundo; o timer para sozinho quando o relógio sai da tela */
  ligar() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 1000);
  },
  tick() {
    const el = document.querySelector('.rlx-svg');
    if (!el) { clearInterval(this.timer); this.timer = null; return; }
    const C = this.C, seg = el.querySelector('#rlx-seg'), hora = el.querySelector('#rlx-hora');
    if (seg) seg.setAttribute('transform', `rotate(${new Date().getSeconds() * 6} ${C} ${C})`);
    if (hora) hora.setAttribute('transform', `rotate(${this.angSeg().toFixed(2)} ${C} ${C})`);
  },
};

Object.assign(Actions, {
  rlxSel({ k }) { App.ui.rlxSel = k; App.render(); },
  /* "Marcar como feita" num toque (pedido do usuário para o relógio), com Desfazer */
  rlxFeita({ id }) {
    const x = S.tasks.find(y => y.id === id); if (!x || !OPEN(x.status)) return;
    const prev = x.status, prevAt = x.completedAt;
    const nx = Tasks.setStatus(x, 'concluida'); commit();
    UI.toast(nx ? `Tarefa feita. A próxima fica para ${U.fmtShort(nx.dueDate)}.` : 'Tarefa feita.', 'ok', { label: 'Desfazer', onClick: () => { Tasks.setStatus(x, prev); x.completedAt = prevAt; commit(); } });
  },
});
/* Teclado: Enter ou Espaço num arco também seleciona */
document.addEventListener('keydown', e => {
  const g = e.target && e.target.closest && e.target.closest('.rlx-it');
  if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); Actions.rlxSel({ k: g.dataset.k }); }
});
