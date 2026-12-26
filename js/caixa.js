'use strict';
/* Caixa postal do Dito: o que a pessoa manda ao Dito no WhatsApp chega sozinho à revisão, sem abrir link nem arquivo.
   Usa a Conta FlowFire (js/fire.js). Contrato para o Dito: docs/captura-externa.md. Regras do banco: firestore.rules (parte 3).
   - canais/{canal}/caixas/{caixa} = { dono, chave, ligada }. A chave só deixa mensagem na caixa: não lê, não lista, não apaga.
     Ela mora só nesse documento, que só o dono lê. Nunca pôr a chave em S (iria para backup, código de transferência e cópias) nem no repositório.
   - …/mensagens/{id}.{n} = um pedaço { chave, id, n, de, dados }. Os pedaços juntos são o mesmo JSON do arquivo de captura (Externa.lerDados).
   Recolher (não afrouxar a ordem): 1) reserva a mensagem para este aparelho; 2) guarda aqui; 3) só então apaga da nuvem.
   A gravação ganha sempre o mesmo id (cx-…): recolhida duas vezes, ou em dois aparelhos, é a mesma; excluída, não volta (S.meta.apagados).
   NADA entra em Hoje, Tarefas ou calendário sem a pessoa aprovar: tudo vira gravação com itens em revisão (Pacote.revisaoHtml). */
