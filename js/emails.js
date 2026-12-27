'use strict';
/* Leitor de e-mails: decide, no próprio aparelho e sem IA, quais e-mails viram ação (boleto, prazo, entrega, confirmação, convite com data).
   Só contas e texto: quem busca no Google, guarda e mostra é o Gmail (js/gmail.js).
   Regras: na dúvida entre "é ação" e "é propaganda", fica de fora; dia que não está escrito nunca é inventado (vai em "pergunta");
   cada item leva o trecho do e-mail de onde saiu. E-mail é texto de estranhos: nada daqui vira HTML nem link. */
const Emails = {
  MAX_LER: 8000, MAX_GUARDA: 1500,

  /* ---------- Do formato da API do Gmail para { id, thread, em, de, assunto, texto, ics, lista } ---------- */
  bytes(d) { const b = atob(String(d || '').replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; },
  cab(p, nome) { return ((p.headers || []).find(h => String(h.name).toLowerCase() === nome) || {}).value || ''; },
  corpo(p) {
    const c = (/charset="?([\w.:-]+)/i.exec(this.cab(p, 'content-type')) || [])[1] || 'utf-8', u = this.bytes((p.body || {}).data);
    try { return new TextDecoder(c).decode(u); } catch (e) { return new TextDecoder().decode(u); }
  },
  /* anexo(id): busca um .ics que o Gmail manda à parte */
  async abrir(m, anexo) {
    const p = m.payload || {}, partes = [], anda = x => { partes.push(x); (x.parts || []).forEach(anda); }; anda(p);
    const texto = tipo => partes.filter(x => x.mimeType === tipo && !x.filename && (x.body || {}).data).map(x => this.corpo(x)).join('\n');
    const puro = texto('text/plain').trim(), html = texto('text/html');
    const ic = partes.find(x => /^(text\/calendar|application\/ics)$/.test(x.mimeType || '') || /\.ics$/i.test(x.filename || ''));
    let ics = ''; if (ic) ics = (ic.body || {}).data ? this.corpo(ic) : ic.body && ic.body.attachmentId ? this.corpo({ ...ic, body: await anexo(ic.body.attachmentId) }) : '';
    return { id: String(m.id), thread: String(m.threadId || m.id), em: Number(m.internalDate) || 0, de: this.remetente(this.cab(p, 'from')), assunto: this.linha(this.cab(p, 'subject')),
      texto: this.limpo(html && puro.length < 40 ? this.doHtml(html) : puro), ics, lista: !!(this.cab(p, 'list-unsubscribe') || this.cab(p, 'list-id')) };
  },
  linha(s) { return String(s || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim(); },
  remetente(s) {
    s = this.linha(s); const m = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/.exec(s), end = (m ? m[2] : s).toLowerCase();
    return { nome: ((m && m[1].replace(/^["']|["']$/g, '').trim()) || end.split('@')[0]).slice(0, 80), end: end.slice(0, 120) };
  },
  /* DOMParser não carrega imagem nem roda script: o HTML do e-mail só vira texto */
  doHtml(h) {
    const d = new DOMParser().parseFromString(h, 'text/html');
    d.querySelectorAll('style, script, head, title, [hidden]').forEach(e => e.remove());
    d.querySelectorAll('br, p, div, tr, li, h1, h2, h3, h4, table').forEach(e => e.append('\n'));
    d.querySelectorAll('td, th').forEach(e => e.append(' '));
    return (d.body && d.body.textContent) || '';
  },
  /* Sem caracteres invisíveis e sem a conversa antiga citada embaixo da resposta */
  limpo(t) {
    t = String(t || '').normalize('NFC').replace(/\r/g, '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad\u034f]/g, '').replace(/[\t\u00a0]/g, ' ');
    const corte = t.search(/^\s*Em .{5,120}\n?.{0,80} escreveu:\s*$/m); if (corte > 0) t = t.slice(0, corte);
    return t.split('\n').map(l => l.replace(/ +/g, ' ').trim()).filter((l, i, a) => !l.startsWith('>') && (l || a[i - 1])).join('\n').trim().slice(0, this.MAX_LER);
  },

  /* ---------- Datas ---------- */
  norm(s) { return String(s || '').split('').map(c => Capture.norm(c)[0] || ' ').join(''); },   // letra a letra: a posição continua a mesma do original
  MES: { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 },
  valida(y, m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() ? `${y}-${U.pad(m)}-${U.pad(d)}` : ''; },
  /* Todas as datas escritas numa linha (já em letras simples): [{ data, i, f }]. base = dia em que o e-mail chegou */
  datas(n, base) {
    const out = [], poe = (m, data) => { if (data && !out.some(o => m.index < o.f && m.index + m[0].length > o.i)) out.push({ data, i: m.index, f: m.index + m[0].length }); };
    const ano = (y, mo, d) => {
      if (y) return this.valida(+y < 100 ? 2000 + +y : +y, mo, d);
      const a = +base.slice(0, 4), k = this.valida(a, mo, d) || this.valida(a + 1, mo, d);
      return k && U.diffDays(k, base) > 60 ? this.valida(a + 1, mo, d) : k;   // "vence 05/01", num e-mail de dezembro, é o do ano que vem
    };
    for (const m of n.matchAll(/(?<![\d/.,-])(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) poe(m, this.valida(+m[1], +m[2], +m[3]));
    for (const m of n.matchAll(/(?<![\d/.,-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/])/g)) poe(m, ano(m[4], +m[3], +m[1]));
    for (const m of n.matchAll(/(?<![\d/.,-])(\d{1,2})\/(\d{1,2})(?![\d/])/g)) poe(m, ano('', +m[2], +m[1]));
    for (const m of n.matchAll(/(?<![\d/.,-])(\d{1,2})[ºo°]? ?(?:de |\/|-)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:eiro|ereiro|co|il|o|ho|osto|embro|ubro)?\b\.?(?:,? ?(?:de |\/|-)?(20\d{2}))?/g)) poe(m, ano(m[3], this.MES[m[2]], +m[1]));
    for (const m of n.matchAll(/\b(depois de amanha|amanha|hoje)\b/g)) poe(m, U.addDays(base, { hoje: 0, amanha: 1 }[m[1]] ?? 2));
    for (const m of n.matchAll(/\b(?:em|daqui a|dentro de) (?:ate )?(\d{1,2}) dias?( uteis| util)?\b/g)) { let k = base; if (m[2]) for (let i = 0; i < +m[1]; i++) { do k = U.addDays(k, 1); while ([0, 6].includes(U.weekday(k))); } else k = U.addDays(base, +m[1]); poe(m, k); }
    for (const m of n.matchAll(/\b(?:(?:n[ao]|ate(?: [ao])?|nest[ae]|ness[ae]|est[ae]|para|pra|proxim[ao]) )?(segunda|terca|quarta|quinta|sexta|sabado|domingo)(-feira| feira)?\b(?! via)/g)) {
      if (!m[2] && !/ /.test(m[0])) continue;   // "segunda" sozinha costuma ser número de ordem
      let k = U.addDays(base, 1); while (U.weekday(k) !== Capture.WD.indexOf(m[1])) k = U.addDays(k, 1); poe(m, k);
    }
    return out.sort((a, b) => a.i - b.i);
  },
  hora(n) { const m = /(?<![\d:/.,])([01]?\d|2[0-3])(?::([0-5]\d)(?::00)?(?![\d:])| ?h(?:rs?|s|oras?)?(?: ?([0-5]\d))?\b)/.exec(n); return m ? { hora: `${U.pad(+m[1])}:${m[2] || m[3] || '00'}`, i: m.index } : null; },
  /* A data mais perto de uma das palavras: na mesma linha ou, quando a palavra é um rótulo ("Vencimento"), numa das duas linhas seguintes */
  perto(ls, re, base, vale = () => true) {
    for (let i = 0; i < ls.length; i++) {
      const m = re.exec(ls[i].n); if (!m || !vale(ls[i].n)) continue;
      const aqui = this.datas(ls[i].n, base);
      if (aqui.length) { const p = m.index + m[0].length, d = aqui.slice().sort((a, b) => (a.f <= m.index ? 1000 : 0) + Math.abs(a.i - p) - (b.f <= m.index ? 1000 : 0) - Math.abs(b.i - p))[0]; return { data: d.data, linha: i, trecho: ls[i].o, n: ls[i].n }; }
      if (ls[i].n.length > 60) continue;
      for (let j = i + 1; j <= i + 2 && j < ls.length && ls[j].n.length <= 60; j++) { const d = this.datas(ls[j].n, base)[0]; if (d) return { data: d.data, linha: j, trecho: ls.slice(i, j + 1).map(l => l.o).join(' '), n: ls[j].n }; }
    }
    return null;
  },

  /* ---------- Convite (.ics) ---------- */
  convite(ics) {
    const l = String(ics).replace(/\r/g, '').replace(/\n[ \t]/g, '').split('\n'), ev = l.slice(l.indexOf('BEGIN:VEVENT') + 1, l.indexOf('END:VEVENT'));
    if (!l.includes('BEGIN:VEVENT')) return null;
    const campo = (x, nome) => { const s = x.find(y => y.startsWith(nome + ':') || y.startsWith(nome + ';')); if (!s) return null; const m = /^[^:"]*(?:"[^"]*"[^:"]*)*:/.exec(s); return m ? { par: m[0], v: s.slice(m[0].length) } : null; };
    const tx = c => c ? this.linha(c.v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')) : '';
    const quando = c => {
      const m = c && /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/.exec(c.v.trim()); if (!m) return null;
      if (!m[4]) return { data: `${m[1]}-${m[2]}-${m[3]}`, hora: '' };
      const parede = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), tz = (/TZID="?([^":;]+)/.exec(c.par) || [])[1]; let t = parede, certo = true;
      if (!m[6]) {   // horário no fuso do convite: descobre a diferença para o horário universal
        try { const f = new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
          for (let i = 0; i < 2; i++) { const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, +x.value])); t += parede - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
        } catch (e) { certo = false; t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime(); }
      }
      const d = new Date(t); return { data: U.key(d), hora: `${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`, t, certo };
    };
    const ini = quando(campo(ev, 'DTSTART')), fim = quando(campo(ev, 'DTEND')); if (!ini) return null;
    return { metodo: tx(campo(l, 'METHOD')).toUpperCase(), cancelado: /^CANCEL/.test(tx(campo(ev, 'STATUS')).toUpperCase()), uid: tx(campo(ev, 'UID')), titulo: tx(campo(ev, 'SUMMARY')), local: tx(campo(ev, 'LOCATION')).slice(0, 200), ...ini,
      dur: ini.t && fim && fim.t > ini.t ? Math.min(1440, Math.round((fim.t - ini.t) / 60000)) : 0, repete: !!campo(ev, 'RRULE') };
  },

  /* ---------- O que é ação ---------- */
  PROMO: /\b\d{1,2} ?% (?:off|de desconto)|\b(?:cupom|cupons|ofertas?|promocao|promocoes|promocional|black friday|frete gratis|cashback|ultimas (?:horas|unidades)|aproveite|imperdivel|liquidacao|sorteio|newsletter|compre (?:ja|agora)|assine (?:ja|agora))\b/,
  SENHA: /\bcodigo de (?:verificacao|seguranca|acesso|confirmacao)|\b(?:redefin|recuper|alter|troc)\w* (?:d?[ae] |sua |de )*senha|\bconfirme (?:o )?seu (?:e-?mail|endereco|cadastro)|\bnovo (?:login|acesso|dispositivo)|\balerta de seguranca/,
  CONTA: /\b(boleto|fatura|mensalidade|parcela|conta de (?:luz|agua|energia|gas|telefone|internet)|iptu|ipva|cobranca|aluguel|condominio|anuidade|licenciamento|das mei|guia de pagamento)\b/,
  VENCE: /\b(?:venc\w*|pag(?:ar|ue|amento|avel) ate|data limite|a pagar ate)\b/,
  PAGO: /\b(?:recebemos (?:o )?(?:seu )?pagamento|pagamento (?:foi )?(?:confirmado|recebido|aprovado|efetuado|realizado|agendado)|comprovante|recibo|debito automatico|fatura paga|foi pag[oa])\b/,
  PACOTE: /\b(?:entrega|encomenda|pedido|pacote|remessa|retirada)\b/,
  CHEGA: /\b(?:previs\w+|chega\w*|sera entregue|entrega (?:prevista|estimada|agendada|programada|ate|em|no dia)|receb(?:a|era) (?:em|ate|no|hoje|amanha)|retir(?:e|ar|ada))\b/,
  ENTREGUE: /\b(?:foi entregue|entrega realizada|pedido entregue|entregue (?:com sucesso|em|a)|ja foi retirad[oa])\b/,
  MARCADO: /\b(?:consulta|exame|agendamento|agendad[oa]|horario marcado|marcad[oa] para|reserva|check-?in|voo|embarque|visita|vistoria|reuniao|entrevista|audiencia|sessao|atendimento|videochamada|call)\b/,
  CONFIRMAR: /\bconfirm(?:e|ar|em) (?:a |o |sua |seu |se )*(?:presenca|participacao|recebimento|disponibilidade|horario|agendamento|consulta|visita|entrega|vai|pode|podera)|\baguard(?:o|amos) (?:a )?(?:sua )?confirmacao|\bprecis(?:o|amos) (?:da|de) (?:sua )?confirmacao|\bpode(?:ria)? confirmar\b/,
  PRAZO: /\b(?:prazo|data limite|expira\w*|vence\w*|encerra\w*|termina\w*|(?:respond|envi|entreg|mand|devolv|assin|preench|regulariz|renov)\w* (?:\S+ ){0,8}ate)\b/,
  PEDE: /\b(?:preciso|precisamos|poderia|pode me|podem|consegue|consegues|por favor|favor|nao esquec\w+|lembre|envie|mande|entregue|responda)\b/,

  /* { id, thread, … } → proposta, { cancela: uid } (convite cancelado) ou null (não é ação). marcado = a pessoa pôs o marcador FlowFire no e-mail */
  ler(m, { marcado = false } = {}) {
    const chegou = m.em ? U.key(new Date(m.em)) : U.today(), t = U.today(), robo = m.lista || /(?:no-?reply|nao-?responda|donotreply|mailer|newsletter|marketing|notific)/.test(m.de.end);
    const assunto = this.linha(m.assunto).replace(/^(?:(?:re|res|enc|fwd?|fw)\s*:\s*)+/i, '').replace(/^(?:\[[^\]]{1,30}\]\s*)+(?=\S)/, '').replace(/[\p{Extended_Pictographic}\ufe0f]/gu, '').replace(/\s+/g, ' ').trim();
    const nome = (s, max = 90) => { s = s || 'E-mail sem assunto'; s = s.length > max ? s.slice(0, max - 1).trim() + '…' : s; return s[0].toUpperCase() + s.slice(1); };
    const ass = this.norm(assunto), ls = [assunto, ...m.texto.split('\n').flatMap(l => l.split(/(?<=[.!?;])\s+(?=[\p{Lu}\d])/u))].map(o => o.trim()).filter(Boolean).map(o => ({ o, n: this.norm(o) }));
    const tudo = ls.map(l => l.n).join('\n'), cond = n => /\b(?:caso|se) (?:voce )?(?:ja|tenha)\b|\bdesconsidere\b/.test(n), diz = re => ls.some(l => re.test(l.n) && !cond(l.n));
    const item = (tipo, titulo, o = {}) => ({ tipo: 'tarefa', data: '', hora: '', duracao: 0, observacao: '', pergunta: '', ...o, especie: tipo, titulo: nome(titulo), trecho: this.linha(o.trecho || assunto || m.texto).slice(0, 240) });
    const fecha = i => i && ({ ...i, mail: { id: m.id, thread: m.thread, em: m.em, de: m.de, assunto: m.assunto.slice(0, 200), texto: m.texto.slice(0, this.MAX_GUARDA) } });
    const futuro = d => d && d.data >= t;

    // 1. Convite de verdade (arquivo de calendário). Resposta de quem foi convidado não é ação
    const c = m.ics && this.convite(m.ics);
    if (c) {
      if (c.metodo === 'CANCEL' || c.cancelado) return { cancela: c.uid };
      if (c.metodo === 'REPLY' || c.metodo === 'COUNTER' || !futuro(c)) return null;
      return fecha(item('convite', c.titulo || assunto, { tipo: 'compromisso', data: c.data, hora: c.hora, duracao: c.dur, uid: c.uid, observacao: c.local ? `Local: ${c.local}` : '', trecho: assunto,
        pergunta: [c.certo === false ? 'Não reconheci o fuso do convite: confira o horário.' : '', c.repete ? 'Este convite se repete: aqui entra só esta data.' : ''].filter(Boolean).join(' ') }));
    }
    const solto = () => marcado ? (() => { const d = this.perto(ls, /./, chegou); return fecha(item('marcado', assunto, { data: futuro(d) ? d.data : '', trecho: d && d.trecho, pergunta: futuro(d) ? '' : 'Não achei um dia neste e-mail.' })); })() : null;
    if (this.SENHA.test(ass) || (robo && this.PROMO.test(ass))) return solto();

    // 2. Conta a pagar
    const conta = this.CONTA.exec(ass) || this.CONTA.exec(tudo);
    if (conta && !diz(this.PAGO)) {
      const d = this.perto(ls, this.VENCE, chegou, n => !cond(n)), v = /r\$ ?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/.exec(tudo);
      const noAssunto = this.CONTA.test(ass);
      if ((d && d.data >= U.addDays(t, -30)) || (!d && noAssunto && (v || /\b(?:anexo|disponivel|chegou|segue)\b/.test(tudo)))) return fecha(item('conta', `Pagar ${conta[1] === 'das mei' ? 'DAS MEI' : /^ip/.test(conta[1]) ? conta[1].toUpperCase() : this.comAcento(ls, conta[1])}: ${m.de.nome}`, {
        data: d ? d.data : '', valor: v ? v[1] : '', observacao: v ? `Valor: R$ ${v[1]}` : '', trecho: d && d.trecho, pergunta: d ? '' : 'Não achei o vencimento no e-mail.' }));
    }
    const promo = robo && this.PROMO.test(tudo);

    // 3. Entrega ou retirada
    if (this.PACOTE.test(tudo) && !diz(this.ENTREGUE) && !promo) {
      const d = this.perto(ls, this.CHEGA, chegou), saiu = /\bsaiu para (?:a )?entrega\b/.test(tudo) && chegou === t, ret = d && /\bretir/.test(this.norm(d.trecho));
      if (futuro(d) || saiu) return fecha(item('entrega', `${ret ? 'Retirar pedido' : 'Receber entrega'}: ${m.de.nome}`, { data: saiu && !futuro(d) ? t : d.data, trecho: futuro(d) ? d.trecho : (ls.find(l => /saiu para/.test(l.n)) || {}).o }));
    }
    if (promo) return solto();

    // 4. Horário marcado (consulta, visita, reunião…): precisa do dia e da hora escritos juntos
    const pede = this.CONFIRMAR.test(tudo), firme = !m.lista || /\b(?:agendad|marcad|confirmad|sua (?:consulta|reserva|visita|entrevista)|seu (?:exame|voo|horario|agendamento|atendimento))/.test(tudo);
    if (this.MARCADO.test(tudo) && firme && !/\bcancelad[oa]\b/.test(ass)) {
      for (let i = 0; i < ls.length; i++) {
        const d = this.datas(ls[i].n, chegou).find(futuro); if (!d) continue;
        const h = this.hora(ls[i].n.slice(d.f)) || (ls[i + 1] && ls[i + 1].n.length <= 60 && this.hora(ls[i + 1].n)); if (!h) continue;
        const viz = ls.slice(Math.max(0, i - 2), i + 2).map(l => l.n).join('\n'); if (!this.MARCADO.test(viz) && !this.MARCADO.test(ass)) continue;
        if (/\bate(?: [ao]s?)?(?: dia)? ?$/.test(ls[i].n.slice(0, d.i))) continue;   // "até sexta às 18h" é prazo
        return fecha(item('horario', assunto, { tipo: 'compromisso', data: d.data, hora: h.hora, trecho: ls[i].o + (this.hora(ls[i].n.slice(d.f)) ? '' : ' ' + ls[i + 1].o), pergunta: pede ? 'O e-mail pede para você confirmar.' : '' }));
      }
    }
    // 5. Pedem uma confirmação
    if (pede && !m.lista) { const l = ls.find(x => this.CONFIRMAR.test(x.n)), d = this.datas(l.n, chegou).find(futuro); return fecha(item('confirmar', `Confirmar: ${assunto}`, { data: d ? d.data : '', trecho: l.o, pergunta: d ? '' : 'O e-mail não diz até quando.' })); }

    // 6. Prazo escrito, ou pedido de uma pessoa com dia
    let d = this.perto(ls, m.lista ? /\b(?:prazo|data limite|expira\w*|vence\w*)\b/ : this.PRAZO, chegou, n => !cond(n));
    if (!futuro(d) && !robo) { const l = ls.find(x => (this.PEDE.test(x.n) || /\bate (?:o |a )?(?:dia )?$/.test(x.n.slice(0, (this.datas(x.n, chegou)[0] || { i: 0 }).i))) && this.datas(x.n, chegou).some(futuro)); d = l ? { data: this.datas(l.n, chegou).find(futuro).data, trecho: l.o, n: l.n } : null; }
    if (futuro(d)) { const h = this.hora(d.n); return fecha(item('prazo', assunto, { data: d.data, trecho: d.trecho, observacao: h && h.hora !== '23:59' ? `Horário escrito no e-mail: ${h.hora}` : '' })); }
    return solto();
  },
  /* A palavra como está escrita no e-mail ("cobrança", não "cobranca") */
  comAcento(ls, p) { for (const l of ls) { const i = l.n.indexOf(p); if (i >= 0) return l.o.slice(i, i + p.length).toLowerCase(); } return p; },
};
