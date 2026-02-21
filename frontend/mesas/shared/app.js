import {
  openMesaDB,
  getMeta,
  setMeta,
  putVote,
  listVotes,
  markVotesSynced,
  addIncidencia,
  listIncidencias,
  votesToCSV
} from './db.js';

const qs = (sel, el=document) => el.querySelector(sel);
const qsa = (sel, el=document) => Array.from(el.querySelectorAll(sel));

const state = {
  config: null,
  voters: null,
  candidatos: null,
  db: null,
  codigo: '',
  voter: null,
  personero: null,
  contralor: null,
  adminAuthed: false,
  lastPin: null
};

function setTheme(theme){
  if(!theme) return;
  const r = document.documentElement;
  if(theme.background) r.style.setProperty('--bg', theme.background);
  if(theme.primary) r.style.setProperty('--primary', theme.primary);
  if(theme.accent) r.style.setProperty('--accent', theme.accent);
}

function showToast(msg, type=''){
  const t = qs('#toast');
  t.textContent = msg;
  t.classList.toggle('danger', type==='danger');
  t.classList.toggle('ok', type==='ok');
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 1800);
}

function fmtNowISO(){
  // Keep local timezone offset
  const d = new Date();
  const tz = -d.getTimezoneOffset();
  const sign = tz >= 0 ? '+' : '-';
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2,'0');
  const hh = pad(tz/60);
  const mm = pad(tz%60);
  const iso = d.toISOString().replace('Z','');
  return iso + sign + hh + ':' + mm;
}

function uuid(){
  if(crypto?.randomUUID) return crypto.randomUUID();
  // fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15) >> 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

async function loadJSON(path){
  const res = await fetch(path, {cache:'no-store'});
  if(!res.ok) throw new Error('No pude cargar ' + path);
  return await res.json();
}

function setHeader(){
  const c = state.config;
  qs('#title').textContent = c.ui?.titulo || 'Votación Escolar 2026';
  qs('#subtitle').textContent = c.ui?.subtitulo || 'Personería y Contraloría';
  qs('#mesaBadge').textContent = `${c.mesa_id} · ${c.dispositivo_id}`;
  const logo = qs('#logo');
  logo.src = c.ui?.escudo_path || '../shared/assets/escudo-placeholder.svg';
  logo.alt = 'Escudo';
}

function route(to){
  window.location.hash = to;
}

function currentRoute(){
  return (window.location.hash || '#inicio').replace('#','');
}

function render(){
  const r = currentRoute();
  qsa('[data-page]').forEach(p => p.classList.add('hidden'));
  qs(`[data-page="${r}"]`)?.classList.remove('hidden');

  // update online badge
  qs('#onlineDot').classList.toggle('ok', navigator.onLine);
  qs('#onlineText').textContent = navigator.onLine ? 'Con internet' : 'Sin internet';

  if(r==='inicio') renderInicio();
  if(r==='personero') renderPersonero();
  if(r==='contralor') renderContralor();
  if(r==='admin') renderAdmin();
}

async function mesaIsClosed(){
  return (await getMeta(state.db,'mesa_closed')) === true;
}

async function setMesaClosed(val){
  await setMeta(state.db,'mesa_closed', !!val);
  await setMeta(state.db,'mesa_closed_at', val ? fmtNowISO() : null);
}

async function codeAlreadyVoted(codigo){
  const votes = await listVotes(state.db, { election_id: state.config.election_id });
  return votes.some(v => String(v.codigo) === String(codigo));
}

function normalizeCode(s){
  return String(s||'').trim();
}

function voterForCode(code){
  return state.voters?.[code] || null;
}

async function renderInicio(){
  const codeEl = qs('#code');
  const nameEl = qs('#voterName');
  const errEl = qs('#inicioError');
  const contBtn = qs('#btnContinuar');

  errEl.textContent = '';

  // if closed
  if(await mesaIsClosed()){
    qs('#inicioClosed').classList.remove('hidden');
    qs('#inicioOpen').classList.add('hidden');
    contBtn.disabled = true;
    return;
  }
  qs('#inicioClosed').classList.add('hidden');
  qs('#inicioOpen').classList.remove('hidden');

  codeEl.textContent = state.codigo || '—';

  const code = normalizeCode(state.codigo);
  let ok = false;
  if(code.length>0){
    const v = voterForCode(code);
    if(!v){
      nameEl.textContent = 'Código no encontrado en esta mesa.';
      nameEl.classList.add('danger');
      ok = false;
    } else if(await codeAlreadyVoted(code)){
      nameEl.textContent = `⚠️ ${v.nombre} (${v.curso || 's/c'}) ya votó en esta mesa.`;
      nameEl.classList.add('danger');
      ok = false;
    } else {
      nameEl.textContent = `${v.nombre}${v.curso ? ' · '+v.curso : ''}`;
      nameEl.classList.remove('danger');
      ok = true;
      state.voter = v;
    }
  } else {
    nameEl.textContent = 'Digite su código para iniciar.';
    nameEl.classList.remove('danger');
    state.voter = null;
  }

  contBtn.disabled = !ok;
}

function setupKeypad(){
  qsa('[data-key]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if(await mesaIsClosed()){
        showToast('Mesa cerrada. Solo Admin.', 'danger');
        return;
      }
      const k = btn.getAttribute('data-key');
      if(k==='back'){
        state.codigo = state.codigo.slice(0,-1);
      } else if(k==='clear'){
        state.codigo = '';
      } else {
        // limit length
        if(state.codigo.length < 14) state.codigo += k;
      }
      await renderInicio();
    });
  });

  qs('#btnContinuar').addEventListener('click', async () => {
    const code = normalizeCode(state.codigo);
    const v = voterForCode(code);
    if(!v){
      showToast('Código no válido', 'danger');
      return;
    }
    if(await codeAlreadyVoted(code)){
      showToast('Este código ya votó', 'danger');
      return;
    }
    state.voter = v;
    state.personero = null;
    state.contralor = null;
    route('personero');
  });

  qs('#btnAdmin').addEventListener('click', () => {
    route('admin');
  });
}

