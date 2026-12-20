/* AutoTrato · ingreso con código por mail (compartido por portada, operaciones y cotizador) */
(function () {
  "use strict";
  const SB_URL = "https://nfzzjnopnikelymeenwi.supabase.co";
  const SB_KEY = "sb_publishable_QrPhChvlUoIibZ7ONd6Bvw_J5rJqumW";
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

  const css = `
  #atLogin{position:fixed;inset:0;z-index:99999;background:#f8f9fc;display:flex;align-items:center;justify-content:center;padding:20px;font-family:Inter,"Segoe UI",system-ui,sans-serif;overflow:auto}
  #atLogin .bx{background:#fff;border-radius:16px;box-shadow:0 4px 32px rgba(233,30,140,.12);padding:40px 32px;text-align:center;max-width:380px;width:100%}
  #atLogin .lg{font-size:28px;font-weight:900;color:#e91e8c}#atLogin .lg span{color:#1a1a2e}
  #atLogin .sb{font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:.1em;margin:4px 0 26px}
  #atLogin p{font-size:13px;color:#64748b;margin:0 0 18px}
  #atLogin input{width:100%;box-sizing:border-box;padding:12px 14px;border:1.5px solid #e2e8f0;border-radius:10px;font-size:15px;margin-bottom:12px;font-family:inherit}
  #atLogin input.cd{font-size:22px;letter-spacing:6px;text-align:center}
  #atLogin button{width:100%;padding:12px;border:0;border-radius:10px;background:#e91e8c;color:#fff;font-weight:700;font-size:15px;cursor:pointer;font-family:inherit}
  #atLogin button:disabled{opacity:.6}
  #atLogin a{display:inline-block;margin-top:12px;font-size:12px;color:#e91e8c}
  #atLogin .er{font-size:13px;margin-top:14px;color:#e53e3e;min-height:1em}`;

  let pendiente = null;
  function pantalla(titulo, msgInicial) {
    if (document.getElementById("atLogin")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    const d = document.createElement("div"); d.id = "atLogin";
    d.innerHTML = `<div class="bx"><div class="lg">Auto<span>Trato</span></div><div class="sb">${titulo}</div>
      <div id="atP1"><p>Ingresá con tu mail <b>@autotrato.com.ar</b>. Te llega un código para entrar.</p>
        <form id="atF1"><input id="atEmail" type="email" inputmode="email" autocomplete="email" placeholder="tumail@autotrato.com.ar"><button id="atB1">Enviarme el código</button></form></div>
      <div id="atP2" hidden><p>Te mandamos un código a <b id="atEm"></b>. Revisá también spam.</p>
        <form id="atF2"><input id="atCode" class="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Código"><button id="atB2">Ingresar</button></form>
        <a href="#" id="atBack">Usar otro mail o reenviar código</a></div>
      <div class="er" id="atEr">${msgInicial || ""}</div></div>`;
    document.body.appendChild(d);
    const $ = id => document.getElementById(id);
    const err = t => { $("atEr").textContent = t || ""; };
    try { const last = localStorage.getItem("at_ultimo_mail"); if (last) $("atEmail").value = last; } catch (_) {}
    $("atF1").onsubmit = async e => {
      e.preventDefault();
      const email = $("atEmail").value.trim().toLowerCase();
      if (!/@autotrato\.com\.ar$/.test(email)) { err("Usá tu mail @autotrato.com.ar"); return; }
      $("atB1").disabled = true; $("atB1").textContent = "Enviando…"; err("");
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.href.split("#")[0] } });
      $("atB1").disabled = false; $("atB1").textContent = "Enviarme el código";
      if (error) { err(/habilitado|Database error/i.test(error.message) ? "Ese mail no está habilitado." : /rate|seconds/i.test(error.message) ? "Esperá un minuto antes de pedir otro código." : "No se pudo enviar: " + error.message); return; }
      try { localStorage.setItem("at_ultimo_mail", email); } catch (_) {}
      $("atEm").textContent = email; $("atP1").hidden = true; $("atP2").hidden = false;
      setTimeout(() => $("atCode").focus(), 50);
    };
    $("atF2").onsubmit = async e => {
      e.preventDefault();
      const email = $("atEmail").value.trim().toLowerCase();
      const token = $("atCode").value.replace(/\D/g, "");
      if (token.length < 6) { err("Ingresá el código que te llegó por mail"); return; }
      $("atB2").disabled = true; $("atB2").textContent = "Verificando…";
      const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      $("atB2").disabled = false; $("atB2").textContent = "Ingresar";
      if (error) { err("Código incorrecto o vencido. Pedí uno nuevo."); return; }
      verificar();
    };
    $("atBack").onclick = e => { e.preventDefault(); $("atP1").hidden = false; $("atP2").hidden = true; err(""); };
  }

  let ctx = null; // { modulo, titulo, resolve }
  let usuario = null;
  async function verificar() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { pantalla(ctx.titulo); return; }
    const email = (session.user.email || "").toLowerCase();
    const { data, error } = await sb.from("usuarios").select("email,nombre,rol,modulos,activo").eq("email", email).maybeSingle();
    if (error || !data || !data.activo) {
      await sb.auth.signOut(); quitar(); pantalla(ctx.titulo, "Tu usuario no está habilitado. Pedí acceso a administración."); return;
    }
    if (ctx.modulo && !(data.modulos || []).includes(ctx.modulo)) {
      quitar();
      const d = document.createElement("div"); d.id = "atLogin";
      d.innerHTML = `<div class="bx"><div class="lg">Auto<span>Trato</span></div><div class="sb">${ctx.titulo}</div><p>Tu usuario (<b>${email}</b>) no tiene acceso a esta sección.</p><button onclick="location.href='${portada()}'">Volver al inicio</button><a href="#" onclick="ATAuth.salir();return false;">Entrar con otro mail</a></div>`;
      if (!document.getElementById("atLoginCss")) { const st = document.createElement("style"); st.id = "atLoginCss"; st.textContent = css; document.head.appendChild(st); }
      document.body.appendChild(d); return;
    }
    usuario = data; quitar();
    document.documentElement.classList.add("rol-" + data.rol);
    if (ctx.resolve) { const r = ctx.resolve; ctx.resolve = null; r(data); }
  }
  function quitar() { const d = document.getElementById("atLogin"); if (d) d.remove(); }
  function portada() { return location.pathname.replace(/[^/]*$/, "") + "index.html"; }

  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_IN" && !usuario && ctx) setTimeout(verificar, 0); });

  window.ATAuth = {
    sb,
    /** Espera a que haya un usuario habilitado para el módulo. */
    requerir(modulo, titulo) {
      if (usuario) return Promise.resolve(usuario);
      if (!pendiente) pendiente = new Promise(res => {
        ctx = { modulo, titulo: titulo || "Plataforma de gestión", resolve: res };
        const go = () => verificar();
        if (document.body) go(); else document.addEventListener("DOMContentLoaded", go);
      });
      return pendiente;
    },
    usuario: () => usuario,
    async salir() { await sb.auth.signOut(); location.reload(); }
  };
})();
