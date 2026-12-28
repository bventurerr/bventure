/* =========================================================
   BVENTURE — SELETOR E PUZZLES UNIFICADOS (js/puzzles.js)
   1. Quebra-cabeça (center-crop 800x800 + Bézier + retorno)
   2. Caminho de peças (5x5 + clip interno + gosma + mascote)
========================================================= */
(() => {
    const CURVA = [
        [0, 0], [.2, 0], [.46, -.03], [.40, .08], [.28, .21], [.36, .26],
        [.5, .26], [.64, .26], [.72, .21], [.6, .08], [.54, -.03], [.8, 0], [1, 0]
    ];

    const ESCALA_BANDEJA = 0.62;
    const GRID_CAMINHO = 5;
    const SPRITE_COLS = 4;
    const SPRITE_ROWS = 2;
    const SPRITE_FRAMES = SPRITE_COLS * SPRITE_ROWS;
    const SPRITE_CANDIDATES = [
        "imagens-webp/mascotepuzzle.webp",
        "imagens-wepb/mascotepuzzle.webp",
        "mascotepuzzle.webp"
    ];

    // 0 = cima, 1 = direita, 2 = baixo, 3 = esquerda
    const DIR_DELTAS = [
        [-1, 0, 2],
        [0, 1, 3],
        [1, 0, 0],
        [0, -1, 1]
    ];

    const TIPOS_TRILHA = {
        reto:  [0, 2],
        curva: [0, 1],
        t:     [0, 1, 2]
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
        W: 0, H: 0, DPR: 1, S: 0, T: 0, bx: 0, by: 0,
        arr: null, dx: 0, dy: 0,
        arestasH: [], arestasV: [],
        guia: true,

        // Caminho de peças (5x5)
        gradeCaminho: [],
        caminhoSolucao: [],
        animacoesCelula: new Map(),
        animandoMascote: false,
        spriteLimpo: null,
        spriteCarregando: false,
        frameAtual: 0,
        acumuladorFrame: 0,
        mascotePos: { x: 0, y: 0, flipX: false },
        rafId: null,
        ultimoTempo: 0,

        // Limpeza
        unbind: null,
        ro: null
    };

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
       SELETOR NO TEMA BVENTURE
    ========================================================= */
    function garantirEstilosSeletor() {
        if (document.getElementById("bvSeletorPuzzleStyle")) return;

        const style = document.createElement("style");
        style.id = "bvSeletorPuzzleStyle";
        style.textContent = `
            #bvSeletorPuzzle {
                position: fixed;
                inset: 0;
                z-index: 99990;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 18px;
                background: rgba(3, 29, 44, .82);
                font-family: "Nunito", system-ui, sans-serif;
            }
            #bvSeletorPuzzle.aberto {
                display: flex;
            }
            .bv-seletor-card {
                width: 100%;
                max-width: 400px;
                border-radius: 22px;
                padding: 20px;
                color: #fff;
                border: 2px solid transparent;
                background:
                    linear-gradient(145deg, var(--azul-petroleo-escuro, #062c3d), var(--azul-quase-preto, #031923)) padding-box,
                    linear-gradient(135deg, var(--verde-limao, #baff45), var(--verde, #6fdc43)) border-box;
                box-shadow: 0 8px 0 rgba(111, 220, 67, 0.28), 0 18px 45px rgba(0, 0, 0, .45);
            }
            .bv-seletor-card h3 {
                margin: 0 0 4px;
                font-family: "Baloo 2", cursive;
                font-size: 23px;
                line-height: 1.15;
                color: var(--verde-limao, #baff45);
            }
            .bv-seletor-card p {
                margin: 0 0 14px;
                font-size: 14px;
                opacity: .92;
            }
            .bv-seletor-opcoes {
                display: grid;
                gap: 10px;
            }
            .bv-seletor-btn {
                width: 100%;
                text-align: left;
                padding: 14px 16px;
                border-radius: 16px;
                border: 1px solid rgba(255, 255, 255, 0.45);
                cursor: pointer;
                background: linear-gradient(90deg, var(--verde-limao, #baff45), var(--verde, #6fdc43));
                color: var(--azul-quase-preto, #031923);
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-weight: 900;
                font-size: 15px;
                box-shadow: 0 5px 0 rgba(111, 220, 67, 0.38);
                transition: transform .12s ease, filter .15s ease;
            }
            .bv-seletor-btn:hover {
                filter: brightness(1.05);
            }
            .bv-seletor-btn:active {
                transform: translateY(2px) scale(.98);
            }
            .bv-seletor-btn span small {
                display: block;
                font-weight: 700;
                opacity: .85;
                font-size: 12px;
                margin-top: 2px;
                color: var(--azul-quase-preto, #031923);
            }
            .bv-seletor-fechar {
                margin-top: 14px;
                width: 100%;
                padding: 11px 14px;
                border-radius: 14px;
                border: 2px solid transparent;
                background:
                    linear-gradient(145deg, var(--azul-petroleo-escuro, #062c3d), var(--azul-quase-preto, #031923)) padding-box,
                    linear-gradient(135deg, var(--verde-limao, #baff45), var(--verde, #6fdc43)) border-box;
                color: #ff5c6c;
                font-weight: 900;
                font-size: 15px;
                cursor: pointer;
                transition: transform .12s ease, filter .15s ease;
            }
            .bv-seletor-fechar:hover {
                filter: brightness(1.08);
            }
            .bv-seletor-fechar:active {
                transform: scale(.98);
            }
            #puzzleModal .puzzle-corpo,
            #puzzleModal .modal-conteudo {
                gap: 14px;
                padding-top: 18px;
            }
            #puzzleTabuleiro {
                margin-top: 8px;
            }
        `;
        document.head.appendChild(style);
    }

    function fecharPuzzleModalViaBotao() {
        const btn = document.getElementById("fecharPuzzle");
        if (btn) {
            btn.click();
            return;
        }
        const modal = document.getElementById("puzzleModal");
        if (modal) {
            modal.classList.remove("aberto");
            modal.setAttribute("aria-hidden", "true");
        }
    }

    function abrirSeletor(payload) {
        garantirEstilosSeletor();

        let el = document.getElementById("bvSeletorPuzzle");
        if (!el) {
            el = document.createElement("div");
            el.id = "bvSeletorPuzzle";
            el.innerHTML = `
                <div class="bv-seletor-card" role="dialog" aria-modal="true" aria-labelledby="bvSeletorTitulo">
                    <h3 id="bvSeletorTitulo">Escolha o desafio</h3>
                    <p id="bvSeletorSub">Complete um dos dois jogos para desbloquear o local.</p>
                    <div class="bv-seletor-opcoes">
                        <button type="button" class="bv-seletor-btn" data-modo="jigsaw">
                            <span>Quebra-cabeça<small>Monte a foto do local com peças curvas</small></span>
                            <span>→</span>
                        </button>
                        <button type="button" class="bv-seletor-btn" data-modo="caminho">
                            <span>Caminho de peças<small>Trilha 5×5 com gosma e mascote</small></span>
                            <span>→</span>
                        </button>
                    </div>
                    <button type="button" class="bv-seletor-fechar" id="bvSeletorFechar">Cancelar</button>
                </div>
            `;
            document.body.appendChild(el);
        }

        el.querySelector("#bvSeletorTitulo").textContent = payload.local?.nome || "Desbloquear";
        el.classList.add("aberto");

        const cancelar = () => {
            el.classList.remove("aberto");
            limparEventos();
            if (!estado.modo) fecharPuzzleModalViaBotao();
        };

        el.querySelector("#bvSeletorFechar").onclick = cancelar;
        el.onclick = (e) => {
            if (e.target === el) cancelar();
        };

        el.querySelectorAll("[data-modo]").forEach((btn) => {
            btn.onclick = () => {
                const modoEscolhido = btn.dataset.modo;
                el.classList.remove("aberto");
                estado.modo = modoEscolhido;
                estado.concluido = false;

                if (modoEscolhido === "caminho") {
                    iniciarCaminho();
                } else {
                    const src = payload.local?.imagens?.principal;
                    if (!src) {
                        estado.onStatus?.("Imagem principal do local não encontrada.", false);
                        return;
                    }
                    carregarImagemCenterCrop(src, () => {
                        estado.N = Number(payload.local?.gradePuzzle) || 4;
                        montarJigsaw();
                    });
                }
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
                800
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
        let pts = CURVA.map(([t, n]) => [x1 + ex * t + nx * n * L * s, y1 + ey * t + ny * n * L * s]);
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

    function medirJigsaw() {
        const cv = estado.canvas;
        const r = cv.getBoundingClientRect();
        estado.W = Math.max(240, r.width || 320);
        estado.H = Math.max(280, r.height || 380);
        estado.DPR = Math.min(devicePixelRatio || 1, 2);

        cv.width = Math.round(estado.W * estado.DPR);
        cv.height = Math.round(estado.H * estado.DPR);

        const vertical = estado.H >= estado.W * 0.9;
        const lado = vertical
            ? Math.min(estado.W * 0.92, estado.H * 0.60)
            : Math.min(estado.H * 0.86, estado.W * 0.50);

        estado.S = lado / estado.N;
        estado.T = estado.S * 0.3;
        estado.bx = vertical ? (estado.W - lado) / 2 : Math.max(estado.T, estado.W * 0.04);
        estado.by = vertical ? Math.max(estado.T * 0.75 + 18, 20) : (estado.H - lado) / 2;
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

    function espalharJigsaw() {
        const { S, T, W, H, bx, by, N, pecas } = estado;
        const lado = S * N;
        const vertical = H >= W * 0.9;

        const sMini = S * ESCALA_BANDEJA;
        const tMini = T * ESCALA_BANDEJA;
        const ax = vertical ? T : bx + lado + T * 1.3;
        const ay = vertical ? by + lado + T * 1.35 : T;
        const aw = Math.max(sMini, W - ax - sMini - tMini);
        const ah = Math.max(sMini, H - ay - sMini - tMini);

        const soltas = pecas.filter((p) => !p.ok).sort(() => Math.random() - 0.5);
        const cols = Math.max(1, Math.min(N + 1, Math.ceil(Math.sqrt(soltas.length * (aw / ah)))));

        soltas.forEach((p, i) => {
            const x = cols === 1
                ? ax + (W - ax - sMini) / 2
                : ax + (i % cols) * (aw / Math.max(1, cols - 1));
            const y = ay + Math.floor(i / cols) * (sMini + 8);
            const cx = lim(x, tMini, Math.max(tMini, W - sMini - tMini));
            const cy = lim(y, tMini, Math.max(tMini, H - sMini - tMini));

            p.escala = ESCALA_BANDEJA;
            p.x = cx;
            p.y = cy;
            p.voltaX = cx;
            p.voltaY = cy;
            p.escalaVolta = ESCALA_BANDEJA;
        });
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
        espalharJigsaw();
        const feitas = estado.pecas.filter((q) => q.ok).length;
        estado.onStatus?.(`Peças soltas embaralhadas (${feitas}/${estado.pecas.length} encaixadas).`, false);
        pintarJigsaw();
    }

    function pintarJigsaw() {
        const { canvas, W, H, DPR, S, T, bx, by, N, img, pecas, arr, guia } = estado;
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, W, H);

        const lado = S * N;
        ctx.fillStyle = "rgba(255,255,255,.12)";
        ctx.fillRect(bx, by, lado, lado);

        if (guia && img) {
            ctx.globalAlpha = 0.22;
            ctx.drawImage(img, bx, by, lado, lado);
            ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = "rgba(255,255,255,.55)";
        ctx.lineWidth = 2;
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
            }
            ctx.drawImage(p.img, p.x - drawT, p.y - drawT, drawS + 2 * drawT, drawS + 2 * drawT);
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
                    estado.onConcluir?.();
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
                false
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
            [...Array(N)].map(() => (r && r < N ? sinal() : 0))
        );
        estado.arestasV = [...Array(N)].map((_, r) =>
            [...Array(N + 1)].map((__, c) => (c && c < N ? sinal() : 0))
        );

        estado.pecas = [];
        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                const p = {
                    r, c, ok: false,
                    escala: ESCALA_BANDEJA,
                    voltaX: 0, voltaY: 0,
                    escalaVolta: ESCALA_BANDEJA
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
    // Remove apenas o fundo preto conectado às bordas da sprite sheet (preserva olhos e contornos)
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
            ...SPRITE_CANDIDATES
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

    function gerarCaminhoUnico(N, rng) {
        const visitado = Array.from({ length: N }, () => Array(N).fill(false));
        const caminho = [];

        function dfs(r, c) {
            visitado[r][c] = true;
            caminho.push({ r, c });
            if (r === N - 1 && c === N - 1 && caminho.length >= N * N - 5) return true;

            const ord = [[0, 1], [1, 0], [-1, 0], [0, -1]].sort(() => rng() - 0.5);
            for (const [dr, dc] of ord) {
                const nr = r + dr, nc = c + dc;
                if (nr < 0 || nr >= N || nc < 0 || nc >= N || visitado[nr][nc]) continue;
                if (nr === N - 1 && nc === N - 1 && caminho.length < 15) continue;
                if (dfs(nr, nc)) return true;
            }
            visitado[r][c] = false;
            caminho.pop();
            return false;
        }

        if (!dfs(0, 0)) {
            caminho.length = 0;
            for (let r = 0; r < N; r++) {
                if (r % 2 === 0) for (let c = 0; c < N; c++) caminho.push({ r, c });
                else for (let c = N - 1; c >= 0; c--) caminho.push({ r, c });
            }
        }
        return caminho;
    }

    function montarGradeCaminho() {
        const N = GRID_CAMINHO;
        const chaveLocal = estado.local?.id ?? estado.local?.nome ?? "local";
        const rng = criarRng(`${chaveLocal}#${estado.seedOffset}`);
        const caminho = gerarCaminhoUnico(N, rng);
        estado.caminhoSolucao = caminho;

        const mapaDirs = new Map();
        for (let i = 0; i < caminho.length; i++) {
            const atual = caminho[i];
            const dirs = new Set();
            if (i === 0) dirs.add(3);
            if (i > 0) dirs.add(dirEntre(atual, caminho[i - 1]));
            if (i < caminho.length - 1) dirs.add(dirEntre(atual, caminho[i + 1]));
            if (i === caminho.length - 1) dirs.add(1);
            mapaDirs.set(`${atual.r},${atual.c}`, dirs);
        }

        estado.gradeCaminho = Array.from({ length: N }, (_, r) =>
            Array.from({ length: N }, (__, c) => {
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
                    const rotInicial = (rotCorreta + 1 + Math.floor(rng() * 3)) % 4;
                    return { r, c, tipo, rot: rotInicial, rotVisual: rotInicial };
                }
                const tipo = rng() < 0.5 ? "reto" : "curva";
                const rot = Math.floor(rng() * 4);
                return { r, c, tipo, rot, rotVisual: rot };
            })
        );
    }

    function avaliarConexaoCaminho() {
        const N = GRID_CAMINHO;
        const visitados = new Set();
        const fila = [];

        if (conexoesCaminho(estado.gradeCaminho[0][0]).includes(3)) {
            fila.push([0, 0]);
            visitados.add("0,0");
        }

        while (fila.length) {
            const [r, c] = fila.shift();
            const conns = conexoesCaminho(estado.gradeCaminho[r][c]);
            for (const d of conns) {
                const [dr, dc, oposto] = DIR_DELTAS[d];
                const nr = r + dr, nc = c + dc;
                if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
                const chave = `${nr},${nc}`;
                if (visitados.has(chave)) continue;
                if (conexoesCaminho(estado.gradeCaminho[nr][nc]).includes(oposto)) {
                    visitados.add(chave);
                    fila.push([nr, nc]);
                }
            }
        }

        const destino = estado.gradeCaminho[N - 1][N - 1];
        const completo = visitados.has(`${N - 1},${N - 1}`) && conexoesCaminho(destino).includes(1);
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

    function desenharBlocoChao(ctx, x, y, cel, ativa, anim) {
        const pad = 3;
        const bx = x + pad, by = y + pad;
        const bw = cel - pad * 2, bh = cel - pad * 2;
        let sx = 1, sy = 1;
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
            grad.addColorStop(0, "#5c4a38");
            grad.addColorStop(1, "#3b2e23");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 11);
        ctx.fill();
        ctx.strokeStyle = ativa ? "#9dff4d" : "#241b14";
        ctx.lineWidth = ativa ? 2.2 : 1.6;
        ctx.stroke();
        ctx.restore();
    }

    function desenharTrilha(ctx, cel, conns, ativa) {
        const half = cel / 2;
        const esp = Math.max(8, cel * 0.22);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.strokeStyle = ativa ? "#18331a" : "#261d15";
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

        ctx.strokeStyle = ativa ? "#baff45" : "#8b775f";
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

        ctx.fillStyle = ativa ? "#eaff9c" : "#b5a188";
        ctx.beginPath();
        ctx.arc(0, 0, esp * 0.42, 0, Math.PI * 2);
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
        ctx.drawImage(estado.spriteLimpo, col * sw, row * sh, sw, sh, -tam / 2, -tam / 2, tam, tam);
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
                const x = ox + c * cel, y = oy + r * cel;
                const ativa = visitados.has(`${r},${c}`);
                const anim = estado.animacoesCelula.get(`${r},${c}`);

                desenharBlocoChao(ctx, x, y, cel, ativa, anim);

                // Clip rigoroso por bloco para impedir qualquer vazamento de trilha
                ctx.save();
                ctx.beginPath();
                ctx.roundRect(x + 3, y + 3, cel - 6, cel - 6, 10);
                ctx.clip();
                ctx.translate(x + cel / 2, y + cel / 2);
                ctx.rotate((celObj.rotVisual * Math.PI) / 2);
                desenharTrilha(ctx, cel, TIPOS_TRILHA[celObj.tipo] || TIPOS_TRILHA.reto, ativa);
                ctx.restore();
            }
        }

        ctx.fillStyle = "#baff45";
        ctx.beginPath();
        ctx.arc(ox + 4, oy + cel / 2, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffd43b";
        ctx.beginPath();
        ctx.arc(ox + GRID_CAMINHO * cel - 4, oy + (GRID_CAMINHO - 1) * cel + cel / 2, 6.5, 0, Math.PI * 2);
        ctx.fill();

        if (!estado.animandoMascote) {
            const p0 = estado.caminhoSolucao[0] || { r: 0, c: 0 };
            estado.mascotePos.x = ox + (p0.c + 0.5) * cel;
            estado.mascotePos.y = oy + (p0.r + 0.5) * cel;
        }
        desenharMascote(ctx, cel);
    }

    function animarCaminhadaMascote() {
        estado.animandoMascote = true;
        const passos = estado.caminhoSolucao;
        let idxPasso = 0, tPasso = 0;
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
            const x1 = ox + (atual.c + 0.5) * cel, y1 = oy + (atual.r + 0.5) * cel;
            const x2 = ox + (prox.c + 0.5) * cel, y2 = oy + (prox.r + 0.5) * cel;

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
                    estado.onStatus?.("Trilha concluída! Mascote chegou ao destino.", true);
                    estado.onConcluir?.();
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
            if (estado.modo !== "caminho" || estado.concluido || estado.animandoMascote) return;
            const rect = cv.getBoundingClientRect();
            const { cel, ox, oy } = metricasCaminho();
            const c = Math.floor((e.clientX - rect.left - ox) / cel);
            const r = Math.floor((e.clientY - rect.top - oy) / cel);
            if (r < 0 || r >= GRID_CAMINHO || c < 0 || c >= GRID_CAMINHO) return;

            const celObj = estado.gradeCaminho[r][c];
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

        estado.onStatus?.("Gire as peças para formar a trilha única até o destino.", false);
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
    }

    window.BVenturePuzzles = {
        iniciar(payload) {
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
            abrirSeletor(payload);
        },
        embaralhar() {
            if (estado.concluido || estado.animandoMascote) return;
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
        limpar() {
            document.getElementById("bvSeletorPuzzle")?.classList.remove("aberto");
            limparEventos();
            estado.modo = null;
            estado.concluido = false;
            estado.animandoMascote = false;
            estado.pecas = [];
            estado.gradeCaminho = [];
            estado.arr = null;
        }
    };
})();