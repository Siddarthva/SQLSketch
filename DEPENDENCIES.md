# ForgeER — Approved Dependencies

- **Node.js Verified:** `v24.16.0` (satisfies `>= 22.12`)
- **npm Verified:** `11.13.0`
- **License Policy:** Only `MIT`, `Apache-2.0`, `BSD`, `MPL-2.0`, or `ISC` licenses are permitted.

## Phase 1 Dependencies

| Package                | Version   | License             | Reason                                                                          | Lazy-loaded? |
| :--------------------- | :-------- | :------------------ | :------------------------------------------------------------------------------ | :----------- |
| `vue`                  | `3.5.47`  | `MIT`               | Core reactive UI framework (`>= 3.5.27`)                                        | No           |
| `pinia`                | `4.1.1`   | `MIT`               | Single-source-of-truth workspace & schema store                                 | No           |
| `@xyflow/vue`          | `2.1.0`   | `MIT`               | Interactive ER canvas (Vue Flow v2)                                             | No           |
| `@lucide/vue`          | `1.94.0`  | `ISC`               | UI icons                                                                        | No           |
| `motion-v`             | `2.14.1`  | `MIT`               | Reduced-motion-aware UI transitions                                             | No           |
| `@vueuse/core`         | `15.1.0`  | `MIT`               | Peer dependency for `motion-v` and browser composables                          | No           |
| `vite`                 | `8.4.4`   | `MIT`               | Frontend bundler & dev server (dev)                                             | Dev only     |
| `@vitejs/plugin-vue`   | `6.1.2`   | `MIT`               | Vite SFC compiler plugin (dev)                                                  | Dev only     |
| `typescript`           | `5.9.3`   | `Apache-2.0`        | Static type checking (dev; pinned `<7` for `vue-tsc` `./lib/tsc` compatibility) | Dev only     |
| `vue-tsc`              | `3.4.3`   | `MIT`               | Vue SFC TypeScript checker (dev)                                                | Dev only     |
| `@types/node`          | `26.6.12` | `MIT`               | Node.js types for build and test config (dev)                                   | Dev only     |
| `tailwindcss`          | `4.3.5`   | `MIT`               | Tailwind CSS v4 styling engine (dev)                                            | Dev only     |
| `@tailwindcss/vite`    | `4.3.5`   | `MIT`               | Tailwind CSS v4 Vite plugin (dev)                                               | Dev only     |
| `vite-plugin-pwa`      | `2.0.0`   | `MIT`               | PWA manifest, icons & offline Workbox asset caching (dev/build)                 | Dev/Build    |
| `vitest`               | `5.1.2`   | `MIT`               | Unit test runner (dev)                                                          | Dev only     |
| `@vue/test-utils`      | `2.6.0`   | `MIT`               | Vue SFC test utilities (dev)                                                    | Dev only     |
| `happy-dom`            | `21.0.4`  | `MIT`               | DOM environment for Vitest component tests (dev)                                | Dev only     |
| `@biomejs/biome`       | `2.6.11`  | `MIT OR Apache-2.0` | Linter and code formatter (dev)                                                 | Dev only     |
| `@playwright/test`     | `1.66.1`  | `Apache-2.0`        | End-to-end browser test runner (dev)                                            | Dev only     |
| `axe-core`             | `4.14.1`  | `MPL-2.0`           | WCAG 2.2 AA accessibility and contrast checks (dev)                             | Dev only     |
| `@axe-core/playwright` | `4.14.1`  | `MPL-2.0`           | Playwright integration for `axe-core` (dev)                                     | Dev only     |

## Phase 2 Dependencies

| Package             | Version | License | Reason                                                         | Lazy-loaded?     |
| :------------------ | :------ | :------ | :------------------------------------------------------------- | :--------------- |
| `@dagrejs/dagre`    | `3.1.5` | `MIT`   | Directed graph auto-layout (`TB` / `LR`) with bundled TS types | Yes (`import()`) |
| `@dagrejs/graphlib` | `4.1.0` | `MIT`   | Transitive graph structure dependency of `@dagrejs/dagre`      | Yes (bundled)    |

## Milestone M3 Dependencies

| Package         | Version   | License | Reason                                              | Lazy-loaded?     |
| :-------------- | :-------- | :------ | :-------------------------------------------------- | :--------------- |
| `sql-formatter` | `15.10.1` | `MIT`   | Multi-dialect DDL & DML SQL pretty formatting       | Yes (`import()`) |
| `shiki`         | `4.6.1`   | `MIT`   | Dual-theme syntax highlighting in SQL Studio Drawer | Yes (`import()`) |
