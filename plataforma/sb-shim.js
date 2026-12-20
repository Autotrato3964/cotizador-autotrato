/* AutoTrato · conecta Gestión de operaciones con Supabase.
   Expone window.claude.use("db" | "user" | "assets" | "downloads") con la misma forma
   que usaba la herramienta, guardando todo en la tabla public.datos y el bucket "archivos". */
(function () {
  "use strict";
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  const freeze = o => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  const err = (code, message) => Object.assign(new Error(message || code), { code });

  let dbPromise = null;
  function crearDB() {
    const sb = ATAuth.sb;
    const store = new Map();        // "col/id" -> data
    const subs = new Set();
    let listo = false;
    const notify = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });
    const snapDoc = (id, d) => ({ id, exists: d !== undefined, data: () => d === undefined ? undefined : freeze(clone(d)), metadata: { fromCache: false, hasPendingWrites: false } });

    async function cargar() {
      let desde = 0; const paso = 1000;
      for (;;) {
        const { data, error } = await sb.from("datos").select("col,id,data").range(desde, desde + paso - 1);
        if (error) throw err(error.code || "load_failed", error.message);
        data.forEach(r => store.set(r.col + "/" + r.id, r.data));
        if (data.length < paso) break;
        desde += paso;
      }
      listo = true; notify();
    }
    sb.channel("datos-cambios")
      .on("postgres_changes", { event: "*", schema: "public", table: "datos" }, p => {
        const r = p.new && p.new.col ? p.new : p.old;
        if (!r || !r.col) return;
        const k = r.col + "/" + r.id;
        if (p.eventType === "DELETE") { if (store.has(k)) { store.delete(k); notify(); } }
        else if (JSON.stringify(store.get(k)) !== JSON.stringify(p.new.data)) { store.set(k, p.new.data); notify(); }
      })
      .subscribe();
    const cargando = cargar();

    const split = path => { const p = path.split("/"); return { col: p[0], id: p[1] }; };
    const coll = path => {
      const q = { path, _w: [], _o: null,
        where(f, op, v) { const c = Object.assign({}, q); c._w = [...q._w, [f, op, v]]; return c; },
        orderBy(f, d) { const c = Object.assign({}, q); c._o = [f, d]; return c; },
        limit() { return q; },
        async get() { await cargando; return run(q); },
        onSnapshot(next, onErr) {
          const f = () => { if (listo) next(run(q)); };
          subs.add(f);
          cargando.then(f, e => onErr && onErr(e));
          return () => subs.delete(f);
        },
        doc(id) { return docRef(path + "/" + (id || Math.random().toString(36).slice(2, 12))); },
        async add(d) { const r = q.doc(); await r.set(d); return r; } };
      return q;
    };
    const cmp = (a, op, b) => op === "==" ? a === b : op === "!=" ? a !== b : op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : op === ">=" ? a >= b : op === "in" ? (b || []).includes(a) : op === "array-contains" ? (a || []).includes(b) : true;
    const run = q => {
      let docs = [...store.entries()].filter(([k]) => k.startsWith(q.path + "/") && k.split("/").length === 2)
        .filter(([, v]) => q._w.every(([f, op, val]) => cmp(v[f], op, val))).map(([k, v]) => snapDoc(k.split("/")[1], v));
      if (q._o) { const [f, d] = q._o; docs.sort((a, b) => (String(a.data()[f]) < String(b.data()[f]) ? -1 : 1) * (d === "desc" ? -1 : 1)); }
      return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false } };
    };
    const docRef = path => {
      const { col, id } = split(path);
      return { id, path,
        async get() { await cargando; return snapDoc(id, store.get(path)); },
        async set(d) {
          const data = clone(d);
          const { error } = await sb.from("datos").upsert({ col, id, data }, { onConflict: "col,id" });
          if (error) throw err(error.code === "42501" ? "permission-denied" : (error.code || "write_failed"), error.message);
          store.set(path, data); notify();
        },
        async update(d) { const cur = store.get(path) || {}; return this.set(Object.assign(clone(cur), clone(d))); },
        async delete() {
          const { error } = await sb.from("datos").delete().eq("col", col).eq("id", id);
          if (error) throw err(error.code || "delete_failed", error.message);
          store.delete(path); notify();
        },
        async acquire() { return { acquired: true }; },
        onSnapshot(next, onErr) {
          const f = () => { if (listo) next(snapDoc(id, store.get(path))); };
          subs.add(f);
          cargando.then(f, e => onErr && onErr(e));
          return () => subs.delete(f);
        },
        collection(p) { return coll(path + "/" + p); } };
    };
    return { doc: docRef, collection: coll };
  }

  /* --- usuario --- */
  const userApi = {
    async id() { return (ATAuth.usuario() || {}).email || null; },
    async profiles(ids) {
      const { data } = await ATAuth.sb.rpc("nombres");
      const m = {}; (data || []).forEach(r => m[r.email] = { name: r.nombre });
      const out = {}; ids.forEach(i => out[i] = m[i] || { name: "" });
      return out;
    }
  };

  /* --- archivos (bucket privado, URL firmadas) --- */
  const firmadas = {};
  const pidiendo = new Set();
  window.AT_fileUrl = f => {
    if (f._local) return f._local;
    const id = f.assetId; if (!id) return "";
    const c = firmadas[id];
    if (c && c.exp > Date.now()) return c.url;
    if (!pidiendo.has(id)) {
      pidiendo.add(id);
      ATAuth.sb.storage.from("archivos").createSignedUrl(id, 3600).then(({ data }) => {
        pidiendo.delete(id);
        if (data && data.signedUrl) { firmadas[id] = { url: data.signedUrl, exp: Date.now() + 50 * 60000 }; if (typeof render === "function") render(true); }
      });
    }
    return "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
  };
  window.AT_fileUrlAsync = async f => {
    if (f._local) return f._local;
    const { data, error } = await ATAuth.sb.storage.from("archivos").createSignedUrl(f.assetId, 3600);
    if (error) throw error; return data.signedUrl;
  };
  const assetsApi = {
    async upload(file, opt) {
      const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
      const d = new Date();
      const path = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await ATAuth.sb.storage.from("archivos").upload(path, file, { contentType: (opt && opt.type) || file.type, upsert: false });
      if (error) throw err("upload_failed", error.message);
      return { id: path, sizeBytes: file.size, contentType: (opt && opt.type) || file.type };
    },
    async delete(id) { await ATAuth.sb.storage.from("archivos").remove([id]); return { deleted: true }; }
  };

  window.claude = {
    async use(name) {
      await ATAuth.requerir("operaciones", "Gestión de operaciones");
      if (name === "db") { if (!dbPromise) dbPromise = Promise.resolve(crearDB()); return dbPromise; }
      if (name === "user") return userApi;
      if (name === "assets") return assetsApi;
      throw err("unavailable", name + " no disponible");   // downloads: la herramienta descarga directo
    }
  };
})();