function candidateCard(c, selectedId, onPick){
  const b = document.createElement('button');
  b.className = 'candidate' + (c.id===selectedId ? ' selected' : '');
  b.type = 'button';
  b.innerHTML = `
    <div class="candidate-top">
      <div class="candidate-name">${escapeHTML(c.nombre)}</div>
      ${c.is_blank ? '<span class="pill">BLANCO</span>' : `<span class="pill">${escapeHTML(c.curso||'')}</span>`}
    </div>
    <div class="candidate-id">${escapeHTML(c.id)}</div>
  `;
  b.addEventListener('click', () => onPick(c.id));
  return b;
}

function escapeHTML(s){
  return String(s||'').replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
}

function renderPersonero(){
  const wrap = qs('#personeroList');
  wrap.innerHTML = '';
  const list = state.candidatos.personeria;
  for(const c of list){
    wrap.appendChild(candidateCard(c, state.personero, (id)=>{
      state.personero = id;
      renderPersonero();
    }));
  }
  qs('#btnConfirmarPersonero').disabled = !state.personero;
}

function renderContralor(){
  const wrap = qs('#contralorList');
  wrap.innerHTML = '';
  const list = state.candidatos.contraloria;
  for(const c of list){
    wrap.appendChild(candidateCard(c, state.contralor, (id)=>{
      state.contralor = id;
      renderContralor();
    }));
  }
  qs('#btnRegistrarVoto').disabled = !(state.contralor && state.personero);
}

