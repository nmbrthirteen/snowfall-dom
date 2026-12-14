import type { createSnowballs } from "./snowballs";

export type Snowballs = ReturnType<typeof createSnowballs>;

const NO_SNOWBALLS: Snowballs = {
  canGrab: () => false,
  holding: () => false,
  grab: () => false,
  release: () => undefined,
  absorb: () => false,
  clear: () => undefined,
  update: () => undefined,
  draw: () => undefined,
};

export function createSnowballLoader(enabled: boolean) {
  let current = NO_SNOWBALLS;
  let requested = false;
  let disposed = false;
  let cancelPreload = () => {};

  const load = () => {
    if (requested || !enabled) return;
    requested = true;
    import("./snowballs").then(
      (module) => {
        if (!disposed) current = module.createSnowballs();
      },
      (error: unknown) => {
        requested = false;
        console.error("snowfall-dom: snowballs failed to load", error);
      },
    );
  };

  if (enabled && window.matchMedia("(any-pointer: fine)").matches) {
    if ("requestIdleCallback" in window) {
      const handle = window.requestIdleCallback(load, { timeout: 4000 });
      cancelPreload = () => window.cancelIdleCallback(handle);
    } else {
      const handle = setTimeout(load, 2000);
      cancelPreload = () => clearTimeout(handle);
    }
  }

  return {
    get: () => current,
    load,
    dispose() {
      disposed = true;
      cancelPreload();
    },
  };
}
