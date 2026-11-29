
/* =========================================================
   BVENTURE — SISTEMA DE RECOMPENSAS

   PARCEIRO: BOM CAFÉ
   DESCONTO: 15%

   FIREBASE AUTH + FIRESTORE

   FUNCIONALIDADES:
   - Verificar pontos turísticos desbloqueados
   - Emitir voucher diretamente no Firebase
   - Exibir voucher em pop-up
   - Gerar QR Code de validação
   - Reabrir voucher já emitido
   - Identificar recompensa utilizada
   - Impedir emissão duplicada
   - Atualizar status em tempo real
   - Animar entrada do voucher

   SEM GOOGLE APPS SCRIPT
   ========================================================= */


// =========================================================
// 1. IMPORTAÇÕES
// =========================================================

import {
    auth,
    db
} from "./firebase.js";


import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";


import {
    doc,
    onSnapshot,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";


// =========================================================
// 2. CONFIGURAÇÕES
// =========================================================

const RECOMPENSA_ID = "bom-cafe-15";

const RECOMPENSA_NOME = "Bom Café";

const RECOMPENSA_DESCONTO = "15%";


// =========================================================
// 3. ELEMENTOS HTML
// =========================================================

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
    ),

    modal: document.getElementById(
        "recompensaBomCafeModal"
    ),

    modalFundo: document.getElementById(
        "recompensaBomCafeModalFundo"
    ),

    modalFechar: document.getElementById(
        "recompensaBomCafeModalFechar"
    ),

    modalJanela: document.querySelector(
        "#recompensaBomCafeModal .recompensa-modal-janela"
    )

};


// =========================================================
// 4. ESTADO DO SISTEMA
// =========================================================

let usuarioAtual = null;

let locaisDesbloqueados = [];

let voucherAtual = null;

let carregandoProgresso = true;

let carregandoVoucher = true;

let emitindoVoucher = false;

let cancelarProgresso = null;

let cancelarVoucher = null;

let qrImagem = null;

let ultimoFoco = null;

let aguardandoEmissao = false;

let versaoObservador = 0;


// =========================================================
// 5. MENSAGENS
// =========================================================

function mostrarMensagem(mensagem) {

    if (!elementos.feedback) {
        return;
    }

    elementos.feedback.textContent = mensagem;

}


// =========================================================
// 6. GERAR CÓDIGO ÚNICO
// =========================================================

function gerarCodigoVoucher() {

    const bytes = new Uint8Array(12);

    crypto.getRandomValues(bytes);

    const codigo = Array.from(
        bytes,
        numero => numero.toString(16).padStart(2, "0")
    ).join("").toUpperCase();

    return "BV-" + codigo;

}


// =========================================================
// 7. CRIAR URL DE VALIDAÇÃO
// =========================================================

function criarURLVoucher(codigo) {

    const url = new URL(
        "./validar.html",
        window.location.href
    );

    url.searchParams.set(
        "codigo",
        codigo
    );

    return url.toString();

}


// =========================================================
// 8. CRIAR IMAGEM DO QR CODE
// =========================================================

function criarQRCode(url) {

    return (
        "https://api.qrserver.com/v1/create-qr-code/" +
        "?size=240x240&margin=12&data=" +
        encodeURIComponent(url)
    );

}


// =========================================================
// 9. ATUALIZAR QR CODE
// =========================================================

function atualizarQRCode() {

    if (!elementos.voucher) {
        return;
    }

    if (!qrImagem) {

        qrImagem = document.createElement("img");

        qrImagem.id = "qrCodeBomCafe";

        qrImagem.alt =
            "QR Code para validar o voucher Bom Café";

        qrImagem.width = 180;

        qrImagem.height = 180;

        qrImagem.loading = "lazy";

        elementos.voucher.appendChild(qrImagem);

    }

    if (
        !voucherAtual ||
        !voucherAtual.codigoExibicao
    ) {

        qrImagem.hidden = true;

        qrImagem.removeAttribute("src");

        return;

    }

    const urlValidacao = criarURLVoucher(
        voucherAtual.codigoExibicao
    );

    const urlImagem = criarQRCode(
        urlValidacao
    );

    if (qrImagem.src !== urlImagem) {

        qrImagem.src = urlImagem;

    }

    qrImagem.hidden = false;

}


// =========================================================
// 10. ANIMAÇÃO DO POP-UP
// =========================================================

function animarEntradaVoucher() {

    const janela = elementos.modalJanela;

    if (!janela) {
        return;
    }

    janela.classList.remove(
        "voucher-entrando"
    );

    // Reinicia a animação ao reabrir o pop-up.

    void janela.offsetWidth;

    janela.classList.add(
        "voucher-entrando"
    );

}