function setupVotingButtons(){
  qs('#btnBackToInicio').addEventListener('click', ()=>{
    state.codigo=''; state.voter=null; state.personero=null; state.contralor=null;
    route('inicio');
  });

  qs('#btnConfirmarPersonero').addEventListener('click', ()=>{
    if(!state.personero) return;
    route('contralor');
  });

  qs('#btnBackToPersonero').addEventListener('click', ()=>{
    route('personero');
  });

  qs('#btnRegistrarVoto').addEventListener('click', async ()=>{
    if(!state.personero || !state.contralor) return;
    const code = normalizeCode(state.codigo);
    const v = voterForCode(code);
    if(!v){
      showToast('Código no válido', 'danger');
      route('inicio');
      return;
    }
    if(await codeAlreadyVoted(code)){
      showToast('Este código ya votó', 'danger');
      route('inicio');
      return;
    }

    const vote = {
      election_id: state.config.election_id,
      mesa_id: state.config.mesa_id,
      dispositivo_id: state.config.dispositivo_id,
      vote_uuid: uuid(),
      codigo: code,
      curso: v.curso || '',
      personero_id: state.personero,
      contralor_id: state.contralor,
      timestamp: fmtNowISO(),
      synced: false
    };

    await putVote(state.db, vote);

    showToast('✅ Voto registrado', 'ok');

    // reset to inicio
    state.codigo=''; state.voter=null; state.personero=null; state.contralor=null;
    route('inicio');
  });
}

function setupRouting(){
  window.addEventListener('hashchange', render);
}

async function adminLoginFlow(){
  const pin = qs('#adminPin').value.trim();
  if(pin !== state.config.admin_pin){
    showToast('PIN incorrecto', 'danger');
    return false;
  }
  state.adminAuthed = true;
  state.lastPin = pin;
  return true;
}

async function renderAdmin(){
  const lock = qs('#adminLocked');
  const panel = qs('#adminPanel');
  if(!state.adminAuthed){
    lock.classList.remove('hidden');
    panel.classList.add('hidden');
    return;
  }
  lock.classList.add('hidden');
  panel.classList.remove('hidden');

  const votes = await listVotes(state.db, { election_id: state.config.election_id });
  const pending = votes.filter(v=>!v.synced).length;
  const synced = votes.filter(v=>v.synced).length;
  const rejected = (await listIncidencias(state.db)).length;

  qs('#adminCounts').innerHTML = `
    <div class="stat"><div class="statNum">${votes.length}</div><div class="statLabel">Total local</div></div>
    <div class="stat"><div class="statNum">${pending}</div><div class="statLabel">Pendientes sync</div></div>
    <div class="stat"><div class="statNum">${synced}</div><div class="statLabel">Sincronizados</div></div>
    <div class="stat"><div class="statNum">${rejected}</div><div class="statLabel">Incidencias</div></div>
  `;

  const closed = await mesaIsClosed();
  qs('#mesaStatus').textContent = closed ? 'CERRADA' : 'ABIERTA';
  qs('#mesaStatus').classList.toggle('danger', closed);
  qs('#btnCerrarMesa').textContent = closed ? 'Reabrir mesa' : 'Cerrar mesa';

  // Show incidencias
  const inc = await listIncidencias(state.db);
  const incWrap = qs('#incList');
  incWrap.innerHTML = '';
  if(inc.length===0){
    incWrap.innerHTML = '<div class="muted">Sin incidencias.</div>';
  } else {
    for(const it of inc.slice(-50).reverse()){
      const div = document.createElement('div');
      div.className = 'inc-row';
      div.innerHTML = `<div><b>${escapeHTML(it.codigo||'')}</b> · ${escapeHTML(it.motivo||'')}</div><div class="muted">${escapeHTML(it.timestamp||'')}</div>`;
      incWrap.appendChild(div);
    }
  }
}

