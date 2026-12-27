'use strict';
/* Configurações: tudo o que não é do dia a dia, num lugar só (abre pela engrenagem do topo). Cada linha diz como está hoje e abre no lugar.
   Geral · Cópia de segurança · Lembretes · Google Calendar · Gmail · WhatsApp, depois os outros ajustes e, no fim, "Como funciona". */
Views.config = {
  title: 'Configurações', icon: 'settings', nav: 'Configurações',
  mount(root) {
    if (Native.available()) Reminders.fillStatus(root);
    const j = App.ui.cfgJump; App.ui.cfgJump = null;
    if (j) setTimeout(() => root.querySelector('#cfg-' + j)?.scrollIntoView({ block: 'start' }), 60);
  },
  render() {
    const st = S.settings;
    const freqTxt = r => r.freq === 'mensal' ? `Mensal, dia ${r.monthDay}` : (r.days || []).length === 5 && [1, 2, 3, 4, 5].every(d => r.days.includes(d)) ? 'Seg a Sex' : (r.days || []).map(d => U.WD_SHORT[d]).join(', ') || '—';
    const routine = D.sortBlocks(S.routine);
    // Recurso recolhido: título e estado à vista; o conteúdo abre no lugar (App.ui.cfgOpen guarda o que está aberto)
    const dob = estado => (id, title, desc, body) => { const on = !!(App.ui.cfgOpen || {})[id];
      return `<section class="cfg cfg-dob" id="cfg-${id}"><h3><button type="button" data-act="cfgAbre" data-id="${id}" aria-expanded="${on}" aria-controls="cfg-${id}-c"><span>${title}<small>${estado}</small></span>${U.icon('down', 18)}</button></h3>
        <div class="cfg-dob-c" id="cfg-${id}-c" ${on ? '' : 'hidden'}>${desc ? `<p class="muted small">${desc}</p>` : ''}${body}</div></section>`; };
    const g = estado => (id, title, para, body) => `<div class="cfg-g" id="cfg-${id}"><div class="cfg-g-h"><h4>${title}</h4>${estado ? `<span class="cfg-g-st ${/^Lig/.test(estado) ? 'on' : ''}">${estado}</span>` : ''}</div><p class="cfg-g-para">${para}</p>${body}</div>`;
    const lsSize = (() => { try { return Math.round((localStorage.getItem(STORAGE_KEY) || '').length / 1024); } catch (e) { return 0; } })();
    const conta = Fire.section(g), auto = Fire.wanted(), sit = App.situacao(), TEMAS = { escuro: 'escuro', claro: 'claro', auto: 'automático', sol: 'sol forte' };
    const gcal = GCal.section(estado => (id, title, para, body) => dob(estado)(id, title, para, body));

    return `<div class="cfg-lista">
    ${dob([st.usuario ? U.esc(st.usuario) : 'Sem nome', `tema ${TEMAS[st.theme] || 'escuro'}`].join(', '))('geral', 'Geral', '', `
      <label class="field cfg-usuario"><span class="lbl">Seu nome</span><input type="text" value="${U.esc(st.usuario || '')}" placeholder="Ex.: Paulo Júnior" data-change="cfgUsuario" maxlength="40" autocomplete="name"></label>
      <p class="muted small">Aparece na saudação e diz à IA quem fala nas gravações: o que você disser que vai fazer entra na sua agenda.</p>
      <h4>Aparência</h4>
      <div class="theme-pick" role="radiogroup" aria-label="Tema">${[
        ['escuro', 'Escuro', 'Grafite e roxo'],
        ['claro', 'Claro', 'Fundo claro'],
        ['auto', 'Automático', 'Segue o aparelho'],
        ['sol', 'Sol forte', 'Contraste alto, para a rua'],
      ].map(([v, l, d]) => `<button class="theme-opt ${(st.theme || 'escuro') === v ? 'on' : ''}" role="radio" aria-checked="${(st.theme || 'escuro') === v}" data-act="themeSet" data-v="${v}">
          <span class="theme-prev tp-${v}"><i></i><i></i><i></i></span><strong>${l}</strong><small>${d}</small></button>`).join('')}</div>
      <label class="field cfg-empresa"><span class="lbl">Nome da empresa ou equipe <small class="muted">(opcional, aparece no menu do computador)</small></span><input type="text" value="${U.esc(st.empresa || '')}" placeholder="Ex.: Equipe de manutenção" data-change="cfgEmpresa" maxlength="40"></label>`)}

    ${dob(App.alerta(sit) ? `${sit.curto}${sit.sub ? ', ' + sit.sub : ''}` : auto ? 'Automática, na sua conta Google' : conta ? 'Manual' : 'Salvo ' + Guide.whereData())('dados', 'Cópia de segurança', '', `
      <p class="cfg-st" id="cfg-dados-st" role="status">${App.statusHtml()}</p>
      ${conta || !Cloud.available() ? '' : '<p class="small"><strong>Este link é uma cópia à parte</strong>: não conversa com o app nem com o site. Para levar os dados daqui, use a cópia manual.</p>'}
      ${Outras.html()}
      ${conta}
      ${g(auto ? '' : conta ? 'Em uso' : '')('manual', 'Manual', auto ? 'Além da automática, você pode guardar um arquivo quando quiser.' : 'Só existe quando você faz. Guarde uma de vez em quando: serve se você perder o celular ou limpar o app.', `
        <div class="row-actions wrap">
          <button class="btn" data-act="dataExport">${U.icon('download', 15)} Exportar arquivo</button>
          <label class="btn">${U.icon('upload', 15)} Importar arquivo<input type="file" data-change="dataImport" hidden></label>
        </div>
        ${Drive.section(() => (id, title, para, body) => `<div class="cfg-sub" id="cfg-${id}"><p class="small"><strong>${title}.</strong> ${para}</p>${body}</div>`)}`)}
      ${g('')('copias', 'Voltar atrás', `O app guarda sozinho uma cópia por dia, neste aparelho, e outra antes de receber, juntar, restaurar ou apagar dados (~${lsSize} KB em uso).`, `
        <div class="row-actions wrap">
          <button class="btn" data-act="cpVer">${U.icon('undo', 15)} Ver cópias</button>
          <button class="btn" data-act="cpGuardar">${U.icon('check', 15)} Guardar cópia agora</button>
        </div>`)}
      <details class="ia-help" ${conta ? '' : 'open'}><summary>Enviar os dados como texto</summary>
        <p class="muted small">Gera um <strong>código</strong> com todos os seus dados, para mandar pelo WhatsApp ou e-mail e colar em outro aparelho.</p>
        <div class="row-actions wrap">
          <button class="btn" data-act="xferOut">${U.icon('arrow', 15)} Enviar meus dados</button>
          <button class="btn" data-act="xferIn">${U.icon('download', 15)} Receber dados</button>
        </div>
      </details>
      <details class="ia-help" id="cfg-risco" ${Store.hasDemo() ? 'open' : ''}><summary>Exemplos e apagar tudo</summary>
        <p class="muted small">Exemplos marcados com “[Exemplo]” e o selo EXEMPLO, para conhecer o aplicativo. Não representam sua operação.</p>
        <div class="row-actions wrap">
          ${Store.hasDemo() ? `<button class="btn warn" data-act="demoRemove">${U.icon('trash', 15)} Remover dados de demonstração</button>` : `<button class="btn" data-act="demoLoad">${U.icon('plus', 15)} Carregar dados de demonstração</button>`}
          <button class="btn danger" data-act="dataReset">${U.icon('trash', 15)} Apagar todos os dados</button>
        </div>
      </details>`)}

    ${Reminders.section(dob)}

    ${gcal}

    ${Gmail.section(dob)}

    ${Cloud.available() ? '' : Externa.section(dob)}
    </div>

    <section class="cfg-outros cfg" id="cfg-outros"><h2>Outros ajustes</h2>
    ${dob(!IA.supported() ? 'Não disponível aqui' : IA.key() ? 'Chave cadastrada' : 'Sem chave')('ia', 'Leitura por IA (Gemini)', IA.supported() ? 'Preenche o registro das reuniões a partir da gravação ou das suas anotações. Usa a sua própria chave do Google.' : '', !IA.supported() ? '<p class="muted small">A IA funciona no app Android e no site. No link do Claude ela não está disponível.</p>' : `
      ${IA.key() ? `<div class="lem-row ok">${U.icon('check', 16)}<span>Chave cadastrada (termina em <strong>${U.esc(IA.key().slice(-4))}</strong>)</span><button class="btn sm" data-act="iaTest">Testar</button><button class="btn sm ghost danger-text" data-act="iaRemove">Remover</button></div>` : ''}
      <form class="ia-key" data-submit="iaSave">
        <label for="ia-key">${IA.key() ? 'Trocar a chave' : 'Chave da API'}</label>
        <div class="inline-add"><input id="ia-key" name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Cole aqui a chave do AI Studio"><button type="button" class="btn sm ghost" data-act="iaShow">Mostrar</button><button class="btn sm primary">Salvar</button></div>
      </form>
      <form class="ia-agent" data-submit="iaAgentSave">
        <label for="ia-agent">Instruções do seu agente <span class="muted">(opcional)</span></label>
        <p class="muted small">Cole aqui o prompt do agente que você usa para atas e pautas. A IA segue esse padrão ao montar a ata e a pauta. Em branco, usa um estilo padrão objetivo.</p>
        <textarea id="ia-agent" name="agente" rows="6" placeholder="Ex.: Atue como meu assistente de documentação…">${U.esc((st.ia && st.ia.agente) || '')}</textarea>
        <div class="field ia-level"><label for="ia-nivel">Nível da ata</label><select id="ia-nivel" name="nivel">${UI.opts([['detalhada', 'Detalhada'], ['compacta', 'Compacta'], ['resumida', 'Resumida']], (st.ia && st.ia.nivel) || 'detalhada')}</select></div>
        <div class="row-actions"><button class="btn sm primary">Salvar instruções</button>${st.ia && st.ia.agente ? `<span class="muted small">${U.plural(st.ia.agente.length, 'caractere')} salvos</span>` : ''}</div>
      </form>
      <details class="ia-help"><summary>Como conseguir a chave</summary><ol class="steps">
        <li>Abra <strong>aistudio.google.com</strong> e entre com sua conta Google.</li>
        <li>Toque em <strong>Get API key</strong> e depois em <strong>Create API key</strong>.</li>
        <li>Copie a chave e cole no campo acima.</li></ol></details>
      <p class="muted small mt">A chave fica guardada neste aparelho e na sua conta FlowFire, mas <strong>não vai</strong> no arquivo de backup nem no código de transferência. O app só manda algo para a IA quando você grava, envia um áudio ou toca em “Preencher com IA”. No plano gratuito, o Google pode usar o conteúdo para treinar os modelos; para evitar, ative o faturamento no AI Studio.</p>`)}

    ${dob(`${U.esc(st.workStart)} às ${U.esc(st.workEnd)}`)('jornada', 'Jornada de trabalho', 'Horários usados para alertas de “fora do expediente” e para encaixar imprevistos.', `
      <form class="form-grid cfg-form" data-submit="cfgJornada">
        <div class="field"><label>Entrada</label><input type="time" name="workStart" value="${st.workStart}" required></div>
        <div class="field"><label>Saída</label><input type="time" name="workEnd" value="${st.workEnd}" required></div>
        <div class="field full"><label for="cfg-break">Intervalo de almoço</label><select id="cfg-break" name="breakMode" data-change="cfgBreakMode">${UI.opts([['flexivel', 'Flexível: marco na hora, em Hoje'], ['fixo', 'Horário fixo todos os dias'], ['nenhum', 'Sem intervalo']], st.breakMode || 'fixo')}</select>
          <small class="hint">${(st.breakMode || 'fixo') === 'flexivel' ? 'Em <strong>Hoje</strong>, toque em <strong>Horários</strong> e em <strong>Fazer intervalo</strong> quando for almoçar: as atividades seguintes são empurradas.' : (st.breakMode || 'fixo') === 'fixo' ? 'O intervalo entra na agenda de todos os dias úteis, no horário abaixo.' : 'Nenhum intervalo é colocado na agenda.'}</small></div>
        ${(st.breakMode || 'fixo') === 'fixo' ? `<div class="field"><label>Início do intervalo</label><input type="time" name="breakStart" value="${st.breakStart}"></div>
        <div class="field"><label>Fim do intervalo</label><input type="time" name="breakEnd" value="${st.breakEnd}"></div>` : (st.breakMode || 'fixo') === 'flexivel' ? `<div class="field"><label>Duração do intervalo</label><select name="breakDur">${UI.opts([[30, '30 min'], [45, '45 min'], [60, '1 hora'], [90, '1h30'], [120, '2 horas']], st.breakDur || 60)}</select></div>` : ''}
        <div class="field full"><span class="lbl">Dias de trabalho</span><div class="wd-pick">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" name="workDays" value="${d}" ${st.workDays.includes(d) ? 'checked' : ''}><span>${U.WD_SHORT[d]}</span></label>`).join('')}</div></div>
        <div class="field"><label>Alertar prazos com antecedência de (dias)</label><input type="number" name="alertDays" min="0" max="30" value="${st.alertDays}"></div>
        ${(st.breakMode || 'fixo') === 'fixo' ? '<div class="field full"><label class="check"><input type="checkbox" name="syncBreak" checked> <span>Atualizar também o horário do bloco “Intervalo” na rotina padrão</span></label></div>' : ''}
        <div class="full"><button class="btn primary">Salvar jornada</button></div>
      </form>`)}

    ${dob(routine.length ? U.plural(routine.length, 'atividade') : 'Em branco')('rotina', 'Rotina padrão', 'Modelo usado para montar a agenda de cada dia útil. Alterações valem para os dias que ainda não foram editados.', `
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Horário</th><th>Atividade</th><th>Categoria</th><th>Prioridade</th><th>Frequência</th><th></th></tr></thead>
        <tbody>${routine.length ? '' : `<tr><td colspan="6" class="rt-empty">Sua rotina está em branco. Toque em <strong>Nova atividade recorrente</strong> para cadastrar o que se repete no seu dia (ex.: alinhamento com a equipe às 08:30).</td></tr>`}${routine.map(r => `<tr><td class="nowrap">${r.start}–${r.end}</td><td>${U.esc(r.title)}${r.fixed ? ' <span class="badge">fixo</span>' : ''}</td><td>${H.cat(r.category)}</td><td>${H.prio(r.priority)}</td><td>${freqTxt(r)}</td>
          <td class="nowrap"><button class="icon-btn xs" data-act="rtEdit" data-id="${r.id}" title="Editar">${U.icon('edit', 14)}</button><button class="icon-btn xs" data-act="rtDel" data-id="${r.id}" title="Excluir">${U.icon('trash', 14)}</button></td></tr>`).join('')}</tbody>
      </table></div>
      <div class="row-actions"><button class="btn sm" data-act="rtNew">${U.icon('plus', 15)} Nova atividade recorrente</button>${routine.length ? `<button class="btn sm ghost danger-text" data-act="rtClear">${U.icon('trash', 15)} Limpar rotina</button>` : ''}</div>`)}

    ${dob(U.plural(st.categories.length, 'categoria'))('categorias', 'Categorias', 'Usadas na agenda e nas tarefas. A cor identifica a categoria em todo o aplicativo.', `
      <div class="cfg-list">${st.categories.map(c => `<div class="cfg-item"><input type="color" value="${c.color}" data-change="catColor" data-id="${c.id}" aria-label="Cor"><input type="text" value="${U.esc(c.name)}" data-change="catName" data-id="${c.id}" aria-label="Nome"><button class="icon-btn xs" data-act="catDel" data-id="${c.id}" title="Excluir">${U.icon('trash', 14)}</button></div>`).join('')}</div>
      <form class="inline-add" data-submit="catAdd"><input type="color" name="color" value="#0ea5e9"><input name="name" placeholder="Nova categoria…" required><button class="btn sm">${U.icon('plus', 15)} Adicionar</button></form>`)}

    ${dob('Nomes e cores')('prioridades', 'Prioridades e status', 'Você pode renomear e mudar as cores. Os quatro níveis são fixos porque orientam alertas e ordenação.', `
      <div class="grid-2 tight">
        <div><h4>Prioridades</h4><div class="cfg-list">${['baixa', 'media', 'alta', 'urgente'].map(k => `<div class="cfg-item"><input type="color" value="${st.priorities[k].color}" data-change="prColor" data-k="${k}"><input type="text" value="${U.esc(st.priorities[k].label)}" data-change="prLabel" data-k="${k}"></div>`).join('')}</div></div>
        <div><h4>Status</h4><div class="cfg-list">${['pendente', 'andamento', 'concluida', 'cancelada'].map(k => `<div class="cfg-item"><input type="color" value="${st.statuses[k].color}" data-change="stColor" data-k="${k}"><input type="text" value="${U.esc(st.statuses[k].label)}" data-change="stLabel" data-k="${k}"></div>`).join('')}</div></div>
      </div>`)}

    ${dob(st.technicians.length ? U.plural(st.technicians.length, 'pessoa') : 'Ninguém cadastrado')('tecnicos', 'Equipe', 'As pessoas da sua equipe: usadas como responsáveis das tarefas e nos feedbacks.', `
      <div class="cfg-list">${st.technicians.length ? st.technicians.map(t => `<div class="cfg-item"><input type="text" value="${U.esc(t.name)}" data-change="tecName" data-id="${t.id}">${H.demo(t)}<button class="icon-btn xs" data-act="tecDel" data-id="${t.id}">${U.icon('trash', 14)}</button></div>`).join('') : '<p class="muted small">Ninguém cadastrado ainda.</p>'}</div>
      <form class="inline-add" data-submit="tecAdd"><input name="name" placeholder="Nome da pessoa…" required><button class="btn sm">${U.icon('plus', 15)} Adicionar</button></form>`)}

    ${dob('Uma página, com o essencial')('como', 'Como funciona', '', Guide.html())}
    </section>`;
  },
};

