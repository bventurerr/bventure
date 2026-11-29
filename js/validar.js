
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

    const confirmou = window.confirm(
        "Deseja realmente consumir este voucher? " +
        "Esta ação não poderá ser desfeita."
    );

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
