import { readItem, writeItem } from "./storage";

export type TogglePosition = "bottom-left" | "bottom-right" | "top-left" | "top-right";

export type ToggleOptions = {
  position?: TogglePosition;
  labels?: { stop?: string; start?: string };
  remember?: boolean;
};

const STORE_KEY = "snowfall-dom:stopped";

const ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/></svg>';

const SLASH = '<path d="M3 3l18 18" stroke-width="2.2"/>';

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
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("data-snow-ignore", "");
  button.setAttribute("data-snowfall-toggle", "");
  Object.assign(button.style, {
    position: "fixed",
    [vertical]: `calc(16px + env(safe-area-inset-${vertical}))`,
    [horizontal]: `calc(16px + env(safe-area-inset-${horizontal}))`,
    zIndex: String(zIndex + 1),
    width: "44px",
    height: "44px",
    display: "grid",
    placeItems: "center",
    padding: "0",
    border: "1px solid rgba(255, 255, 255, 0.18)",
    borderRadius: "999px",
    background: "rgba(15, 18, 26, 0.72)",
    color: "#ffffff",
    backdropFilter: "blur(8px)",
    cursor: "pointer",
    transition: "transform 160ms ease, background-color 160ms ease",
  });

  const render = () => {
    button.innerHTML = stopped ? ICON.replace("</svg>", `${SLASH}</svg>`) : ICON;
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
    button.style.transform = "scale(0.94)";
  };
  const onLift = () => {
    button.style.transform = "";
  };

  button.addEventListener("click", onClick);
  button.addEventListener("pointerdown", onPress);
  button.addEventListener("pointerup", onLift);
  button.addEventListener("pointerleave", onLift);
  render();
  document.body.appendChild(button);

  return {
    dispose() {
      button.removeEventListener("click", onClick);
      button.removeEventListener("pointerdown", onPress);
      button.removeEventListener("pointerup", onLift);
      button.removeEventListener("pointerleave", onLift);
      button.remove();
    },
  };
}
