import {
    auth,
    db
} from "./firebase.js";

import {
    doc,
    getDoc,
    updateDoc
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";

/* =========================================================
   BVENTURE
   MAPA DE EXPLORAÇÃO — BOA VISTA
========================================================= */

/* =========================================================
   TOKEN MAPBOX
========================================================= */

/*
   IMPORTANTE:
   mantenha aqui o MESMO token Mapbox que já está
   funcionando no seu projeto.
*/

mapboxgl.accessToken = "pk.eyJ1IjoiYXJhdWp2azk2NSIsImEiOiJjbXZkNW96NGMwdm92MnpwZ2t3eDBlZHVuIn0.vixOHfQIYDLYcHIZigdzWA";

/* =========================================================
   CONFIGURAÇÕES DO MAPA
========================================================= */

const CONFIG_MAPA = {
    centro: [
        -60.6753,
        2.8235
    ],
    zoom: 13,
    pitch3D: 55,
    bearing3D: -12
};

/* =========================================================
   DESENVOLVIMENTO / PROXIMIDADE
========================================================= */

/*
   true
   → permite testar qualquer local.

   false
   → exige proximidade real.
*/

const MODO_DESENVOLVIMENTO = false;

/* =========================================================
   BVENTURE — NOTIFICAÇÃO DE PROXIMIDADE
   Aviso aos 250 metros
   Não altera o desbloqueio do puzzle
========================================================= */

const RAIO_NOTIFICACAO_METROS = 250;
const RAIO_REARME_NOTIFICACAO_METROS = 300;

const locaisNotificados = new Set();

let filaNotificacoes = [];
let notificacaoEmExibicao = false;

function criarNotificacaoProximidade() {
    if (document.getElementById("bventureAvisoProximidade")) {
        return;
    }

    if (!document.getElementById("bvFontesNotificacao")) {
        const fontes = document.createElement("link");
        fontes.id = "bvFontesNotificacao";
        fontes.rel = "stylesheet";
        fontes.href =
            "https://fonts.googleapis.com/css2?" +
            "family=Baloo+2:wght@600;700;800&" +
            "family=Nunito:wght@400;500;600;700&display=swap";

        document.head.appendChild(fontes);
    }

    const estilo = document.createElement("style");
    estilo.id = "bvEstiloNotificacao";
    estilo.textContent = `
        #bventureAvisoProximidade {
            position: fixed;
            top: calc(18px + env(safe-area-inset-top, 0px));
            left: 50%;
            transform: translate(-50%, -24px);

            display: flex;
            align-items: flex-start;
            gap: 13px;

            width: calc(100% - 32px);
            max-width: 420px;
            padding: 18px 42px 18px 16px;

            z-index: 99999;

            background: linear-gradient(
                135deg,
                #073d4c 0%,
                #042b3b 48%,
                #031d2c 100%
            );

            border: 1.5px solid #aaff38;
            border-radius: 20px;

            box-shadow:
                0 8px 0 rgba(111, 211, 37, 0.18),
                0 18px 45px rgba(0, 0, 0, 0.45);

            opacity: 0;
            visibility: hidden;
            pointer-events: none;

            transition:
                opacity 0.35s ease,
                transform 0.35s ease,
                visibility 0.35s ease;
        }

        #bventureAvisoProximidade.visivel {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
            transform: translate(-50%, 0);
        }

        .bv-aviso-icone {
            flex-shrink: 0;

            display: flex;
            justify-content: center;
            align-items: center;

            width: 42px;
            height: 42px;

            border-radius: 13px;
            border: 1px solid rgba(170, 255, 56, 0.65);

            background: rgba(170, 255, 56, 0.08);
        }

        .bv-aviso-icone svg {
            width: 25px;
            height: 25px;
            color: #b4ff38;
        }

        .bv-aviso-conteudo {
            flex: 1;
            min-width: 0;
        }

        #bventureAvisoTitulo {
            display: block;
            margin: 0 0 5px;

            font-family: "Baloo 2", cursive;
            font-size: 20px;
            font-weight: 800;
            line-height: 1.2;

            background: linear-gradient(
                90deg,
                #c5ff39 0%,
                #aaff38 45%,
                #65e43e 100%
            );

            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
        }

        #bventureAvisoDescricao {
            margin: 0;

            font-family: "Nunito", sans-serif;
            font-size: 14px;
            font-weight: 600;
            line-height: 1.55;

            color: #ffffff;
        }

        #bventureFecharAviso {
            position: absolute;
            top: 12px;
            right: 12px;

            display: flex;
            justify-content: center;
            align-items: center;

            width: 30px;
            height: 30px;

            padding: 4px;
            border: none;
            border-radius: 8px;

            background: transparent;
            color: #00d5f2;

            cursor: pointer;
        }

        #bventureFecharAviso svg {
            width: 22px;
            height: 22px;
        }

        #bventureFecharAviso:hover {
            background: rgba(0, 213, 242, 0.12);
        }

        #bventureFecharAviso:focus-visible {
            outline: 2px solid #00d5f2;
            outline-offset: 2px;
        }

        @media (max-width: 380px) {
            #bventureAvisoProximidade {
                gap: 10px;
                padding: 15px 40px 15px 13px;
            }

            #bventureAvisoTitulo {
                font-size: 18px;
            }

            #bventureAvisoDescricao {
                font-size: 13px;
            }

            .bv-aviso-icone {
                width: 37px;
                height: 37px;
            }
        }

        @media (prefers-reduced-motion: reduce) {
            #bventureAvisoProximidade {
                transition: none;
            }
        }
    `;

    document.head.appendChild(estilo);

    const aviso = document.createElement("div");
    aviso.id = "bventureAvisoProximidade";
    aviso.setAttribute("role", "status");
    aviso.setAttribute("aria-live", "polite");

    const icone = document.createElement("div");
    icone.className = "bv-aviso-icone";
    icone.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg"
             fill="none"
             viewBox="0 0 24 24"
             stroke-width="1.8"
             stroke="currentColor"
             aria-hidden="true">
            <path stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M12 21s7.5-4.35 7.5-11.25a7.5 7.5 0 1 0-15 0C4.5 16.65 12 21 12 21Z"/>
            <circle cx="12"
                    cy="9.75"
                    r="2.5"/>
        </svg>
    `;

    const conteudo = document.createElement("div");
    conteudo.className = "bv-aviso-conteudo";

    const titulo = document.createElement("strong");
    titulo.id = "bventureAvisoTitulo";

    const descricao = document.createElement("p");
    descricao.id = "bventureAvisoDescricao";

    conteudo.append(titulo, descricao);

    const fechar = document.createElement("button");
    fechar.id = "bventureFecharAviso";
    fechar.type = "button";
    fechar.setAttribute("aria-label", "Fechar notificação");
    fechar.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg"
             fill="none"
             viewBox="0 0 24 24"
             stroke-width="2.2"
             stroke="currentColor"
             aria-hidden="true">
            <path stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M6 18 18 6M6 6l12 12"/>
        </svg>
    `;

    fechar.addEventListener("click", () => {
        aviso.classList.remove("visivel");
    });

    aviso.append(icone, conteudo, fechar);
    document.body.appendChild(aviso);
}

function exibirProximaNotificacao() {
    if (notificacaoEmExibicao || filaNotificacoes.length === 0) {
        return;
    }

    criarNotificacaoProximidade();

    const local = filaNotificacoes.shift();

    if (localJaDesbloqueado(local.id)) {
        exibirProximaNotificacao();
        return;
    }

    const aviso = document.getElementById("bventureAvisoProximidade");
    const titulo = document.getElementById("bventureAvisoTitulo");
    const descricao = document.getElementById("bventureAvisoDescricao");

    if (!aviso || !titulo || !descricao) {
        return;
    }

    notificacaoEmExibicao = true;

    titulo.textContent = "Uma aventura está por perto!";
    descricao.textContent =
        `Você está a menos de 250 metros de ${local.nome}! ` +
        "Continue explorando para desbloquear uma nova experiência.";

    aviso.classList.remove("visivel");

    requestAnimationFrame(() => {
        aviso.classList.add("visivel");
    });

    setTimeout(() => {
        aviso.classList.remove("visivel");

        setTimeout(() => {
            notificacaoEmExibicao = false;
            exibirProximaNotificacao();
        }, 400);
    }, 6500);
}

function verificarNotificacoesProximidade() {
    if (
        !localizacaoJogador ||
        typeof pontosTuristicos === "undefined" ||
        !Array.isArray(pontosTuristicos)
    ) {
        return;
    }

    if (
        !Number.isFinite(localizacaoJogador.precisao) ||
        localizacaoJogador.precisao > 100
    ) {
        return;
    }

    const proximos = [];

    pontosTuristicos.forEach((local) => {
        if (
            !local ||
            !Array.isArray(local.coordenadasMapa) ||
            local.coordenadasMapa.length !== 2
        ) {
            return;
        }

        const longitude = Number(local.coordenadasMapa[0]);
        const latitude = Number(local.coordenadasMapa[1]);

        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return;
        }

        const distancia = calcularDistanciaMetros(
            localizacaoJogador.latitude,
            localizacaoJogador.longitude,
            latitude,
            longitude
        );

        if (distancia > RAIO_REARME_NOTIFICACAO_METROS) {
            locaisNotificados.delete(local.id);
        }

        if (
            distancia <= RAIO_NOTIFICACAO_METROS &&
            !locaisNotificados.has(local.id) &&
            !localJaDesbloqueado(local.id)
        ) {
            proximos.push({ local, distancia });
        }
    });

    proximos.sort((a, b) => a.distancia - b.distancia);

    proximos.forEach(({ local }) => {
        locaisNotificados.add(local.id);
        filaNotificacoes.push(local);
    });

    exibirProximaNotificacao();
}

