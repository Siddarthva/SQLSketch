<script setup lang="ts">
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  FileCode2,
  Sparkles,
  Upload,
  X,
} from '@lucide/vue'
import { Motion } from 'motion-v'
import { computed, ref, watch } from 'vue'
import {
  buildSqlExplainMap,
  compileSchemaToSql,
  type SqlCompileOptions,
  type SqlExplainEntry,
} from '@/core/sqlCompiler'
import {
  type Dialect,
  normalizeSchemaGraph,
  SCHEMA_VERSION,
  type SchemaGraph,
} from '@/core/types/schema'
import { useSchemaStore } from '@/stores/schemaStore'
import {
  formatSqlCode,
  type HighlightedSqlToken,
  highlightSqlTokenLines,
} from '@/utils/sqlHighlight'

type StudioTab = 'full' | 'table' | 'constraints' | 'updation' | 'notation'
type UpdationSubTab = 'diff' | 'alter-snippets' | 'dml'

const store = useSchemaStore()

const activeTab = ref<StudioTab>('full')
const updationSubTab = ref<UpdationSubTab>('diff')
const selectedTableName = ref<string>('')
const copiedFeedback = ref(false)
const importError = ref('')

// Compiler Options
const includeDatabaseHeader = ref(false)
const includeDropTable = ref(false)
const ifNotExists = ref(true)
const quotedIdentifiers = ref(false)
const autoCreateFkIndexes = ref(true)
const inlineConstraints = ref(true)
const compositePrefixStyle = ref<'prefixed' | 'flat'>('prefixed')
const derivedMode = ref<'omit' | 'computed' | 'view'>('omit')
const includeComments = ref(true)
const includeConstraintLabExamples = ref(false)

const compileOptions = computed<SqlCompileOptions>(() => ({
  dialect: store.activeProject.dialect,
  includeDatabaseHeader: includeDatabaseHeader.value,
  includeDropTable: includeDropTable.value,
  ifNotExists: ifNotExists.value,
  quotedIdentifiers: quotedIdentifiers.value,
  autoCreateFkIndexes: autoCreateFkIndexes.value,
  inlineConstraints: inlineConstraints.value,
  compositePrefixStyle: compositePrefixStyle.value,
  derivedMode: derivedMode.value,
  includeComments: includeComments.value,
  includeConstraintLabExamples: includeConstraintLabExamples.value,
}))

const compiled = computed(() => compileSchemaToSql(store.activeProject, compileOptions.value))

watch(
  () => compiled.value.perTable,
  (list) => {
    if (list.length === 0) {
      selectedTableName.value = ''
      return
    }
    if (!list.some((t) => t.tableName === selectedTableName.value)) {
      selectedTableName.value = list[0].tableName
    }
  },
  { immediate: true },
)

// Sync canvas entity selection to Individual Table DDL selector
watch(
  () => store.selectedNodeIds,
  (ids) => {
    for (const id of ids) {
      const match = compiled.value.perTable.find((t) => t.entityId === id && !t.isDerived)
      if (match) {
        selectedTableName.value = match.tableName
        break
      }
    }
  },
)

const activeTableArtifact = computed(() => {
  return (
    compiled.value.perTable.find((t) => t.tableName === selectedTableName.value) ??
    compiled.value.perTable[0] ??
    null
  )
})

const activeRawText = computed(() => {
  if (activeTab.value === 'full') return compiled.value.fullCreationSql
  if (activeTab.value === 'table') {
    const t = activeTableArtifact.value
    if (!t) return '-- No tables in schema yet.'
    return [t.dropSql, '', t.createSql, t.indexesSql, t.alterFksSql].filter(Boolean).join('\n\n')
  }
  if (activeTab.value === 'constraints') return compiled.value.constraintsAlterSql
  if (activeTab.value === 'updation') {
    if (updationSubTab.value === 'diff') return store.schemaDiff.migrationSql
    if (updationSubTab.value === 'alter-snippets') {
      return activeTableArtifact.value?.alterSnippetsSql ?? '-- Select a table.'
    }
    return activeTableArtifact.value?.dmlSql ?? '-- Select a table.'
  }
  return compiled.value.relationalNotationText || '-- No tables in schema yet.'
})

