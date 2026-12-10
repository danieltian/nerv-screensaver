export const IDB = {
  db: null,
  open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open('nerv-audio', 1);
        r.onupgradeneeded = () => {
          r.result.createObjectStore('slots');
        };
        r.onsuccess = () => {
          IDB.db = r.result;
          res(true);
        };
        r.onerror = () => res(false);
      } catch (e) {
        res(false);
      }
    });
  },
  st(mode) {
    return IDB.db.transaction('slots', mode).objectStore('slots');
  },
  put(k, v) {
    return new Promise(res => {
      try {
        const q = IDB.st('readwrite').put(v, k);
        q.onsuccess = () => res(true);
        q.onerror = () => res(false);
      } catch (e) {
        res(false);
      }
    });
  },
  del(k) {
    return new Promise(res => {
      try {
        const q = IDB.st('readwrite').delete(k);
        q.onsuccess = () => res(true);
        q.onerror = () => res(false);
      } catch (e) {
        res(false);
      }
    });
  },
  all() {
    return new Promise(res => {
      try {
        const out = {},
          q = IDB.st('readonly').openCursor();
        q.onsuccess = () => {
          const c = q.result;
          if (c) {
            out[c.key] = c.value;
            c.continue();
          } else res(out);
        };
        q.onerror = () => res({});
      } catch (e) {
        res({});
      }
    });
  },
};
export const LS = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? d : v;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  },
};
