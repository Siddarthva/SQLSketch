<div align="center">

<br />

<img src="public/icons/icon.svg" alt="ForgeER Logo" width="56" height="56" />

# SQLSketch

**A minimal, local-first ER schema designer and SQL studio.**

Design relational tables, keys, and relationships on an AMOLED-black canvas.<br />
Validate constraints as you work and export clean DDL — directly in your browser.

<br />

[![Vue 3](https://img.shields.io/badge/Vue-3.5+-050508?style=flat-square&logo=vuedotjs&logoColor=38BDF8&labelColor=050508&color=0284C7)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-050508?style=flat-square&logo=typescript&logoColor=60A5FA&labelColor=050508&color=1D4ED8)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-050508?style=flat-square&logo=tailwindcss&logoColor=38BDF8&labelColor=050508&color=0284C7)](https://tailwindcss.com/)
[![xyflow](https://img.shields.io/badge/xyflow%2Fvue-2.1-050508?style=flat-square&labelColor=050508&color=6D28D9)](https://xyflow.com/)
[![PWA](https://img.shields.io/badge/PWA-Offline--Ready-050508?style=flat-square&labelColor=050508&color=7C3AED)](#privacy--architecture)
[![WCAG 2.2 AA](https://img.shields.io/badge/WCAG%202.2-AA%20Checked-050508?style=flat-square&labelColor=050508&color=1E1E2E)](#quality--verification)

<br />

[Overview](#overview) &nbsp;·&nbsp; [Capabilities](#capabilities) &nbsp;·&nbsp; [Quick Start](#quick-start) &nbsp;·&nbsp; [Architecture](#architecture) &nbsp;·&nbsp; [Roadmap](#roadmap)

<br />

<!-- Replace with a dark-mode screenshot of your canvas -->
<img src="docs/preview.png" alt="ForgeER workspace preview" width="100%" />

</div>

<br />

---

## Overview

Relational database design usually forces a split workflow: visual tools sketch boxes cleanly without generating runnable schema code, while raw SQL editors obscure table relationships at a glance.

**ForgeER** unifies both in a quiet, distraction-free workspace. One normalized JSON graph drives the visual canvas, constraint diagnostics, and SQL output — with no backend server, no accounts, and no telemetry.

> **Your data never leaves your browser.** Schemas persist locally via browser storage and run offline as an installable PWA.

---

## Capabilities

| Area                        | What It Does                                                                                                                                                                                                                                     |
| :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Visual Modeling**         | Interactive table-card canvas built on `@xyflow/vue` with domain grouping frames, notes, cardinalities (`1:1`, `1:N`, `N:1`, `M:N`), optional/mandatory participation, and referential actions (`CASCADE`, `SET NULL`, `RESTRICT`, `NO ACTION`). |
| **Templates & Blank Start** | Open straight into starter schemas (such as **E-Commerce Orders** and **Blog Platform**) or start from a **Blank Canvas**.                                                                                                                       |
| **Live Constraint Checks**  | Surface model warnings and integrity checks (domain, uniqueness, entity integrity, and referential rules) from a single header status indicator.                                                                                                 |
| **SQL & Diagram Output**    | Generate relational DDL from the underlying graph state alongside export workflows (`PNG` / `SVG` snapshots and `.sql` schema scripts).                                                                                                          |
| **AMOLED & Light Themes**   | Pure-black monochrome dark canvas paired with restrained neon blue (`PK`, focus, `1:1`/`1:N`) and neon purple (`FK`, `M:N`, primary actions), plus a crisp high-contrast light theme.                                                            |
| **Offline PWA & Security**  | Installable via `vite-plugin-pwa` with Workbox precaching and a strict Content Security Policy (`connect-src 'self'`, `object-src 'none'`).                                                                                                      |

---

## Aesthetic System

ForgeER is designed to stay visually quiet so schema structure remains the focal point.

| Token Role             | Dark (AMOLED)         | Accent / Semantic                                 |
| :--------------------- | :-------------------- | :------------------------------------------------ |
| Canvas                 | `#000000`             | True black surface                                |
| Card / Panel           | `#050508` / `#0A0A10` | Crisp `1px` hairlines (`#1A1A24` / `#2A2A38`)     |
| Primary Keys & Focus   | —                     | Neon Blue `#38BDF8` / `#60A5FA`                   |
| Foreign Keys & Actions | —                     | Neon Purple `#A855F7` / `#7C3AED`                 |
| Validation States      | —                     | Red `#F87171` (error) · Amber `#FBBF24` (warning) |

Both dark and light themes avoid mid-transition color interpolation on interactive controls and respect `prefers-reduced-motion`.

---

## Quick Start

**Prerequisites:** Node.js `>= 22.12` and npm.

```bash
# 1. Clone the repository
git clone [https://github.com/](https://github.com/)<your-username>/DBMSVIZ.git
cd DBMSVIZ

# 2. Install dependencies
npm install

# 3. Start the local dev server
npm run dev
```

### Production Build & Preview

```bash
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

### Subpath Deployment (GitHub Pages)

`vite.config.ts` supports custom base paths through `VITE_BASE_PATH` (defaulting to `'/'`):

```bash
VITE_BASE_PATH=/DBMSVIZ/ npm run build
```

Manifest icons, `start_url`, `scope`, and static asset URLs rewrite cleanly under the configured subpath.

---

## Architecture

ForgeER enforces a **single-source-of-truth** rule: visual nodes never drive SQL directly. A normalized JSON `SchemaGraph` stored in Pinia feeds the canvas projection, validation engine, and exports simultaneously.

```text
DBMSVIZ/
├── .github/workflows/ci.yml      # Typecheck, lint, unit tests, build & Pages deploy
├── e2e/
│   ├── helpers/axe.ts            # axe-core WCAG 2.2 AA audit helper
│   └── smoke.spec.ts             # Dark, light & About dialog E2E checks
├── public/icons/                 # SVG & maskable PWA app icons
├── src/
│   ├── core/
│   │   ├── types/schema.ts       # Canonical SchemaGraph data contracts
│   │   └── templates/            # Bundled starter schemas
│   ├── stores/schemaStore.ts     # Pinia state & localStorage persistence
│   ├── components/
│   │   ├── StudioHeader.vue      # Top workspace controls & theme toggle
│   │   ├── CanvasWorkspace.vue   # @xyflow/vue canvas shell
│   │   └── AboutDialog.vue       # Local-first privacy notice
│   ├── style.css                 # Tailwind v4 @theme design tokens
│   ├── App.vue
│   └── main.ts
├── DEPENDENCIES.md               # Verified packages, versions & licenses
├── biome.json                    # Formatting & lint rules
├── playwright.config.ts
├── vitest.config.ts
└── vite.config.ts                # Vite + Tailwind v4 + PWA plugin config
```

---

## Tech Stack

| Layer             | Technology                                                           |
| :---------------- | :------------------------------------------------------------------- |
| Framework         | Vue 3 (`>= 3.5.27`), TypeScript `5.9.3` (pinned `< 7` for `vue-tsc`) |
| Build & Styling   | Vite, Tailwind CSS v4 (`@tailwindcss/vite`)                          |
| Canvas & Icons    | `@xyflow/vue` `2.1.0`, `@lucide/vue`                                 |
| State & Motion    | Pinia, `motion-v`                                                    |
| Offline / PWA     | `vite-plugin-pwa` (Workbox precache)                                 |
| Quality & Testing | Biome, Vitest, Playwright, `axe-core`                                |

Every dependency and its license is tracked in [`DEPENDENCIES.md`](./DEPENDENCIES.md).

---

## Quality & Verification

Run the full local check suite before opening a pull request:

```bash
npm run typecheck   # vue-tsc --noEmit
npm run lint        # biome check .
npm run test        # Vitest unit tests
npm run build       # Production Vite + PWA bundle
npm run test:e2e    # Playwright + axe-core WCAG 2.2 AA checks
```

**Baseline verification posture:**

- **Zero-error static checks:** Type checking and Biome formatting/linting run in CI.
- **Accessibility:** `axe-core` verifies WCAG 2.0/2.1/2.2 A & AA rules across both dark and light themes with zero violations in smoke tests.
- **CSP compliance:** Strict Content Security Policy tested under `npm run preview` with zero console or page errors.

---

## Privacy & Architecture

- **No backend services** — works statically from GitHub Pages or Cloudflare Pages.
- **No analytics or tracking** — zero external telemetry SDKs.
- **Strict CSP** — `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `connect-src 'self'`, `object-src 'none'`.
- **OSI-friendly dependency gate** — new packages require version and license verification in [`DEPENDENCIES.md`](./DEPENDENCIES.md) before installation.

---

## Roadmap

Planned free, browser-only expansions for future milestones:

- [ ] Multi-dialect SQL studio (PostgreSQL, MySQL, SQLite) with `sql-formatter`, `shiki` highlighting, and line-to-node explanations
- [ ] In-browser WASM database sandbox (`@electric-sql/pglite` for PostgreSQL, `sql.js` for SQLite)
- [ ] Real SQL reverse engineering via `node-sql-parser` (including `ALTER TABLE ... ADD CONSTRAINT`)
- [ ] Schema diff & destructive-change `ALTER TABLE` migration generator
- [ ] Interop import/export for DBML (`@dbml/core`), Mermaid `erDiagram`, Prisma, Drizzle, TypeScript, Zod, and JSON Schema
- [ ] IndexedDB version history snapshots & FK-aware seed generation (`@faker-js/faker`)
- [ ] Peer-to-peer live collaboration via `yjs` + `y-webrtc` (URL-hash rooms with local-only fallback)
- [ ] Expanded community template library & print-ready PDF data dictionaries

---

## Contributing

1. Fork the repository and create a feature branch.
2. Log any new dependency (with version and open-source license) in [`DEPENDENCIES.md`](./DEPENDENCIES.md).
3. Ensure `typecheck`, `lint`, `test`, `build`, and `test:e2e` all pass before submitting a PR.

---

<div align="center">

<br />

<sub>Built for clean schemas, quiet interfaces, and zero-backend workflows.</sub>

<br />

</div>
