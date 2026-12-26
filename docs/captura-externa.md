# Captura externa: do WhatsApp para o FlowFire, pelo Dito

A pessoa manda ao Dito "anota no FlowFire: …". Há dois caminhos, com o mesmo conteúdo:

1. **Caixa postal** (principal): o Dito deixa a mensagem no Firebase do app e ela aparece sozinha para revisar. Código: `js/caixa.js`. Testes: `tests/caixa.test.js` e `tests/regras/caixa.test.mjs`.
2. **Link ou arquivo** (reserva, sem conta): o Dito devolve na conversa e o FlowFire abre a folha do **+** já preenchida. Código: `js/externa.js`. Testes: `tests/externa.test.js`.

## Caixa postal

O Dito precisa de dois valores, que a pessoa copia em Configurações → Captura pelo WhatsApp (Dito) → **Copiar os dados para o Dito**:

| Variável | O que é |
|---|---|
| `FLOWFIRE_CAIXA_URL` | Endereço da caixa no Firestore |
| `FLOWFIRE_CAIXA_CHAVE` | Chave sorteada pelo app. É um segredo. |

Os dois ficam no cofre de segredos (ou nas variáveis de ambiente) de onde o Dito roda. **Nunca** neste repositório, num link, num log ou no texto de uma mensagem.

Jeito pronto (Node 18 ou mais novo, sem instalar nada):

```bash
node exemplos/mandar-caixa.mjs "Ligar para o fornecedor amanhã às 10h" wa-001
node exemplos/mandar-caixa.mjs exemplos/captura-exemplo.json
```

Para escrever outro remetente: o conteúdo é o mesmo JSON da seção "Arquivo" abaixo, como texto, cortado em pedaços de até 700.000 letras (use `\u00e9` no lugar de acentos: o Firestore limita cada pedaço a 1 MiB). Cada pedaço, de `0` a `de - 1` (até 40):

```
POST {FLOWFIRE_CAIXA_URL}?documentId={id}.{n}
{ "fields": { "chave": {"stringValue": "…"}, "id": {"stringValue": "wa-001"}, "n": {"integerValue": 0}, "de": {"integerValue": 1}, "dados": {"stringValue": "{\"flowfire\":\"captura\",…}"} } }
```

| Resposta | Significado |
|---|---|
| 200 | Entregue |
| 409 | Este pedaço já está na caixa. Siga em frente. |
| 403 | Caixa desligada, chave trocada ou regras não publicadas. Não insistir: avisar a pessoa. |
| 429, 5xx, sem conexão | Tentar de novo com o **mesmo `id`** |

- **O que a chave permite**: só criar mensagem nesta caixa, enquanto ela estiver ligada. Não lê, não lista, não muda, não apaga, não sabe se foi lida (`firestore.rules`, parte 3). Trocar a chave no app mata a antiga na hora.
- **O app recolhe** ao abrir, ao voltar para ele e enquanto está aberto; não com o app fechado. Reserva (um aparelho só) → guarda no aparelho → só então apaga da nuvem.
- **Nada entra calado**: vira itens para aprovar, em Gravações, com o aviso em Hoje. O mesmo `id` não entra duas vezes, nem depois de excluído.
- **Desligar** recusa mensagens novas. As que já estavam na caixa esperam: chegam se ligar de novo, ou a pessoa apaga ali mesmo.
- **Limite conhecido**: as regras não limitam a quantidade. Quem roubar a chave não lê nada, mas pode encher a caixa e gastar a cota grátis do dia. Remédio: desligar ou trocar a chave.

## Link: um ou mais textos

```
https://paulojunior2303-maker.github.io/gestao-rotina/teste/#capturar&t=Ligar%20para%20o%20fornecedor%20amanh%C3%A3%20%C3%A0s%2010h&id=wa-001&em=2026-12-26T09%3A58%3A00-03%3A00
```

(app oficial: o mesmo sem `teste/`, depois que esta parte subir)

| Campo | O que é |
|---|---|
| `t` | O texto, como a pessoa escreveu, sem "anota no FlowFire:". Repetir `&t=` para vários itens. Até 4.000 letras cada, 20 itens. |
| `id` | Número da mensagem, só letras, números, `-` e `_`. É o que impede a mesma mensagem de entrar duas vezes. |
| `em` | Quando foi mandado, com fuso (`-03:00`). "Amanhã" é contado a partir daí, mesmo se o link for aberto no dia seguinte. |

Tudo precisa ir codificado como endereço (`encodeURIComponent`). Um texto: folha preenchida, com a prévia. Vários: pilha.

## Arquivo: áudio, foto ou mistura

Nome terminado em `.json`. Exemplo pronto, com dados fictícios: [`exemplos/captura-exemplo.json`](../exemplos/captura-exemplo.json).

```json
{ "flowfire": "captura", "v": 1, "id": "wa-002", "em": "2026-12-26T09:58:00-03:00",
  "itens": [
    { "tipo": "texto", "texto": "Ver isso com a equipe" },
    { "tipo": "audio", "nome": "audio.ogg", "mime": "audio/ogg", "dados": "<base64>" },
    { "tipo": "foto", "nome": "bilhete.jpg", "mime": "image/jpeg", "dados": "<base64>" }
  ] }
```

Áudio: os formatos do Anexar (ogg/opus, m4a, mp3, wav…). Foto: jpg, png, webp, heic. Até 25 MB o arquivo e ~19 MB cada item. A ordem é a da conversa.
No celular: segurar o arquivo no WhatsApp → Compartilhar → FlowFire. No computador: **+** → Anexar.
Tudo é lido como fala da própria pessoa. Se o áudio for de outra pessoa, ponha um item de texto dizendo de quem é.

## Regras de segurança do link e do arquivo

- Abrir o link ou o arquivo **nunca grava nada**: só preenche a folha. Qualquer pessoa pode montar um link, e a marca "via Dito" não prova quem mandou. Quem confirma é o toque em Salvar.
- O texto vai depois do `#`, parte do endereço que o navegador não manda para servidor nenhum. Ele continua visível na conversa do WhatsApp: não mandar senhas por ali.
- Por este caminho o Dito não recebe chave nenhuma. Em nenhum dos dois ele lê o app ou entra na conta.
- Configurações → Captura pelo WhatsApp (Dito) tem um interruptor para cada caminho.
