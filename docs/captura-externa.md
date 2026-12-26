# Captura externa: do WhatsApp para o FlowFire, pelo Dito

A pessoa manda ao Dito "anota no FlowFire: …". O Dito devolve, na mesma conversa, um **link** (texto) ou um **arquivo** (áudio, foto ou vários itens).
O FlowFire abre a folha do **+** já preenchida. Código: `js/externa.js`. Testes: `tests/externa.test.js`.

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

## Regras de segurança

- Abrir o link ou o arquivo **nunca grava nada**: só preenche a folha. Qualquer pessoa pode montar um link, e a marca "via Dito" não prova quem mandou. Quem confirma é o toque em Salvar.
- O texto vai depois do `#`, parte do endereço que o navegador não manda para servidor nenhum. Ele continua visível na conversa do WhatsApp: não mandar senhas por ali.
- O Dito não lê nada do app e não recebe chave, senha nem acesso à conta.
- Configurações → Captura pelo WhatsApp (Dito) desliga a entrada inteira.
