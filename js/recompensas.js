
/* =========================================================
   BVENTURE — RECOMPENSAS
   PARCEIRO: BOM CAFÉ
   DESCONTO: 15%

   Firebase Auth + Firestore + Google Apps Script
========================================================= */

import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";

import {
  doc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

/* =========================================================
   CONFIGURAÇÃO
========================================================= */

// COLE AQUI A URL DO SEU GOOGLE APPS SCRIPT.
// Ela deve terminar em /exec.

const APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbzfkXYr6j12SqIMitzTVKvOuCjT0tvKBLLd3E1M8v3wWo_h5f9T_kFfsMJs5RXQBHV2/exec";

const RECOMPENSA_ID = "bom-cafe-15";

/* =========================================================
   ELEMENTOS
========================================================= */

const elementos = {
  status: document.getElementById(
    "recompensaBomCafeStatus"
  ),

  requisito: document.getElementById(
    "recompensaBomCafeRequisito"
  ),

  botao: document.getElementById(
    "recompensaBomCafeBotao"
  ),

  feedback: document.getElementById(
    "recompensaBomCafeFeedback"
  ),

  voucher: document.getElementById(
    "recompensaBomCafeVoucher"
  ),

  voucherTexto: document.getElementById(
    "recompensaBomCafeVoucherTexto"
  ),

  codigo: document.getElementById(
    "recompensaBomCafeCodigo"
  )
};

/* =========================================================
   ESTADO
========================================================= */

let usuarioAtual = null;
let locaisDesbloqueados = [];
let voucherAtual = null;

let carregandoProgresso = true;
let carregandoVoucher = true;
let emitindoVoucher = false;

let cancelarProgresso = null;
let cancelarVoucher = null;

let iframeEnvio = null;
let qrImagem = null;

/* =========================================================
   UTILITÁRIOS
========================================================= */

function mostrarMensagem(mensagem) {
  if (elementos.feedback) {
    elementos.feedback.textContent = mensagem;
  }
}

function urlConfigurada() {
  return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/
    .test(APPS_SCRIPT_URL);
}

function criarURLVoucher(codigo) {
  const url = new URL(APPS_SCRIPT_URL);
  url.searchParams.set("codigo", codigo);
  return url.toString();
}

function criarQRCode(url) {
  return (
    "https://api.qrserver.com/v1/create-qr-code/" +
    "?size=240x240&margin=12&data=" +
    encodeURIComponent(url)
  );
}

/* =========================================================
   QR CODE DO VOUCHER
========================================================= */

function atualizarQRCode() {
  if (!elementos.voucher) return;

  if (!qrImagem) {
    qrImagem = document.createElement("img");

    qrImagem.id = "qrCodeBomCafe";
    qrImagem.alt = "QR Code do voucher Bom Café";

    qrImagem.style.width = "180px";
    qrImagem.style.height = "180px";
    qrImagem.style.maxWidth = "100%";
    qrImagem.style.display = "block";
    qrImagem.style.margin = "16px auto";
    qrImagem.style.borderRadius = "12px";
    qrImagem.style.background = "#ffffff";
    qrImagem.style.padding = "8px";

    elementos.voucher.appendChild(qrImagem);
  }

  if (
    !voucherAtual ||
    !voucherAtual.codigoExibicao ||
    !urlConfigurada()
  ) {
    qrImagem.hidden = true;
    return;
  }

  const url = criarURLVoucher(
    voucherAtual.codigoExibicao
  );

  qrImagem.src = criarQRCode(url);
  qrImagem.hidden = false;
}

/* =========================================================
   INTERFACE
========================================================= */

function atualizarRecompensa() {
  if (!elementos.botao) return;

  const carregando =
    carregandoProgresso || carregandoVoucher;

  const possuiLocal =
    locaisDesbloqueados.length >= 1;

  const elegivel =
    !carregando &&
    !!usuarioAtual &&
    possuiLocal;

  const statusVoucher = voucherAtual?.status;

  const emitido =
    statusVoucher === "emitido" ||
    statusVoucher === "resgatado";

  const resgatado =
    statusVoucher === "resgatado";

  let estado = "bloqueado";

  if (carregando) {
    estado = "carregando";
  } else if (resgatado) {
    estado = "resgatado";
  } else if (emitido) {
    estado = "emitido";
  } else if (elegivel) {
    estado = "disponivel";
  }

  /* STATUS */

  if (elementos.status) {
    const textos = {
      carregando: "Verificando...",
      bloqueado: "Bloqueada",
      disponivel: "Disponível",
      emitido: "Voucher emitido",
      resgatado: "Resgatado"
    };

    elementos.status.dataset.status = estado;
    elementos.status.textContent = textos[estado];
  }

  /* REQUISITO */

  if (elementos.requisito) {
    if (carregando) {
      elementos.requisito.textContent =
        "Consultando seu progresso...";
    } else if (!usuarioAtual) {
      elementos.requisito.textContent =
        "Entre na sua conta para acessar recompensas.";
    } else if (!possuiLocal && !emitido) {
      elementos.requisito.textContent =
        "Desbloqueie 1 ponto turístico para liberar o desconto.";
    } else {
      elementos.requisito.textContent =
        "Requisito cumprido! Desconto de 15% na Bom Café.";
    }
  }

  /* BOTÃO */

  elementos.botao.disabled =
    carregando ||
    emitindoVoucher ||
    !elegivel ||
    voucherAtual !== null;

  if (emitindoVoucher) {
    elementos.botao.textContent =
      "Gerando voucher...";
  } else if (resgatado) {
    elementos.botao.textContent =
      "Recompensa resgatada";
  } else if (emitido) {
    elementos.botao.textContent =
      "Voucher já emitido";
  } else if (elegivel) {
    elementos.botao.textContent =
      "Desbloquear recompensa";
  } else {
    elementos.botao.textContent =
      "Recompensa bloqueada";
  }

  /* VOUCHER */

  if (elementos.voucher) {
    elementos.voucher.hidden = !emitido;
  }

  if (emitido) {
    if (elementos.voucherTexto) {
      elementos.voucherTexto.textContent =
        resgatado
          ? "RESGATADO — seu desconto já foi utilizado."
          : "Apresente este QR Code na Bom Café. Seu voucher também será enviado por e-mail.";
    }

    if (elementos.codigo) {
      elementos.codigo.textContent =
        "Código: " +
        (voucherAtual.codigoExibicao || "—");
    }

    atualizarQRCode();
  } else if (qrImagem) {
    qrImagem.hidden = true;
  }
}

/* =========================================================
   COMUNICAÇÃO COM GOOGLE APPS SCRIPT
========================================================= */

function criarIframeEnvio() {
  if (iframeEnvio) return iframeEnvio;

  iframeEnvio = document.createElement("iframe");

  iframeEnvio.name = "bventureAppsScriptEnvio";
  iframeEnvio.style.display = "none";
  iframeEnvio.setAttribute("aria-hidden", "true");

  document.body.appendChild(iframeEnvio);

  return iframeEnvio;
}

function enviarParaAppsScript(dados) {
  return new Promise((resolve, reject) => {
    if (!urlConfigurada()) {
      reject(new Error(
        "Configure a URL do Google Apps Script."
      ));
      return;
    }

    criarIframeEnvio();

    const formulario = document.createElement("form");

    formulario.method = "POST";
    formulario.action = APPS_SCRIPT_URL;
    formulario.target = iframeEnvio.name;
    formulario.style.display = "none";

    for (const [chave, valor] of Object.entries(dados)) {
      const campo = document.createElement("input");

      campo.type = "hidden";
      campo.name = chave;
      campo.value = String(valor);

      formulario.appendChild(campo);
    }

    document.body.appendChild(formulario);

    // O Firestore será a confirmação definitiva.
    // O formulário apenas inicia a solicitação.

    try {
      formulario.submit();
      resolve();
    } catch (erro) {
      reject(erro);
    } finally {
      formulario.remove();
    }
  });
}

/* =========================================================
   EMISSÃO DO VOUCHER
========================================================= */

async function desbloquearRecompensa() {
  if (
    emitindoVoucher ||
    !usuarioAtual ||
    locaisDesbloqueados.length === 0 ||
    voucherAtual !== null ||
    carregandoProgresso ||
    carregandoVoucher
  ) {
    return;
  }

  emitindoVoucher = true;

  mostrarMensagem(
    "Gerando seu voucher de 15%..."
  );

  atualizarRecompensa();

  try {
    const token = await usuarioAtual.getIdToken();

    await enviarParaAppsScript({
      acao: "emitirVoucher",
      idToken: token,
      recompensaId: RECOMPENSA_ID
    });

    mostrarMensagem(
      "Solicitação enviada! Aguarde a emissão do voucher."
    );
  } catch (erro) {
    console.error("Erro ao emitir voucher:", erro);

    mostrarMensagem(
      erro.message ||
      "Não foi possível solicitar o voucher."
    );
  } finally {
    emitindoVoucher = false;
    atualizarRecompensa();
  }
}

/* =========================================================
   OBSERVADORES FIREBASE
========================================================= */

function limparObservadores() {
  if (cancelarProgresso) {
    cancelarProgresso();
    cancelarProgresso = null;
  }

  if (cancelarVoucher) {
    cancelarVoucher();
    cancelarVoucher = null;
  }
}

function observarJogador(usuario) {
  limparObservadores();

  usuarioAtual = usuario;
  locaisDesbloqueados = [];
  voucherAtual = null;

  carregandoProgresso = !!usuario;
  carregandoVoucher = !!usuario;

  mostrarMensagem("");

  if (!usuario) {
    carregandoProgresso = false;
    carregandoVoucher = false;

    atualizarRecompensa();
    return;
  }

  const referenciaUsuario = doc(
    db,
    "usuarios",
    usuario.uid
  );

  cancelarProgresso = onSnapshot(
    referenciaUsuario,

    documento => {
      const dados = documento.exists()
        ? documento.data()
        : {};

      const locais = Array.isArray(
        dados.locaisDesbloqueados
      )
        ? dados.locaisDesbloqueados
        : [];

      locaisDesbloqueados = [
        ...new Set(
          locais.filter(
            id =>
              typeof id === "string" &&
              id.trim() !== ""
          )
        )
      ];

      carregandoProgresso = false;
      atualizarRecompensa();
    },

    erro => {
      console.error("Erro no progresso:", erro);

      carregandoProgresso = true;

      mostrarMensagem(
        "Não foi possível consultar seus pontos turísticos."
      );

      atualizarRecompensa();
    }
  );

  const referenciaVoucher = doc(
    db,
    "vouchers",
    `${usuario.uid}_${RECOMPENSA_ID}`
  );

  cancelarVoucher = onSnapshot(
    referenciaVoucher,

    documento => {
      voucherAtual = documento.exists()
        ? documento.data()
        : null;

      carregandoVoucher = false;

      if (voucherAtual?.status === "emitido") {
        mostrarMensagem(
          "Voucher emitido! Apresente o QR Code na Bom Café."
        );
      } else if (
        voucherAtual?.status === "resgatado"
      ) {
        mostrarMensagem(
          "Seu desconto de 15% já foi utilizado."
        );
      }

      atualizarRecompensa();
    },

    erro => {
      console.error("Erro no voucher:", erro);

      carregandoVoucher = true;

      mostrarMensagem(
        "Não foi possível consultar seu voucher."
      );

      atualizarRecompensa();
    }
  );

  atualizarRecompensa();
}

/* =========================================================
   INICIALIZAÇÃO
========================================================= */

if (elementos.botao) {
  elementos.botao.addEventListener(
    "click",
    desbloquearRecompensa
  );

  onAuthStateChanged(
    auth,
    observarJogador
  );
}
