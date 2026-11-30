// Botão de copiar das páginas /routines e /vs: copia o texto do atributo data-copy do botão
// e confirma no próprio botão, sem eval, sem innerHTML e sem chamada de rede.
(function () {
  var active = null, timer = 0;
  function restore() {
    if (timer) { clearTimeout(timer); timer = 0; }
    if (active) {
      active.textContent = active.getAttribute("data-label") || "Copy";
      active.classList.remove("copied");
      active = null;
    }
  }
  function fallback(text, done) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "readonly");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); } catch (_) {}
    document.body.removeChild(area);
    done();
  }
  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest ? event.target.closest("[data-copy]") : null;
    if (!target) return;
    var text = target.getAttribute("data-copy") || "";
    if (!text) return;
    restore();
    var done = function () {
      active = target;
      target.textContent = target.getAttribute("data-copied") || "Copied";
      target.classList.add("copied");
      timer = setTimeout(restore, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else {
      fallback(text, done);
    }
  });
})();
