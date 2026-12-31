# Contributing to StockFlow

Contributions, real-world bill parser edge cases, and bug reports are welcome!

## Local Development

```bash
git clone https://github.com/shivansh189/stockflow.git
cd stockflow
npm run dev
```

Open `http://localhost:3000`. No bundler build step is required.

## Running Tests

Always run syntax checks and the 25-SKU real-world hardware stress suite before opening a PR:

```bash
npm test
```

## Guidelines
- Keep the app zero-build and offline-first (all core features must work without external servers).
- Escape all user/OCR text rendered into HTML with `esc()`.
- Bump the service worker cache version in `sw.js` and query string versions in `index.html` when changing JS/CSS.