const formattedCode = ref('')
const tokenLines = ref<HighlightedSqlToken[][]>([])
const hoveredSqlLine = ref<number | null>(null)

const activeExplainMap = computed<SqlExplainEntry[]>(() => {
  if (activeTab.value === 'notation') return []
  const text = formattedCode.value || activeRawText.value
  return buildSqlExplainMap(
    text,
    compiled.value.tables,
    activeTab.value === 'full' ? compiled.value.sourceMap : [],
  )
})

const explainByLine = computed(() => {
  const map = new Map<number, SqlExplainEntry>()
  for (const entry of activeExplainMap.value) {
    map.set(entry.line, entry)
  }
  return map
})

const activeExplainEntry = computed<SqlExplainEntry | null>(() => {
  if (hoveredSqlLine.value === null) return null
  return explainByLine.value.get(hoveredSqlLine.value) ?? null
})

const fallbackPlainLines = computed(() => (formattedCode.value || activeRawText.value).split('\n'))

function isLineHighlightedForSelection(lineNo: number): boolean {
  if (hoveredSqlLine.value === lineNo) return true
  const entry = explainByLine.value.get(lineNo)
  if (!entry) return false
  if (entry.entityId && store.selectedNodeIds.includes(entry.entityId)) return true
  if (entry.relationshipId && store.selectedEdgeIds.includes(entry.relationshipId)) return true
  return false
}

function handleLineInspect(lineNo: number) {
  hoveredSqlLine.value = lineNo
  const entry = explainByLine.value.get(lineNo)
  if (entry) {
    store.flashHighlightTarget({
      entityId: entry.entityId,
      columnId: entry.columnId,
      relationshipId: entry.relationshipId,
    })
  }
}

function clearLineInspect() {
  hoveredSqlLine.value = null
  store.flashHighlightTarget({})
}

watch(
  [activeRawText, () => store.activeProject.dialect, () => store.theme, activeTab],
  async ([raw, dialect, theme, tab]) => {
    hoveredSqlLine.value = null
    if (tab === 'notation') {
      formattedCode.value = raw
      tokenLines.value = []
      return
    }
    const fmt = await formatSqlCode(raw, dialect)
    formattedCode.value = fmt
    try {
      tokenLines.value = await highlightSqlTokenLines(fmt, theme)
    } catch {
      tokenLines.value = []
    }
  },
  { immediate: true },
)

async function copyCurrent() {
  try {
    await navigator.clipboard.writeText(formattedCode.value || activeRawText.value)
    copiedFeedback.value = true
    window.setTimeout(() => {
      copiedFeedback.value = false
    }, 1400)
  } catch {
    // Clipboard unavailable
  }
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function downloadSql() {
  const slug = store.activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'schema'
  downloadTextFile(`${slug}_${activeTab.value}.sql`, formattedCode.value || activeRawText.value)
}

function downloadJson() {
  const slug = store.activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'schema'
  downloadTextFile(
    `${slug}.forgeer.json`,
    JSON.stringify(store.activeProject, null, 2),
    'application/json',
  )
}

function downloadMarkdownDictionary() {
  const slug = store.activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'schema'
  downloadTextFile(`${slug}_data_dictionary.md`, compiled.value.markdownDictionary, 'text/markdown')
}

function handleJsonImport(event: Event) {
  importError.value = ''
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result)) as SchemaGraph
      if (parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.entities)) {
        importError.value = 'Invalid ForgeER v2 JSON file.'
        return
      }
      store.importGraphAsNewProject(normalizeSchemaGraph(parsed))
    } catch {
      importError.value = 'Could not parse JSON file.'
    }
  }
  reader.readAsText(file)
  input.value = ''
}

