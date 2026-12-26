// Instalação pela web: o Android oferece um pedido pronto; no iPhone é preciso passar pelo menu Compartilhar.

import { touchScreen } from "./touch";

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

const installed = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;
/** O iPad se apresenta como um Mac com tela de toque. */
const apple = touchScreen && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
let prompt: InstallPrompt | null = null;
let changed = () => {};

if (touchScreen) {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    prompt = e as InstallPrompt;
    changed();
  });
  addEventListener("appinstalled", () => {
    prompt = null;
    changed();
  });
}

export const install = {
  /** Como se instala neste aparelho; nulo se já está instalado ou não há como. */
  get way(): "steps" | "prompt" | null {
    return installed ? null : apple ? "steps" : prompt ? "prompt" : null;
  },
  async ask(): Promise<void> {
    await prompt?.prompt();
    prompt = null;
    changed();
  },
  onChange(listener: () => void): void {
    changed = listener;
  },
};

/** Guarda o jogo no aparelho para abrir sem internet. Só na versão para celular, e só em HTTPS. */
export function keepOffline(): void {
  if (import.meta.env.MODE !== "phone" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => console.warn("sem uso offline", error));
}
