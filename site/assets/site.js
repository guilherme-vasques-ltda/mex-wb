// JS do site, sem dependência e sem eval. Comportamentos:
// 1. menu do celular: fecha ao escolher um item, ao tocar fora ou com Esc;
// 2. demos da landing (chat, proposta do bot de Atendimento, memória): cada botão com data-go="demo:estado"
//    troca o conteúdo de [data-w="demo"] pelo <template> do mesmo estado em #estados;
// 3. chaves de acesso do bot de Prospecção (data-tool): liga e desliga e mostra o que ele passa a poder fazer;
// 4. bots do header; 5. sombra do header fixo ao rolar; 6. medição (GTM_ID ou GA_ID, um dos dois);
// 7. revelação ao rolar (.rv); 8. cenas fora da tela ficam pausadas; a troca de estado das demos anima a altura;
// 9. modal de lista de espera in-page (Clerk Waitlist em mexerica.app + fallback direto) e memória de idioma.

// 10. erros de JavaScript no PostHog (desligado enquanto POSTHOG_KEY estiver vazio): só window error e unhandledrejection.
// Sem SDK, cookie, storage, referrer nem identificação de pessoa; distinct_id aleatório por carga da página.
// Não preencher POSTHOG_KEY antes de provar o descarte de IP e GeoIP no projeto (ip=0 só pede), trocar texto livre por campos permitidos e atualizar a política.
var POSTHOG_KEY = "";
var POSTHOG_HOST = "https://us.i.posthog.com";
(function () {
  if (!POSTHOG_KEY || !window.fetch) return;
  var sent = 0;
  var seen = {};
  var id = new Uint8Array(16);
  crypto.getRandomValues(id);
  var distinct = Array.prototype.map.call(id, function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");

  function clean(text) {
    return String(text == null ? "" : text)
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[url]")
      .replace(/[^\s@]+@[^\s@]+/g, "[email]")
      .slice(0, 200);
  }

  function report(name, message, file, line) {
    if (sent >= 5) return;
    name = clean(name || "Error").slice(0, 60);
    message = clean(message);
    var key = [name, message, file, line].join("|");
    if (seen[key]) return;
    seen[key] = true;
    sent++;
    var props = {
      $process_person_profile: false,
      $exception_list: [{ type: name, value: message, mechanism: { handled: false, synthetic: false } }],
      page_path: location.pathname,
      page_lang: document.documentElement.lang || ""
    };
    if (file) props.script_file = file;
    if (line) props.script_line = line;
    try {
      fetch(POSTHOG_HOST + "/i/v0/e/?ip=0", {
        method: "POST",
        body: JSON.stringify({ api_key: POSTHOG_KEY, event: "$exception", distinct_id: distinct, properties: props }),
        headers: { "Content-Type": "text/plain" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        keepalive: true
      }).catch(function () {});
    } catch (e) {}
  }

  window.addEventListener("error", function (e) {
    var file = "";
    if (!e.filename) return;
    try {
      var u = new URL(e.filename, location.href);
      if (u.origin !== location.origin) return;
      file = u.pathname;
    } catch (err) {
      return;
    }
    report(e.error && e.error.name, e.message, file, e.lineno);
  });

  window.addEventListener("unhandledrejection", function (e) {
    var r = e.reason;
    var isError = r && typeof r === "object";
    report(isError ? r.name : "UnhandledRejection", isError ? r.message : r, "", 0);
  });
})();

var GTM_ID = "GTM-5ZSHGN5P";
var GA_ID = "";
(function () {
  if (GTM_ID) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtm.js?id=" + GTM_ID;
    document.head.appendChild(s);
    return;
  }
  if (!GA_ID) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID);
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
  document.head.appendChild(s);
})();

