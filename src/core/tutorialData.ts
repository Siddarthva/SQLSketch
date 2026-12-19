export type ControlZoneCategory = 'top-bar' | 'mouse-zoom' | 'right-rail' | 'shortcuts'

export interface TutorialChapter {
  id: string
  label: string
}

export interface ControlMapZone {
  id: string
  name: string
  shortLabel: string
  category: ControlZoneCategory
  shortcut?: string
  whenToUse: string
  proTip: string
  area: 'header-left' | 'header-center' | 'header-right' | 'canvas-bottom' | 'right-rail'
}

export interface VerifiedShortcut {
  id: string
  keys: string
  action: string
  handlerKey: string
  group: 'Modes' | 'Create' | 'Edit' | 'View'
}

export interface ConstraintScenario {
  id: 'domain' | 'key' | 'entity' | 'referential'
  title: string
  subtitle: string
  validTitle: string
  validExample: string
  validNote: string
  violationTitle: string
  violationExample: string
  violationNote: string
  ruleDiagnostic: string
}

export interface CommonMistake {
  id: string
  title: string
  fix: string
}

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'interface', label: 'Interface' },
  { id: 'build-tables', label: 'Build Tables' },
  { id: 'connect-keys', label: 'Connect & Keys' },
  { id: 'constraints', label: 'Constraints' },
  { id: 'sql-studio', label: 'SQL Studio' },
]

