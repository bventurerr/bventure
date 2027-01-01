/* =========================================================
   BVENTURE — SELETOR E PUZZLES UNIFICADOS (js/puzzles.js)
1. Quebra-cabeça (center-crop 800x800 + Bézier + bandeja + embaralhar)
2. Caminho de peças (5x5 + extremos fixos por local + gosma + mascote)
3. Pop-up Flag Plant pós-conclusão (confetes + bandeira + pin + Desbloquear)
========================================================= */
(() => {
  const CURVA = [
    [0, 0],
    [0.2, 0],
    [0.46, -0.03],
    [0.4, 0.08],
    [0.28, 0.21],
    [0.36, 0.26],
    [0.5, 0.26],
    [0.64, 0.26],
    [0.72, 0.21],
    [0.6, 0.08],
    [0.54, -0.03],
    [0.8, 0],
    [1, 0],
  ];

  const ESCALA_BANDEJA = 0.62;
  const GRID_CAMINHO = 5;
  const SPRITE_COLS = 4;
  const SPRITE_ROWS = 2;
  const SPRITE_FRAMES = SPRITE_COLS * SPRITE_ROWS;
  const SPRITE_CANDIDATES = [
    "imagens-webp/mascotepuzzle.webp",
    "imagens-wepb/mascotepuzzle.webp",
    "mascotepuzzle.webp",
  ];

  // 0 = cima, 1 = direita, 2 = baixo, 3 = esquerda
  const DIR_DELTAS = [
    [-1, 0, 2],
    [0, 1, 3],
    [1, 0, 0],
    [0, -1, 1],
  ];

  const TIPOS_TRILHA = {
    reto: [0, 2],
    curva: [0, 1],
    t: [0, 1, 2],
  };

  const estado = {
    local: null,
    canvas: null,
    onStatus: null,
    onConcluir: null,
    modo: null,
    concluido: false,
    seedOffset: 0,

    // Quebra-cabeça
    img: null,
    N: 4,
    pecas: [],
    W: 0,
    H: 0,
    DPR: 1,
    S: 0,
    T: 0,
    bx: 0,
    by: 0,
    arr: null,
    dx: 0,
    dy: 0,
    arestasH: [],
    arestasV: [],
    guia: true,
    efeitoEmbaralhar: null,

    // Caminho de peças (5x5)
    gradeCaminho: [],
    caminhoSolucao: [],
    inicioCaminho: { r: 0, c: 0, dirEntrada: 3 },
    fimCaminho: { r: GRID_CAMINHO - 1, c: GRID_CAMINHO - 1, dirSaida: 1 },
    animacoesCelula: new Map(),
    animandoMascote: false,
    spriteLimpo: null,
    spriteCarregando: false,
    frameAtual: 0,
    acumuladorFrame: 0,
    mascotePos: { x: 0, y: 0, flipX: false },
    rafId: null,
    ultimoTempo: 0,

    // Pop-up Flag Plant pós-conclusão
    conclusaoPendente: false,
    flagTimers: [],
    confettiParticles: [],
    confettiRafId: null,

    // Limpeza
    unbind: null,
    ro: null,
    fechandoModal: false,
  };

  let particulasRafId = null;
  let particulasItens = [];

  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  function criarRng(chave) {
    let h = 2166136261 >>> 0;
    const str = String(chave || "bventure");
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return () => {
      h += 0x6d2b79f5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* =========================================================
       SELETOR + PARTÍCULAS + TRANSIÇÕES SUAVES
    ========================================================= */
  function garantirEstilosSeletor() {
    if (document.getElementById("bvSeletorPuzzleStyle")) return;

    const style = document.createElement("style");
    style.id = "bvSeletorPuzzleStyle";
    style.textContent = `
            #puzzleModal.puzzle-modal {
                opacity: 0;
                pointer-events: none;
                transition: opacity .28s ease;
            }
            #puzzleModal.puzzle-modal.aberto {
                opacity: 1;
                pointer-events: auto;
            }
            #puzzleModal.puzzle-modal.fechando {
                opacity: 0;
                pointer-events: none;
            }
            #puzzleModal.puzzle-modal .puzzle-card {
                position: relative;
                z-index: 2;
                transform: translateY(16px) scale(.985);
                opacity: 0;
                transition: transform .3s cubic-bezier(.22, 1, .36, 1), opacity .26s ease;
            }
            #puzzleModal.puzzle-modal.aberto:not(.fechando) .puzzle-card {
                transform: translateY(0) scale(1);
                opacity: 1;
            }
            #puzzleModal.puzzle-modal.ocultar-conteudo .puzzle-card,
            #puzzleModal.puzzle-modal.ocultar-conteudo .puzzle-tabuleiro,
            #puzzleModal.puzzle-modal.ocultar-conteudo #puzzleTabuleiro {
                opacity: 0 !important;
                pointer-events: none !important;
            }

            /* Partículas verdes brilhantes no fundo do puzzle */
            #puzzleModal .particulas {
                position: fixed;
                inset: 0;
                width: 100vw;
                height: 100dvh;
                overflow: hidden;
                pointer-events: none;
                z-index: 1;
            }
            #puzzleModal .particula {
                position: absolute;
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #BAFF45;
                box-shadow:
                    0 0 6px #BAFF45,
                    0 0 12px #BAFF45,
                    0 0 22px rgba(186, 255, 69, 0.55);
                transform: translate3d(0, 0, 0) scale(1);
                opacity: 0.65;
                will-change: transform, opacity;
                backface-visibility: hidden;
                -webkit-backface-visibility: hidden;
            }
            #puzzleModal .p1  { top: 12%; left: 8%;  width: 5px; height: 5px; }
            #puzzleModal .p2  { top: 28%; left: 18%; }
            #puzzleModal .p3  { top: 68%; left: 9%;  width: 4px; height: 4px; }
            #puzzleModal .p4  { top: 82%; left: 25%; width: 8px; height: 8px; }
            #puzzleModal .p5  { top: 17%; left: 39%; width: 4px; height: 4px; }
            #puzzleModal .p6  { top: 74%; left: 43%; width: 6px; height: 6px; }
            #puzzleModal .p7  { top: 9%;  left: 58%; width: 7px; height: 7px; }
            #puzzleModal .p8  { top: 88%; left: 61%; width: 4px; height: 4px; }
            #puzzleModal .p9  { top: 24%; left: 76%; width: 5px; height: 5px; }
            #puzzleModal .p10 { top: 58%; left: 87%; width: 8px; height: 8px; }
            #puzzleModal .p11 { top: 78%; left: 93%; width: 4px; height: 4px; }
            #puzzleModal .p12 { top: 43%; left: 68%; width: 6px; height: 6px; }

            html[data-tema="claro"] #puzzleModal .particula {
                background: #6fdc43;
                box-shadow:
                    0 0 8px rgba(111, 220, 67, 0.55),
                    0 0 16px rgba(75, 158, 0, 0.28);
            }

            #bvSeletorPuzzle {
                position: fixed;
                inset: 0;
                z-index: 99990;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 18px;
                background: rgba(3, 29, 44, 0);
                backdrop-filter: blur(0px);
                -webkit-backdrop-filter: blur(0px);
                opacity: 0;
                pointer-events: none;
                transition: opacity .26s ease, background .26s ease, backdrop-filter .26s ease;
                font-family: "Nunito", system-ui, sans-serif;
            }
            #bvSeletorPuzzle.aberto {
                display: flex;
                pointer-events: auto;
            }
            #bvSeletorPuzzle.visivel {
                opacity: 1;
                background: rgba(3, 29, 44, .84);
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
            }
            .bv-seletor-card {
                width: 100%;
                max-width: 410px;
                max-height: calc(100dvh - 36px);
                overflow-y: auto;
                border-radius: 24px;
                padding: 20px;
                color: #fff;
                border: 3px solid transparent;
                background:
                    linear-gradient(145deg, var(--azul-petroleo-escuro, #062c3d), var(--azul-quase-preto, #031923)) padding-box,
                    linear-gradient(135deg, var(--verde-limao, #baff45), var(--verde, #6fdc43)) border-box;
                box-shadow: 0 8px 0 rgba(111, 220, 67, 0.28), 0 18px 45px rgba(0, 0, 0, .45);
                transform: translateY(18px) scale(.96);
                opacity: 0;
                transition: transform .3s cubic-bezier(.22, 1, .36, 1), opacity .26s ease;
            }
            #bvSeletorPuzzle.visivel .bv-seletor-card {
                transform: translateY(0) scale(1);
                opacity: 1;
            }
            .bv-seletor-card h3 {
                margin: 0 0 4px;
                font-family: "Baloo 2", cursive;
                font-size: 24px;
                line-height: 1.12;
                color: #a6ff3b;
            }
            .bv-seletor-card p {
                margin: 0 0 14px;
                font-size: 14px;
                line-height: 1.35;
                opacity: .92;
            }
            .bv-seletor-opcoes {
                display: grid;
                gap: 12px;
            }
            .bv-seletor-card-btn {
                position: relative;
                width: 100%;
                height: 148px;
                padding: 0;
                border-radius: 18px;
                border: 2.5px solid #a6ff3b;
                overflow: hidden;
                cursor: pointer;
                background: #031923;
                box-shadow: 0 5px 0 rgba(111, 220, 67, 0.35);
                transition: transform .18s ease, box-shadow .18s ease, filter .18s ease;
                text-align: left;
            }
            .bv-seletor-card-btn:hover {
                filter: brightness(1.04);
                transform: translateY(-2px);
            }
            .bv-seletor-card-btn:active {
                transform: translateY(2px) scale(.98);
            }
            .bv-seletor-card-btn img {
                width: 100%;
                height: 100%;
                object-fit: cover;
                display: block;
            }
            .bv-seletor-card-btn::after {
                content: "";
                position: absolute;
                inset: 0;
                background: linear-gradient(180deg, rgba(3, 25, 35, 0.04) 35%, rgba(3, 25, 35, 0.68) 100%);
                pointer-events: none;
            }
            .bv-seletor-badge {
                position: absolute;
                left: 12px;
                bottom: 12px;
                z-index: 2;
                padding: 6px 14px;
                border-radius: 999px;
                background: rgba(3, 25, 35, 0.88);
                border: 1px solid rgba(166, 255, 59, 0.6);
                color: #ffffff;
                font-family: "Baloo 2", cursive;
                font-size: 17px;
                line-height: 1.05;
                font-weight: 800;
                box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
            }
            .bv-seletor-fechar {
                margin-top: 14px;
                width: 100%;
                padding: 12px 14px;
                border-radius: 15px;
                border: 2px solid rgba(255, 92, 108, 0.45);
                background: #ff5c6c;
                color: #031923;
                font-weight: 900;
                font-size: 15px;
                cursor: pointer;
                box-shadow: 0 5px 0 rgba(168, 34, 49, 0.55);
                transition: transform .14s ease, filter .15s ease;
            }
            .bv-seletor-fechar:hover {
                filter: brightness(1.05);
            }
            .bv-seletor-fechar:active {
                transform: translateY(2px) scale(.98);
            }

            html[data-tema="claro"] #bvSeletorPuzzle.visivel {
                background: rgba(7, 38, 51, .52);
            }
            html[data-tema="claro"] .bv-seletor-card {
                background:
                    linear-gradient(160deg, #ffffff, #eef7f5) padding-box,
                    linear-gradient(135deg, #6fdc43, #3c991e) border-box;
                color: #072633;
                box-shadow: 0 8px 0 rgba(60, 153, 30, 0.22), 0 18px 45px rgba(7, 38, 51, .22);
            }
            html[data-tema="claro"] .bv-seletor-card h3 {
                color: #5cb809;
            }
            html[data-tema="claro"] .bv-seletor-card p {
                color: #072633;
            }
            html[data-tema="claro"] .bv-seletor-card-btn {
                border-color: #5cb809;
                box-shadow: 0 5px 0 rgba(60, 153, 30, 0.28);
            }
            html[data-tema="claro"] .bv-seletor-fechar {
                background: #d93848;
                border-color: rgba(120, 18, 28, 0.35);
                color: #031923;
                box-shadow: 0 5px 0 rgba(120, 18, 28, 0.45);
            }
        `;
    document.head.appendChild(style);
  }

  function pararAnimacaoParticulas() {
    if (particulasRafId) {
      cancelAnimationFrame(particulasRafId);
      particulasRafId = null;
    }
    particulasItens = [];
  }

  function iniciarAnimacaoParticulas(wrap) {
    pararAnimacaoParticulas();

    const spans = Array.from(wrap.querySelectorAll(".particula"));
    if (!spans.length) return;

    particulasItens = spans.map((el, i) => ({
      el,
      x: 0,
      y: 0,
      vx: (Math.random() - 0.5) * 0.65,
      vy: (Math.random() - 0.5) * 0.65,
      alvoVx: (Math.random() - 0.5) * 0.85,
      alvoVy: (Math.random() - 0.5) * 0.85,
      fase: Math.random() * Math.PI * 2 + i * 0.55,
      velFase: 0.02 + Math.random() * 0.025,
      raioMax: 32 + Math.random() * 28,
    }));

    let ultimoTroca = performance.now();

    const passo = (agora) => {
      if (agora - ultimoTroca > 1000) {
        ultimoTroca = agora;
        for (const p of particulasItens) {
          p.alvoVx = (Math.random() - 0.5) * 0.9;
          p.alvoVy = (Math.random() - 0.5) * 0.9;
        }
      }

      const claro = document.documentElement.dataset.tema === "claro";
      const maxOp = claro ? 0.5 : 0.95;
      const minOp = claro ? 0.2 : 0.35;

      for (const p of particulasItens) {
        p.vx += (p.alvoVx - p.vx) * 0.04;
        p.vy += (p.alvoVy - p.vy) * 0.04;
        p.x += p.vx;
        p.y += p.vy;

        if (Math.hypot(p.x, p.y) > p.raioMax) {
          p.alvoVx = -p.x * 0.022;
          p.alvoVy = -p.y * 0.022;
        }

        p.fase += p.velFase;
        const escala = 0.82 + Math.sin(p.fase) * 0.26;
        const op = minOp + (Math.sin(p.fase * 0.8) + 1) * 0.5 * (maxOp - minOp);

        p.el.style.setProperty(
          "transform",
          `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${escala.toFixed(2)})`,
          "important",
        );
        p.el.style.setProperty("opacity", op.toFixed(2), "important");
      }

      particulasRafId = requestAnimationFrame(passo);
    };

    particulasRafId = requestAnimationFrame(passo);
  }

  function garantirParticulasPuzzle() {
    const modal = document.getElementById("puzzleModal");
    if (!modal) return;

    let wrap = modal.querySelector(".particulas");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "particulas";
      wrap.setAttribute("aria-hidden", "true");

      for (let i = 1; i <= 12; i++) {
        const span = document.createElement("span");
        span.className = `particula p${i}`;
        wrap.appendChild(span);
      }

      modal.prepend(wrap);
    }

    iniciarAnimacaoParticulas(wrap);
  }

  function removerParticulasPuzzle() {
    pararAnimacaoParticulas();
    document
      .querySelectorAll("#puzzleModal .particulas")
      .forEach((el) => el.remove());
  }

  function limparCanvasPuzzle() {
    const cv = estado.canvas;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
    }
  }

  /* =========================================================
       POP-UP FLAG PLANT PÓS-CONCLUSÃO (CORES BVENTURE)
    ========================================================= */
  function garantirEstilosFlagPlant() {
    if (document.getElementById("bvFlagPlantStyle")) return;

    const style = document.createElement("style");
    style.id = "bvFlagPlantStyle";
    style.textContent = `
            #bvFlagConfetti {
                position: fixed;
                inset: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 99994;
                display: none;
            }
            #bvFlagConfetti.aberto {
                display: block;
            }
            #bvFlagModal {
                position: fixed;
                inset: 0;
                z-index: 99995;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 18px;
                background: rgba(3, 19, 35, 0);
                backdrop-filter: blur(0px);
                -webkit-backdrop-filter: blur(0px);
                opacity: 0;
                pointer-events: none;
                transition: opacity .32s ease, background .32s ease, backdrop-filter .32s ease;
                font-family: "Nunito", system-ui, sans-serif;
            }
            #bvFlagModal.aberto {
                display: flex;
                pointer-events: auto;
            }
            #bvFlagModal.visivel {
                opacity: 1;
                background: rgba(3, 19, 35, .84);
                backdrop-filter: blur(10px);
                -webkit-backdrop-filter: blur(10px);
            }
            .bv-flag-card {
                position: relative;
                width: 100%;
                max-width: 420px;
                border-radius: 30px;
                padding: 28px 22px 24px;
                text-align: center;
                color: #f0fdf4;
                overflow: hidden;
                border: 3.5px solid transparent;
                background:
                    linear-gradient(170deg, rgba(16, 68, 90, .97) 0%, rgba(3, 25, 35, .99) 100%) padding-box,
                    linear-gradient(135deg, #a6ff3b, #6fdc43) border-box;
                box-shadow:
                    0 24px 70px rgba(0, 0, 0, .7),
                    0 0 42px rgba(166, 255, 59, .26);
                transform: translateY(20px) scale(.94);
                opacity: 0;
                transition: transform .4s cubic-bezier(.22, 1.32, .36, 1), opacity .3s ease;
            }
            #bvFlagModal.visivel .bv-flag-card {
                transform: translateY(0) scale(1);
                opacity: 1;
            }
            .bv-flag-top-line {
                position: absolute;
                top: 0;
                left: 50%;
                transform: translateX(-50%);
                width: 72%;
                height: 3px;
                background: linear-gradient(90deg, transparent, #a6ff3b, transparent);
            }
            .bv-flag-stage {
                position: relative;
                width: 248px;
                height: 212px;
                margin: 0 auto 6px;
                display: flex;
                align-items: flex-end;
                justify-content: center;
            }
            .bv-stage-glow {
                position: absolute;
                bottom: 34px;
                left: 50%;
                width: 205px;
                height: 205px;
                transform: translateX(-50%) scale(.45);
                border-radius: 50%;
                background:
                    radial-gradient(circle, rgba(255, 255, 255, .36) 0%, rgba(166, 255, 59, .42) 34%, rgba(111, 220, 67, .16) 60%, transparent 76%);
                filter: blur(18px);
                opacity: 0;
                pointer-events: none;
                transition: opacity .45s ease, transform .55s ease;
            }
            .bv-flag-stage.planted .bv-stage-glow {
                opacity: 1;
                transform: translateX(-50%) scale(1.12);
                animation: bvPulseGlow 2.1s ease-in-out infinite .45s;
            }
            @keyframes bvPulseGlow {
                0%, 100% { opacity: .72; transform: translateX(-50%) scale(1); }
                50%      { opacity: 1;    transform: translateX(-50%) scale(1.16); }
            }
            .bv-star-spark {
                position: absolute;
                pointer-events: none;
                z-index: 6;
                opacity: 0;
                transform: scale(.2) rotate(0deg);
            }
            .bv-flag-stage.planted .bv-star-spark {
                animation: bvStarPop 1.85s ease-in-out infinite;
            }
            .bv-star-spark.s1 { top: 20px; left: 28px; width: 20px; height: 20px; animation-delay: .32s !important; }
            .bv-star-spark.s2 { top: 14px; right: 26px; width: 24px; height: 24px; animation-delay: .48s !important; }
            .bv-star-spark.s3 { top: 78px; left: 12px; width: 15px; height: 15px; animation-delay: .64s !important; }
            .bv-star-spark.s4 { top: 70px; right: 14px; width: 17px; height: 17px; animation-delay: .78s !important; }
            .bv-star-spark.s5 { bottom: 54px; left: 30px; width: 14px; height: 14px; animation-delay: .92s !important; }
            .bv-star-spark.s6 { bottom: 58px; right: 32px; width: 15px; height: 15px; animation-delay: 1.05s !important; }
            @keyframes bvStarPop {
                0%, 100% { opacity: .25; transform: scale(.65) rotate(-12deg); }
                45%      { opacity: 1;    transform: scale(1.2) rotate(18deg); }
                75%      { opacity: .7;   transform: scale(.9) rotate(35deg); }
            }
            .bv-shockwave {
                position: absolute;
                bottom: 20px;
                left: 50%;
                width: 18px;
                height: 6px;
                border-radius: 50%;
                border: 2.5px solid #a6ff3b;
                transform: translate(-50%, 50%) scale(.2);
                opacity: 0;
                pointer-events: none;
                z-index: 2;
            }
            .bv-flag-stage.planted .bv-shockwave.sw1 {
                animation: bvShockExpand .75s cubic-bezier(.16, 1, .3, 1) .33s forwards;
            }
            .bv-flag-stage.planted .bv-shockwave.sw2 {
                border-color: #6fdc43;
                animation: bvShockExpand .9s cubic-bezier(.16, 1, .3, 1) .43s forwards;
            }
            @keyframes bvShockExpand {
                0%   { opacity: .95; transform: translate(-50%, 50%) scale(.4); }
                100% { opacity: 0;   transform: translate(-50%, 50%) scale(10.5, 5.2); }
            }
            .bv-ground-mound {
                position: relative;
                z-index: 3;
                width: 128px;
                height: 26px;
                margin-bottom: 8px;
                border-radius: 50% 50% 42% 42% / 75% 75% 25% 25%;
                background: linear-gradient(180deg, #1b5e7a 0%, #093547 70%, #031923 100%);
                border: 2px solid rgba(166, 255, 59, .75);
                box-shadow: 0 0 18px rgba(166, 255, 59, .35);
                transform: scale(.72);
                opacity: 0;
                transition: transform .4s cubic-bezier(.34, 1.56, .64, 1), opacity .3s ease;
            }
            .bv-flag-stage.planted .bv-ground-mound {
                transform: scale(1);
                opacity: 1;
            }
            .bv-flag-assembly {
                position: absolute;
                bottom: 22px;
                left: 50%;
                width: 124px;
                height: 168px;
                margin-left: -24px;
                transform-origin: 24px 166px;
                transform: translateY(-210px) scaleY(1.06);
                opacity: 0;
                z-index: 4;
                pointer-events: none;
            }
            .bv-flag-stage.planted .bv-flag-assembly {
                animation:
                    bvFlagSlam .42s cubic-bezier(.45, 0, .85, .35) forwards,
                    bvFlagWobble .85s cubic-bezier(.36, .07, .19, .97) .38s forwards;
            }
            @keyframes bvFlagSlam {
                0%   { opacity: 0; transform: translateY(-190px) scaleY(1.08); }
                25%  { opacity: 1; }
                82%  { opacity: 1; transform: translateY(9px) scaleY(.92); }
                100% { opacity: 1; transform: translateY(0) scaleY(1); }
            }
            @keyframes bvFlagWobble {
                0%   { transform: rotate(0deg); }
                18%  { transform: rotate(-9deg); }
                38%  { transform: rotate(6.5deg); }
                58%  { transform: rotate(-4deg); }
                78%  { transform: rotate(2deg); }
                100% { transform: rotate(0deg); }
            }
            .bv-flag-fabric {
                transform-origin: 24px 36px;
                transform: scaleX(.08);
                opacity: .4;
            }
            .bv-flag-stage.planted .bv-flag-fabric {
                animation:
                    bvFabricUnfurl .45s cubic-bezier(.22, 1.4, .36, 1) .42s forwards,
                    bvFabricWave 2.6s ease-in-out infinite .88s;
            }
            @keyframes bvFabricUnfurl {
                0%   { transform: scaleX(.08) skewY(-8deg); opacity: .4; }
                100% { transform: scaleX(1) skewY(0deg); opacity: 1; }
            }
            @keyframes bvFabricWave {
                0%, 100% { transform: scaleX(1) skewY(0deg); filter: drop-shadow(0 0 12px rgba(166, 255, 59, .62)); }
                50%      { transform: scaleX(.97) skewY(2.5deg); filter: drop-shadow(0 0 22px rgba(166, 255, 59, .92)); }
            }
            .bv-dust {
                position: absolute;
                bottom: 22px;
                left: 50%;
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #a6ff3b;
                box-shadow: 0 0 10px #a6ff3b;
                opacity: 0;
                pointer-events: none;
                z-index: 5;
            }
            .bv-flag-stage.planted .bv-dust.d1 { animation: bvDustL1 .65s ease-out .34s forwards; }
            .bv-flag-stage.planted .bv-dust.d2 { animation: bvDustL2 .7s ease-out .36s forwards; background: #ffffff; }
            .bv-flag-stage.planted .bv-dust.d3 { animation: bvDustR1 .65s ease-out .34s forwards; }
            .bv-flag-stage.planted .bv-dust.d4 { animation: bvDustR2 .7s ease-out .36s forwards; background: #a6ff3b; }
            @keyframes bvDustL1 { 0% { opacity: 1; transform: translate(-50%,0); } 100% { opacity: 0; transform: translate(-64px,-32px) scale(.2); } }
            @keyframes bvDustL2 { 0% { opacity: 1; transform: translate(-50%,0); } 100% { opacity: 0; transform: translate(-44px,-48px) scale(.2); } }
            @keyframes bvDustR1 { 0% { opacity: 1; transform: translate(-50%,0); } 100% { opacity: 0; transform: translate(60px,-34px) scale(.2); } }
            @keyframes bvDustR2 { 0% { opacity: 1; transform: translate(-50%,0); } 100% { opacity: 0; transform: translate(40px,-50px) scale(.2); } }

            .bv-flag-copy {
                opacity: 0;
                transform: translateY(10px);
                transition: opacity .45s ease, transform .45s ease;
            }
            .bv-flag-copy.visivel {
                opacity: 1;
                transform: translateY(0);
            }
            .bv-flag-title {
                margin: 0 0 6px;
                font-family: "Baloo 2", cursive;
                font-size: 32px;
                line-height: 1.08;
                font-weight: 800;
                color: #a6ff3b;
                text-shadow: 0 3px 0 rgba(3, 25, 35, .65);
            }
            .bv-flag-sub {
                margin: 0 0 22px;
                font-size: 15px;
                font-weight: 700;
                color: rgba(240, 253, 244, .92);
            }
            .bv-flag-acoes {
                display: flex;
                justify-content: center;
            }
            .bv-flag-desbloquear {
                width: 100%;
                padding: 14px 20px;
                border-radius: 18px;
                border: none;
                background: linear-gradient(135deg, #a6ff3b 0%, #6fdc43 100%);
                color: #031923;
                font-weight: 900;
                font-size: 16px;
                cursor: pointer;
                box-shadow: 0 5px 0 rgba(60, 153, 30, .5), 0 0 26px rgba(166, 255, 59, .4);
                transition: transform .15s ease, filter .15s ease;
            }
            .bv-flag-desbloquear:hover {
                filter: brightness(1.06);
            }
            .bv-flag-desbloquear:active {
                transform: translateY(2px) scale(.98);
            }

            html[data-tema="claro"] .bv-flag-card {
                background:
                    linear-gradient(170deg, #ffffff 0%, #eef7f5 100%) padding-box,
                    linear-gradient(135deg, #72d612, #4ea308) border-box;
                color: #072633;
                box-shadow:
                    0 24px 70px rgba(7, 38, 51, .28),
                    0 0 36px rgba(114, 214, 18, .24);
            }
            html[data-tema="claro"] .bv-flag-title {
                color: #5cb809;
                text-shadow: none;
            }
            html[data-tema="claro"] .bv-flag-sub {
                color: #10445a;
            }
        `;
    document.head.appendChild(style);
  }

  function limparFlagTimers() {
    estado.flagTimers.forEach((t) => clearTimeout(t));
    estado.flagTimers = [];
  }

  function fecharFlagModalImediato() {
    limparFlagTimers();
    estado.conclusaoPendente = false;
    estado.confettiParticles = [];
    if (estado.confettiRafId) {
      cancelAnimationFrame(estado.confettiRafId);
      estado.confettiRafId = null;
    }
    const conf = document.getElementById("bvFlagConfetti");
    if (conf) {
      const ctx = conf.getContext("2d");
      ctx?.clearRect(0, 0, conf.width, conf.height);
      conf.classList.remove("aberto");
    }
    const modal = document.getElementById("bvFlagModal");
    if (modal) {
      window.clearTimeout(modal._bvCloseTimer);
      modal.classList.remove("visivel", "aberto");
      modal.querySelector("#bvFlagStage")?.classList.remove("planted");
      modal.querySelector("#bvFlagCopy")?.classList.remove("visivel");
    }
  }

  function dispararConfetesFlag() {
    const cv = document.getElementById("bvFlagConfetti");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    cv.classList.add("aberto");

    const cores = ["#a6ff3b", "#6fdc43", "#10445a", "#ffffff", "#ffd43b"];
    const cx = cv.width / 2;
    const cy = cv.height / 2 - 24;

    for (let i = 0; i < 95; i++) {
      const ang = Math.random() * Math.PI * 2;
      const vel = 4 + Math.random() * 9;
      estado.confettiParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel - 3.2,
        size: 4 + Math.random() * 6.5,
        cor: cores[Math.floor(Math.random() * cores.length)],
        rot: Math.random() * 360,
        vRot: (Math.random() - 0.5) * 12,
        alpha: 1,
        decay: 0.009 + Math.random() * 0.008,
      });
    }

    const passo = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      estado.confettiParticles = estado.confettiParticles.filter(
        (p) => p.alpha > 0.02,
      );
      for (const p of estado.confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.2;
        p.vx *= 0.985;
        p.rot += p.vRot;
        p.alpha -= p.decay;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.cor;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (estado.confettiParticles.length) {
        estado.confettiRafId = requestAnimationFrame(passo);
      } else {
        estado.confettiRafId = null;
        cv.classList.remove("aberto");
      }
    };
    if (!estado.confettiRafId)
      estado.confettiRafId = requestAnimationFrame(passo);
  }

  function tocarAnimacaoFlag(modal) {
    limparFlagTimers();
    const stage = modal.querySelector("#bvFlagStage");
    const copy = modal.querySelector("#bvFlagCopy");
    stage.classList.remove("planted");
    copy.classList.remove("visivel");
    void stage.offsetWidth;
    stage.classList.add("planted");

    estado.flagTimers.push(setTimeout(dispararConfetesFlag, 340));
    estado.flagTimers.push(
      setTimeout(() => copy.classList.add("visivel"), 480),
    );
  }

  function criarEstrelaSvg(classe) {
    return `
      <svg class="bv-star-spark ${classe}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2L12 1.5Z"
              fill="#a6ff3b"/>
        <circle cx="12" cy="12" r="2.1" fill="#ffffff"/>
      </svg>
    `;
  }

  function abrirPopupParabensEDesbloquear() {
    if (estado.conclusaoPendente) return;
    estado.conclusaoPendente = true;
    garantirEstilosFlagPlant();

    let conf = document.getElementById("bvFlagConfetti");
    if (!conf) {
      conf = document.createElement("canvas");
      conf.id = "bvFlagConfetti";
      document.body.appendChild(conf);
    }

    let modal = document.getElementById("bvFlagModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "bvFlagModal";
      modal.innerHTML = `
                <div class="bv-flag-card" role="dialog" aria-modal="true" aria-labelledby="bvFlagTitulo">
                    <div class="bv-flag-top-line"></div>
                    <div id="bvFlagStage" class="bv-flag-stage">
                        <div class="bv-stage-glow"></div>
                        ${criarEstrelaSvg("s1")}
                        ${criarEstrelaSvg("s2")}
                        ${criarEstrelaSvg("s3")}
                        ${criarEstrelaSvg("s4")}
                        ${criarEstrelaSvg("s5")}
                        ${criarEstrelaSvg("s6")}
                        <div class="bv-shockwave sw1"></div>
                        <div class="bv-shockwave sw2"></div>
                        <span class="bv-dust d1"></span><span class="bv-dust d2"></span>
                        <span class="bv-dust d3"></span><span class="bv-dust d4"></span>
                        <div class="bv-flag-assembly">
                            <svg width="124" height="168" viewBox="0 0 124 168" fill="none">
                                <defs>
                                    <linearGradient id="bvPoleGrad" x1="0" y1="0" x2="1" y2="0">
                                        <stop offset="0%" stop-color="#a6ff3b"/>
                                        <stop offset="50%" stop-color="#ffffff"/>
                                        <stop offset="100%" stop-color="#10445a"/>
                                    </linearGradient>
                                    <linearGradient id="bvFlagGrad" x1="24" y1="18" x2="114" y2="74" gradientUnits="userSpaceOnUse">
                                        <stop offset="0%" stop-color="#6fdc43"/>
                                        <stop offset="60%" stop-color="#a6ff3b"/>
                                        <stop offset="100%" stop-color="#e8ffe0"/>
                                    </linearGradient>
                                </defs>
                                <g class="bv-flag-fabric">
                                    <path d="M24 20 C44 12, 62 28, 86 20 C96 17, 106 18, 114 22 L101 46 L114 70 C103 74, 88 73, 76 68 C56 60, 42 74, 24 68 Z"
                                          fill="url(#bvFlagGrad)" stroke="#e8ffe0" stroke-width="2" stroke-linejoin="round"/>
                                    <g transform="translate(65, 45) scale(0.76)">
                                      <path d="M0 -13.5 C-6.8 -13.5 -12 -8.4 -12 -2.1 C-12 6.3 0 17.5 0 17.5 C0 17.5 12 6.3 12 -2.1 C12 -8.4 6.8 -13.5 0 -13.5 Z"
                                            fill="#031923" fill-opacity="0.88"/>
                                      <circle cx="0" cy="-2.4" r="4.1" fill="#a6ff3b"/>
                                    </g>
                                </g>
                                <rect x="20" y="16" width="7" height="152" rx="3.5" fill="url(#bvPoleGrad)"/>
                                <circle cx="23.5" cy="14" r="7.2" fill="#a6ff3b" stroke="#ffffff" stroke-width="1.6"/>
                            </svg>
                        </div>
                        <div class="bv-ground-mound"></div>
                    </div>
                    <div id="bvFlagCopy" class="bv-flag-copy">
                        <h3 id="bvFlagTitulo" class="bv-flag-title">Parabéns!</h3>
                        <p id="bvFlagSub" class="bv-flag-sub">Desafio concluído. Pronto para ver as informações do local.</p>
                        <div class="bv-flag-acoes">
                            <button type="button" id="bvFlagDesbloquear" class="bv-flag-desbloquear">Desbloquear</button>
                        </div>
                    </div>
                </div>
            `;
      document.body.appendChild(modal);
    }

    const nomeLocal = estado.local?.nome || "Novo Local";
    const callbackConcluir = estado.onConcluir;

    modal.querySelector("#bvFlagTitulo").textContent = nomeLocal;
    modal.querySelector("#bvFlagSub").textContent =
      "Desafio concluído! Toque em Desbloquear para abrir as informações.";

    modal.querySelector("#bvFlagDesbloquear").onclick = () => {
      limparFlagTimers();
      modal.classList.remove("visivel");
      window.clearTimeout(modal._bvCloseTimer);
      modal._bvCloseTimer = window.setTimeout(() => {
        modal.classList.remove("aberto");
        estado.conclusaoPendente = false;
        callbackConcluir?.();
      }, 260);
    };

    window.clearTimeout(modal._bvCloseTimer);
    modal.classList.add("aberto");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => modal.classList.add("visivel")),
    );
    estado.flagTimers.push(setTimeout(() => tocarAnimacaoFlag(modal), 130));
  }

  function fecharPuzzleModalSuave() {
    const modal = document.getElementById("puzzleModal");
    if (!modal) return;
    if (estado.fechandoModal) return;

    estado.fechandoModal = true;
    modal.classList.remove("ocultar-conteudo");
    modal.classList.add("fechando");
    window.clearTimeout(modal._bvCloseTimer);
    modal._bvCloseTimer = window.setTimeout(() => {
      modal.classList.remove("aberto", "fechando", "ocultar-conteudo");
      modal.setAttribute("aria-hidden", "true");
      removerParticulasPuzzle();
      estado.fechandoModal = false;
    }, 280);
  }

  function fecharSeletorSuave(el, depois) {
    if (!el) {
      depois?.();
      return;
    }
    el.classList.remove("visivel");
    window.clearTimeout(el._bvTimer);
    el._bvTimer = window.setTimeout(() => {
      el.classList.remove("aberto");
      depois?.();
    }, 250);
  }

  function aplicarCapaComFallback(imgEl, candidatos) {
    let idx = 0;
    const tentar = () => {
      if (idx >= candidatos.length) return;
      const atual = candidatos[idx++];
      imgEl.onerror = tentar;
      imgEl.src = atual;
    };
    tentar();
  }

  function abrirSeletor(payload) {
    garantirEstilosSeletor();

    const modal = document.getElementById("puzzleModal");
    if (modal) {
      window.clearTimeout(modal._bvCloseTimer);
      estado.fechandoModal = false;
      modal.classList.add("aberto", "ocultar-conteudo");
      modal.classList.remove("fechando");
      modal.setAttribute("aria-hidden", "false");
      garantirParticulasPuzzle();
    }
    limparCanvasPuzzle();

    let el = document.getElementById("bvSeletorPuzzle");
    if (!el) {
      el = document.createElement("div");
      el.id = "bvSeletorPuzzle";
      el.innerHTML = `
                <div class="bv-seletor-card" role="dialog" aria-modal="true" aria-labelledby="bvSeletorTitulo">
                    <h3 id="bvSeletorTitulo">Escolha o desafio</h3>
                    <p id="bvSeletorSub">Complete um dos dois jogos para desbloquear o local.</p>
                    <div class="bv-seletor-opcoes">
                        <button type="button" class="bv-seletor-card-btn" data-modo="jigsaw">
                            <img id="bvCapaJigsaw" alt="Quebra-cabeça">
                            <span class="bv-seletor-badge">Quebra-cabeça</span>
                        </button>
                        <button type="button" class="bv-seletor-card-btn" data-modo="caminho">
                            <img id="bvCapaCaminho" alt="Caminho de peças">
                            <span class="bv-seletor-badge">Caminho de peças</span>
                        </button>
                    </div>
                    <button type="button" class="bv-seletor-fechar" id="bvSeletorFechar">Cancelar</button>
                </div>
            `;
      document.body.appendChild(el);
    }

    aplicarCapaComFallback(el.querySelector("#bvCapaJigsaw"), [
      "assets/puzzlescapa/puzzle1.webp",
      "assets/puzzlescapa/puzzle1.wepb",
    ]);
    aplicarCapaComFallback(el.querySelector("#bvCapaCaminho"), [
      "assets/puzzlescapa/puzzle2.webp",
      "assets/puzzlescapa/puzzle2.wepb",
    ]);

    el.querySelector("#bvSeletorTitulo").textContent =
      payload.local?.nome || "Desbloquear";
    window.clearTimeout(el._bvTimer);
    el.classList.add("aberto");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.classList.add("visivel");
      });
    });

    const cancelar = () => {
      estado.modo = null;
      limparEventos();
      fecharSeletorSuave(el, () => {
        fecharPuzzleModalSuave();
      });
    };

    el.querySelector("#bvSeletorFechar").onclick = cancelar;
    el.onclick = (e) => {
      if (e.target === el) cancelar();
    };

    el.querySelectorAll("[data-modo]").forEach((btn) => {
      btn.onclick = () => {
        const modoEscolhido = btn.dataset.modo;
        estado.modo = modoEscolhido;
        estado.concluido = false;

        fecharSeletorSuave(el, () => {
          if (modal) {
            modal.classList.remove("ocultar-conteudo");
            garantirParticulasPuzzle();
          }
          if (modoEscolhido === "caminho") {
            iniciarCaminho();
          } else {
            const src = payload.local?.imagens?.principal;
            if (!src) {
              estado.onStatus?.(
                "Imagem principal do local não encontrada.",
                false,
              );
              return;
            }
            carregarImagemCenterCrop(src, () => {
              estado.N = Number(payload.local?.gradePuzzle) || 4;
              montarJigsaw();
            });
          }
        });
      };
    });
  }

  /* =========================================================
       MODO 1: QUEBRA-CABEÇA
    ========================================================= */
  function carregarImagemCenterCrop(src, done) {
    estado.onStatus?.("Carregando imagem do local...", false);
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      if (estado.modo !== "jigsaw") return;
      const c = document.createElement("canvas");
      c.width = c.height = 800;
      const m = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(
        img,
        (img.width - m) / 2,
        (img.height - m) / 2,
        m,
        m,
        0,
        0,
        800,
        800,
      );
      estado.img = c;
      done();
    };

    img.onerror = () => {
      if (estado.modo !== "jigsaw") return;
      estado.onStatus?.("Falha ao carregar a imagem do local.", false);
    };
    img.src = src;
  }

  function borda(path, x1, y1, x2, y2, s, inverte) {
    if (!s) {
      path.lineTo(inverte ? x1 : x2, inverte ? y1 : y2);
      return;
    }
    const ex = x2 - x1;
    const ey = y2 - y1;
    const nx = ey ? 1 : 0;
    const ny = ex ? 1 : 0;
    const L = Math.hypot(ex, ey);
    let pts = CURVA.map(([t, n]) => [
      x1 + ex * t + nx * n * L * s,
      y1 + ey * t + ny * n * L * s,
    ]);
    if (inverte) pts.reverse();
    for (let i = 1; i < 13; i += 3) {
      path.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]);
    }
  }

  function contorno(r, c) {
    const { S, arestasH, arestasV } = estado;
    const p = new Path2D();
    p.moveTo(0, 0);
    borda(p, 0, 0, S, 0, arestasH[r][c], false);
    borda(p, S, 0, S, S, arestasV[r][c + 1], false);
    borda(p, 0, S, S, S, arestasH[r + 1][c], true);
    borda(p, 0, 0, 0, S, arestasV[r][c], true);
    p.closePath();
    return p;
  }

  function sprite(pc) {
    const { S, T, DPR, N, img } = estado;
    const s = document.createElement("canvas");
    const lado = S + 2 * T;
    s.width = s.height = Math.max(1, Math.ceil(lado * DPR));

    const g = s.getContext("2d");
    g.scale(DPR, DPR);
    g.translate(T, T);
    g.save();
    g.clip(pc.path);
    g.drawImage(img, -pc.c * S, -pc.r * S, S * N, S * N);

    g.lineWidth = 4;
    g.translate(1.5, 1.5);
    g.strokeStyle = "#ffffffaa";
    g.stroke(pc.path);

    g.translate(-3, -3);
    g.strokeStyle = "#00000066";
    g.stroke(pc.path);
    g.restore();

    g.lineWidth = 1;
    g.strokeStyle = "#0009";
    g.stroke(pc.path);
    return s;
  }

  function obterCaixaBandeja(lado, vertical) {
    const { W, H, bx, by, T } = estado;
    if (vertical) {
      const boxX = bx + lado * 0.08;
      const boxW = lado * 0.84;
      const boxY = by + lado + 18;
      const boxH = Math.max(96, H - boxY - 8);
      return { boxX, boxY, boxW, boxH };
    }
    const boxX = bx + lado + T * 1.2;
    const boxY = 16;
    const boxW = Math.max(120, W - boxX - 16);
    const boxH = Math.max(120, H - 32);
    return { boxX, boxY, boxW, boxH };
  }

  function medirJigsaw() {
    const cv = estado.canvas;
    const r = cv.getBoundingClientRect();
    estado.W = Math.max(240, r.width || 320);
    estado.H = Math.max(280, r.height || 520);
    estado.DPR = Math.min(devicePixelRatio || 1, 2);

    cv.width = Math.round(estado.W * estado.DPR);
    cv.height = Math.round(estado.H * estado.DPR);

    const vertical = estado.H >= estado.W * 0.9;
    const margemTopo = vertical ? 34 : 16;
    const alturaBandeja = vertical ? Math.max(118, estado.H * 0.22) : 0;
    const lado = vertical
      ? Math.min(estado.W * 0.92, estado.H - margemTopo - alturaBandeja - 24)
      : Math.min(estado.H * 0.86, estado.W * 0.54);

    estado.S = lado / estado.N;
    estado.T = estado.S * 0.3;
    estado.bx = vertical
      ? (estado.W - lado) / 2
      : Math.max(estado.T, estado.W * 0.03);
    estado.by = vertical ? margemTopo : (estado.H - lado) / 2;
    return vertical;
  }

  function reposicionarEncaixadas() {
    const { bx, by, S, pecas } = estado;
    pecas.forEach((p) => {
      if (!p.ok) return;
      p.x = bx + p.c * S;
      p.y = by + p.r * S;
      p.escala = 1;
    });
  }

  function espalharJigsaw(intensidade = 1) {
    const { S, T, W, H, bx, by, N, pecas } = estado;
    const lado = S * N;
    const vertical = H >= W * 0.9;
    const { boxX, boxY, boxW, boxH } = obterCaixaBandeja(lado, vertical);

    const sMini = S * ESCALA_BANDEJA;
    const tMini = T * ESCALA_BANDEJA;

    const soltas = pecas.filter((p) => !p.ok).sort(() => Math.random() - 0.5);
    const cols = Math.max(2, Math.min(5, soltas.length || 1));
    const rows = Math.max(1, Math.ceil(soltas.length / cols));

    soltas.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const passoX = cols > 1 ? (boxW - sMini - tMini) / (cols - 1) : 0;
      const passoY =
        rows > 1
          ? Math.min(sMini * 0.58, (boxH - sMini - tMini) / (rows - 1))
          : 0;
      const jitterX =
        (Math.random() - 0.5) * Math.min(20 * intensidade, sMini * 0.26);
      const jitterY =
        (Math.random() - 0.5) * Math.min(14 * intensidade, sMini * 0.2);

      const x = lim(
        boxX + tMini * 0.5 + col * passoX + jitterX,
        boxX + 8,
        Math.max(boxX + 8, boxX + boxW - sMini - 8),
      );
      const y = lim(
        boxY + tMini * 0.5 + row * passoY + jitterY,
        boxY + 8,
        Math.max(boxY + 8, boxY + boxH - sMini - 8),
      );

      p.escala = ESCALA_BANDEJA;
      p.x = x;
      p.y = y;
      p.voltaX = x;
      p.voltaY = y;
      p.escalaVolta = ESCALA_BANDEJA;
      p.rotAnim = (Math.random() - 0.5) * 0.16 * intensidade;
    });
  }

  function animarEmbaralharJigsaw() {
    if (estado.rafId) {
      cancelAnimationFrame(estado.rafId);
      estado.rafId = null;
    }
    const inicio = performance.now();
    const duracao = 340;
    estado.efeitoEmbaralhar = { t: 0 };

    const step = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      estado.efeitoEmbaralhar = { t };
      pintarJigsaw();

      if (t < 1) {
        estado.rafId = requestAnimationFrame(step);
      } else {
        estado.efeitoEmbaralhar = null;
        estado.rafId = null;
        estado.pecas.forEach((p) => {
          p.rotAnim = 0;
        });
        pintarJigsaw();
      }
    };
    estado.rafId = requestAnimationFrame(step);
  }

  function embaralharJigsawSoltas() {
    if (!estado.pecas.length) return;
    estado.arr = null;
    medirJigsaw();
    estado.pecas.forEach((p) => {
      p.path = contorno(p.r, p.c);
      p.img = sprite(p);
    });
    reposicionarEncaixadas();
    espalharJigsaw(1.35);
    animarEmbaralharJigsaw();
    const feitas = estado.pecas.filter((q) => q.ok).length;
    estado.onStatus?.(
      `Peças soltas embaralhadas (${feitas}/${estado.pecas.length} encaixadas).`,
      false,
    );
  }

  function pintarJigsaw() {
    const {
      canvas,
      W,
      H,
      DPR,
      S,
      T,
      bx,
      by,
      N,
      img,
      pecas,
      arr,
      guia,
      efeitoEmbaralhar,
    } = estado;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const lado = S * N;
    const vertical = H >= W * 0.9;

    const { boxX, boxY, boxW, boxH } = obterCaixaBandeja(lado, vertical);
    const pulso = efeitoEmbaralhar ? Math.sin(efeitoEmbaralhar.t * Math.PI) : 0;
    ctx.save();
    ctx.fillStyle = "rgba(3, 25, 35, 0.56)";
    ctx.strokeStyle = pulso > 0.05 ? "#baff45" : "rgba(186, 255, 69, 0.48)";
    ctx.lineWidth = 1.6 + pulso * 1.4;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.fillRect(bx, by, lado, lado);

    if (guia && img) {
      ctx.globalAlpha = 0.22;
      ctx.drawImage(img, bx, by, lado, lado);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = "#baff45";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(bx, by, lado, lado);

    for (const p of pecas) {
      const esc = p.ok ? 1 : (p.escala ?? 1);
      const drawS = S * esc;
      const drawT = T * esc;

      ctx.save();
      if (!p.ok) {
        ctx.shadowColor = "rgba(0,0,0,.65)";
        ctx.shadowBlur = (p === arr ? 20 : 6) * DPR;
        ctx.shadowOffsetY = (p === arr ? 12 : 3) * DPR;

        if (pulso > 0 && p !== arr) {
          const cx = p.x + drawS / 2;
          const cy = p.y + drawS / 2;
          const sacudida =
            Math.sin(efeitoEmbaralhar.t * Math.PI * 5) * 5 * pulso;
          ctx.translate(cx + sacudida, cy);
          ctx.rotate((p.rotAnim || 0) * pulso);
          ctx.translate(-cx, -cy);
        }
      }
      ctx.drawImage(
        p.img,
        p.x - drawT,
        p.y - drawT,
        drawS + 2 * drawT,
        drawS + 2 * drawT,
      );
      ctx.restore();
    }
  }

  function bindEventosJigsaw() {
    limparEventos();
    const cv = estado.canvas;

    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };

    const onDown = (e) => {
      if (estado.modo !== "jigsaw" || estado.concluido || estado.arr) return;
      const [x, y] = pos(e);
      const ctx = cv.getContext("2d");

      for (let i = estado.pecas.length - 1; i >= 0; i--) {
        const p = estado.pecas[i];
        if (p.ok) continue;
        const escAnt = p.escala ?? ESCALA_BANDEJA;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (ctx.isPointInPath(p.path, (x - p.x) / escAnt, (y - p.y) / escAnt)) {
          const relX = (x - p.x) / escAnt;
          const relY = (y - p.y) / escAnt;

          p.voltaX = p.x;
          p.voltaY = p.y;
          p.escalaVolta = escAnt;
          p.escala = 1;

          estado.dx = relX;
          estado.dy = relY;
          p.x = lim(x - relX, -estado.S / 2, estado.W - estado.S / 2);
          p.y = lim(y - relY, -estado.S / 2, estado.H - estado.S / 2);
          estado.arr = p;

          estado.pecas.splice(i, 1);
          estado.pecas.push(p);
          cv.setPointerCapture?.(e.pointerId);
          break;
        }
      }
      pintarJigsaw();
    };

    const onMove = (e) => {
      if (estado.modo !== "jigsaw" || estado.concluido || !estado.arr) return;
      const [x, y] = pos(e);
      estado.arr.x = lim(x - estado.dx, -estado.S / 2, estado.W - estado.S / 2);
      estado.arr.y = lim(y - estado.dy, -estado.S / 2, estado.H - estado.S / 2);
      pintarJigsaw();
    };

    const onUp = () => {
      if (estado.modo !== "jigsaw" || !estado.arr) return;
      const p = estado.arr;
      const tx = estado.bx + p.c * estado.S;
      const ty = estado.by + p.r * estado.S;
      estado.arr = null;

      const encaixou = Math.hypot(p.x - tx, p.y - ty) < estado.S * 0.28;

      if (encaixou) {
        p.x = tx;
        p.y = ty;
        p.ok = true;
        p.escala = 1;
        estado.pecas.splice(estado.pecas.indexOf(p), 1);
        estado.pecas.unshift(p);
        if (navigator.vibrate) navigator.vibrate(25);

        if (!estado.concluido && estado.pecas.every((q) => q.ok)) {
          estado.concluido = true;
          pintarJigsaw();
          abrirPopupParabensEDesbloquear();
          return;
        }
      } else {
        p.x = p.voltaX ?? p.x;
        p.y = p.voltaY ?? p.y;
        p.escala = p.escalaVolta ?? ESCALA_BANDEJA;
        estado.pecas.splice(estado.pecas.indexOf(p), 1);
        const primeiroSolto = estado.pecas.findIndex((q) => !q.ok);
        if (primeiroSolto === -1) estado.pecas.push(p);
        else estado.pecas.splice(primeiroSolto, 0, p);
      }

      const feitas = estado.pecas.filter((q) => q.ok).length;
      estado.onStatus?.(
        encaixou
          ? `Peças encaixadas: ${feitas}/${estado.pecas.length}`
          : `Lugar errado — a peça voltou para a bandeja (${feitas}/${estado.pecas.length})`,
        false,
      );
      pintarJigsaw();
    };

    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointercancel", onUp);

    estado.unbind = () => {
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerup", onUp);
      cv.removeEventListener("pointercancel", onUp);
    };

    estado.ro = new ResizeObserver(() => {
      if (estado.modo !== "jigsaw" || !estado.pecas.length) return;
      estado.arr = null;
      medirJigsaw();
      estado.pecas.forEach((p) => {
        p.path = contorno(p.r, p.c);
        p.img = sprite(p);
      });
      reposicionarEncaixadas();
      espalharJigsaw();
      pintarJigsaw();
    });
    estado.ro.observe(cv.parentElement || cv);
  }

  function montarJigsaw() {
    const N = estado.N;
    medirJigsaw();

    const sinal = () => (Math.random() < 0.5 ? 1 : -1);
    estado.arestasH = [...Array(N + 1)].map((_, r) =>
      [...Array(N)].map(() => (r && r < N ? sinal() : 0)),
    );
    estado.arestasV = [...Array(N)].map((_, r) =>
      [...Array(N + 1)].map((__, c) => (c && c < N ? sinal() : 0)),
    );

    estado.pecas = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const p = {
          r,
          c,
          ok: false,
          escala: ESCALA_BANDEJA,
          voltaX: 0,
          voltaY: 0,
          escalaVolta: ESCALA_BANDEJA,
          rotAnim: 0,
        };
        p.path = contorno(r, c);
        p.img = sprite(p);
        estado.pecas.push(p);
      }
    }

    espalharJigsaw();
    bindEventosJigsaw();
    estado.onStatus?.(`Peças encaixadas: 0/${estado.pecas.length}`, false);
    pintarJigsaw();
  }

  /* =========================================================
       MODO 2: CAMINHO DE PEÇAS (5x5 + GOSMA + MASCOTE)
    ========================================================= */
  function criarSpriteSemFundoPreto(img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, w, h);
    const px = imageData.data;
    const total = w * h;
    const visitado = new Uint8Array(total);
    const fila = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const ehFundoPreto = (idx) => {
      const p = idx * 4;
      return px[p + 3] > 0 && Math.max(px[p], px[p + 1], px[p + 2]) <= 36;
    };

    const empurrar = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const idx = y * w + x;
      if (visitado[idx] || !ehFundoPreto(idx)) return;
      visitado[idx] = 1;
      fila[tail++] = idx;
    };

    for (let x = 0; x < w; x++) {
      empurrar(x, 0);
      empurrar(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      empurrar(0, y);
      empurrar(w - 1, y);
    }

    while (head < tail) {
      const idx = fila[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      px[idx * 4 + 3] = 0;

      if (x > 0) empurrar(x - 1, y);
      if (x < w - 1) empurrar(x + 1, y);
      if (y > 0) empurrar(x, y - 1);
      if (y < h - 1) empurrar(x, y + 1);
    }

    ctx.putImageData(imageData, 0, 0);
    return off;
  }

  function garantirMascote() {
    if (estado.spriteLimpo || estado.spriteCarregando) return;
    const fila = [
      estado.local?.spriteMascote,
      estado.local?.mascoteSprite,
      ...SPRITE_CANDIDATES,
    ].filter(Boolean);

    estado.spriteCarregando = true;
    const tentar = (idx) => {
      if (idx >= fila.length) {
        estado.spriteCarregando = false;
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        estado.spriteCarregando = false;
        estado.spriteLimpo = criarSpriteSemFundoPreto(img);
        if (estado.modo === "caminho") pintarCaminho();
      };
      img.onerror = () => tentar(idx + 1);
      img.src = fila[idx];
    };
    tentar(0);
  }

  function conexoesCaminho(cel) {
    const base = TIPOS_TRILHA[cel.tipo] || TIPOS_TRILHA.reto;
    return base.map((d) => (d + cel.rot) % 4);
  }

  function dirEntre(a, b) {
    if (b.r === a.r - 1) return 0;
    if (b.c === a.c + 1) return 1;
    if (b.r === a.r + 1) return 2;
    return 3;
  }

  function escolherExtremosPorSeed(N, rng) {
    const iniciosPadrao = [
      { r: 0, c: 0, dirEntrada: 3 },
      { r: 0, c: 1, dirEntrada: 0 },
    ];
    const inicio = iniciosPadrao[Math.floor(rng() * iniciosPadrao.length)];
    const fim = { r: N - 1, c: N - 1, dirSaida: 1 };
    return { inicio, fim };
  }

  function gerarCaminhoUnico(N, rng, inicio, fim) {
    const visitado = Array.from({ length: N }, () => Array(N).fill(false));
    const caminho = [];
    const minPassos = Math.max(8, N * 2 + 2);

    function dfs(r, c) {
      visitado[r][c] = true;
      caminho.push({ r, c });
      if (r === fim.r && c === fim.c && caminho.length >= minPassos)
        return true;

      const ord = [
        [0, 1],
        [1, 0],
        [-1, 0],
        [0, -1],
      ].sort(() => rng() - 0.5);
      for (const [dr, dc] of ord) {
        const nr = r + dr,
          nc = c + dc;
        if (nr < 0 || nr >= N || nc < 0 || nc >= N || visitado[nr][nc])
          continue;
        if (nr === fim.r && nc === fim.c && caminho.length < minPassos)
          continue;
        if (dfs(nr, nc)) return true;
      }
      visitado[r][c] = false;
      caminho.pop();
      return false;
    }

    if (!dfs(inicio.r, inicio.c)) {
      caminho.length = 0;
      caminho.push({ r: inicio.r, c: inicio.c });
      let r = inicio.r,
        c = inicio.c;
      while (r !== fim.r) {
        r += r < fim.r ? 1 : -1;
        caminho.push({ r, c });
      }
      while (c !== fim.c) {
        c += c < fim.c ? 1 : -1;
        caminho.push({ r, c });
      }
    }
    return caminho;
  }

  function montarGradeCaminho() {
    const N = GRID_CAMINHO;
    const chaveLocal = estado.local?.id ?? estado.local?.nome ?? "local";
    const rngLocal = criarRng(chaveLocal);
    const rng = criarRng(`${chaveLocal}#${estado.seedOffset}`);
    const { inicio, fim } = escolherExtremosPorSeed(N, rngLocal);
    estado.inicioCaminho = inicio;
    estado.fimCaminho = fim;

    const caminho = gerarCaminhoUnico(N, rng, inicio, fim);
    estado.caminhoSolucao = caminho;

    const mapaDirs = new Map();
    for (let i = 0; i < caminho.length; i++) {
      const atual = caminho[i];
      const dirs = new Set();
      if (i === 0) dirs.add(inicio.dirEntrada);
      if (i > 0) dirs.add(dirEntre(atual, caminho[i - 1]));
      if (i < caminho.length - 1) dirs.add(dirEntre(atual, caminho[i + 1]));
      if (i === caminho.length - 1) dirs.add(fim.dirSaida);
      mapaDirs.set(`${atual.r},${atual.c}`, dirs);
    }

    estado.gradeCaminho = Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (__, c) => {
        const ehInicio = r === inicio.r && c === inicio.c;
        const ehFim = r === fim.r && c === fim.c;
        const fixa = ehInicio || ehFim;
        const dirs = mapaDirs.get(`${r},${c}`);

        if (dirs) {
          const arr = Array.from(dirs);
          let tipo = "reto";
          if (arr.length >= 3) tipo = "t";
          else if (Math.abs(arr[0] - arr[1]) !== 2) tipo = "curva";

          const base = TIPOS_TRILHA[tipo];
          let rotCorreta = 0;
          for (let rot = 0; rot < 4; rot++) {
            const rotSet = new Set(base.map((d) => (d + rot) % 4));
            if (arr.every((d) => rotSet.has(d))) {
              rotCorreta = rot;
              break;
            }
          }
          const rotInicial = fixa
            ? rotCorreta
            : (rotCorreta + 1 + Math.floor(rng() * 3)) % 4;
          return { r, c, tipo, rot: rotInicial, rotVisual: rotInicial, fixa };
        }

        const tipo = rng() < 0.5 ? "reto" : "curva";
        const rot = Math.floor(rng() * 4);
        return { r, c, tipo, rot, rotVisual: rot, fixa: false };
      }),
    );
  }

  function avaliarConexaoCaminho() {
    const N = GRID_CAMINHO;
    const { inicio, fim } = {
      inicio: estado.inicioCaminho,
      fim: estado.fimCaminho,
    };
    const visitados = new Set();
    const fila = [];

    const celInicio = estado.gradeCaminho[inicio.r]?.[inicio.c];
    if (celInicio && conexoesCaminho(celInicio).includes(inicio.dirEntrada)) {
      fila.push([inicio.r, inicio.c]);
      visitados.add(`${inicio.r},${inicio.c}`);
    }

    while (fila.length) {
      const [r, c] = fila.shift();
      const conns = conexoesCaminho(estado.gradeCaminho[r][c]);
      for (const d of conns) {
        const [dr, dc, oposto] = DIR_DELTAS[d];
        const nr = r + dr,
          nc = c + dc;
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
        const chave = `${nr},${nc}`;
        if (visitados.has(chave)) continue;
        if (conexoesCaminho(estado.gradeCaminho[nr][nc]).includes(oposto)) {
          visitados.add(chave);
          fila.push([nr, nc]);
        }
      }
    }

    const destino = estado.gradeCaminho[fim.r]?.[fim.c];
    const completo =
      visitados.has(`${fim.r},${fim.c}`) &&
      !!destino &&
      conexoesCaminho(destino).includes(fim.dirSaida);
    return { visitados, completo };
  }

  function metricasCaminho() {
    const rect = estado.canvas.getBoundingClientRect();
    const W = Math.max(260, rect.width || 360);
    const H = Math.max(260, rect.height || 360);
    const DPR = Math.min(devicePixelRatio || 1, 2);
    const cel = Math.min(W - 18, H - 18) / GRID_CAMINHO;
    const ox = (W - cel * GRID_CAMINHO) / 2;
    const oy = (H - cel * GRID_CAMINHO) / 2;
    return { W, H, DPR, cel, ox, oy };
  }

  function desenharBlocoChao(ctx, x, y, cel, ativa, anim, fixa) {
    const pad = 3;
    const bx = x + pad,
      by = y + pad;
    const bw = cel - pad * 2,
      bh = cel - pad * 2;
    let sx = 1,
      sy = 1;
    if (anim) {
      const onda = Math.sin(anim.t * Math.PI);
      sx = 1 + onda * 0.14 * (anim.t < 0.5 ? 1 : -0.65);
      sy = 1 - onda * 0.12 * (anim.t < 0.5 ? 1 : -0.65);
    }

    ctx.save();
    ctx.translate(x + cel / 2, y + cel / 2);
    ctx.scale(sx, sy);
    ctx.translate(-(x + cel / 2), -(y + cel / 2));

    const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
    if (ativa) {
      grad.addColorStop(0, "#3b6e35");
      grad.addColorStop(1, "#214424");
    } else {
      grad.addColorStop(0, "#10445a");
      grad.addColorStop(1, "#062c3d");
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 11);
    ctx.fill();
    ctx.strokeStyle = ativa ? "#9dff4d" : fixa ? "#6fdc43" : "#1b5e7a";
    ctx.lineWidth = ativa ? 2.2 : fixa ? 2.0 : 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function desenharTrilha(ctx, cel, conns, ativa) {
    const half = cel / 2;
    const esp = Math.max(8, cel * 0.22);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = ativa ? "#18331a" : "#031923";
    ctx.lineWidth = esp + 6;
    for (const d of conns) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      if (d === 0) ctx.lineTo(0, -half);
      if (d === 1) ctx.lineTo(half, 0);
      if (d === 2) ctx.lineTo(0, half);
      if (d === 3) ctx.lineTo(-half, 0);
      ctx.stroke();
    }

    ctx.strokeStyle = ativa ? "#baff45" : "#4d8ca3";
    ctx.lineWidth = esp;
    for (const d of conns) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      if (d === 0) ctx.lineTo(0, -half);
      if (d === 1) ctx.lineTo(half, 0);
      if (d === 2) ctx.lineTo(0, half);
      if (d === 3) ctx.lineTo(-half, 0);
      ctx.stroke();
    }

    ctx.fillStyle = ativa ? "#eaff9c" : "#c7dddd";
    ctx.beginPath();
    ctx.arc(0, 0, esp * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  function desenharMarcadorBorda(ctx, ox, oy, cel, r, c, dir, cor) {
    const cx = ox + (c + 0.5) * cel;
    const cy = oy + (r + 0.5) * cel;
    const half = cel / 2;
    const x =
      dir === 3 ? ox + c * cel + 4 : dir === 1 ? ox + (c + 1) * cel - 4 : cx;
    const y =
      dir === 0 ? oy + r * cel + 4 : dir === 2 ? oy + (r + 1) * cel - 4 : cy;

    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.arc(x, y, Math.min(7, half * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  function desenharMascote(ctx, cel) {
    if (!estado.spriteLimpo) return;
    const sw = estado.spriteLimpo.width / SPRITE_COLS;
    const sh = estado.spriteLimpo.height / SPRITE_ROWS;
    const idx = estado.frameAtual % SPRITE_FRAMES;
    const col = idx % SPRITE_COLS;
    const row = Math.floor(idx / SPRITE_COLS);
    const tam = cel * 0.86;

    ctx.save();
    ctx.translate(estado.mascotePos.x, estado.mascotePos.y);
    if (estado.mascotePos.flipX) ctx.scale(-1, 1);
    ctx.drawImage(
      estado.spriteLimpo,
      col * sw,
      row * sh,
      sw,
      sh,
      -tam / 2,
      -tam / 2,
      tam,
      tam,
    );
    ctx.restore();
  }

  function pintarCaminho() {
    const cv = estado.canvas;
    if (!cv || !estado.gradeCaminho.length) return;
    const { W, H, DPR, cel, ox, oy } = metricasCaminho();
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);

    const ctx = cv.getContext("2d");
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const { visitados } = avaliarConexaoCaminho();
    for (let r = 0; r < GRID_CAMINHO; r++) {
      for (let c = 0; c < GRID_CAMINHO; c++) {
        const celObj = estado.gradeCaminho[r][c];
        const x = ox + c * cel,
          y = oy + r * cel;
        const ativa = visitados.has(`${r},${c}`);
        const anim = estado.animacoesCelula.get(`${r},${c}`);

        desenharBlocoChao(ctx, x, y, cel, ativa, anim, celObj.fixa);

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, cel - 6, cel - 6, 10);
        ctx.clip();
        ctx.translate(x + cel / 2, y + cel / 2);
        ctx.rotate((celObj.rotVisual * Math.PI) / 2);
        desenharTrilha(
          ctx,
          cel,
          TIPOS_TRILHA[celObj.tipo] || TIPOS_TRILHA.reto,
          ativa,
        );
        ctx.restore();
      }
    }

    desenharMarcadorBorda(
      ctx,
      ox,
      oy,
      cel,
      estado.inicioCaminho.r,
      estado.inicioCaminho.c,
      estado.inicioCaminho.dirEntrada,
      "#baff45",
    );
    desenharMarcadorBorda(
      ctx,
      ox,
      oy,
      cel,
      estado.fimCaminho.r,
      estado.fimCaminho.c,
      estado.fimCaminho.dirSaida,
      "#ffd43b",
    );

    if (!estado.animandoMascote) {
      const p0 = estado.caminhoSolucao[0] || {
        r: estado.inicioCaminho.r,
        c: estado.inicioCaminho.c,
      };
      estado.mascotePos.x = ox + (p0.c + 0.5) * cel;
      estado.mascotePos.y = oy + (p0.r + 0.5) * cel;
    }
    desenharMascote(ctx, cel);
  }

  function animarCaminhadaMascote() {
    estado.animandoMascote = true;
    const passos = estado.caminhoSolucao;
    let idxPasso = 0,
      tPasso = 0;
    const duracaoPasso = 0.24;

    const tick = (agora) => {
      if (!estado.ultimoTempo) estado.ultimoTempo = agora;
      const dt = Math.min(0.05, (agora - estado.ultimoTempo) / 1000);
      estado.ultimoTempo = agora;

      estado.acumuladorFrame += dt;
      if (estado.acumuladorFrame >= 1 / 11) {
        estado.acumuladorFrame = 0;
        estado.frameAtual = (estado.frameAtual + 1) % SPRITE_FRAMES;
      }

      const { cel, ox, oy } = metricasCaminho();
      const atual = passos[idxPasso];
      const prox = passos[Math.min(idxPasso + 1, passos.length - 1)];
      const x1 = ox + (atual.c + 0.5) * cel,
        y1 = oy + (atual.r + 0.5) * cel;
      const x2 = ox + (prox.c + 0.5) * cel,
        y2 = oy + (prox.r + 0.5) * cel;

      if (Math.abs(x2 - x1) > 1) estado.mascotePos.flipX = x2 < x1;

      tPasso += dt / duracaoPasso;
      const ease = Math.min(1, tPasso);
      estado.mascotePos.x = x1 + (x2 - x1) * ease;
      estado.mascotePos.y = y1 + (y2 - y1) * ease;
      pintarCaminho();

      if (tPasso >= 1) {
        tPasso = 0;
        idxPasso++;
        if (idxPasso >= passos.length - 1) {
          estado.animandoMascote = false;
          estado.concluido = true;
          estado.onStatus?.(
            "Trilha concluída! Mascote chegou ao destino.",
            true,
          );
          abrirPopupParabensEDesbloquear();
          return;
        }
      }
      estado.rafId = requestAnimationFrame(tick);
    };

    estado.ultimoTempo = 0;
    estado.rafId = requestAnimationFrame(tick);
  }

  function animarGosma(r, c, rotAnt, rotNovo) {
    const key = `${r},${c}`;
    const inicio = performance.now();
    const duracao = 190;

    const step = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const ease = 1 - Math.pow(1 - t, 3);
      estado.gradeCaminho[r][c].rotVisual = rotAnt + (rotNovo - rotAnt) * ease;
      estado.animacoesCelula.set(key, { t });
      pintarCaminho();

      if (t < 1) requestAnimationFrame(step);
      else {
        estado.gradeCaminho[r][c].rotVisual = rotNovo;
        estado.animacoesCelula.delete(key);
        pintarCaminho();
      }
    };
    requestAnimationFrame(step);
  }

  function iniciarCaminho() {
    limparEventos();
    garantirMascote();
    montarGradeCaminho();

    const cv = estado.canvas;
    const onClick = (e) => {
      if (
        estado.modo !== "caminho" ||
        estado.concluido ||
        estado.animandoMascote
      )
        return;
      const rect = cv.getBoundingClientRect();
      const { cel, ox, oy } = metricasCaminho();
      const c = Math.floor((e.clientX - rect.left - ox) / cel);
      const r = Math.floor((e.clientY - rect.top - oy) / cel);
      if (r < 0 || r >= GRID_CAMINHO || c < 0 || c >= GRID_CAMINHO) return;

      const celObj = estado.gradeCaminho[r][c];
      if (celObj.fixa) return;

      const rotAnt = celObj.rot;
      const rotNovo = rotAnt + 1;
      celObj.rot = rotNovo % 4;

      if (navigator.vibrate) navigator.vibrate(14);
      animarGosma(r, c, rotAnt, rotNovo);

      if (avaliarConexaoCaminho().completo) {
        estado.onStatus?.("Caminho conectado! Guiando o mascote...", true);
        animarCaminhadaMascote();
      }
    };

    cv.addEventListener("click", onClick);
    estado.unbind = () => cv.removeEventListener("click", onClick);

    estado.ro = new ResizeObserver(() => {
      if (estado.modo === "caminho") pintarCaminho();
    });
    estado.ro.observe(cv.parentElement || cv);

    estado.onStatus?.(
      "Gire as peças até o caminho ficar verde e chegar ao destino.",
      false,
    );
    pintarCaminho();
  }

  /* =========================================================
       CONTROLE GERAL
    ========================================================= */
  function limparEventos() {
    estado.unbind?.();
    estado.unbind = null;
    estado.ro?.disconnect();
    estado.ro = null;
    if (estado.rafId) {
      cancelAnimationFrame(estado.rafId);
      estado.rafId = null;
    }
    estado.efeitoEmbaralhar = null;
  }

  window.BVenturePuzzles = {
    iniciar(payload) {
      fecharFlagModalImediato();
      limparEventos();
      estado.local = payload.local || {};
      estado.canvas = payload.canvas;
      estado.onStatus = payload.onStatus;
      estado.onConcluir = payload.onConcluir;
      estado.modo = null;
      estado.concluido = false;
      estado.seedOffset = 0;
      estado.animandoMascote = false;
      estado.arr = null;
      estado.pecas = [];
      estado.gradeCaminho = [];
      abrirSeletor(payload);
    },
    embaralhar() {
      if (
        estado.concluido ||
        estado.animandoMascote ||
        estado.conclusaoPendente
      )
        return;
      if (estado.modo === "caminho") {
        estado.seedOffset += 1;
        iniciarCaminho();
      } else if (estado.modo === "jigsaw" && estado.pecas.length) {
        embaralharJigsawSoltas();
      }
    },
    alternarGuia() {
      estado.guia = !estado.guia;
      if (estado.modo === "jigsaw") pintarJigsaw();
      return estado.guia;
    },
    fecharSuave() {
      const el = document.getElementById("bvSeletorPuzzle");
      fecharFlagModalImediato();
      limparEventos();
      estado.modo = null;
      estado.concluido = false;
      estado.animandoMascote = false;
      estado.pecas = [];
      estado.gradeCaminho = [];
      estado.arr = null;
      limparCanvasPuzzle();
      fecharSeletorSuave(el, () => fecharPuzzleModalSuave());
    },
    limpar() {
      const el = document.getElementById("bvSeletorPuzzle");
      if (el) {
        el.classList.remove("visivel", "aberto");
      }
      fecharFlagModalImediato();
      limparEventos();
      removerParticulasPuzzle();
      estado.modo = null;
      estado.concluido = false;
      estado.animandoMascote = false;
      estado.pecas = [];
      estado.gradeCaminho = [];
      estado.arr = null;
      limparCanvasPuzzle();
      fecharPuzzleModalSuave();
    },
  };
})();