/*
   Distância máxima para desbloquear
   quando MODO_DESENVOLVIMENTO = false.
*/

const RAIO_DESBLOQUEIO_METROS = 100;

/* =========================================================
   ELEMENTOS DO MAPA
========================================================= */

const botaoVoltar = document.getElementById("voltarMissoes");
const mapaPorcentagem = document.getElementById("mapaPorcentagem");
const botaoModoMapa = document.getElementById("botaoModoMapa");
const textoModoMapa = document.getElementById("textoModoMapa");

/* =========================================================
   POPUP DE LOCALIZAÇÃO
========================================================= */

const localizacaoModal = document.getElementById("localizacaoModal");
const permitirLocalizacao = document.getElementById("permitirLocalizacao");
const negarLocalizacao = document.getElementById("negarLocalizacao");

/* =========================================================
   POPUP DO LOCAL
========================================================= */

const modal = document.getElementById("localModal");
const fecharLocal = document.getElementById("fecharLocal");
const fecharModalFundo = document.getElementById("fecharModalFundo");
const localImagem = document.getElementById("localImagem");
const localNome = document.getElementById("localNome");
const desbloquearLocal = document.getElementById("desbloquearLocal");

/* =========================================================
   PUZZLE (ELEMENTOS DO MODAL)
========================================================= */

const puzzleModal = document.getElementById("puzzleModal");
const puzzleTitulo = document.getElementById("puzzleTitulo");
const puzzleTabuleiro = document.getElementById("puzzleTabuleiro");
const puzzleStatus = document.getElementById("puzzleStatus");
const fecharPuzzle = document.getElementById("fecharPuzzle");
const puzzleEmbaralhar = document.getElementById("puzzleEmbaralhar");

/* =========================================================
   INFORMAÇÕES DO LOCAL
========================================================= */

const infoLocalModal = document.getElementById("infoLocalModal");
const fecharInfoLocal = document.getElementById("fecharInfoLocal");
const fecharInfoLocalFundo = document.getElementById("fecharInfoLocalFundo");
const infoGaleria = document.getElementById("infoGaleria");
const infoGaleriaIndicadores = document.getElementById("infoGaleriaIndicadores");
const infoLocalNome = document.getElementById("infoLocalNome");
const infoLocalCategoria = document.getElementById("infoLocalCategoria");
const infoLocalHistoria = document.getElementById("infoLocalHistoria");
const infoLocalCuriosidade = document.getElementById("infoLocalCuriosidade");
const infoLocalVisita = document.getElementById("infoLocalVisita");
const infoLocalAcessibilidade = document.getElementById("infoLocalAcessibilidade");
const infoLocalDica = document.getElementById("infoLocalDica");

/* =========================================================
   POPUP DE PROXIMIDADE
========================================================= */

const proximidadeModal = document.getElementById("proximidadeModal");
const proximidadeModalFundo = document.getElementById("proximidadeModalFundo");
const proximidadeTitulo = document.getElementById("proximidadeTitulo");
const proximidadeTexto = document.getElementById("proximidadeTexto");
const proximidadeDistanciaBox = document.getElementById("proximidadeDistanciaBox");
const proximidadeDistancia = document.getElementById("proximidadeDistancia");
const fecharProximidade = document.getElementById("fecharProximidade");
const acessarMissaoExtra = document.getElementById("acessarMissaoExtra");

/* =========================================================
   ESTADO
========================================================= */

let localSelecionado = null;
let primeiraLocalizacao = true;
let mapaEm3D = true;
let localizacaoJogador = null;
let localizacaoPermitida = false;
let observadorLocalizacao = null;
let puzzleAbertoAtivo = false;

