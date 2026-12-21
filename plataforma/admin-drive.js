/* AutoTrato · Comprobantes de Administración → carpeta de Drive del mes */
"use strict";
(function () {
  const CATS = ["Comprobante de caja", "Factura de proveedor", "Factura", "Pagaré"];
  const MESES = ["ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO","JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"];
  const DEF_BASE = "1MHLciMQdmtFk57p_CQ_uozuSQMu0b720";
  const base = () => ATDrive.idDeLink(S.cfg.driveAdmin) || DEF_BASE;
  let reg = null, corriendo = null; const meses = {};

  async function leerReg() { const s = await S.db.doc("drive/admin").get(); reg = s.exists ? clone(s.data()) : { items: {} }; reg.items = reg.items || {}; return reg; }
  async function archivosAdmin() { return (await S.db.collection("files").get()).docs.map(d => ({ ...d.data(), _id: d.id })).filter(f => CATS.includes(f.cat)); }
  async function datoDe(fileId) {
    for (const col of ["movs", "cxp", "compagos", "facturas", "pagares"]) {
      const docs = (await S.db.collection(col).get()).docs.map(d => d.data());
      const r = docs.find(x => x.fileId === fileId || (x.pagos || []).some(p => p.fileId === fileId));
      if (r) return { col, r };
    }
    return null;
  }
  const limpio = s => String(s || "").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
  function nombre(f, d) {
    const ext = (f.name.match(/\.[\w]+$/) || [""])[0];
    const r = d ? d.r : {}; const fecha = r.fecha || String(f.creado || "").slice(0, 10);
    const monto = r.monto ? "$" + Math.round(num(r.monto)).toLocaleString("es-AR") : "";
    let que = f.cat;
    if (d && d.col === "movs") que = (r.tipo === "ingreso" ? "INGRESO" : "EGRESO") + " " + (r.categoria || "") + " - " + (r.concepto || "");
    else if (d && d.col === "cxp") que = "PROVEEDOR " + (r.proveedor || "") + (r.concepto ? " - " + r.concepto : "");
    else if (d && d.col === "compagos") que = "COMISION " + (r.vendedor || "");
    else if (d && d.col === "facturas") que = "FACTURA " + (r.tipo || "") + " " + (r.numero || "") + (r.opNum ? " OP " + r.opNum : "");
    else if (d && d.col === "pagares") que = "PAGARE " + (r.firmante || r.cliente || "") + (r.opNum ? " OP " + r.opNum : "");
    return { fecha, nombre: limpio([fecha, que, monto].filter(Boolean).join(" ")) + ext };
  }
  async function carpetaMes(fecha) {
    const m = /^(\d{4})-(\d{2})/.exec(fecha || "") || [, String(new Date().getFullYear()), String(new Date().getMonth() + 1).padStart(2, "0")];
    const k = m[1] + "-" + m[2]; if (meses[k]) return meses[k];
    const n = +m[2], mes = MESES[n - 1];
    const f = await ATDrive.carpeta(base(), `${n} - ${mes} ${m[1]}`, [`${n}- ${mes} ${m[1]}`, `${n}-${mes} ${m[1]}`, `${mes} ${m[1]}`]);
    return (meses[k] = f.id);
  }
  async function sincronizar(avisar) {
    if (corriendo) return corriendo;
    corriendo = (async () => {
      await ATDrive.conectar();
      if (!reg) await leerReg();
      let n = 0;
      for (const f of await archivosAdmin()) {
        if (reg.items[f._id]) continue;
        try {
          const { fecha, nombre: nm } = nombre(f, await datoDe(f._id));
          const dest = await carpetaMes(fecha);
          const blob = await (await fetch(await window.AT_fileUrlAsync(f))).blob();
          const r = await ATDrive.subir(dest, blob, nm);
          reg.items[f._id] = r.id; n++;
        } catch (e) { console.warn(e); }
      }
      await S.db.doc("drive/admin").set(reg);
      if (avisar || n) toast(n ? `${n} comprobante${n > 1 ? "s" : ""} guardado${n > 1 ? "s" : ""} en Drive` : "Los comprobantes ya están en Drive");
      pintar();
    })().finally(() => { corriendo = null; });
    return corriendo;
  }

  /* al subir un comprobante desde Administración, va solo a Drive */
  const subirBase = window.subirArchivo;
  window.subirArchivo = async function (file, meta) {
    const row = await subirBase.apply(this, arguments);
    if (row && CATS.includes(row.cat) && ATDrive.conectado()) setTimeout(() => sincronizar(false).catch(() => {}), 2500);
    else if (row && CATS.includes(row.cat)) { setTimeout(pintar, 500); setTimeout(() => toast('Comprobante guardado. Para mandarlo a Drive tocá arriba "Drive: conectar y subir".', 7000), 900); }
    return row;
  };

  /* botón en el encabezado de Administración */
  const pill = document.createElement("button"); pill.className = "btn sm"; pill.id = "adDrive"; pill.hidden = true;
  document.getElementById("adSwitch").after(pill);
  async function pintar() {
    pill.hidden = S.view !== "admin"; if (pill.hidden) return;
    if (!reg) { try { await leerReg(); } catch (_) { return; } }
    let pend = 0; try { pend = (await archivosAdmin()).filter(f => !reg.items[f._id]).length; } catch (_) {}
    pill.textContent = !ATDrive.conectado() ? (pend ? `Drive: conectar y subir ${pend}` : "Conectar Drive") : pend ? `Subir ${pend} comprobante${pend > 1 ? "s" : ""} a Drive` : "Drive al día ✓";
    pill.classList.toggle("pri", pend > 0);
  }
  pill.onclick = async () => { pill.disabled = true; const t = pill.textContent; pill.textContent = "Subiendo…"; try { await sincronizar(true); } catch (e) { toast("Drive: " + e.message, 6000); pill.textContent = t; } finally { pill.disabled = false; } };
  const baseRender = window.render;
  window.render = function () { const r = baseRender.apply(this, arguments); pintar(); return r; };
  window.addEventListener("hashchange", () => setTimeout(pintar, 300));
  setTimeout(pintar, 2500);
})();
