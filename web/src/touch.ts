// Telas de toque: gestos sobre o mapa, botões que não disparam ao rolar uma lista e os textos que falam de mouse e teclado.

/** Se o dedo é o ponteiro principal, como em celulares e tablets. No aplicativo desktop, nunca. */
export const touchScreen = !window.roeDesktop && matchMedia("(pointer: coarse)").matches;

const HOLD_MS = 380;
/** Quanto o dedo pode tremer, em pixels, sem deixar de ser um toque. */
const SLOP = 10;
const DOUBLE_MS = 320;

// --- Textos ---

const WORDS: [RegExp, string][] = [
  [/O botão direito ou Esc cancela\./g, "Confirme em ✓ ou cancele em ✕."],
  [/Clique onde a marca ficar verde\./g, "Leve a marca até ela ficar verde."],
  [/Esc cancela\./g, "O botão ✕ cancela."],
  [/Clique direito na construção remove/g, "Tocar e segurar na construção remove"],
  [/Clique direito/g, "Toque e segure"],
  [/O clique direito (no alvo )?faz o mesmo\./g, "Com as tropas selecionadas, um toque no mapa já faz isso."],
  [/clique com o botão direito em/g, "toque em"],
  [/Shift \+ clique/g, "Com Fila ligada"],
  [/Aperte Delete de novo/g, "Toque em Eliminar de novo"],
  [/demola a outra \(Delete\)/g, "demola a outra"],
  [/ ?A tecla G alterna\./g, ""],
  [/ \([A-Z]\)$/g, ""],
  [/Clique/g, "Toque"], [/clique/g, "toque"], [/clicado/g, "tocado"],
];

/** O texto como se diz na tela em uso: nas de toque, "clique" vira "toque". */
export function hint(text: string): string {
  if (!touchScreen) return text;
  return WORDS.reduce((result, [from, to]) => result.replace(from, to), text);
}

// --- Botões ---

/** O botão cuja dica se mostra: o que o dedo segura ou, por alguns segundos, o desligado que se tocou. */
let tipped: { element: Element; until: number } | null = null;
export const tippedElement = () => (tipped && performance.now() < tipped.until ? tipped.element : null);

/**
 * Toque num botão: age ao soltar, para o dedo poder rolar a lista, e segurar mostra a dica ou faz `onHold`.
 * Os eventos de toque chegam mesmo que o painel tenha sido refeito antes de o dedo sair.
 */
export function onTap(element: HTMLElement, action: ((e: TouchEvent) => void) | null, onHold?: () => void): void {
  type Press = { x: number; y: number; timer: number; held: boolean };
  let start: Press | null = null;
  const release = () => {
    if (!start) return;
    clearTimeout(start.timer);
    if (start.held && !onHold) tipped = null;
    start = null;
  };
  element.addEventListener("touchstart", (e) => {
    release();
    if (e.touches.length > e.targetTouches.length) return;
    const { clientX: x, clientY: y } = e.targetTouches[0];
    const current: Press = (start = {
      x, y, held: false,
      timer: window.setTimeout(() => {
        current.held = true;
        if (onHold) onHold();
        else tipped = { element, until: Infinity };
      }, HOLD_MS),
    });
  }, { passive: true });
  element.addEventListener("touchmove", (e) => {
    const { clientX, clientY } = e.targetTouches[0];
    if (start && Math.hypot(clientX - start.x, clientY - start.y) > SLOP) release();
  }, { passive: true });
  element.addEventListener("touchcancel", release);
  element.addEventListener("touchend", (e) => {
    const tapped = start && !start.held;
    if (start) e.preventDefault(); // Sem isto, o clique que vem depois cairia no que apareceu sob o dedo.
    release();
    if (!tapped) return;
    tipped = action ? null : { element, until: performance.now() + 4000 };
    action?.(e);
  });
}

// --- Gestos no mapa ---

export interface Point { x: number; y: number }

interface Gestures {
  tap(at: Point): void;
  doubleTap(at: Point): void;
  /** O dedo ficou parado e saiu sem se mover. */
  hold(at: Point): void;
  /** O dedo parou tempo bastante para `hold`, e ainda está na tela. */
  holding(at: Point | null): void;
  pan(dx: number, dy: number): void;
  /** `scale` maior que 1 quando os dedos se afastam. */
  pinch(scale: number, center: Point): void;
  /** Se um arrasto começado ali move algo no lugar do mapa: a marca da construção ou a caixa de seleção. */
  grabs(at: Point): "ghost" | "box" | null;
  ghost(dx: number, dy: number): void;
  box(from: Point, to: Point, done: boolean): void;
  cancelBox(): void;
}

export function bindGestures(canvas: HTMLCanvasElement, signal: AbortSignal, on: Gestures): void {
  const fingers = new Map<number, Point>();
  let state: "idle" | "wait" | "held" | "pan" | "ghost" | "box" | "pinch" = "idle";
  let start: Point = { x: 0, y: 0 };
  let timer = 0;
  let lastTap = { time: -Infinity, x: 0, y: 0 };

  const position = (e: PointerEvent): Point => ({ x: e.offsetX, y: e.offsetY });
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { size: Math.max(1, distance(a, b)), center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  function settle(next: typeof state): void {
    clearTimeout(timer);
    if (state === "held") on.holding(null);
    if (state === "box" && next !== "idle") on.cancelBox();
    state = next;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, position(e));
    if (fingers.size > 1) return settle(fingers.size === 2 ? "pinch" : "idle");
    start = position(e);
    settle("wait");
    timer = window.setTimeout(() => {
      state = "held";
      on.holding(start);
    }, HOLD_MS);
  }, { signal });

  canvas.addEventListener("pointermove", (e) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const now = position(e);
    if (state === "pinch") {
      const old = spread();
      fingers.set(e.pointerId, now);
      const { size, center } = spread();
      on.pan(center.x - old.center.x, center.y - old.center.y);
      return on.pinch(size / old.size, center);
    }
    if ((state === "wait" || state === "held") && distance(start, now) > SLOP) {
      settle(on.grabs(start) ?? (state === "held" ? "box" : "pan"));
      // O que o dedo já andou também conta, para o mapa não ficar para trás dele.
      Object.assign(before, start);
    }
    fingers.set(e.pointerId, now);
    if (state === "pan") on.pan(now.x - before.x, now.y - before.y);
    else if (state === "ghost") on.ghost(now.x - before.x, now.y - before.y);
    else if (state === "box") on.box(start, now, false);
  }, { signal });

  canvas.addEventListener("pointerup", (e) => {
    if (!fingers.delete(e.pointerId)) return;
    // Tirado um dos dois dedos, o outro continua movendo o mapa.
    if (state === "pinch") return settle(fingers.size ? "pan" : "idle");
    const [ended, at] = [state, position(e)];
    if (fingers.size) return;
    settle("idle");
    if (ended === "held") on.hold(start);
    else if (ended === "box") on.box(start, at, true);
    else if (ended === "wait") {
      const double = e.timeStamp - lastTap.time < DOUBLE_MS && distance(lastTap, start) < 30;
      lastTap = { time: double ? -Infinity : e.timeStamp, ...start };
      if (double) on.doubleTap(start);
      else on.tap(start);
    }
  }, { signal });

  canvas.addEventListener("pointercancel", (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (state === "box") on.cancelBox();
    settle(fingers.size === 1 ? "pan" : "idle");
  }, { signal });
}