/* =========================================================
   MARCADOR DO JOGADOR
========================================================= */

let marcadorJogador = null;

/* =========================================================
   TROCA AUTOMÁTICA DA GALERIA
========================================================= */

let intervaloGaleria = null;
let timeoutGaleria = null;
const TEMPO_TROCA_GALERIA = 10000;

/* =========================================================
   VERIFICAR LOCAIS
========================================================= */

if (typeof pontosTuristicos === "undefined") {
    console.error(
        "BVenture: pontosTuristicos não foi encontrado. " +
        "Verifique se js/locais.js está antes de js/mapa.js."
    );
}

/* =========================================================
   CRIAR MAPA — BVENTURE 3D
========================================================= */

const mapa = new mapboxgl.Map({
    container: "mapa",
    style: "mapbox://styles/mapbox/standard",
    config: {
        basemap: {
            lightPreset: "night",
            show3dObjects: true,
            showPlaceLabels: false,
            showRoadLabels: false,
            showPointOfInterestLabels: false,
            showTransitLabels: false,
            showLandmarkIcons: false,
            showLandmarkIconLabels: false
        }
    },
    center: CONFIG_MAPA.centro,
    zoom: CONFIG_MAPA.zoom,
    pitch: CONFIG_MAPA.pitch3D,
    bearing: CONFIG_MAPA.bearing3D,
    antialias: true
});

/* =========================================================
   ERROS DO MAPBOX
========================================================= */

mapa.on("error", (evento) => {
    console.error("Erro do Mapbox:", evento.error);
});

/* =========================================================
   BOTÃO 2D / 3D
========================================================= */

function atualizarBotaoModoMapa() {
    if (!botaoModoMapa || !textoModoMapa) {
        return;
    }

    if (mapaEm3D) {
        textoModoMapa.textContent = "3D";
        botaoModoMapa.classList.add("modo-3d");
        botaoModoMapa.setAttribute("aria-label", t("Mapa em modo 3D. Mudar para 2D"));
    } else {
        textoModoMapa.textContent = "2D";
        botaoModoMapa.classList.remove("modo-3d");
        botaoModoMapa.setAttribute("aria-label", t("Mapa em modo 2D. Mudar para 3D"));
    }
}

/* =========================================================
   MUDAR ENTRE 2D E 3D
========================================================= */

let mudandoModoMapa = false;

function mudarModoMapa() {
    if (mudandoModoMapa) {
        return;
    }

    mudandoModoMapa = true;
    mapaEm3D = !mapaEm3D;

    atualizarBotaoModoMapa();

    setTimeout(() => {
        mapa.easeTo({
            pitch: mapaEm3D ? CONFIG_MAPA.pitch3D : 0,
            bearing: mapaEm3D ? CONFIG_MAPA.bearing3D : 0,
            duration: 1200,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            essential: true
        });

        setTimeout(() => {
            mudandoModoMapa = false;
        }, 1250);
    }, 50);
}

if (botaoModoMapa) {
    botaoModoMapa.addEventListener("click", mudarModoMapa);
}

atualizarBotaoModoMapa();

/* =========================================================
   CONTROLES DO MAPBOX — ZOOM SUAVE
========================================================= */

mapa.addControl(
    new mapboxgl.NavigationControl({
        showCompass: true,
        showZoom: true
    }),
    "bottom-right"
);

function configurarZoomSuave() {
    const botaoAumentar = document.querySelector(".mapboxgl-ctrl-zoom-in");
    const botaoDiminuir = document.querySelector(".mapboxgl-ctrl-zoom-out");

    function animarZoom(direcao) {
        const novoZoom = mapa.getZoom() + direcao;

        mapa.easeTo({
            zoom: novoZoom,
            duration: 450,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            essential: true
        });
    }

    if (botaoAumentar) {
        botaoAumentar.addEventListener(
            "click",
            (evento) => {
                evento.preventDefault();
                evento.stopImmediatePropagation();
                animarZoom(1);
            },
            true
        );
    }

    if (botaoDiminuir) {
        botaoDiminuir.addEventListener(
            "click",
            (evento) => {
                evento.preventDefault();
                evento.stopImmediatePropagation();
                animarZoom(-1);
            },
            true
        );
    }
}

mapa.on("load", configurarZoomSuave);

/* =========================================================
   POPUP DE PERMISSÃO DE LOCALIZAÇÃO
========================================================= */

function abrirPopupLocalizacao() {
    if (!localizacaoModal) {
        return;
    }

    localizacaoModal.classList.remove("preparando-popup", "popup-entrando");
    localizacaoModal.classList.add("aberto", "preparando-popup");
    localizacaoModal.setAttribute("aria-hidden", "false");

    setTimeout(() => {
        if (!localizacaoModal.classList.contains("aberto")) {
            return;
        }
        localizacaoModal.classList.add("popup-entrando");
    }, 100);

    setTimeout(() => {
        if (!localizacaoModal) {
            return;
        }
        localizacaoModal.classList.remove("preparando-popup", "popup-entrando");
    }, 800);
}

/* =========================================================
   FECHAR POPUP DE LOCALIZAÇÃO
========================================================= */

function fecharPopupLocalizacao() {
    if (!localizacaoModal) {
        return;
    }

    localizacaoModal.classList.remove("aberto", "preparando-popup", "popup-entrando");
    localizacaoModal.setAttribute("aria-hidden", "true");
}

/* =========================================================
   BOTÃO — AGORA NÃO
========================================================= */

if (negarLocalizacao) {
    negarLocalizacao.addEventListener("click", () => {
        localizacaoPermitida = false;
        fecharPopupLocalizacao();
    });
}

/* =========================================================
   BVENTURE — CONTROLE DE LOCALIZAÇÃO
========================================================= */

function iniciarMonitoramentoLocalizacao() {
    if (!navigator.geolocation) {
        console.warn("GPS indisponível.");
        return;
    }

    if (observadorLocalizacao !== null) return;

    observadorLocalizacao = navigator.geolocation.watchPosition(
        (posicao) => {
            receberLocalizacaoJogador(posicao);
        },
        (erro) => {
            console.warn("Erro de localização:", erro);

            if (erro.code === 1) {
                localizacaoPermitida = false;
                sessionStorage.removeItem("bventureLocalizacaoPermitida");
                pararMonitoramentoLocalizacao();
            }
        },
        {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 10000
        }
    );
}

function pararMonitoramentoLocalizacao() {
    if (observadorLocalizacao !== null) {
        navigator.geolocation.clearWatch(observadorLocalizacao);
        observadorLocalizacao = null;
    }
}

