// Google Calendar simulado em memória, com as respostas da API v3 que o app usa.
const g = { cals: {}, evs: {}, n: 0, calls: [], off: null, cair: false, tokens: new Set(['tok-cal', 'tok-android']) };
const EMAIL = 'lider@exemplo.com';
const ISO_OK = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d([+-]\d\d:\d\d|Z)?$/;
function reset() { g.cals = { [EMAIL]: { id: EMAIL, summary: EMAIL, primary: true, accessRole: 'owner', selected: true } }; g.evs = { [EMAIL]: {} }; g.calls = []; g.off = null; }
reset();
async function rota(route) {
  const req = route.request(), url = new URL(req.url()), m = req.method(), p = decodeURIComponent(url.pathname).replace('/calendar/v3', '');
  if (url.hostname === 'accounts.google.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  if (!url.pathname.startsWith('/calendar/v3')) return route.fulfill({ status: 404, json: {} });
  if (g.cair) return route.abort('internetdisconnected');
  g.calls.push(m + ' ' + p);
  const erro = (status, message, reason) => route.fulfill({ status, json: { error: { code: status, message, errors: [{ reason }] } } });
  if (!g.tokens.has((req.headers().authorization || '').replace('Bearer ', ''))) return erro(401, 'Invalid Credentials', 'authError');
  if (g.off) return erro(...g.off);
  if (p === '/users/me/calendarList') return route.fulfill({ json: { items: Object.values(g.cals) } });
  if (p === '/calendars' && m === 'POST') { const b = JSON.parse(req.postData()), id = `cal${++g.n}@group.calendar.google.com`; g.cals[id] = { id, summary: b.summary, description: b.description, accessRole: 'owner', selected: true, doApp: true }; g.evs[id] = {}; return route.fulfill({ json: { id, summary: b.summary } }); }
  const x = p.match(/^\/calendars\/([^/]+)(\/events)?(?:\/([^/]+))?$/); if (!x) return erro(400, 'rota não simulada ' + p);
  const [, cal, ev, id] = x; if (!g.cals[cal]) return erro(404, 'Not Found', 'notFound');
  if (!ev) { if (m === 'DELETE') { delete g.cals[cal]; delete g.evs[cal]; return route.fulfill({ status: 204, body: '' }); } return erro(400, 'x'); }
  if (m !== 'GET' && !g.cals[cal].doApp) return erro(403, 'Insufficient Permission', 'insufficientPermissions');   // calendar.app.created: só escreve no que o app criou
  const E = g.evs[cal];
  if (m === 'GET') {
    const de = Date.parse(url.searchParams.get('timeMin')), ate = Date.parse(url.searchParams.get('timeMax') || '9999-01-01'), tam = 2, pg = Number(url.searchParams.get('pageToken') || 0);   // páginas pequenas: o app precisa seguir nextPageToken
    const t = v => Date.parse(v.dateTime || v.date + 'T00:00:00-03:00');
    const l = Object.values(E).filter(e => e.status !== 'cancelled' && t(e.end) > de && t(e.start) < ate);
    return route.fulfill({ json: { items: l.slice(pg, pg + tam), ...(pg + tam < l.length ? { nextPageToken: String(pg + tam) } : {}) } });
  }
  if (m === 'DELETE') { if (!E[id] || E[id].status === 'cancelled') return erro(410, 'Resource has been deleted', 'deleted'); E[id].status = 'cancelled'; return route.fulfill({ status: 204, body: '' }); }
  const b = JSON.parse(req.postData()), eid = id || b.id;
  if (!/^[a-v0-9]{5,1024}$/.test(eid || '')) return erro(400, 'Invalid resource id value.', 'invalid');
  if (!ISO_OK.test(b.start.dateTime) || !ISO_OK.test(b.end.dateTime)) return erro(400, 'Bad date', 'invalid');
  if (m === 'POST' && E[eid]) return erro(409, 'The requested identifier already exists.', 'duplicate');
  if (m === 'PUT' && !E[eid]) return erro(404, 'Not Found', 'notFound');
  E[eid] = { status: 'confirmed', ...b, id: eid };
  return route.fulfill({ json: E[eid] });
}
const nosso = () => Object.values(g.cals).find(c => c.doApp);
const doApp = () => { const c = nosso(); return c ? Object.values(g.evs[c.id]).filter(e => e.status !== 'cancelled').sort((a, b) => a.start.dateTime.localeCompare(b.start.dateTime)) : []; };
/* Google Identity Services simulado (roda na página): __gisNega = pessoa fecha a janela; __gisFalta = desmarcou uma permissão */
const gis = () => {
  window.google = { accounts: { oauth2: { initTokenClient: cfg => ({ requestAccessToken: o => { window.__gis = (window.__gis || []).concat([{ ...o, scope: cfg.scope }]);
    setTimeout(() => window.__gisNega ? cfg.error_callback({ type: 'popup_closed' }) : cfg.callback({ access_token: 'tok-cal', expires_in: 3599, scope: window.__gisFalta ? cfg.scope.split(' ')[0] : cfg.scope }), 20); } }) } } };
};
module.exports = { g, reset, rota, nosso, doApp, gis, EMAIL };
