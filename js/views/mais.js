'use strict';
/* Tela "Mais" (issue #2, Fase 4): no celular, tudo o que não é do dia a dia fica atrás do último botão da barra de baixo.
   Ocupa o lugar do antigo menu ☰. No computador as mesmas telas ficam no menu lateral. */
Views.mais = {
  title: 'Mais', icon: 'more', nav: 'Mais',
  /* Uma frase por tela; com algo pendente, a frase conta o que é */
  sub: {
    imprevistos() { const n = App.badge('imprevistos'); return n ? U.plural(n, 'imprevisto aberto', 'imprevistos abertos') : 'O que saiu do previsto'; },
    gravacoes() { const n = Gravador.list().filter(g => g.status === 'pendente' && !Gravador.deFora(g)).length; return n ? U.plural(n, 'gravação esperando', 'gravações esperando') + ' para transcrever' : 'Reuniões, feedbacks, relatório do dia e áudios'; },
    config: () => 'Seu nome, aparência, conta, lembretes e dados',
    guia: () => 'Como usar cada parte do app',
  },
  render() {
    return `<nav class="mais-lista" aria-label="Mais telas">${MAIS.map(id => `<a class="mais-it" href="#${id}">${U.icon(Views[id].icon, 20)}<span><strong>${Views[id].nav}</strong><small>${this.sub[id]()}</small></span>${App.badgeHtml(id)}${U.icon('right', 16)}</a>`).join('')}</nav>
      <p class="mais-dados muted small" id="mais-dados">${App.statusHtml()}</p>`;
  },
};