const Routine = {
  form(r) {
    const isNew = !r;
    r = r || { start: '08:00', end: '08:30', category: 'administrativo', priority: 'media', freq: 'semanal', days: [...S.settings.workDays], monthDay: 1 };
    UI.form({
      title: isNew ? 'Nova atividade recorrente' : 'Editar atividade da rotina',
      fields: [
        { name: 'title', label: 'Atividade', required: true, value: r.title },
        { name: 'start', label: 'Início', type: 'time', required: true, value: r.start, half: true },
        { name: 'end', label: 'Fim', type: 'time', required: true, value: r.end, half: true },
        { name: 'category', label: 'Categoria', type: 'select', options: H.catOptions(), value: r.category, half: true },
        { name: 'priority', label: 'Prioridade', type: 'select', options: H.prioOptions(), value: r.priority, half: true },
        { name: 'freq', label: 'Frequência', type: 'select', options: [['semanal', 'Dias da semana selecionados'], ['mensal', 'Mensal (um dia do mês)']], value: r.freq, half: true },
        { name: 'monthDay', label: 'Dia do mês', type: 'number', min: 1, max: 31, value: r.monthDay, half: true, showIf: 'freq=mensal', hint: 'Só aparece se o dia for útil.' },
        { name: 'days', label: 'Repetir em', type: 'weekdays', value: r.days, showIf: 'freq=semanal', hint: 'Somente os dias marcados como dias de trabalho exibem a rotina.' },
        { name: 'fixed', label: 'Horário fixo (não muda ao ajustar horários)', type: 'checkbox', value: r.fixed },
        { name: 'notes', label: 'Observações', type: 'textarea', rows: 2, value: r.notes },
      ],
      validate: v => U.toMin(v.end) <= U.toMin(v.start) ? 'O horário de fim deve ser depois do início.' : (v.freq === 'semanal' && !v.days.length ? 'Selecione ao menos um dia.' : (v.freq === 'mensal' && !(v.monthDay >= 1 && v.monthDay <= 31) ? 'Informe um dia do mês entre 1 e 31.' : null)),
      onSubmit(v) {
        if (isNew) S.routine.push({ id: U.uid(), ...v }); else Object.assign(r, v);
        commit(); UI.toast('Rotina atualizada. Vale para os dias ainda não editados.');
      },
    });
  },
};


