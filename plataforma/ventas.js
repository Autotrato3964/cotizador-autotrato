/* =====================================================================
   AutoTrato · Ventas cargadas por vendedores + carpetas de Drive
   - Pestaña "Ventas nuevas": revisar, aprobar (crea la OP) o rechazar.
   - Al aprobar: OP con número siguiente, archivos a la carpeta de la OP,
     carpeta en Drive (año / mes / OP con COMERCIAL, LEGALES, GESTORIA) y CHECK.
   - Documentos generados → LEGALES; archivos de gestoría → GESTORIA.
   ===================================================================== */
"use strict";
(function () {
  const sbc = () => ATAuth.sb;
  const VT = { lista: [], sub: null, sync: {} };
  const rol = () => (ATAuth.usuario() || {}).rol;
  const revisa = () => ["admin", "administracion"].includes(rol());

  /* ---------- categorías de archivos y subcarpeta de Drive ---------- */
  const CAT_VENTA = { reserva: "Comprobante de reserva", calculador: "Calculador / cotización", dni: "DNI", dniCotitular: "DNI", servicio: "Servicio a nombre del titular",
    titulo: "Título del usado", cedula: "Cédula del usado", fotos: "Fotos del usado", otros: "Otro" };
  const GESTORIA = ["Registro / recibos de registro", "Informe de dominio", "Multas / infracciones", "Título", "Seguro", "Otro de gestoría"];
  const SCORING = "Scoring bienvenida (llamada)";
  ["Servicio a nombre del titular", "Título del usado", "Cédula del usado", "Fotos del usado", SCORING, ...GESTORIA].forEach(c => { if (!FILE_CATS.includes(c)) FILE_CATS.splice(FILE_CATS.length - 1, 0, c); });
  const LEGALES = ["Oferta de compra firmada", "Acuerdo de conformidad firmado", "Boleto de compraventa", "Carpeta de entrega"];
  /* audios de la llamada de scoring */
  Object.assign(OK_TYPES, { "audio/mpeg": "MP3", "audio/mp4": "M4A", "audio/x-m4a": "M4A", "audio/aac": "AAC", "audio/ogg": "OGG", "audio/opus": "OPUS", "audio/wav": "WAV", "audio/x-wav": "WAV", "audio/webm": "WEBM", "audio/amr": "AMR" });
  const elegirBase = window.elegirArchivo;
  window.elegirArchivo = (accept, multiple) => elegirBase(accept === undefined ? ".pdf,.jpg,.jpeg,.png,.webp,.gif,.csv,.txt,.mp3,.m4a,.aac,.ogg,.opus,.wav,.webm,.amr" : accept, multiple);
  const tipoBase = window.tipoArchivo;
  window.tipoArchivo = f => tipoBase(f) || ({ mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/opus", wav: "audio/wav", webm: "audio/webm", amr: "audio/amr" }[(f.name.split(".").pop() || "").toLowerCase()] || null);
  // con usado en la operación, GESTORIA se divide en POR TOMA (papeles del usado que entrega el cliente) y POR VENTA (lo del auto que vendemos)
  const esToma = cat => String(cat).startsWith("Usado: ") || ["Título del usado", "Cédula del usado"].includes(cat);
  const subcarpeta = (cat, o) => {
    if (o && o.tieneUsado) { if (cat === "Fotos del usado") return "gfotos"; if (esToma(cat)) return "gtoma"; if (GESTORIA.includes(cat)) return "gventa"; }
    return GESTORIA.includes(cat) || String(cat).startsWith("Usado: ") ? "gestoria" : LEGALES.includes(cat) ? "legales" : "comercial";
  };
  const VEND = { "federicocolli@autotrato.com.ar": "Fede", "marianellab@autotrato.com.ar": "Marianella", "marianelab@autotrato.com.ar": "Marianella", "natich@autotrato.com.ar": "Nati", "comercial@autotrato.com.ar": "Nati", "mfrontalini@autotrato.com.ar": "Maria" };

  /* ---------- estilos ---------- */
  const st = document.createElement("style");
  st.textContent = `.vt-badge{background:#e91e8c!important;color:#fff!important}
  .vtl{display:flex;flex-direction:column;gap:10px}.vti{background:#fff;border:1px solid var(--line);border-left:4px solid #e91e8c;border-radius:10px;padding:12px 16px;display:flex;justify-content:space-between;gap:12px;align-items:center;cursor:pointer}
  .vti.aprobada{border-left-color:#0f9f6e;opacity:.75}.vti.rechazada{border-left-color:#c00;opacity:.6}
  .vti b{display:block}.vti small{color:var(--muted)}
  .vtd table{width:100%;border-collapse:collapse;font-size:.9rem}.vtd td{padding:6px 8px;border-bottom:1px solid var(--line)}.vtd td:first-child{color:var(--muted);width:40%}
  .vtf{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.vtf a{font-size:.78rem;border:1px solid var(--line);border-radius:7px;padding:4px 8px;text-decoration:none;color:var(--ink);background:#fff}
  .drv{display:flex;flex-direction:column;gap:8px;padding:12px 14px}.drv .row{display:flex;gap:8px;flex-wrap:wrap}
  .rol-entregas #tabVentas{display:none!important}`;
  document.head.appendChild(st);

  /* ---------- pestaña y panel ---------- */
  const tabs = document.getElementById("tabs");
  const tb = document.createElement("button"); tb.setAttribute("role", "tab"); tb.dataset.v = "ventas"; tb.id = "tabVentas"; tb.setAttribute("aria-selected", "false");
  tb.innerHTML = `Ventas nuevas<span class="cnt" id="cVentas">0</span>`; tb.hidden = true;
  tabs.insertBefore(tb, tabs.children[1]);
  const panel = document.createElement("section"); panel.className = "panel"; panel.id = "v-ventas"; panel.hidden = true;
  document.querySelector("section#v-cfg").after(panel);

  const baseRender = window.render;
  window.render = function (fromData) { if (S.view === "ventas") { if (!fromData) pintarVentas(); else pintarVentas(); return; } return baseRender.apply(this, arguments); };

  async function cargarVentas() {
    if (!revisa()) return;
    const { data } = await sbc().from("ventas").select("*").order("creado", { ascending: false }).limit(300);
    VT.lista = data || [];
    const n = VT.lista.filter(v => v.estado === "nueva").length;
    document.getElementById("cVentas").textContent = n;
    tb.classList.toggle("vt-badge", n > 0);
    if (S.view === "ventas") pintarVentas();
  }
  ATAuth.requerir("operaciones").then(() => {
    if (!revisa()) return;
    tb.hidden = false; cargarVentas();
    sbc().channel("ventas-cambios").on("postgres_changes", { event: "*", schema: "public", table: "ventas" }, p => {
      if (p.eventType === "INSERT") toast("Entró una venta nueva: " + (p.new && p.new.asunto || ""), 6000);
      cargarVentas();
    }).subscribe();
  });

  const fmoney = n => n == null || n === "" ? "—" : fmtMoney(num(n), "ARS");
  function pintarVentas() {
    const el = panel; const f = VT.filtro || "nueva";
    const l = VT.lista.filter(v => f === "todas" || v.estado === f);
    el.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px;flex-wrap:wrap">
      <div class="row" style="gap:6px">${[["nueva", "Para revisar"], ["aprobada", "Aprobadas"], ["rechazada", "Rechazadas"], ["todas", "Todas"]].map(([k, t]) => `<button class="btn sm ${f === k ? "pri" : ""}" data-vf="${k}">${t}</button>`).join("")}</div>
      <span class="note">Los vendedores cargan las ventas desde "Cargar venta" en la portada.</span></div>
      ${l.length ? `<div class="vtl">${l.map(v => `<div class="vti ${v.estado}" data-vid="${v.id}"><div><b>${esc(v.asunto)}</b><small>${esc(v.vendedor_nombre || v.vendedor_email)} · ${esc(new Date(v.creado).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }))} · ${v.archivos.length} archivos${v.op_id ? " · " + esc(v.op_id.replace("op-", "OP ")) : ""}</small></div>
        <span class="chip ${v.estado === "nueva" ? "a" : v.estado === "aprobada" ? "g" : "m"}">${v.estado === "nueva" ? "Para revisar" : v.estado}</span></div>`).join("")}</div>` : `<div class="empty">No hay ventas en esta lista.</div>`}`;
    el.onclick = e => {
      const fb = e.target.closest("[data-vf]"); if (fb) { VT.filtro = fb.dataset.vf; pintarVentas(); return; }
      const it = e.target.closest("[data-vid]"); if (it) verVenta(VT.lista.find(v => v.id === it.dataset.vid));
    };
  }

  async function urlFirmada(path) { const { data } = await sbc().storage.from("ventas").createSignedUrl(path, 3600); return data && data.signedUrl; }
  async function verVenta(v) {
    if (!v) return; const d = v.datos || {};
    const fila = (k, x) => `<tr><td>${esc(k)}</td><td>${esc(x) || "—"}</td></tr>`;
    modal(`<div class="dlg wide"><div class="dh"><b>${esc(v.asunto)}</b><button class="x" data-close>×</button></div><div class="db vtd">
      <table>${fila("Vendedor", v.vendedor_nombre || v.vendedor_email)}${fila("Cliente", d.nombre)}${fila("DNI", d.dni)}${fila("Teléfono / mail", [d.tel, d.email].filter(Boolean).join(" · "))}${fila("Localidad", [d.localidad, d.provincia].filter(Boolean).join(", "))}${d.cotitular ? fila("Co-titular", d.cotitular) : ""}
      ${fila("Vehículo", (d.vehiculo || "") + " · " + (d.condicion || ""))}${fila("Precio de venta", fmoney(d.precio))}${fila("Reserva", fmoney(d.reserva))}${fila(d.efectivoInclReserva ? "Efectivo total (incl. reserva)" : "Efectivo a entregar", fmoney(d.efectivo))}
      ${fila("Crédito", d.credito ? `${fmoney(d.credito)} · ${d.banco || ""} ${d.tipoCredito || ""} · ${d.cuotas || "?"} cuotas` : "Sin crédito")}
      ${fila("Usado", d.entregaUsado === "SI" ? `${d.usado || ""} ${d.usadoDominio || ""} · toma ${fmoney(d.precioToma)}` : "No")}${fila("Origen", d.origen)}${d.obs ? fila("Observaciones", d.obs) : ""}</table>
      <div class="vtf" id="vtFiles">${v.archivos.map((f, i) => `<a href="#" data-fi="${i}">${esc(f.catNombre)}: ${esc(f.name)}</a>`).join("")}</div>
      ${v.estado !== "nueva" ? `<p class="note">Estado: <b>${esc(v.estado)}</b>${v.revisado_por ? " por " + esc(v.revisado_por) : ""}${v.nota_revision ? " · " + esc(v.nota_revision) : ""}</p>` : ""}
      </div><div class="df">${v.estado === "nueva" ? `<button class="btn" id="vtRech">Rechazar…</button><button class="btn pri" id="vtOk">Aprobar y crear OP</button>` : v.op_id ? `<button class="btn pri" id="vtAbrir">Abrir ${esc(v.op_id.replace("op-", "OP "))}</button>` : `<button class="btn" data-close>Cerrar</button>`}</div></div>`);
    document.getElementById("vtFiles").onclick = async e => { const a = e.target.closest("[data-fi]"); if (!a) return; e.preventDefault(); const u = await urlFirmada(v.archivos[+a.dataset.fi].path); if (u) window.open(u, "_blank"); };
    const ab = document.getElementById("vtAbrir"); if (ab) ab.onclick = () => { closeModal(); openOp(v.op_id); };
    const rc = document.getElementById("vtRech"); if (rc) rc.onclick = async () => {
      const nota = prompt("Motivo del rechazo (lo ve el vendedor):", ""); if (nota === null) return;
      await sbc().from("ventas").update({ estado: "rechazada", nota_revision: nota, revisado_por: ATAuth.usuario().nombre, revisado: new Date().toISOString() }).eq("id", v.id);
      closeModal(); toast("Venta rechazada"); cargarVentas();
    };
    const ok = document.getElementById("vtOk"); if (ok) ok.onclick = () => aprobar(v, ok);
  }

  /* ---------- aprobar: OP + archivos + Drive + check ---------- */
  function opDesdeVenta(v) {
    const d = v.datos || {}; const o = nuevaOp();
    o.fecha = todayISO(); o.vendedor = VEND[v.vendedor_email] || (v.vendedor_nombre || "").split(" ")[0]; o.refLead = d.origen || "";
    Object.assign(o.cliente, { nombre: d.nombre || "", dni: d.dni || "", tel: d.tel || "", email: d.email || "", localidad: d.localidad || "", provincia: d.provincia || o.cliente.provincia });
    Object.assign(o.unidad, { condicion: d.condicion || "0KM", modelo: d.vehiculo || "" });
    if (d.cotitular) { o.tieneCotitular = true; o.cotitular.nombre = d.cotitular; }
    if (d.entregaUsado === "SI") { o.tieneUsado = true; Object.assign(o.usado, { modelo: d.usado || "", dominio: d.usadoDominio || "", valor: d.precioToma }); o.tipoOp = "LLAVE X LLAVE"; }
    Object.assign(o.valores, { precio: d.precio, reserva: d.reserva, efectivo: d.efectivoInclReserva ? (Math.max(0, num(d.efectivo) - num(d.reserva)) || null) : d.efectivo, tieneCredito: !!d.credito, credito: d.credito, banco: [d.banco, d.tipoCredito].filter(Boolean).join(" "), cuotas: d.cuotas || "" });
    if (d.calc) aplicarCalc(o, d.calc, { efectivoTotal: d.efectivoInclReserva ? num(d.efectivo) : null });
    o.obs = d.obs || ""; o.ventaId = v.id;
    return o;
  }
  // vuelca los números del calculador en la operación (solo completa lo que falta en cliente/unidad/usado)
  function aplicarCalc(o, c, opt = {}) {
    const fill = (dst, src, ks) => ks.forEach(k => { if (src && src[k] != null && src[k] !== "" && !String(dst[k] || "").trim()) dst[k] = String(src[k]).toUpperCase(); });
    fill(o.cliente, c.cliente, ["nombre", "dni", "direccion", "localidad", "tel", "email"]);
    if (c.cliente && c.cliente.fnac && !o.cliente.fnac) o.cliente.fnac = c.cliente.fnac;
    fill(o.unidad, c.unidad, ["marca", "anio", "km", "color"]);
    if (!o.unidad.modelo && c.unidad) o.unidad.modelo = String(c.unidad.modelo || "").toUpperCase();
    if (c.usado) { o.tieneUsado = true; fill(o.usado, c.usado, ["marca", "modelo", "anio", "km", "color", "dominio"]); if (num(c.usado.valor)) o.usado.valor = num(c.usado.valor); }
    const v = o.valores, cv = c.valores || {};
    if (num(cv.precio)) v.precio = num(cv.precio);
    v.gastos = num(cv.gastos) || v.gastos;
    v.quebranto = num(cv.quebranto) || null;
    v.selladoManual = cv.sellado != null ? num(cv.sellado) : null;
    if (num(cv.credito)) { v.tieneCredito = true; v.credito = num(cv.credito); if (cv.banco) v.banco = String(cv.banco).toUpperCase(); }
    if (cv.cuotas) v.cuotas = String(cv.cuotas);
    if (num(cv.cuota)) v.cuota = num(cv.cuota);
    const efTot = opt.efectivoTotal != null ? opt.efectivoTotal : num(cv.efectivoTotal);
    v.efectivo = Math.max(0, efTot - num(v.reserva)) || null;
    v.saldoManual = null;
    o.calc = { ts: c.ts, montoFinal: c.totales?.montoFinal || null, saldoCancelar: c.totales?.saldoCancelar || null };
    return o;
  }
  window.ATaplicarCalc = aplicarCalc;
  async function aprobar(v, btn) {
    const base = ATDrive.idDeLink(S.cfg.driveBase);
    btn.disabled = true; btn.textContent = "Creando…";
    try {
      if (base) await ATDrive.conectar();          // primero: pide permiso a Google dentro del clic
    } catch (e) { toast("Sin Drive por ahora (" + e.message + "). La OP se crea igual y después sincronizás.", 6000); }
    try {
      const o = opDesdeVenta(v);
      o.num = await siguiente("op"); o._at = o._upd = new Date().toISOString(); o._by = o._updBy = S.uid;
      const id = "op-" + o.num;
      await S.db.doc("ops/" + id).set(o);
      btn.textContent = "Copiando archivos…";
      for (const f of v.archivos) {
        const { data: blob } = await sbc().storage.from("ventas").download(f.path);
        if (!blob) continue;
        const file = new File([blob], f.name, { type: f.type || blob.type });
        const as = await getAssets(); const r = await as.upload(file, { type: f.type || blob.type });
        const fid = "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await S.db.doc("files/" + fid).set({ opId: id, opNum: o.num, cat: CAT_VENTA[f.cat] || "Otro", name: f.name, assetId: r.id, size: f.size, type: f.type || blob.type, creado: new Date().toISOString(), por: S.uid, deVenta: true });
      }
      await sbc().from("ventas").update({ estado: "aprobada", op_id: id, revisado_por: ATAuth.usuario().nombre, revisado: new Date().toISOString() }).eq("id", v.id);
      closeModal(); toast(`OP ${o.num} creada`);
      cargarVentas(); openOp(id);
      if (base && ATDrive.conectado()) { await new Promise(r => setTimeout(r, 800)); try { await crearDrive(id, true); } catch (e) { toast("Drive: " + e.message + ". Podés reintentar desde la tarjeta Google Drive de la OP.", 7000); } }
    } catch (e) { toast("No se pudo aprobar: " + e.message, 7000); btn.disabled = false; btn.textContent = "Aprobar y crear OP"; }
  }

  /* ---------- sincronización con Drive ---------- */
  const syncDoc = id => VT.sync[id] || { folders: null, items: {} };
  async function leerSync(opId) {
    const s = await S.db.doc("drive/" + opId).get(); const d = s.exists ? clone(s.data()) : { folders: null, items: {} };
    const cur = VT.sync[opId];
    if (cur && !cur._cargando) { cur.folders = cur.folders || d.folders; cur.items = Object.assign({}, d.items, cur.items); return cur; }
    VT.sync[opId] = d; return d;
  }
  const colas = {};
  const enCola = (opId, fn) => (colas[opId] = (colas[opId] || Promise.resolve()).catch(() => {}).then(fn));
  async function nombresEn(folder) {
    const r = await ATDrive.api("files?fields=files(id,name)&pageSize=1000&includeItemsFromAllDrives=true&corpora=allDrives&q=" + encodeURIComponent(`'${folder}' in parents and trashed=false`));
    const m = {}; (r.files || []).forEach(f => m[f.name] = f.id); return m;
  }
  async function guardarSync(opId) { await S.db.doc("drive/" + opId).set(VT.sync[opId]); }
  const nombreFile = (f, i) => f.name;

  async function crearDrive(opId, conCheck) {
    const base = ATDrive.idDeLink(S.cfg.driveBase);
    if (!base) { toast("Configurá la carpeta de Drive en Ajustes"); return; }
    await ATDrive.conectar();
    const o = opById(opId) || (S.curId === opId ? S.cur : null); if (!o) return;
    const sy = await leerSync(opId);
    toast("Creando carpetas en Drive…");
    if (!sy.folders) { sy.folders = await ATDrive.estructuraOp(base, o); await guardarSync(opId); }
    await sincronizar(opId, true);
    if (conCheck && !sy.items["check"]) await enCola(opId, () => sy.items["check"] ? null : generarCheck(opId));
    await planillaOp(opId, true);
    renderOpSide();
  }
  /* ---------- respaldo en la planilla OPERACIONES GENERALES ---------- */
  async function planillaOp(opId, silencioso) {
    const o = opById(opId) || (S.curId === opId ? S.cur : null); if (!o || o.importado || !window.ATPlanilla) return;
    const sy = VT.sync[opId] || await leerSync(opId);
    try {
      const dd = docsDeOp(opId);
      const r = await ATPlanilla.sync(o, { carpeta: sy.folders && sy.folders.url, carpetaNombre: sy.folders && sy.folders.nombre,
        check: sy.items && sy.items.check ? "https://docs.google.com/spreadsheets/d/" + sy.items.check + "/edit" : "",
        oc: dd.some(d => d.tipo === "oc"), recibo: dd.some(d => d.tipo === "recibo") });
      if (!r) return;
      const nuevo = !sy.planilla || sy.planilla.fila !== r.fila;
      sy.planilla = { fila: r.fila, url: r.url, ts: new Date().toISOString() }; await guardarSync(opId);
      if (!silencioso || nuevo) toast(`OP ${o.num} ${nuevo ? "anotada" : "actualizada"} en la planilla (fila ${r.fila})`);
      if (S.curId === opId) renderOpSide();
    } catch (e) { toast("Planilla: " + e.message, 7000); }
  }
  // después de guardar una OP: si Drive está conectado, actualiza su fila en la planilla
  window.ATdespuesGuardarOp = opId => { if (ATDrive.conectado()) setTimeout(() => planillaOp(opId, true), 400); };
  function sincronizar(opId, silencioso) { return enCola(opId, () => sincronizarYa(opId, silencioso)); }
  async function sincronizarYa(opId, silencioso) {
    await ATDrive.conectar();
    const sy = VT.sync[opId] || await leerSync(opId); if (!sy.folders) return 0;
    const o = opById(opId) || (S.curId === opId ? S.cur : null); let n = 0;
    if (o && o.tieneUsado && (!sy.folders.gtoma || !sy.folders.gventa)) {
      const [t, v] = await Promise.all([ATDrive.carpeta(sy.folders.gestoria, "POR TOMA", ["Por toma", "POR TOMA USADO"]), ATDrive.carpeta(sy.folders.gestoria, "POR VENTA", ["Por venta"])]);
      sy.folders.gtoma = t.id; sy.folders.gventa = v.id; await guardarSync(opId);
    }
    // fotos del usado: COMERCIAL / <dominio del usado>
    if (o && o.tieneUsado && S.curId === opId && S.files.some(f => f.opId === opId && f.cat === "Fotos del usado")) {
      const dom = String((o.usado || {}).dominio || "").toUpperCase().replace(/\s+/g, " ").trim();
      const nom = dom ? "FOTOS " + dom : "FOTOS USADO";
      if (!sy.folders.gfotos) { const f = await ATDrive.carpeta(sy.folders.comercial, nom, dom ? [dom] : []); sy.folders.gfotos = f.id; sy.folders.gfotosNombre = nom; await guardarSync(opId); }
      else if (dom && sy.folders.gfotosNombre !== nom) { try { await ATDrive.api(`files/${sy.folders.gfotos}?fields=id`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nom }) }); sy.folders.gfotosNombre = nom; await guardarSync(opId); } catch (e) { console.warn(e); } }
    }
    const ya = {}; for (const k of ["comercial", "legales", "gestoria", "gtoma", "gventa", "gfotos"]) if (sy.folders[k]) ya[k] = await nombresEn(sy.folders[k]);
    sy.lugar = sy.lugar || {};
    // archivos de la carpeta de la OP
    const files = S.curId === opId ? S.files.filter(f => f.opId === opId) : [];
    for (const f of files) {
      const k = "file:" + f._id, sub = subcarpeta(f.cat, o);
      if (sy.items[k]) {
        // ya estaba en Drive: si ahora le corresponde POR TOMA / POR VENTA, lo mueve (una sola vez; no borra nada)
        if ((sub === "gtoma" || sub === "gventa" || sub === "gfotos") && sy.lugar[k] !== sub && sy.folders[sub]) {
          try {
            const info = await ATDrive.api(`files/${sy.items[k]}?fields=parents`);
            const prev = (info.parents || []).filter(x => x !== sy.folders[sub]).join(",");
            if (prev) await ATDrive.api(`files/${sy.items[k]}?addParents=${sy.folders[sub]}&removeParents=${prev}&fields=id`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" });
            sy.lugar[k] = sub; n++;
          } catch (e) { console.warn(e); }
        }
        continue;
      }
      try {
        if (ya[sub][f.name]) { sy.items[k] = ya[sub][f.name]; sy.lugar[k] = sub; continue; }
        const blob = await (await fetch(await window.AT_fileUrlAsync(f))).blob();
        const r = await ATDrive.subir(sy.folders[sub], blob, f.name); ya[sub][f.name] = r.id;
        sy.items[k] = r.id; sy.lugar[k] = sub; n++;
      } catch (e) { console.warn(e); }
    }
    // documentos generados → LEGALES
    for (const d of docsDeOp(opId)) {
      const k = "doc:" + d._id;
      const ver = d.edicion ? d.edicion.cuando : (d.edicionDescartada || "orig");
      sy.ver = sy.ver || {};
      if (sy.items[k]) {
        // documento corregido a mano (o vuelto al original): reemplaza el PDF en Drive con la versión nueva
        if ((sy.ver[k] || "orig") !== ver) { try { await ATDrive.reemplazar(sy.items[k], await pdfDeDoc(d)); sy.ver[k] = ver; n++; } catch (e) { console.warn(e); } }
        continue;
      }
      sy.ver[k] = ver;
      try { const nm = nombreArchivo(d); if (ya.legales[nm]) { sy.items[k] = ya.legales[nm]; continue; } const blob = await pdfDeDoc(d); const r = await ATDrive.subir(sy.folders.legales, blob, nm); sy.items[k] = r.id; ya.legales[nm] = r.id; n++; } catch (e) { console.warn(e); }
    }
    await guardarSync(opId);
    if (!silencioso || n) toast(n ? `${n} archivo${n > 1 ? "s" : ""} guardado${n > 1 ? "s" : ""} en Drive` : "Drive ya estaba al día");
    if (S.curId === opId) renderOpSide();
    return n;
  }
  window.ATsincronizar = sincronizar;

  async function pdfDeDoc(d) {
    const stage = document.getElementById("stage");
    const pages = armarHojas(d, stage);
    await document.fonts?.ready;
    const pdf = new jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    for (let i = 0; i < pages.length; i++) {
      const cv = await html2canvas(pages[i], { scale: 2, backgroundColor: "#ffffff", logging: false, useCORS: true });
      if (i) pdf.addPage();
      pdf.addImage(cv.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297, undefined, "FAST");
    }
    stage.innerHTML = "";
    return pdf.output("blob");
  }

  /* ---------- CHECK (planilla con resumen y links) ---------- */
  async function generarCheck(opId, actualizar) {
    if (!window.ExcelJS) { toast("No cargó el generador del check"); return; }
    const sy = VT.sync[opId]; const o = opById(opId); if (!sy || !o) return;
    const buf = await (await fetch("check-plantilla.xlsx?v=2")).arrayBuffer();
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    const ws = wb.worksheets[0];
    const files = S.curId === opId ? S.files.filter(f => f.opId === opId) : [];
    const urlFile = f => sy.items["file:" + f._id] ? "https://drive.google.com/file/d/" + sy.items["file:" + f._id] + "/view" : null;
    const link = cat => { const f = files.find(x => x.cat === cat && urlFile(x)); return f ? { text: f.name, hyperlink: urlFile(f) } : null; };
    const hay = cat => files.some(x => x.cat === cat);
    const docsT = t => docsDeOp(opId).filter(d => d.tipo === t).sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
    const linkDoc = t => { const d = docsT(t).find(x => sy.items["doc:" + x._id]); return d ? { text: nombreArchivo(d), hyperlink: "https://drive.google.com/file/d/" + sy.items["doc:" + d._id] + "/view" } : null; };
    const set = (ref, v) => { if (v != null && v !== "") ws.getCell(ref).value = v; };
    const v = o.valores || {}; const t = totales(o);
    set("A1", ATDrive.nombreOp(o));
    set("B4", new Date()); set("F4", { text: "Carpeta de la OP", hyperlink: sy.folders.url });
    set("D6", hay("Comprobante de reserva")); set("F6", link("Comprobante de reserva"));
    set("F7", num(v.reserva) || null);
    set("D8", hay("Calculador / cotización")); set("F8", link("Calculador / cotización"));
    set("D9", hay(SCORING)); set("F9", link(SCORING));
    set("D10", hay("Boleto de compra")); set("F10", link("Boleto de compra"));
    const dnis = files.filter(x => x.cat === "DNI");
    set("D12", dnis.length > 0); set("D13", dnis.length > 1); set("D14", dnis.length > 2); set("D15", dnis.length > 3);
    if (dnis[0] && urlFile(dnis[0])) set("F12", { text: dnis[0].name, hyperlink: urlFile(dnis[0]) });
    if (dnis[1] && urlFile(dnis[1])) set("F13", { text: dnis[1].name, hyperlink: urlFile(dnis[1]) });
    if (dnis[2] && urlFile(dnis[2])) set("F14", { text: dnis[2].name, hyperlink: urlFile(dnis[2]) });
    if (dnis[3] && urlFile(dnis[3])) set("F15", { text: dnis[3].name, hyperlink: urlFile(dnis[3]) });
    set("D16", hay("Servicio a nombre del titular")); set("F16", link("Servicio a nombre del titular"));
    if (o.tieneUsado) {
      set("F17", [o.usado.modelo, o.usado.dominio].filter(Boolean).join(" · ") + (o.usado.valor ? " · toma " + fmtMoney(num(o.usado.valor), "ARS") : ""));
      set("D18", hay("Título del usado")); set("F18", link("Título del usado"));
      const ced = files.filter(x => x.cat === "Cédula del usado"); set("D19", ced.length > 0); set("D20", ced.length > 1);
      if (ced[0] && urlFile(ced[0])) set("F19", { text: ced[0].name, hyperlink: urlFile(ced[0]) });
      if (ced[1] && urlFile(ced[1])) set("F20", { text: ced[1].name, hyperlink: urlFile(ced[1]) });
      const fotos = files.filter(x => x.cat === "Fotos del usado").length; if (fotos) set("F21", { text: fotos + " fotos en COMERCIAL", hyperlink: sy.folders.url });
    }
    if (v.tieneCredito) { set("F23", num(v.credito) || null); set("F24", v.banco); set("F25", v.cuotas ? num(v.cuotas) : null); set("F26", num(v.cuota) || null); set("F27", t.quebranto || null); }
    set("F28", t.saldo > 0 ? t.saldo : null);
    set("D31", docsT("oc").length > 0); set("F31", linkDoc("oc"));
    const recs = docsT("recibo"); set("D32", recs.length > 0);
    if (recs.length) set("F32", Object.assign(linkDoc("recibo") || { text: "" }, { text: recs.map(r => "N° " + String(r.numero || "").padStart(4, "0")).join(" · ") }));
    if (actualizar && sy.items.check) {
      // conserva lo que se cargó a mano en el check (tildes, fechas, comentarios, valores)
      try {
        const vieja = new ExcelJS.Workbook(); await vieja.xlsx.load(await ATDrive.exportar(sy.items.check, ATDrive.XLSX));
        const vw = vieja.worksheets[0];
        for (let r = 4; r <= 33; r++) for (const c of ["A", "B", "C", "D", "F"]) {
          const ov = vw.getCell(c + r).value, nc = ws.getCell(c + r);
          if (ov === null || ov === undefined || ov === "") continue;
          if (c === "D" || c === "A") { if (ov === true) nc.value = true; continue; }
          if (nc.value === null || nc.value === undefined || nc.value === "") nc.value = ov;
        }
      } catch (e) { console.warn(e); }
    }
    const out = new Blob([await wb.xlsx.writeBuffer()], { type: ATDrive.XLSX });
    if (actualizar && sy.items.check) { await ATDrive.reemplazar(sy.items.check, out); toast("Check actualizado"); return; }
    const r = await ATDrive.subir(sy.folders.comercial, out, "CHECK " + ATDrive.nombreOp(o), ATDrive.SHEET);
    sy.items["check"] = r.id; await guardarSync(opId);
    toast("Check creado en la carpeta COMERCIAL");
  }

  /* ---------- tarjeta "Drive" en la ficha de la OP ---------- */
  const sideBase = window.renderOpSide;
  window.renderOpSide = function () {
    sideBase.apply(this, arguments);
    const el = document.getElementById("opSide"); if (!el || !S.curId) return;
    const opId = S.curId;
    if (!VT.sync[opId]) { VT.sync[opId] = { folders: null, items: {}, _cargando: true }; leerSync(opId).then(() => { if (S.curId === opId) renderOpSide(); }); return; }
    const sy = VT.sync[opId]; if (sy._cargando) return;
    const base = ATDrive.idDeLink(S.cfg.driveBase);
    const pend = (S.files.filter(f => !sy.items["file:" + f._id]).length + docsDeOp(opId).filter(d => !sy.items["doc:" + d._id]).length);
    const card = document.createElement("div"); card.className = "card"; card.style.borderTop = "3px solid #0f9f6e";
    card.innerHTML = `<h3>Google Drive <span class="sub">${sy.folders ? "COMERCIAL · LEGALES · GESTORIA" : "Sin carpeta todavía"}</span></h3><div class="drv">
      ${!base ? `<div class="note">Falta configurar la carpeta principal de Drive en <b>Ajustes</b>.</div>` :
        sy.folders ? `<div class="row"><a class="btn sm" href="${esc(sy.folders.url)}" target="_blank" rel="noopener">Abrir carpeta</a><button class="btn sm ${pend ? "pri" : ""}" data-dsync>${pend ? `Guardar ${pend} pendiente${pend > 1 ? "s" : ""} en Drive` : "Al día ✓"}</button>${sy.items.check ? `<a class="btn sm" href="https://docs.google.com/spreadsheets/d/${esc(sy.items.check)}" target="_blank" rel="noopener">Abrir check</a><button class="btn sm" data-dcheck title="Vuelve a tomar los datos y archivos de la OP. Lo que tildaste o escribiste a mano en el check se conserva.">Actualizar check</button>` : `<button class="btn sm" data-dcheck>Crear check</button>`}</div>
          <div class="note">${esc(sy.folders.nombre || "")}</div>
          <div class="row" style="margin-top:6px">${sy.planilla ? `<a class="btn sm" href="${esc(sy.planilla.url)}" target="_blank" rel="noopener">Planilla: fila ${esc(sy.planilla.fila)}</a><button class="btn sm" data-dplan>Actualizar planilla</button>` : `<button class="btn sm" data-dplan>Anotar en la planilla</button>`}</div>` :
        `<button class="btn sm pri" data-dcrear>Crear carpeta en Drive</button><div class="note">Crea año / mes / OP con COMERCIAL, LEGALES y GESTORIA, sube los archivos y arma el check.</div>`}</div>`;
    el.appendChild(card);
    card.onclick = async e => {
      e.stopPropagation();
      const b = e.target.closest("button"); if (!b) return;
      b.disabled = true; const old = b.textContent; b.textContent = "Un momento…";
      try {
        if (b.hasAttribute("data-dcrear")) await crearDrive(opId, true);
        else if (b.hasAttribute("data-dsync")) await sincronizar(opId);
        else if (b.hasAttribute("data-dplan")) { await ATDrive.conectar(); await planillaOp(opId); }
        else if (b.hasAttribute("data-dcheck")) { await ATDrive.conectar(); await sincronizar(opId, true); await enCola(opId, () => generarCheck(opId, true)); renderOpSide(); }
      } catch (err) { toast("Drive: " + err.message, 6000); b.disabled = false; b.textContent = old; }
    };
  };

  /* ---------- al subir archivos o generar documentos, va solo a Drive si ya está conectado ---------- */
  const subirBase = window.subirArchivo;
  window.subirArchivo = async function (file, meta) {
    const row = await subirBase.apply(this, arguments);
    const sy = VT.sync[row.opId];
    if (sy && sy.folders && ATDrive.conectado()) {
      setTimeout(() => sincronizar(row.opId, true).catch(() => {}), 1200);
    }
    return row;
  };
  const guardarDocBase = window.guardarDoc;
  window.guardarDoc = async function (rec) {
    const id = await guardarDocBase.apply(this, arguments);
    const opId = rec && (rec.opId || (rec.opIds || [])[0]); const sy = opId && VT.sync[opId];
    if (id && sy && sy.folders && ATDrive.conectado()) setTimeout(() => sincronizar(opId, true).catch(() => {}), 1500);
    return id;
  };

  /* ---------- Ajustes: carpeta principal de Drive ---------- */
  const cfgBase = window.renderCfg;
  window.renderCfg = function () {
    cfgBase.apply(this, arguments);
    const el = document.getElementById("v-cfg"); const bar = el.querySelector(".stickybar");
    const box = document.createElement("div");
    box.innerHTML = sec("log", "Google Drive", "Carpetas", `
      <label class="f full">Link de la carpeta principal (OPERACIONES GRAL)<input id="cfgDrive" value="${esc(S.cfg.driveBase || "")}" placeholder="https://drive.google.com/drive/folders/..."><span class="hint">Adentro se crean solas las carpetas del año (2027), los 12 meses y cada operación con COMERCIAL, LEGALES y GESTORIA.</span></label>
      <label class="f full">Link de la carpeta de comprobantes de Administración<input id="cfgDriveAdm" value="${esc(S.cfg.driveAdmin || "https://drive.google.com/drive/folders/1MHLciMQdmtFk57p_CQ_uozuSQMu0b720")}"><span class="hint">Adentro se crea sola la carpeta de cada mes (ej: 12 - DICIEMBRE 2026) con los comprobantes cargados en Administración.</span></label>
      <label class="f full">Carpeta de las planillas OPERACIONES GENERALES<input id="cfgPlanCarp" value="${esc(S.cfg.planillasCarpeta || "https://drive.google.com/drive/folders/1TPsUZpignUOkY_pQCjads1qNGBiDXzpM")}"><span class="hint">Cada OP nueva se anota sola en la planilla "OPERACIONES GENERALES" de su año. Si la del año no existe, la crea acá con las mismas columnas.</span></label>
      ${[new Date().getFullYear(), new Date().getFullYear() + 1].map(y => `<label class="f">Planilla ${y} (opcional)<input data-planilla="${y}" value="${esc((S.cfg.planillas || {})[y] || "")}" placeholder="https://docs.google.com/spreadsheets/d/..."><span class="hint">Pegá el link si no se llama "OPERACIONES GENERALES ${y}".</span></label>`).join("")}
      <div class="row"><button class="btn sm" id="cfgDriveCon" type="button">${ATDrive.conectado() ? "Drive conectado ✓" : "Conectar mi Google Drive"}</button></div>`);
    bar.before(box.firstElementChild);
    const rb = document.createElement("div");
    rb.innerHTML = sec("log", "Respaldo", "Seguridad", `
      <div class="row" style="align-items:center;gap:14px"><button class="btn sm" id="cfgBackup" type="button">Descargar respaldo completo</button><span class="note" id="cfgBackupN"></span></div>
      <span class="hint">Descarga un archivo con todas las operaciones, pagos, documentos, administración y ventas cargadas (sin los archivos adjuntos, que están en Drive y en la base). Guardalo una vez por semana en un lugar seguro hasta tener copias automáticas.</span>`);
    bar.before(rb.firstElementChild);
    document.getElementById("cfgBackup").onclick = async e => {
      const b = e.target, n = document.getElementById("cfgBackupN"); b.disabled = true;
      try {
        const sb = ATAuth.sb, todo = { fecha: new Date().toISOString(), datos: [], ventas: [] };
        for (const t of ["datos", "ventas"]) {
          for (let i = 0; ; i += 1000) {
            n.textContent = `Leyendo ${t}… ${todo[t].length}`;
            const { data, error } = await sb.from(t).select("*").range(i, i + 999);
            if (error) throw error; todo[t].push(...data); if (data.length < 1000) break;
          }
        }
        const blob = new Blob([JSON.stringify(todo)], { type: "application/json" });
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `respaldo-plataforma-autotrato-${todayISO()}.json`; document.body.appendChild(a); a.click(); a.remove();
        n.textContent = `Listo: ${todo.datos.length} registros y ${todo.ventas.length} ventas.`;
      } catch (x) { n.textContent = "No se pudo descargar: " + (x.message || x); }
      b.disabled = false;
    };
    const fb = document.createElement("div");
    fb.innerHTML = sec("doc", "Firma de recibos", "Imagen", `
      <div class="row" style="align-items:center;gap:14px"><span id="cfgFirmaPrev">${S.firma ? `<img src="${S.firma}" style="height:50px;background:#fff;border:1px solid #ddd;border-radius:6px;padding:4px">` : "<i>Sin firma cargada</i>"}</span>
      <button class="btn sm" id="cfgFirma" type="button">${S.firma ? "Cambiar firma" : "Subir firma"}</button></div>
      <span class="hint">Se guarda en la base de la plataforma (no en el repositorio público) y sale impresa en los recibos sobre "AUTOTRATO SAS".</span>`);
    bar.before(fb.firstElementChild);
    document.getElementById("cfgFirma").onclick = () => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
      inp.onchange = () => { const f = inp.files[0]; if (!f) return; const img = new Image(); const url = URL.createObjectURL(f);
        img.onload = async () => { const k = Math.min(1, 420 / img.width, 160 / img.height); const c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          const d = c.toDataURL("image/png"); try { await S.db.doc("meta/firma").set({ img: d }); S.firma = d; toast("Firma guardada"); window.renderCfg(); } catch (e) { toast("No se pudo guardar la firma"); } };
        img.src = url; };
      inp.click();
    };
    document.getElementById("cfgDriveCon").onclick = async e => { try { await ATDrive.conectar(); e.target.textContent = "Drive conectado ✓"; } catch (err) { toast(err.message); } };
    const save = document.getElementById("bCfg"); const orig = save.onclick;
    save.onclick = async () => {
      const link = document.getElementById("cfgDrive").value.trim();
      if (link && !ATDrive.idDeLink(link)) { toast("El link de Drive no es válido"); return; }
      const adm = document.getElementById("cfgDriveAdm").value.trim();
      if (adm && !ATDrive.idDeLink(adm)) { toast("El link de la carpeta de comprobantes no es válido"); return; }
      const pc = document.getElementById("cfgPlanCarp").value.trim();
      if (pc && !ATDrive.idDeLink(pc)) { toast("El link de la carpeta de planillas no es válido"); return; }
      const planillas = Object.assign({}, S.cfg.planillas || {});
      for (const i of document.querySelectorAll("[data-planilla]")) { const v = i.value.trim(); if (v && !ATPlanilla.idSheet(v)) { toast("El link de la planilla " + i.dataset.planilla + " no es válido"); return; } if (v) planillas[i.dataset.planilla] = v; else delete planillas[i.dataset.planilla]; }
      S.cfg = Object.assign({}, S.cfg, { driveBase: link, driveAdmin: adm, planillasCarpeta: pc, planillas }); await orig();
    };
  };
})();
