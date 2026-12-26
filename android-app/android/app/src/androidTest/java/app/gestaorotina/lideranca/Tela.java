package app.gestaorotina.lideranca;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.UiAutomation;
import android.graphics.Rect;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

/**
 * Escreve o que está na tela do emulador, uma linha por item: "x1 y1 x2 y2 texto". Só para tests/android/gravacao.js.
 * O "uiautomator dump" do Android espera a tela ficar parada por 1 s, e o tempo da gravação na notificação muda a cada segundo: ele nunca termina.
 * Roda pelo app_process (fora do app), para não reiniciar o app que está gravando.
 */
public final class Tela {
    public static void main(String[] args) throws Exception {
        Class<?> c = Class.forName("com.android.uiautomator.core.UiAutomationShellWrapper");
        Object w = c.getDeclaredConstructor().newInstance();
        c.getMethod("connect").invoke(w);
        try {
            UiAutomation ui = (UiAutomation) c.getMethod("getUiAutomation").invoke(w);
            AccessibilityServiceInfo info = ui.getServiceInfo();
            info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
            ui.setServiceInfo(info);
            Thread.sleep(500);
            for (AccessibilityWindowInfo j : ui.getWindows()) escrever(j.getRoot());
        } finally {
            c.getMethod("disconnect").invoke(w);
        }
        System.out.flush();
        System.exit(0);
    }

    private static void escrever(AccessibilityNodeInfo n) {
        if (n == null) return;
        CharSequence t = n.getText() != null ? n.getText() : n.getContentDescription();
        if (t != null && t.length() > 0 && n.isVisibleToUser()) {
            Rect r = new Rect();
            n.getBoundsInScreen(r);
            System.out.println(r.left + " " + r.top + " " + r.right + " " + r.bottom + " " + t.toString().replace('\n', ' '));
        }
        for (int i = 0; i < n.getChildCount(); i++) escrever(n.getChild(i));
    }
}