Object.assign(Actions, {
  /* Abre e fecha uma linha sem redesenhar a tela (não perde o que estiver digitado nos outros) */
  cfgAbre({ id }) {
    const c = document.getElementById(`cfg-${id}-c`); if (!c) return;
    c.hidden = !c.hidden; App.ui.cfgOpen = { ...App.ui.cfgOpen, [id]: !c.hidden };
    document.querySelector(`#cfg-${id} [data-act=cfgAbre]`).setAttribute('aria-expanded', String(!c.hidden));
  },
  cfgJump({ id }) {
    // Partes que moram dentro de uma linha: abre a linha e vai até a parte
    const pai = { conta: 'dados', drive: 'dados', copias: 'dados', manual: 'dados', google: 'dados', voce: 'geral', aparencia: 'geral' }[id] || id; if (id === 'google' || id === 'voce' || id === 'aparencia') id = pai;
    if (App.route !== 'config') { App.ui.cfgOpen = { ...App.ui.cfgOpen, [pai]: true }; App.ui.cfgJump = id; App.go('config'); return; }
    if (document.querySelector(`#cfg-${pai}-c[hidden]`)) Actions.cfgAbre({ id: pai });
    document.getElementById('cfg-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  async iaSave(_, form) {
    const k = form.elements.key.value.trim();
    if (!k) { UI.toast('Cole a chave antes de salvar.', 'warn'); return; }
    S.settings.ia = { ...(S.settings.ia || {}), key: k }; commit();
    UI.toast('Chave salva. Testando…');
    try { await IA.test(); UI.toast('IA funcionando.'); } catch (e) { UI.toast(U.esc(e.message), 'error'); }
  },
  async iaTest(_, el) {
    el.disabled = true;
    try { await IA.test(); UI.toast('IA funcionando.'); } catch (e) { UI.toast(U.esc(e.message), 'error'); }
    el.disabled = false;
  },
  iaRemove() { UI.confirm('Remover a chave da IA deste app?', () => { S.settings.ia = { ...(S.settings.ia || {}), key: '' }; commit(); UI.toast('Chave removida.'); }, { okLabel: 'Remover', danger: true }); },
  iaAgentSave(_, form) {
    S.settings.ia = { ...(S.settings.ia || {}), agente: form.elements.agente.value.trim(), nivel: form.elements.nivel.value };
    commit(); UI.toast(S.settings.ia.agente ? 'Instruções do agente salvas.' : 'Usando o estilo padrão.');
  },
  iaShow(_, el) { const i = el.closest('.ia-key').querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; },
  cfgBreakMode(_, el) { S.settings.breakMode = el.value; commit(); UI.toast(el.value === 'flexivel' ? 'Intervalo flexível: marque em Hoje → Horários.' : el.value === 'fixo' ? 'Intervalo em horário fixo.' : 'Sem intervalo na agenda.'); },
  cfgJornada(_, form) {
    const fd = new FormData(form);
    const v = { workStart: fd.get('workStart'), workEnd: fd.get('workEnd'), breakMode: fd.get('breakMode') || 'fixo', workDays: fd.getAll('workDays').map(Number), alertDays: Number(fd.get('alertDays') || 0) };
    if (fd.get('breakStart')) { v.breakStart = fd.get('breakStart'); v.breakEnd = fd.get('breakEnd'); }
    if (fd.get('breakDur')) v.breakDur = Number(fd.get('breakDur'));
    if (U.toMin(v.workEnd) <= U.toMin(v.workStart)) return UI.toast('A saída deve ser depois da entrada.', 'error');
    if (v.breakMode === 'fixo' && v.breakStart && v.breakEnd && U.toMin(v.breakEnd) <= U.toMin(v.breakStart)) return UI.toast('O fim do intervalo deve ser depois do início.', 'error');
    if (!v.workDays.length) return UI.toast('Selecione ao menos um dia de trabalho.', 'error');
    const old = { ...S.settings };
    Object.assign(S.settings, v);
    if (fd.get('syncBreak') && v.breakStart && v.breakEnd) {
      const br = S.routine.find(r => r.category === 'intervalo' && r.start === old.breakStart) || S.routine.find(r => r.category === 'intervalo');
      if (br) { br.start = v.breakStart; br.end = v.breakEnd; }
      else if (v.breakMode === 'fixo') S.routine.push({ id: U.uid(), start: v.breakStart, end: v.breakEnd, title: 'Intervalo', category: 'intervalo', priority: 'media', notes: '', fixed: true, freq: 'semanal', days: [...v.workDays], monthDay: 1 });
    }
    commit(); UI.toast('Jornada salva.');
  },
  rtNew() { Routine.form(null); },
  rtEdit({ id }) { Routine.form(S.routine.find(r => r.id === id)); },
  rtDel({ id }) { const r = S.routine.find(x => x.id === id); UI.confirm(`Remover <strong>${U.esc(r.title)}</strong> da rotina padrão?`, () => { S.routine = S.routine.filter(x => x.id !== id); commit(); }, { danger: true, okLabel: 'Remover' }); },
  rtClear() {
    const n = S.routine.length, backup = S.routine;
    UI.confirm(`Tem certeza que quer apagar <strong>${U.plural(n, 'atividade', 'atividades')}</strong> da rotina padrão?<br><small class="muted">A agenda dos próximos dias fica vazia até você cadastrar a sua rotina. Os dias já editados não mudam.</small>`, () => {
      S.routine = []; commit();
      UI.toast('Rotina limpa.', 'ok', { label: 'Desfazer limpeza', onClick: () => { S.routine = backup; commit(); UI.toast('Rotina restaurada.'); } });
    }, { danger: true, title: 'Limpar a rotina?', okLabel: 'Sim, limpar' });
  },
  catColor({ id }, el) { D.cat(id).color = el.value; commit(); },
  catName({ id }, el) { if (el.value.trim()) { S.settings.categories.find(c => c.id === id).name = el.value.trim(); commit(); } },
  catAdd(_, form) { const name = form.elements.name.value.trim(); S.settings.categories.push({ id: U.uid(), name, color: form.elements.color.value }); commit(); },
  catDel({ id }) {
    const c = D.cat(id);
    const used = S.tasks.some(t => t.category === id) || S.routine.some(r => r.category === id);
    UI.confirm(`Excluir a categoria <strong>${U.esc(c.name)}</strong>?${used ? '<br><small class="muted">Ela está em uso; esses itens passarão a aparecer como “Sem categoria”.</small>' : ''}`, () => { S.settings.categories = S.settings.categories.filter(x => x.id !== id); commit(); }, { danger: true, okLabel: 'Excluir' });
  },
  prColor({ k }, el) { S.settings.priorities[k].color = el.value; commit(); },
  prLabel({ k }, el) { if (el.value.trim()) { S.settings.priorities[k].label = el.value.trim(); commit(); } },
  stColor({ k }, el) { S.settings.statuses[k].color = el.value; commit(); },
  stLabel({ k }, el) { if (el.value.trim()) { S.settings.statuses[k].label = el.value.trim(); commit(); } },
  tecAdd(_, form) { const name = form.elements.name.value.trim(); if (D.techNames().includes(name)) return UI.toast('Essa pessoa já está cadastrada.', 'warn'); S.settings.technicians.push({ id: U.uid(), name }); commit(); },
  tecName({ id }, el) { const t = S.settings.technicians.find(x => x.id === id); if (el.value.trim()) { t.name = el.value.trim(); commit(); } },
  tecDel({ id }) { const t = S.settings.technicians.find(x => x.id === id); UI.confirm(`Remover <strong>${U.esc(t.name)}</strong>? Os lançamentos já feitos são mantidos.`, () => { S.settings.technicians = S.settings.technicians.filter(x => x.id !== id); commit(); }, { danger: true, okLabel: 'Remover' }); },
  dataExport() { Transfer.baixar(S); UI.toast('Backup exportado.'); },
  dataImport(_, el) {
    const file = el.files[0]; if (!file) return;
    file.text().then(txt => Transfer.decode(txt)).then(data => Transfer.confirmImport(data)).catch(e => UI.toast(U.esc(e.message), 'error'));
    el.value = '';
  },
  cfgUsuario(_, el) { S.settings.usuario = el.value.trim().replace(/\s+/g, ' '); commit(); UI.toast(S.settings.usuario ? `Pronto, ${S.settings.usuario.split(' ')[0]}! Seu nome vai nos relatórios e atas.` : 'Nome apagado.'); },
  cfgEmpresa(_, el) { S.settings.empresa = el.value.trim(); commit(); },
  cfgMetricName({ k }, el) { S.settings.metricNames = { ...(S.settings.metricNames || {}), [k]: el.value.trim() }; commit(); UI.toast('Nome do indicador atualizado.'); },
  themeSet({ v }) { S.settings.theme = v; commit(); UI.toast(v === 'escuro' ? 'Modo escuro ativado.' : v === 'auto' ? 'O tema agora segue o aparelho.' : v === 'sol' ? 'Sol forte ativado: cores mais fortes para ler na rua.' : 'Modo claro ativado.'); },
  xferOut() { Transfer.openExport(); },
  xferIn() { Transfer.openImport(); },
  demoLoad() { Store.loadDemo(); commit(); UI.toast('Dados de demonstração carregados (marcados como EXEMPLO).'); },
  demoRemove() { UI.confirm('Remover todos os dados de demonstração? Seus dados reais não serão afetados.', () => { Store.removeDemo(); commit(); UI.toast('Dados de demonstração removidos.'); }, { okLabel: 'Remover' }); },
  dataReset() { UI.confirm('Apagar <strong>todos</strong> os dados e voltar às configurações iniciais?' + (Fire.wanted() ? ' Como você usa a conta FlowFire, eles somem de <strong>todos os seus aparelhos</strong>.' : '') + '<br><br>Antes, o app guarda uma cópia neste aparelho. Para apagar também as cópias, abra <strong>Ver cópias</strong> depois.', () => Copias.antes('apagar', () => { Store.replace(Store.defaults()); App.render(); UI.toast('Dados apagados.'); }), { danger: true, okLabel: 'Apagar tudo' }); },
});
