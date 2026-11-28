
/* ==========================================
   BVENTURE — PERMISSÃO DE LOCALIZAÇÃO
   Controlador da página inicial
========================================== */

(() => {
    "use strict";

    const modal = document.getElementById(
        "localizacaoModal"
    );

    const permitir = document.getElementById(
        "permitirLocalizacao"
    );

    const negar = document.getElementById(
        "negarLocalizacao"
    );

    let solicitando = false;

    function abrir() {
        if (!modal) return;

        modal.classList.remove(
            "preparando-popup",
            "popup-entrando"
        );

        modal.classList.add(
            "aberto",
            "preparando-popup"
        );

        modal.setAttribute(
            "aria-hidden",
            "false"
        );

        setTimeout(() => {
            if (modal.classList.contains("aberto")) {
                modal.classList.add(
                    "popup-entrando"
                );
            }
        }, 100);

        setTimeout(() => {
            modal.classList.remove(
                "preparando-popup",
                "popup-entrando"
            );
        }, 800);
    }

    function fechar() {
        if (!modal) return;

        modal.classList.remove(
            "aberto",
            "preparando-popup",
            "popup-entrando"
        );

        modal.setAttribute(
            "aria-hidden",
            "true"
        );
    }

    async function estado() {
        if (!navigator.geolocation) {
            return "unsupported";
        }

        try {
            if (!navigator.permissions?.query) {
                return "unknown";
            }

            const permissao =
                await navigator.permissions.query({
                    name: "geolocation"
                });

            return permissao.state;
        } catch {
            return "unknown";
        }
    }

    function obterPosicao() {
        if (solicitando) return;

        solicitando = true;

        navigator.geolocation.getCurrentPosition(
            posicao => {
                solicitando = false;
                fechar();

                window.dispatchEvent(
                    new CustomEvent(
                        "bventure:localizacao",
                        {
                            detail: {
                                latitude:
                                    posicao.coords.latitude,
                                longitude:
                                    posicao.coords.longitude,
                                precisao:
                                    posicao.coords.accuracy
                            }
                        }
                    )
                );
            },
            erro => {
                solicitando = false;

                console.warn(
                    "Erro ao obter localização:",
                    erro
                );
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 30000
            }
        );
    }

    async function iniciar() {
        const permissao = await estado();

        // Só utiliza automaticamente o GPS
        // quando a permissão já existe.
        if (permissao === "granted") {
            obterPosicao();
        }
    }

    permitir?.addEventListener(
        "click",
        () => {
            fechar();
            obterPosicao();
        }
    );

    negar?.addEventListener(
        "click",
        fechar
    );

    window.BventureLocalizacao = {
        abrir,
        fechar,
        estado,
        iniciar
    };
})();