export const CONTROL_MAP_ZONES: ControlMapZone[] = [
  {
    id: 'brand-project',
    name: 'SQLSketch Brand & Schema Dropdown',
    shortLabel: 'E-Commerce Orders',
    category: 'top-bar',
    whenToUse: 'Switch instantaneously between saved local projects in your browser workspace.',
    proTip: 'Every project keeps its own Undo/Redo stack, baseline snapshot, and autosave state.',
    area: 'header-left',
  },
  {
    id: 'templates-menu',
    name: 'Templates Menu',
    shortLabel: 'Templates',
    category: 'top-bar',
    whenToUse:
      'Start from a Blank Canvas or clone curated schemas (E-Commerce Orders, Blog Platform, University, Hospital, SaaS).',
    proTip: 'Picking Blank Canvas creates a new Untitled Schema without deleting your active work.',
    area: 'header-left',
  },
  {
    id: 'autosave-pill',
    name: 'Autosave Indicator',
    shortLabel: 'Saved',
    category: 'top-bar',
    whenToUse:
      'Confirm your edits are persisted locally in browser storage with zero cloud upload.',
    proTip: 'SQLSketch has zero backend — your schemas never leave your device.',
    area: 'header-left',
  },
  {
    id: 'mode-move',
    name: 'Move Mode',
    shortLabel: 'Move',
    category: 'top-bar',
    shortcut: 'H',
    whenToUse:
      'Drag empty canvas space to pan freely while dragging any table card moves that table.',
    proTip: 'Hold Shift and drag even in Move mode to draw a multi-select marquee box.',
    area: 'header-center',
  },
  {
    id: 'mode-select',
    name: 'Select Mode',
    shortLabel: 'Select',
    category: 'top-bar',
    shortcut: 'V',
    whenToUse: 'Drag empty canvas space to box-select multiple tables, groups, or notes at once.',
    proTip: 'Hold Space + drag (or middle-click drag) to pan instantaneously from any mode.',
    area: 'header-center',
  },
  {
    id: 'mode-link',
    name: 'Link Mode',
    shortLabel: 'Link',
    category: 'top-bar',
    shortcut: 'C',
    whenToUse:
      'Click a Source table and then a Target table to wire a relationship with no pixel-hunting.',
    proTip: 'Press Esc at any time to cancel a pending wire cleanly.',
    area: 'header-center',
  },
  {
    id: 'add-table-btn',
    name: '+ Table Button',
    shortLabel: '+ Table',
    category: 'top-bar',
    shortcut: 'E',
    whenToUse:
      'Create a strong entity with an automatic id BIGINT PK column and instant inline rename.',
    proTip: 'Double-clicking empty canvas spawns a new table directly under your cursor.',
    area: 'header-right',
  },
  {
    id: 'auto-layout-btn',
    name: 'Auto-Layout',
    shortLabel: 'Auto-Layout',
    category: 'top-bar',
    shortcut: 'L',
    whenToUse: 'Arrange tables cleanly with Dagre spacing and fit the diagram inside the viewport.',
    proTip: 'Domain group frames automatically re-pad around their member tables after layout.',
    area: 'header-right',
  },
  {
    id: 'health-pill',
    name: 'Validation Health Pill',
    shortLabel: '0 err · 0 warn',
    category: 'top-bar',
    whenToUse: 'Monitor live Domain, Key, Entity, and Referential Integrity status at a glance.',
    proTip: 'Click the pill to jump straight into the Rules tab filtered to active diagnostics.',
    area: 'header-right',
  },
  {
    id: 'undo-redo',
    name: 'Undo / Redo',
    shortLabel: 'Undo / Redo',
    category: 'shortcuts',
    shortcut: 'Ctrl/Cmd+Z · Shift+Z',
    whenToUse: 'Step backwards or forwards through schema, layout, relationship, and resize edits.',
    proTip: 'Dragging or resizing a domain group commits a single clean Undo snapshot on release.',
    area: 'header-right',
  },
  {
    id: 'sql-studio-btn',
    name: 'SQL Studio Button',
    shortLabel: 'SQL',
    category: 'top-bar',
    whenToUse: 'Open full DDL, Per-Table SQL, ALTER Constraints, Diff Migrations, and DML output.',
    proTip:
      'Hover any SQL line in the drawer to explain it in plain English and highlight its table.',
    area: 'header-right',
  },
  {
    id: 'overflow-menu',
    name: 'Overflow Menu (•••)',
    shortLabel: '•••',
    category: 'top-bar',
    whenToUse:
      'Export PNG/SVG, toggle Snap to Grid, switch Dark/Light theme, open Tutorial, or read About/Privacy.',
    proTip: 'Switch themes here anytime — color flips are instant for zero contrast flicker.',
    area: 'header-right',
  },
  {
    id: 'zoom-capsule',
    name: 'Bottom-Left Zoom Capsule',
    shortLabel: '− 100% + | Fit | Map',
    category: 'mouse-zoom',
    whenToUse:
      'Adjust zoom level, reset to 100%, fit the entire schema on screen, or toggle the minimap.',
    proTip: 'Scroll wheel zooms toward your cursor directly — no modifier key needed.',
    area: 'canvas-bottom',
  },
  {
    id: 'rail-add',
    name: 'Add Tab',
    shortLabel: 'Add',
    category: 'right-rail',
    whenToUse:
      'Drag or click Strong/Weak tables, Domain Groups, Notes, and quick column/key chips.',
    proTip: 'Domain groups organize layout and SQL sections only without changing table DDL.',
    area: 'right-rail',
  },
  {
    id: 'rail-edit',
    name: 'Edit (Inspector) Tab',
    shortLabel: 'Edit',
    category: 'right-rail',
    whenToUse:
      'Entity mode: Clone/Delete, Strong/Weak, description, columns (+/up/down/delete), Candidate Keys (UNIQUE NOT NULL), Secondary Indexes (CREATE INDEX). Relationship mode: direction header, Active Verb presets, Strong vs Weak/Identifying, Cardinality (1:1/1:N/N:1/M:N), per-side Mandatory/Optional, ON DELETE / ON UPDATE, FK column name, and Relationship Attributes.',
    proTip:
      'Double-click a table body or click More inside an edge popover to open this tab focused.',
    area: 'right-rail',
  },
  {
    id: 'rail-tree',
    name: 'Tree (Schema Explorer) Tab',
    shortLabel: 'Tree',
    category: 'right-rail',
    whenToUse:
      'Browse a collapsible, keyboard-navigable outline of entities, attributes, keys, and relationships.',
    proTip: 'Use Arrow keys to traverse items and Enter to jump straight into the Inspector.',
    area: 'right-rail',
  },
  {
    id: 'rail-rules',
    name: 'Rules (Validation) Tab',
    shortLabel: 'Rules',
    category: 'right-rail',
    whenToUse:
      'Inspect every constraint diagnostic grouped cleanly and jump to offending nodes on canvas.',
    proTip: 'On-card red/amber dots open this tab pre-filtered to that table.',
    area: 'right-rail',
  },
  {
    id: 'rail-sql',
    name: 'SQL Quick Preview Tab',
    shortLabel: 'SQL',
    category: 'right-rail',
    whenToUse:
      'Preview live compiled DDL alongside the canvas and expand to the full SQL Studio drawer.',
    proTip: 'When the canvas is empty, this tab guides you to add your first table.',
    area: 'right-rail',
  },
  {
    id: 'rail-guide',
    name: '? (Editor Guide) Tab',
    shortLabel: '?',
    category: 'right-rail',
    whenToUse: 'Open the concise quick-reference guide or launch this full interactive Tutorial.',
    proTip: 'Use the neon-purple button at the top of ? whenever you want to revisit the Tutorial.',
    area: 'right-rail',
  },
]

