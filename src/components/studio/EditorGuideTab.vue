<script setup lang="ts">
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Layers,
  Link2,
  Sparkles,
  Table2,
} from '@lucide/vue'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()
</script>

<template>
  <div class="space-y-4 text-xs leading-relaxed" data-testid="editor-guide-panel">
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-opacity hover:opacity-95"
      style="background-color: var(--cta-bg); color: var(--cta-fg)"
      data-testid="open-tutorial-from-guide"
      @click="store.openTutorial()"
    >
      <span class="flex items-center gap-2">
        <span>Open Full Interactive Tutorial</span>
      </span>
      <ArrowRight class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </button>
    <section
      class="rounded-xl border p-3"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
    >
      <h3 class="flex items-center gap-1.5 font-bold" style="color: var(--accent-blue)">
        <Table2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>1. Creating Entities (Tables)</span>
      </h3>
      <p class="mt-1.5" style="color: var(--text-secondary)">
        Click <strong>Strong Table</strong> in the Add tab or right-click empty canvas. New tables
        open inline rename automatically and include a <code class="font-mono">BIGINT PK</code>
        column. Use singular <code class="font-mono">snake_case</code> names (avoid bare SQL
        keywords like <code class="font-mono">order</code> or <code class="font-mono">user</code>).
      </p>
    </section>

    <section
      class="rounded-xl border p-3"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
    >
      <h3 class="font-bold" style="color: var(--text-primary)">
        2. Columns, Keys &amp; Reordering
      </h3>
      <ul class="mt-1.5 list-disc space-y-1 pl-4" style="color: var(--text-secondary)">
        <li>Click <strong>+</strong> in a table header or use the Inspector tab to add columns.</li>
        <li>Toggle <code class="font-mono">PK</code>, <code class="font-mono">AK/UQ</code>, <code class="font-mono">IDX</code>, <code class="font-mono">NN</code>, defaults, and <code class="font-mono">CHECK</code> rules.</li>
        <li>Drag a column row vertically within its card to reorder, or drop onto another table card to move it.</li>
      </ul>
    </section>

    <section
      class="rounded-xl border p-3"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
    >
      <h3 class="flex items-center gap-1.5 font-bold" style="color: var(--accent-purple)">
        <Link2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>3. Connecting Relationships</span>
      </h3>
      <p class="mt-1.5" style="color: var(--text-secondary)">
        Drag a handle dot from one table to another (or drop onto empty canvas to create and wire a
        new table). Pick <code class="font-mono">1:1</code>, <code class="font-mono">1:N</code>,
        <code class="font-mono">N:1</code>, or <code class="font-mono">M:N</code>, toggle
        <code class="font-mono">||</code> mandatory vs <code class="font-mono">o</code> optional
        participation, choose an active verb, and set <code class="font-mono">ON DELETE</code>.
      </p>
    </section>

    <section
      class="rounded-xl border p-3"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
    >
      <h3 class="flex items-center gap-1.5 font-bold" style="color: var(--text-primary)">
        <Layers class="h-3.5 w-3.5" aria-hidden="true" />
        <span>4. Domain Groups (Layout Only)</span>
      </h3>
      <p class="mt-1.5" style="color: var(--text-secondary)">
        Domain groups organize tables visually and act as SQL section headers — they do not alter
        table schemas. Moving tables inside expands group padding automatically.
      </p>
    </section>

    <section
      class="rounded-xl border p-3"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
    >
      <h3 class="flex items-center gap-1.5 font-bold" style="color: var(--accent-blue)">
        <CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>5. Recommended Build Sequence</span>
      </h3>
      <ol class="mt-1.5 list-decimal space-y-1 pl-4" style="color: var(--text-secondary)">
        <li>Add core Strong Tables and confirm Primary Keys.</li>
        <li>Wire relationships and confirm cardinality (<code class="font-mono">1:N</code> / <code class="font-mono">M:N</code>).</li>
        <li>Fill remaining attributes, defaults, and constraints.</li>
        <li>Add any Weak Tables linked via Identifying relationships.</li>
        <li>Resolve all validation dots, then open <strong>SQL Studio</strong>.</li>
      </ol>
    </section>

    <section
      class="rounded-xl border p-3"
      style="background-color: var(--bg-elevated); border-color: var(--border-warning)"
    >
      <h3 class="flex items-center gap-1.5 font-bold" style="color: var(--accent-warning)">
        <AlertTriangle class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Common Mistakes Flagged Automatically</span>
      </h3>
      <ul class="mt-1.5 list-disc space-y-1 pl-4" style="color: var(--text-secondary)">
        <li>Leaving a new relationship at unconfirmed default <code class="font-mono">1:N</code>.</li>
        <li>Weak table missing a partial key (<code class="font-mono">PK*</code>) or identifying link.</li>
        <li>Reserved SQL keywords as bare table names.</li>
        <li><code class="font-mono">M:N</code> relationship without a named junction table.</li>
      </ul>
    </section>
  </div>
</template>
