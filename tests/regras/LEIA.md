# Testes das regras do Firestore (simulador oficial do Firebase)

Precisam de Java e de `firebase-tools`, `@firebase/rules-unit-testing` e `firebase` (npm). Não fazem parte do `tests/run.sh`.

```bash
cd tests/regras
npm i --no-save firebase-tools@14 @firebase/rules-unit-testing firebase
npx firebase emulators:exec --only firestore --project demo-flowfire "node regras.test.mjs && node caixa.test.mjs"
npx firebase emulators:exec --only firestore --project demo-flowfire "node fluxo.test.mjs"   # à parte: falha com os dados que o primeiro deixa
```

- `regras.test.mjs`: quem pode ler/gravar o quê (dados pessoais, equipe, membros, pacotes de missões).
- `fluxo.test.mjs`: as mesmas chamadas que `js/equipes.js` faz, do início ao fim, com as regras reais.
- `caixa.test.mjs`: a caixa postal do Dito. Quem tem a chave só consegue deixar mensagem; depois, de ponta a ponta: `exemplos/mandar-caixa.mjs` → Firestore → app no Chromium, com a biblioteca real do Firebase (precisa do Playwright).

`firebase-tools` 14 roda com Java 21; a versão mais nova pede Java 25.