(function () {
  // Memória de idioma para que o logo em /docs/ e /about/ volte para /pt/ ou /es/ quando a pessoa veio de lá.
  var docLang = (document.documentElement.lang || "en").toLowerCase();
  var path = window.location.pathname || "/";
  try {
    if (path === "/" || path === "/pt/" || path === "/es/") {
      sessionStorage.setItem("mexerica:lang", path);
    } else {
      var savedLang = sessionStorage.getItem("mexerica:lang");
      var homeLink = document.querySelector("header.site-header a.header-home");
      if (homeLink && savedLang && (savedLang === "/pt/" || savedLang === "/es/") && homeLink.getAttribute("href") === "/") {
        homeLink.setAttribute("href", savedLang);
      }
    }
  } catch (_) {}

  // 5. Header fixo: sombra mais forte depois que a página rola (D492).
  var header = document.querySelector("header.site-header");
  if (header && getComputedStyle(header).position === "sticky") {
    var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if ("IntersectionObserver" in window) {
    // 7. Revelação ao rolar: o que já está na tela (ou acima dela) fica como está; o resto aparece uma vez ao entrar,
    //    com 60 ms de escada entre os blocos que entram juntos. O CSS só esconde depois de html.rv-on.
    var rv = Array.from(document.querySelectorAll(".rv"));
    if (rv.length && !reduced.matches) {
      var fold = window.innerHeight;
      rv = rv.filter(function (el) {
        if (el.getBoundingClientRect().top >= fold) return true;
        el.classList.remove("rv");
        return false;
      });
      document.documentElement.classList.add("rv-on");
      var reveal = new IntersectionObserver(function (entries) {
        var n = 0;
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.style.setProperty("--rv-d", Math.min(n++, 5) * 60 + "ms");
          entry.target.classList.add("in");
          reveal.unobserve(entry.target);
        });
      }, { rootMargin: "0px 0px -8% 0px" });
      rv.forEach(function (el) { reveal.observe(el); });
    }
    // 8. Cenas (a conversa do Berga, que se monta em ~2,7 s, e os loops dos cartões) ficam pausadas fora da tela e
    //    começam do início quando a caixa já subiu 15% na tela, para a pessoa ver a cena desde o começo.
    var scenes = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle("scene-paused", !entry.isIntersecting); });
    }, { rootMargin: "0px 0px -15% 0px" });
    document.querySelectorAll("main section, main article, [data-w]").forEach(function (el) { scenes.observe(el); });
  }
  // 4. Bots decorativos do header e o pingo do "i" (mascote da logo):
  //    na landing page entram sempre; nas páginas internas entram uma vez por sessão.
  var bots = document.querySelector(".header-bots");
  if (bots) {
    var track = bots.querySelector(".header-bots-track");
    var logoImg = header && header.querySelector(".header-home img");
    if (track && logoImg && !track.querySelector(".header-mascot")) {
      var mascotSpan = document.createElement("span");
      mascotSpan.className = "header-mascot";
      var mascotImg = logoImg.cloneNode(true);
      mascotImg.removeAttribute("class");
      mascotImg.removeAttribute("style");
      mascotImg.setAttribute("alt", "");
      mascotSpan.appendChild(mascotImg);
      track.appendChild(mascotSpan);
    }
    var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var isLanding = !!(header && header.classList.contains("header-landing"));
    var seen = false;
    try {
      seen = sessionStorage.getItem("mexerica:header-bots") === "seen";
      if (getComputedStyle(bots).display !== "none") {
        sessionStorage.setItem("mexerica:header-bots", "seen");
      }
    } catch (_) { seen = !isLanding; /* Storage bloqueado: na landing ainda anima; nas internas fica parado. */ }
    var arrive = (isLanding || !seen) && !motion.matches && getComputedStyle(bots).display !== "none";
    if (arrive && header) header.classList.add("is-awaiting-mascot");
    function parkBots() {
      bots.classList.remove("is-entering", "is-idling");
      if (header) header.classList.remove("is-entering", "is-awaiting-mascot");
    }
    motion.addEventListener("change", function () { if (motion.matches) parkBots(); });
    bots.addEventListener("animationend", function (event) {
      if (event.animationName === "header-mascot-x" || event.animationName === "header-bot3-x") {
        bots.classList.remove("is-entering");
        if (header) header.classList.remove("is-entering", "is-awaiting-mascot");
        if (!motion.matches) bots.classList.add("is-idling");
      }
      if (event.animationName === "header-breathe") bots.classList.remove("is-idling");
    });
    Promise.all(Array.from(bots.querySelectorAll("img")).map(function (img) {
      return img.decode().catch(function () {});
    })).then(function () {
      if (arrive && !motion.matches) {
        if (header) header.classList.add("is-entering");
        bots.classList.add("is-entering");
      } else if (header) {
        header.classList.remove("is-awaiting-mascot");
      }
      bots.classList.add("is-ready");
    });
  }

  function closeMenus(except) {
    document.querySelectorAll("details.mnav[open]").forEach(function (d) { if (d !== except) d.removeAttribute("open"); });
  }

  function go(target, viaKeyboard) {
    var parts = target.split(":");
    var box = document.querySelector('[data-w="' + parts[0] + '"]');
    var tpl = document.querySelector('#estados template[data-w="' + parts[0] + '"][data-s="' + parts[1] + '"]');
    if (!box || !tpl) return;
    var from = getComputedStyle(box).height;
    if (box.getAnimations) box.getAnimations().forEach(function (a) { a.cancel(); });
    box.innerHTML = tpl.innerHTML;
    var to = getComputedStyle(box).height;
    if (box.animate && from !== to && !reduced.matches) {
      box.animate({ height: [from, to], overflow: ["clip", "clip"] }, { duration: 280, easing: "cubic-bezier(0.22,1,0.36,1)" });
    }
    if (viaKeyboard) {
      var next = box.querySelector("button, a[href]");
      if (!next) { box.setAttribute("tabindex", "-1"); next = box; }
      next.focus({ preventScroll: true });
    }
  }

  var ON = { track: "#F58A1F", border: "#F58A1F", knob: "#FFFFFF", x: "20px" };
  var OFF = { track: "#F5EBDD", border: "#94785F", knob: "#94785F", x: "0px" };
  function toggle(btn) {
    var on = btn.getAttribute("aria-checked") !== "true";
    var c = on ? ON : OFF;
    btn.setAttribute("aria-checked", on ? "true" : "false");
    btn.style.background = c.track;
    btn.style.borderColor = c.border;
    var knob = btn.querySelector("span");
    if (knob) { knob.style.background = c.knob; knob.style.transform = "translateX(" + c.x + ")"; }
    var key = btn.getAttribute("data-tool");
    document.querySelectorAll('[data-row="' + key + '"]').forEach(function (row) {
      var show = (row.getAttribute("data-v") === "on") === on;
      row.style.display = show ? "flex" : "none";
      if (show && row.getAttribute("data-v") === "on") { row.classList.remove("enter"); void row.offsetWidth; row.classList.add("enter"); }
    });
  }

  // 9. Modal in-page de Lista de Espera (Clerk Waitlist + fallback imediato).
  var WL_TEXTS = {
    pt: {
      locale: "pt-BR",
      title: "Entre na lista de espera",
      sub: "O acesso antecipado abre aos poucos. Deixe seu e-mail e avisamos quando houver vaga.",
      close: "Fechar",
      loading: "Carregando o formulário…",
      okStrong: "Inscrição recebida!",
      okBody: "Enviamos um e-mail de confirmação. Avisamos por lá quando abrir a sua vaga.",
      direct: "Abrir página de inscrição",
      orEmail: "Ou peça acesso pelo e-mail",
      privacyText: "Ao entrar na lista, você concorda em receber o convite por e-mail.",
      privacyLabel: "Política de Privacidade",
      privacyHref: "/privacidade/",
      emailLabel: "E-mail",
      emailPlaceholder: "voce@exemplo.com",
      formButton: "Entrar na lista",
      actionText: "Já tem convite?",
      actionLink: "Entrar"
    },
    es: {
      locale: "es-ES",
      title: "Únete a la lista de espera",
      sub: "El acceso anticipado abre por tandas. Deja tu correo y te avisaremos cuando haya lugar.",
      close: "Cerrar",
      loading: "Cargando el formulario…",
      okStrong: "¡Inscripción recibida!",
      okBody: "Te enviamos un correo de confirmación y te avisaremos cuando tu lugar esté listo.",
      direct: "Abrir página de inscripción",
      orEmail: "O escríbenos a",
      privacyText: "Al anotarte, aceptas recibir nuestra invitación por correo.",
      privacyLabel: "Política de Privacidad",
      privacyHref: "/es/privacy/",
      emailLabel: "Correo electrónico",
      emailPlaceholder: "tu@ejemplo.com",
      formButton: "Unirme a la lista",
      actionText: "¿Ya tienes invitación?",
      actionLink: "Entrar"
    },
    en: {
      locale: "en-US",
      title: "Join the waitlist",
      sub: "Early access opens in waves. Leave your email and we'll invite you as soon as a spot opens.",
      close: "Close",
      loading: "Loading waitlist form…",
      okStrong: "You're on the list!",
      okBody: "We sent a confirmation email and will let you know when your spot is ready.",
      direct: "Open waitlist page",
      orEmail: "Or email us at",
      privacyText: "By joining, you agree to receive our invite by email.",
      privacyLabel: "Privacy Policy",
      privacyHref: "/privacy/",
      emailLabel: "Email address",
      emailPlaceholder: "you@example.com",
      formButton: "Join waitlist",
      actionText: "Already invited?",
      actionLink: "Sign in"
    }
  };
  var wlLang = docLang.indexOf("pt") === 0 ? "pt" : docLang.indexOf("es") === 0 ? "es" : "en";
  var T = WL_TEXTS[wlLang];
  var wlDialog = null;
  var wlMounted = false;
  var wlTrigger = null;

  function loadScript(url, key) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = url;
      el.async = true;
      el.crossOrigin = "anonymous";
      if (key) el.setAttribute("data-clerk-publishable-key", key);
      el.onload = resolve;
      el.onerror = function () { reject(new Error("clerk_load_failed")); };
      document.head.appendChild(el);
    });
  }

  function ensureWaitlistDialog() {
    if (wlDialog) return wlDialog;
    wlDialog = document.createElement("dialog");
    wlDialog.className = "waitlist-dialog";
    wlDialog.setAttribute("aria-labelledby", "wl-title");
    wlDialog.innerHTML =
      '<div class="wl-top">' +
        '<img src="/assets/berga-bust-128.webp" width="52" height="56" decoding="async" alt="">' +
        '<div><h2 id="wl-title">' + T.title + '</h2><p>' + T.sub + '</p></div>' +
        '<button type="button" class="wl-close" aria-label="' + T.close + '">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
        '</button>' +
      '</div>' +
      '<div id="wl-ok" class="wl-ok" role="status" aria-live="polite" hidden><strong>' + T.okStrong + '</strong> ' + T.okBody + '</div>' +
      '<div id="wl-box" class="wl-box">' +
        '<p id="wl-status" class="wl-status" role="status">' + T.loading + '</p>' +
        '<div id="wl-mount" class="wl-mount"></div>' +
        '<div id="wl-fallback" class="wl-actions">' +
          '<a class="press cta wl-direct" href="https://accounts.mexerica.app/waitlist">' + T.direct + ' <span aria-hidden="true">→</span></a>' +
        '</div>' +
      '</div>' +
      '<p class="wl-foot">' + T.orEmail + ' <a href="mailto:hi@mexerica.app">hi@mexerica.app</a> · ' + T.privacyText + ' <a href="' + T.privacyHref + '">' + T.privacyLabel + '</a>.</p>';
    document.body.appendChild(wlDialog);
    wlDialog.querySelector(".wl-close").addEventListener("click", function () { wlDialog.close(); });
    wlDialog.addEventListener("click", function (ev) {
      if (ev.target === wlDialog) wlDialog.close();
    });
    wlDialog.addEventListener("close", function () {
      if (wlTrigger && wlTrigger.focus) wlTrigger.focus();
    });
    return wlDialog;
  }

  function mountClerkWaitlist(isJoined) {
    var dlg = ensureWaitlistDialog();
    var okEl = dlg.querySelector("#wl-ok");
    var boxEl = dlg.querySelector("#wl-box");
    var statusEl = dlg.querySelector("#wl-status");
    var mountEl = dlg.querySelector("#wl-mount");
    var fallbackEl = dlg.querySelector("#wl-fallback");
    if (isJoined) {
      okEl.hidden = false;
      boxEl.hidden = true;
      return;
    }
    if (wlMounted) return;
    wlMounted = true;
    var CLERK_HOST = "https://clerk.mexerica.app";
    var CLERK_KEY = "pk_live_Y2xlcmsubWV4ZXJpY2EuYXBwJA";
    var timer = setTimeout(function () { statusEl.hidden = true; }, 6000);
    Promise.resolve()
      .then(function () { return loadScript(CLERK_HOST + "/npm/@clerk/ui@1.42.3/dist/ui.browser.js"); })
      .then(function () { return loadScript(CLERK_HOST + "/npm/@clerk/clerk-js@6.42.2/dist/clerk.browser.js", CLERK_KEY); })
      .then(function () {
        if (!window.Clerk || !window.__internal_ClerkUICtor) throw new Error("unavailable");
        return window.Clerk.load({
          ui: { ClerkUI: window.__internal_ClerkUICtor },
          localization: {
            locale: T.locale,
            formFieldLabel__emailAddress: T.emailLabel,
            formFieldInputPlaceholder__emailAddress: T.emailPlaceholder,
            waitlist: {
              start: { title: T.title, subtitle: T.sub, formButton: T.formButton, actionText: T.actionText, actionLink: T.actionLink }
            }
          },
          appearance: {
            variables: {
              colorPrimary: "#F58A1F",
              colorPrimaryForeground: "#2A1C14",
              colorRing: "#B4530A",
              colorBackground: "#FFFFFF",
              colorForeground: "#2A1C14",
              colorMutedForeground: "#6E5A4C",
              colorInput: "#FFF8EE",
              colorInputForeground: "#2A1C14",
              colorBorder: "#EADCC9",
              colorNeutral: "#2A1C14",
              borderRadius: "12px",
              fontFamily: '"DM Sans", "DM Sans Fallback", system-ui, sans-serif'
            },
            elements: { header: { display: "none" } }
          }
        });
      })
      .then(function () {
        var backUrl = window.location.origin + window.location.pathname + "?inscrito=1";
        window.Clerk.mountWaitlist(mountEl, { afterJoinWaitlistUrl: backUrl });
        statusEl.hidden = true;
        fallbackEl.hidden = true;
      })
      .catch(function () {
        statusEl.hidden = true;
        fallbackEl.hidden = false;
      })
      .then(function () { clearTimeout(timer); });
  }

  function openWaitlist(trigger, isJoined) {
    var dlg = ensureWaitlistDialog();
    wlTrigger = trigger || null;
    closeMenus();
    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
      mountClerkWaitlist(isJoined);
    } else if (trigger && trigger.href) {
      window.location.href = trigger.href;
    }
  }

  try {
    var params = new URLSearchParams(window.location.search || "");
    if (params.get("inscrito") === "1" || params.get("waitlist") === "1") {
      openWaitlist(null, params.get("inscrito") === "1");
    }
  } catch (_) {}

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!(t instanceof Element)) return;
    var wlLink = t.closest('a[href="https://accounts.mexerica.app/waitlist"]:not(.wl-direct)');
    if (wlLink && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && typeof HTMLDialogElement !== "undefined") {
      e.preventDefault();
      openWaitlist(wlLink, false);
      return;
    }
    if (t.closest(".mnav-panel a")) { closeMenus(); return; }
    closeMenus(t.closest("details.mnav"));
    var g = t.closest("[data-go]");
    if (g) { e.preventDefault(); go(g.getAttribute("data-go"), e.detail === 0); return; }
    var sw = t.closest("[data-tool]");
    if (sw) { toggle(sw); }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var open = document.querySelector("details.mnav[open]");
    if (!open) return;
    open.removeAttribute("open");
    var s = open.querySelector("summary");
    if (s) s.focus();
  });
})();
