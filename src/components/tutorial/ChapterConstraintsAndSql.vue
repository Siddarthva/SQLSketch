<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Sparkles } from '@lucide/vue'
import { computed, ref } from 'vue'
import { compileSchemaToSql } from '@/core/sqlCompiler'
import { getStarterTemplate } from '@/core/templates/starterTemplates'
import { COMMON_MISTAKES, CONSTRAINT_CARDS, VERIFIED_SHORTCUTS } from '@/core/tutorialData'
import type { Dialect } from '@/core/types/schema'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()

const cardMode = ref<Record<string, 'valid' | 'violation'>>({
  domain: 'valid',
  key: 'valid',
  entity: 'valid',
  referential: 'valid',
})

const sqlDialect = ref<Dialect>('postgresql')
const sqlTab = ref<'full' | 'table' | 'constraints' | 'dml'>('full')
const highlightedBlock = ref<string>('customer')

const ecommerceTemplate = computed(() => getStarterTemplate('ecommerce-orders'))

const compiled = computed(() =>
  compileSchemaToSql(ecommerceTemplate.value, {
    dialect: sqlDialect.value,
    includeComments: true,
    autoCreateFkIndexes: true,
  }),
)

const displayedSql = computed(() => {
  if (sqlTab.value === 'full') return compiled.value.fullCreationSql
  if (sqlTab.value === 'constraints') return compiled.value.constraintsAlterSql
  if (sqlTab.value === 'table') {
    const match =
      compiled.value.perTable.find((t) => t.tableName === highlightedBlock.value) ??
      compiled.value.perTable[0]
    if (!match) return ''
    return [match.createSql, match.indexesSql, match.alterFksSql].filter(Boolean).join('\n\n')
  }
  const match =
    compiled.value.perTable.find((t) => t.tableName === highlightedBlock.value) ??
    compiled.value.perTable[0]
  return match?.dmlSql ?? ''
})

const blockExplanations: Record<string, string> = {
  customer: 'Strong entity with PK id BIGINT and UNIQUE email candidate key.',
  purchase_order: 'Holds customer_id FK referencing customer(id) with ON DELETE RESTRICT.',
  order_item:
    'Auto-generated M:N junction table with composite PK (purchase_order_id, product_id).',
  product: 'Catalog item linked to category via nullable category_id FK (ON DELETE SET NULL).',
}

const shortcutGroups = ['Modes', 'Create', 'Edit', 'View'] as const
</script>