if (permitirLocalizacao) {
    permitirLocalizacao.addEventListener("click", () => {
        fecharPopupLocalizacao();
        iniciarMonitoramentoLocalizacao();
    });
}

async function verificarPermissaoLocalizacao() {
    if (!navigator.geolocation) {
        console.warn("Este dispositivo não oferece geolocalização.");
        return;
    }

    if (!window.isSecureContext) {
        console.warn("A localização exige HTTPS ou localhost.");
        return;
    }

    if (!navigator.permissions?.query) {
        abrirPopupLocalizacao();
        return;
    }

    try {
        const permissao = await navigator.permissions.query({
            name: "geolocation"
        });

        function atualizarEstado() {
            if (permissao.state === "granted") {
                localizacaoPermitida = true;
                fecharPopupLocalizacao();
                iniciarMonitoramentoLocalizacao();
            } else {
                localizacaoPermitida = false;
                pararMonitoramentoLocalizacao();

                if (permissao.state === "prompt") {
                    abrirPopupLocalizacao();
                } else {
                    console.warn("Localização bloqueada. Altere a permissão nas configurações do navegador.");
                }
            }
        }

        atualizarEstado();
        permissao.onchange = atualizarEstado;
    } catch (erro) {
        console.warn("Erro ao verificar permissão:", erro);
        abrirPopupLocalizacao();
    }
}

/* =========================================================
   OBTER AVATAR DO JOGADOR
========================================================= */

function obterAvatarJogador() {
    try {
        const jogador = JSON.parse(localStorage.getItem("bventureJogador"));

        if (jogador && typeof jogador.avatar === "string" && jogador.avatar.trim()) {
            return jogador.avatar.trim();
        }
    } catch (erro) {
        console.warn("Não foi possível carregar o avatar do jogador.", erro);
    }

    return null;
}

/* =========================================================
   CRIAR / ATUALIZAR MARCADOR DO JOGADOR
========================================================= */

function atualizarMarcadorJogador(longitude, latitude) {
    const avatar = obterAvatarJogador();

    if (!marcadorJogador) {
        const elemento = document.createElement("div");
        elemento.className = "marcador-jogador";

        if (avatar) {
            const imagem = document.createElement("img");
            imagem.src = avatar;
            imagem.alt = "Sua localização";
            imagem.draggable = false;
            elemento.appendChild(imagem);
        } else {
            elemento.textContent = "📍";
            elemento.setAttribute("aria-label", "Sua localização");
        }

        marcadorJogador = new mapboxgl.Marker({
            element: elemento,
            anchor: "center"
        })
            .setLngLat([longitude, latitude])
            .addTo(mapa);

        document.body.classList.add("avatar-jogador-ativo");
    } else {
        marcadorJogador.setLngLat([longitude, latitude]);
    }
}

/* =========================================================
   GEOLOCALIZAÇÃO
========================================================= */

const geolocalizacao = new mapboxgl.GeolocateControl({
    positionOptions: {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
    },
    trackUserLocation: true,
    showUserHeading: true,
    showAccuracyCircle: true,
    fitBoundsOptions: {
        maxZoom: 17
    }
});

mapa.addControl(geolocalizacao, "bottom-right");

/* =========================================================
   CONTROLAR BOTÃO AZUL DE LOCALIZAÇÃO
========================================================= */

mapa.on("load", () => {
    const botaoGeolocalizacao = document.querySelector(".mapboxgl-ctrl-geolocate");

    if (!botaoGeolocalizacao) {
        return;
    }

    botaoGeolocalizacao.addEventListener(
        "click",
        (evento) => {
            evento.preventDefault();
            evento.stopPropagation();
            evento.stopImmediatePropagation();

            if (!localizacaoPermitida) {
                verificarPermissaoLocalizacao();
                return;
            }

            if (!localizacaoJogador) {
                return;
            }

            mapa.easeTo({
                center: [
                    localizacaoJogador.longitude,
                    localizacaoJogador.latitude
                ],
                zoom: 16,
                pitch: mapaEm3D ? CONFIG_MAPA.pitch3D : 0,
                bearing: mapaEm3D ? CONFIG_MAPA.bearing3D : 0,
                duration: 900,
                easing: (t) => 1 - Math.pow(1 - t, 3),
                essential: true
            });
        },
        true
    );
});

/* =========================================================
   MANTER MODO DO MAPA AO CENTRALIZAR NO JOGADOR
========================================================= */

geolocalizacao.on("trackuserlocationstart", () => {
    setTimeout(() => {
        mapa.easeTo({
            pitch: mapaEm3D ? CONFIG_MAPA.pitch3D : 0,
            bearing: mapaEm3D ? CONFIG_MAPA.bearing3D : 0,
            duration: 650,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            essential: true
        });
    }, 100);
});

/* =========================================================
   MAPA CARREGADO
========================================================= */

mapa.on("load", async () => {
    await carregarLocaisDesbloqueadosFirebase();
    adicionarMarcadores();
    atualizarProgresso();
    await verificarPermissaoLocalizacao();
});

/* =========================================================
   LOCALIZAÇÃO RECEBIDA
========================================================= */

function receberLocalizacaoJogador(posicao) {
    if (!posicao || !posicao.coords) {
        return;
    }

    localizacaoPermitida = true;
    sessionStorage.setItem("bventureLocalizacaoPermitida", "true");

    const latitude = posicao.coords.latitude;
    const longitude = posicao.coords.longitude;
    const precisao = posicao.coords.accuracy;

    localizacaoJogador = {
        latitude,
        longitude,
        precisao
    };

    window.dispatchEvent(
        new CustomEvent("bventure:localizacao", {
            detail: {
                latitude,
                longitude,
                precisao
            }
        })
    );

    atualizarMarcadorJogador(longitude, latitude);
    verificarNotificacoesProximidade();

    if (primeiraLocalizacao) {
        primeiraLocalizacao = false;

        mapa.easeTo({
            center: [longitude, latitude],
            zoom: 16,
            pitch: mapaEm3D ? CONFIG_MAPA.pitch3D : 0,
            bearing: mapaEm3D ? CONFIG_MAPA.bearing3D : 0,
            duration: 900,
            essential: true
        });
    }
}

/* =========================================================
   ERRO DE GEOLOCALIZAÇÃO
========================================================= */

geolocalizacao.on("error", (erro) => {
    console.warn("Erro de geolocalização:", erro);
});

/* =========================================================
   CONVERTER GRAUS PARA RADIANOS
========================================================= */

function grausParaRadianos(graus) {
    return graus * (Math.PI / 180);
}

/* =========================================================
   CALCULAR DISTÂNCIA ENTRE DOIS PONTOS
   FÓRMULA DE HAVERSINE
========================================================= */