const Caixa = {
  PRAZO: 10 * 60000,   // outro aparelho reservou e sumiu: depois disso, este pode recolher
  cx: undefined,       // undefined = ainda não sei; null = não existe; senão { id, dono, chave, ligada }
  msgs: [], erro: '', defeito: new Set(), unsubs: [],
  KEY: 'ff-caixa-quer' + (typeof CANAL_TESTE !== 'undefined' && CANAL_TESTE ? ':teste' : ''),
  col(...p) { return ['canais', Fire.canal(), 'caixas', ...p]; },

  /* ---------- Ouvir ---------- */
  ligar() {
    if (this.unsubs.length || !Fire.user || !Fire.api || !Fire.api.d || !Fire.api.d.ouvir) return;
    this.erro = '';
    this.unsubs.push(Fire.api.d.ouvir(this.col(), ['dono', Fire.user.uid], l => this.achou(l), e => this.falhou(e)));
  },
  parar() { this.unsubs.forEach(u => { try { u(); } catch (e) { /* já parou */ } }); this.unsubs = []; this.cx = undefined; this.msgs = []; this.erro = ''; this.pintar(); },
  achou(l) {
    const antes = this.cx && this.cx.id;
    this.cx = l.sort((a, b) => (a.criadaEm || 0) - (b.criadaEm || 0))[0] || null;
    if (this.cx && this.cx.id !== antes) {
      this.unsubs.splice(1).forEach(u => u());
      this.unsubs.push(Fire.api.d.ouvir(this.col(this.cx.id, 'mensagens'), null, m => { this.msgs = m; this.pintar(); this.recolher(); }, e => this.falhou(e)));
    }
    const q = this.quer(); if (this.cx && q !== null) { if (q === this.cx.ligada) this.querer(null); else this.mandarLigada(q); }
    this.pintar(); this.recolher();
  },
  /* permission-denied = as regras novas ainda não foram publicadas no Firebase */
  falhou(e) {
    const c = String((e && (e.code || e.message)) || e); console.warn('Caixa postal', c, String((e && e.message) || ''));
    this.parar(); this.erro = /permission|insufficient/i.test(c) ? 'regras' : 'rede'; this.pintar();
  },
  retomar() { if (Fire.user && Fire.unsub) { if (!this.unsubs.length) this.ligar(); else this.recolher(); } },

  /* ---------- Ligar, desligar, chave ---------- */
  /* Vontade ainda não confirmada pela nuvem (desligou sem internet): vale já neste aparelho e sobe quando der */
  quer() { try { const v = localStorage.getItem(this.KEY); return v === null ? null : v === '1'; } catch (e) { return null; } },
  querer(v) { try { v === null ? localStorage.removeItem(this.KEY) : localStorage.setItem(this.KEY, v ? '1' : '0'); } catch (e) { /* sem armazenamento */ } },
  ligada() { const q = this.quer(); return !!this.cx && (q === null ? !!this.cx.ligada : q); },
  mandarLigada(v) { return Fire.api.d.update(this.col(this.cx.id), { ligada: v }).then(() => { if (this.quer() === v) this.querer(null); this.pintar(); }).catch(e => console.warn('Caixa postal', e)); },
  segredo(n) { return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); },
  async criar() {
    if (this.cx !== null || !Fire.user) return;
    const id = this.segredo(15).replace(/^[-_]/, 'c');
    await Fire.api.d.set(this.col(id), { dono: Fire.user.uid, chave: this.segredo(36), ligada: true, criadaEm: Date.now() });
  },
  trocarChave() { return Fire.api.d.update(this.col(this.cx.id), { chave: this.segredo(36) }); },
  dados() { return `FLOWFIRE_CAIXA_URL=https://firestore.googleapis.com/v1/projects/${Fire.CONFIG.projectId}/databases/(default)/documents/${this.col(this.cx.id, 'mensagens').join('/')}\nFLOWFIRE_CAIXA_CHAVE=${this.cx.chave}`; },

  /* ---------- Recolher ---------- */
  lotes() {
    const by = new Map();
    this.msgs.forEach(m => { if (!/^[\w-]{1,64}$/.test(m.id_ || '')) return; if (!by.has(m.id_)) by.set(m.id_, []); by.get(m.id_).push(m); });
    return [...by].map(([id, l]) => { l.sort((a, b) => a.n - b.n); return { id, l, inteiro: l.length === l[0].de && l.every((m, i) => m.n === i && m.de === l[0].de) }; });
  },
  jaVeio(id) { return !!(Gravador.find('cx-' + id) || Externa.achar(id) || ((S.meta || {}).apagados || {})['cx-' + id]); },
  recolher() {
    if (this.indo) { this.denovo = true; return this.indo; }
    return this.indo = this.volta().catch(e => console.warn('Caixa postal', e)).finally(() => { this.indo = null; if (this.denovo) { this.denovo = false; this.recolher(); } });
  },
  async volta() {
    if (!this.ligada() || !Fire.unsub || !this.msgs.length) return;
    await AudioDB.open();
    if (!AudioDB.persistente() || !Store.persistent || Store.cheio) return;   // sem onde guardar aqui, a mensagem fica na caixa
    const novas = [];
    for (const { id, l, inteiro } of this.lotes()) {
      if (!this.ligada()) break;
      const apagar = () => Promise.all(l.map(m => Fire.api.d.del(this.col(this.cx.id, 'mensagens', `${id}.${m.n}`))));
      if (this.jaVeio(id)) { await apagar(); continue; }
      if (!inteiro || this.defeito.has(id)) continue;
      if (!await Fire.api.d.reservar(this.col(this.cx.id, 'mensagens', `${id}.0`), Fire.dev, this.PRAZO)) { this.maisTarde(); continue; }
      const r = await this.guardar(id, l.map(m => m.dados).join(''));
      if (!r) { this.defeito.add(id); UI.toast('Uma mensagem do Dito chegou com defeito. Ela continua na caixa postal.', 'warn', { label: 'Ver', onClick: () => Actions.cfgJump({ id: 'externa' }) }); this.pintar(); continue; }
      if (Store.cheio || !Store.persistent) return;   // não ficou guardada de verdade: não apaga da nuvem
      novas.push(r); await apagar();
    }
    this.avisar(novas);
  },
  maisTarde() { clearTimeout(this.timer); this.timer = setTimeout(() => this.recolher(), this.PRAZO + 5000); },
  /* O texto de uma captura vira gravação para revisar. null = não deu para ler nada */
  async guardar(id, txt) {
    let p; try { p = Externa.lerDados(JSON.parse(txt)); } catch (e) { return null; }
    if (!p.itens.length) return null;
    const veio = { ...p.veio, id };
    return Gravador.importarPedido({ id: 'cx-' + id, falhas: p.ruins, pecas: p.itens.map(i => ({ ...i, veio })) });
  },
  avisar(l) {
    if (!l.length) return;
    UI.toast(l.length > 1 ? `${l.length} mensagens do Dito chegaram para você revisar.` : 'Chegou uma mensagem do Dito para você revisar.', 'ok', { label: 'Revisar', onClick: () => l.length > 1 ? Actions.cxVer() : Actions.gvOpen({ id: l[0].id }) });
  },

  /* Só textos curtos: o leitor do "+" dá conta, sem IA e sem internet. Vários textos com a chave cadastrada: a IA lê como uma conversa só. null = não é o caso */
  async lerSimples(g) {
    if (!g.partes.every(p => p.texto) || (g.partes.length > 1 && IA.ready())) return null;
    const fs = await Pacote.fontes(g); if (fs.some(f => !f.texto || Capture.longo(f.texto))) return null;
    const ref = Externa.ref(g.veio);
    return fs.map(f => {
      const r = Capture.ler(f.texto, undefined, undefined, undefined, ref), { x, tipo } = r, alt = r.avisos.flatMap(a => a.ops).find(o => o.date && o.date !== x.dueDate);
      const nome = tipo.kind === 'feedback' ? f.texto : tipo.titulo || r.titulo || f.texto;
      return { id: U.uid(), tipo: tipo.kind === 'feedback' ? 'tarefa' : tipo.kind, titulo: nome[0].toUpperCase() + nome.slice(1), data: x.dueDate, hora: x.dueTime, duracao: r.durPadrao ? 0 : x.dur, responsavel: x.responsible, situacao: tipo.feito ? 'feito' : 'futuro', observacao: r.obs || '',
        repete: x.repeat, dias: x.repeatDias || [], trechos: [{ fonte: f.n, texto: f.texto.slice(0, 240) }], ...(alt ? { outraData: alt.date } : {}),
        pergunta: [...r.avisos.map(a => a.msg), r.nao.length ? `Não entendi ${r.nao.map(n => `“${n}”`).join(', ')} como dia ou hora.` : ''].filter(Boolean).join(' ') };
    });
  },

  /* ---------- Telas ---------- */
  esperando() { return Gravador.list().filter(g => g.caixa && !g.vazia && (g.status !== 'pronta' || g.palpite || Pacote.marcados(g).length)); },
  /* Linha no topo de Hoje enquanto houver o que revisar: chegou sem ninguém abrir nada, então precisa aparecer */
  linhaHoje() {
    const l = this.esperando(); if (!l.length) return '';
    const n = l.filter(g => g.status === 'pronta').length;
    return `<button class="cx-linha" data-act="cxVer">${U.icon('chat', 18)}<span><strong>${U.plural(l.length, 'mensagem', 'mensagens')} do Dito</strong><small>${n ? 'Confira antes de entrar na agenda' : IA.ready() ? 'Lendo ou esperando internet' : 'Esperando a chave da IA'}</small></span>${U.icon('right', 16)}</button>`;
  },
  pintar() { const el = document.getElementById('cx-corpo'); if (el) el.innerHTML = this.corpo(); const s = document.querySelector('#cfg-externa h3 small'); if (s) s.textContent = Externa.estado(); },
  html() { return `<div class="cx-sec"><h4>Caixa postal</h4><p class="muted small">O que você mandar ao Dito chega sozinho para revisar, sem abrir link. Nada entra na agenda sem você aprovar.</p><div id="cx-corpo">${this.corpo()}</div>${this.simular()}</div>`; },
  corpo() {
    if (!Fire.wanted() || Fire.state === 'needs-auth') return `<p class="small">Precisa da Conta FlowFire (entrar com Google), para a caixa ser só sua.</p><button class="btn" data-act="cfgJump" data-id="conta">Entrar na conta</button>`;
    if (this.erro === 'regras') return '<p class="small c-yellow">A caixa postal ainda não foi liberada no Firebase: falta publicar as regras novas do banco de dados.</p><button class="btn sm" data-act="cxTentar">Conferir de novo</button>';
    if (this.cx === undefined) return `<p class="muted small">${navigator.onLine && !this.erro ? 'Conferindo…' : 'Sem conexão. A caixa aparece aqui quando a internet voltar.'}</p>`;
    if (!this.cx) return `<button class="btn primary" data-act="cxCriar">${U.icon('plus', 15)} Criar caixa postal</button>`;
    const on = this.ligada(), l = this.lotes(), meio = l.filter(x => !x.inteiro).length, ruim = l.filter(x => this.defeito.has(x.id)).length;
    return `<label class="switch-row first"><span><strong>Receber sozinho</strong><small>${on ? 'O app recolhe ao abrir e enquanto estiver aberto.' : this.quer() === null ? 'Desligada em todos os seus aparelhos: o Dito não consegue deixar mensagens novas.' : 'Desligada neste aparelho. Ela fecha para o Dito quando a internet voltar.'}</small></span><input type="checkbox" class="switch" data-change="cxOn" ${on ? 'checked' : ''}></label>
      ${l.length ? `<p class="small mt">${U.plural(l.length, 'mensagem na caixa', 'mensagens na caixa')}${meio ? `, ${meio} pela metade (peça ao Dito para mandar de novo)` : ''}${ruim ? `, ${ruim} com defeito` : ''}.${on ? '' : ' Ficam guardadas e chegam se você ligar de novo.'} <button class="link danger-text" data-act="cxEsvaziar">Apagar</button></p>` : ''}
      <div class="row-actions wrap mt"><button class="btn sm" data-act="cxCopiar">Copiar os dados para o Dito</button><button class="btn sm ghost" data-act="cxChave">Trocar a chave</button></div>
      <p class="muted small">Os dados copiados são uma senha: mande só ao Dito. Com ela dá para deixar mensagens, nunca para ler nada do app. Se vazar, troque a chave.</p>`;
  },

  /* ---------- Só no teste: a chegada, sem conta e sem Firebase (o resto do caminho é o mesmo) ---------- */
  ultima: null,
  simular() {
    if (!CANAL_TESTE) return '';
    return `<div class="cx-sim"><p class="small"><strong>Simular uma chegada</strong> (só no teste, sem conta)</p><div class="row-actions wrap"><button class="btn sm" data-act="cxSimTexto">Texto de exemplo</button><label class="btn sm">Arquivo de exemplo<input type="file" data-change="cxSimArq" hidden></label>${this.ultima ? '<button class="btn sm ghost" data-act="cxSimDeNovo">Repetir a última</button>' : ''}</div></div>`;
  },
  async chegou(id, txt) {
    this.ultima = { id, txt };
    if (this.jaVeio(id)) return UI.toast('Esta mensagem já tinha chegado: não entrou de novo.', 'warn', { label: 'Simular como nova', onClick: () => this.chegou(`${id.slice(0, 50)}-${U.uid().slice(-6)}`, txt) });
    const g = await this.guardar(id, txt);
    if (g) this.avisar([g]); else UI.toast('Não consegui ler esta captura.', 'error');
    if (App.route === 'config') App.render();
  },
};

