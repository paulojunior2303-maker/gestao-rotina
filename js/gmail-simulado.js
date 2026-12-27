'use strict';
/* SÓ NO SITE E NO APK DE TESTE (build.py --teste; o app oficial não leva este arquivo): uma caixa de e-mails inventados no lugar do Gmail.
   Responde no mesmo formato da API do Google; daí em diante o caminho é o mesmo (js/emails.js, js/gmail.js, revisão). Pula a internet, a permissão e a conta. */
const GmailSimulado = {
  KEY: 'ff-gmail-sim' + CANAL_SUF,
  st() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  set(o) { try { localStorage.setItem(this.KEY, JSON.stringify({ ...this.st(), ...o })); } catch (e) { /* sem armazenamento */ } },
  b64(t) { return btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_'); },
  /* Doze e-mails para começar: seis pedem ação, seis não. "Chegar mais um" traz os extras, na ordem */
  caixa() {
    const s = this.st(), hoje = s.dia || U.today(), d = n => { const [y, m, x] = U.addDays(hoje, n).split('-'); return `${x}/${m}/${y}`; }, z = n => U.addDays(hoje, n).replace(/-/g, '');
    const E = (id, de, assunto, texto, o = {}) => ({ id: 'sim' + id, thread: 'simt' + (o.conversa || id), de, assunto, texto, ...o });
    const base = [
      E(1, 'Luz Clara Energia <faturas@luzclara.exemplo>', 'Sua fatura chegou', `Olá!\nSua conta de luz já está disponível.\nVencimento\n${d(5)}\nValor: R$ 187,45\nCaso já tenha pago, desconsidere.`, { lista: 1 }),
      E(2, 'Carla Nunes <carla@cliente.exemplo>', 'Relatório da vistoria', `Bom dia,\nPode me enviar o relatório da vistoria até ${d(2)}?\nObrigada, Carla`),
      E(3, 'Loja Ferramenta Boa <pedidos@ferramentaboa.exemplo>', 'Seu pedido está a caminho', `Pedido 4471 enviado.\nPrevisão de entrega: ${d(3)}.`, { lista: 1 }),
      E(4, 'Clínica Bem Estar <agenda@bemestar.exemplo>', 'Consulta agendada', `Sua consulta está agendada para ${d(4)} às 14h30.\nPor favor, confirme sua presença respondendo este e-mail.`),
      E(5, 'Rafael Lima <rafael@parceiro.exemplo>', 'Convite: Alinhamento da obra', 'Rafael convidou você.', { ics: `BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nUID:sim-5@exemplo\r\nSUMMARY:Alinhamento da obra\r\nLOCATION:Sala 2\r\nDTSTART:${z(1)}T100000\r\nDTEND:${z(1)}T110000\r\nEND:VEVENT\r\nEND:VCALENDAR` }),
      E(6, 'Marina Prado <marina@fornecedor.exemplo>', 'Orçamento das câmeras', 'Oi! Segue o orçamento que você pediu.\nAguardo sua confirmação para separar o material.'),
      E(7, 'Super Ofertas <promo@superofertas.exemplo>', 'Só hoje: 40% OFF em tudo', `Aproveite! Cupom válido até ${d(1)}.`, { lista: 1 }),
      E(8, 'Banco Exemplo <aviso@banco.exemplo>', 'Pagamento confirmado', `Recebemos seu pagamento do boleto com vencimento em ${d(0)}. Obrigado.`),
      E(9, 'Conta Exemplo <no-reply@conta.exemplo>', 'Código de verificação', `Seu código é 482913. Ele expira hoje às 23h.`),
      E(10, 'Jornal do Setor <news@jornal.exemplo>', 'As notícias da semana', 'O mercado de segurança eletrônica cresceu. Leia a matéria completa no site.', { lista: 1 }),
      E(11, 'Loja Ferramenta Boa <pedidos@ferramentaboa.exemplo>', 'Pedido entregue', 'Seu pedido 4390 foi entregue. Avalie sua compra.', { lista: 1 }),
      E(12, 'Paula Dias <paula@equipe.exemplo>', 'Re: fotos da instalação', 'Recebi, ficou ótimo. Valeu!'),
    ];
    const mais = [
      E(13, 'Luz Clara Energia <faturas@luzclara.exemplo>', 'Lembrete: sua fatura vence em breve', `Vencimento: ${d(5)}. Valor: R$ 187,45.`, { lista: 1 }),   // a mesma conta: não repete
      E(14, 'Carla Nunes <carla@cliente.exemplo>', 'Re: Relatório da vistoria', `Pode mandar até ${d(6)}, sem pressa.`, { conversa: 2 }),   // mudou o dia na mesma conversa
      E(15, 'Condomínio Jardim <adm@jardim.exemplo>', 'Boleto do condomínio', `Segue o boleto. Vencimento em ${d(8)}. Valor R$ 640,00.`),
    ];
    return [...base, ...mais.slice(0, s.mais || 0)].map((m, n) => ({ ...m, em: Date.now() - (20 - n) * 60000 }));
  },
  mais: () => (GmailSimulado.st().mais || 0) < 3,
  msg(m) {
    const h = [['From', m.de], ['Subject', m.assunto], ...(m.lista ? [['List-Unsubscribe', '<mailto:sair@exemplo>']] : [])].map(([name, value]) => ({ name, value }));
    const parte = (mimeType, t) => ({ mimeType, filename: '', headers: [{ name: 'Content-Type', value: mimeType + '; charset="UTF-8"' }], body: { data: this.b64(t) } });
    return { id: m.id, threadId: m.thread, internalDate: String(m.em), payload: { mimeType: 'multipart/mixed', headers: h, body: {}, parts: [parte('text/plain', m.texto), ...(m.ics ? [parte('text/calendar', m.ics)] : [])] } };
  },
  async responder(path) {
    await new Promise(r => setTimeout(r, 15));
    const s = this.st(); if (s.semNet) throw Gmail.semNet();
    if (path === '/profile') return { emailAddress: 'exemplo@gmail.exemplo' };
    if (path.startsWith('/messages?')) return { messages: Gmail.fonte() === 'marcador' ? [{ id: 'sim12' }] : this.caixa().map(m => ({ id: m.id })) };
    return this.msg(this.caixa().find(m => path.startsWith(`/messages/${m.id}?`)));
  },
};
(() => {
  const api = Gmail.api, token = Gmail.getToken, apagar = Gmail.apagar;
  Gmail.api = function (p) { return this.info().sim ? GmailSimulado.responder(p) : api.call(this, p); };
  Gmail.getToken = async function (i) { if (!this.info().sim) return token.call(this, i); if (GmailSimulado.st().vencida && !i) throw this.needsAuth(); GmailSimulado.set({ vencida: false }); return 'simulado'; };
  Gmail.apagar = function () { GmailSimulado.set({ semNet: false, vencida: false }); apagar.call(this); };
  Gmail.simular = function () {
    const on = this.info().sim, s = GmailSimulado.st(), b = (a, t) => `<button class="btn sm" data-act="${a}">${t}</button>`;
    return `<div class="cx-sim"><p class="small"><strong>Simular o Gmail</strong> (só no teste, sem conta: e-mails inventados)</p><div class="row-actions wrap">${on
      ? `${GmailSimulado.mais() ? b('gmSimMais', 'Chegar mais um e-mail') : ''}${b('gmSimNet', s.semNet ? 'Voltar a internet' : 'Cortar a internet')}${b('gmSimVence', 'Vencer a autorização')}` : this.ligado() ? '<span class="muted small">Desligue o Gmail de verdade para simular.</span>' : b('gmSimLigar', 'Ligar com e-mails inventados')}</div></div>`;
  };
})();
Object.assign(Actions, {
  gmSimLigar() { GmailSimulado.set({ dia: U.today(), mais: 0, semNet: false, vencida: false }); Gmail.setInfo({ sim: true }); return Gmail.ligar(); },
  async gmSimMais() { GmailSimulado.set({ mais: (GmailSimulado.st().mais || 0) + 1 }); await Gmail.sync({ interactive: true }); App.render(); },
  async gmSimNet() { const v = !GmailSimulado.st().semNet; GmailSimulado.set({ semNet: v }); await Gmail.sync({ interactive: true }); App.render(); },
  async gmSimVence() { GmailSimulado.set({ vencida: true }); await Gmail.sync(); App.render(); UI.toast('Autorização vencida (simulado). Veja como fica em Hoje.'); },
});