function calcularDistanciaMetros(latitude1, longitude1, latitude2, longitude2) {
    const RAIO_TERRA = 6371000;

    const lat1 = grausParaRadianos(latitude1);
    const lat2 = grausParaRadianos(latitude2);
    const diferencaLatitude = grausParaRadianos(latitude2 - latitude1);
    const diferencaLongitude = grausParaRadianos(longitude2 - longitude1);

    const a =
        Math.sin(diferencaLatitude / 2) ** 2 +
        Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(diferencaLongitude / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return RAIO_TERRA * c;
}

/* =========================================================
   ABRIR POPUP DE PROXIMIDADE
========================================================= */

function abrirPopupProximidade({
    titulo,
    texto,
    distancia = null
}) {
    if (!proximidadeModal) {
        return;
    }

    if (proximidadeTitulo) {
        proximidadeTitulo.textContent = t(titulo);
    }

    if (proximidadeTexto) {
        proximidadeTexto.textContent = t(texto);
    }

    if (
        distancia !== null &&
        proximidadeDistancia &&
        proximidadeDistanciaBox
    ) {
        proximidadeDistancia.textContent = distancia;
        proximidadeDistanciaBox.style.display = "";
    } else if (proximidadeDistanciaBox) {
        proximidadeDistanciaBox.style.display = "none";
    }

    proximidadeModal.classList.remove("aberto");
    proximidadeModal.setAttribute("aria-hidden", "false");

    setTimeout(() => {
        if (!proximidadeModal) {
            return;
        }
        proximidadeModal.classList.add("aberto");
    }, 100);
}

/* =========================================================
   FECHAR POPUP DE PROXIMIDADE
========================================================= */

function fecharPopupProximidade() {
    if (!proximidadeModal) {
        return;
    }

    proximidadeModal.classList.remove("aberto");
    proximidadeModal.setAttribute("aria-hidden", "true");
}

/* =========================================================
   EVENTOS DO POPUP DE PROXIMIDADE
========================================================= */

if (fecharProximidade) {
    fecharProximidade.addEventListener("click", fecharPopupProximidade);
}

if (proximidadeModalFundo) {
    proximidadeModalFundo.addEventListener("click", fecharPopupProximidade);
}

/* =========================================================
   VERIFICAR PROXIMIDADE
========================================================= */

function verificarProximidade(local) {
    if (MODO_DESENVOLVIMENTO) {
        return {
            permitido: true,
            distancia: 0,
            motivo: "desenvolvimento"
        };
    }

    if (!localizacaoJogador) {
        return {
            permitido: false,
            distancia: null,
            motivo: "sem-localizacao"
        };
    }

    if (
        !Array.isArray(local.coordenadasMapa) ||
        local.coordenadasMapa.length !== 2
    ) {
        return {
            permitido: false,
            distancia: null,
            motivo: "coordenada-invalida"
        };
    }

    const longitudeLocal = Number(local.coordenadasMapa[0]);
    const latitudeLocal = Number(local.coordenadasMapa[1]);

    const distancia = calcularDistanciaMetros(
        localizacaoJogador.latitude,
        localizacaoJogador.longitude,
        latitudeLocal,
        longitudeLocal
    );

    const permitido = distancia <= RAIO_DESBLOQUEIO_METROS;

    return {
        permitido,
        distancia,
        motivo: permitido ? "proximo" : "distante"
    };
}

/* =========================================================
   LOCAIS DESBLOQUEADOS
========================================================= */

let locaisDesbloqueadosFirebase = [];
let missoesExtrasConcluidasFirebase = [];

function obterLocaisDesbloqueados() {
    return locaisDesbloqueadosFirebase;
}

async function carregarLocaisDesbloqueadosFirebase() {
    return new Promise((resolve) => {
        const pararObservacao = onAuthStateChanged(auth, async (usuario) => {
            pararObservacao();

            if (!usuario) {
                locaisDesbloqueadosFirebase = [];
                missoesExtrasConcluidasFirebase = [];
                resolve();
                return;
            }

            try {
                const referenciaUsuario = doc(db, "usuarios", usuario.uid);
                const documentoUsuario = await getDoc(referenciaUsuario);

                if (!documentoUsuario.exists()) {
                    locaisDesbloqueadosFirebase = [];
                    missoesExtrasConcluidasFirebase = [];
                    resolve();
                    return;
                }

                const dados = documentoUsuario.data();

                locaisDesbloqueadosFirebase = Array.isArray(dados.locaisDesbloqueados)
                    ? dados.locaisDesbloqueados
                    : [];

                missoesExtrasConcluidasFirebase = Array.isArray(dados.missoesExtrasConcluidas)
                    ? dados.missoesExtrasConcluidas
                    : [];

                console.log("Locais desbloqueados carregados:", locaisDesbloqueadosFirebase);
                console.log("Missões extras concluídas carregadas:", missoesExtrasConcluidasFirebase);
            } catch (erro) {
                console.error("Erro ao carregar progresso do usuário:", erro);
                locaisDesbloqueadosFirebase = [];
                missoesExtrasConcluidasFirebase = [];
            }

            resolve();
        });
    });
}

/* =========================================================
   VERIFICAR SE LOCAL JÁ FOI DESBLOQUEADO
========================================================= */

function localJaDesbloqueado(id) {
    return obterLocaisDesbloqueados().includes(id);
}

/* =========================================================
   ADICIONAR MARCADORES
========================================================= */

function adicionarMarcadores() {
    if (
        typeof pontosTuristicos === "undefined" ||
        !Array.isArray(pontosTuristicos)
    ) {
        return;
    }

    const desbloqueados = obterLocaisDesbloqueados();

    pontosTuristicos.forEach((local) => {
        if (
            !Array.isArray(local.coordenadasMapa) ||
            local.coordenadasMapa.length !== 2
        ) {
            return;
        }

        const elemento = document.createElement("button");
        elemento.type = "button";
        elemento.className = "marcador-local";
        elemento.dataset.localId = local.id;
        elemento.setAttribute("aria-label", `${t("Abrir")} ${local.nome}`);
        elemento.setAttribute("title", local.nome);

        if (desbloqueados.includes(local.id)) {
            elemento.classList.add("desbloqueado");
        }

        elemento.addEventListener("click", () => {
            abrirLocal(local);
        });

        new mapboxgl.Marker({
            element: elemento,
            anchor: "bottom"
        })
            .setLngLat(local.coordenadasMapa)
            .addTo(mapa);
    });
}

/* =========================================================
   ABRIR POPUP DO LOCAL
========================================================= */

function abrirLocal(local) {
    const desbloqueado = localJaDesbloqueado(local.id);

    const proximidade = desbloqueado
        ? {
            permitido: true,
            distancia: null,
            motivo: "ja-desbloqueado"
        }
        : verificarProximidade(local);

    if (!proximidade.permitido) {
        if (proximidade.motivo === "sem-localizacao") {
            abrirPopupProximidade({
                titulo: "Localização indisponível",
                texto: "Ative a localização do dispositivo para que o BVenture possa verificar sua proximidade deste ponto.",
                distancia: null
            });
            return;
        }

        if (proximidade.motivo === "distante") {
            const distancia = Math.round(proximidade.distancia);
            const textoDistancia = distancia >= 1000
                ? `${(distancia / 1000).toFixed(1)} km`
                : `${distancia} m`;

            abrirPopupProximidade({
                titulo: `Você está longe de ${local.nome}`,
                texto: "Aproxime-se do local para desbloquear este ponto turístico.",
                distancia: textoDistancia
            });
            return;
        }

        return;
    }

    localSelecionado = local;

    if (acessarMissaoExtra) {
        const missaoExtraConcluida = missoesExtrasConcluidasFirebase.includes(local.id);
        acessarMissaoExtra.disabled = missaoExtraConcluida;

        const tituloMissaoExtra = acessarMissaoExtra.querySelector(".info-missao-extra-texto strong");
        const descricaoMissaoExtra = acessarMissaoExtra.querySelector(".info-missao-extra-texto small");
        const setaMissaoExtra = acessarMissaoExtra.querySelector(".info-missao-extra-seta");

        if (missaoExtraConcluida) {
            if (tituloMissaoExtra) {
                tituloMissaoExtra.textContent = t("Missão concluída");
            }
            if (descricaoMissaoExtra) {
                descricaoMissaoExtra.textContent = t("Você já completou este desafio");
            }
            if (setaMissaoExtra) {
                setaMissaoExtra.style.display = "none";
            }
        } else {
            if (tituloMissaoExtra) {
                tituloMissaoExtra.textContent = t("Acessar missão extra");
            }
            if (descricaoMissaoExtra) {
                descricaoMissaoExtra.textContent = t("Complete um novo desafio neste local");
            }
            if (setaMissaoExtra) {
                setaMissaoExtra.style.display = "";
            }
        }
    }

    if (localNome) {
        localNome.textContent = local.nome;
    }

    if (localImagem) {
        localImagem.style.opacity = "0";
        localImagem.removeAttribute("src");
        localImagem.alt = "";

        if (local.imagens && local.imagens.principal) {
            const caminhoImagem = local.imagens.principal;
            const imagemPreCarregada = new Image();

            imagemPreCarregada.onload = () => {
                if (localSelecionado !== local) {
                    return;
                }

                localImagem.src = caminhoImagem;
                localImagem.alt = `${t("Imagem de")} ${local.nome}`;

                requestAnimationFrame(() => {
                    localImagem.style.opacity = "1";
                });
            };

            imagemPreCarregada.onerror = () => {
                if (localSelecionado !== local) {
                    return;
                }

                localImagem.removeAttribute("src");
                localImagem.alt = "";
                localImagem.style.opacity = "0";
            };

            imagemPreCarregada.src = caminhoImagem;
        }
    }

    atualizarBotaoDesbloquear();

    if (modal) {
        modal.classList.remove("aberto");
        modal.setAttribute("aria-hidden", "false");

        setTimeout(() => {
            modal.classList.add("aberto");
        }, 100);
    }
}

/* =========================================================
   ATUALIZAR BOTÃO DO POPUP
========================================================= */

function atualizarBotaoDesbloquear() {
    if (!desbloquearLocal || !localSelecionado) {
        return;
    }

    const texto = desbloquearLocal.querySelector("span");
    if (!texto) {
        return;
    }

    const desbloqueado = localJaDesbloqueado(localSelecionado.id);

    if (desbloqueado) {
        texto.textContent = t("Acessar informações");
        desbloquearLocal.classList.add("acessar-informacoes");
        desbloquearLocal.setAttribute(
            "aria-label",
            `${t("Acessar informações de")} ${localSelecionado.nome}`
        );
    } else {
        texto.textContent = t("Desbloquear");
        desbloquearLocal.classList.remove("acessar-informacoes");
        desbloquearLocal.setAttribute(
            "aria-label",
            `${t("Desbloquear")} ${localSelecionado.nome}`
        );
    }
}

/* =========================================================
   FECHAR POPUP DO LOCAL
========================================================= */

function fecharModal() {
    if (!modal) {
        return;
    }

    modal.classList.remove("aberto");
    modal.setAttribute("aria-hidden", "true");
}

if (fecharLocal) {
    fecharLocal.addEventListener("click", fecharModal);
}

if (fecharModalFundo) {
    fecharModalFundo.addEventListener("click", fecharModal);
}

/* =========================================================
   BOTÃO PRINCIPAL DO LOCAL
========================================================= */

if (desbloquearLocal) {
    desbloquearLocal.addEventListener("click", () => {
        if (!localSelecionado) {
            return;
        }

        const desbloqueado = localJaDesbloqueado(localSelecionado.id);

        fecharModal();

        if (desbloqueado) {
            abrirInformacoesLocal(localSelecionado);
            return;
        }

        abrirPuzzle(localSelecionado);
    });
}

/* =========================================================
   PONTE COM O MÓDULO EXTERNO DE PUZZLES (js/puzzles.js)
========================================================= */

function abrirPuzzle(local) {
    if (!puzzleModal || !puzzleTabuleiro) {
        return;
    }

    if (localJaDesbloqueado(local.id)) {
        abrirInformacoesLocal(local);
        return;
    }

    if (!local.imagens || !local.imagens.principal) {
        console.error(`BVenture: ${local.nome} não possui imagem principal.`);
        return;
    }

    if (!window.BVenturePuzzles || typeof window.BVenturePuzzles.iniciar !== "function") {
        console.error("BVenture: window.BVenturePuzzles não foi carregado. Verifique js/puzzles.js.");
        atualizarStatusPuzzle("Módulo de puzzle indisponível.", false);
        return;
    }

    localSelecionado = local;
    puzzleAbertoAtivo = true;

    if (puzzleTitulo) {
        puzzleTitulo.textContent = local.nome;
    }

    puzzleModal.classList.add("aberto");
    puzzleModal.setAttribute("aria-hidden", "false");

    window.BVenturePuzzles.iniciar({
        local,
        canvas: puzzleTabuleiro,
        onStatus: (mensagem, sucesso = false) => {
            atualizarStatusPuzzle(mensagem, sucesso);
        },
        onConcluir: () => {
            concluirPuzzle();
        }
    });
}

/* =========================================================
   PUZZLE CONCLUÍDO
========================================================= */

async function concluirPuzzle() {
    if (!puzzleAbertoAtivo || !localSelecionado) {
        return;
    }

    puzzleAbertoAtivo = false;

    const localConcluido = localSelecionado;

    atualizarStatusPuzzle("Quebra-cabeça concluído! Local desbloqueado.", true);

    const localSalvo = await registrarLocalDesbloqueado(localConcluido);

    if (!localSalvo) {
        puzzleAbertoAtivo = true;
        atualizarStatusPuzzle(
            t("Não foi possível salvar o desbloqueio. Verifique sua conexão e tente novamente."),
            false
        );
        return;
    }

    atualizarPinDesbloqueado(localConcluido.id);
    atualizarProgresso();

    setTimeout(() => {
        fecharPuzzleModal();
        abrirInformacoesLocal(localConcluido);
    }, 650);
}

/* =========================================================
   REGISTRAR LOCAL DESBLOQUEADO
========================================================= */

async function registrarLocalDesbloqueado(local) {
    const usuario = auth.currentUser;

    if (!usuario) {
        console.error("Não foi possível registrar o local: usuário não autenticado.");
        return false;
    }

    if (locaisDesbloqueadosFirebase.includes(local.id)) {
        return true;
    }

    locaisDesbloqueadosFirebase.push(local.id);

    try {
        await updateDoc(
            doc(db, "usuarios", usuario.uid),
            {
                locaisDesbloqueados: locaisDesbloqueadosFirebase
            }
        );

        console.log("Local desbloqueado salvo no Firestore:", local.id);
        return true;
    } catch (erro) {
        console.error("Erro ao salvar local desbloqueado:", erro);

        locaisDesbloqueadosFirebase = locaisDesbloqueadosFirebase.filter(
            (id) => id !== local.id
        );

        return false;
    }
}

/* =========================================================
   ATUALIZAR PIN DESBLOQUEADO
========================================================= */

function atualizarPinDesbloqueado(id) {
    const marcador = document.querySelector(`.marcador-local[data-local-id="${id}"]`);
    marcador?.classList.add("desbloqueado");
}

/* =========================================================
   STATUS DO PUZZLE
========================================================= */

function atualizarStatusPuzzle(texto, sucesso = false) {
    if (!puzzleStatus) {
        return;
    }

    puzzleStatus.textContent = t(texto);
    puzzleStatus.classList.toggle("sucesso", sucesso);
}

/* =========================================================
   EMBARALHAR NOVAMENTE
========================================================= */

if (puzzleEmbaralhar) {
    puzzleEmbaralhar.addEventListener("click", () => {
        if (!localSelecionado || !puzzleAbertoAtivo) {
            return;
        }

        if (localJaDesbloqueado(localSelecionado.id)) {
            const localAtual = localSelecionado;
            fecharPuzzleModal();
            abrirInformacoesLocal(localAtual);
            return;
        }

        if (window.BVenturePuzzles && typeof window.BVenturePuzzles.embaralhar === "function") {
            window.BVenturePuzzles.embaralhar();
        }
    });
}

/* =========================================================
   FECHAR PUZZLE
========================================================= */

function fecharPuzzleModal() {
    if (!puzzleModal) {
        return;
    }

    puzzleAbertoAtivo = false;

    if (window.BVenturePuzzles && typeof window.BVenturePuzzles.limpar === "function") {
        window.BVenturePuzzles.limpar();
    }

    puzzleModal.classList.remove("aberto");
    puzzleModal.setAttribute("aria-hidden", "true");
}

if (fecharPuzzle) {
    fecharPuzzle.addEventListener("click", fecharPuzzleModal);
}

/* =========================================================
   ABRIR INFORMAÇÕES DO LOCAL
========================================================= */

function abrirInformacoesLocal(local) {
    if (!local || !infoLocalModal) {
        return;
    }

    if (!localJaDesbloqueado(local.id)) {
        console.warn("BVenture: tentativa de acessar informações de um local bloqueado.");
        return;
    }

    pararGaleriaAutomatica();
    localSelecionado = local;

    if (infoLocalNome) {
        infoLocalNome.textContent = local.nome || "";
    }

    if (infoLocalCategoria) {
        infoLocalCategoria.textContent = t(local.categoria || "");
    }

    if (infoLocalHistoria) {
        infoLocalHistoria.textContent = t(local.historia || "");
    }

    if (infoLocalCuriosidade) {
        infoLocalCuriosidade.textContent = t(local.voceSabia || "");
    }

    if (infoLocalVisita) {
        infoLocalVisita.textContent = t(local.visita || "");
    }

    if (infoLocalAcessibilidade) {
        infoLocalAcessibilidade.textContent = t(local.acessibilidade || "");
    }

    if (infoLocalDica) {
        infoLocalDica.textContent = t(local.dicaBventure || "");
    }

    criarGaleriaInformacoes(local);

    infoLocalModal.classList.add("aberto");
    infoLocalModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("info-local-aberto");
}

/* =========================================================
   PARAR GALERIA AUTOMÁTICA
========================================================= */

function pararGaleriaAutomatica() {
    if (intervaloGaleria) {
        clearInterval(intervaloGaleria);
        intervaloGaleria = null;
    }

    if (timeoutGaleria) {
        clearTimeout(timeoutGaleria);
        timeoutGaleria = null;
    }
}

/* =========================================================
   DESCOBRIR QUAL IMAGEM ESTÁ VISÍVEL
========================================================= */

function obterIndiceGaleriaAtual() {
    if (!infoGaleria) {
        return 0;
    }

    const largura = infoGaleria.clientWidth;
    if (largura <= 0) {
        return 0;
    }

    return Math.round(infoGaleria.scrollLeft / largura);
}

/* =========================================================
   IR PARA UMA IMAGEM DA GALERIA
========================================================= */

function irParaImagemGaleria(indice) {
    if (!infoGaleria) {
        return;
    }

    const slides = infoGaleria.querySelectorAll(".info-galeria-slide");
    if (slides.length === 0) {
        return;
    }

    const indiceSeguro = Math.max(0, Math.min(slides.length - 1, indice));
    const slideDestino = slides[indiceSeguro];

    slideDestino.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "start"
    });

    atualizarIndicadorGaleria(indiceSeguro);
}

