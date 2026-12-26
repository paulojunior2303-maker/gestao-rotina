#!/usr/bin/env bash
# Teste dos widgets num Android de verdade (emulador). Roda no GitHub (.github/workflows/apk-teste.yml), com o APK debug já gerado:
# abre o app, anota itens pelo app web, confere os widgets (WidgetTest.java) e o toque neles. As imagens saem no registro da execução.
set -euo pipefail
cd "$(dirname "$0")/../.."
PKG=app.gestaorotina.lideranca
APK=android-app/android/app/build/outputs/apk
adb root >/dev/null; adb wait-for-device; sleep 3
adb shell setprop persist.sys.timezone America/Sao_Paulo; adb shell cmd alarm set-timezone America/Sao_Paulo || true
adb shell settings put global auto_time 0
adb shell date 111110372026.00 >/dev/null   # quarta, 11/11/2026, 10h37
adb shell date
adb install -r "$APK/debug/app-debug.apk"
adb install -r "$APK/androidTest/debug/app-debug-androidTest.apk"
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
adb shell appwidget grantbind --package $PKG --user 0

adb shell am start -W -n $PKG/.MainActivity >/dev/null
node tests/android/app.js itens
adb shell run-as $PKG cat no_backup/widget.json | head -c 400; echo

adb shell am instrument -w -e class $PKG.WidgetTest $PKG.test/androidx.test.runner.AndroidJUnitRunner | tee saida.txt
for f in $(adb shell run-as $PKG ls files/widget | tr -d '\r'); do
  echo "IMAGEM $f $(adb exec-out run-as $PKG cat "files/widget/$f" | base64 -w0)"
done
grep -q '^OK (5 tests)' saida.txt

# Toque no widget: com o app fechado e com o app aberto em outra tela
adb shell am force-stop $PKG
adb shell am start -W -a android.intent.action.VIEW -d flowfire://agenda -n $PKG/.MainActivity >/dev/null
node tests/android/app.js agenda
adb shell am start -W -a android.intent.action.VIEW -d flowfire://agenda -n $PKG/.MainActivity >/dev/null
node tests/android/app.js agenda-aberta
adb shell am start -W -a android.intent.action.VIEW -d flowfire://dia/2026-11-20 -n $PKG/.MainActivity >/dev/null
node tests/android/app.js dia
# Captura pelo WhatsApp via Dito: o link que o site passa ao app (sem dizer a tela: confere o filtro do manifesto), com o app aberto e fechado
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'flowfire://capturar?t=Comprar%20luvas%20amanh%C3%A3&id=emu-1' -p $PKG" >/dev/null
node tests/android/app.js captura
adb shell am force-stop $PKG
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'flowfire://capturar?t=Comprar%20luvas%20amanh%C3%A3&id=emu-2' -p $PKG" >/dev/null
node tests/android/app.js captura
echo "Widgets conferidos no emulador."
# Gravação fora do app: o serviço, a notificação e os botões de verdade
adb shell pm grant $PKG android.permission.RECORD_AUDIO
node tests/android/gravacao.js
echo "Gravação em segundo plano conferida no emulador."
