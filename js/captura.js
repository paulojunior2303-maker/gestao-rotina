'use strict';
/* Anotação rápida (botão "+" de todas as telas: Calendário, Agenda, Tarefas e Imprevistos).
   Um campo só (issue #2, Fase 1: capturar nunca exige decisão): abriu, escreveu, salvou. É sempre uma tarefa.
   O texto é lido aqui mesmo, sem internet: datas ("amanhã", "sexta", "20/11"), horário ("às 15h"),
   duração ("30 min", "1h"), repetição ("toda segunda") e nomes da equipe. O que não foi escrito não é cobrado:
   sem data, a tarefa vai para "Sem data". Os outros tipos ficam atrás do link "Outro tipo".
   Imprevisto com tempo é encaixado AGORA na agenda e empurra o resto do dia (a atividade em andamento continua depois). */
const Capture = {
  /* "Outro tipo": Imprevisto é preenchido aqui; Reunião, Compromisso e Feedback abrem o formulário próprio, já no dia escolhido
     e com o texto digitado. */
  TYPES: [['imprevisto', 'Imprevisto', 'alert'], ['reuniao', 'Reunião', 'users'], ['compromisso', 'Compromisso', 'calendar'], ['feedback', 'Feedback', 'chat']],
  OUTROS: {
    reuniao: (k, txt, p) => Events.form(null, p.date || k, { reuniao: true, title: txt, time: p.time }),
    compromisso: (k, txt, p) => Events.form(null, p.date || k, { title: txt, time: p.time }),
    feedback: (k, txt, p) => FB.form(null, p.who || '', { date: k, notas: txt }),
  },
  DURS: [[15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']],
  WD: ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'],

  /* "segunda via", "quarta câmera", "a segunda visita": número de ordem, não dia da semana. Coisas (ORDEM) valem sempre;
     o que também cabe num dia (EVENTO: "sexta visita técnica", "sexta sala 3") só conta como ordem depois de artigo ou "minha", "outra"… */
  ORDEM: /^(?:vias?|vez|cameras?|lentes?|telas?|fontes?|placas?|caixas?|portas?|antenas?|baterias?|gravadora|partes?|etapas?|fases?|tarefas?|opcao|opcoes|versao|copia|remessa|parcelas?|linha|pagina|fileira|prateleira|semana|quinzena|tentativa|chamada|proposta|nota|pessoa|chance|mao)$/,
  EVENTO: /^(?:unidade|loja|torre|sala|rua|visitas?|reuniao|entrega|vistoria|instalacao|manutencao|ligacao|conversa|turma|equipe|revisao|cobranca|consulta|aula|prova)$/,
  /* O primeiro dia da semana citado no texto (já normalizado), ou undefined */
  diaSemana(t) {
    for (const m of t.matchAll(/(?:(\w+) )?\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)\b(?: (\w+))?/g)) {
      const [, antes = '', dia, depois = ''] = m;
      if (/^(?:sabado|domingo)$/.test(dia)) return dia;
      if (Capture.ORDEM.test(depois) || (Capture.EVENTO.test(depois) && /^(?:a|as|da|pela|uma|minha|sua|nossa|essa|esta|outra)$/.test(antes))) continue;
      return dia;
    }
  },

  norm: s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),

  /* Lê o texto e devolve o que conseguiu entender: { date, time, dur, who } (cada um pode faltar) */
  parse(text, base = U.today()) {
    const t = ' ' + Capture.norm(text).replace(/\s+/g, ' ') + ' ';
    const out = {};
    // Data
    let m;
    if (/\bdepois de amanha\b/.test(t)) out.date = U.addDays(base, 2);
    else if (/\bamanha\b/.test(t)) out.date = U.addDays(base, 1);
    else if (/\bhoje\b/.test(t)) out.date = base;
    else if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      const d = +m[1], mo = +m[2]; let y = m[3] ? +m[3] : +base.slice(0, 4);
      if (y < 100) y += 2000;
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
        let k = `${y}-${U.pad(mo)}-${U.pad(d)}`;
        if (!m[3] && k < base) k = `${y + 1}-${U.pad(mo)}-${U.pad(d)}`;
        out.date = k;
      }
    } else if ((m = Capture.diaSemana(t))) {
      const wd = Capture.WD.indexOf(m);
      let k = base; for (let i = 0; i < 7 && U.weekday(k) !== wd; i++) k = U.addDays(k, 1);
      out.date = k;
    } else if ((m = t.match(/\bdia (\d{1,2})\b/))) {
      const d = +m[1];
      if (d >= 1 && d <= 31) {
        let mk = base.slice(0, 7); if (d < +base.slice(8, 10)) mk = U.addMonths(mk, 1);
        if (d <= +U.monthEnd(mk).slice(8, 10)) out.date = `${mk}-${U.pad(d)}`;
      }
    }
    // Repetição ("toda segunda", "todo dia", "todo mês", "todo dia 5")
    if (/\btodo dia \d{1,2}\b|\btodo mes\b|\bmensalmente\b|\btodos os meses\b/.test(t)) out.repeat = 'mensal';
    else if (/\btodo dia\b|\btodos os dias\b|\bdiariamente\b/.test(t)) out.repeat = 'diaria';
    else if (/\ba cada (?:2|duas) semanas\b|\bquinzenal/.test(t)) out.repeat = 'quinzenal';
    else if (/\btoda (?:segunda|terca|quarta|quinta|sexta|sabado)\b|\btodo (?:sabado|domingo)\b|\btoda semana\b|\btodas as semanas\b|\bsemanalmente\b/.test(t)) out.repeat = 'semanal';
    if (out.repeat === 'diaria' && !out.date) out.date = D.isWorkday(base) ? base : D.nextWorkday(base);
    // Duração ("30 min", "meia hora", "levar 2h", "1 hora")
    if (/\bmeia hora\b/.test(t)) out.dur = 30;
    else if ((m = t.match(/\b(\d{1,3}) ?(?:min|mins|minutos?)\b/))) out.dur = +m[1];
    else if ((m = t.match(/\b(?:por|leva|levar|vai levar|durante|uns|umas|cerca de) (\d{1,2}) ?(?:h|hs|horas?)\b/)) || (m = t.match(/\b(\d{1,2}) horas?\b/))) out.dur = +m[1] * 60;
    // Horário ("às 15h", "as 9h30", "15:30", "14h")
    const hm = (h, mi) => (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) ? `${U.pad(h)}:${U.pad(mi)}` : null;
    if ((m = t.match(/\b(?:as|a partir das|ate as|ate|para as|pras) (\d{1,2})(?:(?::|h) ?(\d{2}))? ?h?\b/))) out.time = hm(+m[1], +(m[2] || 0)) || undefined;
    else if ((m = t.match(/\b(\d{1,2}):(\d{2})\b/))) out.time = hm(+m[1], +m[2]) || undefined;
    else if (!out.dur && (m = t.match(/\b(\d{1,2})h(\d{2})?\b/)) && +m[1] >= 6) out.time = hm(+m[1], +(m[2] || 0)) || undefined;
    if (!out.time) delete out.time;
    // Pessoa da equipe citada no texto (nome completo primeiro, depois o primeiro nome)
    const names = D.techNames();
    const has = n => n && new RegExp(`\\b${Capture.norm(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t);
    out.who = names.find(has) || names.find(n => has(n.split(' ')[0]));
    if (!out.who) delete out.who;
    return out;
  },

  /* Para onde a tarefa vai, só com o que foi escrito. k: dia escolhido no Calendário/Agenda.
     Data do texto > dia escolhido (se não for hoje) > hoje, quando há horário ou repetição > "Sem data". */
  destino(text, k) {
    const t = U.today(), p = Capture.parse(text, t);
    const dueDate = p.date || (k && k !== t ? k : p.time || p.repeat ? t : '');
    return { dueDate, dueTime: p.time || '', dur: p.dur || (p.time ? 30 : 0), responsible: p.who || '', repeat: p.repeat || '' };
  },
  /* O dia (e a hora) da tarefa por extenso: "Sem data" ou "amanhã, 12/11, às 10:00" */
  onde(x) {
    if (!x.dueDate) return 'Sem data';
    const n = U.diffDays(U.today(), x.dueDate);
    const dia = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : U.WD[U.weekday(x.dueDate)].replace('-feira', '').toLowerCase();
    return `${dia}, ${U.fmtShort(x.dueDate)}${x.dueTime ? `, às ${x.dueTime}` : ''}`;
  },

  /* Abre a anotação rápida. type: 'imprevisto' abre direto no imprevisto; sem type é tarefa. k: dia escolhido no Calendário/Agenda */
  open({ type, k } = {}) {
    const t = U.today(); k = k || t;
    const st = { type: type === 'imprevisto' ? 'imprevisto' : 'tarefa', dur: 0, who: '', oprio: 'urgente', obs: '', outro: false, touched: {} };
    const nowStart = () => U.fromMin(Math.round(U.nowMin() / 5) * 5);
    const btn = (attr, v, label, on) => `<button type="button" class="cap-chip ${on ? 'on' : ''}" data-${attr}="${v}" aria-pressed="${on}">${label}</button>`;

    // Tarefa: uma linha com o que o app entendeu e para onde ela vai
    const lidoHtml = () => {
      const x = Capture.destino(ta.value, k);
      const extra = [x.dur ? U.fmtDur(x.dur) : '', x.repeat ? Tasks.repeatLabel(x.repeat).toLowerCase() : '', x.responsible ? `quem faz: ${U.esc(x.responsible)}` : ''].filter(Boolean);
      return `${U.icon('calendar', 14)} <span>Vai para: <strong>${Capture.onde(x)}</strong>${extra.length ? ' · ' + extra.join(' · ') : ''}</span>`;
    };
    // Imprevisto: tudo numa tela só (pedido do usuário), sem "Mais detalhes"
    const impHtml = () => {
      const resto = `<label class="cap-l" for="cap-who">Quem resolve?</label><input id="cap-who" class="cap-in" value="${U.esc(st.who)}" placeholder="Você ou alguém da equipe" list="cap-dl" autocomplete="off"><datalist id="cap-dl">${D.techNames().map(n => `<option value="${U.esc(n)}">`).join('')}</datalist>
        <label><span class="cap-l">Prioridade</span><select id="cap-oprio" name="priority" class="cap-sel">${UI.opts(H.prioOptions(), st.oprio)}</select></label>
        <label class="cap-l" for="cap-obs">Observação</label><textarea id="cap-obs" class="cap-obs" rows="1" placeholder="Opcional">${U.esc(st.obs)}</textarea>`;
      if (k !== t) return `<p class="muted small">O imprevisto fica registrado com a data de hoje. Para reservar um horário em ${U.fmtShort(k)}, use <strong>Encaixar na agenda</strong> na tela de Imprevistos.</p>${resto}`;
      const cur = Capture.current();
      const s = nowStart(), e = U.fromMin(U.toMin(s) + st.dur);
      return `<span class="cap-l">Vai tomar quanto tempo agora?</span>
        <div class="cap-chips">${btn('dur', 0, 'Só registrar', !st.dur)}${Capture.DURS.map(([v, l]) => btn('dur', v, l, st.dur === v)).join('')}</div>
        ${st.dur ? `<p class="cap-prev">${U.icon('clock', 14)} <span>Entra na agenda agora, das <strong>${s}</strong> às <strong>${e}</strong>, e o resto do dia é empurrado.${cur ? ` “${U.esc(cur.title)}” continua depois.` : ''}</span></p>` : ''}
        ${resto}`;
    };
    const outroHtml = () => st.type === 'imprevisto' ? '<button type="button" class="link" data-type="tarefa">É uma tarefa</button>'
      : `<button type="button" class="link" data-outro aria-expanded="${st.outro}">Outro tipo</button>${st.outro ? `<div class="cap-chips">${Capture.TYPES.map(([v, l, ic]) => `<button type="button" class="cap-chip ct-${v}" data-type="${v}">${U.icon(ic, 15)}${l}</button>`).join('')}</div>` : ''}`;
    const titulo = () => st.type === 'imprevisto' ? 'Registrar imprevisto' : k === t ? 'Adicionar' : `Adicionar em ${Capture.onde({ dueDate: k })}`;
    const saveLabel = () => st.type === 'imprevisto' ? (st.dur && k === t ? 'Registrar e encaixar' : 'Registrar') : 'Salvar';
    const ph = () => st.type === 'imprevisto' ? 'O que aconteceu? Ex.: câmeras offline no cliente X' : 'O que precisa fazer? Ex.: ligar para o cliente amanhã às 10h';

    const m = UI.modal({
      title: titulo(),
      body: `<div class="cap">
        <textarea id="cap-t" class="cap-text" rows="2" enterkeyhint="done" placeholder="${ph()}" aria-label="O que precisa fazer?" aria-describedby="cap-lido"></textarea>
        <p class="cap-lido" id="cap-lido" aria-live="polite"></p>
        <div class="cap-opts"></div>
        <div class="form-error" hidden></div>
        <div class="cap-outro"></div>
      </div>`,
      footer: `<button type="button" class="btn primary cap-salvar" data-save>${saveLabel()}</button>`,
    });
    const $ = s => m.el.querySelector(s);
    const ta = $('#cap-t');
    const lido = () => { const l = $('.cap-lido'); l.hidden = st.type !== 'tarefa'; if (!l.hidden) { const h = lidoHtml(); if (l.dataset.h !== h) { l.dataset.h = h; l.innerHTML = h; } } };
    const paint = () => {
      const imp = st.type === 'imprevisto';
      $('.cap-opts').innerHTML = imp ? impHtml() : ''; $('.cap-opts').hidden = !imp;
      $('.cap-outro').innerHTML = outroHtml();
      $('[data-save]').textContent = saveLabel();
      $('.modal-head h2').textContent = titulo(); $('.modal').setAttribute('aria-label', titulo());
      ta.placeholder = ph(); ta.setAttribute('aria-label', imp ? 'O que aconteceu?' : 'O que precisa fazer?');
      lido();
    };
    const err = msg => { const e = $('.form-error'); e.textContent = msg || ''; e.hidden = !msg; };
    paint();

    // O texto preenche sozinho; no imprevisto, não troca o que foi mexido à mão
    ta.addEventListener('input', () => {
      err('');
      const p = Capture.parse(ta.value, t), T = st.touched; let ch = false;
      if (st.type === 'imprevisto' && !T.type && (p.repeat || (p.date && p.date !== t))) { st.type = 'tarefa'; ch = true; }
      if (!T.dur && p.dur && st.dur !== p.dur) { st.dur = p.dur; ch = true; }
      if (!T.who && p.who && st.who !== p.who) { st.who = p.who; ch = true; }
      if (ch) { const f = document.activeElement; paint(); if (f === ta) ta.focus(); } else lido();
    });
    m.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-outro')) { st.outro = !st.outro; paint(); $('[data-outro]').focus({ preventScroll: true }); return; }
      if (b.dataset.type && Capture.OUTROS[b.dataset.type]) { const txt = ta.value.trim(), p = Capture.parse(txt, t); m.close(); Capture.OUTROS[b.dataset.type](k, txt, p); return; }
      if (b.dataset.type) { st.type = b.dataset.type; st.outro = false; st.touched.type = true; err(''); paint(); ta.focus(); return; }
      if (b.dataset.dur !== undefined) { st.dur = +b.dataset.dur; st.touched.dur = true; paint(); return; }
      if (b.hasAttribute('data-save')) { const msg = Capture.save(st, ta, k); if (msg) { err(msg); ta.focus(); } else m.close(); return; }
    });
    m.el.addEventListener('input', e => {
      if (e.target.id === 'cap-who') { st.who = e.target.value.trim(); st.touched.who = true; }
      if (e.target.id === 'cap-obs') st.obs = e.target.value;
      if (e.target.id === 'cap-oprio') st.oprio = e.target.value;
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('[data-save]').click(); } });
    setTimeout(() => ta.focus(), 80);
    return m;
  },

  /* Grava. Devolve uma mensagem de erro (string) ou nada. Só o texto é obrigatório. */
  save(st, ta, k) {
    const title = ta.value.trim().replace(/\s+/g, ' ');
    if (!title) return 'Escreva em poucas palavras o que é.';
    const t = U.today();
    if (st.type === 'imprevisto') {
      const now = !!st.dur && k === t;
      const o = { id: U.uid(), createdAt: new Date().toISOString(), scheduled: null, title, description: (st.obs || '').trim(), priority: st.oprio || 'urgente', status: now ? 'andamento' : 'pendente', date: t, time: U.nowTime(), dueDate: '', dueTime: '', responsible: st.who, notes: '' };
      S.occurrences.push(o);
      if (!now) { commit(); UI.toast('Imprevisto registrado.', 'ok', { label: 'Pôr na agenda', onClick: () => Agenda.scheduleDialog(o) }); return; }
      const pausa = Tasks.pausarTodas();   // imprevisto vem antes de tudo: pausa as tarefas em execução
      const r = Capture.encaixarAgora(o, st.dur);
      commit();
      const over = D.overflowCount(t);
      UI.toast(`Encaixado das ${r.start} às ${r.end}.${r.moved ? ` ${U.plural(r.moved, 'atividade empurrada', 'atividades empurradas')}.` : ''}${over ? ` ${U.plural(over, 'atividade passou', 'atividades passaram')} do fim do expediente.` : ''}${pausa.texto}`, over ? 'warn' : 'ok', { label: 'Desfazer', onClick: () => { r.undo(); pausa.desfazer(); commit(); UI.toast('Desfeito.'); } });
      return;
    }
    const x = { id: U.uid(), createdAt: new Date().toISOString(), completedAt: null, title, category: 'administrativo', priority: 'media', status: 'pendente', startDate: t, notes: '', description: '', ...Capture.destino(title, k) };
    S.tasks.push(x);
    commit();
    Capture.aviso(x.id, { dueDate: x.dueDate, dueTime: x.dueTime });
  },

  /* Aviso depois de salvar: diz onde a tarefa foi parar, "Desfazer" e Hoje · Amanhã · Sem data (um toque, sem janela).
     Os botões nunca perdem o que foi escrito: Hoje e Amanhã trocam só o dia e mantêm o horário; "Sem data" tira os dois,
     mas "Desfazer" (e os outros dois botões) trazem de volta. orig = dia e horário com que a tarefa foi salva.
     Tarefa que se repete não ganha os botões: trocar o dia mudaria todas as próximas. */
  aviso(id, orig, mudou) {
    const achar = () => S.tasks.find(y => y.id === id);
    const x = achar(); if (!x) return;
    const t = U.today();
    const mover = (dueDate, dueTime, m) => { const y = achar(); if (!y) return; y.dueDate = dueDate; y.dueTime = dueTime; commit(); Capture.aviso(id, orig, m); };
    const nb = x.dueDate >= t && x.dueTime && x.dur ? Cal.batem(x.dueDate, { start: x.dueTime, end: Cal.fimTarefa(x) }).length : 0;
    const chips = x.repeat ? [] : [['Hoje', t], ['Amanhã', U.addDays(t, 1)], ['Sem data', '']].map(([label, d]) => ({ label, on: x.dueDate === d, onClick: () => mover(d, d ? orig.dueTime : '', true) }));
    // Tarefa com horário que bate com a rotina: continua avisando e oferecendo reorganizar
    if (nb) chips.push({ label: 'Reorganizar', onClick: () => { App.ui.agendaDate = x.dueDate; if (App.route !== 'agenda') App.go('agenda'); setTimeout(() => Replan.open(x.dueDate), 200); } });
    const msg = `${mudou ? 'Mudou para' : 'Tarefa salva:'} ${Capture.onde(x)}${mudou && !x.dueDate && orig.dueTime ? ` (saiu o horário ${orig.dueTime})` : ''}${x.repeat ? ` · ${Tasks.repeatLabel(x.repeat).toLowerCase()}` : ''}.${nb ? ` Bate com ${U.plural(nb, 'atividade', 'atividades')} da rotina.` : ''}`;
    UI.toast(msg, nb ? 'warn' : 'ok', { label: 'Desfazer', onClick: () => {
      if (mudou) { mover(orig.dueDate, orig.dueTime); return; }
      const i = S.tasks.findIndex(y => y.id === id); if (i < 0) return;
      S.tasks.splice(i, 1); commit(); UI.toast('Desfeito: a tarefa não foi salva.');
    } }, chips);
  },

  /* Atividade em andamento agora (a que o imprevisto interrompe) */
  current() {
    const k = U.today(), n = Math.round(U.nowMin() / 5) * 5;
    return D.dayBlocks(k).find(b => !b.fixed && !D.isBreak(b) && !D.blockDone(b) && U.toMin(b.start) < n && U.toMin(b.end) > n) || null;
  },

  /* Põe o imprevisto na agenda de hoje, a partir de agora, e empurra o resto.
     A atividade que estava em andamento é pausada e continua depois (com o tempo que faltava). */
  encaixarAgora(o, dur) {
    const k = U.today();
    const day = D.ensureDay(k);
    const snap = JSON.stringify(day);
    const s = Math.round(U.nowMin() / 5) * 5, e = Math.min(1439, s + dur);
    const cur = Capture.current();
    if (cur) {
      const rest = U.toMin(cur.end) - s;
      cur.start = U.fromMin(e); cur.end = U.fromMin(e + rest); cur.status = 'pendente';
      cur.notes = [cur.notes, `Pausada às ${U.fromMin(s)} por um imprevisto`].filter(Boolean).join(' · ');
    }
    day.forEach(b => { if (b.status === 'andamento' && !D.isBreak(b)) b.status = 'pendente'; });
    const b = { id: U.uid(), start: U.fromMin(s), end: U.fromMin(e), title: 'Imprevisto: ' + o.title, category: 'imprevistos', priority: o.priority, status: 'andamento', notes: '', fixed: false, occurrenceId: o.id };
    day.push(b);
    o.scheduled = { date: k, blockId: b.id };
    const moved = D.reflow(k, b.id) + (cur ? 1 : 0);
    return {
      start: b.start, end: b.end, moved,
      undo() { S.days[k] = JSON.parse(snap); S.occurrences = S.occurrences.filter(x => x.id !== o.id); },
    };
  },

  /* Tempo que os imprevistos tomaram da agenda num dia (minutos) */
  minutesOn(k) {
    return D.dayBlocks(k).filter(b => b.occurrenceId && b.status !== 'cancelada').reduce((a, b) => a + (U.toMin(b.end) - U.toMin(b.start)), 0);
  },
};

Object.assign(Actions, {
  capture({ type, k }) { Capture.open({ type, k }); },
});