function setupAdminButtons(){
  qs('#btnAdminBack').addEventListener('click', ()=>{
    route('inicio');
  });

  qs('#btnAdminLogin').addEventListener('click', async ()=>{
    const ok = await adminLoginFlow();
    if(ok) render();
  });

  qs('#btnCerrarMesa').addEventListener('click', async ()=>{
    const closed = await mesaIsClosed();
    if(!closed){
      if(!confirm('¿Seguro que quieres CERRAR la mesa? No se podrán registrar más votos.')) return;
      await setMesaClosed(true);
      showToast('Mesa cerrada', 'ok');
    } else {
      if(!confirm('¿Reabrir la mesa? (Solo usar si es necesario)')) return;
      await setMesaClosed(false);
      showToast('Mesa abierta', 'ok');
    }
    render();
  });

  qs('#btnExportCSV').addEventListener('click', async ()=>{
    const votes = await listVotes(state.db, { election_id: state.config.election_id });
    const csv = votesToCSV(votes);
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8'});
    const a = document.createElement('a');
    const safeMesa = (state.config.mesa_id||'MXX').toLowerCase();
    const filename = `urna_${safeMesa}_${state.config.election_id}.csv`;
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    showToast('CSV exportado', 'ok');
  });

  qs('#btnSync').addEventListener('click', async ()=>{
    const api = (state.config.sync?.api_base_url||'').trim();
    if(!api || api.includes('TU-API')){
      showToast('Configura api_base_url en config.json', 'danger');
      return;
    }
    if(!navigator.onLine){
      showToast('No hay internet. Conecta y reintenta.', 'danger');
      return;
    }
    if(!(await mesaIsClosed())){
      if(!confirm('Recomendado: sincronizar con la mesa CERRADA. ¿Continuar igual?')) return;
    }

    const votes = await listVotes(state.db, { election_id: state.config.election_id });
    const pending = votes.filter(v=>!v.synced);
    if(pending.length===0){
      showToast('No hay votos pendientes', 'ok');
      return;
    }

    qs('#syncStatus').textContent = 'Sincronizando...';

    const payload = {
      admin_pin: state.lastPin,
      election_id: state.config.election_id,
      mesa_id: state.config.mesa_id,
      dispositivo_id: state.config.dispositivo_id,
      app_version: '1.0.0',
      sent_at: fmtNowISO(),
      votes: pending.map(v => ({
        vote_uuid: v.vote_uuid,
        codigo: v.codigo,
        curso: v.curso || '',
        personero_id: v.personero_id,
        contralor_id: v.contralor_id,
        timestamp: v.timestamp
      }))
    };

    try{
      const res = await fetch(api.replace(/\/$/,'') + '/sync', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(()=>null);
      if(!res.ok || !data){
        qs('#syncStatus').textContent = 'Error al sincronizar.';
        showToast('Error al sincronizar', 'danger');
        return;
      }
      if(!data.ok){
        qs('#syncStatus').textContent = data.error || 'Error.';
        showToast(data.error || 'Error', 'danger');
        return;
      }

      const inserted = [];
      for(const r of (data.results||[])){
        if(r.status === 'inserted') inserted.push(r.vote_uuid);
        else if(r.status?.startsWith('duplicate') || r.status==='invalid'){
          await addIncidencia(state.db, {
            codigo: (pending.find(p=>p.vote_uuid===r.vote_uuid)?.codigo) || '',
            motivo: r.status,
            timestamp: fmtNowISO()
          });
        }
      }
      await markVotesSynced(state.db, inserted);

      qs('#syncStatus').textContent = `Insertados: ${data.inserted} · Duplicados: ${data.duplicates} · Inválidos: ${data.invalid}`;
      showToast('Sync completo', 'ok');
      render();
    } catch(e){
      qs('#syncStatus').textContent = 'Error de red.';
      showToast('Error de red', 'danger');
    }
  });
}

function registerSW(){
  // SW only works on HTTPS or localhost
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
  }
}

async function init(){
  try{
    state.config = await loadJSON('./config.json');
    state.voters = await loadJSON('./voters.json');
    state.candidatos = await loadJSON('../shared/candidatos.json');

    setTheme(state.config.theme);
    setHeader();

    state.db = await openMesaDB(state.config.mesa_id);

    setupKeypad();
    setupVotingButtons();
    setupAdminButtons();
    setupRouting();

    registerSW();

    if(!window.location.hash) window.location.hash = '#inicio';
    render();

    window.addEventListener('online', render);
    window.addEventListener('offline', render);

  } catch(e){
    console.error(e);
    qs('#fatal').classList.remove('hidden');
    qs('#fatal').textContent = 'Error cargando configuración o censo. Revisa config.json / voters.json.';
  }
}

init();
