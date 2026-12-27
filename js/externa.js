'use strict';
/* Captura externa: o que a pessoa mandou ao Dito (assistente dela no WhatsApp) chega ao app por um link ou por um arquivo.
   Contrato completo, com exemplos: docs/captura-externa.md.
   - Link (só texto): …/gestao-rotina/#capturar&t=texto&id=…&em=… no site, flowfire://capturar?t=… no app Android.
     O texto vai depois do "#": o navegador não o manda para servidor nenhum.
   - Arquivo (textos, áudios e fotos): JSON com "flowfire": "captura", por Anexar (no "+") ou Compartilhar → FlowFire.
   Regra de segurança (não afrouxar): qualquer um pode escrever um link. Por isso abrir NUNCA grava nada: só preenche a folha do "+",
   e a pessoa toca em Salvar. Pilha, foto e áudio passam ainda pela leitura e pela revisão de sempre.
   veio = { via, id, em, texto }: vai na tarefa (ou compromisso, imprevisto, feedback) e na gravação; diz de onde veio e guarda o original. */
const Externa = {
  VIA: { dito: 'WhatsApp via Dito', gmail: 'Gmail' },
  MAX_TEXTO: 4000, MAX_ITENS: 20, MAX_ARQ: 25 * 1024 * 1024,

  /* Ligada por padrão: não usa conta nem permissão e nada entra sem um toque em Salvar */
  ligada() { return S.settings.capturaExterna !== false; },
  nome(v) { return this.VIA[v && v.via] || 'fora do app'; },
  /* "Veio do WhatsApp via Dito, mandado em 25/12 às 21:40" */
  frase(v) { const r = this.ref(v); if (v.via === 'gmail') return `Veio do Gmail${v.de ? `, de ${v.de}` : ''}${r ? `, ${r.dia === U.today() ? 'hoje' : 'em ' + U.fmtShort(r.dia)} às ${U.fromMin(r.min)}` : ''}`; return `Veio do ${this.nome(v)}${r ? `, mandado ${r.dia === U.today() ? 'hoje' : 'em ' + U.fmtShort(r.dia)} às ${U.fromMin(r.min)}` : ''}`; },
  via(v) { return v.via === 'gmail' ? 'do Gmail' : 'via Dito'; },
  /* Dia e minuto do envio: "amanhã" é contado a partir dele, não de quando o link foi aberto */
  ref(v) { const d = v && v.em ? new Date(v.em) : null; return d && !isNaN(d) ? { dia: U.key(d), min: d.getHours() * 60 + d.getMinutes() } : null; },
  marca(v, texto) { return { via: v.via, ...(v.id ? { id: v.id } : {}), ...(v.em ? { em: v.em } : {}), ...(texto ? { texto: String(texto).slice(0, this.MAX_TEXTO) } : {}) }; },

  /* ---------- Ler ---------- */
  cabeca(id, em) {
    id = String(id || '').replace(/[^\w-]/g, '').slice(0, 64);
    const d = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(em || '')) ? new Date(em) : null;
    return { via: 'dito', id, em: d && !isNaN(d) && d.getTime() < Date.now() + 5 * 60000 ? d.toISOString() : '' };   // data no futuro ou ilegível: não vale
  },
  limpo(t) { return String(t || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, this.MAX_TEXTO); },
  /* "#capturar&t=…" ou "flowfire://capturar?t=…" → { veio, itens }; outro endereço → null */
  lerLink(url) {
    const m = /^(?:#\/?|flowfire:\/\/)capturar\/?(?:[&?](.*))?$/s.exec(String(url || '')); if (!m) return null;
    const q = new URLSearchParams(m[1] || '');
    return { veio: this.cabeca(q.get('id'), q.get('em')), itens: q.getAll('t').map(t => this.limpo(t)).filter(Boolean).slice(0, this.MAX_ITENS).map(texto => ({ texto })) };
  },
  ehArquivo(f) { return /\.(json|flowfire)$/i.test(f.name || '') || (f.type || '').split(';')[0] === 'application/json'; },
  async lerArquivo(f) {
    if (f.size > this.MAX_ARQ) throw new Error('O arquivo de captura é grande demais (máx. 25 MB).');
    let d; try { d = JSON.parse(await f.text()); } catch (e) { throw new Error('Não consegui ler o arquivo de captura.'); }
    return this.lerDados(d);
  },
  /* O conteúdo do arquivo; a caixa postal (js/caixa.js) entrega o mesmo formato */
  lerDados(d) {
    if (d && d.state) throw new Error('Isso é uma cópia de segurança. Use Configurações → Cópia de segurança → Importar arquivo.');
    if (!d || d.flowfire !== 'captura' || !Array.isArray(d.itens)) throw new Error('Este arquivo não é uma captura do FlowFire.');
    if (d.v > 1) throw new Error('Atualize o FlowFire para abrir esta captura.');
    const itens = [], ruins = [];
    d.itens.slice(0, this.MAX_ITENS).forEach((i, n) => {
      if (!i) return;
      if (i.tipo === 'texto') { const texto = this.limpo(i.texto); if (texto) itens.push({ texto }); return; }
      try {
        const bin = atob(String(i.dados || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '')), b = new Uint8Array(bin.length);
        for (let k = 0; k < bin.length; k++) b[k] = bin.charCodeAt(k);
        const nome = String(i.nome || (i.tipo === 'foto' ? `foto-${n + 1}.jpg` : `audio-${n + 1}.ogg`)).replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(-80);
        const arq = new File([b], nome, { type: /^(audio|image)\/[\w.+-]+$/.test(i.mime || '') ? i.mime : '' });
        if (!b.length || !(Gravador.ehAudio(arq) || Gravador.ehFoto(arq))) throw 0;
        itens.push({ f: arq });
      } catch (e) { ruins.push(n + 1); }
    });
    return { veio: this.cabeca(d.id, d.em), itens, ruins };
  },

  /* ---------- Entregar ao "+" ---------- */
  /* A mesma mensagem (id) já está guardada? Desfeita ou excluída, pode entrar de novo */
  achar(id) { return id ? [S.tasks, S.events, S.occurrences, S.feedbacks, S.gravacoes].flatMap(l => l || []).find(x => x.veio && x.veio.id === id) : null; },
  receber(p, { link = '', denovo = false } = {}) {
    if (!this.ligada()) return UI.toast('Os links e arquivos do Dito estão desligados.', 'warn', { label: 'Ver ajuste', onClick: () => Actions.cfgJump({ id: 'externa' }) });
    const ruins = p.ruins || [], falhou = () => { if (ruins.length) UI.toast(`Não deu para ler ${ruins.length > 1 ? 'os itens' : 'o item'} ${ruins.join(', ')} da captura.`, 'warn'); };
    if (!p.itens.length) return ruins.length ? falhou() : UI.toast('A captura veio vazia.', 'warn');
    if (!denovo && this.achar(p.veio.id)) return UI.toast('Esta mensagem já está no FlowFire.', 'warn', { label: 'Pôr de novo', onClick: () => this.receber(p, { link, denovo: true }) });
    Capture.externa(p, { link });
    falhou();   // depois de abrir a folha, que limpa os avisos
  },
  ultimo: null,
  /* true = era um link de captura. O Android entrega o mesmo endereço duas vezes ao abrir o app fechado */
  abrir(url) {
    const p = this.lerLink(url); if (!p) return false;
    if (/^flowfire/.test(url) && this.ultimo && this.ultimo.url === url && Date.now() - this.ultimo.t < 4000) return true;
    this.ultimo = { url, t: Date.now() };
    setTimeout(() => this.receber(p, { link: url }), 0);
    return true;
  },
  /* No navegador do Android: endereço que passa a mesma captura para o app instalado (sem o app, volta para o site) */
  paraApp(link) {
    if (Native.available() || !link.startsWith('#') || !/Android/i.test(navigator.userAgent)) return '';
    const q = link.replace(/^#\/?capturar\/?[&?]?/, '');
    return `intent://capturar?${q}#Intent;scheme=flowfire;package=app.gestaorotina.lideranca${CANAL_TESTE ? '.teste' : ''};S.browser_fallback_url=${encodeURIComponent(location.href.split('#')[0] + link)};end`;
  },

  /* ---------- Telas ---------- */
  selo(x) { return x.veio ? `<span class="tk-veio">${U.icon(x.veio.via === 'gmail' ? 'mail' : 'chat', 13)} ${this.via(x.veio)}</span>` : ''; },
  /* Quadro com a origem e o texto como foi mandado */
  origemHtml(v) {
    if (v && v.via === 'gmail') return `<div class="tk-origem"><span class="lbl">${U.icon('mail', 14)} ${U.esc(this.frase(v))}</span>${v.assunto ? `<div class="rl-de"><p>${U.esc(v.assunto)}</p></div>` : ''}${Gmail.linkHtml(v.id)}</div>`;
    return v ? `<div class="tk-origem"><span class="lbl">${U.icon('chat', 14)} ${U.esc(this.frase(v))}</span>${v.texto ? `<div class="rl-de"><p class="pre">${U.esc(v.texto)}</p></div>` : ''}</div>` : '';
  },
  estado() { return Caixa.ligada() ? 'Caixa postal ligada' : this.ligada() ? 'Ligada' : 'Desligada'; },
  section(dob) {
    const on = this.ligada();
    return dob(this.estado())('externa', 'Captura pelo WhatsApp (Dito)', 'Mande ao Dito “anota no FlowFire: …”, em texto, áudio ou foto.', `
      ${Caixa.html()}
      <label class="switch-row"><span><strong>Abrir links e arquivos do Dito</strong><small>Para quando não usar a caixa postal. Abrir o link só preenche o +, e nada é salvo sem você tocar em Salvar.</small></span><input type="checkbox" class="switch" data-change="extOn" ${on ? 'checked' : ''}></label>
      <p class="muted small mt">Nos dois jeitos, o Dito não vê o que está no app.</p>`);
  },
};

Object.assign(Actions, {
  extOn(_, el) { S.settings.capturaExterna = el.checked; commit(); UI.toast(el.checked ? 'Links e arquivos do Dito: ligados.' : 'Links e arquivos do Dito: desligados.'); },
});
