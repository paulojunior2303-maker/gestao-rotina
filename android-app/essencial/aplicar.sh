#!/usr/bin/env bash
# Transforma o projeto Android no FlowFire Essencial, só na hora do build (usado pelo workflow essencial-apk.yml).
# O projeto Android versionado continua igual ao do FlowFire: nada aqui é gravado no Git.
#   - outro applicationId (instala ao lado do FlowFire, sem substituir); o namespace das classes Java não muda
#   - nome "FlowFire Essencial" e ícones/abertura em lilás sobre fundo claro (gerados por android-app/tools/icones-essencial.js)
# Uso (na raiz do repositório): bash android-app/essencial/aplicar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ID=app.gestaorotina.essencial
NOME="FlowFire Essencial"
APP=android/app
sed -i "s/applicationId \"app.gestaorotina.lideranca\"/applicationId \"$ID\"/" $APP/build.gradle
grep -q "applicationId \"$ID\"" $APP/build.gradle
sed -i "s/\"appId\": \"app.gestaorotina.lideranca\"/\"appId\": \"$ID\"/; s/\"appName\": \"FlowFire\"/\"appName\": \"$NOME\"/" capacitor.config.json
sed -i "s#<string name=\"app_name\">FlowFire</string>#<string name=\"app_name\">$NOME</string>#; s#<string name=\"title_activity_main\">FlowFire</string>#<string name=\"title_activity_main\">$NOME</string>#; s#app.gestaorotina.lideranca#$ID#g" $APP/src/main/res/values/strings.xml
sed -i 's#<color name="ic_launcher_background">\#100D17</color>#<color name="ic_launcher_background">\#F4EEFF</color>#' $APP/src/main/res/values/ic_launcher_background.xml
sed -i 's/"FlowFire está gravando"/"FlowFire Essencial está gravando"/; s/"Aviso fixo enquanto o FlowFire grava"/"Aviso fixo enquanto o FlowFire Essencial grava"/' $APP/src/main/java/app/gestaorotina/lideranca/GravacaoService.java
cp -r essencial/res/. $APP/src/main/res/
echo "Projeto Android preparado como $NOME ($ID)"
