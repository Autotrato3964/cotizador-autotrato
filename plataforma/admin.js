/* =====================================================================
   Módulo ADMINISTRACIÓN · AutoTrato
   Se carga después del script principal y comparte su base de datos.
   Se abre con #administracion en la dirección (botón de la portada).
   ===================================================================== */
"use strict";
(function () {
  /* Las operaciones importadas de planillas viejas son solo consulta: no generan saldos, comisiones ni alertas */
  const opsAdm = () => S.ops.filter(o => !o.importado);
  const AD = {
    tab: "tablero", cfg: null, movs: [], compagos: [], pagares: [], planes: [], cxp: [], facts: [], liq: {}, pagosAll: {}, rentAll: {}, filesAll: [],
    subs: [], ready: false, pending: false,
    f: { verPag: "", vend: "", mes: "", cuenta: "", qOps: "", estOps: "EN CURSO", soloPend: false, estCxp: "pend", qCxp: "", mesCom: "" }
  };
  window.AD = AD;
  const DEF = {
    cuentas: [{ id: "caja", nombre: "Caja efectivo", tipo: "caja", saldoInicial: 0, fechaInicial: "" }, { id: "banco1", nombre: "Banco", tipo: "banco", saldoInicial: 0, fechaInicial: "" }],
    catEgreso: ["Compra de unidad", "Gestoría", "Patentamiento", "Flete / traslado", "Preparación / lavado", "Comisiones", "Sueldos", "Alquiler", "Servicios", "Impuestos", "Publicidad", "Bancarios", "Planes de ahorro", "Otros"],
    catIngreso: ["Cobro a cliente", "Cobro de pagaré", "Planes propios", "Liquidación de crédito", "Venta de usado", "Aporte", "Otros"],
    comisiones: {}
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const mesDe = iso => String(iso || "").slice(0, 7);
  const mesHoy = () => todayISO().slice(0, 7);
  const MESES_C = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const mesTxt = m => { const [y, mm] = String(m).split("-"); return mm ? `${MESES_C[+mm - 1]} ${y}` : m; };
  const money = (n, mon) => fmtMoney(n, mon || "ARS");
  const cfg = () => AD.cfg || DEF;
  const cuentaNom = id => id === "_cliente" ? "Pagó el cliente" : String(id || "").startsWith("_otro:") ? "Pagó " + String(id).slice(6) : (cfg().cuentas.find(c => c.id === id) || {}).nombre || "—";
  const monCta = id => (cfg().cuentas.find(c => c.id === id) || {}).moneda || "ARS";
  function addMeses(iso, k) { const p = String(iso || todayISO()).split("-").map(Number); const d = new Date(Date.UTC(p[0], p[1] - 1 + k, 1)); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(p[2], last)); return d.toISOString().slice(0, 10); }
  const PLATA = ["Efectivo", "Transferencia", "Tarjeta"];
  AD.f.mes = mesHoy(); AD.f.mesCom = mesHoy();

  /* ---------- estilos propios ---------- */
  const st = document.createElement("style");
  st.textContent = `
  #adm .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
  #adm .kpi{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
  #adm .kpi small{display:block;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:600}
  #adm .kpi b{font-size:1.25rem;font-weight:700;font-variant-numeric:tabular-nums}
  #adm .kpi.ok b{color:var(--good)}#adm .kpi.neg b{color:var(--bad)}
  #adm table.t td.act{width:1%;white-space:nowrap}
  #adm .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
  @media (max-width:900px){#adm .two{grid-template-columns:1fr}}
  #adm{display:none;flex-direction:column;gap:16px}
  body.admin-mode #adm{display:flex}
  body.admin-mode #tabs, body.admin-mode section.panel{display:none!important}
  #adBody{display:flex;flex-direction:column;gap:14px}
  body.admin-mode header.top{border-bottom-color:var(--a-admin)}
  body.admin-mode .logo{color:var(--a-admin)}
  #adm nav.tabs button[aria-selected="true"]{color:var(--a-admin);border-color:var(--a-admin)}
  #adm nav.tabs .cnt{background:var(--a-admin-soft);color:var(--a-admin)}
  #adm .kpi.blue{background:var(--a-admin-soft);border-color:#93c5fd}#adm .kpi.blue b{color:var(--a-admin)}
  #adm .kpi .sm2{display:block;font-size:.74rem;color:var(--muted);margin-top:2px}
  #adm .acc{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
  #adm .acc .kpi{cursor:pointer}#adm .acc .kpi.sel{outline:2px solid var(--a-admin)}
  #adm .ctl{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:24px;border-radius:6px;border:1px solid var(--line);background:var(--bg);font-size:.72rem;font-weight:700;color:var(--muted);cursor:pointer;padding:0 6px}
  #adm .ctl.on{background:var(--good-soft);border-color:#86efac;color:var(--good)}
  #adm .alerts li{display:flex;justify-content:space-between;gap:10px;padding:9px 14px;border-top:1px solid var(--line);font-size:.86rem}
  #adm .alerts li:first-child{border-top:0}
  #adm .alerts{list-style:none;margin:0;padding:0}
  #adm td .in{color:var(--good);font-weight:600}#adm td .out{color:var(--bad);font-weight:600}
  #adm .tb{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
  #adm .tb label.f{min-width:150px}
  #adSwitch{margin-left:auto}
  @media (max-width:700px){#adm .tb label.f{min-width:130px;flex:1}}
  `;
  document.head.appendChild(st);

  /* ---------- contenedor y cambio de modo ---------- */
  const wrap = document.querySelector(".wrap");
  const box = document.createElement("div"); box.id = "adm";
  const hdr = document.querySelector("header.top");
  hdr.after(box);
  const sw = document.createElement("button"); sw.className = "btn sm"; sw.id = "adSwitch";
  hdr.querySelector(".brand").after(sw);
  const h1 = hdr.querySelector("h1"); const h1Orig = h1.textContent;
  sw.onclick = () => { if (S.view === "admin") salir(); else { location.hash = "administracion"; } };
  function setSwitch() { sw.textContent = S.view === "admin" ? "← Gestión de operaciones" : "Administración →"; }
  setSwitch();

  function entrar() {
    if (S.view === "op" && S.dirty) { toast("Guardá o descartá los cambios de la operación antes de pasar a Administración"); location.hash = ""; return; }
    S.view = "admin"; document.body.classList.add("admin-mode"); h1.textContent = "Administración"; document.title = "Administración · AutoTrato"; setSwitch();
    asegurarDatos(); dibujar();
    window.scrollTo({ top: 0 });
  }
  function salir(abrirOp) {
    document.body.classList.remove("admin-mode"); h1.textContent = h1Orig; document.title = "Gestión de Operaciones";
    if (location.hash) location.hash = "";
    S.view = "ops"; setSwitch();
    if (abrirOp) openOp(abrirOp); else go("ops");
  }
  window.addEventListener("hashchange", () => { if (location.hash === "#administracion") { if (S.view !== "admin") entrar(); } else if (S.view === "admin") salir(); });

  /* el render general del sistema llama a este cuando estamos en Administración */
  const renderBase = window.render;
  window.render = function (fromData) { if (S.view === "admin") { programar(); return; } return renderBase(fromData); };
  function programar() {
    const a = document.activeElement;
    if (a && box.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { AD.pending = true; return; }
    if (document.querySelector("#modal .ov")) { AD.pending = true; return; }
    if (programar._t) return;
    programar._t = requestAnimationFrame(() => { programar._t = 0; dibujar(); if (S.view === "ops" && !document.querySelector("#modal .ov")) { clearTimeout(programar._l); programar._l = setTimeout(() => { try { renderOpsList(); } catch (e) {} }, 300); } });
  }
  box.addEventListener("focusout", () => setTimeout(() => { if (AD.pending && !(document.activeElement && box.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) { AD.pending = false; dibujar(); } }, 0));
  const closeBase = window.closeModal;
  window.closeModal = function () { closeBase(); if (S.view === "admin" && AD.pending) { AD.pending = false; programar(); } };

  /* ---------- datos ---------- */
  function asegurarDatos() {
    if (AD.ready) return;
    if (!S.db) { setTimeout(asegurarDatos, 250); return; }
    AD.ready = true;
    const db = S.db, add = f => AD.subs.push(f);
    add(db.doc("adm/config").onSnapshot(s => { AD.cfg = s.exists ? Object.assign(clone(DEF), s.data()) : null; programar(); }, () => {}));
    add(db.collection("movs").onSnapshot(s => { AD.movs = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); }, () => {}));
    add(db.collection("cxp").onSnapshot(s => { AD.cxp = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); }, () => {}));
    add(db.collection("facturas").onSnapshot(s => { AD.facts = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); }, () => {}));
    add(db.collection("pagares").onSnapshot(s => { AD.pagares = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); if (S.view === "op") try { renderOpSide(); } catch (e) {} }, () => {}));
    add(db.collection("planes").onSnapshot(s => { AD.planes = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); }, () => {}));
    add(db.collection("compagos").onSnapshot(s => { AD.compagos = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); }, () => {}));
    add(db.collection("liq").onSnapshot(s => { AD.liq = {}; s.docs.forEach(d => AD.liq[d.id] = d.data()); programar(); }, () => {}));
    add(db.collection("pagos").onSnapshot(s => { AD.pagosAll = {}; s.docs.forEach(d => AD.pagosAll[d.id] = (d.data().items || [])); programar(); }, () => {}));
    add(db.collection("rent").onSnapshot(s => { AD.rentAll = {}; s.docs.forEach(d => AD.rentAll[d.id] = d.data()); programar(); }, () => {}));
    add(db.collection("files").onSnapshot(s => { AD.filesAll = s.docs.map(d => ({ ...d.data(), _id: d.id })); programar(); }, () => {}));
  }
  async function guardar(col, id, body) { await S.db.doc(col + "/" + id).set(body); }
  async function borrar(col, id) { await S.db.doc(col + "/" + id).delete(); }
  async function guardarCfg(nc) { await S.db.doc("adm/config").set(nc); AD.cfg = nc; }
  const err = e => toast("No se pudo guardar: " + ((e && (e.code || e.message)) || "error"), 5000);

  /* ---------- cálculos ---------- */
  function cuentaOp(o) {
    const t = totales(o);
    const totalPagar = t.total + num(t.quebranto) + num(t.sellado);
    const pagos = AD.pagosAll[o._id] || [];
    const pagado = pagos.reduce((a, p) => a + num(p.monto), 0);
    return { totalPagar, pagado, saldo: totalPagar - pagado, pagos };
  }
  function saldoCuenta(c) {
    let s = num(c.saldoInicial);
    AD.movs.forEach(m => {
      if (c.fechaInicial && m.fecha < c.fechaInicial) return;
      if (m.tipo === "ingreso" && m.cuentaId === c.id) s += num(m.monto);
      else if (m.tipo === "egreso" && m.cuentaId === c.id) s -= num(m.monto);
      else if (m.tipo === "transferencia") { if (m.cuentaId === c.id) s -= num(m.monto); if (m.cuentaDestinoId === c.id) s += num(m.monto); }
    });
    return s;
  }
  const totalCxp = x => num(x.monto) + (x.extras || []).reduce((a, i) => a + num(i.monto), 0);
  function estadoCxp(x) {
    const pag = (x.pagos || []).reduce((a, p) => a + num(p.monto), 0);
    const resta = totalCxp(x) - pag;
    const venc = x.vence && x.vence < todayISO();
    return { pag, resta, est: resta <= 0.5 ? "Pagada" : venc ? "Vencida" : pag > 0 ? "Parcial" : "Pendiente" };
  }
  function ganancia(o) {
    const r = AD.rentAll[o._id]; if (!r || r.costoCompra == null || r.costoCompra === "") return null;
    const t = totales(o);
    const venta = r.ventaFinal != null && r.ventaFinal !== "" ? num(r.ventaFinal) : t.total + num(t.quebranto) + num(t.sellado);
    const gastos = (r.gastos || []).reduce((a, g) => a + num(g.monto), 0);
    return venta - num(r.costoCompra) - gastos;
  }
  // ventas del vendedor en el mes de la operación (del 1 al último día): el % sale del total del mes y se aplica a todas
  function ventasMes(o) {
    const m = mesDe(o.fecha);
    const n = opsVivas().filter(x => (x.vendedor || "") === (o.vendedor || "") && mesDe(x.fecha) === m).length;
    return opsVivas().some(x => x._id === o._id) ? n : n + 1;
  }
  const ESCALAS = {
    escala: n => n <= 5 ? 1.5 : 2,                       // vendedores con experiencia
    escala_nuevo: n => n <= 3 ? 1 : n <= 5 ? 1.5 : 2     // vendedor nuevo
  };
  function comisionCalc(o) {
    let regla = (cfg().comisiones || {})[o.vendedor] || { tipo: "escala" };
    if (!ESCALAS[regla.tipo] && !num(regla.valor)) regla = { tipo: "escala" };   // sin configurar → escala general
    if (ESCALAS[regla.tipo]) {
      const n = ventasMes(o), pct = ESCALAS[regla.tipo](n), base = num(o.valores?.precio);
      return { monto: Math.round(base * pct) / 100, pct, n, nota: `${String(pct).replace(".", ",")}% del precio · ${n} venta${n > 1 ? "s" : ""} en el mes` };
    }
    if (!num(regla.valor)) return { monto: 0, nota: "Sin regla" };
    if (regla.tipo === "fijo") return { monto: num(regla.valor), nota: "Fijo por unidad" };
    if (regla.tipo === "pct_venta") return { monto: Math.round(totales(o).total * num(regla.valor)) / 100, nota: `${regla.valor}% del valor` };
    const g = ganancia(o);
    if (g == null) return { monto: 0, nota: "Falta ficha de rentabilidad" };
    return { monto: Math.round(Math.max(0, g) * num(regla.valor)) / 100, nota: `${regla.valor}% de la ganancia` };
  }
  const opsVivas = () => opsAdm().filter(o => o.estado !== "OP BAJA");

  /* ---------- dibujo ---------- */
  const TABS = [["tablero", "Tablero"], ["ops", "Control de operaciones"], ["caja", "Caja y bancos"], ["cxp", "Pagos a proveedores"], ["pagares", "Pagarés"], ["planes", "Planes propios"], ["fact", "Facturación"], ["com", "Comisiones"], ["ajustes", "Ajustes"]];
  function dibujar() {
    if (S.view !== "admin") return;
    const y = window.scrollY;
    const vencidas = AD.cxp.filter(x => estadoCxp(x).est === "Vencida").length;
    const pendCtl = opsAdm().filter(o => o.estado === "EN CURSO" && CONTROLES.some(([k]) => !o.controles?.[k])).length;
    const cnt = { cxp: vencidas, ops: pendCtl, pagares: cuotasPag().filter(r => r.est === "Vencida").length };
    box.innerHTML = `<nav class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-adt="${k}" aria-selected="${AD.tab === k}">${l}${cnt[k] ? `<span class="cnt">${cnt[k]}</span>` : ""}</button>`).join("")}</nav><div id="adBody"></div>`;
    box.querySelector("nav").onclick = e => { const b = e.target.closest("[data-adt]"); if (b) { AD.tab = b.dataset.adt; dibujar(); window.scrollTo({ top: 0 }); } };
    const el = box.querySelector("#adBody");
    if (!S.db) { el.innerHTML = `<div class="empty">Conectando con la base de datos…</div>`; return; }
    ({ tablero: vTablero, ops: vOps, caja: vCaja, cxp: vCxp, pagares: vPagares, planes: vPlanes, fact: vFact, com: vCom, ajustes: vAjustes }[AD.tab])(el);
    window.scrollTo({ top: y });
  }

  /* ===== Tablero ===== */
  function vTablero(el) {
    const cuentas = cfg().cuentas;
    const saldos = cuentas.map(c => [c, saldoCuenta(c)]);
    const porMon = {}; saldos.forEach(([c, s]) => { const m = c.moneda || "ARS"; porMon[m] = (porMon[m] || 0) + s; });
    const cuotasP = cuotasPag(); const limP = new Date(); limP.setDate(limP.getDate() + 7); const limPIso = limP.toISOString().slice(0, 10);
    const pagVenc = cuotasP.filter(r => r.est === "Vencida"), pagProx = cuotasP.filter(r => r.est === "Pendiente" && r.c.vence <= limPIso);
    const planesMes = AD.planes.filter(p => !p.eliminado && !resPlan(p).terminado && (resPlan(p).atrasadas > 0 || (!resPlan(p).mesPago && num(p.diaVence) && num(p.diaVence) <= new Date().getDate() + 7)));
    const enCurso = opsAdm().filter(o => o.estado === "EN CURSO");
    const cobros = enCurso.map(o => [o, cuentaOp(o)]).filter(([, c]) => c.saldo > 0.5).sort((a, b) => b[1].saldo - a[1].saldo);
    const totCobrar = cobros.reduce((a, [, c]) => a + c.saldo, 0);
    const cx = AD.cxp.map(x => [x, estadoCxp(x)]).filter(([, e]) => e.est !== "Pagada");
    const totPagar = cx.reduce((a, [, e]) => a + e.resta, 0);
    const venc = cx.filter(([, e]) => e.est === "Vencida");
    const lim = new Date(); lim.setDate(lim.getDate() + 7); const limIso = lim.toISOString().slice(0, 10);
    const prox = cx.filter(([x, e]) => e.est !== "Vencida" && x.vence && x.vence <= limIso).sort((a, b) => String(a[0].vence).localeCompare(b[0].vence));
    const pendCtl = enCurso.filter(o => CONTROLES.some(([k]) => !o.controles?.[k]));
    const mes = mesHoy();
    const movMes = AD.movs.filter(m => mesDe(m.fecha) === mes);
    const ing = movMes.filter(m => m.tipo === "ingreso").reduce((a, m) => a + num(m.monto), 0);
    const egr = movMes.filter(m => m.tipo === "egreso").reduce((a, m) => a + num(m.monto), 0);
    const sinFact = opsVivas().filter(o => o.estado === "FINALIZADO" && !AD.facts.some(f => f.opId === o._id)).length;
    const pagosSinCaja = pagosSinImputar().length;
    const comExig = [...new Set(opsVivas().map(o => o.vendedor || "Sin vendedor"))].map(v => [v, ctaVendedor(v).exig]).filter(([, x]) => x > 0.5);
    el.innerHTML = `
      <div class="kpis">
        <div class="kpi blue"><small>Fondos (caja + bancos)</small><b>${Object.entries(porMon).map(([m, v]) => esc(money(v, m))).join(" · ") || esc(money(0))}</b><span class="sm2">${saldos.map(([c, s]) => `${esc(c.nombre)}: ${esc(money(s, c.moneda))}`).join(" · ")}</span></div>
        <div class="kpi"><small>A cobrar a clientes</small><b>${esc(money(totCobrar))}</b><span class="sm2">${cobros.length} operaciones en curso</span></div>
        <div class="kpi ${venc.length ? "neg" : ""}"><small>A pagar a proveedores</small><b>${esc(money(totPagar))}</b><span class="sm2">${venc.length ? `${venc.length} vencida${venc.length > 1 ? "s" : ""}` : "Nada vencido"}</span></div>
        <div class="kpi"><small>Movimiento de ${esc(mesTxt(mes))}</small><b>${esc(money(ing - egr))}</b><span class="sm2">Ingresos ${esc(money(ing))} · Egresos ${esc(money(egr))}</span></div>
      </div>
      <div class="two">
        <div class="card"><h3>Para hacer hoy</h3><ul class="alerts">
          ${venc.map(([x, e]) => `<li><span><span class="chip b">Vencida</span> ${esc(x.proveedor)} · ${esc(x.concepto || x.categoria || "")} <span class="muted">(${esc(fCorta(x.vence))})</span></span><b>${esc(money(e.resta))}</b></li>`).join("")}
          ${prox.map(([x, e]) => `<li><span><span class="chip w">Vence ${esc(fCorta(x.vence))}</span> ${esc(x.proveedor)} · ${esc(x.concepto || x.categoria || "")}</span><b>${esc(money(e.resta))}</b></li>`).join("")}
          ${pagVenc.map(r => `<li><span><span class="chip b">Pagaré vencido</span> ${esc(r.p.firmante || r.p.cliente || "")} · cuota ${r.c.n}/${r.p.cuotas.length} <span class="muted">(${esc(fCorta(r.c.vence))})</span></span><span class="row" style="gap:8px"><b>${esc(money(r.c.monto, r.p.moneda))}</b><button class="lnk" data-go="pagares">Ver</button></span></li>`).join("")}
          ${pagProx.map(r => `<li><span><span class="chip w">Pagaré vence ${esc(fCorta(r.c.vence))}</span> ${esc(r.p.firmante || r.p.cliente || "")} · cuota ${r.c.n}/${r.p.cuotas.length}</span><b>${esc(money(r.c.monto, r.p.moneda))}</b></li>`).join("")}
          ${planesMes.map(p => `<li><span><span class="chip a">Plan propio</span> ${esc(p.nombre)}${p.opNum ? " (OP " + esc(p.opNum) + ")" : ""}: ${resPlan(p).atrasadas ? resPlan(p).atrasadas + " cuota" + (resPlan(p).atrasadas > 1 ? "s" : "") + " atrasada" + (resPlan(p).atrasadas > 1 ? "s" : "") : "cuota de " + esc(mesTxt(mesHoy())) + " sin cobrar (vence el " + esc(p.diaVence) + ")"}</span><button class="lnk" data-go="planes">Ver</button></li>`).join("")}
          ${pagosSinCaja ? `<li><span><span class="chip a">Caja</span> ${pagosSinCaja} cobro${pagosSinCaja > 1 ? "s" : ""} de clientes sin pasar a caja</span><button class="lnk" data-go="caja">Revisar</button></li>` : ""}
          ${pendCtl.length ? `<li><span><span class="chip a">Controles</span> ${pendCtl.length} operaci${pendCtl.length > 1 ? "ones" : "ón"} en curso con controles pendientes</span><button class="lnk" data-go="ops">Revisar</button></li>` : ""}
          ${comExig.map(([v, x]) => `<li><span><span class="chip a">Comisiones</span> ${esc(v)}: autos entregados con comisión sin pagar</span><span class="row" style="gap:8px"><b>${esc(money(x))}</b><button class="lnk" data-go="com">Ver</button></span></li>`).join("")}
          ${sinFact ? `<li><span><span class="chip a">Facturación</span> ${sinFact} operaci${sinFact > 1 ? "ones finalizadas" : "ón finalizada"} sin factura cargada</span><button class="lnk" data-go="fact">Revisar</button></li>` : ""}
          ${!venc.length && !prox.length && !pagosSinCaja && !pendCtl.length && !sinFact && !comExig.length && !pagVenc.length && !pagProx.length && !planesMes.length ? `<li class="muted">No hay pendientes. 🎉</li>` : ""}
        </ul></div>
        <div class="card"><h3>Saldos de clientes <span class="sub">Operaciones en curso</span></h3>
          ${cobros.length ? `<div class="scroll"><table class="t"><thead><tr><th>OP</th><th>Cliente</th><th class="r">Pagado</th><th class="r">Saldo</th></tr></thead><tbody>
          ${cobros.slice(0, 12).map(([o, c]) => `<tr class="click" data-op="${esc(o._id)}"><td><b>${esc(o.num)}</b></td><td>${esc(clean(o.cliente?.nombre))}</td><td class="r">${esc(money(c.pagado, o.moneda))}</td><td class="r"><b>${esc(money(c.saldo, o.moneda))}</b></td></tr>`).join("")}
          </tbody></table></div>` : `<div class="note" style="padding:14px">Ningún cliente con saldo pendiente.</div>`}</div>
      </div>
      ${AD.cfg ? "" : `<div class="warnbox">Primero revisá <b>Ajustes</b>: cargá las cuentas (caja y bancos) con su saldo inicial y las reglas de comisión de cada vendedor.</div>`}`;
    el.onclick = e => {
      const g = e.target.closest("[data-go]"); if (g) { AD.tab = g.dataset.go; dibujar(); return; }
      const r = e.target.closest("[data-op]"); if (r) salir(r.dataset.op);
    };
  }

  /* ===== Control de operaciones ===== */
  function vOps(el) {
    const f = AD.f;
    const q = f.qOps.trim().toLowerCase();
    const lista = opsAdm().filter(o => (!f.estOps || o.estado === f.estOps) && (!q || [o.num, o.cliente?.nombre, o.cliente?.dni, o.unidad?.dominio, o.vendedor].join(" ").toLowerCase().includes(q)))
      .map(o => ({ o, c: cuentaOp(o), fact: AD.facts.find(x => x.opId === o._id), firm: AD.filesAll.some(x => x.opId === o._id && x.cat === "Oferta de compra firmada") }))
      .filter(r => !f.soloPend || r.c.saldo > 0.5 || CONTROLES.some(([k]) => !r.o.controles?.[k]) || !r.firm)
      .sort((a, b) => num(b.o.num) - num(a.o.num));
    el.innerHTML = `<div class="tb">
        <label class="f grow">Buscar<input id="aq" value="${esc(f.qOps)}" placeholder="OP, cliente, DNI, dominio o vendedor"></label>
        <label class="f">Estado<select id="ae"><option value="">Todas</option>${["EN CURSO", "FINALIZADO", "OP BAJA"].map(x => `<option ${f.estOps === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        <label class="toggle" style="padding-bottom:9px"><input type="checkbox" id="ap" ${f.soloPend ? "checked" : ""}> Solo con pendientes</label>
      </div>
      <div class="note">Tocá cada control para marcarlo o desmarcarlo. Se guarda en la operación. Para ver la ficha completa, tocá el número de OP.</div>
      ${lista.length ? `<div class="card" style="border-top:3px solid var(--a-admin)"><div class="scroll"><table class="t"><thead><tr>
        <th>OP</th><th>Cliente</th><th>Vendedor</th><th class="r">Total</th><th class="r">Pagado</th><th class="r">Saldo</th><th>Controles</th><th>OC firmada</th><th>Factura</th><th>Estado</th></tr></thead><tbody>
        ${lista.map(({ o, c, fact, firm }) => `<tr data-id="${esc(o._id)}">
          <td><button class="lnk" data-open="${esc(o._id)}">${esc(o.num)}</button></td><td>${esc(clean(o.cliente?.nombre))}</td><td>${esc(o.vendedor || "")}</td>
          <td class="r">${esc(money(c.totalPagar, o.moneda))}</td><td class="r">${esc(money(c.pagado, o.moneda))}</td>
          <td class="r">${c.saldo > 0.5 ? `<b style="color:var(--accent)">${esc(money(c.saldo, o.moneda))}</b>` : `<span class="chip g">Pagado</span>`}</td>
          <td><span class="row" style="gap:4px;flex-wrap:nowrap">${CONTROLES.map(([k, l]) => `<button class="ctl ${o.controles?.[k] ? "on" : ""}" data-ctl="${k}" title="${esc(l)}">${esc(l.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 3))}</button>`).join("")}</span></td>
          <td>${firm ? `<span class="chip g">Sí</span>` : `<span class="chip w">Falta</span>`}</td>
          <td>${fact ? `<span class="chip g">${esc(fact.tipo)} ${esc(fact.numero)}</span>` : `<span class="chip m">—</span>`}</td>
          <td>${estadoChip(o.estado)}</td></tr>`).join("")}
      </tbody></table></div></div>
      <div class="leg">${CONTROLES.map(([, l]) => `<span><b>${esc(l.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 3))}</b> ${esc(l)}</span>`).join("")}</div>` : `<div class="empty">No hay operaciones para mostrar con ese filtro.</div>`}`;
    el.querySelector("#aq").oninput = e => { f.qOps = e.target.value; };
    el.querySelector("#aq").onchange = () => dibujar();
    el.querySelector("#aq").onkeydown = e => { if (e.key === "Enter") { f.qOps = e.target.value; e.target.blur(); dibujar(); } };
    el.querySelector("#ae").onchange = e => { f.estOps = e.target.value; dibujar(); };
    el.querySelector("#ap").onchange = e => { f.soloPend = e.target.checked; dibujar(); };
    el.onclick = async e => {
      const op = e.target.closest("[data-open]"); if (op) { salir(op.dataset.open); return; }
      const b = e.target.closest("[data-ctl]"); if (!b) return;
      const o = opById(b.closest("tr").dataset.id); if (!o) return;
      const nb = clone(o); delete nb._id; nb.controles = Object.assign({}, nb.controles, { [b.dataset.ctl]: !o.controles?.[b.dataset.ctl] });
      b.classList.toggle("on");
      try { await S.db.doc("ops/" + o._id).set(nb); } catch (x) { err(x); b.classList.toggle("on"); }
    };
  }

  /* ===== Caja y bancos ===== */
  function pagosSinImputar() {
    const refs = new Set(AD.movs.map(m => m.ref).filter(Boolean));
    const out = [];
    opsAdm().forEach(o => (AD.pagosAll[o._id] || []).forEach(p => { if (PLATA.includes(p.medio) && !p.cargadoManual && !refs.has(`pago:${o._id}:${p.id}`)) out.push({ o, p }); }));
    return out.sort((a, b) => String(a.p.fecha).localeCompare(b.p.fecha));
  }
  function vCaja(el) {
    const f = AD.f, cuentas = cfg().cuentas;
    // una transferencia se muestra como egreso de la cuenta de origen e ingreso en la de destino
    const lineas = AD.movs.flatMap(m => m.tipo !== "transferencia" ? [m] : [
      Object.assign({}, m, { tipo: "egreso", esTr: true, categoria: "Transferencia entre cuentas", concepto: `Transferencia a ${cuentaNom(m.cuentaDestinoId)}${m.concepto ? " · " + m.concepto : ""}` }),
      Object.assign({}, m, { tipo: "ingreso", esTr: true, cuentaId: m.cuentaDestinoId, categoria: "Transferencia entre cuentas", concepto: `Transferencia desde ${cuentaNom(m.cuentaId)}${m.concepto ? " · " + m.concepto : ""}` })]);
    const movs = lineas.filter(m => (!f.mes || mesDe(m.fecha) === f.mes) && (!f.cuenta || m.cuentaId === f.cuenta))
      .sort((a, b) => String(b.fecha).localeCompare(a.fecha) || String(b.creado).localeCompare(a.creado));
    const ing = movs.filter(m => m.tipo === "ingreso").reduce((a, m) => a + num(m.monto), 0);
    const egr = movs.filter(m => m.tipo === "egreso").reduce((a, m) => a + num(m.monto), 0);
    const meses = [...new Set([mesHoy(), ...AD.movs.map(m => mesDe(m.fecha))])].filter(Boolean).sort().reverse();
    const sinImp = pagosSinImputar();
    el.innerHTML = `<div class="acc">${cuentas.map(c => `<div class="kpi ${f.cuenta === c.id ? "sel blue" : ""}" data-acc="${esc(c.id)}"><small>${esc(c.tipo === "caja" ? "Caja" : "Banco")}</small><b>${esc(money(saldoCuenta(c), c.moneda))}</b><span class="sm2">${esc(c.nombre)}${c.moneda === "USD" ? " · USD" : ""}</span></div>`).join("")}</div>
      ${sinImp.length ? `<div class="warnbox row sp"><span><b>${sinImp.length} cobro${sinImp.length > 1 ? "s" : ""} de clientes</b> registrado${sinImp.length > 1 ? "s" : ""} en las operaciones todavía no ${sinImp.length > 1 ? "están" : "está"} en caja.</span><button class="btn sm" id="cImp">Pasar a caja</button></div>` : ""}
      <div class="tb">
        <label class="f">Mes<select id="cMes"><option value="">Todos</option>${meses.map(m => `<option value="${m}" ${f.mes === m ? "selected" : ""}>${mesTxt(m)}</option>`).join("")}</select></label>
        <label class="f">Cuenta<select id="cCta"><option value="">Todas</option>${cuentas.map(c => `<option value="${esc(c.id)}" ${f.cuenta === c.id ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}</select></label>
        <span style="flex:1"></span>
        <button class="btn" id="cXls">Exportar a Excel</button>
        <button class="btn" id="cTr">Transferencia entre cuentas</button>
        <button class="btn pri" id="cNew" style="background:var(--a-admin);border-color:var(--a-admin)">+ Movimiento</button>
      </div>
      <div class="kpis"><div class="kpi ok"><small>Ingresos</small><b>${esc(money(ing))}</b></div><div class="kpi neg"><small>Egresos</small><b>${esc(money(egr))}</b></div><div class="kpi"><small>Resultado</small><b>${esc(money(ing - egr))}</b></div></div>
      ${movs.length ? `<div class="card"><div class="scroll"><table class="t"><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Cuenta</th><th>OP</th><th class="r">Monto</th><th>Comp.</th><th></th></tr></thead><tbody>
        ${movs.map(m => { const fi = m.fileId && AD.filesAll.find(x => x._id === m.fileId); return `<tr>
          <td>${esc(fCorta(m.fecha))}</td><td>${esc(m.concepto || "")}</td><td>${esc(m.categoria || "")}</td>
          <td>${esc(cuentaNom(m.cuentaId))}</td>
          <td>${m.opId ? `<button class="lnk" data-open="${esc(m.opId)}">${esc(m.opNum || "")}</button>` : ""}</td>
          <td class="r"><span class="${m.tipo === "ingreso" ? "in" : m.tipo === "egreso" ? "out" : ""}">${m.tipo === "egreso" ? "− " : m.tipo === "ingreso" ? "+ " : ""}${esc(money(m.monto, monCta(m.cuentaId)))}</span></td>
          <td>${fi ? `<button class="lnk" data-fv="${esc(fi._id)}">Ver</button>` : `<button class="btn sm" data-fup="${esc(m._id)}">Subir</button>`}</td>
          <td class="act"><span class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm" data-medit="${esc(m._id)}">Editar</button><button class="x" data-del="${esc(m._id)}" title="Eliminar">×</button></span></td></tr>`; }).join("")}
      </tbody></table></div></div>` : `<div class="empty">No hay movimientos ${f.mes ? "en " + esc(mesTxt(f.mes)) : ""}.</div>`}`;
    el.querySelector("#cMes").onchange = e => { f.mes = e.target.value; dibujar(); };
    el.querySelector("#cCta").onchange = e => { f.cuenta = e.target.value; dibujar(); };
    el.querySelector("#cNew").onclick = () => modalMov();
    el.querySelector("#cTr").onclick = () => modalMov({ tipo: "transferencia" });
    el.querySelector("#cXls").onclick = () => exportarMovs(movs);
    const imp = el.querySelector("#cImp"); if (imp) imp.onclick = () => modalImportar(sinImp);
    el.onclick = async e => {
      const a = e.target.closest("[data-acc]"); if (a) { f.cuenta = f.cuenta === a.dataset.acc ? "" : a.dataset.acc; dibujar(); return; }
      const op = e.target.closest("[data-open]"); if (op) { salir(op.dataset.open); return; }
      const fv = e.target.closest("[data-fv]"); if (fv) { const fi = AD.filesAll.find(x => x._id === fv.dataset.fv); if (fi) verArchivo(fi); return; }
      const up = e.target.closest("[data-fup]"); if (up) { subirA("movs", up.dataset.fup, "Comprobante de caja"); return; }
      const me = e.target.closest("[data-medit]"); if (me) { modalEditMov(AD.movs.find(x => x._id === me.dataset.medit)); return; }
      const d = e.target.closest("[data-del]"); if (d) { confirmar("Eliminar movimiento", "Se elimina el movimiento de caja. Si vino de un cobro o de un pago, vas a poder volver a pasarlo.", async () => { try { await borrar("movs", d.dataset.del); } catch (x) { err(x); } }); }
    };
  }
  /* editar un movimiento de caja (y lo que esté vinculado: pago a proveedor, cuota de plan o de pagaré) */
  function modalEditMov(m) {
    if (!m) return; const c = cfg(), tr = m.tipo === "transferencia";
    const cats = t => { const l = t === "ingreso" ? c.catIngreso : c.catEgreso; return l.includes(m.categoria) || !m.categoria ? l : [m.categoria, ...l]; };
    const opsTodas = [...S.ops].filter(o => o.estado !== "OP BAJA").sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    modal(`<div class="dlg"><div class="dh"><b>Editar movimiento</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="grid2">
        <label class="f">Tipo<select id="eT" ${tr ? "disabled" : ""}>${tr ? `<option>Transferencia entre cuentas</option>` : `<option value="egreso" ${m.tipo === "egreso" ? "selected" : ""}>Egreso (sale plata)</option><option value="ingreso" ${m.tipo === "ingreso" ? "selected" : ""}>Ingreso (entra plata)</option>`}</select></label>
        <label class="f">Fecha<input type="date" id="eF" value="${esc(m.fecha || "")}"></label>
        <label class="f">Monto<input id="eM" class="num" inputmode="decimal" value="${esc(nf.format(num(m.monto)))}"></label>
        <label class="f">${tr ? "Desde" : "Cuenta"}${selCuentas("eC", m.cuentaId)}</label>
        ${tr ? `<label class="f">Hacia${selCuentas("eD", m.cuentaDestinoId)}</label>` : `<label class="f">Categoría<select id="eK"></select></label>`}
        <label class="f full">Concepto<input id="eX" value="${esc(m.concepto || "")}"></label>
        ${tr ? "" : `<label class="f full">Operación relacionada<select id="eO"><option value="">Sin operación</option>${opsTodas.map(o => `<option value="${esc(o._id)}" ${o._id === m.opId ? "selected" : ""}>OP ${esc(o.num)} · ${esc(clean(o.cliente?.nombre))} · ${esc(String(o.fecha || "").slice(0, 4))}</option>`).join("")}</select></label>`}
        <div class="f full"><span style="font-size:.72rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.05em">Comprobante</span>
          <div class="row" style="gap:8px;align-items:center;margin-top:4px"><span id="eFileN" class="muted" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${(() => { const fi = m.fileId && AD.filesAll.find(x => x._id === m.fileId); return fi ? esc(fi.name) : "Sin comprobante"; })()}</span>
          <button type="button" class="btn sm" id="eFile">${m.fileId ? "Reemplazar" : "Adjuntar"}</button>${m.fileId ? `<button type="button" class="btn sm" id="eFileQ">Quitar</button>` : ""}</div></div>
      </div>${m.ref || m.movVinculado ? `<div class="note">Este movimiento viene de un pago o cobro registrado: al guardar también se corrigen la fecha, el monto y la cuenta allá.</div>` : ""}</div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="eOk">Guardar cambios</button></div></div>`);
    fmtIn("#eM");
    const syncK = () => { const k = $("#eK"); if (!k) return; const t = $("#eT").value; k.innerHTML = cats(t).map(x => `<option ${x === m.categoria ? "selected" : ""}>${esc(x)}</option>`).join(""); };
    if (!tr) { $("#eT").onchange = syncK; syncK(); }
    let nuevoFile = null, quitarFile = false;
    $("#eFile").onclick = async () => { const [x] = await elegirArchivo(); if (!x) return; if (!tipoArchivo(x)) { toast("Formato no admitido: PDF o imagen"); return; } nuevoFile = x; quitarFile = false; $("#eFileN").textContent = "Nuevo: " + x.name; $("#eFileN").style.color = "#15803d"; };
    if ($("#eFileQ")) $("#eFileQ").onclick = () => { nuevoFile = null; quitarFile = true; $("#eFileN").textContent = "Se va a quitar el comprobante"; $("#eFileN").style.color = "#b91c1c"; };
    $("#eOk").onclick = async () => {
      const monto = parseMoney($("#eM").value); if (!monto) { toast("Poné el monto"); return; }
      const fecha = $("#eF").value || m.fecha, cuentaId = $("#eC").value;
      if (tr && cuentaId === $("#eD").value) { toast("Elegí dos cuentas distintas"); return; }
      const b = clone(m); delete b._id;
      Object.assign(b, { fecha, monto, cuentaId, concepto: clean($("#eX").value), editado: new Date().toISOString(), editadoPor: S.uid || null });
      if (tr) b.cuentaDestinoId = $("#eD").value;
      else { b.tipo = $("#eT").value; b.categoria = $("#eK").value; const oid = $("#eO").value; b.opId = oid || null; b.opNum = oid ? (opById(oid) || {}).num || null : null; }
      const bt = $("#eOk"); bt.disabled = true;
      try {
        // comprobante: el anterior queda guardado en el historial; el movimiento pasa a apuntar al nuevo
        if (nuevoFile) { const row = await subirArchivo(nuevoFile, { cat: "Comprobante de caja", opId: b.opId || null, opNum: b.opNum || null }); if (m.fileId) b.fileAnterior = m.fileId; b.fileId = row._id; }
        else if (quitarFile) { b.fileAnterior = m.fileId; b.fileId = null; }
        await guardar("movs", m._id, b);
        // lo vinculado
        for (const x of AD.cxp) if ((x.pagos || []).some(p => p.movId === m._id)) { const nb = clone(x); delete nb._id; nb.pagos = nb.pagos.map(p => p.movId === m._id ? Object.assign(p, { fecha, monto, cuentaId }) : p); await guardar("cxp", x._id, nb); }
        for (const x of AD.planes) if ((x.pagos || []).some(p => p.movId === m._id)) { const nb = clone(x); delete nb._id; nb.pagos = nb.pagos.map(p => p.movId === m._id ? Object.assign(p, { fecha, monto, cuentaId }) : p); await guardar("planes", x._id, nb); }
        for (const x of AD.pagares) if ((x.cuotas || []).some(q => q.cobro && q.cobro.movId === m._id)) { const nb = clone(x); delete nb._id; nb.cuotas = nb.cuotas.map(q => q.cobro && q.cobro.movId === m._id ? Object.assign(q, { cobro: Object.assign(q.cobro, q.cobro.enPesos ? { fecha, cuentaId, montoPesos: monto } : { fecha, cuentaId, monto }) }) : q); await guardar("pagares", x._id, nb); }
        closeModal(); toast("Movimiento actualizado");
      } catch (z) { bt.disabled = false; err(z); }
    };
  }
  async function subirA(col, id, cat) {
    const [fl] = await elegirArchivo(); if (!fl) return;
    const lista = col === "movs" ? AD.movs : col === "cxp" ? AD.cxp : AD.facts;
    const it = lista.find(x => x._id === id); if (!it) return;
    try { const row = await subirArchivo(fl, { cat, opId: it.opId || null, opNum: it.opNum || null }); const b = clone(it); delete b._id; b.fileId = row._id; await guardar(col, id, b); toast("Archivo subido"); }
    catch (x) { toast(x.message || "No se pudo subir", 5000); }
  }
  function confirmar(tit, txt, fn) {
    modal(`<div class="dlg"><div class="dh"><b>${esc(tit)}</b><button class="x" data-close>×</button></div><div class="db"><p style="margin:0">${esc(txt)}</p></div><div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="adOk">Confirmar</button></div></div>`);
    $("#adOk").onclick = async () => { closeModal(); await fn(); };
  }
  function selCuentas(id, sel, mon) { return `<select id="${id}">${cfg().cuentas.filter(c => !mon || (c.moneda || "ARS") === mon).map(c => `<option value="${esc(c.id)}" ${sel === c.id ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}</select>`; }
  function selOps(id, sel) { return `<select id="${id}"><option value="">Sin operación</option>${[...opsAdm()].sort((a, b) => num(b.num) - num(a.num)).map(o => `<option value="${esc(o._id)}" ${sel === o._id ? "selected" : ""}>OP ${esc(o.num)} · ${esc(clean(o.cliente?.nombre))}</option>`).join("")}</select>`; }
  const fmtIn = id => { const i = $(id); if (i) i.onblur = () => { const v = parseMoney(i.value); i.value = v == null ? "" : nf.format(v); }; };
  function modalMov(pre = {}) {
    const tipo = pre.tipo || "egreso";
    const c = cfg();
    modal(`<div class="dlg"><div class="dh"><b>${tipo === "transferencia" ? "Transferencia entre cuentas" : "Nuevo movimiento"}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="grid2">
        ${tipo === "transferencia" ? "" : `<label class="f">Tipo<select id="mT"><option value="egreso" ${tipo === "egreso" ? "selected" : ""}>Egreso (sale plata)</option><option value="ingreso" ${tipo === "ingreso" ? "selected" : ""}>Ingreso (entra plata)</option><option value="transferencia">Transferencia entre cuentas</option></select></label>`}
        <label class="f">Fecha<input type="date" id="mF" value="${todayISO()}"></label>
        <label class="f">Monto<input id="mM" class="num" inputmode="decimal"></label>
        <label class="f">${tipo === "transferencia" ? "Desde" : "Cuenta"}${selCuentas("mC", c.cuentas[0]?.id)}</label>
        ${tipo === "transferencia" ? `<label class="f">Hacia${selCuentas("mD", c.cuentas[1]?.id)}</label>` : `<label class="f" id="mKL">Categoría<select id="mK"></select></label><label class="f" id="mDL" hidden>Hacia${selCuentas("mD", c.cuentas[1]?.id)}</label>`}
      </div>
      <label class="f">Concepto<input id="mX" placeholder="${tipo === "transferencia" ? "Ej: depósito de efectivo" : "Ej: pago de luz, cobro de seña…"}"></label>
      ${tipo === "transferencia" ? "" : `<label class="f" id="mOL">Operación relacionada (opcional)${selOps("mO", "")}</label>`}
      <div class="row"><button class="btn" id="mFile">Adjuntar comprobante</button><span class="note" id="mFileN">Sin comprobante</span></div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="mOk">Guardar</button></div></div>`);
    const syncK = () => { const k = $("#mK"); if (!k) return; const t = $("#mT").value;
      const tr = t === "transferencia"; $("#mKL").hidden = tr; $("#mDL").hidden = !tr; $("#mOL").hidden = tr;
      $("#mC").closest("label").firstChild.textContent = tr ? "Desde" : "Cuenta";
      if (tr) return; k.innerHTML = (t === "ingreso" ? c.catIngreso : c.catEgreso).map(x => `<option>${esc(x)}</option>`).join(""); };
    if ($("#mT")) { $("#mT").onchange = syncK; syncK(); }
    fmtIn("#mM");
    let file = null;
    $("#mFile").onclick = async () => { const [x] = await elegirArchivo(); if (x) { if (!tipoArchivo(x)) { toast("Formato no admitido: PDF o imagen"); return; } file = x; $("#mFileN").textContent = x.name; } };
    $("#mOk").onclick = async () => {
      const monto = parseMoney($("#mM").value); if (!monto) { toast("Poné el monto"); return; }
      const t = $("#mT") ? $("#mT").value : "transferencia";
      if (t === "transferencia" && $("#mC").value === $("#mD").value) { toast("Elegí dos cuentas distintas"); return; }
      const opId = $("#mO") && t !== "transferencia" ? $("#mO").value : ""; const o = opId && opById(opId);
      const b = { tipo: t, fecha: $("#mF").value || todayISO(), monto, cuentaId: $("#mC").value, cuentaDestinoId: t === "transferencia" ? $("#mD").value : null, categoria: t === "transferencia" ? "" : ($("#mK") ? $("#mK").value : ""), concepto: $("#mX").value.trim(), opId: opId || null, opNum: o ? o.num : null, creado: new Date().toISOString(), por: S.uid || null };
      const bt = $("#mOk"); bt.disabled = true;
      try {
        if (file) { const row = await subirArchivo(file, { cat: "Comprobante de caja", opId: b.opId, opNum: b.opNum }); b.fileId = row._id; }
        await guardar("movs", "m" + uid(), b); closeModal(); toast("Movimiento guardado");
      } catch (x) { bt.disabled = false; toast(x.message || "No se pudo guardar", 5000); }
    };
  }
  function modalImportar(lista) {
    const c = cfg();
    const caja = (c.cuentas.find(x => x.tipo === "caja") || c.cuentas[0] || {}).id;
    const banco = (c.cuentas.find(x => x.tipo === "banco") || c.cuentas[0] || {}).id;
    // ingresos cargados a mano que todavía no están vinculados a un cobro
    const libres = AD.movs.filter(m => m.tipo === "ingreso" && !m.ref).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const dias = (a, b) => Math.abs((new Date(a) - new Date(b)) / 864e5);
    const usados = new Set();
    const sugerido = p => { const m = libres.find(m => !usados.has(m._id) && Math.abs(num(m.monto) - num(p.monto)) < 1 && dias(m.fecha, p.fecha) <= 20); if (m) usados.add(m._id); return m ? m._id : ""; };
    const optsMov = sel => `<option value="">— No está cargado —</option>` + libres.slice(0, 200).map(m => `<option value="${esc(m._id)}" ${m._id === sel ? "selected" : ""}>${esc(fCorta(m.fecha))} · ${esc(money(m.monto))} · ${esc(cuentaNom(m.cuentaId))} · ${esc((m.concepto || "").slice(0, 40))}</option>`).join("");
    modal(`<div class="dlg wide"><div class="dh"><b>Pasar cobros de clientes a caja</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note">Son los pagos registrados en "Pagos del cliente" de cada operación (efectivo, transferencia o tarjeta).<br>
        • Si todavía <b>no</b> los cargaste: elegí la cuenta y tocá <b>Pasar a caja</b>.<br>
        • Si <b>ya los cargaste a mano</b>: en "Ya cargado como" elegí ese movimiento (si coincide monto y fecha ya aparece elegido) y tocá <b>Ya están cargados a mano</b>. Así no se duplican.</div>
      <div class="card"><div class="scroll"><table class="t"><thead><tr><th></th><th>Fecha</th><th>OP</th><th>Cliente</th><th>Concepto</th><th class="r">Monto</th><th>Cuenta</th><th>Ya cargado como</th></tr></thead><tbody>
      ${lista.map(({ o, p }, i) => `<tr data-i="${i}"><td><input type="checkbox" checked style="width:auto"></td><td>${esc(fCorta(p.fecha))}</td><td>${esc(o.num)}</td><td>${esc(clean(o.cliente?.nombre))}</td><td>${esc(p.tipo)}<br><small class="muted">${esc(p.medio)}</small></td><td class="r">${esc(money(p.monto))}</td>
        <td>${selCuentas("ic" + i, p.medio === "Efectivo" ? caja : banco)}</td><td><select class="vinc" style="max-width:260px">${optsMov(sugerido(p))}</select></td></tr>`).join("")}
      </tbody></table></div></div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><span style="flex:1"></span><button class="btn" id="iMan">Ya están cargados a mano</button><button class="btn pri" id="iOk">Pasar a caja</button></div></div>`);
    $("#iOk").onclick = async () => {
      const b = $("#iOk"); b.disabled = true; let n = 0;
      for (const tr of $$("#modal tbody tr")) {
        if (!tr.querySelector("input[type=checkbox]").checked) continue;
        const { o, p } = lista[+tr.dataset.i];
        try {
          await guardar("movs", "m" + uid(), { tipo: "ingreso", fecha: p.fecha || todayISO(), monto: num(p.monto), cuentaId: tr.querySelector("select").value, categoria: "Cobro a cliente", concepto: `${p.tipo} · ${clean(o.cliente?.nombre)}`, opId: o._id, opNum: o.num || null, ref: `pago:${o._id}:${p.id}`, fileId: p.fileId || null, creado: new Date().toISOString(), por: S.uid || null });
          n++;
        } catch (x) { err(x); }
      }
      closeModal(); toast(`${n} cobro${n === 1 ? "" : "s"} pasado${n === 1 ? "" : "s"} a caja`);
    };
    $("#iMan").onclick = async () => {
      const b = $("#iMan"); b.disabled = true; let n = 0;
      for (const tr of $$("#modal tbody tr")) {
        if (!tr.querySelector("input[type=checkbox]").checked) continue;
        const { o, p } = lista[+tr.dataset.i]; const movId = tr.querySelector(".vinc").value;
        try {
          if (movId) {
            // vincula el movimiento cargado a mano con el cobro (y con la OP)
            const m = AD.movs.find(x => x._id === movId); const nb = clone(m); delete nb._id;
            Object.assign(nb, { ref: `pago:${o._id}:${p.id}`, opId: nb.opId || o._id, opNum: nb.opNum || o.num || null, categoria: nb.categoria || "Cobro a cliente" });
            await guardar("movs", movId, nb);
          } else {
            // sin movimiento elegido: solo se marca el cobro como cargado a mano
            const snap = await S.db.doc("pagos/" + o._id).get(); const d = snap.exists ? clone(snap.data()) : { items: [] };
            d.items = (d.items || []).map(x => x.id === p.id ? Object.assign({}, x, { cargadoManual: true, cargadoManualPor: S.uid || null, cargadoManualEl: new Date().toISOString() }) : x);
            await S.db.doc("pagos/" + o._id).set(d);
          }
          n++;
        } catch (x) { err(x); }
      }
      closeModal(); toast(`${n} cobro${n === 1 ? "" : "s"} marcado${n === 1 ? "" : "s"} como cargado${n === 1 ? "" : "s"} a mano`);
    };
  }

  function exportarMovs(movs) {
    if (!window.XLSX) { toast("No cargó el generador de Excel"); return; }
    const filas = [...movs].reverse().map(m => ({ "Fecha": fCorta(m.fecha), "Tipo": m.tipo, "Concepto": m.concepto, "Categoría": m.categoria, "Cuenta": cuentaNom(m.cuentaId), "Cuenta destino": m.cuentaDestinoId ? cuentaNom(m.cuentaDestinoId) : "", "OP": m.opNum || "", "Ingreso": m.tipo === "ingreso" ? num(m.monto) : null, "Egreso": m.tipo === "egreso" ? num(m.monto) : null, "Transferencia": m.tipo === "transferencia" ? num(m.monto) : null, "Cargado": tsTxt(m.creado), "Por": quien(m.por) }));
    descargarXlsx({ "Movimientos": filas.length ? filas : [{ "Fecha": "Sin movimientos" }], "Saldos": cfg().cuentas.map(c => ({ "Cuenta": c.nombre, "Tipo": c.tipo, "Saldo inicial": num(c.saldoInicial), "Saldo actual": saldoCuenta(c) })) }, `Caja AutoTrato ${AD.f.mes ? mesTxt(AD.f.mes) : "completa"}.xlsx`);
  }
  async function descargarXlsx(hojas, fname) {
    const wb = XLSX.utils.book_new();
    Object.entries(hojas).forEach(([n, filas]) => { const ws = XLSX.utils.json_to_sheet(filas); ws["!cols"] = Object.keys(filas[0] || {}).map(h => ({ wch: Math.min(40, Math.max(h.length + 2, ...filas.map(f => String(f[h] ?? "").length + 1))) })); XLSX.utils.book_append_sheet(wb, ws, n.slice(0, 31)); });
    const blob = new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const dl = window.claude && claude.use ? await claude.use("downloads").catch(() => null) : null;
    if (dl) { try { await dl.save({ filename: fname, data: blob }); toast("Excel listo"); } catch (e) { if (e && e.code !== "declined") toast("No se pudo descargar (" + (e.code || "error") + ")"); } }
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove(); }
  }

  /* ===== Pagos a proveedores ===== */
  function sugeridasCompra() {
    return S.ops.filter(o => o.estado !== "OP BAJA").filter(o => { const r = AD.rentAll[o._id]; return r && num(r.costoCompra) > 0 && !esPropio(r.proveedor) && !AD.cxp.some(x => x.opId === o._id && x.categoria === "Compra de unidad"); });
  }
  function vCxp(el) {
    const f = AD.f;
    const q = f.qCxp.trim().toLowerCase();
    const filas = AD.cxp.map(x => ({ x, e: estadoCxp(x) }))
      .filter(({ x, e }) => (f.estCxp === "pend" ? e.est !== "Pagada" : f.estCxp === "pag" ? e.est === "Pagada" : true) && (!q || [x.proveedor, x.concepto, x.categoria, x.opNum].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => String(a.x.vence || "9999").localeCompare(String(b.x.vence || "9999")));
    const tot = filas.reduce((a, r) => a + r.e.resta, 0);
    const sug = sugeridasCompra();
    el.innerHTML = `${sug.length ? `<div class="warnbox row sp"><span><b>${sug.length} unidad${sug.length > 1 ? "es" : ""}</b> con costo de compra cargado en la ficha de rentabilidad y sin cuenta a pagar.</span><button class="btn sm" id="pSug">Crear cuentas a pagar</button></div>` : ""}
      <div class="tb">
        <label class="f grow">Buscar<input id="pq" value="${esc(f.qCxp)}" placeholder="Proveedor, concepto u OP"></label>
        <label class="f">Mostrar<select id="pe"><option value="pend" ${f.estCxp === "pend" ? "selected" : ""}>Pendientes</option><option value="pag" ${f.estCxp === "pag" ? "selected" : ""}>Pagadas</option><option value="" ${!f.estCxp ? "selected" : ""}>Todas</option></select></label>
        <span style="flex:1"></span>
        <button class="btn pri" id="pNew" style="background:var(--a-admin);border-color:var(--a-admin)">+ Cuenta a pagar</button>
      </div>
      ${filas.length ? `<div class="card"><h3>${f.estCxp === "pag" ? "Pagadas" : "A pagar"} <span class="sub">${filas.length} · resta ${esc(money(tot))}</span></h3><div class="scroll"><table class="t"><thead><tr><th>Vence</th><th>Proveedor</th><th>Concepto</th><th>OP</th><th class="r">Monto</th><th class="r">Resta</th><th>Estado</th><th>Comp.</th><th></th></tr></thead><tbody>
        ${filas.map(({ x, e }) => { const fi = x.fileId && AD.filesAll.find(z => z._id === x.fileId); return `<tr data-id="${esc(x._id)}">
          <td>${esc(fCorta(x.vence) || "—")}</td><td><b>${esc(x.proveedor)}</b></td><td>${esc(x.concepto || "")}<br><small class="muted">${esc(x.categoria || "")}</small></td>
          <td>${x.opId ? `<button class="lnk" data-open="${esc(x.opId)}">${esc(x.opNum || "")}</button>` : ""}</td>
          <td class="r">${esc(money(totalCxp(x)))}${(x.extras || []).length ? `<br><small class="muted">+${x.extras.length} ítem${x.extras.length > 1 ? "s" : ""}</small>` : ""}</td><td class="r"><b>${esc(money(e.resta))}</b></td>
          <td><span class="chip ${e.est === "Pagada" ? "g" : e.est === "Vencida" ? "b" : e.est === "Parcial" ? "a" : "w"}">${e.est}</span></td>
          <td>${fi ? `<button class="lnk" data-fv="${esc(fi._id)}">Ver</button>` : `<button class="btn sm" data-fup="${esc(x._id)}">Subir</button>`}</td>
          <td class="act"><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm" data-det="${esc(x._id)}">${AD.cxpAbierta === x._id ? "Ocultar" : "Detalle"} (${(x.pagos || []).length})</button>${e.est !== "Pagada" ? `<button class="btn sm" data-pay="${esc(x._id)}">Pagar</button>` : ""}<button class="btn sm" data-edit="${esc(x._id)}">Editar</button><button class="x" data-del="${esc(x._id)}" title="Eliminar">×</button></span></td></tr>
          ${AD.cxpAbierta === x._id ? `<tr class="det"><td colspan="9" style="background:var(--bg);padding:12px 16px"><div class="grid2" style="gap:18px;align-items:start">
            <div><b style="font-size:.85rem">Qué se le paga</b><table class="t" style="margin-top:6px;background:#fff"><tbody>
              <tr><td>${esc(x.concepto || x.categoria || "Monto principal")}</td><td class="r">${esc(money(x.monto))}</td><td></td></tr>
              ${(x.extras || []).map((i, k) => `<tr><td>${esc(i.concepto)}${i.fecha ? ` <small class="muted">${esc(fCorta(i.fecha))}</small>` : ""}</td><td class="r">${esc(money(i.monto))}</td><td class="act"><button class="x" data-xdel="${esc(x._id)}:${k}" title="Quitar">×</button></td></tr>`).join("")}
              <tr><td><b>Total</b></td><td class="r"><b>${esc(money(totalCxp(x)))}</b></td><td></td></tr></tbody></table>
              <div class="row" style="gap:6px;margin-top:8px"><input id="xiC" placeholder="Concepto (ej: patentamiento, accesorios)" style="flex:2;min-width:0"><input id="xiM" class="num" inputmode="decimal" placeholder="Monto" style="flex:1;min-width:0"><button class="btn sm pri" data-xadd="${esc(x._id)}">+ Sumar</button></div></div>
            <div><b style="font-size:.85rem">Pagos realizados</b>${(x.pagos || []).length ? `<table class="t" style="margin-top:6px;background:#fff"><tbody>${(x.pagos || []).slice().sort((a, b) => String(a.fecha).localeCompare(b.fecha)).map(p => `<tr><td>${esc(fCorta(p.fecha))}</td><td>${esc(cuentaNom(p.cuentaId))}</td><td class="r">${esc(money(p.monto))}</td><td class="act"><button class="x" data-ydel="${esc(x._id)}:${esc(p.movId || p.fecha + "|" + p.monto + "|" + p.cuentaId)}" title="Quitar pago">×</button></td></tr>`).join("")}
              <tr><td colspan="2"><b>Pagado</b></td><td class="r"><b>${esc(money(e.pag))}</b></td><td></td></tr><tr><td colspan="2"><b>Resta</b></td><td class="r"><b>${esc(money(e.resta))}</b></td><td></td></tr></tbody></table>` : `<div class="note" style="margin-top:6px">Todavía no hay pagos.</div>`}</div>
          </div></td></tr>` : ""}`; }).join("")}
      </tbody></table></div></div>` : `<div class="empty">${f.estCxp === "pend" ? "No hay pagos pendientes." : "No hay cuentas para mostrar."}</div>`}`;
    el.querySelector("#pq").oninput = e => { f.qCxp = e.target.value; };
    el.querySelector("#pq").onkeydown = e => { if (e.key === "Enter") { e.target.blur(); dibujar(); } };
    el.querySelector("#pq").onchange = () => dibujar();
    el.querySelector("#pe").onchange = e => { f.estCxp = e.target.value; dibujar(); };
    el.querySelector("#pNew").onclick = () => modalCxp();
    const sg = el.querySelector("#pSug"); if (sg) sg.onclick = () => crearSugeridas(sug);
    el.onclick = e => {
      const op = e.target.closest("[data-open]"); if (op) { salir(op.dataset.open); return; }
      const fv = e.target.closest("[data-fv]"); if (fv) { const fi = AD.filesAll.find(z => z._id === fv.dataset.fv); if (fi) verArchivo(fi); return; }
      const up = e.target.closest("[data-fup]"); if (up) { subirA("cxp", up.dataset.fup, "Factura de proveedor"); return; }
      const dt = e.target.closest("[data-det]"); if (dt) { AD.cxpAbierta = AD.cxpAbierta === dt.dataset.det ? null : dt.dataset.det; dibujar(); return; }
      const xa = e.target.closest("[data-xadd]"); if (xa) {
        const x = AD.cxp.find(z => z._id === xa.dataset.xadd), c = clean($("#xiC").value), m = parseMoney($("#xiM").value);
        if (!c || !m) { toast("Poné concepto y monto"); return; }
        const b = clone(x); delete b._id; b.extras = [...(b.extras || []), { concepto: c, monto: m, fecha: todayISO() }];
        guardar("cxp", x._id, b).then(() => toast("Sumado a la cuenta de " + x.proveedor)).catch(err); return;
      }
      const xd = e.target.closest("[data-xdel]"); if (xd) {
        const [id, k] = xd.dataset.xdel.split(":"); const x = AD.cxp.find(z => z._id === id);
        confirmar("Quitar ítem", `Se quita "${x.extras[+k].concepto}" de la cuenta.`, async () => { const b = clone(x); delete b._id; b.extras.splice(+k, 1); try { await guardar("cxp", id, b); } catch (z) { err(z); } }); return;
      }
      const yd = e.target.closest("[data-ydel]"); if (yd) {
        const i = yd.dataset.ydel.indexOf(":"), id = yd.dataset.ydel.slice(0, i), key = yd.dataset.ydel.slice(i + 1), x = AD.cxp.find(z => z._id === id);
        const pg = (x.pagos || []).find(p => (p.movId || p.fecha + "|" + p.monto + "|" + p.cuentaId) === key);
        confirmar("Quitar pago", `Se quita el pago de ${money(pg.monto)} del ${fCorta(pg.fecha)}${pg.movId ? " y su movimiento en Caja y bancos" : ""}.`, async () => {
          try { const b = clone(x); delete b._id; b.pagos = b.pagos.filter(p => p !== b.pagos.find(q => (q.movId || q.fecha + "|" + q.monto + "|" + q.cuentaId) === key)); if (pg.movId) await borrar("movs", pg.movId); await guardar("cxp", id, b); } catch (z) { err(z); }
        }); return;
      }
      const pay = e.target.closest("[data-pay]"); if (pay) { modalPagarCxp(AD.cxp.find(z => z._id === pay.dataset.pay)); return; }
      const ed = e.target.closest("[data-edit]"); if (ed) { modalCxp(AD.cxp.find(z => z._id === ed.dataset.edit)); return; }
      const d = e.target.closest("[data-del]"); if (d) confirmar("Eliminar cuenta a pagar", "Se elimina la cuenta a pagar. Los pagos que ya pasaron a caja quedan en caja.", async () => { try { await borrar("cxp", d.dataset.del); } catch (x) { err(x); } });
    };
  }
  function modalCxp(x) {
    const c = cfg(), ed = !!x; x = x || { proveedor: "", concepto: "", categoria: "Compra de unidad", monto: null, vence: "", opId: "" };
    const provs = [...new Set(AD.cxp.map(z => z.proveedor).filter(Boolean))].sort();
    modal(`<div class="dlg"><div class="dh"><b>${ed ? "Editar" : "Nueva"} cuenta a pagar</b><button class="x" data-close>×</button></div>
      <div class="db"><datalist id="dlProvs">${provs.map(p => `<option value="${esc(p)}">`).join("")}</datalist><div class="grid2">
        <label class="f">Proveedor<input id="xP" list="dlProvs" value="${esc(x.proveedor)}" placeholder="Agencia, particular, gestor…"></label>
        <label class="f">Categoría<select id="xK">${c.catEgreso.map(k => `<option ${k === x.categoria ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></label>
        <label class="f">Monto<input id="xM" class="num" inputmode="decimal" value="${x.monto ? esc(nf.format(x.monto)) : ""}"></label>
        <label class="f">Vencimiento<input type="date" id="xV" value="${esc(x.vence || "")}"></label>
      </div>
      <label class="f">Concepto<input id="xC" value="${esc(x.concepto || "")}" placeholder="Ej: Hilux SRX AB123CD, factura 0001-0000123"></label>
      <label class="f">Operación relacionada (opcional)${selOps("xO", x.opId || "")}</label>
      ${ed ? "" : `<div class="row"><button class="btn" id="xFile">Adjuntar factura o boleto</button><span class="note" id="xFileN">Sin archivo</span></div>`}</div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="xOk">Guardar</button></div></div>`);
    fmtIn("#xM");
    let file = null;
    const xf = $("#xFile"); if (xf) xf.onclick = async () => { const [z] = await elegirArchivo(); if (z) { if (!tipoArchivo(z)) { toast("Formato no admitido: PDF o imagen"); return; } file = z; $("#xFileN").textContent = z.name; } };
    $("#xOk").onclick = async () => {
      const monto = parseMoney($("#xM").value), prov = clean($("#xP").value);
      if (!prov || !monto) { toast("Completá proveedor y monto"); return; }
      const opId = $("#xO").value, o = opId && opById(opId);
      const b = Object.assign(clone(x), { proveedor: prov, categoria: $("#xK").value, monto, vence: $("#xV").value, concepto: $("#xC").value.trim(), opId: opId || null, opNum: o ? o.num : null });
      delete b._id; if (!ed) { b.pagos = []; b.creado = new Date().toISOString(); b.por = S.uid || null; }
      const bt = $("#xOk"); bt.disabled = true;
      try {
        if (file) { const row = await subirArchivo(file, { cat: "Factura de proveedor", opId: b.opId, opNum: b.opNum }); b.fileId = row._id; }
        await guardar("cxp", ed ? x._id : "c" + uid(), b); closeModal(); toast("Guardado");
      } catch (z) { bt.disabled = false; toast(z.message || "No se pudo guardar", 5000); }
    };
  }
  function modalPagarCxp(x) {
    if (!x) return; const e = estadoCxp(x);
    modal(`<div class="dlg"><div class="dh"><b>Pagar a ${esc(x.proveedor)}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note">${esc(x.concepto || x.categoria || "")} · Total ${esc(money(totalCxp(x)))} · Resta ${esc(money(e.resta))}</div>
      <div class="grid2"><label class="f">Fecha<input type="date" id="yF" value="${todayISO()}"></label>
        <label class="f">Monto<input id="yM" class="num" inputmode="decimal" value="${esc(nf.format(e.resta))}"></label>
        <label class="f">Sale de${selCuentas("yC", (cfg().cuentas.find(c => c.tipo === "banco") || cfg().cuentas[0] || {}).id).replace("</select>", `<option value="_cliente">Pagó el cliente directo al proveedor</option><option value="_otro">Otro (indicar quién)</option></select>`)}</label>
        <label class="f" id="yQL" hidden>¿Quién pagó?<input id="yQ" placeholder="Ej: María, financiera, otro concesionario"></label></div>
      <div class="note" id="yNota">Se registra como egreso en Caja y bancos.</div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="yOk">Registrar pago</button></div></div>`);
    fmtIn("#yM");
    $("#yC").onchange = () => { const v = $("#yC").value, ext = v.startsWith("_"); $("#yQL").hidden = v !== "_otro"; $("#yNota").textContent = ext ? "Queda registrado como pagado al proveedor, pero no sale de ninguna caja ni banco de Autotrato." : "Se registra como egreso en Caja y bancos."; };
    $("#yOk").onclick = async () => {
      const monto = parseMoney($("#yM").value); if (!monto) { toast("Poné el monto"); return; }
      const sel = $("#yC").value;
      if (sel === "_otro" && !clean($("#yQ").value)) { toast("Indicá quién pagó"); return; }
      const bt = $("#yOk"); bt.disabled = true;
      const movId = "m" + uid(), fecha = $("#yF").value || todayISO(), cuentaId = sel;
      if (sel.startsWith("_")) {
        try {
          const quien = sel === "_cliente" ? "cliente" : clean($("#yQ").value);
          const b = clone(x); delete b._id; b.pagos = [...(b.pagos || []), { fecha, monto, cuentaId: sel === "_cliente" ? "_cliente" : "_otro:" + quien, externo: true, quien }];
          await guardar("cxp", x._id, b); closeModal(); toast("Pago registrado");
        } catch (z) { bt.disabled = false; err(z); }
        return;
      }
      try {
        await guardar("movs", movId, { tipo: "egreso", fecha, monto, cuentaId, categoria: x.categoria || "Otros", concepto: `${x.proveedor}${x.concepto ? " · " + x.concepto : ""}`, opId: x.opId || null, opNum: x.opNum || null, ref: `cxp:${x._id}`, fileId: x.fileId || null, creado: new Date().toISOString(), por: S.uid || null });
        const b = clone(x); delete b._id; b.pagos = [...(b.pagos || []), { fecha, monto, cuentaId, movId }];
        await guardar("cxp", x._id, b); closeModal(); toast("Pago registrado");
      } catch (z) { bt.disabled = false; err(z); }
    };
  }
  // el costo de compra de la ficha de rentabilidad pasa solo a "Pagos a proveedores" (una cuenta a pagar por operación)
  const esPropio = p => /AUTO\s*TRATO/i.test(String(p || ""));
  window.ATcxpCompra = async (o, r) => {
    if (!o || !r || !num(r.costoCompra)) return;
    if (esPropio(r.proveedor)) return;   // stock propio (usado tomado por Autotrato): no hay nada que pagar
    const todas = (await S.db.collection("cxp").get()).docs.map(d => ({ ...d.data(), _id: d.id }));
    const cur = todas.find(x => x.opId === o._id && x.categoria === "Compra de unidad");
    const base = { proveedor: clean(r.proveedor) || "Sin proveedor", categoria: "Compra de unidad", monto: num(r.costoCompra), concepto: `${nombreAuto(o.unidad)} ${o.unidad?.dominio && !/ASIGNAR/i.test(o.unidad.dominio) ? o.unidad.dominio : ""}`.trim(), opId: o._id, opNum: o.num };
    if (cur) {
      if (cur.proveedor === base.proveedor && num(cur.monto) === base.monto) return;
      const b = Object.assign(clone(cur), base, { vence: cur.vence || r.fechaCompra || "" }); delete b._id;
      await guardar("cxp", cur._id, b); toast("Se actualizó la cuenta a pagar a " + base.proveedor);
    } else {
      await guardar("cxp", "c" + uid(), Object.assign(base, { vence: r.fechaCompra || "", pagos: [], creado: new Date().toISOString(), por: S.uid || null }));
      toast(`Se creó la cuenta a pagar a ${base.proveedor} en Administración → Pagos a proveedores`, 5000);
    }
  };
  async function crearSugeridas(ops) {
    let n = 0;
    for (const o of ops) {
      const r = AD.rentAll[o._id];
      try { await guardar("cxp", "c" + uid(), { proveedor: clean(r.proveedor) || "Sin proveedor", categoria: "Compra de unidad", monto: num(r.costoCompra), vence: "", concepto: `${nombreAuto(o.unidad)} ${o.unidad?.dominio || ""}`.trim(), opId: o._id, opNum: o.num, pagos: [], creado: new Date().toISOString(), por: S.uid || null }); n++; } catch (x) { err(x); }
    }
    toast(`${n} cuenta${n === 1 ? "" : "s"} a pagar creada${n === 1 ? "" : "s"}. Completá el vencimiento.`);
  }

  /* ===== Facturación ===== */
  function vFact(el) {
    const ops = opsVivas().sort((a, b) => num(b.num) - num(a.num));
    const sinF = ops.filter(o => !AD.facts.some(x => x.opId === o._id));
    el.innerHTML = `<div class="card"><h3>Facturas <span class="sub">${AD.facts.length} cargadas · ${sinF.length} operaciones sin factura</span><span style="flex:1"></span><button class="btn sm pri" id="fNew" style="background:var(--a-admin);border-color:var(--a-admin)">+ Cargar factura</button></h3>
        <div class="note" style="padding:10px 14px 0">La factura se emite en ARCA o en el sistema de facturación de siempre; acá se registra el número y se guarda el PDF junto a la operación.</div>
        <div class="scroll"><table class="t"><thead><tr><th>OP</th><th>Cliente</th><th>Estado</th><th>Factura</th><th>Fecha</th><th class="r">Monto</th><th>PDF</th><th></th></tr></thead><tbody>
        ${ops.slice(0, 80).map(o => { const fa = AD.facts.find(x => x.opId === o._id); const fi = fa && fa.fileId && AD.filesAll.find(z => z._id === fa.fileId); return `<tr>
          <td><button class="lnk" data-open="${esc(o._id)}">${esc(o.num)}</button></td><td>${esc(clean(o.cliente?.nombre))}</td><td>${estadoChip(o.estado)}</td>
          <td>${fa ? `<b>${esc(fa.tipo)} ${esc(fa.numero)}</b>` : `<span class="chip ${o.estado === "FINALIZADO" ? "b" : "m"}">Sin factura</span>`}</td>
          <td>${fa ? esc(fCorta(fa.fecha)) : ""}</td><td class="r">${fa ? esc(money(fa.monto, o.moneda)) : ""}</td>
          <td>${fi ? `<button class="lnk" data-fv="${esc(fi._id)}">Ver</button>` : fa ? `<button class="btn sm" data-fup="${esc(fa._id)}">Subir</button>` : ""}</td>
          <td class="act">${fa ? `<button class="btn sm" data-fed="${esc(fa._id)}">Editar</button>` : `<button class="btn sm" data-fadd="${esc(o._id)}">Cargar</button>`}</td></tr>`; }).join("") || `<tr><td colspan="8" class="muted">No hay operaciones.</td></tr>`}
        </tbody></table></div></div>`;
    el.querySelector("#fNew").onclick = () => modalFact();
    el.onclick = e => {
      const op = e.target.closest("[data-open]"); if (op) { salir(op.dataset.open); return; }
      const fv = e.target.closest("[data-fv]"); if (fv) { const fi = AD.filesAll.find(z => z._id === fv.dataset.fv); if (fi) verArchivo(fi); return; }
      const up = e.target.closest("[data-fup]"); if (up) { subirA("facturas", up.dataset.fup, "Factura"); return; }
      const fa = e.target.closest("[data-fadd]"); if (fa) { modalFact(null, fa.dataset.fadd); return; }
      const fe = e.target.closest("[data-fed]"); if (fe) { modalFact(AD.facts.find(z => z._id === fe.dataset.fed)); }
    };
  }

  /* ===== Comisiones: cuenta corriente por vendedor ===== */
  const entregado = o => o.estado === "FINALIZADO" || (o.logistica && o.logistica.estadoEnvio === "ENTREGADO");
  function comisionOp(o) {
    const it = ((AD.liq[mesDe(o.fecha)] || {}).items || {})[o._id];
    const calc = comisionCalc(o);
    return { calc, monto: it && it.manual != null ? num(it.manual) : calc.monto, manual: !!(it && it.manual != null) };
  }
  function ctaVendedor(v) {
    const ops = opsVivas().filter(o => (o.vendedor || "Sin vendedor") === v).sort((a, b) => String(a.fecha).localeCompare(b.fecha));
    const pagos = AD.compagos.filter(p => p.vendedor === v);
    const pagadas = new Set(pagos.flatMap(p => p.opIds || []));
    const filas = ops.map(o => ({ o, ...comisionOp(o), pagada: pagadas.has(o._id), ent: entregado(o) }));
    const dev = filas.reduce((a, r) => a + r.monto, 0) + pagos.filter(p => p.tipo === "saldo").reduce((a, p) => a + num(p.monto), 0);
    const pag = pagos.filter(p => p.tipo !== "saldo").reduce((a, p) => a + num(p.monto), 0);
    const exig = filas.filter(r => r.ent && !r.pagada).reduce((a, r) => a + r.monto, 0);
    return { ops: filas, pagos, dev, pag, saldo: dev - pag, exig };
  }
  function vCom(el) {
    const f = AD.f;
    const vends = [...new Set([...(S.cfg?.vendedores || []), ...opsVivas().map(o => o.vendedor || "Sin vendedor"), ...AD.compagos.map(p => p.vendedor)])].filter(Boolean);
    if (!f.vend || !vends.includes(f.vend)) f.vend = vends[0] || "";
    const ctas = vends.map(v => [v, ctaVendedor(v)]);
    const c = f.vend ? ctaVendedor(f.vend) : null;
    // libro: comisiones (debe) y pagos (haber) en orden de fecha
    let libro = [];
    if (c) {
      c.ops.forEach(r => libro.push({ fecha: r.o.fecha, tipo: "com", txt: `Comisión OP ${r.o.num} · ${clean(r.o.cliente?.nombre)}`, sub: `${mesTxt(mesDe(r.o.fecha))} · ${r.manual ? "cargada a mano" : r.calc.nota}`, debe: r.monto, r }));
      c.pagos.forEach(p => libro.push({ fecha: p.fecha, tipo: p.tipo === "saldo" ? "saldo" : "pago", txt: p.tipo === "saldo" ? "Saldo anterior" : `Pago${p.opIds && p.opIds.length ? " · OP " + p.opIds.map(id => (opById(id) || {}).num).filter(Boolean).join(", ") : ""}`, sub: p.tipo === "saldo" ? (p.nota || "") : `${cuentaNom(p.cuentaId)}${p.nota ? " · " + p.nota : ""}`, debe: p.tipo === "saldo" ? num(p.monto) : 0, haber: p.tipo === "saldo" ? 0 : num(p.monto), p }));
      const rk = { saldo: 0, com: 1, pago: 2 }; libro.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || rk[a.tipo] - rk[b.tipo]);
      let run = 0; libro.forEach(l => { run += num(l.debe) - num(l.haber); l.saldo = run; });
    }
    const mes = f.mesCom;
    const meses = [...new Set([mesHoy(), ...opsAdm().map(o => mesDe(o.fecha))])].filter(Boolean).sort().reverse();
    const opsMes = opsVivas().filter(o => mesDe(o.fecha) === mes);
    const porV = {}; opsMes.forEach(o => { (porV[o.vendedor || "Sin vendedor"] = porV[o.vendedor || "Sin vendedor"] || []).push({ o, ...comisionOp(o) }); });
    el.innerHTML = `<div class="acc">${ctas.map(([v, x]) => `<div class="kpi ${v === f.vend ? "sel blue" : ""}" data-vsel="${esc(v)}"><small>${esc(v)}</small><b>${esc(money(x.saldo))}</b><span class="sm2">${x.exig > 0.5 ? `A pagar ya (autos entregados): <b style="font-size:inherit;color:var(--accent)">${esc(money(x.exig))}</b>` : "Nada exigible"}</span></div>`).join("") || `<div class="empty">No hay vendedores.</div>`}</div>
      ${c ? `<div class="card"><h3>Cuenta corriente · ${esc(f.vend)} <span class="sub">Comisiones ${esc(money(c.dev))} · Pagado ${esc(money(c.pag))} · Saldo ${esc(money(c.saldo))}</span><span style="flex:1"></span>
          <button class="btn sm" id="vSaldo">Cargar saldo anterior</button><button class="btn sm" id="vXls">Exportar</button><button class="btn sm pri" id="vPay" style="background:var(--a-admin);border-color:var(--a-admin)">+ Registrar pago</button></h3>
        ${libro.length ? `<div class="scroll"><table class="t"><thead><tr><th>Fecha</th><th>Detalle</th><th>Estado</th><th class="r">Comisión</th><th class="r">Pago</th><th class="r">Saldo</th><th></th></tr></thead><tbody>
          ${libro.map(l => `<tr><td>${esc(fCorta(l.fecha))}</td><td>${l.r ? `<button class="lnk" data-open="${esc(l.r.o._id)}">${esc(l.txt)}</button>` : `<b>${esc(l.txt)}</b>`}<br><small class="muted">${esc(l.sub)}</small></td>
            <td>${l.r ? (l.r.pagada ? `<span class="chip g">Pagada</span>` : l.r.ent ? `<span class="chip a">Entregado · a pagar</span>` : `<span class="chip m">Auto sin entregar</span>`) : ""}</td>
            <td class="r">${l.debe ? esc(money(l.debe)) : ""}</td><td class="r">${l.haber ? `<span class="out">${esc(money(l.haber))}</span>` : ""}</td><td class="r"><b>${esc(money(l.saldo))}</b></td>
            <td class="act">${l.p ? `<button class="x" data-pdel="${esc(l.p._id)}" title="Eliminar">×</button>` : ""}</td></tr>`).join("")}
        </tbody></table></div>` : `<div class="note" style="padding:14px">Sin movimientos todavía.</div>`}</div>` : ""}
      <div class="card"><h3>Comisiones del mes <span class="sub">Para el objetivo mensual: cuentan en el mes en que se cargó la operación</span><span style="flex:1"></span>
        <select id="cmMes" style="width:auto">${meses.map(m => `<option value="${m}" ${m === mes ? "selected" : ""}>${mesTxt(m)}</option>`).join("")}</select></h3>
        ${Object.keys(porV).length ? Object.entries(porV).map(([v, its]) => `<div style="border-top:1px solid var(--line)">
          <div class="row sp" style="padding:10px 14px"><span><b>${esc(v)}</b> <span class="muted">· ${its.length} unidad${its.length > 1 ? "es" : ""} · regla: ${esc(reglaTxt(v))}</span></span><b>${esc(money(its.reduce((a, r) => a + r.monto, 0)))}</b></div>
          <div class="scroll"><table class="t"><tbody>${its.map(r => `<tr><td style="width:70px"><button class="lnk" data-open="${esc(r.o._id)}">${esc(r.o.num)}</button></td><td>${esc(clean(r.o.cliente?.nombre))}</td><td>${esc(nombreAuto(r.o.unidad))}</td><td class="muted">${esc(r.manual ? "Cargada a mano" : r.calc.nota)}</td>
            <td class="r" style="width:170px"><input class="num" data-cm="${esc(r.o._id)}" value="${esc(nf.format(r.monto))}" style="text-align:right"></td></tr>`).join("")}</tbody></table></div></div>`).join("") : `<div class="note" style="padding:14px">No hay operaciones cargadas en ${esc(mesTxt(mes))}.</div>`}
        <div class="note" style="padding:10px 14px">Las reglas se configuran en Ajustes. Si corregís un monto acá, se actualiza también en la cuenta corriente.</div></div>`;
    el.querySelector("#cmMes").onchange = e => { f.mesCom = e.target.value; dibujar(); };
    if (c) {
      el.querySelector("#vPay").onclick = () => modalPagoVend(f.vend, c);
      el.querySelector("#vSaldo").onclick = () => modalSaldoVend(f.vend);
      el.querySelector("#vXls").onclick = () => descargarXlsx({ ["Cta cte " + f.vend]: libro.length ? libro.map(l => ({ "Fecha": fCorta(l.fecha), "Detalle": l.txt, "Info": l.sub, "Comisión": l.debe || null, "Pago": l.haber || null, "Saldo": l.saldo })) : [{ "Fecha": "Sin movimientos" }] }, `Cuenta corriente ${f.vend}.xlsx`);
    }
    el.querySelectorAll("[data-cm]").forEach(i => {
      i.onblur = async () => {
        const v = parseMoney(i.value); const o = opById(i.dataset.cm); if (!o) return;
        const m = mesDe(o.fecha); const calc = comisionCalc(o).monto; const nl = clone(AD.liq[m] || { items: {} }); nl.items = nl.items || {};
        nl.items[o._id] = Object.assign({}, nl.items[o._id], { vendedor: o.vendedor, manual: v == null || Math.abs(v - calc) < 0.5 ? null : v });
        i.value = nf.format(v == null ? calc : v);
        try { await guardar("liq", m, nl); } catch (x) { err(x); }
      };
      i.onkeydown = e => { if (e.key === "Enter") i.blur(); };
    });
    el.onclick = e => {
      const vs = e.target.closest("[data-vsel]"); if (vs) { f.vend = vs.dataset.vsel; dibujar(); return; }
      const op = e.target.closest("[data-open]"); if (op) { salir(op.dataset.open); return; }
      const d = e.target.closest("[data-pdel]"); if (d) {
        const p = AD.compagos.find(x => x._id === d.dataset.pdel); if (!p) return;
        confirmar(p.tipo === "saldo" ? "Eliminar saldo anterior" : "Eliminar pago", p.tipo === "saldo" ? "Se elimina el saldo anterior cargado." : "Se elimina el pago de la cuenta corriente y su egreso en Caja y bancos.", async () => {
          try { if (p.movId) await borrar("movs", p.movId).catch(() => {}); await borrar("compagos", p._id); } catch (x) { err(x); }
        });
      }
    };
  }
  function modalPagoVend(v, c) {
    const pend = c.ops.filter(r => !r.pagada && r.monto > 0).sort((a, b) => (b.ent - a.ent) || String(a.o.fecha).localeCompare(b.o.fecha));
    modal(`<div class="dlg"><div class="dh"><b>Pago de comisión · ${esc(v)}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note">Saldo actual ${esc(money(c.saldo))}. Marcá las operaciones que estás pagando (las de autos ya entregados vienen marcadas).</div>
      ${pend.length ? `<div class="card"><div class="scroll"><table class="t"><tbody>${pend.map((r, i) => `<tr><td style="width:30px"><input type="checkbox" data-pi="${i}" ${r.ent ? "checked" : ""} style="width:auto"></td><td>OP ${esc(r.o.num)} · ${esc(clean(r.o.cliente?.nombre))}<br><small class="muted">${esc(mesTxt(mesDe(r.o.fecha)))} · ${r.ent ? "entregado" : "sin entregar"}</small></td><td class="r">${esc(money(r.monto))}</td></tr>`).join("")}</tbody></table></div></div>` : `<div class="note">No hay comisiones pendientes por operación. Podés registrar igual un pago a cuenta.</div>`}
      <div class="grid2"><label class="f">Monto<input id="vM" class="num" inputmode="decimal"></label><label class="f">Fecha<input type="date" id="vF" value="${todayISO()}"></label>
        <label class="f">Sale de${selCuentas("vC", (cfg().cuentas.find(x => x.tipo === "banco") || cfg().cuentas[0] || {}).id)}</label></div>
      <label class="f">Nota<input id="vN" placeholder="Opcional"></label>
      <div class="row"><button class="btn" id="vFile">Adjuntar comprobante</button><span class="note" id="vFileN">Sin comprobante</span></div>
      <div class="note">Se registra también como egreso en Caja y bancos, categoría Comisiones.</div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="vOk">Registrar pago</button></div></div>`);
    const sum = () => { const t = $$("#modal [data-pi]").filter(x => x.checked).reduce((a, x) => a + pend[+x.dataset.pi].monto, 0); $("#vM").value = t ? nf.format(t) : ""; };
    $$("#modal [data-pi]").forEach(x => x.onchange = sum); sum(); fmtIn("#vM");
    let file = null;
    $("#vFile").onclick = async () => { const [z] = await elegirArchivo(); if (z) { if (!tipoArchivo(z)) { toast("Formato no admitido: PDF o imagen"); return; } file = z; $("#vFileN").textContent = z.name; } };
    $("#vOk").onclick = async () => {
      const monto = parseMoney($("#vM").value); if (!monto) { toast("Poné el monto"); return; }
      const opIds = $$("#modal [data-pi]").filter(x => x.checked).map(x => pend[+x.dataset.pi].o._id);
      const bt = $("#vOk"); bt.disabled = true;
      const id = "k" + uid(), movId = "m" + uid(), fecha = $("#vF").value || todayISO(), cuentaId = $("#vC").value, nota = $("#vN").value.trim();
      try {
        let fileId = null;
        if (file) { const row = await subirArchivo(file, { cat: "Comprobante de caja", opId: null, opNum: null }); fileId = row._id; }
        await guardar("movs", movId, { tipo: "egreso", fecha, monto, cuentaId, categoria: "Comisiones", concepto: `Comisión ${v}${opIds.length ? " · OP " + opIds.map(x => (opById(x) || {}).num).join(", ") : ""}`, ref: `compago:${id}`, fileId, creado: new Date().toISOString(), por: S.uid || null });
        await guardar("compagos", id, { vendedor: v, tipo: "pago", fecha, monto, cuentaId, movId, opIds, nota, fileId, creado: new Date().toISOString(), por: S.uid || null });
        closeModal(); toast("Pago registrado");
      } catch (z) { bt.disabled = false; err(z); }
    };
  }
  function modalSaldoVend(v) {
    modal(`<div class="dlg"><div class="dh"><b>Saldo anterior · ${esc(v)}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note">Para arrancar con lo que ya venías llevando: lo que se le debía a ${esc(v)} antes de empezar a usar esta cuenta corriente. Si él le debía a la empresa, ponelo en negativo.</div>
      <div class="grid2"><label class="f">Monto<input id="sM" class="num" inputmode="decimal"></label><label class="f">A la fecha<input type="date" id="sF" value="${todayISO()}"></label></div>
      <label class="f">Nota<input id="sN" placeholder="Ej: comisiones pendientes hasta noviembre"></label></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="sOk">Guardar</button></div></div>`);
    $("#sOk").onclick = async () => {
      const t = $("#sM").value.trim(); const neg = t.startsWith("-"); let m = parseMoney(t.replace(/^-/, "")); if (!m) { toast("Poné el monto"); return; } if (neg) m = -m;
      try { await guardar("compagos", "k" + uid(), { vendedor: v, tipo: "saldo", fecha: $("#sF").value || todayISO(), monto: m, nota: $("#sN").value.trim(), creado: new Date().toISOString(), por: S.uid || null }); closeModal(); toast("Saldo anterior cargado"); }
      catch (z) { err(z); }
    };
  }
  function reglaTxt(v) { const r = (cfg().comisiones || {})[v]; if (!r || !num(r.valor)) return "sin configurar"; return r.tipo === "fijo" ? `${money(r.valor)} por unidad` : r.tipo === "pct_venta" ? `${r.valor}% del valor de venta` : `${r.valor}% de la ganancia`; }
  function modalFact(x, opId) {
    const ed = !!x; const o0 = opById(opId || (x && x.opId)); x = x || { tipo: "B", numero: "", fecha: todayISO(), monto: o0 ? totales(o0).total : null, opId: opId || "" };
    modal(`<div class="dlg"><div class="dh"><b>${ed ? "Editar" : "Cargar"} factura</b><button class="x" data-close>×</button></div>
      <div class="db"><label class="f">Operación${selOps("fO", x.opId)}</label><div class="grid2">
        <label class="f">Tipo<select id="fT">${["A", "B", "C", "Nota de crédito"].map(t => `<option ${t === x.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="f">Número<input id="fN" value="${esc(x.numero)}" placeholder="0001-00001234"></label>
        <label class="f">Fecha<input type="date" id="fF" value="${esc(x.fecha)}"></label>
        <label class="f">Monto<input id="fM" class="num" inputmode="decimal" value="${x.monto ? esc(nf.format(x.monto)) : ""}"></label></div>
      ${ed ? "" : `<div class="row"><button class="btn" id="fFile">Adjuntar PDF de la factura</button><span class="note" id="fFileN">Sin archivo</span></div>`}</div>
      <div class="df">${ed ? `<button class="btn" id="fDel" style="margin-right:auto">Eliminar</button>` : ""}<button class="btn" data-close>Cancelar</button><button class="btn pri" id="fOk">Guardar</button></div></div>`);
    fmtIn("#fM");
    $("#fO").onchange = e => { const o = opById(e.target.value); if (o && !$("#fM").value) $("#fM").value = nf.format(totales(o).total); };
    let file = null;
    const ff = $("#fFile"); if (ff) ff.onclick = async () => { const [z] = await elegirArchivo(".pdf,.jpg,.jpeg,.png"); if (z) { file = z; $("#fFileN").textContent = z.name; } };
    const fd = $("#fDel"); if (fd) fd.onclick = () => { closeModal(); confirmar("Eliminar factura", "Se elimina el registro de la factura (el PDF queda en la carpeta de la operación).", async () => { try { await borrar("facturas", x._id); } catch (z) { err(z); } }); };
    $("#fOk").onclick = async () => {
      const oid = $("#fO").value, o = opById(oid); if (!o) { toast("Elegí la operación"); return; }
      if (!clean($("#fN").value)) { toast("Poné el número de factura"); return; }
      const b = Object.assign(clone(x), { opId: oid, opNum: o.num, cliente: clean(o.cliente?.nombre), tipo: $("#fT").value, numero: clean($("#fN").value), fecha: $("#fF").value, monto: parseMoney($("#fM").value) });
      delete b._id; if (!ed) { b.creado = new Date().toISOString(); b.por = S.uid || null; }
      const bt = $("#fOk"); bt.disabled = true;
      try {
        if (file) { const row = await subirArchivo(file, { cat: "Factura", opId: oid, opNum: o.num }); b.fileId = row._id; }
        await guardar("facturas", ed ? x._id : "f" + uid(), b); closeModal(); toast("Factura guardada");
      } catch (z) { bt.disabled = false; toast(z.message || "No se pudo guardar", 5000); }
    };
  }
  /* ===== Pagarés ===== */
  function estCuota(c) { return c.cobro ? "Cobrada" : c.vence < todayISO() ? "Vencida" : "Pendiente"; }
  function cuotasPag() {
    const out = [];
    AD.pagares.filter(p => !p.anulado).forEach(p => (p.cuotas || []).forEach(c => out.push({ p, c, est: estCuota(c) })));
    return out.sort((a, b) => String(a.c.vence).localeCompare(b.c.vence));
  }
  function resPagare(p) {
    const tot = (p.cuotas || []).reduce((a, c) => a + num(c.monto), 0), cob = (p.cuotas || []).filter(c => c.cobro).reduce((a, c) => a + num(c.cobro.monto != null ? c.cobro.monto : c.monto), 0);
    const venc = (p.cuotas || []).filter(c => estCuota(c) === "Vencida").length;
    const prox = (p.cuotas || []).find(c => !c.cobro);
    return { tot, cob, resta: tot - cob, venc, prox, fin: !prox };
  }
  function detallePagare(p) {
    const r = resPagare(p);
    return `<table class="t" style="background:#fff"><thead><tr><th>Cuota</th><th>Vencimiento</th><th class="r">Monto</th><th>Estado</th><th>Fecha de pago</th><th>Cobrado en</th><th class="r">Cobrado</th><th></th></tr></thead><tbody>
              ${p.cuotas.map(c => { const est = estCuota(c); return `<tr><td>${c.n}/${p.cuotas.length}</td><td>${esc(fCorta(c.vence))}</td><td class="r">${esc(money(c.monto, p.moneda))}</td>
                <td><span class="chip ${est === "Cobrada" ? "g" : est === "Vencida" ? "b" : "w"}">${est}</span></td>
                <td>${c.cobro ? esc(fCorta(c.cobro.fecha)) : "—"}</td><td>${c.cobro ? (c.cobro.movId ? esc(cuentaNom(c.cobro.cuentaId)) + (c.cobro.enPesos ? `<br><small class="muted">en pesos ${esc(money(c.cobro.montoPesos))} · cot. ${esc(nf.format(c.cobro.cotiz))}</small>` : "") : `<span class="muted">registro anterior</span>`) : ""}</td>
                <td class="r">${c.cobro ? esc(money(c.cobro.monto ?? c.monto, p.moneda)) : ""}</td>
                <td class="act">${c.cobro ? "" : `<button class="btn sm" data-cob="${esc(p._id)}:${c.n}">Cobrar</button>`}</td></tr>`; }).join("")}
              <tr><td colspan="6"><b>Cobrado</b></td><td class="r"><b>${esc(money(r.cob, p.moneda))}</b></td><td></td></tr>
              <tr><td colspan="6"><b>Resta</b></td><td class="r"><b>${esc(money(r.resta, p.moneda))}</b></td><td></td></tr></tbody></table>`;
  }
  function vPagares(el) {
    const f = AD.f, rows = cuotasPag().filter(r => r.est !== "Cobrada");
    const porMon = {}; rows.forEach(r => { porMon[r.p.moneda] = (porMon[r.p.moneda] || 0) + num(r.c.monto); });
    const venc = rows.filter(r => r.est === "Vencida"), mesH = mesHoy();
    const esteMes = rows.filter(r => mesDe(r.c.vence) === mesH);
    const meses = {}; rows.forEach(r => { (meses[mesDe(r.c.vence)] = meses[mesDe(r.c.vence)] || []).push(r); });
    const lista = AD.pagares.filter(p => !p.anulado).map(p => ({ p, r: resPagare(p) })).filter(x => f.verPag === "curso" ? !x.r.fin : f.verPag === "fin" ? x.r.fin : true).sort((a, b) => String((a.r.prox || {}).vence || "9").localeCompare((b.r.prox || {}).vence || "9"));
    const vista = f.pagVista || "venc";
    const todos = AD.pagares.filter(p => !p.anulado).map(p => ({ p, r: resPagare(p) }));
    const nFin = todos.filter(x => x.r.fin).length, nDeuda = todos.filter(x => !x.r.fin && x.r.venc).length, nDia = todos.length - nFin - nDeuda;
    el.innerHTML = `<div class="row" style="gap:8px;margin-bottom:12px"><button class="btn ${vista === "venc" ? "pri" : ""}" data-pv="venc" ${vista === "venc" ? 'style="background:var(--a-admin);border-color:var(--a-admin)"' : ""}>Vencimientos</button><button class="btn ${vista === "lista" ? "pri" : ""}" data-pv="lista" ${vista === "lista" ? 'style="background:var(--a-admin);border-color:var(--a-admin)"' : ""}>Listado de pagarés (${todos.length})</button><span style="flex:1"></span><button class="btn pri" id="gNew2" style="background:var(--a-admin);border-color:var(--a-admin)">+ Cargar pagaré</button></div>
      ${vista === "lista" ? `<div class="kpis"><div class="kpi"><small>Pagarés cargados</small><b>${todos.length}</b></div><div class="kpi ok"><small>Cancelados</small><b>${nFin}</b><span class="sm2">pagados completos</span></div><div class="kpi"><small>En curso al día</small><b>${nDia}</b></div><div class="kpi ${nDeuda ? "neg" : "ok"}"><small>Con cuotas vencidas</small><b>${nDeuda}</b><span class="sm2">${nDeuda ? "deben" : "nadie debe"}</span></div></div>` : `<div class="kpis">
        <div class="kpi blue"><small>A cobrar en pagarés</small><b>${Object.entries(porMon).map(([m, v]) => esc(money(v, m))).join(" · ") || esc(money(0))}</b><span class="sm2">${rows.length} cuota${rows.length === 1 ? "" : "s"} pendiente${rows.length === 1 ? "" : "s"}</span></div>
        <div class="kpi"><small>Vencen en ${esc(mesTxt(mesH))}</small><b>${esteMes.length}</b><span class="sm2">${[...new Set(esteMes.map(r => r.p.moneda))].map(m => esc(money(esteMes.filter(r => r.p.moneda === m).reduce((a, r) => a + num(r.c.monto), 0), m))).join(" · ") || "—"}</span></div>
        <div class="kpi ${venc.length ? "neg" : "ok"}"><small>Cuotas vencidas sin cobrar</small><b>${venc.length}</b><span class="sm2">${[...new Set(venc.map(r => r.p.moneda))].map(m => esc(money(venc.filter(r => r.p.moneda === m).reduce((a, r) => a + num(r.c.monto), 0), m))).join(" · ") || "Al día"}</span></div>
      </div>`}
      ${vista === "venc" ? `<div class="card"><h3>Vencimientos por mes <span class="sub">Cuotas sin cobrar</span><span style="flex:1"></span><button class="btn sm pri" id="gNew" style="background:var(--a-admin);border-color:var(--a-admin)">+ Cargar pagaré</button></h3>
        ${Object.keys(meses).length ? Object.entries(meses).sort().map(([m, rs]) => `<div style="border-top:1px solid var(--line)"><div class="row sp" style="padding:9px 14px;background:var(--bg)"><b>${esc(mesTxt(m))}${m < mesH ? " · atrasadas" : ""}</b><span class="muted">${[...new Set(rs.map(r => r.p.moneda))].map(mo => esc(money(rs.filter(r => r.p.moneda === mo).reduce((a, r) => a + num(r.c.monto), 0), mo))).join(" · ")}</span></div>
          <div class="scroll"><table class="t"><tbody>${rs.map(r => `<tr><td style="width:100px">${esc(fCorta(r.c.vence))}</td><td><b>${esc(r.p.firmante || r.p.cliente || "")}</b>${r.p.opNum ? ` · <button class="lnk" data-open="${esc(r.p.opId)}">OP ${esc(r.p.opNum)}</button>` : ""}</td><td>Cuota ${r.c.n}/${r.p.cuotas.length}</td>
            <td><span class="chip ${r.est === "Vencida" ? "b" : "w"}">${r.est}</span></td><td class="r"><b>${esc(money(r.c.monto, r.p.moneda))}</b></td><td class="act"><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm" data-gdet="${esc(r.p._id)}" data-gk="${esc(r.p._id)}:${r.c.n}">${AD.pagAbiertoK === r.p._id + ":" + r.c.n ? "Ocultar" : "Detalle"}</button><button class="btn sm" data-cob="${esc(r.p._id)}:${r.c.n}">Cobrar</button></span></td></tr>
            ${AD.pagAbiertoK === r.p._id + ":" + r.c.n ? `<tr class="det"><td colspan="6" style="background:var(--bg);padding:12px 16px">${detallePagare(r.p)}</td></tr>` : ""}`).join("")}</tbody></table></div></div>`).join("") : `<div class="note" style="padding:14px">No hay cuotas de pagarés pendientes.</div>`}</div>` : ""}
      ${vista === "lista" ? `<div class="card"><h3>Pagarés <span class="sub">${AD.pagares.filter(p => !p.anulado).length} cargados</span><span style="flex:1"></span>
        <select id="gVer" style="width:auto"><option value="curso" ${f.verPag === "curso" ? "selected" : ""}>En curso</option><option value="fin" ${f.verPag === "fin" ? "selected" : ""}>Cancelados</option><option value="" ${!f.verPag ? "selected" : ""}>Todos</option></select></h3>
        ${lista.length ? `<div class="scroll"><table class="t"><thead><tr><th>Firmante</th><th>OP</th><th>Moneda</th><th class="r">Total</th><th class="r">Cobrado</th><th class="r">Resta</th><th>Cuotas pagadas</th><th>Situación</th><th>Próximo vto.</th><th>Archivo</th><th></th></tr></thead><tbody>
          ${lista.map(({ p, r }) => { const fi = p.fileId && AD.filesAll.find(z => z._id === p.fileId); return `<tr><td><b>${esc(p.firmante || p.cliente || "")}</b>${p.notas ? `<br><small class="muted">${esc(p.notas)}</small>` : ""}</td><td>${p.opId ? `<button class="lnk" data-open="${esc(p.opId)}">${esc(p.opNum)}</button>` : "—"}</td><td>${esc(p.moneda)}</td>
            <td class="r">${esc(money(r.tot, p.moneda))}</td><td class="r">${esc(money(r.cob, p.moneda))}</td><td class="r"><b>${esc(money(r.resta, p.moneda))}</b></td>
            <td>${p.cuotas.filter(c => c.cobro).length}/${p.cuotas.length}</td>
            <td>${r.fin ? `<span class="chip g">Cancelado</span>` : r.venc ? `<span class="chip b">Debe ${r.venc} cuota${r.venc > 1 ? "s" : ""}</span>` : `<span class="chip w">Al día</span>`}</td><td>${r.prox ? esc(fCorta(r.prox.vence)) : `<span class="chip g">Cancelado</span>`}</td>
            <td>${fi ? `<button class="lnk" data-fv="${esc(fi._id)}">Ver</button>` : `<button class="btn sm" data-gup="${esc(p._id)}">Subir</button>`}</td>
            <td class="act"><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm" data-gdet="${esc(p._id)}">${AD.pagAbierto === p._id ? "Ocultar" : "Detalle"}</button><button class="btn sm" data-ged="${esc(p._id)}">Editar</button></span></td></tr>
            ${AD.pagAbierto === p._id ? `<tr class="det"><td colspan="11" style="background:var(--bg);padding:12px 16px">
${detallePagare(p)}</td></tr>` : ""}`; }).join("")}</tbody></table></div>` : `<div class="note" style="padding:14px">No hay pagarés para mostrar.</div>`}</div>` : ""}
      <div class="note">Los pagarés se pueden cargar desde acá o desde la ficha de cada operación (panel de la derecha, "Pagarés").</div>`;
    const gn = el.querySelector("#gNew"); if (gn) gn.onclick = () => modalPagare();
    el.querySelector("#gNew2").onclick = () => modalPagare();
    const gv = el.querySelector("#gVer"); if (gv) gv.onchange = e => { f.verPag = e.target.value; dibujar(); };
    el.querySelectorAll("[data-pv]").forEach(b => b.onclick = () => { f.pagVista = b.dataset.pv; dibujar(); });
    el.onclick = e => {
      const op = e.target.closest("[data-open]"); if (op) { salir(op.dataset.open); return; }
      const fv = e.target.closest("[data-fv]"); if (fv) { const fi = AD.filesAll.find(z => z._id === fv.dataset.fv); if (fi) verArchivo(fi); return; }
      const up = e.target.closest("[data-gup]"); if (up) { subirPagare(up.dataset.gup); return; }
      const dt = e.target.closest("[data-gdet]"); if (dt) {
        if (dt.dataset.gk) { AD.pagAbiertoK = AD.pagAbiertoK === dt.dataset.gk ? null : dt.dataset.gk; AD.pagAbierto = null; }
        else { AD.pagAbierto = AD.pagAbierto === dt.dataset.gdet ? null : dt.dataset.gdet; AD.pagAbiertoK = null; }
        dibujar(); return; }
      const ed = e.target.closest("[data-ged]"); if (ed) { modalPagare(AD.pagares.find(z => z._id === ed.dataset.ged)); return; }
      const cb = e.target.closest("[data-cob]"); if (cb) { const [id, n] = cb.dataset.cob.split(":"); modalCobrarCuota(AD.pagares.find(z => z._id === id), +n); }
    };
  }
  async function subirPagare(id) {
    const p = AD.pagares.find(z => z._id === id); if (!p) return;
    const [fl] = await elegirArchivo(); if (!fl) return;
    try { const row = await subirArchivo(fl, { cat: "Pagaré", opId: p.opId || null, opNum: p.opNum || null }); const b = clone(p); delete b._id; b.fileId = row._id; await guardar("pagares", id, b); toast("Archivo subido"); } catch (x) { toast(x.message || "No se pudo subir", 5000); }
  }
  const opEtiqueta = o => `OP ${o.num} · ${clean(o.cliente?.nombre)} · ${String(o.fecha || "").slice(0, 4)}`;
  function modalPagare(p, opIdPre) {
    const ed = !!p; const o0 = opById(opIdPre || (p && p.opId));
    p = p ? clone(p) : { opId: opIdPre || "", moneda: (o0 && o0.moneda) || "ARS", firmante: o0 ? clean(o0.cliente?.nombre) : "", cuotas: [], notas: "" };
    let cuotas = clone(p.cuotas || []);
    modal(`<div class="dlg wide"><div class="dh"><b>${ed ? "Editar" : "Cargar"} pagaré</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="grid2">
        <label class="f">Operación (opcional)<input id="gOq" list="dlOpsAll" autocomplete="off" placeholder="N° de OP o cliente" value="${esc(p.opId && opById(p.opId) ? opEtiqueta(opById(p.opId)) : "")}"><input type="hidden" id="gO" value="${esc(p.opId || "")}"><span class="hint" id="gOinfo"></span>
          <datalist id="dlOpsAll">${[...S.ops].filter(o => o.estado !== "OP BAJA").sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map(o => `<option value="${esc(opEtiqueta(o))}">`).join("")}</datalist></label>
        <label class="f">Firmante<input id="gFi" value="${esc(p.firmante || "")}" placeholder="Nombre de quien firma"></label>
        <label class="f">Moneda<select id="gM"><option ${p.moneda === "ARS" ? "selected" : ""}>ARS</option><option ${p.moneda === "USD" ? "selected" : ""}>USD</option></select></label>
      </div>
      <div class="card" style="background:var(--bg)"><div class="row" style="padding:10px 14px;gap:10px;align-items:flex-end">
        <label class="f" style="flex:1 1 140px">Monto total<input id="gT" class="num" inputmode="decimal"></label>
        <label class="f" style="flex:1 1 90px">Cuotas<input id="gN" type="number" min="1" max="120" value="${cuotas.length || 1}"></label>
        <label class="f" style="flex:1 1 140px">Primer vencimiento<input type="date" id="gV" value="${esc((cuotas[0] && cuotas[0].vence) || addMeses(todayISO(), 1))}"></label>
        <button class="btn" id="gGen">${cuotas.length ? "Rearmar cuotas" : "Armar cuotas"}</button></div>
        <div class="note" style="padding:0 14px 10px">Arma cuotas iguales, una por mes. Después podés corregir cada fecha y monto. Si alguna ya se cobró, marcala.</div></div>
      <div class="card"><div class="scroll"><table class="t"><thead><tr><th>N°</th><th>Vencimiento</th><th class="r">Monto</th><th>Ya cobrada <button class="lnk" id="gAll" type="button" style="font-size:.75rem;text-transform:none;letter-spacing:0">marcar todas</button></th><th>Fecha de pago</th></tr></thead><tbody id="gRows"></tbody></table></div></div>
      <label class="f">Notas<input id="gNo" value="${esc(p.notas || "")}" placeholder="Opcional: garantía, aval, etc."></label>
      ${ed ? "" : `<div class="row"><button class="btn" id="gFile">Adjuntar pagaré escaneado</button><span class="note" id="gFileN">Sin archivo</span></div>`}</div>
      <div class="df">${ed ? `<button class="btn" id="gDel" style="margin-right:auto">Anular</button>` : ""}<button class="btn" data-close>Cancelar</button><button class="btn pri" id="gOk">Guardar</button></div></div>`);
    fmtIn("#gT");
    const tot = () => cuotas.reduce((a, c) => a + num(c.monto), 0);
    const draw = () => {
      $("#gRows").innerHTML = cuotas.map((c, i) => `<tr data-i="${i}"><td>${c.n}</td><td><input type="date" data-k="vence" value="${esc(c.vence)}"></td><td><input class="num" data-k="monto" value="${c.monto == null ? "" : esc(nf.format(c.monto))}" style="text-align:right"></td>
        <td>${c.cobro && c.cobro.movId ? `<span class="chip g">Cobrada ${esc(fCorta(c.cobro.fecha))}</span>` : `<input type="checkbox" data-k="cob" ${c.cobro ? "checked" : ""} style="width:auto">`}</td>
        <td>${c.cobro && !c.cobro.movId ? `<input type="date" data-k="fpago" value="${esc(c.cobro.fecha || "")}">` : c.cobro ? esc(fCorta(c.cobro.fecha)) : `<span class="muted">—</span>`}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">Poné el monto, la cantidad de cuotas y el primer vencimiento, y tocá "Armar cuotas".</td></tr>`;
      if (cuotas.length && !$("#gT").matches(":focus")) $("#gT").value = nf.format(tot());
    };
    draw();
    $("#gAll").onclick = () => { const todas = cuotas.every(c => c.cobro); cuotas.forEach(c => { if (c.cobro && c.cobro.movId) return; c.cobro = todas ? null : { fecha: c.vence, monto: c.monto, previo: true }; }); draw(); };
    $("#gGen").onclick = () => {
      const T = parseMoney($("#gT").value), n = Math.max(1, Math.min(120, Math.round(num($("#gN").value)))), v0 = $("#gV").value || todayISO();
      if (!T) { toast("Poné el monto total"); return; }
      if (cuotas.some(c => c.cobro && c.cobro.movId)) { toast("Hay cuotas cobradas desde caja: corregí las cuotas a mano"); return; }
      const base = Math.floor(T / n * 100) / 100; cuotas = Array.from({ length: n }, (_, i) => ({ n: i + 1, vence: addMeses(v0, i), monto: i === n - 1 ? Math.round((T - base * (n - 1)) * 100) / 100 : base }));
      draw();
    };
    $("#gRows").addEventListener("change", e => {
      const tr = e.target.closest("tr[data-i]"); if (!tr) return; const c = cuotas[+tr.dataset.i], k = e.target.dataset.k;
      if (k === "vence") c.vence = e.target.value;
      else if (k === "monto") { c.monto = parseMoney(e.target.value); e.target.value = c.monto == null ? "" : nf.format(c.monto); $("#gT").value = nf.format(tot()); }
      else if (k === "cob") { c.cobro = e.target.checked ? { fecha: c.vence, monto: c.monto, previo: true } : null; draw(); }
      else if (k === "fpago" && c.cobro) c.cobro.fecha = e.target.value || c.vence;
    });
    const buscarOp = () => {
      const q = clean($("#gOq").value); if (!q) { $("#gO").value = ""; $("#gOinfo").textContent = ""; return null; }
      let o = S.ops.find(x => opEtiqueta(x) === q);
      if (!o && /^\d+$/.test(q)) { const c = S.ops.filter(x => String(x.num) === q && x.estado !== "OP BAJA").sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))); o = c[0]; }
      $("#gO").value = o ? o._id : "";
      $("#gOinfo").textContent = o ? `${clean(o.cliente?.nombre)} · ${clean(o.unidad?.modelo)} · ${fCorta(o.fecha)}${o.importado ? " · planilla " + (o.anioPlanilla || "") : ""}` : "No encontré esa operación";
      return o;
    };
    $("#gOq").oninput = () => { const o = buscarOp(); if (o) { $("#gFi").value = clean(o.cliente?.nombre); $("#gM").value = o.moneda || "ARS"; } };
    if (p.opId) buscarOp();
    let file = null;
    const gf = $("#gFile"); if (gf) gf.onclick = async () => { const [z] = await elegirArchivo(); if (z) { if (!tipoArchivo(z)) { toast("Formato no admitido: PDF o imagen"); return; } file = z; $("#gFileN").textContent = z.name; } };
    const gd = $("#gDel"); if (gd) gd.onclick = () => { closeModal(); confirmar("Anular pagaré", "El pagaré deja de figurar en los vencimientos. Los cobros que ya pasaron a caja quedan en caja.", async () => { try { const b = clone(p); delete b._id; b.anulado = true; await guardar("pagares", p._id, b); } catch (x) { err(x); } }); };
    $("#gOk").onclick = async () => {
      if (!cuotas.length) { toast("Armá las cuotas primero"); return; }
      if (cuotas.some(c => !c.vence || !num(c.monto))) { toast("Revisá: cada cuota necesita fecha y monto"); return; }
      const oid = $("#gO").value, o = opById(oid);
      const b = Object.assign(clone(p), { opId: oid || null, opNum: o ? o.num : null, cliente: o ? clean(o.cliente?.nombre) : "", firmante: clean($("#gFi").value) || (o ? clean(o.cliente?.nombre) : ""), moneda: $("#gM").value, monto: tot(), cuotas, notas: $("#gNo").value.trim() });
      delete b._id; if (!ed) { b.creado = new Date().toISOString(); b.por = S.uid || null; }
      if (!b.firmante) { toast("Poné el firmante"); return; }
      const bt = $("#gOk"); bt.disabled = true;
      try {
        if (file) { const row = await subirArchivo(file, { cat: "Pagaré", opId: b.opId, opNum: b.opNum }); b.fileId = row._id; }
        await guardar("pagares", ed ? p._id : "g" + uid(), b); closeModal(); toast("Pagaré guardado");
      } catch (z) { bt.disabled = false; toast(z.message || "No se pudo guardar", 5000); }
    };
  }
  function modalCobrarCuota(p, n) {
    if (!p) return; const c = p.cuotas.find(x => x.n === n); if (!c) return;
    const usd = p.moneda === "USD";
    const ctasDe = mon => cfg().cuentas.filter(x => (x.moneda || "ARS") === mon);
    const monDef = usd ? (ctasDe("USD").length ? "USD" : "ARS") : (p.moneda || "ARS");
    modal(`<div class="dlg"><div class="dh"><b>Cobrar cuota ${n}/${p.cuotas.length} · ${esc(p.firmante || "")}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="note">Cuota de ${esc(money(c.monto, p.moneda))} · vence ${esc(fCorta(c.vence))}</div>
        <div class="grid2"><label class="f">Fecha de pago<input type="date" id="qF" value="${todayISO()}"></label>
          ${usd ? `<label class="f">Pagó en<select id="qMon"><option value="ARS" ${monDef === "ARS" ? "selected" : ""}>Pesos (con cotización)</option><option value="USD" ${monDef === "USD" ? "selected" : ""}>Dólares</option></select></label>` : ""}
          <label class="f" id="qCotL" ${usd && monDef === "ARS" ? "" : "hidden"}>Cotización del dólar<input id="qCot" class="num" inputmode="decimal" placeholder="Ej: 1.450"></label>
          <label class="f"><span id="qML">Monto cobrado</span><input id="qM" class="num" inputmode="decimal"></label>
          <label class="f">Entra a<span id="qCwrap"></span></label></div>
        <div class="note" id="qNota"></div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="qOk">Registrar cobro</button></div></div>`);
    fmtIn("#qM"); fmtIn("#qCot");
    const mon = () => $("#qMon") ? $("#qMon").value : (p.moneda || "ARS");
    const pinta = () => {
      const m = mon(), ctas = ctasDe(m), enPesos = usd && m === "ARS";
      $("#qCotL").hidden = !enPesos;
      $("#qML").textContent = `Monto cobrado (${m === "USD" ? "USD" : "pesos"})`;
      $("#qCwrap").innerHTML = ctas.length ? selCuentas("qC", (ctas.find(x => x.tipo === "banco") || ctas[0]).id, m) : `<div class="warnbox" style="margin:0">No hay cuentas en ${m}. Creala en Ajustes.</div>`;
      $("#qOk").disabled = !ctas.length;
      if (enPesos) { const cot = parseMoney($("#qCot").value); $("#qM").value = cot ? nf.format(Math.round(num(c.monto) * cot)) : ""; }
      else $("#qM").value = nf.format(c.monto);
      $("#qNota").textContent = enPesos ? `La cuota de ${money(c.monto, "USD")} se da por cobrada y en caja entran los pesos.` : "Se registra como ingreso en Caja y bancos.";
    };
    if ($("#qMon")) $("#qMon").onchange = pinta;
    $("#qCot").addEventListener("input", () => { const cot = parseMoney($("#qCot").value); if (cot) $("#qM").value = nf.format(Math.round(num(c.monto) * cot)); });
    pinta();
    $("#qOk").onclick = async () => {
      const ok = $("#qOk"), m = mon(), enPesos = usd && m === "ARS";
      const monto = parseMoney($("#qM").value); if (!monto) { toast("Poné el monto"); return; }
      const cot = enPesos ? parseMoney($("#qCot").value) : null; if (enPesos && !cot) { toast("Poné la cotización del dólar"); return; }
      ok.disabled = true; const movId = "m" + uid(), fecha = $("#qF").value || todayISO(), cuentaId = $("#qC").value;
      try {
        await guardar("movs", movId, { tipo: "ingreso", fecha, monto, cuentaId, categoria: "Cobro de pagaré", concepto: `Pagaré ${p.firmante || ""} · cuota ${n}/${p.cuotas.length}${enPesos ? ` (USD ${nf.format(c.monto)} a $${nf.format(cot)})` : ""}`, opId: p.opId || null, opNum: p.opNum || null, ref: `pagare:${p._id}:${n}`, creado: new Date().toISOString(), por: S.uid || null });
        const cobro = enPesos ? { fecha, monto: num(c.monto), cuentaId, movId, enPesos: true, cotiz: cot, montoPesos: monto } : { fecha, monto, cuentaId, movId };
        const b = clone(p); delete b._id; b.cuotas = b.cuotas.map(x => x.n === n ? Object.assign(x, { cobro }) : x);
        await guardar("pagares", p._id, b); closeModal(); toast("Cuota cobrada");
      } catch (z) { ok.disabled = false; err(z); }
    };
  }

  /* ===== Planes propios: financiación propia, el cliente le paga cuotas a Autotrato ===== */
  const opPorNum = n => S.ops.find(o => String(o.num) === String(n) && o.estado !== "OP BAJA") || S.ops.find(o => String(o.num) === String(n));
  function resPlan(p) {
    const pagos = (p.pagos || []).slice().sort((a, b) => String(a.fecha).localeCompare(b.fecha) || num(a.nCuota) - num(b.nCuota));
    const cobrado = num(p.aportePrevio) + pagos.reduce((a, x) => a + num(x.monto), 0);
    const pagadas = num(p.cuotasPrevias) + pagos.length;
    const total = num(p.montoTotal) || (num(p.cuotasTotales) * num(p.montoCuota));
    const ult = pagos[pagos.length - 1];
    const terminado = p.finalizado || (num(p.cuotasTotales) && pagadas >= num(p.cuotasTotales));
    // cuotas que ya deberían estar cobradas según la fecha de la primera cuota
    let debidas = null;
    if (p.primerVence) { const [y, m] = p.primerVence.split("-").map(Number), h = new Date(); debidas = (h.getFullYear() - y) * 12 + (h.getMonth() + 1 - m) + (h.getDate() >= (num(p.diaVence) || 1) ? 1 : 0); debidas = Math.max(0, Math.min(debidas, num(p.cuotasTotales) || debidas)); }
    const atrasadas = debidas == null ? 0 : Math.max(0, debidas - pagadas);
    // la cuota del mes está cobrada si ya se pagaron tantas cuotas como meses van desde la primera (aunque se haya pagado por adelantado)
    let mesPago = pagos.some(x => mesDe(x.fecha) === mesHoy());
    if (p.primerVence) { const [y, m] = p.primerVence.split("-").map(Number), h = new Date(), nMes = (h.getFullYear() - y) * 12 + (h.getMonth() + 1 - m) + 1; if (nMes >= 1) mesPago = pagadas >= nMes; }
    return { pagos, cobrado, pagadas, total, saldo: Math.max(0, total - cobrado), ult, terminado, atrasadas, mesPago };
  }
  function vPlanes(el) {
    const ps = AD.planes.filter(p => !p.eliminado);
    const act = ps.filter(p => !resPlan(p).terminado);
    const saldo = act.reduce((a, p) => a + resPlan(p).saldo, 0), atr = act.filter(p => resPlan(p).atrasadas > 0).length;
    el.innerHTML = `<div class="kpis"><div class="kpi blue"><small>Saldo a cobrar en planes propios</small><b>${esc(money(saldo))}</b><span class="sm2">${act.length} plan${act.length === 1 ? "" : "es"} en curso</span></div>
        <div class="kpi"><small>Cuotas de ${esc(mesTxt(mesHoy()))}</small><b>${act.filter(p => resPlan(p).mesPago).length}/${act.length}</b><span class="sm2">cobradas</span></div>
        <div class="kpi ${atr ? "neg" : ""}"><small>Con cuotas atrasadas</small><b>${atr}</b><span class="sm2">plan${atr === 1 ? "" : "es"}</span></div></div>
      <div class="row sp"><span class="note">Financiación propia: el cliente le paga cuotas a Autotrato. Cada cuota cobrada entra en Caja y bancos y el comprobante queda en la operación.</span><button class="btn pri" id="lNew" style="background:var(--a-admin);border-color:var(--a-admin)">+ Agregar plan</button></div>
      ${ps.length ? ps.map(p => { const r = resPlan(p), o = p.opId ? opById(p.opId) : null; return `<div class="card"><h3>${esc(p.nombre || (o ? clean(o.cliente.nombre) : "Plan"))} <span class="sub">${esc([p.opNum ? "OP " + p.opNum : "", o ? clean(o.unidad?.modelo) : ""].filter(Boolean).join(" · "))}</span><span style="flex:1"></span>
          ${r.terminado ? `<span class="chip g">Terminado</span>` : r.atrasadas ? `<span class="chip b">${r.atrasadas} cuota${r.atrasadas > 1 ? "s" : ""} atrasada${r.atrasadas > 1 ? "s" : ""}</span>` : r.mesPago ? `<span class="chip g">${esc(mesTxt(mesHoy()))} cobrada</span>` : `<span class="chip w">${esc(mesTxt(mesHoy()))} sin cobrar${num(p.diaVence) ? " · vence el " + esc(p.diaVence) : ""}</span>`}
          ${r.terminado ? "" : `<button class="btn sm pri" data-lpay="${esc(p._id)}" style="background:var(--a-admin);border-color:var(--a-admin)">Cobrar cuota</button>`}<button class="btn sm" data-led="${esc(p._id)}">Editar</button></h3>
        <div class="kpis" style="padding:12px 14px"><div class="kpi"><small>Cuotas cobradas</small><b>${r.pagadas}${num(p.cuotasTotales) ? "/" + num(p.cuotasTotales) : ""}</b><span class="sm2">${num(p.montoCuota) ? "de " + esc(money(p.montoCuota)) : ""}</span></div>
          <div class="kpi"><small>Cobrado</small><b>${esc(money(r.cobrado))}</b></div>
          <div class="kpi"><small>Saldo a cobrar</small><b>${r.total ? esc(money(r.saldo)) : "—"}</b><span class="sm2">${r.total ? "de " + esc(money(r.total)) : ""}</span></div>
          <div class="kpi"><small>Última cuota</small><b>${r.ult ? esc(money(r.ult.monto)) : "—"}</b><span class="sm2">${r.ult ? esc(fCorta(r.ult.fecha)) + " · N° " + esc(r.ult.nCuota || "") : ""}</span></div></div>
        ${r.pagos.length ? `<details style="padding:0 14px 12px"><summary class="note" style="cursor:pointer">Ver cobros (${r.pagos.length})</summary><div class="scroll"><table class="t"><tbody>${r.pagos.slice().reverse().map(x => `<tr><td>${esc(fCorta(x.fecha))}</td><td>Cuota ${esc(x.nCuota || "")}</td><td>${x.historico ? `<span class="muted">registro anterior</span>` : esc(cuentaNom(x.cuentaId))}</td><td class="r">${esc(money(x.monto))}</td><td>${x.fileId ? `<button class="lnk" data-lfile="${esc(x.fileId)}">Comprobante</button>` : `<span class="muted">${x.historico ? "" : "sin comprobante"}</span>`}</td></tr>`).join("")}</tbody></table></div></details>` : ""}</div>`; }).join("") : `<div class="empty">Todavía no cargaste ningún plan propio.</div>`}`;
    el.querySelector("#lNew").onclick = () => modalPlan();
    el.onclick = async e => {
      const pa = e.target.closest("[data-lpay]"); if (pa) { modalPagarPlan(AD.planes.find(z => z._id === pa.dataset.lpay)); return; }
      const ed = e.target.closest("[data-led]"); if (ed) { modalPlan(AD.planes.find(z => z._id === ed.dataset.led)); return; }
      const fl = e.target.closest("[data-lfile]"); if (fl) { try { const f = (S.files || []).find(x => x._id === fl.dataset.lfile) || AD.filesAll.find(x => x._id === fl.dataset.lfile); const u = f && await AT_fileUrlAsync(f); if (u) window.open(u, "_blank"); else toast("No se encontró el comprobante"); } catch (x) { err(x); } }
    };
  }
  function modalPlan(p) {
    const ed = !!p; p = p ? clone(p) : { opNum: "", nombre: "", cuotasTotales: "", montoCuota: null, montoTotal: null, diaVence: 10, primerVence: "", cuotasPrevias: 0, aportePrevio: 0, pagos: [] };
    modal(`<div class="dlg"><div class="dh"><b>${ed ? "Editar" : "Nuevo"} plan propio</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="grid2">
        <label class="f">N° de operación<input id="lO" inputmode="numeric" autocomplete="off" value="${esc(p.opNum || "")}" placeholder="Ej: 172"><span class="hint" id="lOinfo"></span></label>
        <label class="f">Cliente<input id="lN" readonly autocomplete="off" value="${esc(p.nombre)}" placeholder="Se completa con la OP" style="background:#f1f5f9"></label>
        <label class="f">Cantidad de cuotas<input id="lT" type="number" min="1" value="${esc(p.cuotasTotales || "")}"></label>
        <label class="f">Monto de cada cuota<input id="lM" class="num" inputmode="decimal" value="${p.montoCuota ? esc(nf.format(p.montoCuota)) : ""}"></label>
        <label class="f">Total financiado<input id="lTot" class="num" inputmode="decimal" value="${p.montoTotal ? esc(nf.format(p.montoTotal)) : ""}" placeholder="Si queda vacío: cuotas × monto"></label>
        <label class="f">Día de vencimiento<input id="lD" type="number" min="1" max="31" value="${esc(p.diaVence || "")}"></label>
        <label class="f">Mes de la primera cuota<input id="lPV" type="month" value="${esc(p.primerVence || "")}"><span class="hint">Sirve para avisar las cuotas atrasadas.</span></label>
      </div>
      <div class="card" style="background:var(--bg);padding:12px 14px"><div class="note" style="margin-bottom:8px">Si no vas a cargar los comprobantes viejos uno por uno, poné acá lo ya cobrado antes de empezar a usar la plataforma:</div><div class="grid2">
        <label class="f">Cuotas ya cobradas<input id="lP" type="number" min="0" value="${esc(p.cuotasPrevias || 0)}"></label>
        <label class="f">Monto ya cobrado<input id="lC" class="num" inputmode="decimal" value="${esc(nf.format(num(p.aportePrevio)))}"></label></div></div>
      ${ed ? `<label class="toggle"><input type="checkbox" id="lF" ${p.finalizado ? "checked" : ""}> Plan terminado (cancelado por completo)</label>` : ""}</div>
      <div class="df">${ed && !(p.pagos || []).length ? `<button class="btn" id="lDel" style="margin-right:auto">Eliminar</button>` : ""}<button class="btn" data-close>Cancelar</button><button class="btn pri" id="lOk">Guardar</button></div></div>`);
    fmtIn("#lC"); fmtIn("#lM"); fmtIn("#lTot");
    // "Monto ya cobrado" = cuotas ya cobradas × monto de la cuota, salvo que lo cambies a mano
    let cTocado = ed && num(p.aportePrevio) && num(p.aportePrevio) !== num(p.cuotasPrevias) * num(p.montoCuota);
    const sugerir = () => { if (cTocado) return; const v = num($("#lP").value) * (parseMoney($("#lM").value) || 0); $("#lC").value = nf.format(v); };
    $("#lC").addEventListener("input", () => { cTocado = true; });
    $("#lP").addEventListener("input", sugerir); $("#lM").addEventListener("input", sugerir);
    const info = () => { const o = opPorNum(clean($("#lO").value)); $("#lOinfo").textContent = o ? `${clean(o.cliente.nombre)} · ${clean(o.unidad?.modelo)}` : (clean($("#lO").value) ? "No encontré esa operación" : ""); return o; };
    // al cambiar el número de OP, el cliente siempre se toma de la operación
    const sync = () => { const o = info(); $("#lN").value = o ? clean(o.cliente.nombre) : (ed && !clean($("#lO").value) ? p.nombre : ""); };
    $("#lO").oninput = sync; sync();
    const dl = $("#lDel"); if (dl) dl.onclick = () => { closeModal(); confirmar("Eliminar plan", "Se elimina el plan de la lista.", async () => { try { await borrar("planes", p._id); } catch (x) { err(x); } }); };
    $("#lOk").onclick = async () => {
      const o = info();
      if (!clean($("#lN").value)) { toast("Poné el cliente o el número de operación"); return; }
      const b = Object.assign(clone(p), { tipoPlan: "propio", opNum: clean($("#lO").value), opId: o ? o._id : null, nombre: clean($("#lN").value), cuotasTotales: num($("#lT").value) || null, montoCuota: parseMoney($("#lM").value) || null, montoTotal: parseMoney($("#lTot").value) || null, diaVence: num($("#lD").value) || null, primerVence: $("#lPV").value || "", cuotasPrevias: num($("#lP").value), aportePrevio: parseMoney($("#lC").value) || 0, finalizado: $("#lF") ? $("#lF").checked : false });
      delete b._id; if (!ed) { b.creado = new Date().toISOString(); b.por = S.uid || null; }
      try { await guardar("planes", ed ? p._id : "l" + uid(), b); closeModal(); toast("Plan guardado"); } catch (x) { err(x); }
    };
  }
  function modalPagarPlan(p) {
    if (!p) return; const r = resPlan(p);
    modal(`<div class="dlg"><div class="dh"><b>Cobrar cuota · ${esc(p.nombre)}${p.opNum ? " · OP " + esc(p.opNum) : ""}</b><button class="x" data-close>×</button></div>
      <div class="db"><div class="grid2"><label class="f">Cuota N°<input id="zN" type="number" value="${r.pagadas + 1}"></label><label class="f">Fecha del pago<input type="date" id="zF" value="${todayISO()}"></label>
        <label class="f">Monto<input id="zM" class="num" inputmode="decimal" value="${p.montoCuota ? esc(nf.format(p.montoCuota)) : r.ult ? esc(nf.format(r.ult.monto)) : ""}"></label><label class="f">Entra en${selCuentas("zC", (cfg().cuentas.find(c => c.tipo === "banco") || cfg().cuentas[0] || {}).id, "ARS")}</label></div>
      <label class="toggle"><input type="checkbox" id="zHist"> Cuota cobrada antes: solo dejar registro de la fecha (no entra en Caja y bancos)</label>
      <div class="row" id="zFileRow"><button class="btn" id="zFile">Adjuntar comprobante</button><span class="note" id="zFileN">Sin comprobante</span></div>
      <div class="note">Se registra como ingreso en Caja y bancos (categoría Planes propios) y el comprobante queda también en la carpeta de la operación. Para ponerte al día, cargá cada cuota con la fecha real del pago.</div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="zOk">Registrar cobro</button></div></div>`);
    fmtIn("#zM");
    let file = null;
    $("#zFile").onclick = async () => { const [z] = await elegirArchivo(); if (z) { if (!tipoArchivo(z)) { toast("Formato no admitido: PDF o imagen"); return; } file = z; $("#zFileN").textContent = z.name; } };
    $("#zHist").onchange = e => { $("#zC").closest("label").hidden = e.target.checked; };
    $("#zOk").onclick = async () => {
      const monto = parseMoney($("#zM").value); if (!monto) { toast("Poné el monto"); return; }
      const bt = $("#zOk"); bt.disabled = true; const movId = "m" + uid(), fecha = $("#zF").value || todayISO(), cuentaId = $("#zC").value, nCuota = num($("#zN").value);
      if ($("#zHist").checked) {
        try {
          let fileId = null; if (file) { const row = await subirArchivo(file, { cat: "Comprobante de caja", opId: p.opId || null, opNum: p.opNum || null }); fileId = row._id; }
          const b = clone(p); delete b._id; b.pagos = [...(b.pagos || []), { fecha, monto, nCuota, historico: true, fileId }];
          await guardar("planes", p._id, b); closeModal(); toast("Cuota registrada");
          if (r.pagadas + 1 < num(p.cuotasTotales || 0)) setTimeout(() => { modalPagarPlan(Object.assign({}, b, { _id: p._id })); const h = $("#zHist"); if (h) { h.checked = true; h.onchange({ target: h }); } }, 250);
        } catch (z) { bt.disabled = false; err(z); }
        return;
      }
      try {
        let fileId = null; if (file) { const row = await subirArchivo(file, { cat: "Comprobante de caja", opId: p.opId || null, opNum: p.opNum || null }); fileId = row._id; }
        await guardar("movs", movId, { tipo: "ingreso", fecha, monto, cuentaId, categoria: "Planes propios", concepto: `${p.nombre}${p.opNum ? " (OP " + p.opNum + ")" : ""} · cuota ${nCuota}`, ref: `plan:${p._id}`, opId: p.opId || null, fileId, creado: new Date().toISOString(), por: S.uid || null });
        const b = clone(p); delete b._id; b.pagos = [...(b.pagos || []), { fecha, monto, cuentaId, movId, nCuota, fileId }];
        await guardar("planes", p._id, b); closeModal(); toast("Cuota cobrada");
        if (r.pagadas + 1 < num(p.cuotasTotales || 0)) setTimeout(() => modalPagarPlan(Object.assign({}, b, { _id: p._id })), 250);
      } catch (z) { bt.disabled = false; err(z); }
    };
  }

  /* ---------- pagarés dentro de la ficha de la operación ---------- */
  window.ATcomision = o => { if (!o || o.importado) return null; if (!AD.ready) asegurarDatos(); try { return comisionOp(o); } catch (e) { return null; } };
  async function guardarComManual(o, v) {
    const m = mesDe(o.fecha), calc = comisionCalc(o).monto, nl = clone(AD.liq[m] || { items: {} }); nl.items = nl.items || {};
    nl.items[o._id] = Object.assign({}, nl.items[o._id], { vendedor: o.vendedor, manual: v == null || Math.abs(v - calc) < 0.5 ? null : v });
    await guardar("liq", m, nl); AD.liq[m] = nl;
  }
  const sideBase = window.renderOpSide;
  window.renderOpSide = function () {
    sideBase.apply(this, arguments);
    const el = document.getElementById("opSide"); if (!el || !S.curId) return;
    const oC = opById(S.curId), cm = window.ATcomision(oC);
    if (cm) {
      const cc = document.createElement("div"); cc.className = "card adm-only"; cc.style.borderTop = "3px solid var(--a-admin)";
      cc.innerHTML = `<h3>Comisión del vendedor <span class="sub">${esc(oC.vendedor || "Sin vendedor")}</span></h3>
        <div style="padding:10px 14px;display:flex;flex-direction:column;gap:6px">
          <div class="row" style="gap:8px;align-items:center"><input id="cmOp" class="num" style="max-width:170px;text-align:right" value="${esc(nf.format(cm.monto))}"><span class="note">${cm.manual ? `<b style="color:#b45309">Cargada a mano</b> · calculada ${esc(money(cm.calc.monto))} · <button class="lnk" id="cmAuto" type="button">volver al cálculo</button>` : esc(cm.calc.nota)}</span></div>
          <div class="note">Para promos con comisión fija, escribí el monto y se guarda. Se ve igual en Administración → Comisiones.</div></div>`;
      const sp = el.querySelector(".card"); sp ? sp.after(cc) : el.prepend(cc);
      const inp = cc.querySelector("#cmOp");
      inp.onkeydown = e => { if (e.key === "Enter") inp.blur(); };
      inp.onblur = async () => { const v = parseMoney(inp.value); try { await guardarComManual(oC, v); toast("Comisión guardada"); renderOpSide(); renderOpsList && S.view === "ops" && renderOpsList(); } catch (x) { err(x); } };
      const au = cc.querySelector("#cmAuto"); if (au) au.onclick = async () => { try { await guardarComManual(oC, null); renderOpSide(); } catch (x) { err(x); } };
    }
    const ps = AD.pagares.filter(p => p.opId === S.curId && !p.anulado);
    const card = document.createElement("div"); card.className = "card adm-only"; card.style.borderTop = "3px solid var(--a-admin)";
    card.innerHTML = `<h3>Pagarés <span class="sub">${ps.length ? ps.length + " cargado" + (ps.length > 1 ? "s" : "") : "Van directo a Administración"}</span><span style="flex:1"></span><button class="btn sm" data-pnew="1">+ Cargar pagaré</button></h3>
      ${ps.length ? `<ul class="hist">${ps.map(p => { const r = resPagare(p); return `<li><div class="hd"><b>${esc(money(r.tot, p.moneda))} en ${p.cuotas.length} cuota${p.cuotas.length > 1 ? "s" : ""}</b><small>${r.fin ? "Cancelado" : `Resta ${esc(money(r.resta, p.moneda))} · próximo vto. ${esc(fCorta(r.prox.vence))}`}${r.venc ? ` · ${r.venc} vencida${r.venc > 1 ? "s" : ""}` : ""}</small></div><button class="btn sm" data-ped="${esc(p._id)}">Ver</button></li>`; }).join("")}</ul>` : ""}`;
    card.onclick = e => {
      e.stopPropagation();
      if (e.target.closest("[data-pnew]")) { if (!AD.ready) asegurarDatos(); modalPagare(null, S.curId); return; }
      const ed = e.target.closest("[data-ped]"); if (ed) modalPagare(AD.pagares.find(z => z._id === ed.dataset.ped));
    };
    el.appendChild(card);
  };

  /* ===== Ajustes ===== */
  function vAjustes(el) {
    const c = clone(cfg());
    const vends = [...new Set([...(S.cfg?.vendedores || []), ...opsAdm().map(o => o.vendedor).filter(Boolean)])];
    el.innerHTML = `<div class="sec admin"><div class="sh"><span>Cuentas de caja y bancos</span><span class="area">Administración</span></div><div class="bd" style="display:block">
        <div class="scroll"><table class="t"><thead><tr><th>Nombre</th><th>Tipo</th><th>Moneda</th><th class="r">Saldo inicial</th><th>Desde</th><th class="r">Saldo actual</th><th></th></tr></thead><tbody id="jCtas">
        ${c.cuentas.map((a, i) => `<tr data-i="${i}"><td><input data-a="nombre" value="${esc(a.nombre)}"></td><td><select data-a="tipo"><option value="caja" ${a.tipo === "caja" ? "selected" : ""}>Caja</option><option value="banco" ${a.tipo === "banco" ? "selected" : ""}>Banco</option></select></td>
          <td><select data-a="moneda"><option ${(a.moneda || "ARS") === "ARS" ? "selected" : ""}>ARS</option><option ${a.moneda === "USD" ? "selected" : ""}>USD</option></select></td>
          <td><input data-a="saldoInicial" class="num" value="${esc(nf.format(num(a.saldoInicial)))}" style="text-align:right"></td><td><input type="date" data-a="fechaInicial" value="${esc(a.fechaInicial || "")}"></td>
          <td class="r">${esc(money(saldoCuenta(a), a.moneda))}</td><td class="act">${AD.movs.some(m => m.cuentaId === a.id || m.cuentaDestinoId === a.id) ? "" : `<button class="x" data-dc="${i}" title="Quitar">×</button>`}</td></tr>`).join("")}
        </tbody></table></div><button class="btn sm" id="jAdd" style="margin-top:8px">+ Agregar cuenta</button>
        <div class="note" style="margin-top:8px">"Desde": la fecha del saldo inicial. Los movimientos anteriores a esa fecha no se suman.</div></div></div>
      <div class="sec admin"><div class="sh"><span>Reglas de comisión por vendedor</span><span class="area">Administración</span></div><div class="bd">
        ${vends.map(v => { const r = (c.comisiones || {})[v] || { tipo: "escala", valor: null }; return `<div class="full row" data-v="${esc(v)}" style="gap:10px"><b style="min-width:120px">${esc(v)}</b>
          <select data-r="tipo" style="width:auto"><option value="escala" ${r.tipo === "escala" ? "selected" : ""}>Escala: hasta 5 ventas en el mes 1,5%; con 6 o más, todas al 2%</option><option value="escala_nuevo" ${r.tipo === "escala_nuevo" ? "selected" : ""}>Vendedor nuevo: hasta 3 ventas 1%; 4 o 5, todas al 1,5%; 6 o más, todas al 2%</option><option value="pct_ganancia" ${r.tipo === "pct_ganancia" ? "selected" : ""}>% de la ganancia</option><option value="pct_venta" ${r.tipo === "pct_venta" ? "selected" : ""}>% del valor de venta</option><option value="fijo" ${r.tipo === "fijo" ? "selected" : ""}>Monto fijo por unidad</option></select>
          <input data-r="valor" class="num" style="width:150px" value="${r.valor == null ? "" : esc(nf.format(r.valor))}" placeholder="${r.tipo === "fijo" ? "$" : "%"}"></div>`; }).join("")}
        <div class="full note">Las escalas se calculan sobre el <b>precio de la unidad</b> (sin gastos, quebranto ni sellado) y cuentan las ventas del vendedor del 1 al último día del mes de la operación: al subir de escala, todas las ventas del mes pasan al nuevo porcentaje. Para promos con comisión fija, corregí el monto en la operación o en Comisiones. "% de la ganancia" usa la ficha de rentabilidad.</div></div></div>
      <div class="sec admin"><div class="sh"><span>Categorías</span><span class="area">Administración</span></div><div class="bd">
        <label class="f full">Categorías de egreso<textarea id="jE" rows="2">${esc(c.catEgreso.join(", "))}</textarea><span class="hint">Separadas por coma</span></label>
        <label class="f full">Categorías de ingreso<textarea id="jI" rows="2">${esc(c.catIngreso.join(", "))}</textarea></label></div></div>
      <div class="stickybar"><span class="note">Aplica para todos los que usan Administración.</span><button class="btn pri" id="jSave" style="background:var(--a-admin);border-color:var(--a-admin)">Guardar ajustes</button></div>`;
    const leer = () => {
      const nc = clone(c);
      nc.cuentas = $$("#jCtas tr", el).map(tr => { const a = c.cuentas[+tr.dataset.i]; const g = k => tr.querySelector(`[data-a="${k}"]`).value; return { id: a.id, nombre: clean(g("nombre")) || "Cuenta", tipo: g("tipo"), moneda: g("moneda"), saldoInicial: parseMoney(g("saldoInicial")) || 0, fechaInicial: g("fechaInicial") }; });
      nc.comisiones = {}; $$("[data-v]", el).forEach(d => { const val = parseMoney(d.querySelector('[data-r="valor"]').value); nc.comisiones[d.dataset.v] = { tipo: d.querySelector('[data-r="tipo"]').value, valor: val }; });
      nc.catEgreso = $("#jE").value.split(",").map(s => s.trim()).filter(Boolean);
      nc.catIngreso = $("#jI").value.split(",").map(s => s.trim()).filter(Boolean);
      return nc;
    };
    el.querySelector("#jAdd").onclick = () => { const nc = leer(); nc.cuentas.push({ id: "c" + uid(), nombre: "Nueva cuenta", tipo: "banco", moneda: "ARS", saldoInicial: 0, fechaInicial: "" }); AD.cfg = nc; dibujar(); };
    el.onclick = e => { const d = e.target.closest("[data-dc]"); if (d) { const nc = leer(); nc.cuentas.splice(+d.dataset.dc, 1); AD.cfg = nc; dibujar(); } };
    el.querySelector("#jSave").onclick = async () => { try { await guardarCfg(leer()); toast("Ajustes guardados"); dibujar(); } catch (x) { err(x); } };
  }

  /* ---------- Boleto de compraventa del usado (documento nuevo de Gestión de operaciones) ---------- */
  try { if (typeof DOC_T === "object" && !DOC_T.boleto) DOC_T.boleto = { n: "Boleto de compraventa", d: "Usado que entrega el cliente" }; } catch (e) {}
  const bloquesBase = window.bloques;
  if (typeof bloquesBase === "function") window.bloques = function (d) {
    if (d.tipo !== "boleto") return bloquesBase(d);
    const o = d.snap || {}, x = d.extra || {}, c = o.cliente || {}, u = o.usado || {}, mon = o.moneda || "ARS";
    const Bx = v => `<b>${esc(clean(v)) || "__________"}</b>`;
    const comp = x.comprador || {};
    const ct = o.tieneCotitular && clean(o.cotitular?.nombre) ? o.cotitular : null;
    return { kind: "memb", blocks: [
      `<div class="ttl">BOLETO DE COMPRAVENTA</div>`,
      `<p>En ${Bx(x.lugar || c.localidad)}, provincia de ${Bx(x.provincia || c.provincia)}, ${fLetras(d.fecha)}, entre el Sr./Sra. ${Bx(c.nombre)}, DNI N° ${Bx(c.dni)}, con domicilio en ${Bx(c.direccion)} de la localidad de ${Bx(c.localidad)}, provincia de ${Bx(c.provincia)}${ct ? `, y el/la Sr./Sra. ${Bx(ct.nombre)}, DNI N° ${Bx(ct.dni)}` : ""}, en su carácter de VENDEDOR/ES por una parte, y ${Bx(comp.nombre)}, ${esc(comp.docTipo || "DNI/CUIT")} N° ${Bx(comp.doc)}, con domicilio en ${Bx(comp.domicilio)} de la localidad de ${Bx(comp.localidad)}, provincia de ${Bx(comp.provincia)}, en su carácter de COMPRADOR/ES por la otra.</p>`,
      `<p>Ambos convienen celebrar el presente boleto de COMPRAVENTA que se regirá bajo las cláusulas que a continuación se detallan:</p>`,
      `<p><b>1)</b> El Sr./Sra. ${Bx(c.nombre)} vende un automóvil usado modelo ${Bx(nombreAuto(u))}, dominio ${Bx(u.dominio)}, color ${Bx(u.color)}, con motor N° ${Bx(u.motor)} y chasis N° ${Bx(u.chasis)}, libre de todo gravamen y en el estado de visto y aceptado en que se encuentra, previamente revisado por el comprador, en la suma de ${montoTxt(x.precio != null ? x.precio : u.valor, mon)}, bajo las condiciones que se estipulan en el punto 2) del presente.</p>`,
      `<p><b>2)</b> Condiciones de pago: ${esc(x.condiciones || "cancelación total")}.</p>`,
      `<p><b>3)</b> El/los comprador/es acepta/n de plena conformidad la unidad en cesión objeto del presente Boleto de Compraventa y las condiciones de pago establecidas, tomando plena posesión en este acto del vehículo y responsabilizándose en lo sucesivo de toda acción civil, material o criminal que pudiera ocurrirle, estando detenido o en circulación, con relación a cosas o animales.</p>`,
      `<p><b>4)</b> Se deja establecido que el/los comprador/es deberán atender estrictamente las condiciones de pago fijadas en el punto 2) del presente Boleto de Compraventa, por cuanto en caso de incurrir en mora en cualquiera de las fechas indicadas en este boleto quedará "ipso facto" rescindido, debiéndose reintegrar nuevamente la unidad al/los vendedor/es, quedando las sumas entregadas.</p>`,
      `<p><b>5)</b> Los gastos de transferencia ante el Registro Nacional del Automotor, Registro de Créditos Prendarios, municipales, de gestoría, y todo lo que surja objeto de la referida transferencia traslativa de dominio serán soportados por el comprador, quien se obliga a efectuarla dentro de los 15 días, término dentro del cual el vendedor entrega la documentación del automotor vendido; pero una vez transcurrido dicho término el vendedor no se responsabiliza por la negativa o reclamo que pudiere efectuar quien tiene inscripto el vehículo en el REGISTRO AUTOMOTOR, quedando autorizado por el solo vencimiento a efectuar denuncia de venta en el registro pertinente.</p>`,
      `<p>En prueba de conformidad se firman 2 ejemplares del presente de un mismo tenor y a un solo efecto, los cuales obrarán en poder de las partes intervinientes en el lugar y fecha ut supra.-</p>`,
      `<div class="fir" style="margin-top:60px"><div>VENDEDOR<br><b>${esc(clean(c.nombre))}</b><br>Firma · Aclaración · DNI</div><div>COMPRADOR<br><b>${esc(clean(comp.nombre))}</b><br>Firma · Aclaración · DNI</div></div>`
    ] };
  };
  function modalBoleto() {
    const o = opById(S.curId); if (!o) return;
    if (!o.tieneUsado) { toast("La operación no tiene un usado cargado en parte de pago"); return; }
    const u = o.usado || {}, c = o.cliente || {};
    const falt = [["modelo", "Modelo"], ["dominio", "Dominio"], ["color", "Color"], ["motor", "N° de motor"], ["chasis", "N° de chasis"]].filter(([k]) => !clean(u[k])).map(([, l]) => l + " del usado");
    if (!clean(c.dni)) falt.push("DNI del cliente");
    const ult = (S.cfg && S.cfg.boletoComprador) || { nombre: "AUTOTRATO S.A.S.", docTipo: "CUIT", doc: "30-71788679-4", domicilio: "Av. Emilio Lamarca 3964", localidad: "Córdoba", provincia: "Córdoba" };
    modal(`<div class="dlg"><div class="dh"><b>Boleto de compraventa · OP ${esc(o.num)}</b><button class="x" data-close>×</button></div>
      <div class="db">${falt.length ? `<div class="warnbox"><b>Faltan datos en la operación</b> (quedan en blanco):<ul>${falt.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : `<div class="okbox">Datos del usado completos.</div>`}
      <div class="note">Vendedor: <b>${esc(clean(c.nombre))}</b> · ${esc(nombreAuto(u))} ${esc(u.dominio || "")}</div>
      <div class="grid2"><label class="f">Fecha<input type="date" id="bF" value="${todayISO()}"></label>
        <label class="f">Lugar<input id="bL" value="${esc(c.localidad || "")}"></label>
        <label class="f">Provincia<input id="bP" value="${esc(c.provincia || "")}"></label>
        <label class="f">Precio<input id="bM" class="num" inputmode="decimal" value="${u.valor ? esc(nf.format(u.valor)) : ""}"></label></div>
      <label class="f">Condiciones de pago<input id="bC" value="cancelación total"></label>
      <div class="card" style="background:var(--bg);padding:12px 14px"><div class="note" style="margin-bottom:8px;font-weight:600;color:var(--ink)">Comprador</div><div class="grid2">
        <label class="f">Nombre o razón social<input id="cN" value="${esc(ult.nombre)}"></label>
        <label class="f">Documento<select id="cT"><option ${ult.docTipo === "CUIT" ? "selected" : ""}>CUIT</option><option ${ult.docTipo === "DNI" ? "selected" : ""}>DNI</option></select></label>
        <label class="f">Número<input id="cD" value="${esc(ult.doc)}"></label>
        <label class="f">Domicilio<input id="cDo" value="${esc(ult.domicilio)}"></label>
        <label class="f">Localidad<input id="cLo" value="${esc(ult.localidad)}"></label>
        <label class="f">Provincia<input id="cPr" value="${esc(ult.provincia)}"></label></div></div></div>
      <div class="df"><button class="btn" data-close>Cancelar</button><button class="btn pri" id="bOk">Generar y guardar en historial</button></div></div>`);
    fmtIn("#bM");
    $("#bOk").onclick = async () => {
      const comprador = { nombre: clean($("#cN").value), docTipo: $("#cT").value, doc: clean($("#cD").value), domicilio: clean($("#cDo").value), localidad: clean($("#cLo").value), provincia: clean($("#cPr").value) };
      const rec = { tipo: "boleto", opId: S.curId, opNum: o.num, cliente: clean(c.nombre), fecha: $("#bF").value || todayISO(), creado: new Date().toISOString(), por: S.uid || null, snap: clean0(o),
        extra: { lugar: clean($("#bL").value), provincia: clean($("#bP").value), precio: parseMoney($("#bM").value), condiciones: clean($("#bC").value) || "cancelación total", comprador } };
      $("#bOk").disabled = true; let e2 = null;
      try { rec._id = await guardarDoc(rec); } catch (e) { e2 = e; }
      try { if (S.cfg && JSON.stringify(S.cfg.boletoComprador || {}) !== JSON.stringify(comprador)) { const nc = clone(S.cfg); nc.boletoComprador = comprador; await S.db.doc("meta/config").set(nc); } } catch (e) {}
      closeModal(); previewDoc(rec, e2);
    };
  }
  // botón en el panel de documentos de la operación
  const sideBase2 = window.renderOpSide;
  window.renderOpSide = function () {
    sideBase2.apply(this, arguments);
    const grid = document.querySelector("#opSide .docbtns"); if (!grid || !S.curId || grid.querySelector("[data-boleto]")) return;
    const o = opById(S.curId);
    const b = document.createElement("button"); b.className = "btn"; b.dataset.boleto = "1"; b.disabled = !(o && o.tieneUsado);
    b.innerHTML = `<span>Boleto de compraventa</span><small>Usado que entrega el cliente</small>`;
    b.onclick = e => { e.stopPropagation(); modalBoleto(); };
    grid.appendChild(b);
  };

  /* ---------- arranque ---------- */
  asegurarDatos();
  if (location.hash === "#administracion") entrar();
})();