function focusTableOnCanvas(entityId?: string) {
  if (!entityId) return
  store.selectNode(entityId, false)
  store.flashHighlightEntity(entityId)
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
    role="presentation"
    @click.self="store.isSqlStudioOpen = false"
  >
    <Motion
      :initial="{ opacity: 0, x: 24 }"
      :animate="{ opacity: 1, x: 0 }"
      :transition="{ duration: 0.18 }"
      class="flex h-full w-full max-w-4xl flex-col border-l"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-hairline);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
      role="dialog"
      aria-modal="true"
      aria-labelledby="sql-studio-title"
    >
      <!-- Top Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
        style="border-color: var(--border-hairline)"
      >
        <div class="flex items-center gap-2.5">
          <FileCode2 class="h-5 w-5" style="color: var(--accent-1-1)" aria-hidden="true" />
          <div>
            <h2 id="sql-studio-title" class="text-sm font-bold">
              SQL Studio — {{ store.activeProject.name }}
            </h2>
            <p class="text-[11px]" style="color: var(--text-secondary)">
              Single-source-of-truth DDL, ALTER constraints, live diff migrations &amp; DML
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            :value="store.activeProject.dialect"
            aria-label="Target SQL dialect"
            class="h-8 rounded-lg border px-2.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.setDialect(($event.target as HTMLSelectElement).value as Dialect)"
          >
            <option value="postgresql">PostgreSQL</option>
            <option value="mysql">MySQL / MariaDB</option>
            <option value="sqlite">SQLite</option>
          </select>

          <button
            type="button"
            class="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="copyCurrent"
          >
            <Check v-if="copiedFeedback" class="h-3.5 w-3.5" style="color: var(--accent-1-1)" aria-hidden="true" />
            <Copy v-else class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ copiedFeedback ? 'Copied' : 'Copy' }}</span>
          </button>

          <button
            type="button"
            class="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold"
            style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
            @click="downloadSql"
          >
            <Download class="h-3.5 w-3.5" aria-hidden="true" />
            <span>.sql</span>
          </button>

          <button
            type="button"
            class="rounded-lg border p-1.5"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            aria-label="Close SQL Studio"
            @click="store.isSqlStudioOpen = false"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- 5 Main Tabs -->
      <div
        class="flex flex-wrap gap-1 border-b px-5 py-2"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        role="tablist"
        aria-label="SQL Studio views"
      >
        <button
          v-for="tab in ([
            { id: 'full', label: '1. Full Database Creation' },
            { id: 'table', label: '2. Individual Table DDL' },
            { id: 'constraints', label: '3. Relationships & Constraints ALTER' },
            { id: 'updation', label: '4. Updation (ALTER + DML)' },
            { id: 'notation', label: '5. Relational Text & Exports' },
          ] as const)"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          class="rounded-lg px-3 py-1.5 text-xs font-semibold"
          :style="
            activeTab === tab.id
              ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
              : { color: 'var(--text-secondary)' }
          "
          :data-testid="`sql-tab-${tab.id}`"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Compiler Toggles Strip -->
      <div
        v-if="activeTab === 'full'"
        class="flex flex-wrap items-center gap-3 border-b px-5 py-2 text-[11px]"
        style="border-color: var(--border-hairline); color: var(--text-secondary)"
      >
        <label class="inline-flex items-center gap-1">
          <input v-model="includeDatabaseHeader" type="checkbox" /> CREATE DATABASE
        </label>
        <label class="inline-flex items-center gap-1">
          <input v-model="includeDropTable" type="checkbox" /> DROP TABLE
        </label>
        <label class="inline-flex items-center gap-1">
          <input v-model="ifNotExists" type="checkbox" /> IF NOT EXISTS
        </label>
        <label class="inline-flex items-center gap-1">
          <input v-model="quotedIdentifiers" type="checkbox" /> Quote Identifiers
        </label>
        <label class="inline-flex items-center gap-1">
          <input v-model="inlineConstraints" type="checkbox" /> Inline FKs
        </label>
        <label class="inline-flex items-center gap-1">
          <input v-model="autoCreateFkIndexes" type="checkbox" /> FK Indexes
        </label>
        <label class="inline-flex items-center gap-1">
          Composite:
          <select
            v-model="compositePrefixStyle"
            class="rounded border px-1.5 py-0.5 text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          >
            <option value="prefixed">address_city</option>
            <option value="flat">city</option>
          </select>
        </label>
        <label class="inline-flex items-center gap-1">
          Derived:
          <select
            v-model="derivedMode"
            class="rounded border px-1.5 py-0.5 text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          >
            <option value="omit">Comment only</option>
            <option value="computed">Generated col</option>
            <option value="view">CREATE VIEW</option>
          </select>
        </label>
      </div>

      <!-- Sub-controls for Individual Table, Updation, and Exports -->
      <div
        v-if="activeTab === 'table' || activeTab === 'updation'"
        class="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2"
        style="border-color: var(--border-hairline)"
      >
        <div v-if="activeTab === 'updation'" class="flex items-center gap-1.5">
          <button
            v-for="sub in ([
              { id: 'diff', label: 'A. Live Schema Diff ALTER' },
              { id: 'alter-snippets', label: 'B. Table ALTER Snippets' },
              { id: 'dml', label: 'C. Table DML (INSERT/UPDATE/DELETE/JOIN)' },
            ] as const)"
            :key="sub.id"
            type="button"
            class="rounded-md border px-2.5 py-1 text-[11px] font-semibold"
            :style="
              updationSubTab === sub.id
                ? { backgroundColor: 'var(--bg-hover)', borderColor: 'var(--accent-1-1)', color: 'var(--text-primary)' }
                : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
            "
            @click="updationSubTab = sub.id"
          >
            {{ sub.label }}
          </button>
        </div>

        <div class="flex items-center gap-2">
          <label
            v-if="activeTab === 'table' || (activeTab === 'updation' && updationSubTab !== 'diff')"
            class="flex items-center gap-1.5 text-xs"
          >
            <span style="color: var(--text-secondary)">Table:</span>
            <select
              v-model="selectedTableName"
              class="h-7 rounded border px-2 font-mono text-xs"
              style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            >
              <option v-for="t in compiled.perTable" :key="t.tableName" :value="t.tableName">
                {{ t.tableName }}{{ t.isDerived ? ` (${t.derivedKind})` : '' }}
              </option>
            </select>
          </label>

          <label
            v-if="activeTab === 'updation' && updationSubTab === 'dml'"
            class="inline-flex items-center gap-1 text-[11px]"
            style="color: var(--text-secondary)"
          >
            <input v-model="includeConstraintLabExamples" type="checkbox" />
            Constraint Lab Examples
          </label>

          <button
            v-if="activeTab === 'updation' && updationSubTab === 'diff'"
            type="button"
            class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="store.captureBaselineSnapshot()"
          >
            <Camera class="h-3.5 w-3.5" aria-hidden="true" />
            Snapshot Current as Baseline
          </button>
        </div>
      </div>

      <!-- Body -->
      <div class="flex-1 overflow-y-auto p-5 space-y-4" data-lenis-prevent>
        <!-- Cross-highlighting Table Pills on Full Tab -->
        <div v-if="activeTab === 'full' && compiled.perTable.length > 0" class="flex flex-wrap gap-1.5">
          <button
            v-for="t in compiled.perTable"
            :key="`jump-${t.tableName}`"
            type="button"
            class="rounded-md border px-2 py-0.5 font-mono text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @click="focusTableOnCanvas(t.entityId)"
          >
            {{ t.tableName }}
          </button>
        </div>

        <!-- Destructive Diff Warnings -->
        <div
          v-if="activeTab === 'updation' && updationSubTab === 'diff' && store.schemaDiff.destructiveCount > 0"
          class="rounded-xl border p-3 text-xs"
          style="background-color: var(--danger-bg); border-color: var(--danger)"
        >
          <div class="flex items-center gap-1.5 font-bold" style="color: var(--danger)">
            <AlertTriangle class="h-4 w-4" aria-hidden="true" />
            <span>{{ store.schemaDiff.destructiveCount }} Destructive Migration Warning(s)</span>
          </div>
          <ul class="mt-1.5 list-disc pl-5 space-y-0.5 text-[11px]">
            <li
              v-for="item in store.schemaDiff.items.filter((i) => i.severity === 'destructive')"
              :key="item.id"
            >
              <strong>{{ item.summary }}</strong> — {{ item.warningReason }}
            </li>
          </ul>
        </div>

        <!-- Export Controls for Tab 5 -->
        <div v-if="activeTab === 'notation'" class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="downloadJson"
          >
            <Download class="h-3.5 w-3.5" aria-hidden="true" />
            Export .forgeer.json
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="downloadMarkdownDictionary"
          >
            <Download class="h-3.5 w-3.5" aria-hidden="true" />
            Export Data Dictionary (.md)
          </button>
          <label
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          >
            <Upload class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import .forgeer.json</span>
            <input type="file" accept=".json,application/json" class="sr-only" @change="handleJsonImport" />
          </label>
          <span v-if="importError" class="text-xs" style="color: var(--danger)">{{ importError }}</span>
        </div>

        <!-- Explain This SQL Line Bar -->
        <div
          v-if="activeTab !== 'notation'"
          class="flex min-h-9 items-center gap-2 rounded-xl border px-3 py-2 text-xs"
          data-testid="sql-explain-bar"
          :style="{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: activeExplainEntry ? 'var(--accent-purple)' : 'var(--border-hairline)',
            color: activeExplainEntry ? 'var(--text-primary)' : 'var(--text-secondary)',
          }"
        >
          <Sparkles class="h-3.5 w-3.5 shrink-0" style="color: var(--accent-purple)" aria-hidden="true" />
          <template v-if="activeExplainEntry">
            <span class="font-mono text-[10px] font-bold" style="color: var(--accent-blue)">
              L{{ activeExplainEntry.line }}
            </span>
            <span>{{ activeExplainEntry.explanation }}</span>
          </template>
          <span v-else>
            Hover or focus any SQL line to see a plain-English explanation and highlight its table or key on canvas.
          </span>
        </div>

        <!-- Empty Schema State -->
        <div
          v-if="activeTab !== 'notation' && compiled.perTable.length === 0"
          class="rounded-xl border border-dashed p-8 text-center text-xs"
          style="
            background-color: var(--bg-elevated);
            border-color: var(--border-hairline);
            color: var(--text-secondary);
          "
          data-testid="sql-studio-empty"
        >
          Add a table to generate SQL
        </div>

        <!-- Shiki Line-Interactive Highlighted Code or Plain Fallback -->
        <div
          v-else-if="tokenLines.length > 0 && activeTab !== 'notation'"
          class="overflow-x-auto rounded-xl border p-3 font-mono text-xs leading-relaxed"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          @mouseleave="clearLineInspect"
        >
          <div
            v-for="(lineTokens, idx) in tokenLines"
            :key="idx"
            tabindex="0"
            class="flex items-baseline gap-3 rounded px-1.5 py-0.5 focus:outline-none"
            :data-testid="`sql-line-${idx + 1}`"
            :style="{
              backgroundColor: isLineHighlightedForSelection(idx + 1)
                ? 'color-mix(in srgb, var(--accent-purple) 14%, transparent)'
                : 'transparent',
            }"
            @mouseenter="handleLineInspect(idx + 1)"
            @focus="handleLineInspect(idx + 1)"
            @click="focusTableOnCanvas(explainByLine.get(idx + 1)?.entityId)"
          >
            <span
              class="w-7 shrink-0 select-none text-right text-[10px]"
              style="color: var(--text-secondary)"
            >
              {{ idx + 1 }}
            </span>
            <span class="whitespace-pre">
              <span
                v-for="(tok, tIdx) in lineTokens"
                :key="tIdx"
                :style="{ color: tok.color }"
              >{{ tok.text }}</span>
            </span>
          </div>
        </div>
        <div
          v-else-if="activeTab !== 'notation'"
          class="overflow-x-auto rounded-xl border p-3 font-mono text-xs leading-relaxed"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          @mouseleave="clearLineInspect"
        >
          <div
            v-for="(rawLine, idx) in fallbackPlainLines"
            :key="idx"
            tabindex="0"
            class="flex items-baseline gap-3 rounded px-1.5 py-0.5 focus:outline-none"
            :data-testid="`sql-line-${idx + 1}`"
            :style="{
              backgroundColor: isLineHighlightedForSelection(idx + 1)
                ? 'color-mix(in srgb, var(--accent-purple) 14%, transparent)'
                : 'transparent',
            }"
            @mouseenter="handleLineInspect(idx + 1)"
            @focus="handleLineInspect(idx + 1)"
          >
            <span class="w-7 shrink-0 select-none text-right text-[10px]" style="color: var(--text-secondary)">
              {{ idx + 1 }}
            </span>
            <span class="whitespace-pre">{{ rawLine }}</span>
          </div>
        </div>
        <pre
          v-else
          class="overflow-x-auto rounded-xl border p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
        >{{ formattedCode || activeRawText }}</pre>
      </div>
    </Motion>
  </div>
</template>

<style scoped>
.shiki-container :deep(pre) {
  margin: 0;
  background: transparent !important;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  line-height: 1.6;
}
</style>