// =========================================================
// 11. ABRIR POP-UP DO VOUCHER
// =========================================================

function abrirModalVoucher() {

    if (!elementos.modal) {
        return;
    }

    if (!voucherAtual) {
        return;
    }

    const status = voucherAtual.status;

    if (
        status !== "emitido" &&
        status !== "resgatado"
    ) {
        return;
    }

    atualizarDadosVoucher();

    ultimoFoco = document.activeElement;

    elementos.modal.hidden = false;

    elementos.modal.setAttribute(
        "aria-hidden",
        "false"
    );

    document.body.classList.add(
        "recompensa-modal-aberto"
    );

    animarEntradaVoucher();

    if (elementos.modalFechar) {

        elementos.modalFechar.focus();

    }

}


// =========================================================
// 12. FECHAR POP-UP DO VOUCHER
// =========================================================

function fecharModalVoucher() {

    if (!elementos.modal) {
        return;
    }

    if (elementos.modal.hidden) {
        return;
    }

    elementos.modal.hidden = true;

    elementos.modal.setAttribute(
        "aria-hidden",
        "true"
    );

    document.body.classList.remove(
        "recompensa-modal-aberto"
    );

    if (elementos.modalJanela) {

        elementos.modalJanela.classList.remove(
            "voucher-entrando"
        );

    }

    if (
        ultimoFoco &&
        ultimoFoco.isConnected &&
        typeof ultimoFoco.focus === "function"
    ) {

        ultimoFoco.focus();

    }

    ultimoFoco = null;

}


// =========================================================
// 13. ATUALIZAR INFORMAÇÕES DO VOUCHER
// =========================================================

function atualizarDadosVoucher() {

    if (!voucherAtual) {
        return;
    }

    const resgatado =
        voucherAtual.status === "resgatado";

    if (elementos.voucherTexto) {

        elementos.voucherTexto.textContent =
            resgatado
                ? "RESGATADO — Este voucher já foi utilizado e não pode ser usado novamente."
                : "Apresente este QR Code na Bom Café para validar seu desconto de 15%.";

    }

    if (elementos.codigo) {

        elementos.codigo.textContent =
            "Código: " +
            (
                voucherAtual.codigoExibicao ||
                "—"
            );

    }

    atualizarQRCode();

}


// =========================================================
// 14. ATUALIZAR INTERFACE DA RECOMPENSA
// =========================================================

function atualizarRecompensa() {

    if (!elementos.botao) {
        return;
    }

    const carregando =
        carregandoProgresso ||
        carregandoVoucher;

    const possuiLocal =
        locaisDesbloqueados.length >= 1;

    const elegivel =
        !carregando &&
        !!usuarioAtual &&
        possuiLocal;

    const statusVoucher =
        voucherAtual?.status;

    const emitido =
        statusVoucher === "emitido" ||
        statusVoucher === "resgatado";

    const resgatado =
        statusVoucher === "resgatado";

    let estado = "bloqueado";


    // -----------------------------------------------------
    // DEFINIR ESTADO
    // -----------------------------------------------------

    if (carregando) {

        estado = "carregando";

    } else if (resgatado) {

        estado = "resgatado";

    } else if (emitido) {

        estado = "emitido";

    } else if (elegivel) {

        estado = "disponivel";

    }


    // -----------------------------------------------------
    // STATUS
    // -----------------------------------------------------

    if (elementos.status) {

        const textos = {

            carregando: "Verificando...",

            bloqueado: "Bloqueada",

            disponivel: "Disponível",

            emitido: "Voucher emitido",

            resgatado: "Resgatado"

        };

        elementos.status.dataset.status = estado;

        elementos.status.textContent =
            textos[estado];

    }


    // -----------------------------------------------------
    // REQUISITO
    // -----------------------------------------------------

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


    // -----------------------------------------------------
    // BOTÃO
    // -----------------------------------------------------

    if (emitindoVoucher) {

        elementos.botao.disabled = true;

        elementos.botao.textContent =
            "Gerando voucher...";

    } else if (carregando) {

        elementos.botao.disabled = true;

        elementos.botao.textContent =
            "Verificando recompensa...";

    } else if (resgatado) {

        elementos.botao.disabled = false;

        elementos.botao.textContent =
            "Ver recompensa resgatada";

    } else if (emitido) {

        elementos.botao.disabled = false;

        elementos.botao.textContent =
            "Ver meu voucher";

    } else if (elegivel) {

        elementos.botao.disabled = false;

        elementos.botao.textContent =
            "Desbloquear recompensa";

    } else {

        elementos.botao.disabled = true;

        elementos.botao.textContent =
            "Recompensa bloqueada";

    }


    // -----------------------------------------------------
    // DADOS DO VOUCHER
    // -----------------------------------------------------

    if (emitido) {

        atualizarDadosVoucher();

    } else {

        if (qrImagem) {

            qrImagem.hidden = true;

        }

        fecharModalVoucher();

    }

}


