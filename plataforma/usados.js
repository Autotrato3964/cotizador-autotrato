/* =====================================================================
   AutoTrato · Ficha del usado (entregas / adjudicaciones)
   - En cada OP con usado: pestaña "Usado" con la documentación a juntar.
   - Pestaña general "Usados" con todos los usados que ingresan y su avance.
   - Los archivos van a la carpeta de la OP y a GESTORIA en Drive.
   ===================================================================== */
"use strict";
(function () {
  const ITEMS = [
    ["titulo", "Título"],
    ["cedula", "Cédula / tarjeta verde (frente y dorso)"],
    ["f08", "08 firmado parte vendedora (escribano / registro)"],
    ["asignacion", "Asignación digital de título"],
    ["informe", "Informe histórico de dominio"],
    ["multas", "F13D multas e infracciones"],
    ["f12", "F12 verificación policial"],
    ["rentas", "Libre deuda rentas"],
    ["municipal", "Libre deuda municipal"],
    ["peritaje", "Peritaje mecánico / valoración"],
    ["manuales", "Manuales"],
    ["llaves", "Duplicado de llaves"]
  ];
  const SOLO_TILDE = ["f08", "f12", "manuales", "llaves"];   // no llevan archivo
  const ESTADOS = ["Pendiente de ingreso", "Ingresado · juntando documentación", "Documentación completa", "Transferido / vendido"];
  const catDe = k => "Usado: " + ITEMS.find(i => i[0] === k)[1];
  const ALIAS = { titulo: ["Título del usado"], cedula: ["Cédula del usado"] };   // lo que ya mandó el vendedor
  const catsDe = k => [catDe(k)].concat(ALIAS[k] || []);
  ITEMS.forEach(([k]) => { const c = catDe(k); if (!FILE_CATS.includes(c)) FILE_CATS.splice(FILE_CATS.length - 1, 0, c); });
  const U = { todos: {}, filtro: "abiertos", q: "" };
  const vacio = () => ({ estado: ESTADOS[0], fechaIngreso: "", ubicacion: "", km: "", obs: "", items: {} });
  const ficha = id => U.todos[id] || vacio();
  const avance = (u, id) => { const files = id === S.curId ? S.files : []; const n = ITEMS.filter(([k]) => (u.items[k] || {}).ok || files.some(f => f.cat === catDe(k))).length; return n; };

  const st = document.createElement("style");
  st.textContent = `.uf{display:flex;flex-direction:column;gap:0}.uf .it{display:grid;grid-template-columns:28px minmax(0,1.4fr) 130px minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 14px;border-bottom:1px solid var(--line)}
  .uf .it.ok{background:#f0fdf4}.uf .it input[type=checkbox]{width:18px;height:18px;accent-color:#0f9f6e}.uf .it b{font-weight:600;font-size:.9rem}.uf .it small{display:block;color:var(--muted);font-size:.72rem}
  .uf .it input[type=date],.uf .it input[type=text]{font:inherit;font-size:.82rem;padding:6px 8px;border:1px solid var(--line);border-radius:7px;width:100%}
  .uf .fl{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.uf .fl a{font-size:.72rem;border:1px solid var(--line);border-radius:6px;padding:2px 6px;text-decoration:none;color:var(--ink);background:#fff}
  .ubar{height:8px;background:var(--line);border-radius:9px;overflow:hidden;min-width:90px}.ubar i{display:block;height:100%;background:#0f9f6e}
  @media(max-width:760px){.uf .it{grid-template-columns:28px 1fr;}.uf .it>*:nth-child(n+3){grid-column:2}}`;
  document.head.appendChild(st);

  /* ---------- datos ---------- */
  ATAuth.requerir("operaciones").then(() => {
    const tick = () => { if (S.db && S.db.collection) { S.db.collection("usados").onSnapshot(sn => { U.todos = {}; sn.docs.forEach(d => U.todos[d.id] = { ...vacio(), ...d.data() }); if (S.view === "usados") pintarLista(); if (S.view === "op" && S.sub === "usado") renderSub(); actualizarConteo(); }, () => {}); } else setTimeout(tick, 300); };
    tick();
  });
  async function guardar(id, u) { const b = clone(u); b.opId = id; b.upd = new Date().toISOString(); b.por = S.uid; await S.db.doc("usados/" + id).set(b); U.todos[id] = b; }

  /* ---------- pestaña general "Usados" ---------- */
  const tabs = document.getElementById("tabs");
  const tb = document.createElement("button"); tb.setAttribute("role", "tab"); tb.dataset.v = "usados"; tb.setAttribute("aria-selected", "false");
  tb.innerHTML = `Usados<span class="cnt" id="cUsados">0</span>`;
  tabs.insertBefore(tb, tabs.querySelector('[data-v="camiones"]').nextSibling);
  const panel = document.createElement("section"); panel.className = "panel"; panel.id = "v-usados"; panel.hidden = true;
  document.querySelector("section#v-cfg").after(panel);
  const opsUsado = () => S.ops.filter(o => o.tieneUsado && !o.importado && o.estado !== "OP BAJA");
  function actualizarConteo() { const n = opsUsado().filter(o => { const u = ficha(o._id); return !/Transferido|completa/.test(u.estado); }).length; const c = document.getElementById("cUsados"); if (c) c.textContent = n; }

  const baseRender = window.render;
  window.render = function (fromData) { if (S.view === "usados") { actualizarConteo(); if (!fromData || !panel.contains(document.activeElement)) pintarLista(); return; } actualizarConteo(); return baseRender.apply(this, arguments); };

  function pintarLista() {
    const q = U.q.trim().toLowerCase();
    const l = opsUsado().filter(o => {
      const u = ficha(o._id);
      if (U.filtro === "abiertos" && /Transferido/.test(u.estado)) return false;
      if (U.filtro === "cerrados" && !/Transferido/.test(u.estado)) return false;
      return !q || [o.num, o.cliente?.nombre, o.usado?.modelo, o.usado?.dominio].join(" ").toLowerCase().includes(q);
    });
    panel.innerHTML = `<div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px">
      <label class="f grow">Buscar<input id="uQ" value="${esc(U.q)}" placeholder="Dominio, modelo, cliente u OP"></label>
      <div class="row" style="gap:6px">${[["abiertos", "En curso"], ["cerrados", "Transferidos"], ["todos", "Todos"]].map(([k, t]) => `<button class="btn sm ${U.filtro === k ? "pri" : ""}" data-uf="${k}">${t}</button>`).join("")}</div></div>
      ${l.length ? `<div class="card"><div class="scroll"><table class="t"><thead><tr><th>OP</th><th>Usado</th><th>Dominio</th><th>Cliente</th><th>Toma</th><th>Estado</th><th>Ubicación</th><th>Documentación</th></tr></thead><tbody>
      ${l.map(o => { const u = ficha(o._id); const n = ITEMS.filter(([k]) => (u.items[k] || {}).ok).length; return `<tr class="click" data-uop="${esc(o._id)}"><td><b>${esc(o.num)}</b></td><td>${esc(o.usado?.modelo || "")}</td><td>${esc(o.usado?.dominio || "")}</td><td>${esc(o.cliente?.nombre || "")}</td><td class="r">${o.usado?.valor ? esc(fmtMoney(num(o.usado.valor), "ARS")) : "—"}</td><td>${esc(u.estado)}</td><td>${esc(u.ubicacion || "")}</td><td><div class="row" style="gap:6px;flex-wrap:nowrap"><div class="ubar"><i style="width:${Math.round(n / ITEMS.length * 100)}%"></i></div><small>${n}/${ITEMS.length}</small></div></td></tr>`; }).join("")}
      </tbody></table></div></div>` : `<div class="empty">No hay usados en esta lista. Aparecen solos cuando una operación tiene "entrega usado".</div>`}`;
    const iq = document.getElementById("uQ"); iq.oninput = () => { U.q = iq.value; const p = iq.selectionStart; pintarLista(); const n = document.getElementById("uQ"); n.focus(); n.setSelectionRange(p, p); };
    panel.onclick = e => {
      const f = e.target.closest("[data-uf]"); if (f) { U.filtro = f.dataset.uf; pintarLista(); return; }
      const tr = e.target.closest("[data-uop]"); if (tr) { openOp(tr.dataset.uop); S.sub = "usado"; renderOp(); }
    };
  }

  /* ---------- pestaña "Usado" dentro de la OP ---------- */
  const subNavBase = window.subNav;
  window.subNav = function () {
    let h = subNavBase.apply(this, arguments);
    if (!S.curId || !S.cur || !S.cur.tieneUsado) return h;
    const n = ITEMS.filter(([k]) => (ficha(S.curId).items[k] || {}).ok).length;
    return h.replace("</nav>", `<button data-sub="usado" aria-selected="${S.sub === "usado"}">Usado<span class="cnt">${n}/${ITEMS.length}</span></button></nav>`);
  };
  const renderSubBase = window.renderSub;
  window.renderSub = function () {
    if (S.sub === "usado") { const el = document.getElementById("subPane"); if (el) pintarFicha(el); return; }
    return renderSubBase.apply(this, arguments);
  };

  function pintarFicha(el) {
    if (el.contains(document.activeElement) && document.activeElement.matches("input[type=text],textarea,input[type=date]")) return;
    const id = S.curId, o = S.cur, u = clone(ficha(id));
    const files = S.files;
    el.innerHTML = `<div class="card"><h3>Usado que ingresa · ${esc(nombreAuto(o.usado) || o.usado?.modelo || "")} ${o.usado?.dominio ? "· " + esc(o.usado.dominio) : ""} <span class="sub">Toma ${o.usado?.valor ? esc(fmtMoney(num(o.usado.valor), "ARS")) : "—"}</span></h3>
      <div class="grid2" style="padding:14px">
        <label class="f">Estado<select id="uEst">${ESTADOS.map(x => `<option ${x === u.estado ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
        <label class="f">Fecha de ingreso<input id="uFi" type="date" value="${esc(u.fechaIngreso || "")}"></label>
        <label class="f">Ubicación<input id="uUb" value="${esc(u.ubicacion || "")}" list="uUbs" placeholder="Agencia / depósito"></label>
        <label class="f">Km al ingresar<input id="uKm" value="${esc(u.km || "")}" inputmode="numeric"></label>
        <label class="f full">Observaciones<textarea id="uObs" rows="2">${esc(u.obs || "")}</textarea></label>
      </div>
      <datalist id="uUbs">${(S.cfg.ubicaciones || []).concat(S.cfg.descargas || []).map(x => `<option>${esc(x)}</option>`).join("")}</datalist></div>
      <div class="card"><h3>Documentación del usado <span class="sub">${ITEMS.filter(([k]) => (u.items[k] || {}).ok).length} de ${ITEMS.length} · los archivos van a GESTORIA</span></h3>
      <div class="uf">${ITEMS.map(([k, t]) => { const it = u.items[k] || {}; const fs = files.filter(f => catsDe(k).includes(f.cat)); const ok = it.ok || (it.ok === undefined && fs.length > 0); return `<div class="it ${ok ? "ok" : ""}" data-k="${k}">
        <input type="checkbox" data-ok ${ok ? "checked" : ""} title="Marcar como recibido">
        <div><b>${esc(t)}</b>${fs.length ? `<div class="fl">${fs.map(f => `<a href="#" data-fv="${esc(f._id)}">${esc(f.name)}</a>`).join("")}</div>` : ""}</div>
        <input type="date" data-fecha value="${esc(it.fecha || "")}" title="Fecha">
        <input type="text" data-nota value="${esc(it.nota || "")}" placeholder="Nota (vence, n° de trámite…)">
        ${SOLO_TILDE.includes(k) ? `<span class="note" style="font-size:.72rem">Solo tilde</span>` : `<button class="btn sm" data-up>+ Archivo</button>`}</div>`; }).join("")}</div></div>
      <div class="stickybar"><span class="note" id="uMsg">Los cambios se guardan solos.</span></div>`;
    let t = null;
    const guardarYa = async () => {
      const cur = clone(ficha(id));
      cur.estado = el.querySelector("#uEst").value; cur.fechaIngreso = el.querySelector("#uFi").value; cur.ubicacion = el.querySelector("#uUb").value.trim().toUpperCase();
      cur.km = el.querySelector("#uKm").value.trim(); cur.obs = el.querySelector("#uObs").value;
      el.querySelectorAll(".it").forEach(r => { const k = r.dataset.k; cur.items[k] = Object.assign({}, cur.items[k], { ok: r.querySelector("[data-ok]").checked, fecha: r.querySelector("[data-fecha]").value, nota: r.querySelector("[data-nota]").value.trim() }); });
      if (ITEMS.every(([k]) => cur.items[k].ok) && /Pendiente|juntando/.test(cur.estado)) { cur.estado = "Documentación completa"; el.querySelector("#uEst").value = cur.estado; }
      try { await guardar(id, cur); const m = el.querySelector("#uMsg"); if (m) m.textContent = "Guardado ✓"; } catch (e) { toast("No se pudo guardar: " + (e.message || e.code)); }
    };
    const programar = (ms = 700) => { clearTimeout(t); const m = el.querySelector("#uMsg"); if (m) m.textContent = "Guardando…"; t = setTimeout(guardarYa, ms); };
    el.oninput = e => { if (e.target.matches("input[type=text],textarea,#uKm,#uUb")) programar(900); };
    el.onchange = e => {
      if (e.target.matches("[data-ok]")) { const r = e.target.closest(".it"); r.classList.toggle("ok", e.target.checked); const fd = r.querySelector("[data-fecha]"); if (e.target.checked && !fd.value) fd.value = todayISO(); }
      programar(200);
    };
    el.onclick = async e => {
      const fv = e.target.closest("[data-fv]"); if (fv) { e.preventDefault(); const f = S.files.find(x => x._id === fv.dataset.fv); if (f) verArchivo(f); return; }
      const up = e.target.closest("[data-up]"); if (!up) return;
      const r = up.closest(".it"); const k = r.dataset.k;
      const fs = await elegirArchivo(undefined, true); if (!fs.length) return;
      const ok = await subirConCategoria(fs, catDe(k));
      if (ok.length) { r.querySelector("[data-ok]").checked = true; r.classList.add("ok"); const fd = r.querySelector("[data-fecha]"); if (!fd.value) fd.value = todayISO(); await guardarYa(); }
    };
  }
})();
