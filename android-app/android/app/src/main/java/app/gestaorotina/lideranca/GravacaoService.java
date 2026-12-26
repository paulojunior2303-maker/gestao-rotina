package app.gestaorotina.lideranca;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.io.FileOutputStream;
import java.util.List;

/**
 * O gravador do app. O microfone fica AQUI, num serviço em primeiro plano, e não na tela: sair do app, trocar de app, apagar a tela
 * ou fechar pelo "voltar" não para a gravação. A notificação é desenhada só por este serviço, a partir do estado real dele:
 * grava, está pausada ou some; se o Android encerra o processo, ela vai junto (e um aviso comum diz que parou e o que ficou salvo).
 * Tudo roda na linha principal. Modo TELA: as gravações dos formulários de reunião e feedback, que ainda gravam dentro da tela
 * (IA ao vivo); ali o serviço só mantém o app acordado e termina junto com a tela.
 */
public class GravacaoService extends Service {
    static final String INICIAR = "iniciar", PAUSAR = "pausar", CONTINUAR = "continuar", ENCERRAR = "encerrar", AVISAR = "avisar", TELA = "tela";
    private static final String CANAL = "gravacao", CANAL_AVISO = "gravacao-aviso";
    private static final int ID = 7301, ID_AVISO = 7302;
    private static final long LIMITE = 8 * 60 * 60 * 1000L;   // esquecida ligada: encerra e guarda

    interface Resposta { void fim(String erro); }
    static Resposta aoIniciar;             // quem pediu para gravar espera por aqui o microfone abrir de verdade
    private static GravacaoService vivo;   // null = ninguém está gravando neste processo

    private final Handler relogio = new Handler(Looper.getMainLooper());
    private final Runnable limite = () -> encerrar("limite");
    private GravacaoArquivo arq;
    private MediaRecorder rec;
    private FileOutputStream saida;
    private long somado, desde;            // ms já gravados e quando o trecho atual começou (relógio que não muda com a hora do celular)
    private boolean mudo, tela;
    private AudioManager.AudioRecordingCallback ouvinte;
    private PowerManager.WakeLock trava;

    /* ---------- O que o app pergunta ---------- */
    static boolean gravando() { return vivo != null && vivo.arq != null; }
    static String id() { return gravando() ? vivo.arq.id : ""; }
    static boolean pausada() { return gravando() && vivo.rec == null; }
    static boolean mudo() { return gravando() && vivo.mudo; }
    static long inicio() { return gravando() ? vivo.arq.dados.optLong("inicio") : 0; }
    static long ms() { return !gravando() ? 0 : vivo.somado + (vivo.rec == null ? 0 : SystemClock.elapsedRealtime() - vivo.desde); }
    static void mandar(String acao) {
        if (!gravando()) return;
        if (PAUSAR.equals(acao)) vivo.pausar();
        else if (CONTINUAR.equals(acao)) vivo.continuar();
        else if (ENCERRAR.equals(acao)) vivo.encerrar("");
    }
    static void limparAviso(Context c) { nm(c).cancel(ID_AVISO); }

    /** A tela do app acabou: o serviço do modo TELA não tem mais o que manter vivo. */
    static void telaFechou(Context c) { if (!gravando()) c.stopService(new Intent(c, GravacaoService.class)); }

    /** Gravações que ficaram abertas sem ninguém gravando. Devolve a última, para o aviso. */
    static GravacaoArquivo conferir(Context c) {
        GravacaoArquivo achou = null;
        for (GravacaoArquivo a : GravacaoArquivo.todas(c)) if (a.aberta() && !a.id.equals(id())) { a.interrompida("sistema"); achou = a; }
        return achou;
    }