/* =========================================================
   INICIAR GALERIA AUTOMÁTICA
========================================================= */

function iniciarGaleriaAutomatica() {
    pararGaleriaAutomatica();

    if (!infoGaleria) {
        return;
    }

    const slides = infoGaleria.querySelectorAll(".info-galeria-slide");
    if (slides.length <= 1) {
        return;
    }

    intervaloGaleria = setInterval(() => {
        if (!infoLocalModal?.classList.contains("aberto")) {
            return;
        }

        const atual = obterIndiceGaleriaAtual();
        const proximo = atual >= slides.length - 1 ? 0 : atual + 1;

        irParaImagemGaleria(proximo);
    }, TEMPO_TROCA_GALERIA);
}

/* =========================================================
   REINICIAR CONTAGEM AUTOMÁTICA
========================================================= */

function reiniciarGaleriaAutomatica() {
    pararGaleriaAutomatica();

    timeoutGaleria = setTimeout(() => {
        iniciarGaleriaAutomatica();
    }, TEMPO_TROCA_GALERIA);
}

/* =========================================================
   CRIAR GALERIA DE IMAGENS
========================================================= */

function criarGaleriaInformacoes(local) {
    if (!infoGaleria) {
        return;
    }

    infoGaleria.innerHTML = "";

    const imagens = Array.isArray(local.imagens?.galeria)
        ? local.imagens.galeria
        : [];

    imagens.forEach((caminhoImagem, indice) => {
        const slide = document.createElement("div");
        slide.className = "info-galeria-slide";

        const imagem = document.createElement("img");
        imagem.src = caminhoImagem;
        imagem.alt = `${local.nome} — ${t("imagem")} ${indice + 2}`;
        imagem.loading = "lazy";
        imagem.draggable = false;

        slide.appendChild(imagem);
        infoGaleria.appendChild(slide);
    });

    requestAnimationFrame(() => {
        infoGaleria.scrollLeft = 0;
        atualizarIndicadorGaleria(0);
        iniciarGaleriaAutomatica();
    });
}

