
/* ==========================================
   BVENTURE — SISTEMA DE AVALIAÇÕES
   Integração com Firebase Firestore
========================================== */

import { auth, db } from "./firebase.js";

import {
    collection,
    addDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";


document.addEventListener("DOMContentLoaded", () => {

    const botaoAbrir = document.getElementById("botaoAvaliarBventure");
    const modal = document.getElementById("avaliacaoModal");
    const agradecimento = document.getElementById("agradecimentoModal");
    const botaoFechar = document.getElementById("fecharAvaliacao");
    const botaoContinuar = document.getElementById("fecharAgradecimento");

    const form = document.getElementById("formAvaliacaoBventure");
    const comentario = document.getElementById("avaliacaoComentario");
    const notaTexto = document.getElementById("avaliacaoNotaTexto");
    const erro = document.getElementById("avaliacaoErro");
    const enviar = document.getElementById("enviarAvaliacao");

    const estrelas = document.querySelectorAll(
        "#avaliacaoEstrelas button"
    );

    if (
        !botaoAbrir ||
        !modal ||
        !agradecimento ||
        !form
    ) {
        console.error("BVenture: elementos de avaliação não encontrados.");
        return;
    }

    let nota = 0;
    let enviando = false;
    let usuarioAtual = null;
    let autenticacaoVerificada = false;


    /* ==========================================
       ACOMPANHAR AUTENTICAÇÃO
    ========================================== */

    onAuthStateChanged(auth, (usuario) => {
        usuarioAtual = usuario;
        autenticacaoVerificada = true;
    });


    /* ==========================================
       ABRIR E FECHAR POPUPS
    ========================================== */

    function abrir(elemento) {
        elemento.style.removeProperty("display");
        elemento.classList.add("ativo");
        elemento.setAttribute("aria-hidden", "false");
    }

    function fechar(elemento) {
        elemento.classList.remove("ativo");
        elemento.setAttribute("aria-hidden", "true");
        elemento.style.removeProperty("display");
    }



    /* ==========================================
       SELEÇÃO DE ESTRELAS
    ========================================== */

    function atualizarEstrelas() {

        estrelas.forEach((estrela) => {

            const valor = Number(estrela.dataset.nota);
            const selecionada = valor <= nota;

            estrela.classList.toggle(
                "selecionada",
                selecionada
            );

            estrela.setAttribute(
                "aria-pressed",
                String(valor === nota)
            );

        });

        notaTexto.textContent = nota
            ? `${nota} de 5 estrelas`
            : "Selecione uma nota";
    }


    /* ==========================================
       ABRIR AVALIAÇÃO
    ========================================== */

    botaoAbrir.addEventListener("click", () => {
        erro.textContent = "";
        abrir(modal);
    });


    /* ==========================================
       FECHAR AVALIAÇÃO
    ========================================== */

    botaoFechar.addEventListener("click", () => {
        if (!enviando) {
            fechar(modal);
        }
    });


    /* ==========================================
       CLICAR NAS ESTRELAS
    ========================================== */

    estrelas.forEach((estrela) => {

        estrela.addEventListener("click", () => {

            nota = Number(estrela.dataset.nota);

            atualizarEstrelas();

        });

    });


    /* ==========================================
       FECHAR AGRADECIMENTO
    ========================================== */

    botaoContinuar.addEventListener("click", () => {
        fechar(agradecimento);
    });


    /* ==========================================
       ENVIAR AVALIAÇÃO AO FIREBASE
    ========================================== */

    form.addEventListener("submit", async (evento) => {

        evento.preventDefault();

        if (enviando) return;

        erro.textContent = "";

        if (nota < 1 || nota > 5) {
            erro.textContent = "Selecione de 1 a 5 estrelas.";
            return;
        }

        if (!autenticacaoVerificada) {
            erro.textContent =
                "Aguarde a verificação da sua conta.";
            return;
        }

        if (!usuarioAtual) {
            erro.textContent =
                "Entre na sua conta para enviar uma avaliação.";
            return;
        }

        const textoComentario = comentario.value.trim();

        if (textoComentario.length > 1000) {
            erro.textContent =
                "O comentário deve ter até 1000 caracteres.";
            return;
        }

        enviando = true;
        enviar.disabled = true;
        enviar.textContent = "Enviando avaliação...";

        try {

            await addDoc(
                collection(db, "avaliacoes"),
                {
                    nota: nota,
                    comentario: textoComentario,
                    usuarioId: usuarioAtual.uid,
                    criadoEm: serverTimestamp()
                }
            );

            console.log(
                "BVenture: avaliação salva no Firestore."
            );

            fechar(modal);

            form.reset();
            nota = 0;
            atualizarEstrelas();

            abrir(agradecimento);

        } catch (falha) {

            console.error(
                "BVenture: erro ao salvar avaliação:",
                falha
            );

            erro.textContent =
                "Não foi possível enviar sua avaliação. Tente novamente.";

        } finally {

            enviando = false;
            enviar.disabled = false;
            enviar.textContent = "Enviar avaliação";

        }

    });


    atualizarEstrelas();

});