// =========================================================
// 15. EMITIR VOUCHER NO FIREBASE
// =========================================================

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

    const usuarioEmissor = usuarioAtual;

    emitindoVoucher = true;

    aguardandoEmissao = true;

    mostrarMensagem(
        "Gerando seu voucher de 15%..."
    );

    atualizarRecompensa();

    try {

        const referenciaUsuario = doc(
            db,
            "usuarios",
            usuarioEmissor.uid
        );

        const referenciaVoucher = doc(
            db,
            "vouchers",
            `${usuarioEmissor.uid}_${RECOMPENSA_ID}`
        );

        const codigoGerado =
            gerarCodigoVoucher();


        // A transação verifica novamente o progresso
        // e impede criar outro voucher para a mesma
        // recompensa e o mesmo jogador.

        await runTransaction(
            db,
            async transacao => {

                const documentoUsuario =
                    await transacao.get(
                        referenciaUsuario
                    );

                const documentoVoucher =
                    await transacao.get(
                        referenciaVoucher
                    );


                // Verificar se o jogador existe.

                if (!documentoUsuario.exists()) {

                    throw new Error(
                        "Não foi possível encontrar os dados do jogador."
                    );

                }


                // Verificar pontos desbloqueados.

                const dadosUsuario =
                    documentoUsuario.data();

                const locais =
                    Array.isArray(
                        dadosUsuario.locaisDesbloqueados
                    )
                        ? dadosUsuario.locaisDesbloqueados
                        : [];

                const locaisValidos = locais.filter(
                    id =>
                        typeof id === "string" &&
                        id.trim() !== ""
                );

                if (locaisValidos.length === 0) {

                    throw new Error(
                        "Desbloqueie pelo menos 1 ponto turístico para receber a recompensa."
                    );

                }


                // Não permitir duplicação.

                if (documentoVoucher.exists()) {

                    const existente =
                        documentoVoucher.data();

                    if (
                        existente.status === "emitido" ||
                        existente.status === "resgatado"
                    ) {

                        return;

                    }

                    throw new Error(
                        "Já existe um registro para esta recompensa."
                    );

                }


                // Criar o voucher.

                transacao.set(
                    referenciaVoucher,
                    {

                        usuarioId:
                            usuarioEmissor.uid,

                        recompensaId:
                            RECOMPENSA_ID,

                        estabelecimento:
                            RECOMPENSA_NOME,

                        desconto:
                            RECOMPENSA_DESCONTO,

                        codigoExibicao:
                            codigoGerado,

                        status:
                            "emitido",

                        emitidoEm:
                            serverTimestamp(),

                        resgatadoEm:
                            null

                    }
                );

            }
        );


        if (usuarioAtual !== usuarioEmissor) {
            return;
        }

        if (!voucherAtual) {

            mostrarMensagem(
                "Voucher gerado! Aguarde a atualização da recompensa."
            );

        }

    } catch (erro) {

        console.error(
            "Erro ao emitir voucher:",
            erro
        );

        aguardandoEmissao = false;

        if (usuarioAtual === usuarioEmissor) {

            mostrarMensagem(
                erro.message ||
                "Não foi possível gerar o voucher."
            );

        }

    } finally {

        emitindoVoucher = false;

        atualizarRecompensa();

    }

}


// =========================================================
// 16. CLIQUE NO BOTÃO DA RECOMPENSA
// =========================================================

function clicarBotaoRecompensa() {

    if (
        emitindoVoucher ||
        carregandoProgresso ||
        carregandoVoucher
    ) {
        return;
    }

    const status =
        voucherAtual?.status;

    if (
        status === "emitido" ||
        status === "resgatado"
    ) {

        abrirModalVoucher();

        return;

    }

    desbloquearRecompensa();

}


// =========================================================
// 17. LIMPAR OBSERVADORES
// =========================================================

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


// =========================================================
// 18. OBSERVAR JOGADOR
// =========================================================

