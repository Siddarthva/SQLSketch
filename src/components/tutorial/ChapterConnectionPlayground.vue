<script setup lang="ts">
import { computed, ref } from 'vue'
import { compileSchemaToSql } from '@/core/sqlCompiler'
import { VERB_PRESETS } from '@/core/tutorialData'
import {
  type Cardinality,
  normalizeSchemaGraph,
  type Participation,
  type ReferentialAction,
  type RelationshipType,
  SCHEMA_VERSION,
} from '@/core/types/schema'

const cardinality = ref<Cardinality>('1:N')
const sourcePart = ref<Participation>('partial')
const targetPart = ref<Participation>('total')
const verb = ref<string>('places')
const onDelete = ref<ReferentialAction>('RESTRICT')
const relType = ref<RelationshipType>('strong')

const deleteConsequences: Record<string, string> = {
  RESTRICT: 'Blocks deleting a customer who still has orders.',
  CASCADE: 'Deleting a customer automatically deletes their orders.',
  'SET NULL': 'Deleting a customer clears customer_id to NULL (requires optional FK).',
  'NO ACTION': 'Defers parent-delete check until end of statement/transaction.',
}

const sourceMarker = computed(() => {
  if (cardinality.value === 'N:1') return sourcePart.value === 'total' ? '|<' : 'o<'
  if (cardinality.value === 'M:N') return sourcePart.value === 'total' ? '|<' : 'o<'
  return sourcePart.value === 'total' ? '||' : 'o|'
})

const targetMarker = computed(() => {
  if (cardinality.value === '1:1' || cardinality.value === 'N:1') {
    return targetPart.value === 'total' ? '||' : 'o|'
  }
  return targetPart.value === 'total' ? '|<' : 'o<'
})

const playgroundSql = computed(() => {
  const graph = normalizeSchemaGraph({
    schemaVersion: SCHEMA_VERSION,
    id: 'tut-playground',
    name: 'Playground',
    dialect: 'postgresql',
    updatedAt: '2026-12-19T00:00:00.000Z',
    groups: [],
    notes: [],
    entities: [
      {
        id: 'e-cust',
        name: 'customer',
        entityType: 'strong',
        isWeak: false,
        position: { x: 0, y: 0 },
        secondaryIndexes: [],
        compositeCandidateKeys: [],
      },
      {
        id: 'e-ord',
        name: 'purchase_order',
        entityType: relType.value === 'weak' ? 'weak' : 'strong',
        isWeak: relType.value === 'weak',
        position: { x: 300, y: 0 },
        secondaryIndexes: [],
        compositeCandidateKeys: [],
      },
    ],
    attributes: [
      {
        id: 'a-c-id',
        entityId: 'e-cust',
        kind: 'simple',
        isSingleValued: true,
        name: 'id',
        dataType: 'BIGINT',
        isPrimaryKey: true,
        isPartialKey: false,
        isCandidateKey: false,
        isForeignKey: false,
        isUnique: true,
        isNullable: false,
        isAutoIncrement: true,
        isMultiValued: false,
        isDerived: false,
        order: 0,
      },
      {
        id: 'a-o-id',
        entityId: 'e-ord',
        kind: 'simple',
        isSingleValued: true,
        name: relType.value === 'weak' ? 'order_no' : 'id',
        dataType: 'BIGINT',
        isPrimaryKey: relType.value === 'strong',
        isPartialKey: relType.value === 'weak',
        isCandidateKey: false,
        isForeignKey: false,
        isUnique: relType.value === 'strong',
        isNullable: false,
        isAutoIncrement: relType.value === 'strong',
        isMultiValued: false,
        isDerived: false,
        order: 0,
      },
    ],
    relationships: [
      {
        id: 'r-demo',
        name: verb.value,
        relationshipType: relType.value,
        sourceEntityId: 'e-cust',
        targetEntityId: 'e-ord',
        cardinality: cardinality.value,
        cardinalityConfirmed: true,
        sourceParticipation: sourcePart.value,
        targetParticipation: targetPart.value,
        source: {
          entityId: 'e-cust',
          cardinalitySide: cardinality.value === '1:1' || cardinality.value === '1:N' ? '1' : 'N',
          isOptional: sourcePart.value === 'partial',
        },
        target: {
          entityId: 'e-ord',
          cardinalitySide:
            cardinality.value === '1:1' || cardinality.value === 'N:1'
              ? '1'
              : cardinality.value === 'M:N'
                ? 'M'
                : 'N',
          isOptional: targetPart.value === 'partial',
        },
        onDelete: onDelete.value,
        onUpdate: 'CASCADE',
        junctionTableName: 'customer_purchase_order',
        attributes: [],
        position: { x: 150, y: 0 },
      },
    ],
  })

  return compileSchemaToSql(graph, { dialect: 'postgresql', includeComments: false })
    .fullCreationSql
})

