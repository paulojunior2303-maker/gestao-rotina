'use strict';
/* Cópias de segurança automáticas, guardadas neste aparelho (IndexedDB, separado dos dados do app):
   - uma por dia, na primeira vez que o app é aberto (ficam as últimas 7);
   - uma antes de qualquer ação que troca ou junta os dados: receber backup, restaurar, apagar tudo (ficam as últimas 10) e juntar com a nuvem (últimas 5);
   - as que a pessoa pede (ficam as últimas 5).
   Restaurar também guarda antes uma cópia do que está no app, então dá para voltar atrás. A chave da IA não vai na cópia. */
const Copias = {
  NAME: 'flowfire-copias' + CANAL_SUF,
  DIA: 'ff-copia-dia' + CANAL_SUF,
  LIMITE: { dia: 7, antes: 10, sinc: 5, manual: 5 },
  MOTIVOS: {
    dia: 'Cópia do dia', manual: 'Guardada por você',
    receber: 'Antes de receber dados', restaurar: 'Antes de restaurar', apagar: 'Antes de apagar tudo',
    outra: 'Antes de juntar outra cópia',
    juntar: 'Antes de juntar com a nuvem', nuvem: 'O que estava na nuvem',
  },
  db: null, fila: Promise.resolve(),

  abrir() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const req = indexedDB.open(this.NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('info', { keyPath: 'id' }); req.result.createObjectStore('dados', { keyPath: 'id' }); };   // info: lista leve; dados: o conteúdo
      req.onsuccess = () => { this.db = req.result; this.db.onversionchange = () => { this.db.close(); this.db = null; }; res(this.db); };
      req.onerror = () => rej(req.error); req.onblocked = () => rej(new Error('bloqueado'));
    });
  },
  async op(mode, fn) {
    const db = await this.abrir();
    return new Promise((res, rej) => {
      const t = db.transaction(['info', 'dados'], mode), r = fn(t.objectStore('info'), t.objectStore('dados'));
      t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error);
    });
  },
  /* Cada grupo tem o seu limite: junções com a nuvem não empurram para fora as cópias de antes de apagar ou receber */
  grupo: motivo => ({ dia: 'dia', manual: 'manual', juntar: 'sinc', nuvem: 'sinc' })[motivo] || 'antes',

  /* Da mais nova para a mais antiga */
  async listar() { return (await this.op('readonly', i => i.getAll())).sort((a, b) => b.at - a.at); },
  async ler(id) { const r = await this.op('readonly', (i, d) => d.get(id)); return r ? JSON.parse(r.txt) : null; },

  /* Guarda uma cópia do estado. Devolve null quando não há o que guardar; dá erro se não conseguir gravar */
  guardar(motivo, estado = S) {
    if (!Store.temDados(estado)) return Promise.resolve(null);
    const c = Transfer.semChave(estado), at = Date.now();   // retrato tirado agora, antes de qualquer espera
    const txt = JSON.stringify(c);
    if (c.meta) delete c.meta.updatedAt;
    const h = Fire.hash(JSON.stringify(c));
    return this.fila = this.fila.catch(() => {}).then(async () => {
      const lista = await this.listar();
      if (motivo !== 'manual' && lista[0] && lista[0].h === h) return lista[0];   // nada mudou desde a última
      const x = { id: U.uid(), at, motivo, h, kb: Math.max(1, Math.round(txt.length / 1024)), resumo: this.resumo(estado) };
      const g = this.grupo(motivo), velhas = lista.filter(y => this.grupo(y.motivo) === g).slice(this.LIMITE[g] - 1);
      await this.op('readwrite', (i, d) => { i.put(x); d.put({ id: x.id, txt }); velhas.forEach(y => { i.delete(y.id); d.delete(y.id); }); });
      return x;
    });
  },
  resumo(s) {
    const n = k => (s[k] || []).length;
    return [[n('tasks'), 'tarefa'], [n('events'), 'compromisso'], [n('occurrences'), 'imprevisto'], [n('gravacoes'), 'gravação', 'gravações']]
      .filter(([q], i) => q || !i).map(([q, um, varios]) => U.plural(q, um, varios)).join(', ');
  },
  /* Uma por dia. Chamado ao abrir, ao voltar para o app e na virada do dia */
  async diaria() {
    const k = U.today();
    try { if (localStorage.getItem(this.DIA) === k) return; } catch (e) { return; }
    try { if (await this.guardar('dia')) localStorage.setItem(this.DIA, k); } catch (e) { console.warn('Cópia do dia', e); }
  },
  /* Cópia e depois a ação. Se a cópia falhar, só segue se a pessoa mandar */
  async antes(motivo, fn) {
    try { await this.guardar(motivo); } catch (e) {
      console.warn('Cópia de segurança', e);
      return UI.confirm('Não consegui guardar uma cópia de segurança neste aparelho. Se continuar, <strong>não dá para voltar atrás</strong>.', fn, { okLabel: 'Continuar sem cópia', danger: true });
    }
    fn();
  },

  /* ---------- Tela ---------- */
  async abrirLista() {
    let lista;
    try { lista = await this.listar(); } catch (e) { return UI.toast('Este navegador não deixa guardar cópias de segurança. Use o backup em arquivo.', 'error'); }
    const m = UI.modal({
      title: 'Cópias de segurança',
      body: lista.length ? `<p class="muted small">Ficam só neste aparelho. Restaurar troca os dados do app pelos da cópia, e o que está no app agora vira outra cópia.</p>
        <ul class="cp-lista">${lista.map(x => `<li><div><strong>${U.fmtDateTime(new Date(x.at).toISOString())}</strong><small>${this.MOTIVOS[x.motivo] || 'Cópia'} · ${U.esc(x.resumo)}</small></div>
          <span><button class="btn sm" data-r="${x.id}">Restaurar</button><button class="icon-btn" data-b="${x.id}" aria-label="Baixar esta cópia" title="Baixar">${U.icon('download', 17)}</button></span></li>`).join('')}</ul>`
        : '<p>Nenhuma cópia ainda. O app guarda a primeira assim que houver algo anotado.</p>',
      footer: lista.length ? '<button class="btn ghost danger-text" data-limpar>Apagar as cópias</button>' : '',
    });
    m.el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { m.close(); this.restaurar(lista.find(x => x.id === b.dataset.r)); });
    m.el.querySelectorAll('[data-b]').forEach(b => b.onclick = async () => { const x = lista.find(y => y.id === b.dataset.b); Transfer.baixar(await this.ler(x.id), U.key(new Date(x.at))); });
    const l = m.el.querySelector('[data-limpar]');
    if (l) l.onclick = () => { m.close(); UI.confirm(`Apagar <strong>${U.plural(lista.length, 'cópia', 'cópias')}</strong> deste aparelho? Os dados do app continuam.`, async () => { await this.op('readwrite', (i, d) => { i.clear(); d.clear(); }); App.render(); UI.toast('Cópias apagadas.'); }, { danger: true, okLabel: 'Apagar' }); };
  },
  restaurar(x) {
    UI.confirm(`Voltar os dados para como estavam em <strong>${U.fmtDateTime(new Date(x.at).toISOString())}</strong>?<br><br>${U.esc(x.resumo)}.<br><br>O que mudou depois disso sai do app, mas fica guardado numa cópia nova.${Fire.wanted() ? ' Como você usa a conta FlowFire, vale para <strong>todos os seus aparelhos</strong>.' : ''}`, async () => {
      let d; try { d = await this.ler(x.id); } catch (e) { /* ilegível */ }
      if (!d) return UI.toast('Não consegui abrir esta cópia. Nada foi alterado.', 'error');
      this.antes('restaurar', () => { Transfer.aplicar(d); UI.toast('Dados restaurados.'); });
    }, { title: 'Restaurar cópia', okLabel: 'Restaurar' });
  },
};

