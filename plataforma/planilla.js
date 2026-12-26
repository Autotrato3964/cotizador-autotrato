/* AutoTrato · Respaldo en la planilla "OPERACIONES GENERALES" de Drive.
   Cada OP nueva (no importada) se escribe/actualiza en su fila, buscando por número de OP.
   Solo se completan las columnas que conoce la plataforma: lo que se carga a mano en la planilla (check, scoring, foto, video…) no se toca. */
(function () {
  "use strict";
  const HEAD = ["OP","FECHA","CLIENTE","UNIDAD A COMPRAR","COLOR","USADO O 0KM","DOMINIO COMPRA","VENDEDOR","ESTADO","CAMIÓN","PROVINCIA","LOCALIDAD","UBICACIÓN UNIDAD","UNID. QUE INGRESA","DOMINIO ENTREGA","COLOR","TIPO OPERACIÓN","REF LEAD","MAIL","CHECK","ENLACE CHECK","SCORING","CRÉDITO FIRMADO","DNI","TELEFONO","DIRECCIÓN","FECHA NACIMIENTO","CORREO ELECTRONICO","PRECIO UNID. VENTA","GASTOS RETIRO","VALOR UNID. CLIENTE","MONTO CREDITO","BANCO","RESERVA","FORMA DE PAGO","CONTROL ADMIN","OFERTA DE COMPRA","RECIBO DE RESERVA","FECHA DE ENVÍO","FAD","OBSERVACIONES","FECHA DE ENTREGA","FIN DE GARANTÍA 90 DÍAS","LINK CARPETA COMPLETA","CARPETA DE ENTREGA","FOTO","VIDEO","REDES","WEB"];
  const norm = s => String(s || "").toUpperCase().replace(/\s+/g, " ").trim();
  const ddmm = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
  const n = v => { const x = typeof num === "function" ? num(v) : +v; return x ? x : ""; };
  const col = i => { let s = ""; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const idSheet = s => { const m = String(s || "").match(/spreadsheets\/d\/([\w-]{20,})/); return m ? m[1] : (/^[\w-]{20,}$/.test(String(s || "").trim()) ? String(s).trim() : ""); };
  const cache = {};

  async function sheets(path, opt = {}) {
    await ATDrive.conectar();
    const r = await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + path, { ...opt, headers: { Authorization: "Bearer " + ATDrive.token(), "Content-Type": "application/json", ...(opt.headers || {}) } });
    if (!r.ok) {
      const t = await r.text();
      if (/has not been used|is disabled|SERVICE_DISABLED/i.test(t)) throw new Error("falta activar Google Sheets API en el proyecto de Google Cloud de la plataforma");
      throw new Error("Planilla " + r.status + ": " + ((t.match(/"message":\s*"([^"]+)/) || [, t])[1]));
    }
    return r.json();
  }

  // año nuevo: copia la planilla del año anterior (mismo formato, tildes y desplegables), deja solo la pestaña CICLO DE VENTAS y la vacía
  async function copiarDelAnterior(anio, carpeta) {
    let prev;
    try { prev = await planillaDe(String(+anio - 1), true); } catch (_) { return false; }
    const f = await ATDrive.api(`files/${prev.id}/copy?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `OPERACIONES GENERALES ${anio}`, parents: [carpeta] }) });
    const meta = await sheets(f.id + "?fields=sheets.properties");
    const reqs = [];
    for (const sh of meta.sheets) {
      const pr = sh.properties;
      if (pr.title === prev.hoja) reqs.push({ updateSheetProperties: { properties: { sheetId: pr.sheetId, title: `CICLO DE VENTAS ${anio}` }, fields: "title" } });
      else reqs.push({ deleteSheet: { sheetId: pr.sheetId } });
    }
    await sheets(f.id + ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: reqs }) });
    await sheets(`${f.id}/values/${encodeURIComponent(`'CICLO DE VENTAS ${anio}'!A2:ZZ`)}:clear`, { method: "POST", body: "{}" });
    cache["_nuevo" + anio] = f.id;
    if (window.toast) toast(`Creé la planilla OPERACIONES GENERALES ${anio} (copia vacía de la de ${+anio - 1})`);
    return true;
  }
  // planilla del año: la de Ajustes (link por año) o la que se llame "OPERACIONES GENERALES <año>" en la carpeta de planillas
  async function planillaDe(anio, soloBuscar) {
    if (cache[anio]) return cache[anio];
    const cfg = (window.S && S.cfg) || {};
    let id = idSheet((cfg.planillas || {})[anio]);
    if (!id) {
      const carpeta = ATDrive.idDeLink(cfg.planillasCarpeta || "") || "1TPsUZpignUOkY_pQCjads1qNGBiDXzpM";
      if (!carpeta) throw new Error(`no encontré la planilla ${anio}: pegá su link en Ajustes`);
      const q = `'${carpeta}' in parents and name='OPERACIONES GENERALES ${anio}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
      const r = await ATDrive.api("files?fields=files(id)&includeItemsFromAllDrives=true&corpora=allDrives&q=" + encodeURIComponent(q));
      if (r.files && r.files.length) id = r.files[0].id;
      else if (soloBuscar) throw new Error("no existe");
      else if (await copiarDelAnterior(anio, carpeta)) id = cache["_nuevo" + anio];
      else {
        // no existe ni hay planilla del año anterior: la crea en blanco con los mismos encabezados
        const f = await ATDrive.api("files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `OPERACIONES GENERALES ${anio}`, mimeType: "application/vnd.google-apps.spreadsheet", parents: [carpeta] }) });
        id = f.id;
        const meta = await sheets(id + "?fields=sheets.properties");
        await sheets(id + ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [
          { updateSheetProperties: { properties: { sheetId: meta.sheets[0].properties.sheetId, title: `CICLO DE VENTAS ${anio}`, gridProperties: { frozenRowCount: 1 } }, fields: "title,gridProperties.frozenRowCount" } },
          { repeatCell: { range: { sheetId: meta.sheets[0].properties.sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: .96, green: .0, blue: .56 }, horizontalAlignment: "CENTER", wrapStrategy: "WRAP" } }, fields: "userEnteredFormat" } }
        ] }) });
        await sheets(`${id}/values/${encodeURIComponent(`'CICLO DE VENTAS ${anio}'!A1`)}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values: [HEAD] }) });
        if (window.toast) toast(`Creé la planilla OPERACIONES GENERALES ${anio} en Drive`);
      }
    }
    const meta = await sheets(id + "?fields=sheets.properties(title,sheetId)");
    const pr = meta.sheets.map(s => s.properties);
    const hp = pr.find(t => norm(t.title).startsWith("CICLO DE VENTAS")) || pr[0];
    const hoja = hp.title, gid = hp.sheetId || 0;
    const h = await sheets(`${id}/values/${encodeURIComponent(`'${hoja}'!1:1`)}`);
    const heads = (h.values && h.values[0] || []).map(norm);
    return (cache[anio] = { id, hoja, heads, gid });
  }

  const hl = (url, txt) => url ? `=HYPERLINK("${url}","${String(txt || url).replace(/"/g, "'")}")` : "";
  const iso = d => /^\d{4}-\d{2}-\d{2}/.test(d || "") ? String(d).slice(0, 10) : "";
  // valores por encabezado, con el mismo estilo que la planilla (el 2° "COLOR" es el del usado). Los tildes solo se marcan, nunca se desmarcan.
  function valores(o, extra = {}) {
    const u = o.unidad || {}, c = o.cliente || {}, us = o.usado || {}, v = o.valores || {};
    const es0 = /0\s*KM/i.test(u.condicion || "");
    const auto = [u.modelo, es0 ? "0KM" : u.anio].filter(Boolean).join(" ").toUpperCase();
    const si = b => b ? "TRUE" : "";
    return {
      "OP": o.num, "FECHA": iso(o.fecha), "CLIENTE": (c.nombre || "").toUpperCase(), "UNIDAD A COMPRAR": auto, "COLOR": (u.color || "").toUpperCase(),
      "USADO O 0KM": es0 ? "0KM" : "USADO", "DOMINIO COMPRA": (u.dominio || "").toUpperCase(), "VENDEDOR": o.vendedor, "ESTADO": o.estado,
      "CAMIÓN": (o.logistica || {}).camion, "PROVINCIA": (c.provincia || "").toUpperCase(), "LOCALIDAD": (c.localidad || "").toUpperCase(), "UBICACIÓN UNIDAD": (u.ubicacion || "").toUpperCase(),
      "UNID. QUE INGRESA": o.tieneUsado ? [us.modelo, us.anio].filter(Boolean).join(" ").toUpperCase() : "",
      "DOMINIO ENTREGA": o.tieneUsado ? (us.dominio || "").toUpperCase() : "", "COLOR#2": o.tieneUsado ? (us.color || "").toUpperCase() : "",
      "TIPO OPERACIÓN": o.tieneUsado ? "LLAVE X LLAVE" : (o.tipoOp || "COMPRA"), "REF LEAD": (o.refLead || "").toUpperCase(),
      "MAIL": si(o.ventaId), "CHECK": si(extra.check), "ENLACE CHECK": hl(extra.check, "CHECK " + (c.nombre || "").toUpperCase()),
      "DNI": String(c.dni || "").replace(/\D/g, ""), "TELEFONO": String(c.tel || "").replace(/\D/g, ""), "DIRECCIÓN": (c.direccion || "").toUpperCase(),
      "FECHA NACIMIENTO": iso(c.fnac), "CORREO ELECTRONICO": c.email,
      "PRECIO UNID. VENTA": n(v.precio), "GASTOS RETIRO": n(v.gastos), "VALOR UNID. CLIENTE": o.tieneUsado ? n(us.valor) : "",
      "MONTO CREDITO": v.tieneCredito ? n(v.credito) : "", "BANCO": v.tieneCredito ? String(v.banco || "").toUpperCase() : "",
      "RESERVA": n(v.reserva), "FORMA DE PAGO": n(v.reserva) ? (v.reservaMedio || "TRANSFERENCIA") : "",
      "OFERTA DE COMPRA": si(extra.oc), "RECIBO DE RESERVA": si(extra.recibo), "OBSERVACIONES": o.obs,
      "LINK CARPETA COMPLETA": hl(extra.carpeta, extra.carpetaNombre)
    };
  }

  /** Escribe o actualiza la fila de la OP. Devuelve el número de fila. */
  async function sync(o, extra) {
    if (!o || !o.num || o.importado) return null;
    const anio = (/^(\d{4})/.exec(o.fecha || "") || [, String(new Date().getFullYear())])[1];
    const P = await planillaDe(anio);
    const ia = P.heads.indexOf("OP"); if (ia < 0) throw new Error(`la hoja "${P.hoja}" no tiene la columna OP`);
    const colA = await sheets(`${P.id}/values/${encodeURIComponent(`'${P.hoja}'!${col(ia)}:${col(ia)}`)}?valueRenderOption=UNFORMATTED_VALUE`);
    const vals = colA.values || [];
    let fila = vals.findIndex((r, i) => i > 0 && String(r[0] || "").trim() === String(o.num)) + 1;
    if (!fila) { let last = vals.length; while (last > 1 && !String((vals[last - 1] || [])[0] || "").trim()) last--; fila = Math.max(last, 1) + 1; }
    const V = valores(o, extra || {}); const vistos = {};
    const data = [];
    P.heads.forEach((h, i) => {
      vistos[h] = (vistos[h] || 0) + 1;
      const k = vistos[h] > 1 ? h + "#" + vistos[h] : h;
      const x = V[k];
      if (x === undefined || x === null || x === "") return;
      data.push({ range: `'${P.hoja}'!${col(i)}${fila}`, values: [[x]] });
    });
    await sheets(`${P.id}/values:batchUpdate`, { method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }) });
    return { fila, url: `https://docs.google.com/spreadsheets/d/${P.id}/edit#gid=${P.gid}&range=A${fila}` };
  }

  window.ATPlanilla = { sync, planillaDe, idSheet, HEAD, _valores: valores };
})();