const fkOwnerText = computed(() => {
  if (cardinality.value === 'M:N') {
    return 'Auto-creates junction table customer_purchase_order with composite PK (customer_id, purchase_order_id).'
  }
  if (cardinality.value === 'N:1') {
    return 'Places purchase_order_id FK on customer (the N side).'
  }
  if (cardinality.value === '1:1') {
    return 'Places customer_id FK + UNIQUE constraint on purchase_order.'
  }
  return 'Places customer_id FK on purchase_order (the N side).'
})
</script>

<template>
  <section
    id="tut-connect-keys"
    class="mx-auto max-w-6xl border-t px-6 py-20"
    style="border-color: var(--border-hairline)"
    data-testid="chapter-connection-playground"
  >
    <div class="max-w-2xl">
      <p
        class="font-mono text-[11px] font-semibold uppercase tracking-widest"
        style="color: var(--accent-purple)"
      >
        Chapter 04 · Connect &amp; Keys
      </p>
      <h2 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
        Live connection playground
      </h2>
      <p class="mt-2 text-sm leading-relaxed" style="color: var(--text-secondary)">
        Toggle cardinality, optionality, verbs, and ON DELETE actions to watch the Crow&apos;s Foot symbols, junction table, and real PostgreSQL DDL update live.
      </p>
    </div>

    <div class="mt-6 grid gap-5 lg:grid-cols-[1fr_1.35fr]">
      <!-- Controls -->
      <div
        class="space-y-4 rounded-2xl border p-5"
        style="background-color: var(--bg-surface); border-color: var(--border-strong)"
      >
        <div>
          <span class="text-[11px] font-semibold uppercase tracking-wider" style="color: var(--text-muted)">
            Cardinality
          </span>
          <div class="mt-1.5 grid grid-cols-4 gap-1.5">
            <button
              v-for="c in (['1:1', '1:N', 'N:1', 'M:N'] as const)"
              :key="c"
              type="button"
              class="rounded-lg border py-1.5 font-mono text-xs font-bold"
              :style="
                cardinality === c
                  ? {
                      backgroundColor: c === 'M:N' ? 'var(--cta-bg)' : 'var(--accent-primary)',
                      borderColor: c === 'M:N' ? 'var(--cta-bg)' : 'var(--accent-primary)',
                      color: c === 'M:N' ? 'var(--cta-fg)' : 'var(--accent-primary-fg)',
                    }
                  : {
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }
              "
              :data-testid="`pg-card-${c}`"
              @click="cardinality = c"
            >
              {{ c }}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <span class="text-[11px] font-semibold uppercase tracking-wider" style="color: var(--text-muted)">
              Source (customer)
            </span>
            <div class="mt-1.5 flex gap-1.5">
              <button
                v-for="p in (['total', 'partial'] as const)"
                :key="`s-${p}`"
                type="button"
                class="flex-1 rounded-lg border py-1 text-[11px] font-medium"
                :style="
                  sourcePart === p
                    ? { borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', backgroundColor: 'var(--bg-elevated)' }
                    : { borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-canvas)' }
                "
                @click="sourcePart = p"
              >
                {{ p === 'total' ? 'Mandatory ||' : 'Optional o' }}
              </button>
            </div>
          </div>

          <div>
            <span class="text-[11px] font-semibold uppercase tracking-wider" style="color: var(--text-muted)">
              Target (order)
            </span>
            <div class="mt-1.5 flex gap-1.5">
              <button
                v-for="p in (['total', 'partial'] as const)"
                :key="`t-${p}`"
                type="button"
                class="flex-1 rounded-lg border py-1 text-[11px] font-medium"
                :style="
                  targetPart === p
                    ? { borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', backgroundColor: 'var(--bg-elevated)' }
                    : { borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-canvas)' }
                "
                @click="targetPart = p"
              >
                {{ p === 'total' ? 'Mandatory ||' : 'Optional o' }}
              </button>
            </div>
          </div>
        </div>

        <div>
          <span class="text-[11px] font-semibold uppercase tracking-wider" style="color: var(--text-muted)">
            Active Verb
          </span>
          <div class="mt-1.5 flex flex-wrap gap-1.5">
            <button
              v-for="v in VERB_PRESETS"
              :key="v"
              type="button"
              class="rounded-full border px-2.5 py-0.5 text-[11px]"
              :style="
                verb === v
                  ? { borderColor: 'var(--accent-purple)', color: 'var(--accent-purple)', backgroundColor: 'var(--bg-elevated)' }
                  : { borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
              "
              @click="verb = v"
            >
              {{ v }}
            </button>
          </div>
        </div>

        <div>
          <span class="text-[11px] font-semibold uppercase tracking-wider" style="color: var(--text-muted)">
            ON DELETE Action
          </span>
          <div class="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <button
              v-for="act in (['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION'] as const)"
              :key="act"
              type="button"
              class="rounded-lg border px-2 py-1 font-mono text-[10.5px] font-semibold"
              :style="
                onDelete === act
                  ? { borderColor: 'var(--accent-purple)', color: 'var(--accent-purple)', backgroundColor: 'var(--bg-elevated)' }
                  : { borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
              "
              :data-testid="`pg-delete-${act.replace(/\s+/g, '-')}`"
              @click="onDelete = act"
            >
              {{ act }}
            </button>
          </div>
          <p class="mt-1.5 text-xs" style="color: var(--text-secondary)">
            {{ deleteConsequences[onDelete] }}
          </p>
        </div>

        <div>
          <span class="text-[11px] font-semibold uppercase tracking-wider" style="color: var(--text-muted)">
            Relationship Type
          </span>
          <div class="mt-1.5 flex gap-1.5">
            <button
              v-for="rt in (['strong', 'weak'] as const)"
              :key="rt"
              type="button"
              class="flex-1 rounded-lg border py-1 text-xs font-medium"
              :style="
                relType === rt
                  ? { borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', backgroundColor: 'var(--bg-elevated)' }
                  : { borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
              "
              @click="relType = rt"
            >
              {{ rt === 'strong' ? 'Strong' : 'Weak / Identifying' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Live Preview + SQL -->
      <div class="space-y-4">
        <div
          class="rounded-2xl border p-5"
          style="background-color: var(--bg-canvas); border-color: var(--border-strong)"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="font-mono font-bold" style="color: var(--accent-blue)">
              customer → purchase_order ({{ cardinality }})
            </span>
            <span class="font-mono text-[10.5px]" style="color: var(--text-muted)">
              {{ sourceMarker }} — {{ verb }} — {{ targetMarker }}
            </span>
          </div>

          <div class="mt-4 grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <div
              class="rounded-xl border p-3 font-mono text-[11px]"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
            >
              <div class="font-bold">customer</div>
              <div class="mt-1" style="color: var(--accent-blue)">PK id · BIGINT</div>
              <div
                v-if="cardinality === 'N:1'"
                style="color: var(--accent-purple)"
              >
                FK purchase_order_id · {{ sourcePart === 'total' ? 'NOT NULL' : 'NULL' }}
              </div>
            </div>

            <div
              class="rounded-full border px-3 py-1 text-center font-mono text-[10.5px] font-bold"
              :style="{
                borderColor: cardinality === 'M:N' ? 'var(--accent-purple)' : 'var(--accent-blue)',
                color: cardinality === 'M:N' ? 'var(--accent-purple)' : 'var(--accent-blue)',
                backgroundColor: 'var(--bg-surface)',
              }"
            >
              {{ cardinality }} · {{ verb }}
            </div>

            <div
              class="rounded-xl border p-3 font-mono text-[11px]"
              :style="{
                backgroundColor: 'var(--bg-surface)',
                borderColor: relType === 'weak' ? 'var(--accent-purple)' : 'var(--border-hairline)',
                borderStyle: relType === 'weak' ? 'double' : 'solid',
              }"
            >
              <div class="font-bold">purchase_order</div>
              <div class="mt-1" style="color: var(--accent-blue)">
                {{ relType === 'weak' ? 'PK* order_no' : 'PK id' }} · BIGINT
              </div>
              <div
                v-if="cardinality === '1:1' || cardinality === '1:N'"
                style="color: var(--accent-purple)"
              >
                FK customer_id · {{ cardinality === '1:1' ? 'UQ · ' : '' }}{{ targetPart === 'total' ? 'NOT NULL' : 'NULL' }}
              </div>
            </div>
          </div>

          <div
            v-if="cardinality === 'M:N'"
            class="mt-3 rounded-xl border border-dashed p-3 font-mono text-[11px]"
            style="background-color: var(--bg-surface); border-color: var(--accent-purple)"
            data-testid="pg-junction-preview"
          >
            <div class="flex items-center justify-between font-bold" style="color: var(--accent-purple)">
              <span>customer_purchase_order</span>
              <span class="text-[9.5px]">AUTO JUNCTION</span>
            </div>
            <div class="mt-1" style="color: var(--text-secondary)">
              PK/FK customer_id BIGINT · PK/FK purchase_order_id BIGINT
            </div>
          </div>

          <p class="mt-3 text-xs" style="color: var(--text-secondary)">
            {{ fkOwnerText }}
          </p>
        </div>

        <pre
          tabindex="0"
          role="region"
          aria-label="Live playground SQL preview"
          class="max-h-56 overflow-auto rounded-2xl border p-4 font-mono text-[11px] leading-relaxed focus:outline-2"
          style="
            background-color: var(--bg-surface);
            border-color: var(--border-hairline);
            color: var(--text-primary);
            outline-color: var(--accent-blue);
          "
          data-testid="pg-sql-preview"
        >{{ playgroundSql }}</pre>
      </div>
    </div>

    <!-- 2-Way Connection Guide -->
    <div class="mt-8 grid gap-4 md:grid-cols-2">
      <article
        class="rounded-2xl border p-5"
        style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
      >
        <h3 class="text-sm font-bold" style="color: var(--accent-blue)">
          (a) Drag-to-connect
        </h3>
        <p class="mt-2 text-xs leading-relaxed" style="color: var(--text-secondary)">
          Hover any table to reveal its 4 outer neon-blue handle dots. Drag a handle anywhere onto the target table body — no need to hit a tiny dot. Dropping on empty canvas opens a compact popover to <strong>Create Connected Table</strong> or <strong>Cancel</strong>.
        </p>
      </article>
      <article
        class="rounded-2xl border p-5"
        style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
      >
        <h3 class="text-sm font-bold" style="color: var(--accent-purple)">
          (b) Click-to-connect (Link mode)
        </h3>
        <p class="mt-2 text-xs leading-relaxed" style="color: var(--text-secondary)">
          Press <kbd class="rounded border px-1 font-mono text-[10px]" style="border-color: var(--border-strong)">C</kbd> (or click <strong>Link</strong> in the header). Click table A, follow the live purple wire, then click table B to connect cleanly. Press <strong>Esc</strong> to cancel at any time.
        </p>
      </article>
    </div>
  </section>
</template>
