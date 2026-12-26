// Cartela de abertura: fundo branco e a logo da produtora. Cobre também o tempo de carregar o jogo.

import { h } from "./dom";
import logo from "./united-gamers.svg";

/** Segundos na tela, contados da hora em que a logo começa a surgir. */
const HOLD = 4;

/** Mostra a cartela. Ela sai depois de `ready()`, no tempo dela ou logo que alguém clicar ou apertar uma tecla. */
export function showIntro() {
  const image = h("img", { src: logo, alt: "United Gamers of America" });
  const card = h("div.intro", {}, h("p", {}, h("span", {}, "produzido por"), " ", image));
  document.body.append(card);
  const abort = new AbortController();
  let [ready, done, skipped] = [false, false, false];

  function leave(): void {
    if (!ready || !done) return;
    abort.abort();
    const seconds = skipped ? 0.35 : 1;
    card.style.transition = `opacity ${seconds}s`;
    card.classList.add("leaving");
    setTimeout(() => card.remove(), seconds * 1000);
  }
  const finish = () => {
    done = true;
    leave();
  };
  const skip = () => {
    skipped = true;
    finish();
  };
  card.addEventListener("pointerdown", skip, { signal: abort.signal });
  addEventListener("keydown", (e) => {
    // A tecla que pula a abertura não pode também ser um atalho do jogo.
    e.stopImmediatePropagation();
    skip();
  }, { signal: abort.signal, capture: true });

  // Sem esperar a fonte e a logo, o texto trocaria de letra no meio e a logo surgiria de repente.
  void Promise.allSettled([document.fonts.load('700 1em "Playfair Display SC"'), image.decode()]).then(() => {
    card.classList.add("shown");
    setTimeout(finish, HOLD * 1000);
  });

  return {
    /** O jogo está montado por baixo da cartela. */
    ready(): void {
      ready = true;
      leave();
    },
    remove(): void {
      abort.abort();
      card.remove();
    },
  };
}
