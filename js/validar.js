
/* ==========================================
   BVENTURE — VALIDAÇÃO DE VOUCHERS
   Firebase Firestore
   SEM GOOGLE APPS SCRIPT
   ========================================== */

import { db } from "./firebase.js";

import {
    collection,
    query,
    where,
    limit,
    getDocs,
    doc,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";


/* ==========================================
   CONFIGURAÇÕES
   ========================================== */

const RECOMPENSA_ID = "bom-cafe-15";

const RECOMPENSA = {
    empresa: "Bom Café",
    beneficio: "15% OFF"
};


/* ==========================================
   ELEMENTOS HTML
   ========================================== */

const elementos = {
    icone: document.getElementById("validacaoIcone"),
    titulo: document.getElementById("validacaoTitulo"),
    descricao: document.getElementById("validacaoDescricao"),

    detalhes: document.getElementById("validacaoDetalhes"),
    empresa: document.getElementById("validacaoEmpresa"),
    beneficio: document.getElementById("validacaoBeneficio"),
    codigo: document.getElementById("validacaoCodigo"),
    status: document.getElementById("validacaoStatus"),

    confirmar: document.getElementById("validacaoConfirmar"),
    aviso: document.getElementById("validacaoAviso")
};


/* ==========================================
   ESTADO DO SISTEMA
   ========================================== */

let referenciaVoucher = null;
let confirmando = false;


/* ==========================================
   BVENTURE — POPUP DE CONFIRMAÇÃO
   ========================================== */

function criarPopupConfirmacao() {
    if (document.getElementById("bvConfirmacaoOverlay")) {
        return;
    }

    const estilo = document.createElement("style");

    estilo.textContent = `
        .bv-confirmacao-overlay {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(0, 0, 0, 0.72);
            backdrop-filter: blur(7px);
            opacity: 0;
            visibility: hidden;
            transition: opacity 0.3s ease, visibility 0.3s ease;
        }

        .bv-confirmacao-overlay.aberto {
            opacity: 1;
            visibility: visible;
        }

        .bv-confirmacao-card {
            position: relative;
            width: 100%;
            max-width: 390px;
            padding: 32px 24px 26px;
            background: #061d20;
            border: 1px solid rgba(186, 255, 69, 0.55);
            border-radius: 24px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
            text-align: center;
            color: #ffffff;
            font-family: Arial, sans-serif;
            transform: translateY(35px) scale(0.96);
            transition: transform 0.35s ease;
        }

        .bv-confirmacao-overlay.aberto .bv-confirmacao-card {
            transform: translateY(0) scale(1);
        }

        .bv-confirmacao-icone {
            display: flex;
            justify-content: center;
            align-items: center;
            width: 76px;
            height: 76px;
            margin: 0 auto 20px;
            border-radius: 22px;
            background: rgba(186, 255, 69, 0.12);
            color: #baff45;
            font-size: 38px;
        }

        .bv-confirmacao-marca {
            margin-bottom: 12px;
            color: #baff45;
            font-size: 13px;
            font-weight: 800;
            letter-spacing: 4px;
        }

        .bv-confirmacao-card h2 {
            margin: 0 0 14px;
            color: #ffffff;
            font-size: 25px;
            line-height: 1.2;
        }

        .bv-confirmacao-card p {
            margin: 0;
            color: #b8c8c6;
            font-size: 15px;
            line-height: 1.65;
        }

        .bv-confirmacao-aviso {
            margin-top: 18px;
            padding: 13px;
            border: 1px solid rgba(255, 216, 77, 0.25);
            border-radius: 12px;
            background: rgba(255, 216, 77, 0.07);
            color: #ffd84d;
            font-size: 13px;
            line-height: 1.5;
        }

        .bv-confirmacao-botoes {
            display: flex;
            flex-direction: column;
            gap: 12px;
            margin-top: 26px;
        }

        .bv-confirmacao-botoes button {
            width: 100%;
            min-height: 50px;
            border-radius: 13px;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
            transition: transform 0.2s, background 0.2s;
        }

        .bv-confirmacao-aceitar {
            border: none;
            background: #baff45;
            color: #09201c;
        }

        .bv-confirmacao-cancelar {
            border: 1px solid rgba(255,255,255,0.22);
            background: transparent;
            color: #ffffff;
        }

        .bv-confirmacao-botoes button:active {
            transform: scale(0.97);
        }

        .bv-confirmacao-botoes button:focus-visible {
            outline: 3px solid #00bfd8;
            outline-offset: 3px;
        }
    `;

    document.head.appendChild(estilo);

    const overlay = document.createElement("div");

    overlay.id = "bvConfirmacaoOverlay";
    overlay.className = "bv-confirmacao-overlay";
    overlay.setAttribute("aria-hidden", "true");

    overlay.innerHTML = `
        <div class="bv-confirmacao-card"
             role="dialog"
             aria-modal="true"
             aria-labelledby="bvConfirmacaoTitulo"
             aria-describedby="bvConfirmacaoDescricao">

            <div class="bv-confirmacao-marca">BVENTURE</div>

            <div class="bv-confirmacao-icone">✓</div>

            <h2 id="bvConfirmacaoTitulo">
                Confirmar resgate?
            </h2>

            <p id="bvConfirmacaoDescricao">
                Deseja realmente utilizar esta recompensa?
            </p>

            <div class="bv-confirmacao-aviso">
                ⚠️ Esta ação não poderá ser desfeita.
                O voucher ficará indisponível após o resgate.
            </div>

            <div class="bv-confirmacao-botoes">
                <button
                    type="button"
                    class="bv-confirmacao-aceitar"
                    id="bvConfirmacaoAceitar">
                    Confirmar resgate
                </button>

                <button
                    type="button"
                    class="bv-confirmacao-cancelar"
                    id="bvConfirmacaoCancelar">
                    Cancelar
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
}

function solicitarConfirmacaoResgate() {
    criarPopupConfirmacao();

    return new Promise((resolve) => {
        const overlay = document.getElementById(
            "bvConfirmacaoOverlay"
        );

        const aceitar = document.getElementById(
            "bvConfirmacaoAceitar"
        );

        const cancelar = document.getElementById(
            "bvConfirmacaoCancelar"
        );

        let resolvido = false;

        const focoAnterior = document.activeElement;

        function finalizar(confirmou) {
            if (resolvido) return;

            resolvido = true;

            overlay.classList.remove("aberto");
            overlay.setAttribute("aria-hidden", "true");

            aceitar.removeEventListener("click", confirmar);
            cancelar.removeEventListener("click", cancelarAcao);
            overlay.removeEventListener("click", clicarFora);
            document.removeEventListener("keydown", teclaPressionada);

            if (focoAnterior?.focus) {
                focoAnterior.focus();
            }

            resolve(confirmou);
        }

        function confirmar() {
            finalizar(true);
        }

        function cancelarAcao() {
            finalizar(false);
        }

        function clicarFora(evento) {
            if (evento.target === overlay) {
                cancelarAcao();
            }
        }

        function teclaPressionada(evento) {
            if (evento.key === "Escape") {
                cancelarAcao();
            }

            if (evento.key === "Tab") {
                const botoes = [aceitar, cancelar];
                const indice = botoes.indexOf(document.activeElement);

                if (evento.shiftKey && indice <= 0) {
                    evento.preventDefault();
                    cancelar.focus();
                } else if (!evento.shiftKey && indice >= 1) {
                    evento.preventDefault();
                    aceitar.focus();
                }
            }
        }

        aceitar.addEventListener("click", confirmar);
        cancelar.addEventListener("click", cancelarAcao);
        overlay.addEventListener("click", clicarFora);
        document.addEventListener("keydown", teclaPressionada);

        overlay.setAttribute("aria-hidden", "false");

        requestAnimationFrame(() => {
            overlay.classList.add("aberto");
            aceitar.focus();
        });
    });
}


/* ==========================================
   INTERFACE
   ========================================== */

function mostrarEstado(tipo, titulo, descricao) {

    elementos.titulo.textContent = titulo;
    elementos.descricao.textContent = descricao;

    const icones = {
        carregando: "⌛",
        disponivel: "✓",
        utilizado: "✓",
        erro: "!"
    };

    elementos.icone.textContent = icones[tipo] || "!";

    const cores = {
        carregando: "#00BFD8",
        disponivel: "#BAFF45",
        utilizado: "#FFD84D",
        erro: "#FF7777"
    };

    elementos.icone.style.color =
        cores[tipo] || "#FF7777";
}


function mostrarDetalhes(codigo, status) {

    elementos.empresa.textContent =
        RECOMPENSA.empresa;

    elementos.beneficio.textContent =
        RECOMPENSA.beneficio;

    elementos.codigo.textContent =
        codigo;

    elementos.status.textContent =
        status;

    elementos.detalhes.hidden = false;
}


/* ==========================================
   VOUCHER DISPONÍVEL
   ========================================== */

function mostrarDisponivel(codigo) {

    mostrarEstado(
        "disponivel",
        "Voucher válido!",
        "Esta recompensa está disponível para resgate."
    );

    mostrarDetalhes(
        codigo,
        "Disponível"
    );

    elementos.status.style.color = "#BAFF45";

    elementos.confirmar.hidden = false;
    elementos.confirmar.disabled = false;

    elementos.confirmar.textContent =
        "Confirmar resgate";

    elementos.aviso.hidden = false;
}


/* ==========================================
   VOUCHER UTILIZADO
   ========================================== */

function mostrarUtilizado(codigo) {

    mostrarEstado(
        "utilizado",
        "Voucher já utilizado",
        "Esta recompensa já foi resgatada e não pode ser utilizada novamente."
    );

    mostrarDetalhes(
        codigo,
        "Resgatado"
    );

    elementos.status.style.color = "#FFD84D";

    elementos.confirmar.hidden = true;
    elementos.aviso.hidden = true;
}


/* ==========================================
   ERROS
   ========================================== */

function mostrarErro(mensagem) {

    mostrarEstado(
        "erro",
        "Não foi possível validar",
        mensagem
    );

    elementos.detalhes.hidden = true;
    elementos.confirmar.hidden = true;
    elementos.aviso.hidden = true;
}


/* ==========================================
   CONSULTAR VOUCHER
   ========================================== */

async function consultarVoucher() {

    const parametros = new URLSearchParams(
        window.location.search
    );

    const codigo = parametros
        .get("codigo")
        ?.trim();

    if (!codigo) {

        mostrarErro(
            "O link não contém um código de voucher."
        );

        return;
    }

    mostrarEstado(
        "carregando",
        "Verificando voucher...",
        "Consultando os dados da recompensa."
    );

    try {

        // Consulta limitada a 10 documentos,
        // conforme as regras do Firestore.

        const consulta = query(
            collection(db, "vouchers"),
            where(
                "codigoExibicao",
                "==",
                codigo
            ),
            limit(10)
        );

        const resultado = await getDocs(
            consulta
        );

        if (resultado.empty) {

            mostrarErro(
                "Nenhum voucher foi encontrado com este código."
            );

            return;
        }

        // Identificar a recompensa Bom Café.

        const documentos = resultado.docs.filter(
            documento =>
                documento.data().recompensaId === RECOMPENSA_ID ||
                documento.id.endsWith(
                    "_" + RECOMPENSA_ID
                )
        );

        if (documentos.length !== 1) {

            mostrarErro(
                "Não foi possível identificar um voucher único para esta recompensa."
            );

            return;
        }

        const documento = documentos[0];

        const voucher = documento.data();

        referenciaVoucher = doc(
            db,
            "vouchers",
            documento.id
        );

        // Voucher já utilizado.

        if (voucher.status === "resgatado") {

            mostrarUtilizado(codigo);

            return;
        }

        // Voucher disponível.

        if (voucher.status === "emitido") {

            mostrarDisponivel(codigo);

            return;
        }

        // Qualquer outro estado.

        mostrarErro(
            "Este voucher não está disponível para resgate."
        );

    } catch (erro) {

        console.error(
            "Erro ao consultar voucher:",
            erro
        );

        mostrarErro(
            "Não foi possível consultar o Firebase. Verifique a conexão e as permissões de acesso."
        );
    }
}


/* ==========================================
   CONFIRMAR RESGATE
   ========================================== */

async function confirmarResgate() {

    if (
        !referenciaVoucher ||
        confirmando
    ) {
        return;
    }

    const confirmou = await solicitarConfirmacaoResgate();

    if (!confirmou) {
        return;
    }

    confirmando = true;

    elementos.confirmar.disabled = true;

    elementos.confirmar.textContent =
        "Confirmando...";

    try {

        // A transação impede que um voucher
        // seja resgatado duas vezes.

        const codigo = await runTransaction(
            db,
            async transacao => {

                const documento =
                    await transacao.get(
                        referenciaVoucher
                    );

                if (!documento.exists()) {

                    throw new Error(
                        "Voucher não encontrado."
                    );
                }

                const voucher =
                    documento.data();

                // Impedir segundo resgate.

                if (
                    voucher.status === "resgatado"
                ) {

                    throw new Error(
                        "Este voucher já foi utilizado."
                    );
                }

                // Verificar disponibilidade.

                if (
                    voucher.status !== "emitido"
                ) {

                    throw new Error(
                        "Este voucher não está disponível."
                    );
                }

                // Conferir o código apresentado.

                const codigoAtual =
                    new URLSearchParams(
                        window.location.search
                    ).get("codigo")?.trim();

                if (
                    voucher.codigoExibicao !== codigoAtual
                ) {

                    throw new Error(
                        "O código não corresponde ao voucher."
                    );
                }

                // Registrar o resgate.

                transacao.update(
                    referenciaVoucher,
                    {
                        status: "resgatado",
                        resgatadoEm: serverTimestamp()
                    }
                );

                return voucher.codigoExibicao;
            }
        );

        // Atualizar interface após confirmação.

        mostrarUtilizado(codigo);

        mostrarEstado(
            "utilizado",
            "Resgate confirmado!",
            "O desconto foi registrado como utilizado. Este voucher não poderá ser usado novamente."
        );

    } catch (erro) {

        console.error(
            "Erro ao confirmar resgate:",
            erro
        );

        mostrarErro(
            erro.message ||
            "Não foi possível confirmar o resgate."
        );

    } finally {

        confirmando = false;
    }
}


/* ==========================================
   EVENTOS
   ========================================== */

if (elementos.confirmar) {

    elementos.confirmar.addEventListener(
        "click",
        confirmarResgate
    );

}


/* ==========================================
   INICIALIZAÇÃO
   ========================================== */

consultarVoucher();