Object.assign(Actions, {
  async cxCriar(_, el) {
    if (navigator.onLine === false) return UI.toast('Sem internet agora. Tente de novo com conexão.', 'warn');
    el.disabled = true;
    try { await Caixa.criar(); UI.toast('Caixa criada. Agora copie os dados para o Dito.'); } catch (e) { el.disabled = false; UI.toast('Não consegui criar a caixa: ' + Fire.erro(e), 'error'); }
  },
  cxOn(_, el) {
    const v = el.checked; Caixa.querer(v);
    if (Caixa.cx) Caixa.mandarLigada(v);
    Caixa.pintar(); if (v) Caixa.recolher();
    UI.toast(v ? 'Caixa postal ligada.' : 'Caixa postal desligada.');
  },
  async cxCopiar() { UI.toast(await Transfer.copyText(Caixa.dados()) ? 'Copiado. É uma senha: mande só ao Dito.' : 'Não foi possível copiar.', 'ok'); },
  cxChave() {
    UI.confirm('Trocar a chave da caixa postal? A antiga para de funcionar na hora, e o Dito só volta a entregar depois de receber os dados novos.', async () => {
      try { await Caixa.trocarChave(); UI.toast('Chave trocada. Copie os dados novos para o Dito.'); } catch (e) { UI.toast('Não consegui trocar a chave: ' + Fire.erro(e), 'error'); }
    }, { okLabel: 'Trocar' });
  },
  cxEsvaziar() {
    UI.confirm('Apagar as mensagens que ainda estão na caixa postal? O que já chegou ao app não muda.', async () => {
      try { await Promise.all(Caixa.msgs.map(m => Fire.api.d.del(Caixa.col(Caixa.cx.id, 'mensagens', m.id)))); UI.toast('Caixa esvaziada.'); } catch (e) { UI.toast('Não consegui apagar: ' + Fire.erro(e), 'error'); }
    }, { danger: true, okLabel: 'Apagar' });
  },
  cxTentar() { Caixa.erro = ''; Caixa.pintar(); Caixa.retomar(); },
  cxVer() { const l = Caixa.esperando(); if (l.length === 1) Actions.gvOpen({ id: l[0].id }); else { App.ui.gvId = null; App.go('gravacoes'); } },
  cxSimTexto() { const id = 'simulada-' + U.uid().slice(-8); Caixa.chegou(id, JSON.stringify({ flowfire: 'captura', v: 1, id, em: new Date().toISOString(), itens: [{ tipo: 'texto', texto: 'Ligar para o fornecedor amanhã às 10h' }] })); },
  async cxSimArq(_, el) {
    const f = el.files[0]; el.value = ''; if (!f) return;
    const txt = await f.text(); let id = ''; try { id = Externa.cabeca(JSON.parse(txt).id).id; } catch (e) { /* avisa adiante */ }
    Caixa.chegou(id || 'simulada-' + U.uid().slice(-8), txt);
  },
  cxSimDeNovo() { if (Caixa.ultima) Caixa.chegou(Caixa.ultima.id, Caixa.ultima.txt); },
});
