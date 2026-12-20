/* AutoTrato · montos con puntos de miles mientras se escriben (18.000.000) */
(function () {
  const sel = 'input[data-money], input.num[inputmode="decimal"], input[data-plata]';
  document.addEventListener("input", e => {
    const i = e.target; if (!i.matches || !i.matches(sel)) return;
    const v = i.value;
    if (!/^[\d.\s]*(,\d*)?$/.test(v)) return;            // deja escribir "24,5M" u otros formatos
    const [ent, dec] = v.replace(/[.\s]/g, "").split(",");
    if (!ent) return;
    const fmt = ent.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (dec !== undefined ? "," + dec : "");
    if (fmt === v) return;
    const finDist = v.length - (i.selectionEnd ?? v.length);
    i.value = fmt;
    const p = Math.max(0, fmt.length - finDist); try { i.setSelectionRange(p, p); } catch (_) {}
  }, true);
})();
