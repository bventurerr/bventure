/* ==========================================
   BVENTURE — EXPLORE PERTO DE VOCÊ
   Recomendações apenas na tela inicial,
   palco em camadas (1 frente / 2 atrás) e loop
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
  const INTERVALO_LOOP_MS = 4500;
  const PAUSA_APOS_TOQUE_MS = 6000;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const mapaPresente = Boolean(document.getElementById("mapa"));
  const container = document.getElementById("recomendacoesProximas");

  if (!container) return;

  // Se estiver na tela do mapa, remove/esconde qualquer bloco de recomendações
  if (mapaPresente) {
    const wrapperMapa =
      container.closest(".bv-explore-perto") || container.parentElement;
    wrapperMapa
      ?.querySelectorAll(
        ".bv-recomendacoes-indicadores, .bv-recomendacoes-nav, .bv-mapa-rec-fechar, .bv-mapa-rec-reabrir",
      )
      .forEach((elemento) => elemento.remove());
    if (wrapperMapa && wrapperMapa !== document.body) {
      wrapperMapa.remove();
    } else {
      container.remove();
    }
    return;
  }

  let ultimaAtualizacao = 0;
  let carregando = false;
  let permissaoLocalizacao = null;
  let ultimaPosicao = null;

  // Estado do palco em camadas + loop
  let indiceAtual = 0;
  let bolinhasAtuais = [];
  let timerLoop = null;
  let timerRetomada = null;
  let timerSaidaCard = null;
  let pausado = false;
  let pointerAtivo = false;
  let inicioX = 0;
  let deltaX = 0;
  let arrastou = false;

  /* ==========================================
       HEROICONS
    ========================================== */

  function criarIcone(tipo, tamanho = 20) {
    const svg = document.createElementNS(SVG_NS, "svg");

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
        "M12 12.75a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
      ],
      seta: ["M5 12h14", "m13 6 6 6-6 6"],
    };

    (caminhos[tipo] || []).forEach((d) => {
      const path = document.createElementNS(SVG_NS, "path");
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
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;

    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function formatarDistancia(metros) {
    if (metros < 1000) {
      return `${Math.round(metros)} m`;
    }

    return `${(metros / 1000).toLocaleString("pt-BR", {
      maximumFractionDigits: 1,
    })} km`;
  }

  /* ==========================================
       LOOP E CONTROLES
    ========================================== */

  function pararLoop() {
    clearInterval(timerLoop);
    timerLoop = null;
  }

  function agendarRetomada(ms = PAUSA_APOS_TOQUE_MS) {
    clearTimeout(timerRetomada);
    timerRetomada = setTimeout(() => {
      pausado = false;
      iniciarLoop();
    }, ms);
  }

  function iniciarLoop() {
    pararLoop();
    if (document.hidden || pausado) return;

    const total = container.querySelectorAll(".bv-recomendacao-card").length;
    if (total <= 1) return;

    timerLoop = setInterval(() => {
      aplicarCamadas(indiceAtual + 1);
    }, INTERVALO_LOOP_MS);
  }

  function limparControles() {
    pararLoop();
    clearTimeout(timerRetomada);
    clearTimeout(timerSaidaCard);
    timerRetomada = null;
    timerSaidaCard = null;
    bolinhasAtuais = [];

    const escopo =
      container.closest(".bv-explore-perto") || container.parentElement;

    escopo
      ?.querySelectorAll(".bv-recomendacoes-indicadores, .bv-recomendacoes-nav")
      .forEach((elemento) => elemento.remove());
  }

  /* ==========================================
       MENSAGENS
    ========================================== */

  function mostrarMensagem(mensagem, botao = false) {
    limparControles();
    container.classList.add("is-mensagem");
    container.classList.remove("is-arrastando");
    container.replaceChildren();

    const texto = document.createElement("p");
    texto.className = "bv-recomendacoes-mensagem";
    texto.textContent = mensagem;
    container.appendChild(texto);

    if (botao) {
      const atualizar = document.createElement("button");
      atualizar.type = "button";
      atualizar.className = "bv-recomendacoes-botao";
      atualizar.textContent = "Ativar localização";
      atualizar.addEventListener("click", solicitarLocalizacao);
      container.appendChild(atualizar);
    }
  }

  /* ==========================================
       PALCO EM CAMADAS (1 FRENTE / 2 ATRÁS)
    ========================================== */

  function aplicarCamadas(novoIndice) {
    const cards = [...container.querySelectorAll(".bv-recomendacao-card")];
    const total = cards.length;
    if (!total) return;

    const cardAnterior = container.querySelector(".bv-recomendacao-card.ativo");
    indiceAtual = ((novoIndice % total) + total) % total;

    clearTimeout(timerSaidaCard);
    cards.forEach((card) => card.classList.remove("saindo"));

    if (cardAnterior && cardAnterior !== cards[indiceAtual]) {
      cardAnterior.classList.add("saindo");
      timerSaidaCard = setTimeout(() => {
        cardAnterior.classList.remove("saindo");
      }, 420);
    }

    cards.forEach((card, i) => {
      card.style.setProperty("--drag-x", "0px");
      card.classList.remove("ativo", "esq", "dir", "fundo");

      const diff = (i - indiceAtual + total) % total;
      if (diff === 0) {
        card.classList.add("ativo");
      } else if (diff === total - 1) {
        card.classList.add("esq");
      } else if (diff === 1) {
        card.classList.add("dir");
      } else {
        card.classList.add("fundo");
      }
    });

    bolinhasAtuais.forEach((dot, i) => {
      dot.classList.toggle("ativo", i === indiceAtual);
    });
  }

  function configurarPalcoGestos() {
    const cards = [...container.querySelectorAll(".bv-recomendacao-card")];

    container.onpointerdown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      pointerAtivo = true;
      pausado = true;
      pararLoop();
      clearTimeout(timerRetomada);
      inicioX = e.clientX;
      deltaX = 0;
      arrastou = false;
      container.classList.add("is-arrastando");
    };

    container.onpointermove = (e) => {
      if (!pointerAtivo) return;
      deltaX = e.clientX - inicioX;
      if (Math.abs(deltaX) > 10) arrastou = true;

      const ativo = container.querySelector(".bv-recomendacao-card.ativo");
      if (ativo) {
        ativo.style.setProperty("--drag-x", `${deltaX * 0.65}px`);
      }
    };

    const soltar = () => {
      if (!pointerAtivo) return;
      pointerAtivo = false;
      container.classList.remove("is-arrastando");

      if (deltaX < -42) {
        aplicarCamadas(indiceAtual + 1);
      } else if (deltaX > 42) {
        aplicarCamadas(indiceAtual - 1);
      } else {
        aplicarCamadas(indiceAtual);
      }

      deltaX = 0;
      agendarRetomada(PAUSA_APOS_TOQUE_MS);
      setTimeout(() => {
        arrastou = false;
      }, 90);
    };

    container.onpointerup = soltar;
    container.onpointercancel = soltar;

    container.onmouseenter = () => {
      pausado = true;
      pararLoop();
    };

    container.onmouseleave = () => {
      if (!pointerAtivo) {
        pausado = false;
        iniciarLoop();
      }
    };

    cards.forEach((card, i) => {
      card.addEventListener("click", (e) => {
        if (arrastou) {
          e.preventDefault();
          return;
        }

        if (!card.classList.contains("ativo")) {
          e.preventDefault();
          pausado = true;
          pararLoop();
          aplicarCamadas(i);
          agendarRetomada(PAUSA_APOS_TOQUE_MS);
          return;
        }

        const id = card.dataset.localId;
        if (id) {
          sessionStorage.setItem("bvLocalRecomendado", id);
        }
      });
    });
  }

  /* ==========================================
       CRIAR CARD
    ========================================== */

  function criarCard(local) {
    const card = document.createElement("a");
    card.className = "bv-recomendacao-card";
    card.href = "mapa.html";
    card.dataset.localId = String(local.id);

    const imagem = document.createElement("img");
    imagem.src = local.imagens?.principal || "";
    imagem.alt = local.nome;
    imagem.loading = "lazy";

    const conteudo = document.createElement("div");
    conteudo.className = "bv-recomendacao-conteudo";

    const nome = document.createElement("strong");
    nome.textContent = local.nome;

    const distancia = document.createElement("span");
    distancia.className = "bv-recomendacao-distancia";

    const textoDistancia = document.createElement("span");
    textoDistancia.textContent = `A ${formatarDistancia(local.distancia)}`;
    distancia.append(criarIcone("localizacao", 17), textoDistancia);

    const explorar = document.createElement("span");
    explorar.className = "bv-recomendacao-explorar";

    const textoExplorar = document.createElement("span");
    textoExplorar.textContent = "Ver no mapa";
    explorar.append(textoExplorar, criarIcone("seta", 16));

    conteudo.append(nome, distancia, explorar);
    card.append(imagem, conteudo);

    return card;
  }

  /* ==========================================
       EXIBIR RECOMENDAÇÕES
    ========================================== */

  function exibirRecomendacoes(latitude, longitude) {
    if (
      typeof pontosTuristicos === "undefined" ||
      !Array.isArray(pontosTuristicos)
    ) {
      mostrarMensagem("Locais turísticos indisponíveis.");
      return;
    }

    const proximos = pontosTuristicos
      .filter((local) => {
        if (
          !Array.isArray(local.coordenadasMapa) ||
          local.coordenadasMapa.length !== 2
        ) {
          return false;
        }

        return local.coordenadasMapa.every((coordenada) =>
          Number.isFinite(Number(coordenada)),
        );
      })
      .map((local) => {
        const [lon, lat] = local.coordenadasMapa.map(Number);
        return {
          ...local,
          distancia: calcularDistancia(latitude, longitude, lat, lon),
        };
      })
      .sort((a, b) => a.distancia - b.distancia)
      .slice(0, LIMITE);

    limparControles();
    container.replaceChildren();

    if (!proximos.length) {
      mostrarMensagem("Nenhum ponto turístico cadastrado.");
      return;
    }

    container.classList.remove("is-mensagem");
    proximos.forEach((local) => container.appendChild(criarCard(local)));

    const barraNav = document.createElement("div");
    barraNav.className = "bv-recomendacoes-nav";

    const btnVoltar = document.createElement("button");
    btnVoltar.type = "button";
    btnVoltar.className = "bv-rec-seta";
    btnVoltar.setAttribute("aria-label", "Local anterior");
    btnVoltar.textContent = "‹";
    btnVoltar.addEventListener("click", () => {
      pausado = true;
      pararLoop();
      aplicarCamadas(indiceAtual - 1);
      agendarRetomada(PAUSA_APOS_TOQUE_MS);
    });

    const indicadores = document.createElement("div");
    indicadores.className = "bv-recomendacoes-indicadores";

    bolinhasAtuais = proximos.map((_, indice) => {
      const bolinha = document.createElement("span");
      if (indice === 0) bolinha.classList.add("ativo");
      bolinha.addEventListener("click", () => {
        pausado = true;
        pararLoop();
        aplicarCamadas(indice);
        agendarRetomada(PAUSA_APOS_TOQUE_MS);
      });
      indicadores.appendChild(bolinha);
      return bolinha;
    });

    const btnAvancar = document.createElement("button");
    btnAvancar.type = "button";
    btnAvancar.className = "bv-rec-seta";
    btnAvancar.setAttribute("aria-label", "Próximo local");
    btnAvancar.textContent = "›";
    btnAvancar.addEventListener("click", () => {
      pausado = true;
      pararLoop();
      aplicarCamadas(indiceAtual + 1);
      agendarRetomada(PAUSA_APOS_TOQUE_MS);
    });

    barraNav.append(btnVoltar, indicadores, btnAvancar);
    container.insertAdjacentElement("afterend", barraNav);

    indiceAtual = 0;
    aplicarCamadas(0);
    configurarPalcoGestos();
    iniciarLoop();
  }

  /* ==========================================
       RECEBER LOCALIZAÇÃO
    ========================================== */

  function receberLocalizacao(latitude, longitude) {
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

    ultimaPosicao = { latitude, longitude };
    ultimaAtualizacao = Date.now();
    carregando = false;

    exibirRecomendacoes(latitude, longitude);
  }

  /* ==========================================
       GPS DA PÁGINA INICIAL
    ========================================== */

  function atualizarRecomendacoes() {
    if (carregando) return;

    if (!navigator.geolocation) {
      mostrarMensagem("Seu dispositivo não oferece suporte à localização.");
      return;
    }

    carregando = true;
    mostrarMensagem("Buscando lugares próximos...");

    navigator.geolocation.getCurrentPosition(
      (posicao) => {
        receberLocalizacao(posicao.coords.latitude, posicao.coords.longitude);
      },
      (erro) => {
        carregando = false;

        if (erro.code === 1) {
          mostrarMensagem(
            "Localização não autorizada. Verifique as permissões do navegador.",
            true,
          );
        } else if (erro.code === 2) {
          mostrarMensagem("Localização indisponível no momento.", true);
        } else if (erro.code === 3) {
          mostrarMensagem("A localização demorou para responder.", true);
        } else {
          mostrarMensagem("Não foi possível obter sua localização.", true);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 30000,
      },
    );
  }

  /* ==========================================
       CONSULTAR PERMISSÃO
    ========================================== */

  async function consultarPermissao() {
    if (!navigator.geolocation) return "unsupported";
    if (!navigator.permissions?.query) return "unknown";

    try {
      if (!permissaoLocalizacao) {
        permissaoLocalizacao = await navigator.permissions.query({
          name: "geolocation",
        });
      }
      return permissaoLocalizacao.state;
    } catch (erro) {
      console.warn("Não foi possível consultar a permissão:", erro);
      return "unknown";
    }
  }

  /* ==========================================
       SOLICITAR LOCALIZAÇÃO
    ========================================== */

  async function solicitarLocalizacao() {
    if (!navigator.geolocation) {
      mostrarMensagem("Localização indisponível neste dispositivo.");
      return;
    }

    const estado = await consultarPermissao();

    if (estado === "denied") {
      mostrarMensagem(
        "A localização está bloqueada. Libere a permissão nas configurações do navegador.",
        true,
      );
      return;
    }

    if (window.BventureLocalizacao) {
      if (estado === "granted") {
        atualizarRecomendacoes();
      } else {
        window.BventureLocalizacao.abrir();
      }
      return;
    }

    atualizarRecomendacoes();
  }

  /* ==========================================
       INICIAR RECOMENDAÇÕES
    ========================================== */

  async function iniciarRecomendacoes() {
    if (!navigator.geolocation) {
      mostrarMensagem("Localização não disponível neste dispositivo.");
      return;
    }

    const estado = await consultarPermissao();

    if (estado === "granted") {
      atualizarRecomendacoes();
    } else if (estado === "denied") {
      mostrarMensagem(
        "Localização bloqueada nas configurações do navegador.",
        true,
      );
    } else {
      mostrarMensagem(
        "Ative sua localização para descobrir lugares próximos.",
        true,
      );
    }

    if (permissaoLocalizacao) {
      permissaoLocalizacao.onchange = () => {
        if (permissaoLocalizacao.state === "granted") {
          atualizarRecomendacoes();
        } else if (permissaoLocalizacao.state === "denied") {
          mostrarMensagem(
            "Localização bloqueada nas configurações do navegador.",
            true,
          );
        }
      };
    }
  }

  /* ==========================================
       LOCALIZAÇÃO COMPARTILHADA
    ========================================== */

  window.addEventListener("bventure:localizacao", (evento) => {
    if (!evento.detail) return;
    const { latitude, longitude } = evento.detail;
    receberLocalizacao(latitude, longitude);
  });

  /* ==========================================
       RETORNO AO APLICATIVO
    ========================================== */

  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) {
      pararLoop();
      return;
    }

    iniciarLoop();

    if (Date.now() - ultimaAtualizacao < ATUALIZACAO_MS) return;

    const estado = await consultarPermissao();
    if (estado === "granted") {
      atualizarRecomendacoes();
    }
  });

  /* ==========================================
       INICIALIZAÇÃO
    ========================================== */

  iniciarRecomendacoes();
})();
