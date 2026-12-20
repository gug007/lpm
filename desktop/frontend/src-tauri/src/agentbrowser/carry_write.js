async ({ local, databases }) => {
  for (const [key, value] of local) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  const database = ({ name, version, stores }) =>
    new Promise((resolve) => {
      const opening = indexedDB.open(name, version);
      opening.onerror = opening.onblocked = resolve;
      opening.onupgradeneeded = () => {
        for (const { name: store, keyPath, autoIncrement, indexes } of stores) {
          if (opening.result.objectStoreNames.contains(store)) continue;
          const made = opening.result.createObjectStore(store, { keyPath, autoIncrement });
          for (const { name: index, keyPath: path, unique, multiEntry } of indexes) {
            made.createIndex(index, path, { unique, multiEntry });
          }
        }
      };
      opening.onsuccess = () => {
        const db = opening.result;
        const there = stores.filter(({ name: store }) => db.objectStoreNames.contains(store));
        const finish = () => {
          db.close();
          resolve();
        };
        if (!there.length) return finish();
        const writing = db.transaction(
          there.map(({ name: store }) => store),
          "readwrite",
        );
        writing.oncomplete = writing.onerror = writing.onabort = finish;
        for (const { name: store, records } of there) {
          const at = writing.objectStore(store);
          for (const [key, value] of records) {
            if (at.keyPath === null) at.put(value, key);
            else at.put(value);
          }
        }
      };
    });
  for (const kept of databases) await database(kept).catch(() => {});
  return true;
}
