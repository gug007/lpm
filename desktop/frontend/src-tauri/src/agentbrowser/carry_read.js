async () => {
  const LARGEST = 4 << 20;
  const done = (request) =>
    new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => reject(request.error);
    });
  // Keys, files and dates don't survive as JSON, so a database holding one is
  // left out whole.
  const plain = (value) =>
    value === null ||
    ["string", "number", "boolean"].includes(typeof value) ||
    (Array.isArray(value) && value.every(plain)) ||
    (typeof value === "object" &&
      Object.getPrototypeOf(value) === Object.prototype &&
      Object.values(value).every((v) => v === undefined || plain(v)));
  const database = async (name) => {
    const db = await done(indexedDB.open(name));
    try {
      const stores = [];
      for (const store of db.objectStoreNames) {
        const at = db.transaction(store).objectStore(store);
        const [keys, values] = await Promise.all([done(at.getAllKeys()), done(at.getAll())]);
        if (!keys.every(plain) || !values.every(plain)) return null;
        stores.push({
          name: store,
          keyPath: at.keyPath,
          autoIncrement: at.autoIncrement,
          indexes: [...at.indexNames].map((index) => {
            const { name, keyPath, unique, multiEntry } = at.index(index);
            return { name, keyPath, unique, multiEntry };
          }),
          records: keys.map((key, i) => [key, values[i]]),
        });
      }
      const kept = { name, version: db.version, stores };
      return JSON.stringify(kept).length > LARGEST ? null : kept;
    } finally {
      db.close();
    }
  };
  let local = [];
  try {
    local = Object.entries(localStorage);
  } catch {}
  const databases = [];
  try {
    for (const { name } of await indexedDB.databases()) {
      const kept = await database(name).catch(() => null);
      if (kept) databases.push(kept);
    }
  } catch {}
  return { local, databases };
}
