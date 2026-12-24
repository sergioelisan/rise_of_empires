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

export interface Tip { title: string; body: string }
export const tips = new WeakMap<Element, Tip>();

/** Botão que age ao pressionar, como no cliente original, e também pelo teclado. */
export function button(
  label: string, action: () => void,
  options: { icon?: string; disabled?: boolean; active?: boolean; primary?: boolean; tip?: Tip } = {},
): HTMLButtonElement {
  const { icon, disabled = false, active, primary, tip } = options;
  const element = h("button", { type: "button" }, icon && h("img", { src: icon, alt: "" }), h("span", {}, label));
  element.classList.toggle("active", Boolean(active));
  element.classList.toggle("primary", Boolean(primary));
  // `aria-disabled` em vez de `disabled` mantém a dica visível ao passar o mouse.
  element.ariaDisabled = String(disabled);
  element.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (e.button === 0 && !disabled) action();
  });
  element.addEventListener("click", (e) => {
    if (e.detail === 0 && !disabled) action();
  });
  if (tip) tips.set(element, tip);
  return element;
}

export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
