/* AutoTrato · Google Drive: carpetas año / mes / OP con Comercial, Legales y Gestoría */
(function () {
  "use strict";
  const CLIENT_ID = "880211635867-6emvkt52j9n2k2qfkedqmkfg6obqissm.apps.googleusercontent.com";
  const SCOPE = "https://www.googleapis.com/auth/drive";
  const MESES = ["ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO","JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"];
  const FOLDER = "application/vnd.google-apps.folder";
  let tok = null, exp = 0, client = null, cargando = null;

  function gis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!cargando) cargando = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = res; s.onerror = () => rej(new Error("No cargó Google")); document.head.appendChild(s); });
    return cargando;
  }
  gis().catch(() => {});
  const conectado = () => !!tok && Date.now() < exp;
  /** Pide permiso a Google. Llamar desde un clic (abre una ventanita la primera vez). */
  async function conectar(silencioso) {
    if (conectado()) return tok;
    await gis();
    return new Promise((res, rej) => {
      client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: SCOPE,
        hint: (window.ATAuth && ATAuth.usuario() && ATAuth.usuario().email) || undefined,
        callback: r => { if (r.error) return rej(new Error(r.error_description || r.error)); tok = r.access_token; exp = Date.now() + (r.expires_in - 60) * 1000; try { sessionStorage.setItem("at_drive", JSON.stringify({ tok, exp })); } catch (_) {} res(tok); },
        error_callback: e => rej(new Error(e && e.type === "popup_closed" ? "Se cerró la ventana de Google" : "Google no dio permiso"))
      });
      client.requestAccessToken({ prompt: silencioso ? "" : "" });
    });
  }
  try { const s = JSON.parse(sessionStorage.getItem("at_drive") || "null"); if (s && s.exp > Date.now()) { tok = s.tok; exp = s.exp; } } catch (_) {}

  async function api(path, opt = {}) {
    if (!conectado()) throw new Error("Google Drive no está conectado");
    const r = await fetch("https://www.googleapis.com/drive/v3/" + path + (path.includes("?") ? "&" : "?") + "supportsAllDrives=true", { ...opt, headers: { Authorization: "Bearer " + tok, ...(opt.headers || {}) } });
    if (!r.ok) { const t = await r.text(); throw new Error("Drive " + r.status + ": " + (t.match(/"message":\s*"([^"]+)/) || [, t])[1]); }
    return r.status === 204 ? null : r.json();
  }
  const qesc = s => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  async function buscar(parent, nombres) {
    for (const n of [].concat(nombres)) {
      const q = `'${parent}' in parents and name='${qesc(n)}' and mimeType='${FOLDER}' and trashed=false`;
      const r = await api("files?fields=files(id,name,webViewLink)&includeItemsFromAllDrives=true&corpora=allDrives&q=" + encodeURIComponent(q));
      if (r.files && r.files.length) return r.files[0];
    }
    return null;
  }
  async function carpeta(parent, nombre, alternativas) {
    const f = await buscar(parent, [nombre].concat(alternativas || []));
    if (f) return f;
    return api("files?fields=id,name,webViewLink", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nombre, mimeType: FOLDER, parents: [parent] }) });
  }
  async function subir(parent, blob, nombre, convertirA) {
    const meta = { name: nombre, parents: [parent] }; if (convertirA) meta.mimeType = convertirA;
    const fd = new FormData();
    fd.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
    fd.append("file", blob);
    const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink", { method: "POST", headers: { Authorization: "Bearer " + tok }, body: fd });
    if (!r.ok) { const t = await r.text(); throw new Error("Drive " + r.status + ": " + (t.match(/"message":\s*"([^"]+)/) || [, t])[1]); }
    return r.json();
  }
  /** Id de carpeta desde un link de Drive o un id suelto. */
  const idDeLink = s => { s = String(s || "").trim(); const m = s.match(/folders\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/); return m ? m[1] : (/^[\w-]{10,}$/.test(s) ? s : ""); };
  const nombreOp = o => [o.num, String(o.cliente?.dni || "").replace(/\D/g, ""), o.cliente?.nombre, o.unidad?.modelo].map(x => String(x || "").trim()).filter(Boolean).join(" ").replace(/[\\/]+/g, "-").toUpperCase();

  /** Crea (o encuentra) base / año / mes / OP con sus 3 subcarpetas. */
  async function estructuraOp(base, o) {
    const f = /^(\d{4})-(\d{2})/.exec(o.fecha || "") || [, String(new Date().getFullYear()), String(new Date().getMonth() + 1).padStart(2, "0")];
    const y = f[1], m = +f[2], mes = MESES[m - 1];
    const anio = await carpeta(base, y);
    const mesF = await carpeta(anio.id, `${m} - ${mes} ${y}`, [`${m}- ${mes} ${y}`, `${m} -${mes} ${y}`, `${m}-${mes} ${y}`]);
    const opF = await carpeta(mesF.id, nombreOp(o));
    const [comercial, legales, gestoria] = await Promise.all(["COMERCIAL", "LEGALES", "GESTORIA"].map(n => carpeta(opF.id, n, [n.charAt(0) + n.slice(1).toLowerCase(), n === "GESTORIA" ? "GESTORÍA" : n])));
    return { op: opF.id, url: opF.webViewLink || ("https://drive.google.com/drive/folders/" + opF.id), nombre: opF.name, comercial: comercial.id, legales: legales.id, gestoria: gestoria.id };
  }

  async function exportar(id, mime) {
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(mime)}`, { headers: { Authorization: "Bearer " + tok } });
    if (!r.ok) throw new Error("Drive " + r.status); return r.arrayBuffer();
  }
  async function reemplazar(id, blob) {
    const r = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&supportsAllDrives=true`, { method: "PATCH", headers: { Authorization: "Bearer " + tok, "Content-Type": blob.type }, body: blob });
    if (!r.ok) { const t = await r.text(); throw new Error("Drive " + r.status + ": " + (t.match(/"message":\s*"([^"]+)/) || [, t])[1]); }
    return r.json();
  }
  window.ATDrive = { token: () => tok, conectar, conectado, api, carpeta, subir, exportar, reemplazar, estructuraOp, idDeLink, nombreOp, SHEET: "application/vnd.google-apps.spreadsheet", XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
})();
