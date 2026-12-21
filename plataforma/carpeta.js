/* Carpeta de entrega + datos faltantes de la operación */
(function () {
  const FAQS = { contado: "Contado", galicia: "Galicia", icbc: "ICBC", nacion: "Nación", santander: "Santander", supervielle: "Supervielle", prendo: "Prendo", credicuotas: "Credicuotas", fca: "FCA (Fiat)" };
  const sinAc = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

  function faqSugerida(o) {
    const v = o.valores || {};
    if (!v.tieneCredito || !num(v.credito)) return { k: "contado" };
    const b = sinAc((v.banco || "") + " " + (v.bancoTexto || ""));
    if (b.includes("FINSZO") || b.includes("FINZO")) return { k: "", elegir: ["galicia", "icbc"], nota: "Crédito por FINSZO: elegí si es Galicia o ICBC." };
    for (const k of ["galicia", "icbc", "nacion", "santander", "supervielle", "prendo", "credicuotas"]) if (b.includes(k.toUpperCase())) return { k };
    const fiat = /FIAT/.test(sinAc((o.unidad.marca || "") + " " + (o.unidad.modelo || "")));
    if (b.includes("FCA") || (b.includes("FABRICA") && fiat)) return { k: "fca" };
    if (b.includes("FABRICA")) return { k: "", nota: "Crédito de fábrica de otra marca: todavía no hay preguntas frecuentes para esa financiera." };
    return { k: "", nota: "No hay preguntas frecuentes cargadas para esta entidad." };
  }

  // todo lo que falta para los documentos de la operación (sin repetir)
  function faltaTodo(o) {
    const tipos = ["oc", "ac", "check_venta", "caratula_venta"].concat(o.tieneUsado ? ["check_toma", "caratula_toma"] : []);
    const vistos = new Set(), out = [];
    tipos.forEach(t => faltantes(o, t).forEach(m => { const k = m.p || m.l; if (!vistos.has(k)) { vistos.add(k); out.push(m); } }));
    return out;
  }
  const inputsFalta = l => l.filter(m => m.p).map(m => `<label class="f">${esc(m.l)}<input data-falta="${esc(m.p)}" data-t="${m.t || ""}" type="${m.t === "date" ? "date" : "text"}" ${m.t === "money" ? 'inputmode="decimal" data-money' : ""}></label>`).join("");
  async function guardarCompletado(o, extra) {
    const nb = clone(o); delete nb._id;
    document.querySelectorAll("[data-falta]").forEach(i => { if (!i.value.trim()) return; setPath(nb, i.dataset.falta, i.dataset.t === "date" ? i.value : i.dataset.t === "money" ? parseMoney(i.value) : i.value.trim().toUpperCase()); });
    if (extra) extra(nb);
    nb._upd = new Date().toISOString(); nb._updBy = S.uid || null;
    await S.db.doc("ops/" + S.curId).set(nb);
    const r = Object.assign(nb, { _id: S.curId });
    if (!S.dirty) S.cur = clone(r);
    return r;
  }

  function modalFaltan() {
    const o = completarOp(opById(S.curId), S.pagos, S.files);
    const l = faltaTodo(o), otros = l.filter(m => !m.p);
    modal(`<div class="dlg"><div class="dh"><b>Datos que faltan · OP ${esc(o.num)}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note" style="margin-bottom:8px">Son los datos que necesitan la oferta, el acuerdo, los checks y las carátulas. Lo que ya se puede deducir (marca, año, fecha de reserva, tasa) se completa solo.</div>
      ${otros.length ? `<div class="warnbox"><ul>${otros.map(m => `<li>${esc(m.l)}</li>`).join("")}</ul></div>` : ""}
      <div class="grid2">${inputsFalta(l)}</div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="fzOk">Guardar</button></div></div>`);
    $("#fzOk").onclick = async e => {
      e.target.disabled = true;
      try { await guardarCompletado(o); closeModal(); toast("Datos guardados"); renderOp(); }
      catch (err) { e.target.disabled = false; toast("No se pudo guardar: " + (err && (err.code || err.message))); }
    };
  }

  /* ---------- carpeta de entrega ---------- */
  const PARTES = [
    ["caratula_venta", "Carátula de venta"], ["ac", "Acuerdo de conformidad"], ["check_venta", "Check de entrega"],
    ["garantia", "Garantía de usados (2 copias; la completa y firma el cliente)"], ["faq", "Preguntas frecuentes"],
    ["caratula_toma", "Carátula de toma"], ["check_toma", "Check de toma"]
  ];
  let pdfLibP = null;
  const cargarPdfLib = () => pdfLibP || (pdfLibP = window.PDFLib ? Promise.resolve() : new Promise((ok, mal) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"; s.onload = ok; s.onerror = () => { pdfLibP = null; mal(new Error("No cargó el armador de PDF")); }; document.head.appendChild(s); }));

  function modalCarpeta() {
    const o = completarOp(opById(S.curId), S.pagos, S.files), mod = modalidad(o), fq = faqSugerida(o);
    const usadoVendido = /USADO/i.test(o.unidad.condicion || "");
    const def = { caratula_venta: 1, ac: 1, check_venta: 1, garantia: usadoVendido, faq: 1, caratula_toma: o.tieneUsado, check_toma: o.tieneUsado };
    const l = faltaTodo(o), otros = l.filter(m => !m.p);
    const v = o.valores;
    modal(`<div class="dlg wide"><div class="dh"><b>Carpeta de entrega · OP ${esc(o.num)} · ${esc(clean(o.cliente.nombre))}</b><button class="x" data-close>×</button></div>
      <div class="db">
        <div class="grid2">
          <label class="f">Tipo de compra<input value="${esc(mod.n)}" disabled></label>
          <label class="f">Lugar de entrega<input id="ceLugar" value="${esc(o.cliente.localidad || "")}"></label>
          <label class="f">Preguntas frecuentes<select id="ceFaq"><option value="">Sin preguntas frecuentes</option>${Object.entries(FAQS).map(([k, n]) => `<option value="${k}" ${k === fq.k ? "selected" : ""}>${n}</option>`).join("")}</select>${fq.nota ? `<span class="hint" style="color:#b45309">${esc(fq.nota)}</span>` : ""}</label>
          ${v.tieneCredito ? `<label class="f">Entidad (como figura en el acuerdo)<input id="gEnt" value="${esc(v.bancoTexto || entidadTxt(o))}"></label>` : ""}
        </div>
        <div class="card" style="margin:10px 0;padding:10px 14px"><b style="font-size:13px">Qué lleva, en este orden</b>
          <div style="display:flex;flex-direction:column;gap:4px;margin-top:6px">${PARTES.map(([k, n]) => `<label class="toggle"><input type="checkbox" data-parte="${k}" ${def[k] ? "checked" : ""} ${(k.endsWith("toma") && !o.tieneUsado) ? "disabled" : ""}> ${esc(n)}</label>`).join("")}</div></div>
        ${l.length ? `<div class="warnbox"><b>Faltan datos.</b> Completalos acá y se guardan en la operación; lo que quede vacío sale en blanco.${otros.length ? `<ul>${otros.map(m => `<li>${esc(m.l)}</li>`).join("")}</ul>` : ""}<div class="grid2" style="margin-top:8px">${inputsFalta(l)}</div></div>` : `<div class="okbox">Datos completos.</div>`}
        <div class="note">Los documentos quedan también en el historial de la OP, y el PDF completo se guarda en la carpeta de la OP (Drive → LEGALES si está conectada).</div>
      </div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="ceOk">Armar carpeta de entrega</button></div></div>`);
    $("#ceOk").onclick = e => armar(e.target, o);
  }

  async function armar(btn, o0) {
    if (!window.html2canvas) { toast("No cargó el generador de PDF. Recargá la página."); return; }
    const partes = [...document.querySelectorAll("[data-parte]")].filter(i => i.checked && !i.disabled).map(i => i.dataset.parte);
    if (!partes.length) { toast("Elegí al menos un documento"); return; }
    const faq = $("#ceFaq").value, lugar = $("#ceLugar").value.trim(), ent = $("#gEnt");
    btn.disabled = true; btn.textContent = "Guardando datos…";
    let o;
    try { o = await guardarCompletado(o0, nb => { if (ent) nb.valores.bancoTexto = ent.value.trim(); if (nb.valores.tieneCredito && !nb.valores.tasa) nb.valores.tasa = tasaDe(nb.valores.banco); }); }
    catch (e) { btn.disabled = false; btn.textContent = "Armar carpeta de entrega"; toast("No se pudieron guardar los datos: " + (e && (e.code || e.message))); return; }
    try {
      btn.textContent = "Armando PDF…";
      await cargarPdfLib();
      const { PDFDocument } = PDFLib;
      const out = await PDFDocument.create();
      const stage = $("#stage"); await document.fonts?.ready;
      const hoy = todayISO(), snap = clean0(o);
      for (const k of partes) {
        if (k === "garantia" || k === "faq") {
          const f = k === "garantia" ? "garantia-usados" : faq; if (!f) continue;
          const src = await PDFDocument.load(await (await fetch("faq/" + f + ".pdf")).arrayBuffer());
          const copias = k === "garantia" ? 2 : 1;   // la garantía va por duplicado (una para el cliente, otra para la carpeta)
          for (let c = 0; c < copias; c++) (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
          continue;
        }
        const extra = k === "ac" ? { pagos: clone(S.pagos || []) } : k.startsWith("check") ? { lugar, resp: S.cfg.responsable } : {};
        const rec = { tipo: k, opId: S.curId, opNum: o.num, cliente: clean(o.cliente.nombre), fecha: hoy, creado: new Date().toISOString(), por: S.uid || null, snap, extra, carpeta: true };
        try { rec._id = await guardarDoc(rec); } catch (e) { console.warn("[carpeta] no se guardó en historial", e); }
        for (const pg of armarHojas(rec, stage)) {
          const cv = await html2canvas(pg, { scale: 1.7, backgroundColor: "#ffffff", logging: false, useCORS: true });
          const jpg = await out.embedJpg(await (await fetch(cv.toDataURL("image/jpeg", 0.85))).arrayBuffer());
          out.addPage([595.28, 841.89]).drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 });
        }
      }
      stage.innerHTML = "";
      const bytes = await out.save();
      const nombre = `CARPETA DE ENTREGA - OP ${o.num} ${clean(o.cliente.nombre).toUpperCase()}.pdf`.replace(/[\\/:*?"<>|]/g, "");
      const file = new File([bytes], nombre, { type: "application/pdf" });
      // descarga
      const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
      // carpeta de la OP (y Drive → LEGALES)
      btn.textContent = "Guardando en la carpeta…";
      try { await subirArchivo(file, { cat: "Carpeta de entrega" }); } catch (e) { toast("El PDF se descargó, pero no se pudo guardar en la carpeta: " + (e.message || e), 6000); }
      closeModal(); toast("Carpeta de entrega lista");
      if (window.ATDrive && ATDrive.conectado && ATDrive.conectado() && window.ATsincronizar) { try { await window.ATsincronizar(S.curId, true); } catch (e) { console.warn(e); } }
      renderOp();
    } catch (e) {
      console.error(e); toast("Error al armar la carpeta: " + (e && e.message), 6000);
      btn.disabled = false; btn.textContent = "Armar carpeta de entrega";
    }
  }

  /* ---------- traer números del calculador (mismo navegador) ---------- */
  function modalCalc() {
    let c = null; try { c = JSON.parse(localStorage.getItem("at_calc") || "null"); } catch (e) {}
    const o = opById(S.curId);
    if (!c) { toast("No hay un cálculo guardado en este navegador. Abrí el calculador, completá la cotización y volvé.", 6000); return; }
    const prop = window.ATaplicarCalc(clone(o), c);
    const t0 = totales(o), t1 = totales(prop), M = n => fmtMoney(n, o.moneda);
    const filas = [["Precio unidad", o.valores.precio, prop.valores.precio], ["Gastos de retiro", o.valores.gastos, prop.valores.gastos], ["Quebranto", t0.quebranto, t1.quebranto], ["Sellado", t0.sellado, t1.sellado],
      ["Crédito", t0.credito, t1.credito], ["Cuotas", o.valores.cuotas, prop.valores.cuotas], ["Cuota promedio", o.valores.cuota, prop.valores.cuota], ["Usado", t0.usado, t1.usado],
      ["Dinero total (con reserva)", t0.efectivo, t1.efectivo], ["Valor total", t0.total + t0.quebranto + t0.sellado, t1.total + t1.quebranto + t1.sellado]];
    const otroCli = c.cliente && c.cliente.dni && clean(o.cliente.dni) && c.cliente.dni !== String(o.cliente.dni).replace(/\D/g, "");
    modal(`<div class="dlg"><div class="dh"><b>Números del calculador · OP ${esc(o.num)}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note">Cálculo del ${esc(new Date(c.ts).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }))} · cliente ${esc(c.cliente?.nombre || "—")} · ${esc([c.unidad?.marca, c.unidad?.modelo].filter(Boolean).join(" "))}</div>
      ${otroCli ? `<div class="warnbox"><b>Ojo:</b> el DNI del calculador (${esc(c.cliente.dni)}) no es el de esta operación (${esc(o.cliente.dni)}).</div>` : ""}
      <table class="g" style="width:100%;margin-top:8px"><tr><th></th><th class="r">En la operación</th><th class="r">Del calculador</th></tr>
      ${filas.map(([l, a, b]) => `<tr${String(a ?? "") !== String(b ?? "") ? ' style="background:#fff7ed"' : ""}><td>${l}</td><td class="r">${typeof a === "number" ? esc(M(a)) : esc(a ?? "—")}</td><td class="r"><b>${typeof b === "number" ? esc(M(b)) : esc(b ?? "—")}</b></td></tr>`).join("")}</table>
      <div class="note" style="margin-top:6px">Se mantiene la reserva cargada (${esc(M(t0.reserva))}); el efectivo se calcula como dinero total menos reserva. Datos del cliente y la unidad solo se completan si están vacíos.</div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="ccOk">Usar estos números</button></div></div>`);
    $("#ccOk").onclick = async e => {
      e.target.disabled = true;
      try { const nb = clone(prop); delete nb._id; nb._upd = new Date().toISOString(); nb._updBy = S.uid || null; await S.db.doc("ops/" + S.curId).set(nb); if (!S.dirty) S.cur = Object.assign(nb, { _id: S.curId }); closeModal(); toast("Números del calculador cargados"); renderOp(); }
      catch (err) { e.target.disabled = false; toast("No se pudo guardar: " + (err && (err.code || err.message))); }
    };
  }

  if (!FILE_CATS.includes("Carpeta de entrega")) FILE_CATS.splice(FILE_CATS.length - 1, 0, "Carpeta de entrega");
  window.ATcarpeta = { modalCarpeta, modalFaltan, faqSugerida, faltaTodo };

  const base = window.renderOpSide;
  window.renderOpSide = function () {
    base.apply(this, arguments);
    const el = $("#opSide"); if (!el || !S.cur || !S.curId) return;
    const o = completarOp(S.cur, S.pagos, S.files), l = faltaTodo(o);
    const card = document.createElement("div");
    card.className = "card"; card.style.borderTop = "3px solid " + (l.length ? "#f59e0b" : "#16a34a");
    card.innerHTML = `<h3>Carpeta de entrega <span class="sub">${esc(modalidad(o).n)}</span></h3>
      <div style="padding:10px 14px;display:flex;flex-direction:column;gap:8px">
        ${l.length ? `<div class="note"><b style="color:#b45309">Faltan ${l.length} dato${l.length > 1 ? "s" : ""}</b> para los documentos: ${esc(l.slice(0, 4).map(m => m.l.toLowerCase()).join(", "))}${l.length > 4 ? "…" : ""}</div><button class="btn sm" id="ceFalta">Completar datos</button>` : `<div class="note" style="color:#15803d">Datos completos para los documentos.</div>`}
        <button class="btn sm" id="ceCalc">Traer números del calculador</button>
        <button class="btn pri" id="ceArmar">Armar carpeta de entrega (PDF)</button></div>`;
    el.prepend(card);
    const f = card.querySelector("#ceFalta"); if (f) f.onclick = modalFaltan;
    card.querySelector("#ceArmar").onclick = modalCarpeta;
    card.querySelector("#ceCalc").onclick = modalCalc;
  };
})();

/* Eliminar una operación completa (solo admin: comercial y María) */
(function () {
  async function datosDeOp(o) {
    const sb = ATAuth.sb, id = o._id;
    const q = async col => { const { data, error } = await sb.from("datos").select("id,data").eq("col", col).eq("data->>opId", id); if (error) throw error; return data; };
    const [docs, files] = await Promise.all([q("docs"), q("files")]);
    const { data: cnt } = await sb.from("datos").select("data").eq("col", "meta").eq("id", "counters").maybeSingle();
    let venta = null;
    if (o.ventaId) { const r = await sb.from("ventas").select("id,archivos").eq("id", o.ventaId).maybeSingle(); venta = r.data || null; }
    return { docs, files, counters: (cnt && cnt.data) || {}, venta };
  }

  async function modalEliminar() {
    const o = opById(S.curId); if (!o) return;
    let info;
    try { info = await datosDeOp(o); } catch (e) { toast("No se pudo leer la operación: " + (e.message || e)); return; }
    const recibos = info.docs.filter(d => d.data.tipo === "recibo").map(d => num(d.data.numero)).filter(Boolean).sort((a, b) => b - a);
    const esUltima = num(info.counters.op) === num(o.num);
    let recLibera = 0; { let tope = num(info.counters.recibo); while (recibos.includes(tope)) { recLibera++; tope--; } }
    modal(`<div class="dlg"><div class="dh"><b>Eliminar OP ${esc(o.num)} · ${esc(clean(o.cliente.nombre))}</b><button class="x" data-close>×</button></div>
      <div class="db">
        <div class="warnbox"><b>Esto no se puede deshacer.</b> Se borra de la plataforma:<ul>
          <li>La operación con todos sus datos y pagos</li>
          <li>${info.docs.length} documento${info.docs.length === 1 ? "" : "s"} del historial y ${info.files.length} archivo${info.files.length === 1 ? "" : "s"} adjunto${info.files.length === 1 ? "" : "s"}</li>
          <li>Ficha del usado, rentabilidad y comisión del vendedor</li></ul>
          La carpeta de Drive <b>no se borra</b>: eliminala a mano si hace falta.</div>
        ${info.venta ? `<label class="toggle"><input type="checkbox" id="elVenta" checked> Eliminar también la venta cargada por el vendedor (${(info.venta.archivos || []).length} archivo${(info.venta.archivos || []).length === 1 ? "" : "s"})</label>` : ""}
        ${esUltima ? `<label class="toggle"><input type="checkbox" id="elNum" checked> Liberar el número: la próxima operación vuelve a ser la ${esc(o.num)}${recLibera ? ` (y el próximo recibo vuelve al N° ${String(num(info.counters.recibo) - recLibera + 1).padStart(4, "0")})` : ""}</label>` : `<div class="note">No es la última operación, así que el número ${esc(o.num)} queda sin usar.</div>`}
        <label class="f" style="margin-top:10px">Para confirmar, escribí el número de la operación<input id="elConf" inputmode="numeric" placeholder="${esc(o.num)}"></label>
      </div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn" id="elOk" style="background:#dc2626;border-color:#dc2626;color:#fff" disabled>Eliminar definitivamente</button></div></div>`);
    $("#elConf").oninput = e => { $("#elOk").disabled = String(e.target.value).trim() !== String(o.num); };
    $("#elOk").onclick = async e => {
      const b = e.target; b.disabled = true; b.textContent = "Eliminando…";
      const sb = ATAuth.sb, id = o._id, avisos = [];
      const del = async (col, ids) => { if (!ids.length) return; const { error } = await sb.from("datos").delete().eq("col", col).in("id", ids); if (error) throw error; };
      try {
        // 1) archivos del bucket y sus registros
        const paths = info.files.map(f => f.data.assetId).filter(Boolean);
        if (paths.length) { const { error } = await sb.storage.from("archivos").remove(paths); if (error) avisos.push("algunos archivos adjuntos"); }
        await del("files", info.files.map(f => f.id));
        await del("docs", info.docs.map(d => d.id));
        for (const col of ["pagos", "drive", "usados", "rent"]) await del(col, [id]);
        // 2) comisión del mes
        const { data: liqs } = await sb.from("datos").select("id,data").eq("col", "liq");
        for (const l of liqs || []) if (l.data && l.data.items && l.data.items[id]) { const nd = clone(l.data); delete nd.items[id]; await S.db.doc("liq/" + l.id).set(nd); }
        // 3) venta del vendedor
        if (info.venta && $("#elVenta") && $("#elVenta").checked) {
          const vp = (info.venta.archivos || []).map(a => a.path).filter(Boolean);
          if (vp.length) { const { error } = await sb.storage.from("ventas").remove(vp); if (error) avisos.push("archivos de la venta"); }
          const { error } = await sb.from("ventas").delete().eq("id", info.venta.id); if (error) avisos.push("la venta del vendedor");
        }
        // 4) la operación
        await del("ops", [id]);
        // 5) numeración
        if (esUltima && $("#elNum") && $("#elNum").checked) {
          const c = Object.assign({}, info.counters, { op: num(o.num) - 1 }); if (recLibera) c.recibo = num(info.counters.recibo) - recLibera;
          await S.db.doc("meta/counters").set(c);
        }
        closeModal();
        alert(`OP ${o.num} eliminada.` + (avisos.length ? `\nNo se pudieron borrar: ${avisos.join(", ")}.` : "") + "\nRecordá borrar la carpeta en Drive si la creaste.");
        location.hash = ""; location.reload();
      } catch (x) { b.textContent = "Eliminar definitivamente"; b.disabled = false; toast("Error al eliminar: " + (x.message || x), 7000); }
    };
  }

  const base = window.renderOpSide;
  window.renderOpSide = function () {
    base.apply(this, arguments);
    const el = $("#opSide"), u = window.ATAuth && ATAuth.usuario && ATAuth.usuario();
    if (!el || !S.curId || !u || u.rol !== "admin") return;
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<div style="padding:10px 14px"><button class="btn sm" id="elOp" style="color:#dc2626;border-color:#fecaca;width:100%">Eliminar operación completa</button></div>`;
    el.appendChild(card);
    card.querySelector("#elOp").onclick = modalEliminar;
  };
})();
