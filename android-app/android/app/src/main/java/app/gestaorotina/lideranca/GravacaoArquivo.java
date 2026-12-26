package app.gestaorotina.lideranca;

import android.content.Context;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Os arquivos das gravações enquanto elas não passam para o app: <id>.aac (o áudio) e <id>.json (a situação).
 * Cada "Continuar" abre um arquivo novo (<id>.2.aac, <id>.3.aac…): o MediaRecorder esvazia o arquivo que recebe, e gravar no mesmo
 * apagava tudo o que vinha antes da pausa. Quem lê vê um áudio só, na ordem.
 * O áudio é AAC em blocos independentes (ADTS): cada bloco vai para o disco na hora e se lê sozinho, então o que foi gravado
 * continua bom mesmo se o Android encerrar o app no meio, e dá para cortar em partes de 10 min sem refazer nada.
 * Fica em no_backup: o áudio não vai para a cópia automática do Google. Só é apagado quando o app confirma que guardou tudo.
 */
class GravacaoArquivo {
    static final String GRAVANDO = "gravando", PAUSADA = "pausada", PRONTA = "pronta", INTERROMPIDA = "interrompida";
    private static final int[] TAXAS = { 96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350 };
    private static final int CAB = 7;

    final String id;
    private final File pasta, ficha;
    JSONObject dados = new JSONObject();

    private GravacaoArquivo(Context c, String id) {
        this.id = id;
        pasta = pasta(c);
        ficha = new File(pasta, id + ".json");
    }

    private File trecho(int n) { return new File(pasta, id + (n == 1 ? "" : "." + n) + ".aac"); }

    /** Os arquivos de áudio que já existem, na ordem em que foram gravados. */
    private List<File> trechos() {
        List<File> l = new ArrayList<>();
        for (int n = 1; trecho(n).exists(); n++) l.add(trecho(n));
        return l;
    }

    /** Onde gravar agora: sempre um arquivo que ainda não existe. */
    File proximoTrecho() { return trecho(trechos().size() + 1); }

    private long ultimoBloco() {
        List<File> l = trechos();
        for (int i = l.size() - 1; i >= 0; i--) if (l.get(i).length() > 0) return l.get(i).lastModified();
        return System.currentTimeMillis();
    }

    private static File pasta(Context c) {
        File p = new File(c.getNoBackupFilesDir(), "gravacoes");
        p.mkdirs();
        return p;
    }

    /** O id vira nome de arquivo: só letras, números, "-" e "_". */
    static boolean idBom(String id) { return id != null && id.matches("[A-Za-z0-9_-]{1,64}"); }

    static GravacaoArquivo nova(Context c, String id) throws IOException {
        GravacaoArquivo a = new GravacaoArquivo(c, id);
        if (a.trecho(1).exists()) throw new IOException("Já existe uma gravação com este número");
        a.por("id", id);
        a.por("inicio", System.currentTimeMillis());
        a.situacao(GRAVANDO, "");
        return a;
    }