/* Dados deixados neste navegador pelas antigas cópias do app (Enxuto e Essencial), que dividem o mesmo endereço do site.
   Só lê: os dados de lá nunca são alterados nem apagados. Depois de juntar, some da tela (volta se aquela cópia mudar). */
const Outras = {
  BASE: 'gestao-rotina-wibicam:v1', FEITAS: 'ff-outras' + CANAL_SUF,
  CANAIS: [[':enxuto', 'FlowFire Enxuto'], [':essencial', 'FlowFire Essencial'], ...(CANAL_TESTE ? [['', 'App oficial']] : [])],
  feitas() { try { return JSON.parse(localStorage.getItem(this.FEITAS)) || {}; } catch (e) { return {}; } },
  ler(suf) {
    try {
      const txt = localStorage.getItem(this.BASE + suf); if (!txt) return null;
      const s = JSON.parse(txt);
      for (const k of Store.LISTAS) s[k] = (s[k] || []).filter(x => x && !x.demo);
      return Store.temDados(s) ? { h: Fire.hash(txt), s } : null;
    } catch (e) { return null; }
  },
  lista() {
    if (Native.available() || Cloud.available()) return [];
    const f = this.feitas();
    return this.CANAIS.map(([suf, nome]) => ({ suf, nome, ...this.ler(suf) })).filter(x => x.s && f[x.suf || 'oficial'] !== x.h);
  },
  html() {
    return this.lista().map(x => `<div class="dv-antigo outra"><p><strong>Há dados do ${x.nome} neste navegador</strong> <small class="muted">${U.esc(Copias.resumo(x.s))}</small></p>
      <p class="small">${x.suf ? 'Aquela cópia acabou: agora o app é um só.' : 'Traz para o teste uma cópia dos seus dados reais. O app oficial não muda.'}</p>
      <div class="row-actions wrap"><button class="btn sm" data-act="outraJuntar" data-suf="${x.suf}">Juntar com os meus dados</button></div></div>`).join('');
  },
  /* Áudios e transcrições ficam em outro banco: copia os das gravações que vão entrar */
  async audios(suf, ids) {
    const nome = 'flowfire-audio' + suf;
    const de = await new Promise((res, rej) => {
      const r = indexedDB.open(nome); let novo = false;
      r.onupgradeneeded = () => { novo = true; r.transaction.abort(); };   // não existia: não cria
      r.onsuccess = () => res(r.result); r.onerror = () => novo ? res(null) : rej(r.error);
    });
    if (!de) return;
    try {
      for (const st of ['pedacos', 'partes', 'textos']) for (const g of ids) {
        const itens = await new Promise((res, rej) => { const r = de.transaction(st).objectStore(st).getAll(AudioDB.range([g])); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        for (const o of itens) await AudioDB.put(st, o);
      }
    } finally { de.close(); }
  },
  juntar(suf) {
    const x = this.lista().find(y => y.suf === suf); if (!x) return;
    UI.confirm(`Juntar os dados do <strong>${x.nome}</strong> com os seus?<br><br>${U.esc(Copias.resumo(x.s))}.<br><br>Nada do que você tem agora sai. Suas configurações continuam as mesmas.${Fire.wanted() ? ' O resultado vai para todos os seus aparelhos.' : ''}`, () => Copias.antes('outra', async () => {
      const la = Store.migrate(x.s), tem = new Set((S.gravacoes || []).map(g => g.id));
      try { await this.audios(suf, (la.gravacoes || []).map(g => g.id).filter(id => !tem.has(id))); }
      catch (e) { console.warn('Áudios', e); return UI.toast('Não consegui copiar os áudios daquela cópia, então não juntei nada. Tente de novo.', 'error'); }
      Store.replace(Store.juntar(S, la));
      try { localStorage.setItem(this.FEITAS, JSON.stringify({ ...this.feitas(), [suf || 'oficial']: x.h })); } catch (e) { /* sem armazenamento */ }
      App.render(); Gravador.processar(); UI.toast('Dados juntados.');
    }), { title: 'Juntar dados', okLabel: 'Juntar' });
  },
};

Object.assign(Actions, {
  outraJuntar({ suf }) { Outras.juntar(suf || ''); },
  cpVer() { Copias.abrirLista(); },
  async cpGuardar() {
    try { UI.toast(await Copias.guardar('manual') ? 'Cópia guardada neste aparelho.' : 'Ainda não há nada anotado para guardar.'); }
    catch (e) { UI.toast('Não consegui guardar a cópia. Use o backup em arquivo.', 'error'); }
  },
});
