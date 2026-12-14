# snowfall-dom

Snow falls over your page and settles on your elements. Visitors can roll it into snowballs and build a snowman.

No dependencies. React is optional. Reduced motion turns it off.

## Script tag

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/snowfall-dom/dist/cdn/snowfall.js"></script>
```

It loads 16 KB gzipped. The snowball code, 8 KB more, loads when the browser is idle on mouse devices. Phones skip it.

Set options with data attributes: `data-flakes`, `data-color`, `data-z-index`, `data-season="12-01..01-06"`, `data-interactive="false"`, `data-accumulate="false"`, `data-selector`, `data-start-delay`. Add `data-toggle="false"`, `data-toggle-position`, `data-stop-label` or `data-start-label` to change the stop button. Add `data-manual` to load without starting, then call `SnowfallDOM.createSnowfall()`.

## npm

```ts
import { createSnowfall } from "snowfall-dom";

const snow = createSnowfall({ flakes: 80, season: { start: [12, 1], end: [1, 6] } });
snow.destroy();
```

## React

```tsx
import { Snowfall } from "snowfall-dom/react";

<Snowfall flakes={60} zIndex={50} />;
```

## Options

| Option | Default |
| --- | --- |
| `flakes` | `60` desktop, `30` mobile |
| `color` | `#fffbf8` |
| `zIndex` | `1000` |
| `interactive` | `true` |
| `accumulate` | `true` |
| `selector` | `DEFAULT_SELECTOR` |
| `season` | always on |
| `respectReducedMotion` | `true` |
| `startDelay` | `0` ms |
| `persist` | `true` |
| `ticker` | `requestAnimationFrame` |
| `scroll` | `window` |
| `toggle` | stop button, bottom left |
| `config` | every color and physics value |

`persist` keeps the snow build-up across page loads in one tab.

The instance has `pause()`, `resume()`, `reset()`, `refresh()` and `destroy()`. Call `reset()` after a client-side route change. One page runs one snowfall.

## Where snow lands

```html
<div data-snow-catch>Always holds snow.</div>
<div data-snow-frozen>Grows ice and icicles.</div>
<nav data-snow-ignore>Never holds snow.</nav>
```

## Stop button

A small button lets visitors stop the snow, as WCAG 2.2.2 asks for moving content. It remembers the choice. Set `toggle: { position, labels, remember }` to change it, or `toggle: false` if you ship your own control with `pause()`.

## Smooth scroll

Pass adapters so snow stays in step with a custom scroller:

```ts
createSnowfall({
  ticker: { add: (fn) => gsap.ticker.add(fn), remove: (fn) => gsap.ticker.remove(fn) },
  scroll: { get: () => lenis.scroll, by: (d) => lenis.scrollTo(lenis.scroll + d, { immediate: true }) },
});
```

## Develop

`bun run demo` opens a playground. `bun run check` runs types, tests, the build and the size budget.

## License

MIT
