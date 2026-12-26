import { onTap } from "./touch";

type Child = Node | string | null | false | undefined;

/** Cria um elemento: `h("div.card", { title }, "texto", outro)`. */
export function h<K extends keyof HTMLElementTagNameMap>(
  selector: K | `${K}.${string}`, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = selector.split(".");
  const element = document.createElement(tag as K);
  element.className = classes.join(" ");
  Object.assign(element, props);
  element.append(...children.filter((c): c is Node | string => Boolean(c)));
  return element;
}

export interface Tip { title: string; body: string; cost?: Node }
export const tips = new WeakMap<Element, Tip>();

interface ButtonOptions {
  icon?: string;
  /** Tecla de atalho mostrada ao lado do rótulo. */
  hotkey?: string;
  /** Segunda linha, em letra menor. */
  note?: Child;
  /** Contador no canto, como `1/3`. */
  badge?: string;
  disabled?: boolean;
  active?: boolean;
  primary?: boolean;
  tip?: Tip;
}

/** Com o mouse, age já ao apertar, pois o painel pode ser refeito antes de soltar; o teclado chega como `click`. */
export function onPress(element: HTMLElement, action: (e: MouseEvent | TouchEvent) => void, onHold?: () => void): void {
  onTap(element, action, onHold);
  element.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    e.preventDefault();
    if (e.button === 0) action(e);
  });
  element.addEventListener("click", (e) => {
    if (e.detail === 0) action(e);
  });
}

/** Botão que age ao pressionar, como no cliente original, e também pelo teclado. */
export function button(label: string, action: (e: MouseEvent | TouchEvent) => void, options: ButtonOptions = {}): HTMLButtonElement {
  const { icon, hotkey, note, badge, disabled = false, active, primary, tip } = options;
  const element = h("button", { type: "button" },
    icon && h("img", { src: icon, alt: "" }),
    h("span.label", {}, h("span.text", {}, label), note && h("small", {}, note)),
    badge && h("span.badge", {}, badge),
    hotkey && h("kbd", {}, hotkey),
  );
  element.classList.toggle("active", Boolean(active));
  element.classList.toggle("primary", Boolean(primary));
  // `aria-disabled` em vez de `disabled` mantém a dica visível ao passar o mouse.
  element.ariaDisabled = String(disabled);
  if (disabled) {
    element.addEventListener("pointerdown", (e) => e.pointerType !== "touch" && e.preventDefault());
    onTap(element, null);
  } else onPress(element, action);
  if (tip) tips.set(element, tip);
  return element;
}

export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