    /* ---------- Ordens (do app e dos botões da notificação) ---------- */
    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String acao = intent == null ? "" : String.valueOf(intent.getAction());
        if (INICIAR.equals(acao)) iniciar(intent.getStringExtra("id"));
        else if (TELA.equals(acao)) iniciarTela();
        else if (arq != null) { if (AVISAR.equals(acao)) notificar(); else mandar(acao); }
        else if (!tela) {
            // O Android religou o serviço depois de encerrar o app no meio, ou sobrou um botão antigo: o microfone não volta sozinho
            // (o Android não deixa abrir de fora do app). Diz a verdade: parou, e até onde está salvo
            nm(this).cancel(ID);
            GravacaoArquivo a = conferir(this);
            if (a != null) avisar("A gravação parou", "O Android encerrou o app. O áudio até ali (" + tempo(a.duracaoMs()) + ") está salvo. Toque para abrir.");
            stopSelf();
        }
        return arq != null ? START_STICKY : START_NOT_STICKY;   // STICKY só para poder dar esse aviso
    }

    private void iniciar(String id) {
        Resposta r = aoIniciar;
        aoIniciar = null;
        String erro = null;
        boolean ja = arq != null;
        try {
            if (!ja) { tela = false; somado = 0; }
            frente(aviso());   // o Android exige a notificação antes de qualquer outra coisa
            if (ja) erro = "Já existe uma gravação em andamento.";
            else {
                arq = GravacaoArquivo.nova(this, id);
                vivo = this;
                abrirMicrofone();
                notificar();   // agora com o relógio contando
                limparAviso(this);
                relogio.postDelayed(limite, LIMITE);
            }
        } catch (Exception e) {   // só acontece ao começar uma nova: nada foi gravado ainda
            erro = e.getMessage() == null ? "O microfone não abriu." : e.getMessage();
            fecharMicrofone();
            if (arq != null) arq.apagar();
            arq = null;
            sair();
        }
        if (r != null) r.fim(erro);
        if (erro == null) contar();
    }

    private void iniciarTela() {
        if (arq != null) return;
        tela = true;
        vivo = this;
        desde = SystemClock.elapsedRealtime();
        try { frente(aviso()); travar(true); } catch (Exception e) { sair(); }   // Android recusou: a gravação segue com a tela acesa
    }

    private void pausar() {
        if (rec == null) return;
        fecharMicrofone();   // pausada de verdade: solta o microfone; o trecho seguinte vai para outro arquivo, emendado na leitura
        arq.situacao(GravacaoArquivo.PAUSADA, "");
        notificar();
        contar();
    }

    private void continuar() {
        if (rec != null) return;
        try {
            abrirMicrofone();
            arq.situacao(GravacaoArquivo.GRAVANDO, "");
        } catch (Exception e) {
            fecharMicrofone();
            avisar("Não deu para continuar a gravação", "O microfone não abriu. Ela segue pausada, com o áudio salvo. Toque para abrir.");
        }
        notificar();
        contar();
    }

    /** motivo: "" (a pessoa encerrou), limite ou falha. */
    private void encerrar(String motivo) {
        if (arq == null) return;
        GravacaoArquivo a = arq;
        fecharMicrofone();
        a.pronta(motivo);
        long total = somado;
        arq = null;
        sair();
        GravacaoPlugin.avisar(a.id, "parada", total, false, motivo);
        String t = tempo(total);
        if ("limite".equals(motivo)) avisar("Gravação encerrada", "Chegou a 8 horas. O áudio está salvo. Toque para abrir.");
        else if ("falha".equals(motivo)) avisar("A gravação parou", "O microfone falhou ou faltou espaço. O áudio até ali (" + t + ") está salvo. Toque para abrir.");
        else if (!GravacaoPlugin.visivel) avisar("Gravação salva", t + " de áudio. Toque para abrir.");
    }

    private void sair() {
        relogio.removeCallbacks(limite);
        travar(false);
        tela = false;
        if (vivo == this) vivo = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
        nm(this).cancel(ID);
        stopSelf();
    }

    @Override
    public void onTaskRemoved(Intent raiz) {   // tirou o app da lista de recentes
        if (arq == null) sair();               // modo TELA: a tela acabou. A gravação do serviço continua
    }

    @Override
    public void onDestroy() {
        if (arq != null) {   // o sistema derrubou o serviço com o app ainda vivo
            GravacaoArquivo a = arq;
            fecharMicrofone();
            a.interrompida("sistema");
            arq = null;
            sair();
            GravacaoPlugin.avisar(a.id, "parada", somado, false, "sistema");
            avisar("A gravação parou", "O Android encerrou a gravação. O áudio até ali (" + tempo(somado) + ") está salvo. Toque para abrir.");
        } else if (vivo == this) sair();
        super.onDestroy();
    }

    /* ---------- Microfone ---------- */
    private void abrirMicrofone() throws Exception {
        saida = new FileOutputStream(arq.proximoTrecho());   // nunca um arquivo que já tem áudio: o MediaRecorder o esvaziaria
        MediaRecorder m = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? new MediaRecorder(this) : new MediaRecorder();
        rec = m;
        m.setAudioSource(MediaRecorder.AudioSource.MIC);
        m.setOutputFormat(MediaRecorder.OutputFormat.AAC_ADTS);
        m.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
        m.setAudioChannels(1);
        m.setAudioSamplingRate(16000);
        m.setAudioEncodingBitRate(32000);   // ~14 MB por hora
        m.setOutputFile(saida.getFD());
        m.setOnErrorListener((x, w, e) -> { if (x == rec) encerrar("falha"); });
        m.prepare();
        m.start();
        desde = SystemClock.elapsedRealtime();
        travar(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {   // ligação ou outro app com o microfone: o Android grava silêncio, e a notificação diz
            ouvinte = new AudioManager.AudioRecordingCallback() {
                @Override
                public void onRecordingConfigChanged(List<AudioRecordingConfiguration> l) {
                    boolean s = false;
                    for (AudioRecordingConfiguration c : l) s |= c.isClientSilenced();
                    if (rec == null || s == mudo) return;
                    mudo = s;
                    notificar();
                    contar();
                }
            };
            m.registerAudioRecordingCallback(getMainExecutor(), ouvinte);
        }
    }

    private void fecharMicrofone() {
        MediaRecorder m = rec;
        rec = null;
        if (m != null) {
            if (desde > 0) somado += SystemClock.elapsedRealtime() - desde;
            try { if (ouvinte != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) m.unregisterAudioRecordingCallback(ouvinte); } catch (Exception e) { /* já saiu */ }
            try { m.stop(); } catch (RuntimeException e) { /* parou antes do primeiro bloco, ou já tinha falhado */ }
            m.release();
        }
        desde = 0;
        ouvinte = null;
        mudo = false;
        try { if (saida != null) saida.close(); } catch (Exception e) { /* já fechado */ }
        saida = null;
        travar(false);
    }

    private void travar(boolean on) {
        try {
            if (on && trava == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                trava = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "flowfire:gravacao");
                trava.setReferenceCounted(false);
                trava.acquire(LIMITE);
            } else if (!on && trava != null) {
                if (trava.isHeld()) trava.release();
                trava = null;
            }
        } catch (Exception e) { trava = null; }
    }

    private void contar() { if (arq != null) GravacaoPlugin.avisar(arq.id, rec == null ? "pausada" : "gravando", ms(), mudo, ""); }

    /* ---------- Notificações ---------- */
    private static NotificationManager nm(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    static String tempo(long ms) {
        long s = Math.max(0, Math.round(ms / 1000.0)), h = s / 3600, m = s % 3600 / 60;
        return h > 0 ? String.format("%d:%02d:%02d", h, m, s % 60) : String.format("%d:%02d", m, s % 60);
    }

    private void frente(Notification n) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        else startForeground(ID, n);
    }

    private void notificar() { nm(this).notify(ID, aviso()); }

    private Notification.Builder base(String canal, String nome, int importancia) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return new Notification.Builder(this);
        nm(this).createNotificationChannel(new NotificationChannel(canal, nome, importancia));
        return new Notification.Builder(this, canal);
    }

    private PendingIntent abrir() {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("flowfire://gravacao"), this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(this, 7301, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent ordem(String acao) {
        return PendingIntent.getService(this, 0, new Intent(acao, null, this, GravacaoService.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification.Action botao(String nome, String acao) {
        return new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_stat_notify), nome, ordem(acao)).build();
    }

    /** A notificação fixa, sempre a partir do estado real. O tempo é contado pelo próprio Android, sem acordar o app. */
    private Notification aviso() {
        boolean corre = tela || rec != null || arq == null;   // arq nulo: está abrindo o microfone agora
        long feito = tela ? SystemClock.elapsedRealtime() - desde : somado + (rec == null ? 0 : SystemClock.elapsedRealtime() - desde);
        Notification.Builder b = base(CANAL, "Gravação em andamento", NotificationManager.IMPORTANCE_LOW)
            .setSmallIcon(R.drawable.ic_stat_notify).setColor(0xFF9461F5).setContentIntent(abrir())
            .setOngoing(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentTitle(corre ? "FlowFire está gravando" : "Gravação pausada em " + tempo(feito))
            .setContentText(tela ? "Volte ao app para encerrar." : mudo ? "Outro app está usando o microfone: pode sair sem som." : corre ? "Pode sair do app. Toque para voltar à gravação." : "O microfone está desligado. O áudio está salvo.")
            .setShowWhen(corre).setUsesChronometer(corre).setWhen(System.currentTimeMillis() - feito);
        if (!tela) {
            b.addAction(corre ? botao("Pausar", PAUSAR) : botao("Continuar", CONTINUAR)).addAction(botao("Encerrar", ENCERRAR));
            b.setDeleteIntent(ordem(AVISAR));   // o Android 14 deixa arrastar para fora: enquanto grava, ela volta
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    /** Aviso comum, que se pode dispensar: some ao abrir o app. */
    private void avisar(String titulo, String texto) {
        nm(this).notify(ID_AVISO, base(CANAL_AVISO, "Gravação salva ou interrompida", NotificationManager.IMPORTANCE_DEFAULT)
            .setSmallIcon(R.drawable.ic_stat_notify).setColor(0xFF9461F5).setContentIntent(abrir()).setAutoCancel(true)
            .setContentTitle(titulo).setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)).build());
    }
}
