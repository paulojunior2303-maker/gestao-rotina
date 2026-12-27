# Gestão de Rotina — instruções para o Claude

App de gestão de rotina e cronograma para a liderança de uma equipe operacional de CFTV IP (Wi-bicam).
O usuário final não é desenvolvedor: responda em **português do Brasil**, explique em linguagem simples
e diga o que mudou e como testar no celular.

## Arquitetura
- **App web sem dependências** (HTML/CSS/JS puro, scripts clássicos, sem bundler). Ordem de carga em `index.html`.
- `js/store.js`: estado, persistência e regras de negócio (objeto `D`). `js/views/*.js`: uma tela por arquivo,
  registrada em `Views` e com ações em `Actions` (delegação por `data-act`, `data-change`, `data-input`, `data-submit`).
- Rotas por hash simples: `#agenda`, `#tarefas`… (nunca `#/rota?param`, porque o claude.ai só repassa `#nome`).
- Três formas de rodar o **mesmo código**:
  1. **Navegador / GitHub Pages**: dados no LocalStorage.
  2. **Link do claude.ai** (artifact `c2d9c2f5-b081-4b2d-92c5-21a2f8fcf587`, https://claude.ai/artifact/R4YADrS9NuVmyAunYDzqxA; o antigo `ae6f85e3…` ficou na conta anterior): `js/cloud.js` salva na conta (capability `db`),
     downloads via `downloads`. Impressão e `<a download>` são bloqueados nesse modo.
  3. **App Android** (`android-app/`, Capacitor): `js/native.js` (Filesystem/Share/App + plugin próprio `PrinterPlugin.java`).
- `python3 build.py` gera `dist/gestao-rotina.html` (arquivo único). É ele que vai para o APK e para o artifact.

## Regras do produto (não quebrar)
- **Nunca inventar dados.** Indicador sem lançamento = “sem dados” (`null`), nunca zero.
- Dados de demonstração sempre com `demo: true`, prefixo “[Exemplo]” e removíveis.
- Progresso/atrasos ignoram só o **Intervalo** (`D.isBreak`) e canceladas. “Horário fixo” só impede o deslocamento automático.
- Layout precisa caber em 393 px de largura (Redmi Note 12 do usuário), com o botão Salvar sempre visível.
- Mudou o formato do estado? Mantenha compatibilidade em `Store.migrate` e em `Cloud.split/join` (limite de 256 KB por documento).
- Interface simples: o usuário não quer um sistema que dê mais trabalho do que economiza.
- Indicadores de **O.S. foram removidos** a pedido do usuário (v1.2). Não reintroduzir. Dados antigos ficam em `LEGACY_METRICS`.
- **Identidade visual v2** (roxo intenso, violeta, lilás, grafite e preto): tema **escuro é o padrão**, claro e automático continuam em Configurações → Geral.
  Use sempre as variáveis de `:root` / `:root[data-theme="dark"]` em `css/styles.css` (`--primary`, `--accent`, `--lilac`, `--surface*`, …), nunca cores fixas.
  Tipografia: Geist (interface) e Bricolage Grotesque (títulos e números), em `fonts/` (OFL), embutidas no arquivo único pelo `build.py`.
  `tests/theme.test.js` verifica o contraste.
- **App enxuto (limpeza aprovada pelo usuário)**: telas Hoje (tela inicial), Tarefas (Lista | Mês), Gravações, Configurações e o histórico de Imprevistos.
  O código de jogo/Jornada/missões, equipes, indicadores, projetos, pessoas, checklists, revisão da semana, "Agora", abrir/fechar o dia, gráficos,
  relatórios Excel/PDF e tutorial foi **apagado**. Os dados dessas telas continuam no estado (`S.projects`, `S.indicators`, `S.missoes`, `S.equipes`,
  `S.checks`, `S.diario`…), em `Store.migrate` e nos `split/join` da nuvem, para não perder nada de quem já usava. Endereços antigos caem na tela mais próxima.
- **Abas sem repetição (pedido do usuário, depois de usar o 1.1.37; não voltar atrás)**: barra de baixo (`BOTTOM` em `app.js`) Hoje · Tarefas · **+** · Gravações. Configurações abre pela **engrenagem do topo** (`.cfg-btn`; no computador, pelo menu). Gravações fica na barra (condição do usuário).
  **Cada aba tem um trabalho só e nada aparece em duas** (`tests/navegacao.test.js` confere com dados de todo tipo):
  - **Hoje** (`dashboard`) executa o dia **numa lista só** (auditoria de praticidade; não voltar a separar em cartões): `Views.dashboard.dia()` junta tarefas, compromissos, Google e rotina, uma vez cada:
    `atr` (faixa vermelha no topo), `hora` (por horário; em execução sem horário fica na altura de agora), `sem` ("Sem horário", rápidas juntas no fim) e `foi` (recolhido no fim: concluídas e o que já passou).
    Agora e Próxima (`.agora`/`.prox`) e "foco" (`Tasks.foco`) são **marcas no próprio lugar**, nunca cartão à parte. `Tasks.deHoje(x)` = aberta e de hoje, atrasada ou em execução.
    O resumo do topo (`.in-resumo`, "8 hoje · 1 atrasada") conta **exatamente as linhas da tela** (menos o intervalo); qualquer texto novo tem de sair de `dia()`, para não contradizer a lista.
    **Lista | Horários** (`App.ui.hjTl`) são dois modos da mesma lista; Horários (`Agenda.linhaTempo(k, { dia })`) dá o tamanho do tempo, os vãos livres, Fazer intervalo e Ajustar horários.
    Mais de 2 atividades da rotina que já passaram viram uma linha (`hjVelhas`). Testes: `tests/hoje.test.js`, `tests/contadores.test.js`.
  - **Tarefas** organiza o resto. **Lista**: Caixa de entrada (sem data), Amanhã, Próximos 7 dias (os dois com as repetidas **previstas**), Mais adiante, Concluídas (de outros dias), Arquivadas; sem seção de hoje, só a linha de texto `.tk-conta` ("Fora da conta: 7 de hoje… e 2 previstas"), **sem botão** que repita a aba Hoje.
    A busca acha todas. **Mês** (`Cal`, abre em amanhã): lista do dia escolhido + "Rotina do dia" (`App.ui.mesRot`). O dia de hoje no Mês só tem o atalho para Hoje.
  - **Gravações** a um toque, **só arquivo e fila** (auditoria; condição do usuário: continua na barra): situação, detalhe, tentar de novo, excluir. **Nenhum botão de gravar ali**: capturar tem uma porta só, o "+".
    Imprevistos abertos (e o em andamento) ficam no quadro vermelho de Hoje; o histórico (`#imprevistos`) abre no fim de Hoje, com Hoje aceso, já nos **encerrados** (os abertos viram uma linha que leva a Hoje).
  - A **Agenda não é mais tela**: `#agenda`/`#semanal`/`#mensal` e os widgets abrem Hoje em Horários. Para abrir um dia, use sempre `Agenda.abrir(k)` (hoje → Hoje; outro dia → Tarefas → Mês).
  - Selo só no botão Hoje, e só quando a pessoa está em **outra** tela (`App.badge`: atrasadas + imprevistos abertos). Trocar de aba não tem animação (parecia lentidão). O "+" é o próprio `#fab`, no terceiro lugar da barra (`.bn-vao`). No computador, tudo no menu lateral; Tarefas em três colunas.
- **Configurações num lugar só (auditoria; não voltar atrás)**: as telas Mais e Guia de uso acabaram (`#mais` e `#guia` abrem Configurações). Uma lista de linhas **todas recolhidas** (`dob`), cada uma com o estado atual,
  que abrem no lugar (`cfgAbre`, `App.ui.cfgOpen`; não redesenha a tela): **Geral** (nome, tema, empresa), **Cópia de segurança** (`#cfg-dados`), **Lembretes**, **Google Calendar**, **Gmail**, **Captura pelo WhatsApp (Dito)**; depois "Outros ajustes" (IA, Jornada, Rotina, Categorias, Prioridades, Equipe) e **Como funciona**.
  - Cópia de segurança é uma decisão só: **Automática**, na conta Google (Conta FlowFire, `#cfg-conta`), ou **Manual** (`#cfg-manual`: arquivo e Drive, `#cfg-drive`). Mais "Voltar atrás" (cópias do aparelho), código em texto, exemplos e apagar tudo.
  - `cfgJump({ id })` abre a linha certa e vai até a parte (conta e drive moram em `dados`). Caminhos escritos na tela: "Configurações → Leitura por IA (Gemini)", sem citar "Outros ajustes".
  - **Como funciona** (`Guide.html`): uma página curta (até 10 itens). Mudou um gesto ou nome? Atualizar ali. O resto do ensino é a frase das telas vazias (`H.vazio`). Testes: `tests/ajustes.test.js`.
- **Um vocabulário só (auditoria)**: Capturar; **Caixa de entrada** (nunca "Sem data" nem "A organizar") para o que não tem dia; Começar/Pausar; **Adiar** (nunca "Reagendar"); **Fazer intervalo** (era "Intervalo agora");
  **Ajustar horários** (era "Reorganizar o dia"; `Replan`); Lista | Horários (era "Linha do tempo"). `tests/ajustes.test.js` procura os nomes antigos nas telas.
- **Botão flutuante "+"** (`#fab`, `FAB` em `app.js`): cada view declara `fab` (objeto ou função `{ act, label, data }`). Hoje e Tarefas usam `quickAdd` → `Capture.open`;
  Imprevistos usa `capture` com `type: 'imprevisto'`.
- **"+" = folha "Capturar", uma porta só (auditoria de praticidade, aprovada pelo usuário; não voltar atrás)**: `Capture.open` tem o campo de texto, **Falar** e **Anexar** ao lado e a pilha (`Pacote.pilha`: áudios gravados ali, arquivos e textos, na ordem; tirar, mover, desfazer).
  Princípio dele: "quanto mais opções conseguirmos unificar e otimizar, melhor"; ele não decide a porta antes de saber o que tem na mão. **Não** criar tela separada para falar, montar pacote ou escolher o tipo, nem pôr de volta no "+" dia, horário, prioridade, duração, quem faz ou observação (só o chip **Repetir**).
  - **Um texto curto** (`!Capture.longo`): Enter salva na hora, com a prévia `.cap-lido`. `Capture.destino(texto, k)`: data do texto > dia escolhido no Mês (`k`) > hoje, quando há horário ou repetição > Caixa de entrada. Só o texto é obrigatório.
  - **`Capture.tipo`** separa sozinho (reunião/compromisso com dia, "perdi 30min" = imprevisto resolvido, "Feedback com Fulano: …"). Na dúvida é tarefa. A prévia diz o tipo e tem "Salvar como tarefa"; depois, muda no campo **Tipo** da edição (`Capture.trocarTipo`).
  - **Pilha, áudio ou texto comprido**: o botão vira **"Entender e organizar"** → uma gravação só (`Gravador.importarPedido`) → leitura e revisão em `Voz.janela`, na mesma hora. Durante a fala o botão já encerra e manda.
  - Áudio gravado na folha fica com `g.pilha` (não é lido nem listado) até mandar; app fechado no meio → `recuperar` solta. **Fechar a folha com algo guarda em Gravações** e lê, sem perguntar (nada entra sem revisão).
  - Compartilhar do Android cai na pilha (`Capture.receber`), somando na folha aberta. Sem chave ou sem internet: um aviso só, no topo (`IA.aviso`); "Configurar agora" guarda o que foi escrito (`guardarRascunho`) ou empilhado.
  - O botão **Imprevisto** de Hoje abre a mesma folha no modo imprevisto, como antes.
- **Avisos finos (auditoria; não voltar atrás)** (`UI.toast(msg, tipo, ação)`): uma faixa de até 2 linhas **no topo, por cima da barra do título**, some em ~3 s (só texto com mais de 90 letras, como o do imprevisto, fica 7 s).
  Nunca cobre botão da lista, a barra de baixo ou o "+"; só o botão do aviso recebe toque. Mostra "Desfazer"; o nome inteiro (`label: 'Desfazer conclusão'`) fica no `aria-label`. **Sem botões extras**: `Capture.aviso` é igual para toda tarefa criada
  (onde foi parar + Desfazer); mudar o dia é na própria linha. Se bate com a rotina, o texto diz, e Ajustar horários fica em Horários. Testes: `tests/avisos.test.js`, `tests/captura.test.js`.
- **Tarefa e agenda são uma coisa só (pedido do usuário, v1.1.23)**: no "+" a **Tarefa** é o padrão; o antigo "Na agenda" virou
  tarefa com `dueDate` + `dueTime` + `dur` (minutos, opcional; `Cal.fimTarefa`). Não criar bloco em `S.days` a partir do "+" nem do relatório/áudio (`Gravador.aplicar`
  e `IA.itensNorm` convertem `tipo: 'agenda'` em tarefa). `Cal.itemsOn(hoje)` também traz as tarefas **atrasadas** (`semData: 'atrasada'`). As **sem data** nunca entram no dia
  (pedido do usuário: poluíam): ficam só na Caixa de entrada. "Fazer intervalo" (flexível) fica no topo da linha do tempo (`.ag-btns`).
  Blocos da rotina (`S.days`) continuam: vêm da rotina padrão e o `Actions.agNew` segue existindo (formulário completo), mas sem botão no "+".
- **Dia e horário são opcionais na tarefa** (issue #2, Fase 1; antes eram obrigatórios, e isso fez o usuário parar de anotar): sem dia, a tarefa fica na Caixa de entrada.
  No `Tasks.form`, abrir uma tarefa sem data não inventa um dia; apagar o dia tira o horário, e pôr horário sem dia marca hoje (tudo à vista). Com dia, "Mais detalhes" mostra os horários livres (`.tk-livres`):
  `Agenda.livres(dia, dur)` sugere até 6 (livres de tarefas, compromissos, intervalo e horário fixo; primeiro os sem rotina, depois os que caem sobre uma atividade da rotina, marcados com "•").
  Tarefa com horário e sem duração ganha 30 min.
- **Formulários enxutos (pedido do usuário)**: Imprevisto no "+" (`Capture`): tempo agora, Quem resolve, Prioridade (`#cap-oprio`) e Observação (`#cap-obs`).
  `Occ.form` (Registrar/Editar imprevisto) também é uma tela só, dois campos por linha, sem status (botões Iniciar/Resolver/Reabrir do cartão).
  `Tasks.form` (Editar tarefa, auditoria): à vista só título, **Quando** (dia e horário num campo só, `.tk-quando`) e Prioridade. Em **"Mais detalhes"** (recolhido, com uma linha do que já tem, `Tasks.detalhes`): Duração, Lembrete, horários livres,
  Repetir, Categoria (a única classificação do app; não existe Etiqueta), Quem faz, Tipo, Observação e "De onde saiu". Tem "Começar"; Excluir fica no ⋯. Sem status nem data de início. `description` + `notes` antigas viram um campo só.
  **Lembrete por tarefa** (`x.lembrete`: vazio = padrão das Configurações, minutos antes, ou `nao`; `Reminders.list`): só toca com dia e horário, e o formulário diz isso.
- **Anotação rápida** (`js/captura.js`, `Capture`): um campo de texto único.
  `Capture.parse` lê, sem internet, data/horário/duração/nome da equipe. Número de ordem não é dia (`Capture.diaSemana`: "segunda via", "quarta câmera"). Imprevisto com tempo
  (`Capture.encaixarAgora`) entra na agenda **agora** e empurra o resto (a atividade em andamento continua depois), com "Desfazer". Testes: `tests/captura.test.js`.
- **Recursos do dia a dia que ficaram**: `js/replan.js` (`Replan`, "Ajustar horários" em Hoje → Horários; `Replan.fromNow` adianta a agenda quando um imprevisto
  termina antes); tarefas que se repetem (`task.repeat` diaria|semanal|quinzenal|mensal, `repeatDay`; `Tasks.setStatus` cria a próxima e a apaga ao reabrir);
  `UI.form` com campos `more: true` em "Mais opções" (`moreOpen`). Testes: `tests/recursos.test.js`.
- **Relatório do dia por voz** (`tipo: 'relatorio'` na gravação; falado no "+", a IA reconhece): `IA.relatorio` recebe a transcrição
  e o contexto do dia (`Gravador.contextoDia`) e devolve o relatório pronto (WhatsApp/copiar) + `g.itens` (tarefa | imprevisto | compromisso | agenda, com data,
  hora, duração, responsável e situação feito|pendente|futuro). Os itens passam pela revisão (`Pacote`); o já feito não entra no "Aprovar tudo", exceto imprevisto. Testes em `tests/enxuto.test.js` [7].
- **Sem chave da IA**: além do aviso da folha, em Gravações o estado é honesto (`Views.gravacoes.chip`/`tentar`): "Esperando a chave da IA" com "Configurar a chave"; "Tentar agora" só quando dá para tentar. Na interface a seção se chama **"Leitura por IA (Gemini)"**.
- **Áudio ou texto = pacote em contexto** (`js/pacote.js`, `Pacote`; pedido do usuário; `tipo: 'audio'`, `g.de`, `origem` audio|texto|misto|voz): a pilha do "+" junta vários áudios e textos **na ordem**
  (setas; nome do WhatsApp dá ordem e dia do envio, `doNome`/`dias`; input sem `accept`; `ehAudio`/`mimeDe`; até ~19 MB cada). `Gravador.importarPedido({ pecas })` guarda cada um como parte (`quando` = dia do envio).
  `IA.recado({ conversa })` lê as fontes numeradas como **uma conversa só** (correção vence, espalhado junta, repetido funde). `Pacote.conferir` confere no aparelho: dia/hora que ninguém disse **sai**, trecho que não existe
  some, contradição vira pergunta. **Nunca** voltar com dia padrão (antes caía no próximo dia útil): sem dia vai para a Caixa de entrada.
  **Nada entra no app sem revisão** (`Pacote.revisaoHtml`; também no relatório e nos combinados de reunião, `dosCombinados`): aprovar tudo ou um por um, editar, descartar, "Desfazer pacote" (`desfazer`, inclui próximas
  ocorrências). O que foi criado leva `audioId`/`audioItem`; "De onde saiu" (`origemHtml`/`montarOrigem`) mostra trecho e player. Testes: `tests/pacote.test.js` (IA simulada: não mede a qualidade da IA real).
  **Compartilhar do Android** (WhatsApp → Compartilhar → FlowFire, um ou vários áudios e/ou texto): `CompartilharPlugin.java` (intent-filters SEND/SEND_MULTIPLE `*/*` no
  `AndroidManifest.xml`, porque o WhatsApp manda .opus com tipo desconhecido) lê os arquivos e manda em base64 no evento `recebido` (retido até o app ouvir; reserva `pendentes()`);
  `Gravador.ouvirCompartilhar/compartilhado` põe tudo na pilha do "+". Só funciona no APK (testado com build local `assembleDebug`).
- **Pedido falado** (`js/voz.js`, `Voz`): a janela de espera e revisão, e as regras de quem fala para o próprio app (`g.voz`): IA falhou na leitura, `Voz.local` usa o leitor do "+"; só horário dito = hoje (já passou = amanhã), sempre escrito na prévia.
  Na pilha mista, a parte gravada pela pessoa vai marcada (`p.meu`) para a IA não achar que é recado de outro. Já resolvidos ficam recolhidos em Gravações (`.gv-vozes`). Testes: `tests/voz.test.js`.
- **Nome de quem usa o app** (`settings.usuario`; cartão "Como você se chama?" no fim de Hoje enquanto estiver vazio e Configurações → Geral): vai na saudação e em `IA.system`
  (quem fala na primeira pessoa nas gravações é essa pessoa). No relatório do dia, item do próprio usuário fica com `responsavel` vazio (agenda/tarefa dele); de outra pessoa, com o nome dela.
- **Captura pelo WhatsApp via Dito** (`js/externa.js`, `Externa`; contrato em `docs/captura-externa.md`, exemplo em `exemplos/`): a pessoa manda ao Dito e ele devolve um **link** (`#capturar&t=…&id=…&em=…` no site,
  `flowfire://capturar?…` no app) ou um **arquivo** JSON (`"flowfire": "captura"`, com texto, áudio e foto em base64), aberto por Anexar ou Compartilhar.
  **Abrir nunca grava** (qualquer um monta um link): `Capture.externa` só preenche a folha do "+" (um texto) ou a pilha (o resto); quem salva é a pessoa. Não afrouxar.
  `veio` = `{ via, id, em, texto }` na tarefa/compromisso/imprevisto/feedback e na gravação: selo "via Dito", origem com o texto original (`Pacote.origemHtml`) e trava de repetida pelo `id` (`Externa.achar`).
  "Amanhã" conta do dia do envio (`Externa.ref` → `Capture.ler(…, ref)`). Tudo é lido como fala da própria pessoa (`meu`, `proprio` em `IA.recado`).
  Interruptor `settings.capturaExterna` (sem valor = ligada; Configurações → Captura pelo WhatsApp (Dito)). Sem API paga e sem servidor. Testes: `tests/externa.test.js`.
- **Caixa postal do Dito no Firebase** (`js/caixa.js`, `Caixa`; decisão do usuário em 26/12/2026; contrato em `docs/captura-externa.md`, remetente em `exemplos/mandar-caixa.mjs`): o Dito deixa a captura (mesmo JSON do arquivo, em pedaços)
  em `canais/{canal}/caixas/{caixa}/mensagens/{id}.{n}` por REST, sem login, com uma chave longa; o app recolhe ao abrir e enquanto aberto (não com o app fechado). Só Firestore, plano grátis: Storage e Functions exigem o plano pago. **Não afrouxar**:
  - `firestore.rules` parte 3: quem tem a chave só **cria**, com a caixa ligada; só o dono lê e apaga. As regras são publicadas pelo usuário no console do Firebase, nunca por aqui.
  - A **chave** nunca entra em `S` (iria para o backup), no LocalStorage, na tela, num link ou no repositório; só em `Caixa.cx`, na memória, e em "Copiar os dados para o Dito".
  - Ordem do `recolher`: reservar (transação, um aparelho só) → guardar no aparelho → apagar da nuvem. Gravação `cx-<id>`; o mesmo `id` não volta, nem depois de excluído (`jaVeio`).
  - **Nada entra calado**: vira gravação com itens para aprovar (texto curto é lido sem IA, `Caixa.lerSimples`), com uma linha em Hoje (`Caixa.linhaHoje`) enquanto houver o que revisar. Defeituosa não é apagada sozinha.
  - Desligar (`cxOn`) recusa novas e segura as pendentes; sem internet vale na hora neste aparelho (`ff-caixa-quer`) e sobe depois. `Caixa.simular` só existe no teste.
  Testes: `tests/caixa.test.js` (nuvem simulada) e `tests/regras/caixa.test.mjs` (regras e biblioteca reais, à parte do `run.sh`).
- **Foto na pilha** (`Gravador.ehFoto`, parte com `foto: true`, `IA.lerFoto`): Anexar, Compartilhar e a captura do Dito aceitam foto; fica guardada com os áudios e a IA copia o que está escrito nela.
- **Reunião, feedback e relatório entram pelo "+" → Falar, sem escolher tipo** (`IA.recado` com `voz` devolve `natureza` e `pessoa`; só vale para uma gravação falada sozinha, nunca para pilha, áudio recebido, `g.decidido` ou item já aprovado).
  `Voz.entender` → `Gravador.resumir` troca `g.tipo` e refaz pelo caminho certo (ata/feedback/relatório). O tipo deduzido fica com `g.palpite`: `vincular` **não registra** reunião nem feedback até a pessoa confirmar
  ("Lido como… Está certo / Mudar", `Gravador.tipoHtml`/`confirmar`; aprovar um item também confirma). `Gravador.descrever` ("Tipo e detalhes") troca entre os quatro tipos. `Gravador.pedido(g)` = falado e ainda lido como pedido.
  Gravação longa: "Continuar gravando e usar o app" na folha (`Pacote.pilha.soltar`) fecha a folha e segue na barra vermelha. Se a IA falhar numa conversa longa, espera e tenta de novo (o leitor simples só serve para frase curta).
- **Gravador**: as cópias "enxuto" e "essencial" acabaram (Fase 5; ver "Um caminho só para os dados").
  **Gravador** (`js/gravador.js`, `Gravador` + `AudioDB` + `Views.gravacoes`): um toque grava; pedaços a cada 5 s no IndexedDB (`pedacos`), parte de 10 min (`partes`)
  transcrita assim que fecha (`IA.transcribe`, texto em `textos`); sem internet/chave fica `pendente` e tenta de novo (evento `online`, abrir o app, a cada 10 s/1 min);
  app fechado no meio → `Gravador.recuperar()`; no fim `IA.ata`/`IA.feedback` e `Gravador.vincular` cria a reunião (`S.events`, `gravacaoId`) ou o feedback.
  `S.gravacoes` (nuvem em `gv-AAAA-MM`); áudio e transcrição completa ficam só no aparelho até a pessoa apagar. Testes: `tests/enxuto.test.js` (microfone falso, partes de 3 s).
  **Só o aparelho que tem o áudio mexe na gravação (não afrouxar)**: a lista sincroniza, o áudio não. `g.dev` (= `Fire.dev`) ou `AudioDB.ids` dizem de quem é; `Gravador.deFora(g)` = está em outro aparelho:
  aqui não transcreve, não resume, não recupera nem marca `perdida`, e a tela explica. `Gravador.reaver` conserta as que versões antigas deram como perdidas; `Gravador.religar` (em `Store.replace`)
  mantém a gravação em andamento ligada à lista quando chegam dados de outro aparelho. Testes: `tests/gravacao-aparelhos.test.js`.
- **Agenda** (`js/views/agenda.js`, objeto `Agenda`): linha do tempo do dia e ações da rotina (`agEdit`, `agStatus`, `agBreak`…). `Agenda.day()` = dia em que essas ações mexem (o escolhido no Mês; nas outras telas, hoje).
  O planejamento semanal/mensal (foco, checklist, metas das 4 semanas) foi retirado da interface a pedido do usuário; `S.weekly`/`S.monthly` continuam guardados.
- **Relógio do expediente**: saiu da Agenda na rodada de correções da simulação (repetia a semana e a linha do tempo). `js/relogio.js` ficou só com as contas (`Relogio.exp`, `itens`, `falta`), usadas em Hoje
  (quanto falta) e no widget do Android, que é quem desenha. As cores `--clk-*` do CSS continuam por causa do widget. A régua do dia (`H.dayRail`) também saiu.
- **Calendário** (`js/calendar.js`, `Cal`) fica em Tarefas → Mês, só o mês inteiro: **pontinhos até 3 itens e o número a partir de 4** (sem rótulos cortados nem legenda; vermelho = atrasada ou imprevisto).
  Testes: `tests/agenda-mes.test.js`; arrastar para trocar de mês, "Hoje". Reuniões têm cor própria (`--t-reuniao`). Gravações não entram: ficam só em Gravações.
- **Intervalo de almoço**: `settings.breakMode` = flexivel (padrão; "Fazer intervalo" em Horários, empurra o resto) | fixo (bloco da rotina) | nenhum.
- **Tarefas**: botões na linha (círculo conclui/reabre à esquerda; Pausar ou Retomar à direita; **▶ Começar só em Hoje**, na de agora, na próxima e nas em foco, `Tasks.iniciar(x, ini)`; nas outras, ⋯ ou o detalhe); não há seletor de status na lista.
  **Só duas fileiras de controle** (auditoria; não voltar atrás): Lista | Mês + busca (`.tk-topo`; buscar no Mês leva à Lista) e Abertas · Concluídas · Arquivadas + botão de filtro (`.tk-fila`).
  `Tasks.filtros()` é uma folha: Ordem (Por dia | Por prioridade), Categoria, Prioridade e, recolhido em "Mais filtros", Quando/De/Até. Fechou, sumiu; o que está valendo fica escrito em `.tk-valendo`.
- **Revisão de design (v1.1.22, aprovada pelo usuário)**: semana do calendário começa no **domingo** (`Cal.inicioSemana`; `U.weekStart` continua segunda para dados antigos);
  gravação com cor própria (`--t-gravacao`, verde-azulado) e gravação pronta/reunião registrada **sem risco** (`Cal.feito` → `ok`); "+" discreto (superfície, ícone roxo,
  sem brilho) que, no computador, sai da frente ao rolar para baixo (`body.fab-off`; no celular ele fica na barra); toques de 44 px no celular; tema **"Sol forte"** (`settings.theme = 'sol'` → tema claro +
  `data-contraste="alto"`); saudação por hora (`Views.dashboard.saudacao`: bom dia 5h–11h59, boa tarde 12h–17h59, boa noite 18h–4h59).
  O usuário tinha recusado trocar o Início por um resumo "agora/próximo"; em 25/12/2026 decidiu pela tela Hoje (issue #2). **Recusou** os conceitos visuais novos (letreiro, painel de embarque, placa de obra): manter a identidade v2.
  Testes: `tests/visual.test.js`.
- **Design v3 (6 sugestões, no teste; bloco "Design v3" no fim de `css/styles.css`)**: (1) Tarefas como lista de papel: linha fina, círculo `.tk-ck` para concluir
  (`tkSet`), grupos por quando (`.tk-grp`: em Tarefas: caixa de entrada, amanhã, próximos 7 dias, mais adiante), prioridade só alta/urgente em palavra (`.tk-prio`, na linha de baixo do título), abas sublinhadas
  (`.tk-abas`, ainda `.stat-chip`); **sem travas** (issue #2, Fase 3, pedido do usuário; **não** pôr de volta):
  o círculo (`Tasks.botao`) **conclui com um toque, mesmo sem começar**, e reabre a concluída/cancelada; sempre com "Desfazer" (`Tasks.mudar` → `{ prox, desfazer }`).
  ▶ é opcional (`Tasks.iniciar`: `.tk-ini` ▶, `.tk-pausa` Pausar, `.tk-retoma` **Retomar**), na outra ponta da linha. Pode haver **várias tarefas em execução** e **imprevisto aberto não impede nada**: ao começar, só o aviso curto (`Tasks.avisoComecar`).
  `task.pausada` (marca posta/tirada só em `Tasks.setStatus`; por isso **nunca** trocar `status` de tarefa direto) faz a lista mostrar "pausada" + "Retomar"; pausada não é recolhida nas de prioridade baixa.
  **Estados** (`Tasks.estado`, igual em todas as telas): em execução = ▶ no círculo (✓ é só de concluída; o toque conclui do mesmo jeito) e "em execução há 12 min"; pausada = sempre escrito "pausada · 12 min feitos", inclusive no cartão Próxima.
  O tempo é **de cada tarefa** (`x.iniciada` + `x.tempo` em ms, postos só em `Tasks.setStatus`; `Tasks.foto` para o Desfazer). **Não somar entre tarefas**: as simultâneas dobrariam. Sem `iniciada`, não inventar. Testes: `tests/estados.test.js`.
  **Adiar é o único verbo** (auditoria; "Reagendar" saiu): deslizar a linha com dia para a **esquerda** adia 1 dia (`tkAdiar1`; a atrasada vai para amanhã); ⋯ → "Adiar para…" (`Tasks.adiar`) só tem opções **depois** do dia e horário em que a tarefa está
  (`Tasks.baseAdiar`), sempre com dia e data; para antecipar, Editar. Repetida adiada guarda `x.serie` (o dia da vez) para as próximas não saírem do ritmo. **Arquivar e Prioridade estão sempre no ⋯.**
  **Prioridade no cartão**: segurar o dedo na linha (`[data-segura]`, 500 ms) abre as quatro (`Tasks.prioridade`). Testes: `tests/adiar.test.js`. **Pausar à vista** (`tkPausar`): botão "⏸ Pausar" na tarefa em execução;
  um toque pausa e o aviso oferece "Adiar". **Não há mais "Cancelar"** na interface (pedido do usuário: a tarefa nunca some); as canceladas antigas ficam em "Todas" e reabrem pelo botão. Calendário e Agenda usam os mesmos
  botões (`Cal.check` → `Tasks.iniciar` + `Tasks.botao`). Avisos do Android: `TAREFA` tem "Concluir" (`feito`, conclui direto; na que se repete, só a ocorrência atual), "Começar" (`comecar`) e "Parar de avisar"
  (`ciente`: silêncio definitivo daquele dia e horário, não é soneca; adiou, volta a avisar); `TAREFA_RUN` (em execução) tem "Concluir" e "Parar de avisar".
  **Tarefa em execução destacada** (`.task.andamento`, `.calx-it.run`, `.blk-it.run`; `run` em `Cal.itemsOn`): fundo roxo, faixa à esquerda, "em execução" com ponto pulsando (`.run-dot`)
  também na lista de Hoje e no Mês. **Tarefa esperando começar** (pedido do usuário): cartão discreto no mesmo estilo
  (`.task.pendente`: superfície, borda, faixa à esquerda na cor da prioridade via `--fx`/classe `p-<prioridade>`, atrasada com fundo avermelhado). (2) Topo da tela inicial: ver "abas Hoje | Mês". Calendário sem caixinhas. (3) Roxo só onde importa: lista do dia em grafite, `.calx-agora` (atividade da
  rotina em andamento) em destaque, vermelho só no atrasado; `Cal.check` usa o mesmo círculo. (4) Agenda proporcional: `min-height` de 1 px/min (54–220 px), tempo livre
  `.ag-livre`, linha da hora atual `.ag-agora`, itens sem horário no grupo `.ag-semhora`, tarefa com horário tracejada; concluir a rotina também é círculo. (5) Computador:
  abertas em três colunas (`.tk-cols`: Caixa de entrada · Próximos dias · Mais adiante; refaz ao cruzar 901 px). (6) Telas vazias com a voz do app (`H.vazio`): Tarefas, Imprevistos, Gravações, Agenda.
- **Nome do app: FlowFire** (tudo junto, na fonte arredondada Quicksand no menu), ícone em `icon.svg` (só as duas labaredas roxas da logo original, em vetor; o arco e a estrela foram retirados a pedido do usuário) e PNGs do Android em `res/mipmap-*` e `splash.png`.
  **Não renomear**: a pasta do Drive (`Drive.FOLDER = 'Gestão de Rotina'`, senão a sincronização perde o arquivo), a chave do LocalStorage, o pacote Android e o arquivo `GestaoRotina.apk` (o aviso de atualização das versões instaladas procura esse nome).
- **Conta FlowFire / Firebase** (`js/fire.js`, `Fire`): login com Google (web: popup; Android: `GooglePlugin.autorizar` com escopos openid/email/profile → `signInWithCredential` com o access token) e sincronização ao vivo no Firestore em `canais/{oficial|teste}/usuarios/{uid}/docs/{id}` (JSON como texto em `v`; documentos por mês para agenda, reuniões, feedbacks e indicadores). SDK carregado sob demanda do gstatic. Regras em `firestore.rules` (cada um só os próprios documentos). Testes usam `window.__fireFake` (`tests/fire.test.js`). Projeto Firebase `gestao-de-rotina-514301` (o mesmo do Drive). As **equipes** na nuvem foram retiradas do app (as regras de `equipes` continuam em `firestore.rules`, sem uso).
- **Um caminho só para os dados (issue #2, Fase 5)**: a **Conta FlowFire** é a única sincronização; o aparelho guarda primeiro e sobe depois.
  - **Situação** (`App.situacao`): com tudo certo aparece só em Configurações → Cópia de segurança (`#cfg-dados-st`); no topo (`#sync-st`) e no rodapé do menu, **só quando há algo a saber** (`App.alerta`: não salvou, sem conexão, entrar de novo). Só diz "Salvo" quando a nuvem confirmou (`Fire.pendente`). O relógio do topo saiu.
  - **Um app só**: não criar outra cópia/canal. O site de teste é o mesmo código com sufixo `:teste` (`CANAL_SUF`). `/enxuto/` e `/essencial/` só avisam; `Outras` (`js/copias.js`) lê o que ficou nelas
    neste navegador (nunca altera) e junta por `Store.juntar`, com os áudios. No teste, também traz uma cópia do app oficial.
  - **Link do claude.ai**: continua salvando na conta Claude (lá não dá para usar o Firebase), mas avisa que é uma cópia à parte.
- **Cópias de segurança** (`js/copias.js`, `Copias`, IndexedDB `flowfire-copias`): uma por dia (7), antes de receber/restaurar/apagar/juntar outra cópia (10), antes de juntar com a nuvem (5) e manuais (5).
  Toda ação nova que **troque os dados inteiros** passa por `Copias.antes(motivo, fn)`. Sem a chave da IA. Testes: `tests/copias.test.js`.
- **Sincronização da conta** (`Fire.tresVias`, `mergeDoc`, `saveBase`): o aparelho guarda em `localStorage['ff-fire-base:<canal>']` o resumo (`Fire.hash`) de cada
  documento no último ponto igual à nuvem. Ao abrir: só a nuvem mudou → recebe; só aqui → envia; os dois → junta item por item por `id` (empate: lado mais novo; dias: por data).
  A pergunta "Juntar os dados" só aparece na primeira vez de um aparelho que já tem dados; o padrão é juntar (`Store.juntar`, configurações da nuvem). **Itens apagados** viram "lápides" em `S.meta.apagados` (`Store.marcarApagados`, só em
  alterações feitas aqui; `Store.replace` não conta como apagar; somem após 60 dias): `mergeDoc` não traz de volta o que um aparelho apagou, e o `core` soma as lápides dos dois lados.
  **Regras para não perder dados (não afrouxar)**: `Fire.last` e o retrato só mudam **depois** da resposta do servidor; ler sempre com `getDocsFromServer` e ignorar avisos `fromCache` (sem internet o Firestore
  devolve lista vazia); lista sem `core` ou documento ilegível nunca troca os dados do aparelho; um envio por vez (`push`/`enviar`); `retomar` tenta de novo (internet, reabrir, tempo).
- **Segurança (auditoria)**: `UI.toast` é sempre texto puro; `Transfer.semChave` tira `settings.ia.key` do backup e do código de transferência (importar mantém a chave do aparelho);
  `Store.sanear` (no `migrate`) limpa campos "de máquina" (`CAMPOS_MAQUINA`: ids, cores, datas, status…) de dados vindos de fora; `CompartilharPlugin` só lê `content://`.
  Texto livre continua sendo escapado com `U.esc` na hora de mostrar. Testes: `tests/seguranca.test.js`.
- `tests/run.sh` roda os arquivos em paralelo (4 por vez).
- **Reuniões e feedbacks** não têm mais tela própria (`#reunioes`/`#feedbacks` abrem Gravações). Ficam o formulário de reunião/compromisso (`Events`, `js/views/mensal.js`,
  aberto pelo calendário e pelo +), `Meetings` (`js/views/reunioes.js`) e o formulário de feedback (`FB`, `js/views/feedbacks.js`, pelo +).
  Peças reaproveitáveis de IA/gravação em `IAUI` (`js/ia.js`).
- **App genérico** (para qualquer equipe): sem marca de empresa no código. `settings.empresa` (opcional, Configurações → Geral) aparece no menu;
  `settings.metricNames` renomeia os 3 indicadores (chaves fixas `pontosCamera`/`manutencoes`/`retrabalhos`; nomes padrão em `METRIC_DEFAULT_NAMES`).
  Rotina padrão começa com **uma atividade de exemplo** na instalação nova (o usuário monta a sua; botão "Limpar rotina").
  Os testes usam a rotina antiga de 12 blocos (`tests/rotina-exemplo.js`).
  "Técnicos" virou "Equipe" na interface (a chave continua `settings.technicians`). `Store.migrateV4` (marca `meta.v4`) mantém, para quem já usava,
  "Pontos de câmera instalados"; `meta.v5` tira o "Wi-bicam, CFTV IP" (pedido do usuário: nenhum nome de empresa no app). A chave do LocalStorage (`gestao-rotina-wibicam:v1`) e o pacote Android **não mudam** (perderia dados/atualizações).
- `Store.migrateV2` (marca `meta.v2`) limpou o modelo antigo do planejamento, trocou a paleta e passou o tema para escuro uma única vez. Não remover.
- **Lembretes ligados por padrão** (pedido do usuário; `meta.v6` liga uma vez para quem já usava; instalação nova já nasce com `v6`): no Android, `initNative` pede a permissão
  uma vez (`localStorage['ff-lem-pedido']`); no navegador, cartão "Quer ser avisado no horário?" no fim de Hoje (`Reminders.webCard`, "Agora não" → `ff-lem-web`).
- **Imprevistos em destaque (pedido do usuário: vêm antes de tudo)**: `Occ.painel()` = quadro vermelho no topo de Hoje, só lá
  (`.oc-card`; só aparece com imprevisto aberto; registrar é pelo botão Imprevisto de Hoje ou pelo "+"). **Sem prazo** no registro (`Capture` e `Occ.form`).
  **Começar** (`Occ.comecar` / `occComecar`, também `occStatus` com `andamento`): encaixa na agenda agora (30 min, `Capture.encaixarAgora`, empurra o resto), põe em andamento e
  **pausa todas as tarefas em execução** (`Tasks.pausarTodas`; o aviso diz quantas e quais, com "Desfazer" que devolve tarefas, agenda e imprevisto; o mesmo no "+" com tempo);
  só um imprevisto em andamento. Com imprevisto aberto dá para começar e concluir tarefas normalmente (Fase 3 da issue #2; antes era bloqueado). **Aberto aparece uma vez só em Hoje**: no quadro, também em andamento (com o tempo que falta ou passou); nunca na lista (`Occ.aberto`). Horários só marca o horário ocupado, em vermelho e sem o nome (`.ag-occ`) e o dia de hoje com anel vermelho no calendário (`.has-occ`). Testes em `tests/melhorias.test.js`.
- **Prioridade das tarefas (pedido do usuário: as importantes não se perdem no meio das simples)**: (1) **Foco** (`Tasks.foco`):
  até 3 tarefas **pendentes** urgentes/altas de hoje ou atrasadas ganham a marca "foco" na lista de Hoje
  (a importante sem data fica no topo da Caixa de entrada). (2) A lista ordena por prioridade **dentro de cada grupo** (depois atraso, dia e horário);
  na visão por dia as de prioridade **baixa** ficam recolhidas (`.tk-simples`, `tkSimples`, `App.ui.tkSimples`) quando o grupo tem outras mais importantes (não em Atrasadas/Em execução).
  (4) Troca **"Por dia / Por prioridade"** (na folha de filtros; `.tk-visao`, `tkVisao`, guardada em `localStorage['ff-tk-visao']`, sempre com try: no link do claude.ai o LocalStorage é bloqueado):
  grupos Urgente · Alta · Média · Baixa, cada tarefa com o dia ("hoje", "amanhã"…); sem colunas no computador. (5) `Agenda.livres(..., { prio })`: urgente = os mais cedo
  (mesmo sobre a rotina), alta = os livres mais cedo, média = espalhados, baixa = fim do expediente; no `Tasks.form`, trocar a Prioridade refaz as
  sugestões (`Tasks.livresDica`). (3) **Rápidas** (`Tasks.rapida`: pendente, até 15 min, média/baixa, de hoje, sem horário) ficam juntas no fim de "Sem horário", com a marca "rápida", e **tarefa grande** (`Tasks.grande`: 1 h ou mais e alta/urgente) ganha a marca `.tk-grande` na lista.
  Testes no fim de `tests/melhorias.test.js`.
- **Marcar reunião/compromisso/feedback sem gravar**: escrevendo no "+" (`Capture.tipo`); os formulários completos (`Events.form`, `FB.form`) abrem ao editar.
- **Gravação fora do app (Android; pedido do usuário, depois de a notificação ficar presa no 1.1.38; não voltar atrás)**: no APK quem grava é o **serviço** (`GravacaoService.java`), não a tela.
  Sair do app, trocar de app, apagar a tela ou tirar dos recentes não para; a notificação tem o tempo e **Pausar, Continuar e Encerrar**, e o toque abre `flowfire://gravacao` (`Gravador.abrirUrl`).
  - **A notificação nunca mente**: é desenhada só pelo serviço, a partir do estado real; some com ele. Causa antiga: a tela era destruída (com ela o microfone) e o serviço ficava. Microfone tomado por ligação ou outro app: ela diz (`mudo`).
  - **O áudio nunca se perde**: `GravacaoArquivo.java` escreve AAC em blocos (ADTS) em `no_backup/gravacoes`, que se lê mesmo cortado no meio. `Gravador.trazer` busca em partes de 10 min para o IndexedDB e **só depois** manda `apagar`.
    Android matou o app: aviso "A gravação parou" (o serviço religa só para isso; o microfone não volta sozinho, o Android proíbe) e, ao abrir, `Gravador.sincronizar` recolhe o que havia (`g.parouAs`).
  - A tela só acompanha (evento `estado`, `Gravador.acompanhar`) e, aberta de novo, reassume a gravação (`assumir`). `g.nativa` marca essas gravações. "Voltar" gravando só minimiza (`js/native.js`). Limite de 8 h.
  - No navegador continua o `MediaRecorder` da página, também com Pausar. Os formulários antigos de reunião e feedback (`Recorder`, IA ao vivo) ainda gravam na tela: `Sistema.gravando` liga o serviço no modo `TELA`, sem botões, que termina com a tela.
  - Testes: `tests/gravacao-fundo.test.js` (serviço simulado) e `tests/android/gravacao.js` (emulador, botões de verdade, processo morto no meio).
- **Tarefa com horário x rotina**: tarefa aberta com `dueTime` + `dur` ocupa o horário (`Cal.ocupados`, `Cal.batem`): a Agenda mostra "Conflito" e o aviso `.ag-bate`,
  o aviso do "+" diz que bate, e `Replan.plan` trata essas tarefas como horário fixo (a rotina desvia). Testes: `tests/melhorias.test.js`.
- **Rodada de correções da simulação** (lista aprovada pelo usuário; sobre o PR #10):
  - **Leitor de datas** (`Capture.parse` → `Capture.ler`): **nunca interpretar em silêncio**. A prévia mostra o dia por extenso, começo e fim, duração assumida, repetição e o nome que vai ficar (a expressão de data sai do nome);
    o que parece data e não foi entendido aparece destacado (`nao`), inclusive o "quando" vago ("quando der", "depois do almoço"). Horário que já passou vai para amanhã com aviso e "Hoje mesmo"; mesmo com "hoje" escrito (pedido do usuário); só "ontem" escrito fica no passado, com aviso. Dia da semana igual a hoje = hoje, com o botão da próxima semana.
    "Todo dia" = `todo` (fim de semana também); `diaria` = dia útil (valor antigo, não mudar). Testes: `tests/datas.test.js` (frases reais).
  - **Repetir**: chip no "+" (`Tasks.REPS`; `st.rep` vale mais que o texto) e dias da semana (`repeat: 'dias'` + `repeatDias`, 0 = domingo) também no `Tasks.form`; selo `Tasks.selo` em todas as listas. Testes: `tests/repetir.test.js`.
  - **Repetições previstas** (`Tasks.prevista(x, k)`, `Tasks.previstas(k)`; pedido do usuário: remédio e planta precisam aparecer no dia): a Agenda, o Mês, os horários livres e os widgets mostram as próximas ocorrências,
    **calculadas, nunca gravadas em `S`** (`prevista: true` em `Cal.itemsOn`; sem círculo; o toque explica e abre a da vez, `tkPrevista`). A tarefa de verdade é uma só; a próxima nasce ao concluir (`nextDue`), nas mesmas datas.
    A Lista de Tarefas (por dia) também mostra as de amanhã e, em Próximos 7 dias, **uma linha por tarefa** com os dias (`linhaPrevista(x, [dias])`); por prioridade e na busca, só a da vez.
    Os lembretes e o Google Calendar usam só a da vez; o "até domingo" conta todas.
  - **Imprevisto em 1 toque** (`.in-imp`, no topo de Hoje): só o que aconteceu e a duração. Começa no minuto em que é registrado; `Capture.plano`/`empurrar` mudam rotina **e** tarefas com horário, só o necessário;
    compromissos, Google, intervalo e horário fixo não andam. A prévia e o aviso mostram os novos horários; "Desfazer imprevisto" devolve tudo. Fica no quadro vermelho até "Resolvido". Testes: `tests/imprevisto.test.js`.
  - **Avisos** (`UI.toast`, `UI.limparAvisos`): um por vez; os que têm botão somem quando os dados mudam (`commit`) e quando uma janela abre. Todo "Desfazer" tem nome ("Desfazer mudança de dia") e `feito`. Testes: `tests/avisos.test.js`.
  - **Contadores**: o resumo de Hoje é a regra acima. "Até domingo" (`Tasks.ateDomingo`, em Tarefas → Filtros) = de hoje ao próximo domingo, sem atrasadas e **com cada ocorrência prevista das repetidas** (a de domingo também). Atividade de exemplo (`D.exemplo`: nome termina em "(exemplo)") não conta em nada e só aparece em Horários. Testes: `tests/contadores.test.js`.
  - **Caixa de entrada** (`Tasks.linhaCaixa`): **uma linha por item**, sem ▶ e sem botões de dia (era uma parede de 52 botões). Deslizar: direita = hoje, esquerda = amanhã (`Tasks.deslizar`, genérico para qualquer `[data-dz]`);
    "Escolher várias" (`App.ui.cxSel`, `cx*`) aplica Hoje, Amanhã, a próxima segunda (com a data) ou Arquivar a todas, com um Desfazer só. O mesmo por item no ⋯. Idade em `Tasks.idade`. `status: 'arquivada'` não é aberta nem apagada:
    aba Arquivadas em Tarefas, "Desarquivar" no ⋯, e ganhar um dia a traz de volta. Testes: `tests/triagem.test.js`.
- **Testes antes do APK**: o `android-apk.yml` tem o job `testes` (Playwright 1.63 + `tests/run.sh`); o job `apk` só roda se ele passar.
- **Lembretes** (`js/lembretes.js`, `Reminders`): calculados de novo a cada gravação (`Store.save`). Android: `@capacitor/local-notifications`
  (botões como Concluir e Parar de avisar; até 60 agendados); navegador: só com o site aberto. Plugin próprio `SistemaPlugin.java` abre bateria/inicialização automática (Xiaomi).
- **Google Drive** (`js/drive.js`, `Drive`; escopo `drive.file`): **backup manual** ("Guardar no Google Drive" → `flowfire-backup_AAAA-MM-DD_HHhMM.json` na pasta "Gestão de Rotina"; "Buscar no Drive" lista e restaura).
  No site de teste a pasta é "Gestão de Rotina (teste)". A **sincronização antiga** (`gestao-rotina-dados.json`, conexão em `localStorage['gr-drive']`) não tem mais como ligar; quem já estava ligado segue
  (`Drive.connected()`) até entrar na conta: `trazerParaConta` junta o que está no Drive e `aposentar` desliga. O arquivo antigo nunca é apagado.
  Android: `GooglePlugin.java` (AuthorizationClient do play-services-auth; cliente OAuth Android = pacote + SHA-1 da chave de release).
  Site: Google Identity Services com o cliente Web (token ~1 h em sessionStorage). Projeto Google Cloud do usuário. `tests/drive.test.js` simula a API do Drive.
- **Google Calendar (issue #2, Fase 8)** (`js/gcal.js`, `GCal`; autorização comum com o Drive em `js/google.js`, `GoogleAuth`): **sem mão dupla**. Configurações → Google Calendar; a ligação é por aparelho (`localStorage['ff-gcal'+CANAL_SUF]`).
  - **Envia** tarefas e `S.events` com dia **e** horário (só título, início e fim; nunca observações, nomes ou atas) para um calendário do app ("FlowFire"; no teste "FlowFire (teste)"), achado pela marca na descrição.
    Sem rotina, exemplos, canceladas, nem o que passou há mais de 30 dias. O número do evento sai do id do item (`evId`): dois aparelhos não duplicam. O que mudarem lá num item do app é desfeito.
  - **Só apaga com prova** (não afrouxar): o item existe aqui sem dia/horário, ou está em `S.meta.apagados`. Item desconhecido fica. Com a Conta FlowFire atrasada (`contaEmDia`), não envia.
    Calendário apagado no Google: para e avisa (`sumiu`), não recria sozinho.
  - **Lê** os calendários da pessoa (30 dias para trás, 92 para a frente) para `ff-gcal-lidos`: **nunca** em `S`, na conta, no backup ou na IA. Entram por `GCal.noDia` (Cal.itemsOn, Hoje, relógio) e `GCal.ocupados` (horários livres e Ajustar horários).
  - Permissões: `calendar.app.created` (escreve só no que o app criou), `calendar.events.readonly` e `calendar.calendarlist.readonly`. Precisa da Google Calendar API ativada no projeto Google Cloud do usuário.
    No site o token dura ~1 h e só se renova com um toque (`.gc-aviso`); no Android renova sozinho. Testes: `tests/gcal.test.js` (Google simulado em `tests/fake-gcal.js`).
- **Gmail** (`js/gmail.js`, `Gmail`, sobre o `GoogleAuth`; leitor em `js/emails.js`, `Emails`; pedido do usuário): só os e-mails que viram ação (convite, conta, entrega, compromisso com horário, confirmação, prazo). **Não afrouxar**:
  - **Só leitura** (`gmail.readonly`, o menor que mostra o texto; é escopo restrito do Google). Busca a caixa de entrada dos últimos 7 dias sem Promoções, Social e Fóruns, ou só o marcador "FlowFire" (`Gmail.FONTES`). Nunca caixa de entrada completa, feed ou contador à parte.
  - **Sem IA**: `Emails.ler` são regras em português, no aparelho; um item por e-mail; na dúvida fica fora. Dia ou horário que não está escrito não é inventado.
  - **Nada entra calado**: uma linha em Hoje (`Gmail.linhaHoje`) só quando há o que conferir, que abre a revisão do `Pacote` (gravação virtual `Gmail.g()`, id `gmail`). As propostas ficam só no aparelho (`ff-gmail-itens`), **nunca** em `S`, na conta ou no backup;
    ao aprovar, vai para `S` o item com `veio` = `{ via: 'gmail', … }` (remetente e assunto), com "Veio do Gmail" e o link do original.
  - **Sem repetir**: aprovado ou descartado deixa só a marca `gm-<hash>` em `S.meta.apagados` (vale nos outros aparelhos); `Gmail.jaTem` esconde o que já está em Tarefas, no calendário ou no Google Calendar. Mensagem mais nova da mesma conversa substitui a pendente.
  - A ligação é por aparelho (`ff-gmail`). Desligar apaga o que não foi aprovado; o aprovado fica. Lê só com o app aberto. No site o token dura ~1 h.
  - `js/gmail-simulado.js` (e-mails inventados) só entra no `build.py --teste`. Nunca pôr e-mail real em teste, exemplo ou commit. Precisa da Gmail API e do escopo liberados pelo usuário no projeto Google Cloud. Testes: `tests/emails.test.js`, `tests/gmail.test.js`.
- **`sw.js` não guarda respostas do Google** (`*.googleapis.com` ou com `authorization`): são dados da pessoa, e uma cópia velha passaria por nova sem internet.
- **iPhone (PWA na Tela de Início; não há app iOS)**: metas `apple-mobile-web-app-*`, `viewport-fit=cover`, `apple-touch-icon` = `icon-180.png`
  (gerado por `node tools/icone-iphone.js`, junto com `icon-512.png`; o `build.py` troca por endereço completo, menos no teste, que usa `teste/icon-180.png`).
  `Theme.apply` troca a barra de status (escuro: `black-translucent`; claro: `default`). Campos com 16 px só no iOS (`@supports (-webkit-touch-callout: none)`, evita zoom).
  Cartão "Use como app no iPhone" no fim de Hoje (`Views.dashboard.iphoneCard`, some com "Entendi" → `localStorage['ff-iphone-ok']`). Áudio do Safari é MP4: `IA.mimeIA`.
  `sw.js`: a lista `FILES` precisa bater com os `<script>` do `index.html` (`tests/iphone.test.js` confere; antes listava arquivos apagados e o cache offline falhava).
- **Widgets do Android (issue #2, Fase 7): "Relógio da agenda" e "Mês"**: `js/widget.js` (`Widget`) entrega ao plugin `WidgetPlugin.java` um resumo de 14 dias (`Relogio.itens`, expediente, tema),
  a cada `Store.save`, leitura do Google, abertura e volta ao app; fica em `no_backup/widget.json`, só no aparelho. `RelogioWidget.java` monta os três formatos (2×2 só relógio, 4×2 com lista
  ao lado, alto com lista embaixo), `RelogioDesenho.java` desenha com `Relogio.itens`/`exp` (o desenho só existe no widget) e um alarme que não acorda o celular redesenha a cada 5 min no
  expediente e quando um item começa ou termina. Só leitura; o toque abre `flowfire://agenda` (`Widget.abrir`). Horários sempre absolutos, nunca "daqui a X min" (o Android pode atrasar o redesenho).
  **Mês** (`MesWidget.java`, `MesDesenho.java`; o usuário quis o próprio, em vez de usar só o do Google Agenda): `Widget.mes` manda do mês passado até dois à frente (`Cal.itemsOn`, inclusive tarefa só com
  o dia); setas trocam de mês sem abrir o app, tocar no dia abre `flowfire://dia/AAAA-MM-DD`; baixo mostra pontinhos, alto mostra títulos. Atrasada fica no dia dela, em vermelho.
  Cores em `res/values/widget_cores.xml` (`WidgetTema.java`), iguais ao CSS (`tests/widget.test.js` confere).
- **APK de teste** (`.github/workflows/apk-teste.yml`): push com mudança no app em qualquer ramo fora do `main` → confere o widget num emulador (`tests/android/`, `WidgetTest.java`) e publica
  https://github.com/paulojunior2303-maker/gestao-rotina/releases/download/apk-teste/FlowFire-Teste.apk (pré-lançamento). Pacote `…lideranca.teste` (buildType `canalTeste`), nome "FlowFire TESTE", código do
  site de teste: instala ao lado do oficial, com dados separados e sem aviso de versão nova. Login do Google nele exige um cliente OAuth Android próprio (pacote de teste + mesmo SHA-1).
- **Aviso de versão nova** (`Updater`): o APK compara `App.getInfo().version` com a última Release do GitHub.
- **Reuniões** são `S.events` com `reuniao: true` e/ou `pautas`; `registro` = tratadas + combinados + resumo (as gravadas ficam ligadas por `gravacaoId`).
- **IA** (`js/ia.js`): Google Gemini direto do app, com a chave do usuário em `settings.ia.key` (Configurações → IA). Modelos em `IA.MODELS`
  (tenta o próximo em 503/429/timeout). `Recorder` grava em trechos independentes de 40 s (webm/opus 24 kbps, até 90 min) e transcreve cada um ao vivo (`IA.transcribe`); ao encerrar, `IA.ata` usa a transcrição em texto. O áudio não é guardado; a transcrição vai em `registro.transcricao` (até 30 mil caracteres). Durante a gravação a janela não fecha (`canClose`). Indisponível no link do Claude.
  Ata no padrão do **agente do usuário** (`settings.ia.agente`, colado em Configurações → IA; nível em `settings.ia.nivel`) via `IA.system()`;
  `IA.rewrite` = comandos /natural, /compact, /detalhado; `IA.pauta` gera a pauta (com pendências de `Events.pendencias`). `IA.tidy` garante quebras de linha.
  **Nunca** colocar chave real nem o prompt do agente do usuário em código, teste ou commit (repositório público): os testes simulam a API.
- Ícones/splash do Android: `node android-app/tools/icons.js` (gera a partir da marca do anel).

## Skills de design e escrita (`.claude/skills/`, pedido do usuário)
Cópias das skills abertas (cada pasta tem a LICENSE/NOTICE original): `impeccable` (pbakaus/impeccable, Apache-2.0: criar, criticar, auditar e polir a interface),
`ui-ux-pro-max` (nextlevelbuilder/ui-ux-pro-max-skill, MIT: busca local de estilos, paletas e regras de UX; `python3 .claude/skills/ui-ux-pro-max/scripts/search.py`,
caminho ajustado de `${CLAUDE_PLUGIN_ROOT}` para a raiz do projeto) e `stop-slop` (hardikpandya/stop-slop, MIT: tirar o jeito de texto de IA).
A `taste-skill` foi removida (feita para landing pages, 35 MB; não serve a este app).
**As regras deste arquivo valem mais que as das skills**: identidade visual v2 (variáveis de `css/styles.css`, Geist/Bricolage), 393 px, app sem dependências,
português simples, nada de fotos/efeitos pesados. As skills não entram no site nem no APK (o `pages.yml` e o `build.py` não copiam `.claude/`).
Para atualizar: copiar de novo a pasta da skill do repositório original.
Uso: digitar `/impeccable critique …`, `/ui-ux-pro-max …`, `/stop-slop …`. Críticas da impeccable ficam em `.impeccable/` (ignorado pelo Git).

## Testes (rodar antes de todo commit)
```bash
bash tests/run.sh          # todos (Playwright + Chromium; ~3 min)
bash tests/run.sh android  # só um arquivo
```
`android-device.test.js` simula o Redmi Note 12 com Capacitor falso. Ao criar uma funcionalidade, adicione verificações.

## Fluxo de trabalho: canal de teste (pedido do usuário)
- **Nada vai para o app oficial sem aprovação do usuário.** Toda mudança nova é feita no ramo `teste` e publicada só no
  **site de teste**: https://paulojunior2303-maker.github.io/gestao-rotina/teste/
- Publicar o teste: `bash tools/publicar-teste.sh "mensagem"` (faz tudo abaixo). Manualmente: no ramo `teste`, `python3 build.py --teste` → copiar `dist/gestao-rotina-teste.html` para `teste/index.html`
  no ramo `main` (só essa pasta; não dispara o APK) e enviar. O build de teste usa outra chave no LocalStorage (`…:teste`),
  outra área na conta e outra pasta no Drive, e mostra a marca TESTE (`CANAL_TESTE` em `js/store.js`).
- Cada recurso num commit separado, para dar para aprovar só uma parte. Quando o usuário aprovar, levar os commits
  aprovados do `teste` para o `main` (merge ou cherry-pick) → isso gera o APK e atualiza o site oficial.
- APK de teste: liberado pelo usuário em 25/12/2026 (antes os testes eram só pela web). Ver "APK de teste" acima.

## Publicação
- **GitHub Pages**: automático a cada push em `main` → https://paulojunior2303-maker.github.io/gestao-rotina/
- **APK**: `.github/workflows/android-apk.yml` gera, assina e publica uma Release (`GestaoRotina.apk`), versão `1.1.<run>`.
  Precisa dos secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
  **Nunca** versionar `*.jks`/`keystore.properties`: a mesma chave é obrigatória para atualizar sem perder dados.
- **Link do claude.ai**: republicar `dist/gestao-rotina.html` no artifact acima (ferramentas de artifact), quando disponíveis na sessão.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