function observarJogador(usuario) {

    limparObservadores();

    versaoObservador++;

    const versaoAtual =
        versaoObservador;

    fecharModalVoucher();

    usuarioAtual = usuario;

    locaisDesbloqueados = [];

    voucherAtual = null;

    aguardandoEmissao = false;

    emitindoVoucher = false;

    carregandoProgresso = !!usuario;

    carregandoVoucher = !!usuario;

    mostrarMensagem("");


    // -----------------------------------------------------
    // USUÁRIO DESCONECTADO
    // -----------------------------------------------------

    if (!usuario) {

        carregandoProgresso = false;

        carregandoVoucher = false;

        atualizarRecompensa();

        return;

    }


    // -----------------------------------------------------
    // OBSERVAR PONTOS TURÍSTICOS
    // -----------------------------------------------------

    const referenciaUsuario = doc(
        db,
        "usuarios",
        usuario.uid
    );

    cancelarProgresso = onSnapshot(

        referenciaUsuario,

        documento => {

            if (
                versaoAtual !== versaoObservador
            ) {
                return;
            }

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

            if (
                versaoAtual !== versaoObservador
            ) {
                return;
            }

            console.error(
                "Erro ao consultar progresso:",
                erro
            );

            carregandoProgresso = true;

            mostrarMensagem(
                "Não foi possível consultar seus pontos turísticos."
            );

            atualizarRecompensa();

        }

    );


    // -----------------------------------------------------
    // OBSERVAR VOUCHER DO JOGADOR
    // -----------------------------------------------------

    const referenciaVoucher = doc(
        db,
        "vouchers",
        `${usuario.uid}_${RECOMPENSA_ID}`
    );

    cancelarVoucher = onSnapshot(

        referenciaVoucher,

        documento => {

            if (
                versaoAtual !== versaoObservador
            ) {
                return;
            }

            const voucherAnterior =
                voucherAtual;

            voucherAtual = documento.exists()
                ? documento.data()
                : null;

            carregandoVoucher = false;

            const status =
                voucherAtual?.status;


            // Voucher emitido.

            if (status === "emitido") {

                mostrarMensagem(
                    "Voucher emitido! Apresente o QR Code na Bom Café."
                );

            }


            // Voucher resgatado.

            else if (status === "resgatado") {

                mostrarMensagem(
                    "Seu desconto de 15% já foi utilizado."
                );

            }


            // Voucher removido.

            else if (voucherAnterior) {

                mostrarMensagem("");

            }


            atualizarRecompensa();


            // Abrir o voucher automaticamente
            // após a emissão.

            if (
                aguardandoEmissao &&
                status === "emitido"
            ) {

                aguardandoEmissao = false;

                abrirModalVoucher();

            }

        },

        erro => {

            if (
                versaoAtual !== versaoObservador
            ) {
                return;
            }

            console.error(
                "Erro ao consultar voucher:",
                erro
            );

            carregandoVoucher = true;

            mostrarMensagem(
                "Não foi possível consultar seu voucher."
            );

            atualizarRecompensa();

        }

    );

    atualizarRecompensa();

}


// =========================================================
// 19. EVENTOS DO POP-UP
// =========================================================


// Fechar pelo botão X.

if (elementos.modalFechar) {

    elementos.modalFechar.addEventListener(
        "click",
        fecharModalVoucher
    );

}


// Fechar clicando no fundo.

if (elementos.modalFundo) {

    elementos.modalFundo.addEventListener(
        "click",
        fecharModalVoucher
    );

}


// Fechar pressionando ESC.

document.addEventListener(
    "keydown",
    evento => {

        if (
            evento.key === "Escape" &&
            elementos.modal &&
            !elementos.modal.hidden
        ) {

            fecharModalVoucher();

        }

    }
);


// =========================================================
// 20. ACESSIBILIDADE DO POP-UP
// =========================================================

document.addEventListener(
    "keydown",
    evento => {

        if (
            evento.key !== "Tab" ||
            !elementos.modal ||
            elementos.modal.hidden
        ) {
            return;
        }

        const controles = [
            ...elementos.modal.querySelectorAll(
                'button:not([disabled]), ' +
                'a[href], ' +
                'input:not([disabled]), ' +
                'select:not([disabled]), ' +
                'textarea:not([disabled]), ' +
                '[tabindex]:not([tabindex="-1"])'
            )
        ].filter(
            controle =>
                controle.getClientRects().length > 0
        );

        if (controles.length === 0) {

            evento.preventDefault();

            elementos.modalJanela?.focus();

            return;

        }

        const primeiro =
            controles[0];

        const ultimo =
            controles[controles.length - 1];

        if (
            evento.shiftKey &&
            document.activeElement === primeiro
        ) {

            evento.preventDefault();

            ultimo.focus();

        } else if (
            !evento.shiftKey &&
            document.activeElement === ultimo
        ) {

            evento.preventDefault();

            primeiro.focus();

        }

    }
);


// =========================================================
// 21. INICIALIZAÇÃO
// =========================================================

if (elementos.botao) {

    elementos.botao.addEventListener(
        "click",
        clicarBotaoRecompensa
    );

    onAuthStateChanged(
        auth,
        observarJogador
    );

}
