
/* ==========================================
   BVENTURE — EXPLORE PERTO DE VOCÊ
   Recomendações e localização compartilhada
========================================== */

/* ==========================================
   BVENTURE — LOADING DAS RECOMENDAÇÕES
========================================== */

let carregamentoRecomendacoesAtivo = false;
let timeoutCarregamentoRecomendacoes = null;

function iniciarLoadingRecomendacoes() {
    if (carregamentoRecomendacoesAtivo) return;

    carregamentoRecomendacoesAtivo = true;

    if (typeof mostrarLoading === "function") {
        mostrarLoading("Buscando pontos turísticos próximos...");
    }

    clearTimeout(timeoutCarregamentoRecomendacoes);

    // Evita que o loading fique preso na tela
    timeoutCarregamentoRecomendacoes = setTimeout(() => {
        finalizarLoadingRecomendacoes();
    }, 15000);
}

function finalizarLoadingRecomendacoes() {
    if (!carregamentoRecomendacoesAtivo) return;

    carregamentoRecomendacoesAtivo = false;

    clearTimeout(timeoutCarregamentoRecomendacoes);
    timeoutCarregamentoRecomendacoes = null;

    if (typeof esconderLoading === "function") {
        esconderLoading();
    }
}


(() => {
    "use strict";

    const LIMITE = 5;
    const ATUALIZACAO_MS = 60000;
    const SVG_NS = "http://www.w3.org/2000/svg";

    const container = document.getElementById(
        "recomendacoesProximas"
    );

    if (!container) return;

    let ultimaAtualizacao = 0;
    let carregando = false;
    let permissaoLocalizacao = null;
    let ultimaPosicao = null;

    // Se existe um mapa, ele controla o GPS.
    const mapaPresente = Boolean(
        document.getElementById("mapa")
    );

    /* ==========================================
       HEROICONS
    ========================================== */

    function criarIcone(tipo, tamanho = 20) {
        const svg = document.createElementNS(
            SVG_NS,
            "svg"
        );

        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", tamanho);
        svg.setAttribute("height", tamanho);
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.8");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");

        svg.classList.add("bv-heroicon");

        const caminhos = {
            localizacao: [
                "M12 21s7.5-4.5 7.5-11.25a7.5 7.5 0 1 0-15 0C4.5 16.5 12 21 12 21Z",
                "M12 12.75a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
            ],
            seta: [
                "M5 12h14",
                "m13 6 6 6-6 6"
            ]
        };

        (caminhos[tipo] || []).forEach(d => {
            const path = document.createElementNS(
                SVG_NS,
                "path"
            );

            path.setAttribute("d", d);
            svg.appendChild(path);
        });

        return svg;
    }

    /* ==========================================
       CÁLCULO DE DISTÂNCIA
    ========================================== */

    function calcularDistancia(lat1, lon1, lat2, lon2) {
        const R = 6371000;
        const rad = Math.PI / 180;

        const dLat = (lat2 - lat1) * rad;
        const dLon = (lon2 - lon1) * rad;

        const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * rad) *
            Math.cos(lat2 * rad) *
            Math.sin(dLon / 2) ** 2;

        return 2 * R * Math.asin(
            Math.min(1, Math.sqrt(a))
        );
    }

    function formatarDistancia(metros) {
        if (metros < 1000) {
            return `${Math.round(metros)} m`;
        }

        return `${(metros / 1000).toLocaleString(
            "pt-BR",
            { maximumFractionDigits: 1 }
        )} km`;
    }

    /* ==========================================
       LIMPAR INDICADORES
    ========================================== */

    function limparIndicadores() {
        container.parentElement
            ?.querySelectorAll(
                ".bv-recomendacoes-indicadores"
            )
            .forEach(elemento => elemento.remove());
    }

    /* ==========================================
       MENSAGENS
    ========================================== */

    function mostrarMensagem(
        mensagem,
        botao = false
    ) {
        limparIndicadores();
        container.replaceChildren();

        const texto = document.createElement("p");
        texto.className = "bv-recomendacoes-mensagem";
        texto.textContent = mensagem;

        container.appendChild(texto);

        if (botao) {
            const atualizar = document.createElement(
                "button"
            );

            atualizar.type = "button";
            atualizar.className =
                "bv-recomendacoes-botao";

            atualizar.textContent =
                "Ativar localização";

            atualizar.addEventListener(
                "click",
                solicitarLocalizacao
            );

            container.appendChild(atualizar);
        }
    }

    /* ==========================================
       CRIAR CARD
    ========================================== */

    function criarCard(local) {
        const card = document.createElement("a");

        card.className = "bv-recomendacao-card";
        card.href = "mapa.html";

        const imagem = document.createElement("img");

        imagem.src = local.imagens?.principal || "";
        imagem.alt = local.nome;
        imagem.loading = "lazy";

        const conteudo = document.createElement("div");
        conteudo.className =
            "bv-recomendacao-conteudo";

        const nome = document.createElement("strong");
        nome.textContent = local.nome;

        const distancia = document.createElement(
            "span"
        );

        distancia.className =
            "bv-recomendacao-distancia";

        const textoDistancia =
            document.createElement("span");

        textoDistancia.textContent =
            `A ${formatarDistancia(local.distancia)}`;

        distancia.append(
            criarIcone("localizacao", 17),
            textoDistancia
        );

        const explorar = document.createElement(
            "span"
        );

        explorar.className =
            "bv-recomendacao-explorar";

        const textoExplorar =
            document.createElement("span");

        textoExplorar.textContent = "Ver no mapa";

        explorar.append(
            textoExplorar,
            criarIcone("seta", 16)
        );

        conteudo.append(
            nome,
            distancia,
            explorar
        );

        card.append(imagem, conteudo);

        card.addEventListener("click", () => {
            sessionStorage.setItem(
                "bvLocalRecomendado",
                String(local.id)
            );
        });

        return card;
    }

    /* ==========================================
       EXIBIR RECOMENDAÇÕES
    ========================================== */

    function exibirRecomendacoes(
        latitude,
        longitude
    ) {
        if (
            typeof pontosTuristicos === "undefined" ||
            !Array.isArray(pontosTuristicos)
        ) {
            mostrarMensagem(
                "Locais turísticos indisponíveis."
            );

            return;
        }

        const proximos = pontosTuristicos
            .filter(local => {
                if (
                    !Array.isArray(
                        local.coordenadasMapa
                    ) ||
                    local.coordenadasMapa.length !== 2
                ) {
                    return false;
                }

                return local.coordenadasMapa.every(
                    coordenada =>
                        Number.isFinite(
                            Number(coordenada)
                        )
                );
            })
            .map(local => {
                const [lon, lat] =
                    local.coordenadasMapa.map(Number);

                return {
                    ...local,
                    distancia: calcularDistancia(
                        latitude,
                        longitude,
                        lat,
                        lon
                    )
                };
            })
            .sort(
                (a, b) => a.distancia - b.distancia
            )
            .slice(0, LIMITE);

        limparIndicadores();
        container.replaceChildren();

        if (!proximos.length) {
            mostrarMensagem(
                "Nenhum ponto turístico cadastrado."
            );

            return;
        }

        proximos.forEach(local => {
            container.appendChild(
                criarCard(local)
            );
        });

        /* ==================================
           INDICADORES DO CARROSSEL
        ================================== */

        const indicadores =
            document.createElement("div");

        indicadores.className =
            "bv-recomendacoes-indicadores";

        const bolinhas = proximos.map(
            (_, indice) => {
                const bolinha =
                    document.createElement("span");

                if (indice === 0) {
                    bolinha.classList.add("ativo");
                }

                indicadores.appendChild(bolinha);

                return bolinha;
            }
        );

        container.insertAdjacentElement(
            "afterend",
            indicadores
        );

        /* ==================================
           ATUALIZAR INDICADORES
        ================================== */

        container.onscroll = () => {
            const primeiroCard =
                container.querySelector(
                    ".bv-recomendacao-card"
                );

            if (!primeiroCard) return;

            const largura =
                primeiroCard
                    .getBoundingClientRect()
                    .width;

            const gap = parseFloat(
                getComputedStyle(container).gap
            ) || 0;

            const indice = Math.min(
                proximos.length - 1,
                Math.max(
                    0,
                    Math.round(
                        container.scrollLeft /
                        (largura + gap)
                    )
                )
            );

            bolinhas.forEach(
                (bolinha, i) => {
                    bolinha.classList.toggle(
                        "ativo",
                        i === indice
                    );
                }
            );
        };
    }

    /* ==========================================
       RECEBER LOCALIZAÇÃO
    ========================================== */

    function receberLocalizacao(
        latitude,
        longitude
    ) {
        latitude = Number(latitude);
        longitude = Number(longitude);

        if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
        ) {
            return;
        }

        ultimaPosicao = {
            latitude,
            longitude
        };

        ultimaAtualizacao = Date.now();
        carregando = false;

        exibirRecomendacoes(
            latitude,
            longitude
        );
    }

    /* ==========================================
       GPS DA PÁGINA INICIAL
    ========================================== */

    function atualizarRecomendacoes() {
        // O mapa já possui seu próprio monitoramento.
        if (mapaPresente) return;

        if (carregando) return;

        if (!navigator.geolocation) {
            mostrarMensagem(
                "Seu dispositivo não oferece suporte à localização."
            );

            return;
        }

        carregando = true;

        mostrarMensagem(
            "Buscando lugares próximos..."
        );

        navigator.geolocation.getCurrentPosition(
            posicao => {
                receberLocalizacao(
                    posicao.coords.latitude,
                    posicao.coords.longitude
                );
            },
            erro => {
                carregando = false;

                if (erro.code === 1) {
                    mostrarMensagem(
                        "Localização não autorizada. Verifique as permissões do navegador.",
                        true
                    );
                } else if (erro.code === 2) {
                    mostrarMensagem(
                        "Localização indisponível no momento.",
                        true
                    );
                } else if (erro.code === 3) {
                    mostrarMensagem(
                        "A localização demorou para responder.",
                        true
                    );
                } else {
                    mostrarMensagem(
                        "Não foi possível obter sua localização.",
                        true
                    );
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 30000
            }
        );
    }

    /* ==========================================
       CONSULTAR PERMISSÃO
    ========================================== */

    async function consultarPermissao() {
        if (!navigator.geolocation) {
            return "unsupported";
        }

        if (!navigator.permissions?.query) {
            return "unknown";
        }

        try {
            if (!permissaoLocalizacao) {
                permissaoLocalizacao =
                    await navigator.permissions.query({
                        name: "geolocation"
                    });
            }

            return permissaoLocalizacao.state;
        } catch (erro) {
            console.warn(
                "Não foi possível consultar a permissão:",
                erro
            );

            return "unknown";
        }
    }

    /* ==========================================
       SOLICITAR LOCALIZAÇÃO
    ========================================== */

    async function solicitarLocalizacao() {
        if (!navigator.geolocation) {
            mostrarMensagem(
                "Localização indisponível neste dispositivo."
            );

            return;
        }

        const estado = await consultarPermissao();

        if (estado === "denied") {
            mostrarMensagem(
                "A localização está bloqueada. Libere a permissão nas configurações do navegador.",
                true
            );

            return;
        }

        // Quando existe um controlador compartilhado,
        // ele é responsável pelo popup personalizado.
        if (window.BventureLocalizacao) {
            if (estado === "granted") {
                atualizarRecomendacoes();
            } else {
                window.BventureLocalizacao.abrir();
            }

            return;
        }

        // Se o mapa controla o GPS, abrir o popup
        // já existente, sem solicitar outro GPS.
        if (mapaPresente) {
            const modal = document.getElementById(
                "localizacaoModal"
            );

            if (modal) {
                modal.classList.add(
                    "aberto",
                    "preparando-popup"
                );

                modal.setAttribute(
                    "aria-hidden",
                    "false"
                );

                requestAnimationFrame(() => {
                    modal.classList.add(
                        "popup-entrando"
                    );
                });
            }

            return;
        }

        // Na página inicial, sem controlador
        // compartilhado, a ação parte do botão.
        // O navegador poderá apresentar sua
        // solicitação oficial de permissão.
        atualizarRecomendacoes();
    }

    /* ==========================================
       INICIAR RECOMENDAÇÕES
    ========================================== */

    async function iniciarRecomendacoes() {
        if (!navigator.geolocation) {
            mostrarMensagem(
                "Localização não disponível neste dispositivo."
            );

            return;
        }

        // Quando o mapa existe, aguardamos
        // a localização compartilhada por ele.
        if (mapaPresente) {
            mostrarMensagem(
                "Aguardando localização do jogador..."
            );

            return;
        }

        const estado = await consultarPermissao();

        if (estado === "granted") {
            atualizarRecomendacoes();
        } else if (estado === "denied") {
            mostrarMensagem(
                "Localização bloqueada nas configurações do navegador.",
                true
            );
        } else {
            mostrarMensagem(
                "Ative sua localização para descobrir lugares próximos.",
                true
            );
        }

        if (permissaoLocalizacao) {
            permissaoLocalizacao.onchange = () => {
                if (
                    permissaoLocalizacao.state ===
                    "granted"
                ) {
                    atualizarRecomendacoes();
                } else if (
                    permissaoLocalizacao.state ===
                    "denied"
                ) {
                    mostrarMensagem(
                        "Localização bloqueada nas configurações do navegador.",
                        true
                    );
                }
            };
        }
    }

    /* ==========================================
       LOCALIZAÇÃO COMPARTILHADA PELO MAPA
    ========================================== */

    // IMPORTANTE:
    // O mapa.js envia o evento pelo window.
    // Por isso, escutamos pelo window também.

    window.addEventListener(
        "bventure:localizacao",
        evento => {
            if (!evento.detail) return;

            const {
                latitude,
                longitude
            } = evento.detail;

            receberLocalizacao(
                latitude,
                longitude
            );
        }
    );

    /* ==========================================
       RETORNO AO APLICATIVO
    ========================================== */

    document.addEventListener(
        "visibilitychange",
        async () => {
            if (document.hidden) return;

            if (
                Date.now() - ultimaAtualizacao <
                ATUALIZACAO_MS
            ) {
                return;
            }

            // O mapa já acompanha o GPS.
            if (mapaPresente) return;

            const estado = await consultarPermissao();

            // Nunca solicita GPS automaticamente
            // se a permissão ainda não foi concedida.
            if (estado === "granted") {
                atualizarRecomendacoes();
            }
        }
    );

    /* ==========================================
       INICIALIZAÇÃO
    ========================================== */

    iniciarRecomendacoes();

})();