<template>
  <!-- Chapter 5: Keys & 4 Relational Constraints -->
  <section
    id="tut-constraints"
    class="mx-auto max-w-6xl border-t px-6 py-20"
    style="border-color: var(--border-hairline)"
    data-testid="chapter-constraints"
  >
    <div class="max-w-2xl">
      <p
        class="font-mono text-[11px] font-semibold uppercase tracking-widest"
        style="color: var(--accent-blue)"
      >
        Chapter 05 · Constraints
      </p>
      <h2 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
        Keys &amp; the 4 relational constraints
      </h2>
      <p class="mt-2 text-sm leading-relaxed" style="color: var(--text-secondary)">
        Toggle each card between Valid and Violation to see the exact rule ForgeER checks in the Rules tab.
      </p>
    </div>

    <div class="mt-6 grid gap-4 md:grid-cols-2">
      <article
        v-for="card in CONSTRAINT_CARDS"
        :key="card.id"
        class="rounded-2xl border p-5"
        :style="{
          backgroundColor: 'var(--bg-surface)',
          borderColor:
            cardMode[card.id] === 'violation' ? 'var(--accent-error)' : 'var(--border-strong)',
        }"
        :data-testid="`constraint-card-${card.id}`"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold">{{ card.title }}</h3>
            <p class="mt-1 text-xs" style="color: var(--text-secondary)">{{ card.subtitle }}</p>
          </div>
          <div class="flex rounded-lg border p-0.5" style="border-color: var(--border-hairline); background-color: var(--bg-canvas)">
            <button
              type="button"
              class="rounded px-2 py-0.5 text-[10.5px] font-semibold"
              :style="
                cardMode[card.id] === 'valid'
                  ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
                  : { color: 'var(--text-secondary)' }
              "
              :data-testid="`constraint-valid-${card.id}`"
              @click="cardMode[card.id] = 'valid'"
            >
              Valid
            </button>
            <button
              type="button"
              class="rounded px-2 py-0.5 text-[10.5px] font-semibold"
              :style="
                cardMode[card.id] === 'violation'
                  ? {
                      backgroundColor: 'var(--accent-error)',
                      color: store.theme === 'dark' ? '#000000' : '#ffffff',
                    }
                  : { color: 'var(--text-secondary)' }
              "
              :data-testid="`constraint-violation-${card.id}`"
              @click="cardMode[card.id] = 'violation'"
            >
              Violation
            </button>
          </div>
        </div>

        <div
          class="mt-4 rounded-xl border p-3"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        >
          <div
            class="flex items-center gap-1.5 text-xs font-semibold"
            :style="{
              color: cardMode[card.id] === 'violation' ? 'var(--accent-error)' : 'var(--accent-blue)',
            }"
          >
            <CheckCircle2 v-if="cardMode[card.id] === 'valid'" class="h-3.5 w-3.5" aria-hidden="true" />
            <AlertTriangle v-else class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ cardMode[card.id] === 'valid' ? card.validTitle : card.violationTitle }}</span>
          </div>
          <pre
            class="mt-2 overflow-x-auto font-mono text-[11px]"
            style="color: var(--text-primary)"
          >{{ cardMode[card.id] === 'valid' ? card.validExample : card.violationExample }}</pre>
          <p class="mt-2 text-[11.5px] leading-relaxed" style="color: var(--text-secondary)">
            {{ cardMode[card.id] === 'valid' ? card.validNote : card.violationNote }}
          </p>
          <p
            v-if="cardMode[card.id] === 'violation'"
            class="mt-2 rounded border px-2 py-1 font-mono text-[10.5px]"
            style="
              background-color: var(--danger-bg);
              border-color: var(--accent-error);
              color: var(--accent-error);
            "
            :data-testid="`constraint-diagnostic-${card.id}`"
          >
            {{ card.ruleDiagnostic }}
          </p>
        </div>
      </article>
    </div>

    <!-- Common Mistakes Strip -->
    <div
      class="mt-6 rounded-2xl border p-4"
      style="background-color: var(--bg-surface); border-color: var(--border-warning)"
    >
      <div class="flex items-center gap-2 text-xs font-bold" style="color: var(--accent-warning)">
        <AlertTriangle class="h-4 w-4" aria-hidden="true" />
        <span>Common Mistakes Flagged Automatically</span>
      </div>
      <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          v-for="m in COMMON_MISTAKES"
          :key="m.id"
          class="rounded-xl border p-3 text-xs"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        >
          <div class="font-semibold" style="color: var(--text-primary)">{{ m.title }}</div>
          <p class="mt-1 text-[11px]" style="color: var(--text-secondary)">{{ m.fix }}</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Chapter 6: Diagram to SQL (Real Compiler Output) -->
  <section
    id="tut-sql-studio"
    class="mx-auto max-w-6xl border-t px-6 py-20"
    style="border-color: var(--border-hairline)"
    data-testid="chapter-sql-studio"
  >
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="max-w-2xl">
        <p
          class="font-mono text-[11px] font-semibold uppercase tracking-widest"
          style="color: var(--accent-purple)"
        >
          Chapter 06 · SQL Studio
        </p>
        <h2 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          Diagram to SQL — straight from the compiler
        </h2>
        <p class="mt-2 text-sm leading-relaxed" style="color: var(--text-secondary)">
          Select a table node to inspect its real compiled DDL, constraints, and DML across dialects.
        </p>
      </div>

      <div class="flex gap-1 rounded-lg border p-0.5" style="border-color: var(--border-hairline); background-color: var(--bg-surface)">
        <button
          v-for="d in (['postgresql', 'mysql', 'sqlite'] as const)"
          :key="d"
          type="button"
          class="rounded px-2.5 py-1 font-mono text-[11px] font-semibold uppercase"
          :style="
            sqlDialect === d
              ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
              : { color: 'var(--text-secondary)' }
          "
          @click="sqlDialect = d"
        >
          {{ d }}
        </button>
      </div>
    </div>

    <div class="mt-6 grid gap-5 lg:grid-cols-[0.9fr_1.4fr]">
      <!-- Highlightable Mini Diagram -->
      <div
        class="space-y-2.5 rounded-2xl border p-5"
        style="background-color: var(--bg-surface); border-color: var(--border-strong)"
      >
        <button
          v-for="tbl in (['customer', 'purchase_order', 'order_item', 'product'] as const)"
          :key="tbl"
          type="button"
          class="flex w-full flex-col rounded-xl border p-3 text-left font-mono text-xs"
          :style="{
            backgroundColor: highlightedBlock === tbl ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
            borderColor:
              highlightedBlock === tbl
                ? tbl === 'order_item'
                  ? 'var(--accent-purple)'
                  : 'var(--accent-blue)'
                : 'var(--border-hairline)',
          }"
          @click="highlightedBlock = tbl"
        >
          <span class="font-bold">{{ tbl }}</span>
          <span class="mt-1 font-sans text-[11px]" style="color: var(--text-secondary)">
            {{ blockExplanations[tbl] }}
          </span>
        </button>
      </div>

      <!-- Real Compiler SQL Output -->
      <div
        class="flex flex-col overflow-hidden rounded-2xl border"
        style="background-color: var(--bg-surface); border-color: var(--border-strong)"
      >
        <div
          class="flex flex-wrap gap-1 border-b p-2"
          style="border-color: var(--border-hairline); background-color: var(--bg-elevated)"
        >
          <button
            v-for="tab in ([
              { id: 'full', label: 'Full Creation DDL' },
              { id: 'table', label: 'Per-Table' },
              { id: 'constraints', label: 'ALTER Constraints' },
              { id: 'dml', label: 'DML (INSERT/UPDATE/JOIN)' },
            ] as const)"
            :key="tab.id"
            type="button"
            class="rounded-md px-2.5 py-1 text-[11px] font-semibold"
            :style="
              sqlTab === tab.id
                ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }
                : { color: 'var(--text-secondary)' }
            "
            @click="sqlTab = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>

        <pre
          tabindex="0"
          role="region"
          aria-label="Compiled SQL output"
          class="max-h-96 flex-1 overflow-auto p-4 font-mono text-[11px] leading-relaxed focus:outline-2"
          style="
            color: var(--text-primary);
            background-color: var(--bg-canvas);
            outline-color: var(--accent-blue);
          "
          data-testid="tutorial-sql-output"
        >{{ displayedSql }}</pre>
      </div>
    </div>
  </section>

  <!-- Chapter 7: Verified Shortcuts & Closing Finale -->
  <section
    id="tut-shortcuts"
    class="mx-auto max-w-6xl border-t px-6 py-20"
    style="border-color: var(--border-hairline)"
    data-testid="chapter-shortcuts"
  >
    <div class="max-w-2xl">
      <p
        class="font-mono text-[11px] font-semibold uppercase tracking-widest"
        style="color: var(--accent-blue)"
      >
        Chapter 07 · Shortcuts &amp; Launch
      </p>
      <h2 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
        Verified keyboard shortcuts
      </h2>
      <p class="mt-2 text-sm" style="color: var(--text-secondary)">
        Every binding listed below matches the live handler inside the Studio.
      </p>
    </div>

    <div class="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <div
        v-for="group in shortcutGroups"
        :key="group"
        class="rounded-2xl border p-4"
        style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
      >
        <h3 class="font-mono text-[11px] font-bold uppercase" style="color: var(--accent-purple)">
          {{ group }}
        </h3>
        <ul class="mt-3 space-y-2 text-xs">
          <li
            v-for="sc in VERIFIED_SHORTCUTS.filter((s) => s.group === group)"
            :key="sc.id"
            class="flex flex-col gap-0.5"
          >
            <kbd
              class="w-fit rounded border px-1.5 py-0.5 font-mono text-[10px]"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--border-strong);
                color: var(--accent-blue);
              "
            >
              {{ sc.keys }}
            </kbd>
            <span class="text-[11px]" style="color: var(--text-secondary)">{{ sc.action }}</span>
          </li>
        </ul>
      </div>
    </div>

    <!-- Closing CTA Banner -->
    <div
      class="mt-12 rounded-3xl border p-8 text-center"
      style="background-color: var(--bg-surface); border-color: var(--border-strong)"
    >
      <div class="mx-auto inline-flex items-center gap-1.5 text-xs font-semibold" style="color: var(--accent-purple)">
       
        <span>Ready to build?</span>
      </div>
      <h3 class="mt-2 text-2xl font-bold tracking-tight">
        Put your schema on the canvas.
      </h3>
      <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          class="rounded-xl px-5 py-2.5 text-sm font-semibold"
          style="background-color: var(--cta-bg); color: var(--cta-fg)"
          @click="store.openStudio('blank-canvas')"
        >
          Open Blank Canvas
        </button>
        <button
          type="button"
          class="rounded-xl border px-5 py-2.5 text-sm font-semibold hover:bg-[var(--bg-hover)]"
          style="background-color: var(--bg-elevated); border-color: var(--border-strong)"
          @click="store.openStudio('ecommerce-orders')"
        >
          Load E-Commerce Orders
        </button>
        <button
          type="button"
          class="rounded-xl border px-5 py-2.5 text-sm font-medium hover:bg-[var(--bg-hover)]"
          style="border-color: var(--border-hairline); color: var(--text-secondary)"
          @click="store.openStudio()"
        >
          Back to Current Schema
        </button>
      </div>
    </div>
  </section>
</template>