/* =========================================================
   ATUALIZAR INDICADORES DA GALERIA
========================================================= */

function atualizarIndicadorGaleria(indiceAtivo) {
    if (!infoGaleriaIndicadores) {
        return;
    }

    const indicadores = infoGaleriaIndicadores.querySelectorAll("span");

    indicadores.forEach((indicador, indice) => {
        indicador.classList.toggle("ativo", indice === indiceAtivo);
    });
}

/* =========================================================
   DETECTAR FOTO VISÍVEL DURANTE O SCROLL
========================================================= */

if (infoGaleria) {
    infoGaleria.addEventListener(
        "scroll",
        () => {
            const largura = infoGaleria.clientWidth;
            if (largura <= 0) {
                return;
            }

            const indice = Math.round(infoGaleria.scrollLeft / largura);
            atualizarIndicadorGaleria(indice);
        },
        {
            passive: true
        }
    );
}

/* =========================================================
   INTERAÇÃO MANUAL COM A GALERIA
========================================================= */

if (infoGaleria) {
    infoGaleria.addEventListener(
        "pointerdown",
        () => {
            pararGaleriaAutomatica();
        },
        {
            passive: true
        }
    );

    infoGaleria.addEventListener(
        "pointerup",
        () => {
            reiniciarGaleriaAutomatica();
        },
        {
            passive: true
        }
    );

    infoGaleria.addEventListener(
        "pointercancel",
        () => {
            reiniciarGaleriaAutomatica();
        },
        {
            passive: true
        }
    );
}

