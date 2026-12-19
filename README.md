# SQLSketch

**SQLSketch** is a zero-backend, local-first visual ER diagram designer and multi-dialect SQL studio built with Vue 3, TypeScript, Pinia, Tailwind CSS v4, and `@xyflow/vue`. Everything runs locally in the browser with no backend, no accounts, and no telemetry.

## Features

<<<<<<< HEAD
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
=======
- **Unified Table-Card ER Canvas:** Create strong and weak tables, columns, primary/partial/candidate keys, secondary indexes, auto-generated singular `snake_case` foreign keys, and derived `M:N` junction table preview cards.
- **Direct On-Canvas Editing:** Rename tables and columns inline, pick SQL types with length/precision, toggle `PK`/`NN`/`UQ`/`IDX` directly on rows, add columns with shorthand syntax (`email varchar(255) unique not null`), and use the floating mini-toolbar or scoped right-click menus.
- **Smooth Navigation & Linking:** Single `48px` top bar with `Move` (`H`), `Select` (`V`), and `Link` (`C`) modes, scroll-wheel zoom, `Space`/middle-drag pan, double-click table creation, whole-card handle drops, floating edge popovers, and `@dagrejs/dagre` auto-layout (`L`).
- **8-Point Resizable Domain Groups:** Dashed layout/SQL-section frames with 8-point resize handles, numeric Inspector `Width`/`Height` controls, enclosed-card clamping, and automatic expansion.
- **Templates & Blank Canvas:** Start from **Blank Canvas** or 5 curated templates (**E-Commerce Orders**, **Blog Platform**, **University Enrollment**, **Hospital / Clinic**, **SaaS Multi-Tenant**).
- **Live Validation Engine:** Real-time **Domain**, **Key / Uniqueness**, **Entity Integrity**, and **Referential Integrity** diagnostics with on-card markers linked to the Rules panel.
- **Multi-Dialect SQL Studio:** Generate formatted DDL, Per-Table SQL, `ALTER` constraints, live Schema Diff migrations, and DML for **PostgreSQL**, **MySQL**, and **SQLite**, with plain-English **Explain this SQL line** cross-highlighting.
- **Interactive Academy (`TutorialView`):** Lazy-loaded walkthrough covering the Studio interface, build flow, live Connection Playground, constraint toggles, real compiler SQL preview, and shortcuts.
- **Exports & Offline PWA:** Export `.sql`, vector `.svg`, `.png`, `.sqlsketch.json`, or Markdown data dictionary. Installable offline-ready PWA with strict CSP (`connect-src 'self'`).
- **AMOLED Dark & Light Themes:** True `#000000` AMOLED dark default and crisp light mode with instant theme switching and `prefers-reduced-motion` support.
>>>>>>> 55f404d (Update)

## Quick Start

**Requirements:** Node.js `>= 22.12.0` and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

## Scripts

| Command             | Description                                               |
| :------------------ | :-------------------------------------------------------- |
| `npm run dev`       | Start Vite development server                             |
| `npm run build`     | Build production bundle and PWA service worker to `dist/` |
| `npm run preview`   | Preview the built `dist/` bundle locally                  |
| `npm run typecheck` | Run TypeScript checking (`vue-tsc --noEmit`)              |
| `npm run lint`      | Run Biome formatter and linter checks (`biome check .`)   |
| `npm run format`    | Format source files with Biome                            |

## Build & Deployment

Build for standard root hosting (`/`):

```bash
npm run build
```

Serve the static contents of `dist/` on any static host (GitHub Pages, Cloudflare Pages, Netlify, Nginx, S3).

For subpath hosting (for example `/DBMSVIZ/`), set `VITE_BASE_PATH` at build time:

```bash
VITE_BASE_PATH=/DBMSVIZ/ npm run build
```

On Windows PowerShell:

```powershell
$env:VITE_BASE_PATH="/DBMSVIZ/"; npm run build
```

## Browser Support

Modern evergreen desktop and mobile browsers supporting ES2022, CSS Custom Properties, and Service Workers: Chrome/Edge, Firefox, and Safari (latest 2 versions).

## Privacy

SQLSketch runs 100% client-side with zero backend, zero accounts, zero analytics, and zero telemetry. It ships with a strict Content Security Policy (`connect-src 'self'`). All schemas stay in browser `localStorage` unless you export them manually.

## Folder Map

```text
.
├── index.html          # Entry HTML, CSP header, theme-color (#000000)
├── package.json        # Dependencies and build/quality scripts
├── package-lock.json   # Locked dependency versions
├── public/icons/       # Favicon and PWA manifest icons
├── src/
│   ├── App.vue         # Root shell (Studio <-> lazy TutorialView)
│   ├── main.ts         # Vue + Pinia entry point
│   ├── style.css       # Tailwind CSS v4 + AMOLED dark & light tokens
│   ├── components/     # Header, canvas nodes/edges, right-rail panels, tutorial chapters
│   ├── composables/    # Keyboard shortcut handling
│   ├── core/           # Pure schema types, templates, projection, layout, validator, SQL compiler
│   ├── stores/         # Pinia workspace store, undo/redo, localStorage persistence
│   ├── utils/          # SVG/PNG export, lazy SQL highlighter, view transitions
│   └── views/          # Lazy-loaded Interactive Academy view
├── biome.json          # Formatter and linter config
├── tsconfig.json       # App TypeScript config
├── tsconfig.node.json  # Build config TypeScript settings
└── vite.config.ts      # Vite, Tailwind CSS v4, and PWA config
```

## License

**Proprietary — All Rights Reserved.** See [LICENSE](LICENSE).
