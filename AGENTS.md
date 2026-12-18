# ForgeER — Agent Rules & Architecture Contract

## Hard Constraints

- **Zero backend, zero accounts, zero paid APIs, zero telemetry.** No analytics, no external SaaS SDKs, no AI generation in v1.
- **License Gate:** Every runtime and dev dependency must be MIT, Apache-2.0, BSD, MPL-2.0, or ISC. Before installing any new package, run `npm view <pkg> version license` and append a row to `DEPENDENCIES.md` (package, version, license, reason, lazy-loaded?).
- **Single Source of Truth:** A normalized JSON graph state (`entities`, `attributes`, `relationships`, `groups`, `notes`) drives BOTH Chen and Physical views, the SQL compiler, seed generator, linters, diff engine, type generators, and interop serializers. Never derive SQL from DOM nodes.
- **Pure Logic Layer:** Keep `sqlCompiler`, `sqlParser`, `schemaDiff`, `schemaLinter`, `seedGenerator`, `typeGenerators`, and `dbml`/`mermaid`/`prisma`/`drizzle` serializers as pure TypeScript modules under `src/core/` with zero DOM or Vue imports so they can be unit- and property-tested cleanly.
- **Security & Privacy:** Strict Content Security Policy in `index.html`. Sanitize imported SQL, DBML, and Mermaid text before parsing/rendering. Display "Your data never leaves your browser" in the About dialog.
- **Honest Scope Claims:** Target PostgreSQL, MySQL, and SQLite (with PostgreSQL and SQLite tested in-browser via PGlite and sql.js in CI). Never claim full vendor DDL parity.

## Verified Stack & Breaking-Change Rules (Dec 2026)

- **Vue `>= 3.5.27` + Vite + TypeScript + Pinia v4 + Tailwind CSS v4** (`@tailwindcss/vite`, `@import "tailwindcss";`, `@theme` tokens in CSS, `@reference "../style.css";` in Vue `<style>` blocks using `@apply`).
- **Canvas:** Use **`@xyflow/vue`** (Vue Flow 2.0) — NEVER install `@vue-flow/*`. Import styles from `@xyflow/vue/style.css` (or `base.css`). Use separate `v-model:nodes` and `v-model:edges` (no `elements`), immutable node updates (`updateNode` / `updateNodeData`), `NodeChangeset` / `EdgeChangeset` (`changes.applyTo(...)`), `useVueFlowStore()` for raw reactive state, and `useInternalNode()` for measured dimensions.
- **Icons:** Use **`@lucide/vue`** — NEVER install `lucide-vue-next`.
- **Layout:** Use **`@dagrejs/dagre`** — NEVER legacy `dagre`.
- **Mermaid:** Pin `mermaid@^12` (do not install `v13-beta` unless requested).
- **Heavy WASM / Optional Bundles:** Lazy-load `@electric-sql/pglite`, `sql.js`, `@dbml/core`, `mermaid`, `@faker-js/faker`, and `yjs`/`y-webrtc` via dynamic `import()` so initial paint stays lightweight.
- **Collaboration Signaling:** `y-webrtc` bundles its own signaling server (`./bin/server.js`), NOT `y-websocket`. Always pass a configurable signaling URL and fall back cleanly to local-only mode if signaling is unreachable.

## Workflow & Verification Gates

- Work strictly **one phase at a time** in Planning Mode. Emit an **Implementation Plan Artifact** before editing files.
- Every phase must leave the app shippable with passing `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build`.
- Respect `prefers-reduced-motion` in all `motion-v` and CSS transitions, and maintain WCAG 2.2 AA contrast in both Obsidian Dark and Blueprint Light themes.