/* =========================================================
   FECHAR INFORMAÇÕES
========================================================= */

function fecharInformacoesLocal() {
    if (!infoLocalModal) {
        return;
    }

    pararGaleriaAutomatica();
    infoLocalModal.classList.remove("aberto");
    infoLocalModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("info-local-aberto");
}

if (fecharInfoLocal) {
    fecharInfoLocal.addEventListener("click", fecharInformacoesLocal);
}

if (fecharInfoLocalFundo) {
    fecharInfoLocalFundo.addEventListener("click", fecharInformacoesLocal);
}

/* =========================================================
   ACESSAR MISSÃO EXTRA
========================================================= */

function acessarMissaoExtraDoLocal() {
    if (!localSelecionado) {
        console.error("BVenture: nenhum local selecionado para a missão extra.");
        return;
    }

    const idLocal = localSelecionado.id;

    if (missoesExtrasConcluidasFirebase.includes(idLocal)) {
        console.log("BVenture: missão extra já concluída:", idLocal);
        return;
    }

    const destino = `missao-extra.html?local=${encodeURIComponent(idLocal)}`;

    if (typeof mostrarLoading === "function") {
        mostrarLoading();
    }

    setTimeout(() => {
        window.location.href = destino;
    }, 700);
}

if (acessarMissaoExtra) {
    acessarMissaoExtra.addEventListener("click", acessarMissaoExtraDoLocal);
}

/* =========================================================
   PROGRESSO DO MAPA
========================================================= */

function atualizarProgresso() {
    if (
        typeof pontosTuristicos === "undefined" ||
        !Array.isArray(pontosTuristicos)
    ) {
        return;
    }

    const desbloqueados = obterLocaisDesbloqueados();
    const total = pontosTuristicos.length;

    const quantidade = desbloqueados.filter((id) =>
        pontosTuristicos.some((local) => local.id === id)
    ).length;

    const porcentagem = total > 0
        ? Math.round((quantidade / total) * 100)
        : 0;

    if (mapaPorcentagem) {
        mapaPorcentagem.textContent = `${porcentagem}%`;
    }
}

/* =========================================================
   VOLTAR PARA MISSÕES
========================================================= */

if (botaoVoltar) {
    botaoVoltar.addEventListener("click", () => {
        sessionStorage.setItem("bventureTela", "missoes");
        botaoVoltar.disabled = true;

        if (typeof mostrarLoading === "function") {
            mostrarLoading();
        }

        setTimeout(() => {
            window.location.href = "app.html";
        }, 700);
    });
}

/* =========================================================
   TECLA ESC
========================================================= */

document.addEventListener("keydown", (evento) => {
    if (evento.key !== "Escape") {
        return;
    }

    if (infoLocalModal?.classList.contains("aberto")) {
        fecharInformacoesLocal();
        return;
    }

    if (puzzleModal?.classList.contains("aberto")) {
        fecharPuzzleModal();
        return;
    }

    if (modal?.classList.contains("aberto")) {
        fecharModal();
    }
});

/* =========================================================
   PÁGINA SENDO FECHADA / RECARREGADA
========================================================= */

window.addEventListener("beforeunload", () => {
    pararGaleriaAutomatica();
});

/* =========================================================
   PÁGINA FICOU OCULTA
========================================================= */

document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        pararGaleriaAutomatica();
        return;
    }

    if (infoLocalModal?.classList.contains("aberto")) {
        iniciarGaleriaAutomatica();
    }
});

/* =========================================================
   FIM — MAPA BVENTURE
========================================================= */