    static GravacaoArquivo abrir(Context c, String id) {
        if (!idBom(id)) return null;
        GravacaoArquivo a = new GravacaoArquivo(c, id);
        if (a.trechos().isEmpty() && !a.ficha.exists()) return null;
        try (InputStream in = new FileInputStream(a.ficha)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[2048];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            a.dados = new JSONObject(new String(o.toByteArray(), StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {   // ficha perdida ou pela metade: o áudio ainda vale
            a.dados = new JSONObject();
            a.por("id", id);
            a.por("inicio", a.ultimoBloco());
            a.por("estado", GRAVANDO);
        }
        return a;
    }

    static List<GravacaoArquivo> todas(Context c) {
        List<GravacaoArquivo> l = new ArrayList<>();
        String[] nomes = pasta(c).list();
        if (nomes == null) return l;
        Set<String> ids = new TreeSet<>();
        for (String n : nomes) if ((n.endsWith(".aac") || n.endsWith(".json")) && n.indexOf('.') > 0) ids.add(n.substring(0, n.indexOf('.')));   // o id não tem ponto
        for (String id : ids) {
            GravacaoArquivo a = abrir(c, id);
            if (a != null) l.add(a);
        }
        return l;
    }

    private void por(String k, Object v) {
        try { dados.put(k, v); } catch (JSONException e) { /* chave fixa: não acontece */ }
    }

    String estado() { return dados.optString("estado"); }
    boolean aberta() { return GRAVANDO.equals(estado()) || PAUSADA.equals(estado()); }

    /** Escreve ao lado e troca de nome: a ficha nunca fica pela metade. */
    void situacao(String estado, String motivo) {
        por("estado", estado);
        por("motivo", motivo);
        File t = new File(ficha.getPath() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(t)) {
            o.write(dados.toString().getBytes(StandardCharsets.UTF_8));
            o.getFD().sync();
        } catch (IOException e) { return; }   // sem espaço: vale a ficha anterior; o áudio não depende dela
        t.renameTo(ficha);
    }

    /** Estava aberta e ninguém mais grava nela: o Android encerrou o app (ou o celular desligou). A hora é a do último bloco de áudio. */
    void interrompida(String motivo) {
        por("fim", ultimoBloco());
        situacao(INTERROMPIDA, motivo);
    }

    void pronta(String motivo) {
        por("fim", System.currentTimeMillis());
        situacao(PRONTA, motivo);
    }

    void apagar() {
        String[] nomes = pasta.list();
        if (nomes != null) for (String n : nomes) if (n.startsWith(id + ".") && n.endsWith(".aac")) new File(pasta, n).delete();
        ficha.delete();
    }

    static class Trecho {
        byte[] bytes = new byte[0];
        long ate;          // onde começa o trecho seguinte
        double ms;
        boolean acabou = true;
    }

    /** Lê a partir de "de" até completar maxMs, sempre em blocos inteiros. O bloco cortado no fim (app encerrado no meio) fica de fora. */
    Trecho ler(long de, long maxMs) throws IOException {
        Trecho t = new Trecho();
        t.ate = de;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        percorrer(de, (cab, corpo, ms, fim) -> {
            if (t.ms >= maxMs) { t.acabou = false; return false; }
            out.write(cab, 0, CAB);
            out.write(corpo, 0, corpo.length);
            t.ms += ms;
            t.ate = fim;
            return true;
        });
        t.bytes = out.toByteArray();
        return t;
    }

    long duracaoMs() {
        double[] s = { 0 };
        try { percorrer(0, (cab, corpo, ms, fim) -> { s[0] += ms; return true; }); } catch (IOException e) { /* conta até onde deu */ }
        return Math.round(s[0]);
    }

    /** Os trechos como se fossem um arquivo só, a partir da posição "de". */
    private static class Emenda extends InputStream {
        private final List<File> resta;
        private long pular;
        private InputStream atual;

        Emenda(List<File> l, long de) { resta = l; pular = de; }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            while (true) {
                if (atual != null) {
                    int n = atual.read(b, off, len);
                    if (n > 0) return n;
                    close();
                }
                if (resta.isEmpty()) return -1;
                File f = resta.remove(0);
                if (pular >= f.length()) { pular -= f.length(); continue; }
                FileInputStream i = new FileInputStream(f);
                i.getChannel().position(pular);
                pular = 0;
                atual = i;
            }
        }

        @Override
        public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 0xFF; }

        @Override
        public void close() throws IOException { InputStream i = atual; atual = null; if (i != null) i.close(); }
    }

    private interface Bloco { boolean ver(byte[] cab, byte[] corpo, double ms, long fim); }

    private void percorrer(long de, Bloco b) throws IOException {
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new Emenda(trechos(), de), 65536))) {
            long pos = de;
            byte[] cab = new byte[CAB];
            try {
                in.readFully(cab);
                while (true) {
                    int tam = ((cab[3] & 3) << 11) | ((cab[4] & 0xFF) << 3) | ((cab[5] & 0xE0) >> 5), taxa = (cab[2] >> 2) & 15;
                    if ((cab[0] & 0xFF) != 0xFF || (cab[1] & 0xF6) != 0xF0 || tam <= CAB || taxa >= TAXAS.length) {   // fora do começo de um bloco: anda um byte
                        System.arraycopy(cab, 1, cab, 0, CAB - 1);
                        cab[CAB - 1] = in.readByte();
                        pos++;
                        continue;
                    }
                    byte[] corpo = new byte[tam - CAB];
                    in.readFully(corpo);
                    pos += tam;
                    if (!b.ver(cab, corpo, 1024000.0 / TAXAS[taxa], pos)) return;
                    in.readFully(cab);
                }
            } catch (EOFException e) { /* fim do arquivo */ }
        }
    }
}
