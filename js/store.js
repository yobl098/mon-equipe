// Un seul enregistrement chiffré dans IndexedDB.
function run(mode, fn) {
  return new Promise((ok, ko) => {
    const open = indexedDB.open('mon-equipe', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('coffre');
    open.onerror = () => ko(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('coffre', mode);
      const req = fn(tx.objectStore('coffre'));
      tx.oncomplete = () => { db.close(); ok(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); ko(tx.error); };
    };
  });
}
export const load = () => run('readonly', (s) => s.get('etat'));
export const save = (record) => run('readwrite', (s) => s.put(record, 'etat'));
export const wipe = () => run('readwrite', (s) => s.delete('etat'));