export const VERIFIED_SHORTCUTS: VerifiedShortcut[] = [
  {
    id: 'sc-palette',
    keys: 'Ctrl/Cmd + K',
    action: 'Toggle Command Palette',
    handlerKey: 'k',
    group: 'View',
  },
  {
    id: 'sc-esc',
    keys: 'Esc',
    action: 'Close dialog/popover, cancel Link mode, or clear selection',
    handlerKey: 'escape',
    group: 'View',
  },
  {
    id: 'sc-move',
    keys: 'H',
    action: 'Switch to Move (pan) mode',
    handlerKey: 'h',
    group: 'Modes',
  },
  {
    id: 'sc-select',
    keys: 'V',
    action: 'Switch to Select (marquee) mode',
    handlerKey: 'v',
    group: 'Modes',
  },
  {
    id: 'sc-link',
    keys: 'C',
    action: 'Toggle Link (click-to-connect) mode',
    handlerKey: 'c',
    group: 'Modes',
  },
  {
    id: 'sc-ent',
    keys: 'E',
    action: 'Arm Strong Table placement tool',
    handlerKey: 'e',
    group: 'Create',
  },
  {
    id: 'sc-went',
    keys: 'W',
    action: 'Arm Weak Table placement tool',
    handlerKey: 'w',
    group: 'Create',
  },
  {
    id: 'sc-group',
    keys: 'G',
    action: 'Arm Domain Group placement tool',
    handlerKey: 'g',
    group: 'Create',
  },
  { id: 'sc-note', keys: 'N', action: 'Arm Note placement tool', handlerKey: 'n', group: 'Create' },
  {
    id: 'sc-undo',
    keys: 'Ctrl/Cmd + Z',
    action: 'Undo last change',
    handlerKey: 'z',
    group: 'Edit',
  },
  {
    id: 'sc-redo',
    keys: 'Ctrl/Cmd + Shift + Z',
    action: 'Redo change',
    handlerKey: 'z',
    group: 'Edit',
  },
  {
    id: 'sc-redo-y',
    keys: 'Ctrl/Cmd + Y',
    action: 'Redo change (alternate)',
    handlerKey: 'y',
    group: 'Edit',
  },
  {
    id: 'sc-copy',
    keys: 'Ctrl/Cmd + C',
    action: 'Copy selected tables and internal links',
    handlerKey: 'c',
    group: 'Edit',
  },
  {
    id: 'sc-paste',
    keys: 'Ctrl/Cmd + V',
    action: 'Paste copied subgraph',
    handlerKey: 'v',
    group: 'Edit',
  },
  {
    id: 'sc-dup',
    keys: 'Ctrl/Cmd + D',
    action: 'Duplicate selection',
    handlerKey: 'd',
    group: 'Edit',
  },
  {
    id: 'sc-del',
    keys: 'Delete / Backspace',
    action: 'Delete selected nodes or edges',
    handlerKey: 'delete',
    group: 'Edit',
  },
  {
    id: 'sc-layout',
    keys: 'L',
    action: 'Run Auto-Layout and fit diagram',
    handlerKey: 'l',
    group: 'View',
  },
  {
    id: 'sc-focus',
    keys: 'F',
    action: 'Toggle Focus Mode on selected entity',
    handlerKey: 'f',
    group: 'View',
  },
]

