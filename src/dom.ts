export type Listener = readonly [EventTarget, string, EventListenerOrEventListenerObject, AddEventListenerOptions?];

export function mountLayer<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  styles: Partial<CSSStyleDeclaration>,
  hidden = true,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (hidden) el.setAttribute("aria-hidden", "true");
  el.setAttribute("data-snow-ignore", "");
  Object.assign(el.style, styles);
  document.body.appendChild(el);
  return el;
}

export function setListeners(listeners: ReadonlyArray<Listener>, on: boolean) {
  for (const [target, type, handler, options] of listeners) {
    if (on) target.addEventListener(type, handler, options);
    else target.removeEventListener(type, handler, options);
  }
}
