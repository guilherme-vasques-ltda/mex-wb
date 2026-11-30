/* Cena "Como funciona" da landing: você digita para o Berga e envia, o pulso chega ao Berga, ele chama os bots
   que o pedido precisa e cada bot acende só os seus ajudantes; depois tudo se acalma e recomeça com outra frase.
   JavaScript puro + SVG, sem biblioteca e sem código gerado em tempo de execução. A lista .cena-lista do HTML é a fonte de tudo (bots, ajudantes,
   frases e rótulos, nas 3 línguas): este arquivo só lê a lista e monta o palco por cima. Sem este arquivo, vale a
   lista. Texto entra só por textContent e imagem por src (nada de HTML montado a partir de texto).
   Pausa fora da tela (IntersectionObserver), com a aba oculta, no hover/foco de um bot (destaca só o caminho dele),
   ao clicar num bot (fixa) e pelo botão Pausar. Em pausa o laço para (nenhum quadro). Com movimento reduzido mostra
   um quadro parado, com a mensagem já escrita, e segue a preferência se ela mudar no meio.
   Só existe a partir de 768 px (matchMedia); abaixo disso a seção fica oculta pelo CSS e nada aqui é montado. */
(function () {
  "use strict";
  var raiz = document.querySelector("[data-cena]");
  if (!raiz || !raiz.querySelector(".cena-l-bot") || !window.requestAnimationFrame) return;

  function monta() {
    var SVG = "http://www.w3.org/2000/svg";
    var R = raiz.dataset;
    function el(tag, cls, pai, texto) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (texto != null) e.textContent = texto;
      if (pai) pai.appendChild(e);
      return e;
    }
    function sv(tag, at, pai) {
      var e = document.createElementNS(SVG, tag);
      for (var k in at) e.setAttribute(k, at[k]);
      if (pai) pai.appendChild(e);
      return e;
    }
    function clamp(x, a, b) { return Math.min(b == null ? 1 : b, Math.max(a || 0, x)); }
    function suave(x) { x = clamp(x); return x * x * (3 - 2 * x); }
    var semente = 7;
    function acaso() { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; }

    // ---------- dados: vêm da lista do HTML ----------
    var dados = Array.prototype.map.call(raiz.querySelectorAll(".cena-l-bot"), function (li) {
      return {
        chave: li.getAttribute("data-bot"),
        nome: li.querySelector(".cena-l-nome").textContent.trim(),
        img: li.querySelector("img").getAttribute("src"),
        aj: Array.prototype.map.call(li.querySelectorAll(".cena-l-aj li"), function (a) { return a.textContent.trim(); })
      };
    });
    var todos = dados.map(function (d, i) { return i; });
    var msgs = Array.prototype.map.call(raiz.querySelectorAll(".cena-l-msgs li"), function (li) {
      var chaves = (li.getAttribute("data-bots") || "").split(/\s+/).filter(Boolean);
      var bots = chaves.indexOf("all") >= 0 || !chaves.length ? todos : dados.map(function (d, i) { return chaves.indexOf(d.chave) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; });
      return { txt: li.textContent.trim(), bots: bots.length ? bots : todos };
    });
    if (!msgs.length) return;
    var bergaImg = raiz.querySelector(".cena-l-berga img");

    // ---------- palco ----------
    var chipBox = el("div", "cena-chipbox");
    var chip = el("div", "cena-chip", chipBox);
    el("i", "", chip).setAttribute("aria-hidden", "true");
    var chipTxt = el("span", "", chip);
    var pausa = el("button", "", chip);
    pausa.type = "button";
    var palco = el("div", "cena-palco");
    var fx = sv("svg", { "class": "cena-fx", "aria-hidden": "true", focusable: "false" }, palco);
    var defs = sv("defs", {}, fx);
    sv("feGaussianBlur", { stdDeviation: "4" }, sv("filter", { id: "cena-blur", x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs));
    var L = { base: sv("g", {}, fx), brilho: sv("g", { filter: "url(#cena-blur)" }, fx), pulso: sv("g", {}, fx), aneis: sv("g", {}, fx), faiscas: sv("g", {}, fx) };
    var lista = raiz.querySelector(".cena-lista");
    raiz.insertBefore(chipBox, lista);
    raiz.insertBefore(palco, lista);
    raiz.classList.add("cena-js");

    var nos = [];
    function no(tipo, extra) {
      var n = { tipo: tipo, x: 0, y: 0, hold: 0.6, glow: 0, fl: 0, fase: acaso() * 6.28, chegadas: [], primeiro: null };
      for (var k in extra) n[k] = extra[k];
      nos.push(n);
      return n;
    }

    // Você
    var voce = no("voce", { hold: 0 });
    voce.el = el("div", "cena-no cena-voce", palco);
    voce.el.setAttribute("aria-hidden", "true");
    var quem = el("div", "cena-quem", voce.el);
    el("div", "cena-av", quem);
    var quemTxt = el("div", "", quem);
    el("strong", "", quemTxt, R.tYou || "");
    el("span", "", quemTxt, R.tWhere || "");
    var campo = el("div", "cena-campo", voce.el);
    var q = { campo: campo, txt: el("span", "", campo), cur: el("span", "cena-cursor", campo), ph: el("span", "cena-ph", campo, R.tPh || ""), env: el("span", "cena-env", campo), toque: el("span", "cena-toque", campo) };
    sv("path", { d: "M8 13V3M3.5 7.5 8 3l4.5 4.5" }, sv("svg", { viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" }, q.env));
    q.mouse = sv("svg", { "class": "cena-mouse", viewBox: "0 0 20 20" }, campo);
    sv("path", { d: "M3 2l12 7-5 1.5L8 16z", fill: "#FFFFFF", stroke: "#2A1C14", "stroke-width": "1.3", "stroke-linejoin": "round" }, q.mouse);

    // Berga
    var berga = no("berga", { hold: 0.8, r: 70 });
    berga.el = el("div", "cena-no cena-berga", palco);
    berga.el.setAttribute("aria-hidden", "true");
    var miolo = el("div", "cena-miolo", berga.el);
    berga.halo = el("div", "cena-halo", miolo);
    berga.img = el("img", "", miolo);
    berga.img.alt = "";
    berga.img.width = 128;
    berga.img.height = 157;
    berga.img.decoding = "async";
    berga.img.src = bergaImg.getAttribute("src");
    var rotulo = el("div", "cena-rotulo", berga.el, "Berga");
    el("span", "cena-tag", rotulo, R.tLead || "");

    // Bots (botões: hover/foco destaca o caminho; clique fixa) e ajudantes
    var bots = dados.map(function (d, i) {
      var n = no("bot", { i: i, r: 30, hold: 0.6, aj: [] });
      n.el = el("button", "cena-no cena-bot", palco);
      n.el.type = "button";
      n.el.setAttribute("aria-pressed", "false");
      n.pic = el("img", "", n.el);
      n.pic.alt = "";
      n.pic.decoding = "async";
      n.pic.src = d.img;
      el("span", "", n.el, d.nome);
      d.aj.forEach(function (nome, j) {
        var s = no("aj", { bot: i, j: j, r: 19, hold: 0.55 });
        s.el = el("div", "cena-no cena-aj", palco);
        s.el.setAttribute("aria-hidden", "true");
        s.bola = el("span", "cena-bola", s.el);
        var im = el("img", "", s.bola);
        im.alt = "";
        im.decoding = "async";
        im.src = d.img;
        s.leg = el("span", "cena-leg", s.el, nome);
        n.aj.push(s);
      });
      return n;
    });
    var ajs = nos.filter(function (n) { return n.tipo === "aj"; });
    var nAj = Math.max.apply(null, bots.map(function (b) { return b.aj.length; }).concat(1));

    // ---------- arestas: os fios por onde o pulso passa ----------
    var arestas = [];
    function aresta(de, para, tipo, bot) {
      var e = { de: de, para: para, tipo: tipo, bot: bot, on: false, ini: 0, dur: 1, fim: 0, len: 1, ls: 1 };
      var aj = tipo === "s";
      e.base = sv("path", { fill: "none", "stroke-linecap": "round", "stroke-width": aj ? 1.6 : 2, stroke: "var(--feixe)" }, L.base);
      var fio = { fill: "none", "stroke-linecap": "round", display: "none" };
      e.g = sv("path", Object.assign({ stroke: "#F58A1F", "stroke-width": aj ? 9 : 10 }, fio), L.brilho);
      e.p1 = sv("path", Object.assign({ stroke: "#F58A1F", "stroke-width": aj ? 4.2 : 4.6 }, fio), L.pulso);
      e.p2 = sv("path", Object.assign({ stroke: "#FFC170", "stroke-width": 3.2 }, fio), L.pulso);
      e.p3 = sv("path", Object.assign({ stroke: "#FFF8EE", "stroke-width": 2.2 }, fio), L.pulso);
      e.ponto = sv("circle", { r: aj ? 3.8 : 4.2, fill: "#FFF8EE", display: "none" }, L.pulso);
      e.anel = para.tipo === "bot" ? null : sv("circle", { fill: "none", stroke: "#F58A1F", display: "none" }, L.aneis);
      e.faiscas = [];
      for (var k = 0; k < 5; k++) e.faiscas.push({ el: sv("circle", { fill: "#FFC170", display: "none" }, L.faiscas), a: acaso() * 6.283, v: 22 + acaso() * 30, t: 1.6 + acaso() * 1.4 });
      arestas.push(e);
      return e;
    }
    var eY = aresta(voce, berga, "y", -1);
    bots.forEach(function (b) {
      b.eB = aresta(berga, b, "b", b.i);
      b.aj.forEach(function (s) { s.eS = aresta(b, s, "s", b.i); });
    });

    // ---------- linha do tempo de cada frase (segundos) ----------
    var P = null;
    function plano(m) {
      var letras = Array.from(m.txt), t0 = 0.5, t1 = t0 + clamp(letras.length * 0.032, 1.4, 2.8);
      // instante de cada letra: ritmo de quem digita, com pausas em espaço e pontuação (sempre igual para a mesma frase)
      var pesos = letras.map(function (c, i) {
        var r = Math.sin(i * 12.9898 + letras.length) * 43758.5453;
        return (c === " " ? 1.5 : /[,.?!¿¡]/.test(c) ? 2.2 : 1) * (0.65 + 0.7 * (r - Math.floor(r)));
      });
      var tot = pesos.reduce(function (a, b) { return a + b; }, 0), acc = 0;
      var p = { letras: letras, tempos: pesos.map(function (w) { acc += w; return t0 + (t1 - t0) * acc / tot; }), envio: t1 + 0.35 };
      nos.forEach(function (n) { n.chegadas = []; n.primeiro = null; n.atraso = 0; });
      arestas.forEach(function (e) { e.on = false; });
      function liga(e, ini, dur) { e.on = true; e.ini = ini; e.dur = dur; e.fim = ini + dur; e.para.chegadas.push(e.fim); }
      liga(eY, p.envio + 0.25, 1.1);
      voce.chegadas.push(p.envio + 0.1);
      var ultimo = eY.fim;
      m.bots.forEach(function (i, k) {
        var b = bots[i];
        liga(b.eB, p.envio + 1.5 + k * 0.22, 0.9);
        var fimAj = b.eB.fim;
        b.aj.forEach(function (s, j) {
          liga(s.eS, b.eB.fim + 0.12 + j * 0.2, Math.max(0.45, s.eS.len / (cel ? 230 : 300))); // velocidade constante
          fimAj = Math.max(fimAj, s.eS.fim);
        });
        // eco: quando o último ajudante recebeu, o bot e os ajudantes brilham juntos (sem novo pulso)
        b.chegadas.push(fimAj + 0.15);
        b.aj.forEach(function (s, j) { s.chegadas.push(fimAj + 0.25 + j * 0.06); s.atraso = k * 0.25; });
        b.atraso = k * 0.25;
        ultimo = Math.max(ultimo, fimAj + 0.4);
      });
      nos.forEach(function (n) { n.primeiro = n.chegadas.length ? Math.min.apply(null, n.chegadas) : null; });
      p.calma0 = ultimo + 2.4;
      p.calma1 = p.calma0 + 2.2;
      p.T = p.calma1 + 1.2;
      p.ativo1 = ultimo + 0.6;
      return p;
    }

    // ---------- layout: mede o palco e posiciona tudo ----------
    var W = 0, H = 0, cel = false;
    function curva(x0, y0, x1, y1, v) {
      if (v) { var kv = (y1 - y0) * 0.55; return "M" + x0 + "," + y0 + " C" + x0 + "," + (y0 + kv) + " " + x1 + "," + (y1 - kv) + " " + x1 + "," + y1; }
      var k = (x1 - x0) * 0.5;
      return "M" + x0 + "," + y0 + " C" + (x0 + k) + "," + y0 + " " + (x1 - k) + "," + y1 + " " + x1 + "," + y1;
    }
    function layout() {
      W = palco.clientWidth;
      cel = W < 1040;
      raiz.classList.toggle("cena-cel", cel);
      var nb = bots.length;
      if (!cel) {
        // computador: Você à esquerda, Berga no meio, bots numa coluna e os ajudantes de cada bot na mesma linha
        H = Math.max(560, nb * 80);
        var slot = 104, ajx0 = W - 8 - slot / 2 - (nAj - 1) * slot;
        voce.x = 119; voce.y = H / 2; voce.hw = 115;
        bots.forEach(function (b) {
          b.x = ajx0 - slot / 2 - 24 - 105; b.y = (b.i + 0.5) * H / nb; b.hw = 105; b.hh = 30;
          b.aj.forEach(function (s, j) { s.x = ajx0 + j * slot; s.y = b.y; s.topo = 20; });
        });
        berga.x = Math.round((voce.x + voce.hw + bots[0].x - bots[0].hw) / 2); berga.y = H / 2; berga.hw = 75; berga.cy = berga.y - 12;
      } else {
        // celular: tudo numa coluna; cada bot é um bloco com os ajudantes numa linha embaixo
        var Wm = Math.min(W, 520), ox = (W - Wm) / 2, c = W / 2, esq = ox + 30, Wc = Wm - 30, trilho = ox + 12;
        voce.x = c; voce.hh = voce.el.offsetHeight / 2 || 95; voce.y = 2 + voce.hh;
        berga.x = c; berga.hh = berga.el.offsetHeight / 2 || 68; berga.y = voce.y + voce.hh + 44 + berga.hh; berga.cy = berga.y - 11;
        var by0 = berga.y + berga.hh + 74;
        bots.forEach(function (b) {
          b.x = esq + Wc / 2; b.y = by0 + b.i * 144; b.hw = Wc / 2; b.hh = 28;
          b.el.style.setProperty("--bw", Wc + "px");
          b.aj.forEach(function (s, j) {
            s.x = esq + (j + 0.5) * Wc / nAj; s.y = b.y + 58; s.topo = 17;
            s.el.style.setProperty("--aw", Math.floor(Wc / nAj - 6) + "px");
          });
        });
        H = by0 + (nb - 1) * 144 + 108;
        bots.forEach(function (b) { b.trilho = trilho; });
      }
      palco.style.height = H + "px";
      fx.setAttribute("viewBox", "0 0 " + W + " " + H);
      nos.forEach(function (n) {
        n.el.style.left = n.x + "px";
        n.el.style.top = n.y + "px";
        if (n.tipo === "aj") n.el.style.transformOrigin = "50% " + n.topo + "px";
      });
      arestas.forEach(function (e) {
        var f = e.de, t = e.para, d;
        if (e.tipo === "y") d = cel ? curva(f.x, f.y + f.hh, t.x, t.y - t.hh, true) : curva(f.x + f.hw, f.y, t.x - t.hw, t.cy);
        else if (e.tipo === "b") {
          if (cel) {
            // desce do Berga, vai ao trilho da esquerda e entra no cartão pelo lado: nunca passa por trás de cartão
            var y0 = f.y + f.hh + 2, yv = y0 + 26, xl = t.trilho, by = t.y, xe = t.x - t.hw;
            d = "M" + f.x + "," + y0 + " L" + f.x + "," + (yv - 12) + " Q" + f.x + "," + yv + " " + (f.x - 12) + "," + yv + " L" + (xl + 12) + "," + yv + " Q" + xl + "," + yv + " " + xl + "," + (yv + 12) + " L" + xl + "," + (by - 12) + " Q" + xl + "," + by + " " + (xl + 12) + "," + by + " L" + xe + "," + by;
          } else d = curva(f.x + f.hw + 4, f.cy, t.x - t.hw, t.y);
        } else if (cel) {
          // árvore em T embaixo do cartão: desce, vai de lado e desce até a bolinha
          var cx = f.x, cb = f.y + f.hh, ym = cb + 7, yt = t.y - t.topo, dx = t.x - cx, sg = dx < 0 ? -1 : 1, r = 6;
          d = Math.abs(dx) < 2 ? "M" + cx + "," + cb + " L" + cx + "," + yt : "M" + cx + "," + cb + " L" + cx + "," + (ym - r) + " Q" + cx + "," + ym + " " + (cx + sg * r) + "," + ym + " L" + (t.x - sg * r) + "," + ym + " Q" + t.x + "," + ym + " " + t.x + "," + (ym + r) + " L" + t.x + "," + yt;
        } else d = "M" + (f.x + f.hw) + "," + f.y + " L" + (t.x - t.topo) + "," + t.y; // computador: contas num fio
        [e.base, e.g, e.p1, e.p2, e.p3].forEach(function (p) { p.setAttribute("d", d); });
        e.len = e.base.getTotalLength();
        e.ls = Math.min(e.tipo === "s" ? 70 : 100, e.len * (e.tipo === "s" ? 0.5 : 0.45));
        // um fio só por bot no computador (os ajudantes são contas no mesmo fio), para não somar opacidade
        e.baseOn = e.tipo !== "s" || cel || t.j === t.ultimo;
      });
      P = plano(msgs[S.cyc % msgs.length]);
    }
    bots.forEach(function (b) { b.aj.forEach(function (s) { s.ultimo = b.aj.length - 1; }); });

    // ---------- estado e desenho ----------
    var rmq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    // pausa e destaque vêm de quatro fontes independentes: mouse em cima (sobre), foco de teclado (focado), clique
    // num bot (fixo + fixoBot) e botão Pausar (fixo sem bot). S.foco é o bot destacado, derivado delas.
    var S = { cyc: 0, t: 0, fixo: false, fixoBot: -1, sobre: -1, focado: -1, foco: -1, vis: !("IntersectionObserver" in window), rm: rmq.matches, fm: bots.map(function () { return 0; }), anyF: 0 };
    function pausado() { return S.fixo || S.sobre >= 0 || S.focado >= 0; }
    function flash(dt) { return dt < 0 ? 0 : dt < 0.08 ? dt / 0.08 : Math.exp(-(dt - 0.08) / 0.55); }
    function facil(u) { return u < 1 ? (u * u * (3 - 2 * u)) * 0.7 + u * 0.3 : u; }
    var chipAntes = "";

    function desenhaVoce(t, st) {
      var m = msgs[S.cyc % msgs.length], n = 0;
      if (st) n = P.letras.length; else while (n < P.letras.length && P.tempos[n] <= t) n++;
      var enviado = st || t >= P.envio, dt = t - P.envio;
      q.txt.textContent = P.letras.slice(0, n).join("");
      q.ph.style.display = !enviado && n === 0 ? "" : "none";
      q.cur.style.display = !st && !enviado && Math.floor(t * 2.2) % 2 === 0 ? "" : "none";
      q.campo.classList.toggle("enviado", enviado);
      q.campo.style.opacity = st ? "1" : (1 - suave((t - (P.T - 0.8)) / 0.6)).toFixed(3);
      q.env.classList.toggle("pronto", !st && !enviado && n >= P.letras.length);
      // o mouse chega perto do enviar, clica e sai
      var tm = P.envio - 0.5;
      q.mouse.style.opacity = st ? "0" : (suave((t - tm) / 0.4) * (1 - suave((t - P.envio - 0.25) / 0.35))).toFixed(3);
      var k = 1 - suave((t - tm) / 0.45);
      q.mouse.style.transform = "translate(" + (k * 34).toFixed(1) + "px," + (k * 26).toFixed(1) + "px)";
      q.env.style.transform = !st && dt > -0.02 && dt < 0.25 ? "scale(.82)" : "";
      q.toque.style.opacity = !st && dt >= 0 && dt < 0.5 ? (0.9 * (1 - dt / 0.5)).toFixed(3) : "0";
      q.toque.style.transform = "scale(" + (1 + Math.max(0, dt) * 2.4).toFixed(2) + ")";
      return m;
    }

    function desenha(t, st) {
      var m = desenhaVoce(t, st);
      var calma = function (x) { return 1 - suave((x - P.calma0) / (P.calma1 - P.calma0)); };
      var esmaece = function (bot) { return bot < 0 || S.anyF < 0.01 ? 1 : 1 - 0.55 * S.anyF * (1 - S.fm[bot]); }; // só a figura esmaece, até 45 %
      nos.forEach(function (n) {
        var g, bot = n.tipo === "bot" ? n.i : n.tipo === "aj" ? n.bot : -1, ligado = n.primeiro != null;
        if (st) g = !ligado ? 0 : n.tipo === "berga" ? 0.55 : n.tipo === "bot" ? 0.35 : n.tipo === "aj" ? 0.3 : 0;
        else {
          var fl = 0;
          n.chegadas.forEach(function (a) { fl = Math.max(fl, flash(t - a)); });
          var aceso = ligado ? n.hold * clamp((t - n.primeiro) / 0.35) * calma(t - n.atraso) : 0;
          g = Math.max(fl, aceso);
          n.fl = fl;
        }
        if (st) n.fl = 0;
        n.glow = g;
        var bob = st ? 0 : Math.sin(t * 1.4 + n.fase), dm = esmaece(bot), sc = 1, ty = 0;
        n.el.style.setProperty("--g", g.toFixed(3));
        if (n.tipo === "aj") { // a bolinha cresce e esmaece; o nome fica com tamanho e contraste fixos
          n.bola.style.transform = "scale(" + (0.86 + 0.14 * clamp(g * 2) + (cel ? 0.12 : 0.22) * n.fl).toFixed(3) + ")";
          n.bola.style.opacity = ((0.7 + 0.3 * clamp(g * 1.8)) * dm).toFixed(3);
          ty = bob * 1.2;
        } else if (n.tipo === "bot") { // só a figura esmaece; o nome do cartão fica com contraste pleno
          sc = 1 + (cel ? 0.02 : 0.04) * n.fl;
          n.pic.style.opacity = dm.toFixed(3);
        } else if (n.tipo === "berga") {
          n.halo.style.opacity = (0.12 + 0.88 * g).toFixed(3);
          n.img.style.transform = "scale(" + (1 + 0.05 * n.fl + 0.012 * bob).toFixed(4) + ")";
        }
        n.el.style.transform = "translate(-50%," + (n.tipo === "aj" ? -n.topo + "px" : "-50%") + ") translateY(" + ty.toFixed(2) + "px) scale(" + sc.toFixed(3) + ")";
      });
      arestas.forEach(function (e) {
        var dm = esmaece(e.bot), foco = e.bot >= 0 && S.anyF > 0.01 && S.fm[e.bot] > 0.5, bo, mostra = false, hp = 0;
        if (st) bo = e.on ? 0.55 : 0.25;
        else {
          var u = (t - e.ini) / e.dur;
          bo = e.tipo === "s" ? 0.22 + 0.45 * e.de.glow : 0.24 + 0.4 * e.para.glow;
          if (e.on && u >= 0 && u <= 1 + e.ls / e.len) { mostra = true; hp = facil(u) * e.len; }
        }
        if (foco) bo = Math.max(bo, 0.9);
        e.base.style.opacity = (e.baseOn ? bo * dm : 0).toFixed(3);
        e.base.setAttribute("stroke-dasharray", foco ? "none" : "2 8");
        [e.g, e.p1, e.p2, e.p3, e.ponto].forEach(function (x) { x.setAttribute("display", mostra ? "inline" : "none"); });
        if (mostra) {
          [[e.g, e.ls, 0.7], [e.p1, e.ls, 0.55], [e.p2, e.ls * 0.62, 1], [e.p3, e.ls * 0.22, 1]].forEach(function (a) {
            a[0].setAttribute("stroke-dasharray", a[1] + " " + (e.len * 2 + 50));
            a[0].setAttribute("stroke-dashoffset", (a[1] - hp).toFixed(1));
            a[0].style.opacity = (dm * a[2]).toFixed(3);
          });
          if (hp <= e.len) {
            var pt = e.base.getPointAtLength(clamp(hp, 0, e.len));
            e.ponto.setAttribute("cx", pt.x.toFixed(1)); e.ponto.setAttribute("cy", pt.y.toFixed(1)); e.ponto.style.opacity = dm;
          } else e.ponto.setAttribute("display", "none");
        }
        // anel e faíscas quando o pulso chega
        var dt = t - e.fim, alvo = e.para, cx = alvo.x, cy = alvo.tipo === "berga" ? alvo.cy : alvo.y, grande = e.tipo === "y";
        if (e.anel) {
          var da = grande ? 0.9 : 0.65;
          if (st || !e.on || dt < 0 || dt > da) e.anel.setAttribute("display", "none");
          else {
            var ua = dt / da;
            e.anel.setAttribute("display", "inline");
            e.anel.setAttribute("cx", cx); e.anel.setAttribute("cy", cy);
            e.anel.setAttribute("r", (alvo.r + (grande ? 30 : cel ? 9 : 13) * (1 - Math.pow(1 - ua, 2))).toFixed(1));
            e.anel.setAttribute("stroke-width", grande ? 3 : 2);
            e.anel.style.opacity = ((1 - ua) * 0.8 * dm).toFixed(3);
          }
        }
        e.faiscas.forEach(function (s) {
          if (st || !e.on || dt < 0 || dt > 0.95) { s.el.setAttribute("display", "none"); return; }
          var uf = dt / 0.95, dist = s.v * dt * (1 - 0.35 * uf) + alvo.r * 0.7;
          s.el.setAttribute("display", "inline");
          s.el.setAttribute("cx", (cx + Math.cos(s.a) * dist).toFixed(1));
          s.el.setAttribute("cy", (cy + Math.sin(s.a) * dist).toFixed(1));
          s.el.setAttribute("r", (s.t * (1 - uf * 0.8)).toFixed(2));
          s.el.style.opacity = ((1 - uf) * 0.95 * dm).toFixed(3);
        });
      });
      var ativo = !st && t >= P.envio + 0.25 && t < P.ativo1;
      var txt = st ? (R.tReady || "").replace("{n}", bots.length) : pausado() ? R.tPaused || "" : ativo ? R.tBusy || "" : (R.tReady || "").replace("{n}", bots.length);
      chip.classList.toggle("ativo", ativo && !pausado());
      if (txt !== chipAntes) { chipTxt.textContent = txt; chipAntes = txt; }
      return m;
    }

    // ---------- laço: só roda visível, com a aba ativa, sem pausa e sem movimento reduzido ----------
    var raf = 0, antes = 0;
    function estado() { raiz.setAttribute("data-estado", S.rm ? "parado" : !S.vis || document.hidden ? "fora" : pausado() ? "pausado" : "rodando"); }
    function assentou() { return S.fm.every(function (f, i) { return Math.abs(f - (i === S.foco ? 1 : 0)) < 0.01; }); }
    function quadro(agora) {
      raf = 0;
      if (S.rm || !S.vis || document.hidden) { estado(); return; }
      var dt = clamp((agora - antes) / 1000, 0, 0.1);
      antes = agora;
      if (!pausado()) {
        S.t += dt;
        if (S.t >= P.T) { S.t -= P.T; S.cyc++; P = plano(msgs[S.cyc % msgs.length]); }
      }
      for (var i = 0; i < S.fm.length; i++) S.fm[i] += ((i === S.foco ? 1 : 0) - S.fm[i]) * Math.min(1, dt * 12);
      var fim = pausado() && assentou();
      if (fim) S.fm = S.fm.map(function (f, i) { return i === S.foco ? 1 : 0; }); // encaixa o destaque no valor final
      S.anyF = Math.max.apply(null, S.fm);
      desenha(S.t, false);
      if (fim) { estado(); return; } // em pausa e sem transição: o laço para (volta ao interagir)
      estado();
      raf = requestAnimationFrame(quadro); // continua pelo carimbo do quadro (não zera o relógio)
    }
    function agenda() {
      estado();
      if (!raf && S.vis && !document.hidden && !S.rm) { antes = performance.now(); raf = requestAnimationFrame(quadro); }
    }
    function parado() { // movimento reduzido: quadro fixo da primeira frase; o destaque de um bot muda na hora
      S.fm = S.fm.map(function (f, i) { return i === S.foco ? 1 : 0; });
      S.anyF = S.foco >= 0 ? 1 : 0;
      desenha(0, true);
    }
    function atualiza() {
      S.foco = S.fixo ? S.fixoBot : S.sobre >= 0 ? S.sobre : S.focado;
      pausa.textContent = S.fixo ? R.tPlay || "" : R.tPause || "";
      pausa.setAttribute("aria-pressed", String(S.fixo));
      bots.forEach(function (b) { b.el.setAttribute("aria-pressed", String(S.fixo && S.fixoBot === b.i)); });
      if (S.rm) { parado(); estado(); } else agenda();
    }

    // ---------- interação: mouse ou foco num bot (ou ajudante) segue o caminho dele; clique fixa a pausa ----------
    // Cada fonte só desliga a si mesma: sair com o mouse não solta o foco de teclado, a fixação nem o botão Pausar.
    // O foco que vem de um toque/clique não conta como foco de teclado (senão, no celular, soltar o bot não voltaria a rodar).
    bots.forEach(function (b) {
      var porPonteiro = false;
      var entra = function (e) { if (e.pointerType === "mouse") { S.sobre = b.i; atualiza(); } };
      var sai = function (e) { if (e.pointerType === "mouse" && S.sobre === b.i) { S.sobre = -1; atualiza(); } };
      b.el.addEventListener("pointerenter", entra);
      b.el.addEventListener("pointerleave", sai);
      b.el.addEventListener("pointerdown", function () { porPonteiro = true; });
      b.el.addEventListener("focus", function () { if (!porPonteiro) { S.focado = b.i; atualiza(); } porPonteiro = false; });
      b.el.addEventListener("blur", function () { porPonteiro = false; if (S.focado === b.i) { S.focado = -1; atualiza(); } });
      b.el.addEventListener("click", function () {
        porPonteiro = false;
        if (S.fixo && S.fixoBot === b.i) { S.fixo = false; S.fixoBot = -1; }
        else { S.fixo = true; S.fixoBot = b.i; }
        atualiza();
      });
      b.aj.forEach(function (s) {
        s.el.addEventListener("pointerenter", entra);
        s.el.addEventListener("pointerleave", sai);
      });
    });
    pausa.addEventListener("click", function () {
      S.fixo = !S.fixo;
      S.fixoBot = -1;
      atualiza();
    });

    // ---------- visibilidade, movimento reduzido e tamanho: ligados só enquanto a cena existe (>= 768 px) ----------
    var io = null, ro = null, largura = -1, ligada = false;
    function aoVer(es) { S.vis = es[es.length - 1].isIntersecting; agenda(); }
    function aplicaRM() {
      S.rm = rmq.matches;
      if (S.rm) { if (raf) { cancelAnimationFrame(raf); raf = 0; } S.cyc = 0; S.t = 0; P = plano(msgs[0]); }
      atualiza();
    }
    function medir() {
      if (palco.clientWidth === largura) return;
      largura = palco.clientWidth;
      layout();
      if (S.rm) parado(); else desenha(S.t, false);
    }
    function liga() {
      if (ligada) return;
      ligada = true;
      S.vis = !("IntersectionObserver" in window);
      if ("IntersectionObserver" in window) { io = new IntersectionObserver(aoVer, { threshold: 0.1 }); io.observe(palco); }
      document.addEventListener("visibilitychange", agenda);
      if (rmq.addEventListener) rmq.addEventListener("change", aplicaRM);
      else if (rmq.addListener) rmq.addListener(aplicaRM);
      if ("ResizeObserver" in window) { ro = new ResizeObserver(medir); ro.observe(palco); }
      else window.addEventListener("resize", medir);
      largura = -1;
      medir();
      aplicaRM();
    }
    function desliga() { // tela estreita: a seção some (CSS) e aqui param laço, observers e ouvintes
      if (!ligada) return;
      ligada = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (io) { io.disconnect(); io = null; }
      if (ro) { ro.disconnect(); ro = null; } else window.removeEventListener("resize", medir);
      document.removeEventListener("visibilitychange", agenda);
      if (rmq.removeEventListener) rmq.removeEventListener("change", aplicaRM);
      else if (rmq.removeListener) rmq.removeListener(aplicaRM);
      S.vis = false;
      raiz.setAttribute("data-estado", "desligado");
    }
    return { liga: liga, desliga: desliga };
  }

  // A cena só existe a partir de 768 px (o CSS esconde a seção abaixo disso). Abaixo, nada é montado: sem palco,
  // sem imagens, sem laço, sem observers. Ao cruzar o limite (girar o celular, redimensionar), monta/liga ou desliga.
  var largo = window.matchMedia ? window.matchMedia("(min-width: 768px)") : { matches: true };
  var cena = null;
  function confere() {
    if (largo.matches) { if (!cena) cena = monta(); if (cena) cena.liga(); }
    else if (cena) cena.desliga();
  }
  if (largo.addEventListener) largo.addEventListener("change", confere);
  else if (largo.addListener) largo.addListener(confere);
  confere();
})();
