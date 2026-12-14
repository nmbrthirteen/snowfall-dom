import { mountLayer, setListeners, type Listener } from "./dom";
import { readItem, writeItem } from "./storage";

export type TogglePosition = "bottom-left" | "bottom-right" | "top-left" | "top-right";

export type ToggleOptions = {
  position?: TogglePosition;
  labels?: { stop?: string; start?: string };
  remember?: boolean;
};

const STORE_KEY = "snowfall-dom:stopped";

const FLAKE = '<path d="M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>';
const SLASH =
  '<mask id="snowfall-dom-cut"><rect width="24" height="24" fill="#fff"/><path d="M3 3l18 18" stroke="#000" stroke-width="5"/></mask>' +
  '<g mask="url(#snowfall-dom-cut)">' +
  FLAKE +
  '</g><path d="M3 3l18 18"/>';
const ICON_EASE = "cubic-bezier(0.2, 0, 0, 1)";
const PRESS_EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
const REST = "rgba(10, 10, 10, 0.86)";
const HOVER = "rgba(28, 28, 28, 0.9)";

function icon(paths: string) {
  const span = document.createElement("span");
  span.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
    paths +
    "</svg>";
  Object.assign(span.style, {
    display: "grid",
    gridArea: "1 / 1",
    transition: `opacity 200ms ${ICON_EASE}, transform 200ms ${ICON_EASE}, filter 200ms ${ICON_EASE}`,
  });
  return span;
}

function show(span: HTMLElement, visible: boolean) {
  span.style.opacity = visible ? "1" : "0";
  span.style.transform = visible ? "scale(1)" : "scale(0.25)";
  span.style.filter = visible ? "blur(0px)" : "blur(4px)";
}

export function readStopped(remember: boolean): boolean {
  return remember && readItem("localStorage", STORE_KEY) === "1";
}

export function createToggle(
  options: ToggleOptions,
  zIndex: number,
  stopped: boolean,
  onChange: (stopped: boolean) => void,
) {
  const position = options.position ?? "bottom-left";
  const stopLabel = options.labels?.stop ?? "Stop snow";
  const startLabel = options.labels?.start ?? "Let it snow";
  const remember = options.remember !== false;
  const [vertical, horizontal] = position.split("-");
  const button = mountLayer(
    "button",
    {
      position: "fixed",
      [vertical]: `calc(16px + env(safe-area-inset-${vertical}))`,
      [horizontal]: `calc(16px + env(safe-area-inset-${horizontal}))`,
      zIndex: String(zIndex + 1),
      width: "44px",
      height: "44px",
      display: "grid",
      placeItems: "center",
      padding: "0",
      border: "0",
      borderRadius: "999px",
      background: REST,
      boxShadow: "0 0 0 1px rgba(255, 255, 255, 0.12), 0 4px 12px rgba(0, 0, 0, 0.3)",
      color: "#ffffff",
      cursor: "pointer",
      transition: `transform 160ms ${PRESS_EASE}, background-color 150ms ease`,
    },
    false,
  );
  button.type = "button";
  button.setAttribute("data-snowfall-toggle", "");

  const running = icon(FLAKE);
  const paused = icon(SLASH);
  button.append(running, paused);
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");

  const render = () => {
    show(running, !stopped);
    show(paused, stopped);
    const label = stopped ? startLabel : stopLabel;
    button.setAttribute("aria-label", label);
    button.title = label;
  };

  const onClick = () => {
    stopped = !stopped;
    if (remember) writeItem("localStorage", STORE_KEY, stopped ? "1" : null);
    render();
    onChange(stopped);
  };
  const onPress = () => {
    button.style.transform = "scale(0.96)";
  };
  const onEnter = () => {
    if (canHover.matches) button.style.background = HOVER;
  };
  const onLift = () => {
    button.style.transform = "";
  };
  const onLeave = () => {
    onLift();
    button.style.background = REST;
  };

  const listeners: Listener[] = [
    [button, "click", onClick],
    [button, "pointerdown", onPress],
    [button, "pointerup", onLift],
    [button, "pointerenter", onEnter],
    [button, "pointerleave", onLeave],
  ];
  setListeners(listeners, true);
  render();

  return {
    dispose() {
      setListeners(listeners, false);
      button.remove();
    },
  };
}
