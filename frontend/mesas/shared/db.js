/* IndexedDB helper (no libs) */

function idbOpen(dbName, version, upgradeCb){
  return new Promise((resolve,reject)=>{
    const req = indexedDB.open(dbName, version);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = (e) => upgradeCb(req.result, e.oldVersion, e.newVersion);
    req.onsuccess = () => resolve(req.result);
  });
}

function txDone(tx){
  return new Promise((resolve,reject)=>{
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function openVoteDB({mesaId, electionId}){
  const dbName = `inpolsa_votacion_${electionId}_${mesaId}`;
  const db = await idbOpen(dbName, 1, (db)=>{
    const votes = db.createObjectStore('votes', { keyPath: 'vote_uuid' });
    votes.createIndex('by_synced', 'synced');
    votes.createIndex('by_codigo', 'codigo');
    votes.createIndex('by_ts', 'timestamp');
    db.createObjectStore('meta', { keyPath: 'key' });
    db.createObjectStore('incidencias', { keyPath: 'vote_uuid' });
  });
  return db;
}

export async function metaGet(db, key){
  const tx = db.transaction('meta','readonly');
  const store = tx.objectStore('meta');
  const req = store.get(key);
  const val = await new Promise((res,rej)=>{
    req.onsuccess=()=>res(req.result?req.result.value:null);
    req.onerror=()=>rej(req.error);
  });
  await txDone(tx);
  return val;
}

export async function metaSet(db, key, value){
  const tx = db.transaction('meta','readwrite');
  tx.objectStore('meta').put({key, value});
  await txDone(tx);
}

export async function addVote(db, vote){
  const tx = db.transaction('votes','readwrite');
  tx.objectStore('votes').put(vote);
  await txDone(tx);
}

export async function listVotes(db){
  const tx = db.transaction('votes','readonly');
  const store = tx.objectStore('votes');
  const req = store.getAll();
  const rows = await new Promise((res,rej)=>{
    req.onsuccess=()=>res(req.result||[]);
    req.onerror=()=>rej(req.error);
  });
  await txDone(tx);
  return rows;
}

export async function listVotesBySynced(db, synced){
  const tx = db.transaction('votes','readonly');
  const idx = tx.objectStore('votes').index('by_synced');
  const req = idx.getAll(synced);
  const rows = await new Promise((res,rej)=>{
    req.onsuccess=()=>res(req.result||[]);
    req.onerror=()=>rej(req.error);
  });
  await txDone(tx);
  return rows;
}

export async function hasCodigoVoted(db, codigo){
  const tx = db.transaction('votes','readonly');
  const idx = tx.objectStore('votes').index('by_codigo');
  const req = idx.getAll(codigo);
  const rows = await new Promise((res,rej)=>{
    req.onsuccess=()=>res(req.result||[]);
    req.onerror=()=>rej(req.error);
  });
  await txDone(tx);
  return rows.length > 0;
}

export async function markVotesSynced(db, voteUuids){
  const tx = db.transaction('votes','readwrite');
  const store = tx.objectStore('votes');
  for(const uuid of voteUuids){
    const req = store.get(uuid);
    const row = await new Promise((res,rej)=>{
      req.onsuccess=()=>res(req.result||null);
      req.onerror=()=>rej(req.error);
    });
    if(row){
      row.synced = true;
      store.put(row);
    }
  }
  await txDone(tx);
}

export async function markIncidencia(db, {vote_uuid, status, motivo, codigo}){
  const tx = db.transaction('incidencias','readwrite');
  tx.objectStore('incidencias').put({vote_uuid, status, motivo, codigo, ts: new Date().toISOString()});
  await txDone(tx);
}

export async function listIncidencias(db){
  const tx = db.transaction('incidencias','readonly');
  const req = tx.objectStore('incidencias').getAll();
  const rows = await new Promise((res,rej)=>{
    req.onsuccess=()=>res(req.result||[]);
    req.onerror=()=>rej(req.error);
  });
  await txDone(tx);
  return rows;
}

export function votesToCSV(votes){
  const header = [
    'election_id','mesa_id','dispositivo_id','vote_uuid','codigo','curso','personero_id','contralor_id','timestamp','synced'
  ];
  const escape = (v) => {
    const s = (v===null||v===undefined)?'' : String(v);
    if(/[",\n]/.test(s)) return '"'+s.replace(/"/g,'""')+'"';
    return s;
  };
  const lines = [header.join(',')];
  for(const v of votes){
    lines.push([
      v.election_id, v.mesa_id, v.dispositivo_id, v.vote_uuid, v.codigo, v.curso||'', v.personero_id, v.contralor_id, v.timestamp, v.synced
    ].map(escape).join(','));
  }
  return lines.join('\n');
}
