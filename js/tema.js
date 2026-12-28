/* =========================================================
   BVENTURE
   TEMA.JS (CLARO / ESCURO + LOCALSTORAGE + FIRESTORE)
========================================================= */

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

const TEMA_STORAGE_KEY = "bventureTema";
const TEMAS_VALIDOS = ["escuro", "claro"];

function normalizarTema(valor) {
    return TEMAS_VALIDOS.includes(valor) ? valor : "escuro";
}

export function obterTemaAtual() {
    const atributoHtml = document.documentElement.getAttribute("data-tema");
    if (TEMAS_VALIDOS.includes(atributoHtml)) {
        return atributoHtml;
    }
    return normalizarTema(localStorage.getItem(TEMA_STORAGE_KEY));
}

function atualizarBotoesTema(tema) {
    const botoes = document.querySelectorAll("[data-tema-opcao], #botaoAlternarTema");

    botoes.forEach((botao) => {
        if (botao.hasAttribute("data-tema-opcao")) {
            const ativo = botao.dataset.temaOpcao === tema;
            botao.classList.toggle("ativo", ativo);
            botao.setAttribute("aria-pressed", ativo ? "true" : "false");
        } else {
            botao.dataset.temaAtivo = tema;
            botao.setAttribute("aria-pressed", tema === "claro" ? "true" : "false");
        }
    });
}

export function aplicarTema(tema, opcoes = {}) {
    const {
        salvarLocal = true,
        salvarNuvem = false
    } = opcoes;

    const temaFinal = normalizarTema(tema);
    document.documentElement.setAttribute("data-tema", temaFinal);

    if (salvarLocal) {
        try {
            localStorage.setItem(TEMA_STORAGE_KEY, temaFinal);
        } catch (erro) {
            console.warn("Não foi possível salvar o tema no localStorage.", erro);
        }
    }

    atualizarBotoesTema(temaFinal);

    window.dispatchEvent(
        new CustomEvent("bventure:temaAlterado", {
            detail: { tema: temaFinal }
        })
    );

    if (salvarNuvem && auth.currentUser) {
        salvarTemaFirestore(auth.currentUser.uid, temaFinal);
    }

    return temaFinal;
}

export function alternarTema(opcoes = { salvarLocal: true, salvarNuvem: true }) {
    const proximo = obterTemaAtual() === "claro" ? "escuro" : "claro";
    return aplicarTema(proximo, opcoes);
}

async function salvarTemaFirestore(uid, tema) {
    try {
        await updateDoc(doc(db, "usuarios", uid), {
            tema: normalizarTema(tema)
        });
    } catch (erro) {
        console.warn("Não foi possível salvar o tema no Firestore.", erro);
    }
}

async function sincronizarTemaComFirestore(usuario) {
    if (!usuario) return;

    try {
        const ref = doc(db, "usuarios", usuario.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) return;

        const dados = snap.data();
        if (TEMAS_VALIDOS.includes(dados.tema)) {
            aplicarTema(dados.tema, {
                salvarLocal: true,
                salvarNuvem: false
            });
        }
    } catch (erro) {
        console.warn("Não foi possível carregar o tema do Firestore.", erro);
    }
}

function ligarEventosTema() {
    document.addEventListener("click", (evento) => {
        const botaoOpcao = evento.target.closest("[data-tema-opcao]");
        if (botaoOpcao) {
            const escolhido = normalizarTema(botaoOpcao.dataset.temaOpcao);
            aplicarTema(escolhido, {
                salvarLocal: true,
                salvarNuvem: true
            });
            return;
        }

        const botaoToggle = evento.target.closest("#botaoAlternarTema");
        if (botaoToggle) {
            alternarTema({
                salvarLocal: true,
                salvarNuvem: true
            });
        }
    });

    document.addEventListener("DOMContentLoaded", () => {
        aplicarTema(obterTemaAtual(), {
            salvarLocal: true,
            salvarNuvem: false
        });
    });

    window.addEventListener("pageshow", () => {
        aplicarTema(obterTemaAtual(), {
            salvarLocal: true,
            salvarNuvem: false
        });
    });

    onAuthStateChanged(auth, (usuario) => {
        if (usuario) {
            sincronizarTemaComFirestore(usuario);
        }
    });
}

// Aplica o quanto antes para reduzir flash ao carregar
aplicarTema(normalizarTema(localStorage.getItem(TEMA_STORAGE_KEY)), {
    salvarLocal: false,
    salvarNuvem: false
});

ligarEventosTema();