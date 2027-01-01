import { GEO_RORAIMA } from "./roraima-geo.js";

const NS = "http://www.w3.org/2000/svg";
const LON = -61.85;
const LAT = 1.85;
const K = Math.cos((LAT * Math.PI) / 180);

const SLUG_POR_NOME = {
  Amajari: "amajari",
  "Alto Alegre": "alto-alegre",
  "Boa Vista": "boa-vista",
  Bonfim: "bonfim",
  Cantá: "canta",
  Caracaraí: "caracarai",
  Caroebe: "caroebe",
  Iracema: "iracema",
  Mucajaí: "mucajai",
  Normandia: "normandia",
  Pacaraima: "pacaraima",
  Rorainópolis: "rorainopolis",
  "São João da Baliza": "sao-joao-da-baliza",
  "São Luiz": "sao-luiz",
  Uiramutã: "uiramuta",
};

function proj([lo, la]) {
  return [(lo - LON) * K, LAT - la];
}

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  if (parent) parent.appendChild(node);
  return node;
}

function shade(hex, factor) {
  const rgb = [1, 3, 5].map((i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * factor),
  );
  return `rgb(${rgb.join(",")})`;
}

export function criarMapaRoraima3D({ svg, onMunicipioClick } = {}) {
  if (!svg || !Array.isArray(GEO_RORAIMA) || GEO_RORAIMA.length === 0) {
    return { atualizar: () => {}, destruir: () => {} };
  }

  svg.innerHTML = "";

  const shadow = el("g", { opacity: "0.42", style: "filter:blur(10px)" }, svg);
  const map = el("g", {}, svg);
  const nomesLayer = el("g", { class: "bv-muni-nomes" }, svg);
  const links = el("g", { class: "bv-muni-links", opacity: "0.35" }, svg);
  const tags = el("g", { class: "bv-muni-tags" }, svg);

  let progressos = { "boa-vista": 0 };
  let sel = -1;

  const boxSize = 22;

  const municipios = GEO_RORAIMA.map((g, i) => {
    const slug = SLUG_POR_NOME[g.n] || g.n.toLowerCase().replace(/\s+/g, "-");
    const isBoaVista = slug === "boa-vista";
    const pts = g.p.map(proj);
    let area = 0;
    let cx = 0;
    let cy = 0;

    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];
      const q = pts[(j + 1) % pts.length];
      const cross = p[0] * q[1] - q[0] * p[1];
      area += cross;
      cx += (p[0] + q[0]) * cross;
      cy += (p[1] + q[1]) * cross;
    }
    if (area < 0) pts.reverse();

    const col = isBoaVista ? "#6fdc43" : "#566775";
    const walls = el("g", {}, map);
    const w = [0.34, 0.46, 0.58, 0.7].map((f) =>
      el("path", { class: "bv-muni-wall", fill: shade(col, f) }, walls),
    );
    const top = el(
      "path",
      { class: "bv-muni-top", fill: col, "data-i": i },
      map,
    );
    const sh = el("path", { fill: "#031923" }, shadow);

    const nomeTxt = el(
      "text",
      {
        class: `bv-muni-nome${isBoaVista ? " on" : ""}`,
        "data-i": i,
        "text-anchor": "middle",
        "dominant-baseline": "central",
      },
      nomesLayer,
    );
    nomeTxt.textContent = g.n;

    const tagG = el(
      "g",
      { class: `bv-muni-tag${isBoaVista ? " on" : ""}`, "data-i": i },
      tags,
    );
    el(
      "rect",
      {
        x: -boxSize / 2,
        y: -boxSize / 2,
        width: boxSize,
        height: boxSize,
        rx: "6",
        ry: "6",
      },
      tagG,
    );
    const pctTxt = el(
      "text",
      { y: "0.5", "dominant-baseline": "central" },
      tagG,
    );
    pctTxt.textContent = "0%";

    const line = el(
      "line",
      { stroke: "rgba(180,194,204,0.38)", "stroke-width": "0.9" },
      links,
    );
    const dot = el(
      "circle",
      { r: "1.8", fill: "rgba(180,194,204,0.55)" },
      links,
    );

    return {
      slug,
      nome: g.n,
      pts,
      c: [cx / (3 * area), cy / (3 * area)],
      walls,
      w,
      top,
      sh,
      nomeTxt,
      lift: 0,
      d: 0,
      z: 0,
      tag: {
        g: tagG,
        pctTxt,
        w: boxSize,
        h: boxSize,
        x: null,
        y: 0,
        line,
        dot,
      },
    };
  });

  function aplicarEstadoVisual() {
    municipios.forEach((m) => {
      const isBoaVista = m.slug === "boa-vista";
      const pct = Math.max(
        0,
        Math.min(100, Math.round(Number(progressos[m.slug]) || 0)),
      );
      const col = isBoaVista ? "#6fdc43" : "#566775";

      m.top.setAttribute("fill", col);
      const factors = [0.34, 0.46, 0.58, 0.7];
      m.w.forEach((pathEl, idx) => {
        const shaded = shade(col, factors[idx]);
        pathEl.setAttribute("fill", shaded);
        pathEl.setAttribute("stroke", shaded);
      });

      m.nomeTxt.classList.toggle("on", isBoaVista);
      m.tag.g.classList.toggle("on", isBoaVista);
      m.tag.pctTxt.textContent = `${pct}%`;
    });
  }

  let W = 0;
  let H = 0;
  let base = 0;
  let zoomScale = 1;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  const tilt = 1.05;
  let order = "";
  let last = 0;
  let idle = 0;
  let sway = 0;
  let rafId = 0;
  let rodando = false;

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointers = new Map();
  let dragState = null;

  const resize = () => {
    const rect = svg.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(svg);
  resize();

  const pathD = (arr) =>
    "M" +
    arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L") +
    "Z";

  function telaVisivel() {
    const tela = document.getElementById("telaInicio");
    return !document.hidden && (!tela || tela.classList.contains("tela-ativa"));
  }

  function distanciaPinch() {
    const pts = [...pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function layoutLabels(P) {
    const centers = municipios.map((m) => P(m.c[0], m.c[1], m.z));
    const boxes = centers.map((p) => [p[0], p[1] - 18]);

    for (let n = 0; n < 32; n++) {
      for (let i = 0; i < municipios.length; i++) {
        for (let j = i + 1; j < municipios.length; j++) {
          const p = boxes[i];
          const q = boxes[j];
          const dx = q[0] - p[0];
          const dy = q[1] - p[1];
          const ox =
            (municipios[i].tag.w + municipios[j].tag.w) / 2 + 3 - Math.abs(dx);
          const oy = municipios[i].tag.h + 2 - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            if (ox < oy * 1.4) {
              const s = (dx < 0 ? -1 : 1) * ox * 0.5;
              p[0] -= s;
              q[0] += s;
            } else {
              const s = (dy < 0 ? -1 : 1) * oy * 0.5;
              p[1] -= s;
              q[1] += s;
            }
          }
        }
      }
      boxes.forEach((p, i) => {
        const hw = municipios[i].tag.w / 2 + 4;
        p[0] = Math.max(hw, Math.min(W - hw, p[0]));
        p[1] = Math.max(14, Math.min(H - 14, p[1]));
      });
    }

    municipios.forEach((m, i) => {
      const cx = centers[i][0];
      const cy = centers[i][1];
      m.nomeTxt.setAttribute("x", cx.toFixed(1));
      m.nomeTxt.setAttribute("y", cy.toFixed(1));
      m.nomeTxt.classList.toggle("sel", i === sel);

      const T = m.tag;
      if (T.x === null) {
        T.x = boxes[i][0];
        T.y = boxes[i][1];
      }
      T.x += (boxes[i][0] - T.x) * 0.25;
      T.y += (boxes[i][1] - T.y) * 0.25;
      T.g.setAttribute(
        "transform",
        `translate(${T.x.toFixed(1)},${T.y.toFixed(1)})`,
      );
      T.g.classList.toggle("sel", i === sel);

      const anchorY = cy - 7;
      T.line.setAttribute("x1", cx.toFixed(1));
      T.line.setAttribute("y1", anchorY.toFixed(1));
      T.line.setAttribute("x2", T.x.toFixed(1));
      T.line.setAttribute("y2", (T.y + T.h / 2).toFixed(1));
      T.dot.setAttribute("cx", cx.toFixed(1));
      T.dot.setAttribute("cy", anchorY.toFixed(1));
    });
  }

  function frame(t) {
    if (!rodando) return;

    if (telaVisivel() && W > 0 && H > 0) {
      const dt = Math.min(50, t - last) || 16;
      last = t;
      if (!still && pointers.size === 0 && t > idle) sway += dt;

      const ang = base + Math.sin(sway / 2600) * 0.14;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const se = Math.sin(tilt);
      const ce = Math.cos(tilt);
      const S = (Math.min(W / 6.5, H / (6.2 * se + 1.4)) || 1) * zoomScale;
      const bob = still ? 0 : Math.sin(t / 1100) * 0.04;

      const P = (x, y, z) => {
        const X = x * ca - y * sa;
        const Y = x * sa + y * ca;
        const depth = Y * ce + z * se;
        const k = 22 / (22 - depth);
        return [W / 2 + X * S * k, H / 2 + (Y * se - z * ce) * S * k];
      };

      municipios.forEach((m, i) => {
        m.lift += ((i === sel ? 0.35 : 0) - m.lift) * 0.12;
        const z0 = bob + m.lift;
        const z1 = z0 + 0.34;
        const hi = m.pts.map(([x, y]) => P(x, y, z1));
        const lo = m.pts.map(([x, y]) => P(x, y, z0));
        const d = ["", "", "", ""];

        for (let j = 0; j < hi.length; j++) {
          const k = (j + 1) % hi.length;
          const a = m.pts[j];
          const b = m.pts[k];
          const nx = b[1] - a[1];
          const ny = a[0] - b[0];
          const L = Math.hypot(nx, ny) || 1;
          const fy = (nx * sa + ny * ca) / L;
          if (fy <= 0) continue;
          const fx = (nx * ca - ny * sa) / L;
          const s = Math.max(
            0,
            Math.min(3, Math.floor((fy * 0.6 - fx * 0.4 + 0.4) * 3)),
          );
          d[s] += pathD([hi[j], hi[k], lo[k], lo[j]]);
        }

        m.w.forEach((p, s) => p.setAttribute("d", d[s]));
        m.top.setAttribute("d", pathD(hi));
        m.top.classList.toggle("sel", i === sel);
        m.sh.setAttribute("d", pathD(m.pts.map(([x, y]) => P(x, y, -0.8))));
        m.d = (m.c[0] * sa + m.c[1] * ca) * ce;
        m.z = z1;
      });

      const sorted = [...municipios].sort(
        (a, b) => (a.lift > 0.02) - (b.lift > 0.02) || a.d - b.d,
      );
      const key = sorted.map((m) => m.slug).join("|") + sel;
      if (key !== order && pointers.size === 0) {
        order = key;
        const flat = sorted.filter((m) => m.lift <= 0.02);
        flat.forEach((m) => map.append(m.walls));
        flat.forEach((m) => map.append(m.top));
        sorted
          .filter((m) => m.lift > 0.02)
          .forEach((m) => map.append(m.walls, m.top));
      }

      layoutLabels(P);
    }

    rafId = requestAnimationFrame(frame);
  }

  const onDown = (e) => {
    const target = e.target.closest("[data-i]");
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      dragState = null;
      pinchStartDist = distanciaPinch() || 1;
      pinchStartZoom = zoomScale;
      return;
    }

    dragState = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      i: target ? +target.dataset.i : -1,
      moved: false,
    };
  };

  const onMove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      const dist = distanciaPinch();
      if (pinchStartDist > 0 && dist > 0) {
        zoomScale = Math.max(
          0.85,
          Math.min(1.8, pinchStartZoom * (dist / pinchStartDist)),
        );
      }
      return;
    }

    if (!dragState || dragState.id !== e.pointerId) return;
    if (
      Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) > 6
    ) {
      dragState.moved = true;
    }
    const deltaX = e.clientX - dragState.lastX;
    base = Math.max(-0.8, Math.min(0.8, base - deltaX * 0.006));
    dragState.lastX = e.clientX;
  };

  const onUp = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    idle = performance.now() + 2500;

    if (pointers.size < 2) {
      pinchStartDist = 0;
    }

    if (
      e.type === "pointerup" &&
      dragState &&
      dragState.id === e.pointerId &&
      !dragState.moved &&
      dragState.i >= 0
    ) {
      sel = dragState.i === sel ? -1 : dragState.i;
      const escolhido = municipios[sel] || null;
      if (escolhido && typeof onMunicipioClick === "function") {
        onMunicipioClick(escolhido.slug);
      }
    }

    if (pointers.size === 0) {
      dragState = null;
    }
  };

  const onVisibility = () => {
    if (telaVisivel()) resize();
  };

  svg.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  document.addEventListener("visibilitychange", onVisibility);

  rodando = true;
  rafId = requestAnimationFrame(frame);

  return {
    atualizar(progressosPorSlug = {}) {
      progressos = { "boa-vista": 0, ...progressosPorSlug };
      aplicarEstadoVisual();
    },
    destruir() {
      rodando = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      svg.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
