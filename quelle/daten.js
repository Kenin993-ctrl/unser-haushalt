// Anmeldung und gemeinsame Datenbank (Firebase). Wird zu seite/daten.js gebündelt: npm install && npm run build
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, terminate, clearIndexedDbPersistence, connectFirestoreEmulator } from 'firebase/firestore';

const NAMES = ['accounts', 'holdings', 'tx', 'budget', 'goals', 'history', 'savings', 'settings'];
const SYNC = 'haushalt-abgeglichen';
const $ = id => document.getElementById(id);
const cfg = window.KONFIG || {};
const plain = x => x && typeof x === 'object' && !Array.isArray(x);
const after = (ms, f) => new Promise((ok, no) => setTimeout(() => f(ok, no), ms));

const TEXT = {
  'auth/network-request-failed': 'Keine Verbindung. Bist du online?',
  'auth/too-many-requests': 'Zu viele Versuche. Warte ein paar Minuten.',
  'auth/user-disabled': 'Dieses Konto ist gesperrt.',
};

function start() {
  const app = initializeApp(cfg);
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const fs = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (cfg.emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  }
  const col = c => collection(fs, 'haushalte', 'unser', c);

  // Ohne Internet merkt sich Firebase die Änderung und schickt sie später. Die Seite wartet darauf höchstens 3 Sekunden.
  const save = p => {
    let late = false;
    p.catch(e => { if (late) dispatchEvent(new CustomEvent('haushalt-fehler', { detail: e })); });
    return Promise.race([p, after(3000, ok => { late = true; ok(); })]);
  };
  const db = {
    collection: c => ({
      // Nach dem ersten vollständigen Abgleich genügt der gespeicherte Stand zum Anzeigen
      onSnapshot: (f, err) => onSnapshot(col(c), { includeMetadataChanges: true }, s =>
        f({ docs: s.docs, size: s.size, metadata: { fromCache: s.metadata.fromCache && !localStorage.getItem(SYNC) } }), err),
      doc: id => {
        const ref = id ? doc(col(c), id) : doc(col(c));
        return {
          set: d => save(setDoc(ref, d, { merge: true })),
          update: d => save(updateDoc(ref, d)),
          delete: () => save(deleteDoc(ref)),
        };
      },
    }),
  };

  async function load(next, now) {
    if (!navigator.onLine) throw Error('offline');
    const ops = [];
    for (const c of NAMES) {
      for (const [id, d] of Object.entries(next[c] || {})) ops.push(b => b.set(doc(col(c), id), d));
      for (const id of Object.keys(now[c] || {})) if (!next[c]?.[id]) ops.push(b => b.delete(doc(col(c), id)));
    }
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(fs);
      ops.slice(i, i + 400).forEach(f => f(b));
      await Promise.race([b.commit(), after(20000, (_, no) => no(Error('zeit')))]);
    }
  }

  async function logout() {
    localStorage.removeItem(SYNC);
    await signOut(auth);
    // Auch die Kopie auf diesem Gerät löschen
    try { await terminate(fs); await clearIndexedDbPersistence(fs); } catch {}
    location.reload();
  }

  const msg = t => { $('lmsg').textContent = t; };
  $('lf').onsubmit = async e => {
    e.preventDefault();
    $('lgo').disabled = true;
    msg('');
    try { await signInWithEmailAndPassword(auth, $('lmail').value.trim(), $('lpass').value); }
    catch (x) { msg(TEXT[x.code] || 'E-Mail oder Passwort stimmt nicht.'); }
    $('lgo').disabled = false;
  };
  $('lfg').onclick = async () => {
    const mail = $('lmail').value.trim();
    if (!mail) return msg('Trag oben zuerst deine E-Mail ein.');
    try { await sendPasswordResetEmail(auth, mail); msg('Wenn es das Konto gibt, kommt gleich eine E-Mail. Schau auch im Spam nach.'); }
    catch (x) { msg(TEXT[x.code] || 'Das hat nicht geklappt. Stimmt die E-Mail?'); }
  };

  return new Promise(ok => onAuthStateChanged(auth, u => {
    $('login').hidden = !!u;
    if (u) { $('lpass').value = ''; ok({ db, mail: u.email, logout, load }); }
  }));
}

let ready;
if (cfg.apiKey && cfg.projectId) ready = start();
else {
  ready = new Promise(() => {});
  $('login').hidden = false;
  $('lgo').disabled = $('lfg').disabled = true;
  $('lmsg').textContent = 'Die Website ist noch nicht mit der Datenbank verbunden.';
}

window.haushalt = {
  ready,
  synced: () => localStorage.setItem(SYNC, '1'),
  dump: data => JSON.stringify({ app: 'haushalt', version: 1, data }),
  check(text) {
    const b = JSON.parse(text);
    if (b?.app !== 'haushalt' || !plain(b.data)) throw Error('format');
    const out = {};
    for (const n of NAMES) if (b.data[n] !== undefined) {
      if (!plain(b.data[n]) || !Object.values(b.data[n]).every(plain)) throw Error('format');
      out[n] = b.data[n];
    }
    return out;
  },
  load: async (next, now) => (await ready).load(next, now),
};