export const VERB_PRESETS = [
  'places',
  'contains',
  'belongs to',
  'categorizes',
  'has',
  'enrolls in',
] as const

export const CONSTRAINT_CARDS: ConstraintScenario[] = [
  {
    id: 'domain',
    title: '1. Domain Integrity',
    subtitle: 'Atomic values, valid SQL data types, and CHECK bounds.',
    validTitle: 'Atomic numeric column with CHECK',
    validExample: 'price_cents INT NOT NULL CHECK (price_cents >= 0)',
    validNote: 'Every row stores a single integer price of zero or more cents.',
    violationTitle: 'Unchecked or non-atomic value',
    violationExample: "tags VARCHAR(255) -- 'sale,featured,new'",
    violationNote: 'Packing delimited lists into one column prevents indexing and clean filtering.',
    ruleDiagnostic: 'Hint: Consider splitting multivalued attributes into a child table.',
  },
  {
    id: 'key',
    title: '2. Key / Uniqueness',
    subtitle: 'Minimal Primary Key, UNIQUE NOT NULL candidate keys, and secondary indexes.',
    validTitle: 'Distinct PK + Candidate Key',
    validExample: 'id BIGINT PRIMARY KEY, email VARCHAR(255) UNIQUE NOT NULL',
    validNote: 'Each customer row is uniquely identifiable by id and cannot share an email.',
    violationTitle: 'Missing Primary Key on Strong Table',
    violationExample: 'CREATE TABLE customer (email VARCHAR(255));',
    violationNote:
      'Without a PK, rows can duplicate silently and foreign keys have no reliable target.',
    ruleDiagnostic: 'Error: Strong table must define a Primary Key column.',
  },
  {
    id: 'entity',
    title: '3. Entity Integrity',
    subtitle: 'Primary Key columns can never accept NULL.',
    validTitle: 'Non-null Primary Key',
    validExample: 'id BIGINT PRIMARY KEY NOT NULL',
    validNote: 'Every entity instance must have a known, non-null identity.',
    violationTitle: 'Nullable Primary Key / SET NULL conflict',
    violationExample: 'id BIGINT PRIMARY KEY NULL -- or ON DELETE SET NULL on PK',
    violationNote: 'Allowing NULL in a PK breaks identity guarantees and causes orphan references.',
    ruleDiagnostic: 'Error: Primary Key columns are locked to NOT NULL.',
  },
  {
    id: 'referential',
    title: '4. Referential Integrity',
    subtitle:
      'Foreign Keys must match an existing parent PK (or be NULL if optional) with matching type.',
    validTitle: 'Matching type & existing parent',
    validExample: 'customer_id BIGINT NOT NULL REFERENCES customer(id)',
    validNote:
      'Type matches customer.id (BIGINT) and guarantees every order points to a real buyer.',
    violationTitle: 'Mismatched FK type or orphan target',
    violationExample: 'customer_id VARCHAR(36) REFERENCES customer(id) -- BIGINT',
    violationNote: 'Incompatible column types fail DDL execution in PostgreSQL and block joins.',
    ruleDiagnostic: 'Error: Foreign Key column type must match referenced Primary Key.',
  },
]

export const COMMON_MISTAKES: CommonMistake[] = [
  {
    id: 'unconfirmed-1n',
    title: 'Default 1:N left unconfirmed',
    fix: 'Click the edge pill to verify 1:1, 1:N, or M:N explicitly.',
  },
  {
    id: 'missing-pk',
    title: 'Missing Primary Key',
    fix: 'Keep an id BIGINT PK (or partial key PK* for weak entities).',
  },
  {
    id: 'reserved-words',
    title: 'Reserved SQL words',
    fix: 'Prefer purchase_order / member_user over bare order or user.',
  },
  {
    id: 'unnamed-junction',
    title: 'Unnamed M:N junction',
    fix: 'Name join tables explicitly (e.g., order_item) in the Inspector.',
  },
]
