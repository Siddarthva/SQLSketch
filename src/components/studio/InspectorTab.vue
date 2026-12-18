<script setup lang="ts">
import { ArrowDown, ArrowUp, Copy, Plus, Sparkles, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'
import {
  type AttributeDef,
  type AttributeKind,
  type Cardinality,
  type EntityDef,
  type ReferentialAction,
  type RelationshipDef,
  SQL_DATA_TYPE_PRESETS,
} from '@/core/types/schema'
import { normalizeRelationshipId, useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()

const confirmDeleteEntityId = ref<string | null>(null)
const newSemanticNote = ref('')
const newIndexName = ref('')
const newIndexColId = ref('')
const newCkName = ref('')
const newCkColIds = ref<string[]>([])
const manualFkTargetId = ref('')
const manualFkName = ref('')

const selectedEntity = computed<EntityDef | null>(() => {
  for (const id of store.selectedNodeIds) {
    const ent = store.activeProject.entities.find((e) => e.id === id)
    if (ent) return ent
  }
  return null
})

const selectedAttribute = computed<AttributeDef | null>(() => {
  if (store.selectedAttributeId) {
    const a = store.activeProject.attributes.find((x) => x.id === store.selectedAttributeId)
    if (a) return a
  }
  for (const id of store.selectedNodeIds) {
    const a = store.activeProject.attributes.find((x) => x.id === id)
    if (a) return a
  }
  return null
})

const selectedRelAttr = computed<{ rel: RelationshipDef; attr: AttributeDef } | null>(() => {
  const info = store.selectedRelationshipAttrInfo
  if (info) {
    const rel = store.activeProject.relationships.find((r) => r.id === info.relationshipId)
    const attr = rel?.attributes.find((a) => a.id === info.attributeId)
    if (rel && attr) return { rel, attr }
  }
  for (const id of store.selectedNodeIds) {
    for (const rel of store.activeProject.relationships) {
      const attr = rel.attributes.find((a) => a.id === id)
      if (attr) return { rel, attr }
    }
  }
  return null
})

const selectedRelationship = computed<RelationshipDef | null>(() => {
  for (const edgeId of store.selectedEdgeIds) {
    const clean = normalizeRelationshipId(edgeId)
    const rel = store.activeProject.relationships.find((r) => r.id === clean)
    if (rel) return rel
  }
  for (const id of store.selectedNodeIds) {
    const rel = store.activeProject.relationships.find((r) => r.id === id)
    if (rel) return rel
  }
  return null
})

const selectedGroup = computed(() => {
  for (const id of store.selectedNodeIds) {
    const grp = store.activeProject.groups.find((g) => g.id === id)
    if (grp) return grp
  }
  return null
})

const selectedNote = computed(() => {
  for (const id of store.selectedNodeIds) {
    const note = store.activeProject.notes.find((n) => n.id === id)
    if (note) return note
  }
  return null
})

const entityColumns = computed(() => {
  if (!selectedEntity.value) return []
  return store.activeProject.attributes
    .filter((a) => a.entityId === selectedEntity.value?.id)
    .sort((a, b) => a.order - b.order)
})

const entityForeignKeys = computed(() => {
  if (!selectedEntity.value) return []
  const eid = selectedEntity.value.id
  return store.activeProject.relationships.filter(
    (r) =>
      r.cardinality !== 'M:N' &&
      ((r.cardinality === 'N:1' && r.sourceEntityId === eid) ||
        (r.cardinality !== 'N:1' && r.targetEntityId === eid)),
  )
})

const deletionImpact = computed(() => {
  if (!confirmDeleteEntityId.value) return null
  return store.getEntityDeletionImpact(confirmDeleteEntityId.value)
})

function addEntitySemanticNote() {
  if (!selectedEntity.value || !newSemanticNote.value.trim()) return
  const next = [...(selectedEntity.value.semanticNotes ?? []), newSemanticNote.value.trim()]
  store.updateEntity(selectedEntity.value.id, { semanticNotes: next })
  newSemanticNote.value = ''
}

function addEntityIndex() {
  if (!selectedEntity.value) return
  const colId = newIndexColId.value || entityColumns.value[0]?.id
  if (!colId) return
  store.addSecondaryIndex(selectedEntity.value.id, {
    name: newIndexName.value.trim() || undefined,
    columnIds: [colId],
  })
  newIndexName.value = ''
}

function addEntityCompositeCk() {
  if (!selectedEntity.value || newCkColIds.value.length === 0) return
  store.addCompositeCandidateKey(
    selectedEntity.value.id,
    newCkName.value.trim() || `uq_${selectedEntity.value.name}`,
    newCkColIds.value,
  )
  newCkName.value = ''
  newCkColIds.value = []
}

function toggleCkColumn(colId: string) {
  if (newCkColIds.value.includes(colId)) {
    newCkColIds.value = newCkColIds.value.filter((id) => id !== colId)
  } else {
    newCkColIds.value = [...newCkColIds.value, colId]
  }
}

function createManualFkLink() {
  if (!selectedEntity.value || !manualFkTargetId.value) return
  store.addRelationship({
    sourceEntityId: manualFkTargetId.value,
    targetEntityId: selectedEntity.value.id,
    cardinality: '1:N',
    name: manualFkName.value.trim() || 'references',
  })
  manualFkName.value = ''
}

function entityNameById(id: string): string {
  return store.activeProject.entities.find((e) => e.id === id)?.name ?? id
}

function updateAttrEnumText(attr: AttributeDef, raw: string) {
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  store.updateAttribute(attr.id, { allowedValues: parts.length > 0 ? parts : undefined })
}
</script>

<template>
  <div class="space-y-4 text-xs">
    <!-- 1. Selected Entity + Keys Manager -->
    <template v-if="selectedEntity">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--accent-1-1)">
          Entity Inspector
        </span>
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="store.duplicateEntity(selectedEntity.id)"
          >
            <Copy class="h-3 w-3" aria-hidden="true" />
            Clone
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
            style="background-color: var(--danger-bg); color: var(--danger)"
            @click="confirmDeleteEntityId = selectedEntity.id"
          >
            <Trash2 class="h-3 w-3" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>

      <!-- Delete Confirmation Impact Warning -->
      <div
        v-if="confirmDeleteEntityId === selectedEntity.id && deletionImpact"
        class="rounded-xl border p-3"
        style="background-color: var(--danger-bg); border-color: var(--danger)"
      >
        <p class="font-semibold" style="color: var(--danger)">
          Delete "{{ selectedEntity.name }}"?
        </p>
        <p class="mt-1 text-[11px]" style="color: var(--text-primary)">
          Removes {{ deletionImpact.attributeCount }} attribute(s) and
          {{ deletionImpact.relationships.length }} connected relationship(s).
        </p>
        <div class="mt-2 flex justify-end gap-2">
          <button
            type="button"
            class="rounded border px-2 py-1 text-[11px]"
            style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
            @click="confirmDeleteEntityId = null"
          >
            Cancel
          </button>
          <button
            type="button"
            class="rounded px-2 py-1 text-[11px] font-semibold"
            style="background-color: var(--danger); color: #ffffff"
            @click="store.deleteSelection([selectedEntity.id], []); confirmDeleteEntityId = null"
          >
            Confirm Delete
          </button>
        </div>
      </div>

      <label class="block">
        <span class="font-semibold" style="color: var(--text-secondary)">Table / Entity Name</span>
        <input
          :value="selectedEntity.name"
          type="text"
          class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          @change="store.updateEntity(selectedEntity.id, { name: ($event.target as HTMLInputElement).value })"
        />
      </label>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="rounded-lg border py-1.5 font-semibold"
          :style="
            selectedEntity.entityType === 'strong'
              ? { backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
              : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
          "
          @click="store.updateEntity(selectedEntity.id, { entityType: 'strong', isWeak: false })"
        >
          Strong Entity
        </button>
        <button
          type="button"
          class="rounded-lg border py-1.5 font-semibold"
          :style="
            selectedEntity.entityType === 'weak'
              ? { backgroundColor: 'var(--bg-hover)', borderColor: 'var(--accent-weak)', color: 'var(--accent-weak)' }
              : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
          "
          @click="store.updateEntity(selectedEntity.id, { entityType: 'weak', isWeak: true })"
        >
          Weak Entity
        </button>
      </div>

      <label class="block">
        <span class="font-semibold" style="color: var(--text-secondary)">Description</span>
        <input
          :value="selectedEntity.description ?? ''"
          type="text"
          placeholder="Table purpose..."
          class="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          @change="store.updateEntity(selectedEntity.id, { description: ($event.target as HTMLInputElement).value })"
        />
      </label>

      <!-- Attributes List -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="font-bold uppercase tracking-wider text-[11px]" style="color: var(--text-secondary)">
            Attributes ({{ entityColumns.length }})
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="store.addAttribute(selectedEntity.id)"
          >
            <Plus class="h-3 w-3" aria-hidden="true" />
            Add
          </button>
        </div>

        <div class="space-y-1">
          <div
            v-for="col in entityColumns"
            :key="col.id"
            class="flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          >
            <button
              type="button"
              class="min-w-0 flex-1 truncate text-left font-mono font-medium"
              @click="store.selectAttribute(col.id, true)"
            >
              {{ col.name }}
              <span class="ml-1 text-[10px]" style="color: var(--text-secondary)">{{ col.dataType }}</span>
            </button>
            <div class="flex items-center gap-1">
              <button type="button" class="flex h-6 w-6 items-center justify-center rounded" aria-label="Move up" @click="store.reorderAttribute(col.id, 'up')">
                <ArrowUp class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button type="button" class="flex h-6 w-6 items-center justify-center rounded" aria-label="Move down" @click="store.reorderAttribute(col.id, 'down')">
                <ArrowDown class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="flex h-6 w-6 items-center justify-center rounded"
                style="color: var(--danger)"
                aria-label="Delete attribute"
                @click="store.deleteAttribute(col.id)"
              >
                <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Keys Manager -->
      <div class="space-y-3 border-t pt-3" style="border-color: var(--border-hairline)">
        <h3 class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--text-secondary)">
          Keys &amp; Indexes Manager
        </h3>

        <!-- 1. Candidate / Alternate Keys -->
        <div class="rounded-lg border p-2.5 space-y-2" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
          <div class="font-semibold">Candidate / Alternate Keys (UNIQUE NOT NULL)</div>
          <div
            v-for="col in entityColumns.filter((c) => c.isCandidateKey && !c.isPrimaryKey)"
            :key="`ck-${col.id}`"
            class="flex items-center justify-between gap-2 rounded border px-2 py-1"
            style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
          >
            <span class="font-mono">{{ col.name }}</span>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
              @click="store.promoteCandidateKeyToPrimary(selectedEntity.id, [col.id])"
            >
              <Sparkles class="h-2.5 w-2.5" aria-hidden="true" />
              Promote to PK
            </button>
          </div>

          <div
            v-for="ck in selectedEntity.compositeCandidateKeys"
            :key="ck.id"
            class="flex items-center justify-between gap-2 rounded border px-2 py-1"
            style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
          >
            <span class="truncate font-mono text-[11px]">{{ ck.name }}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
                @click="store.promoteCandidateKeyToPrimary(selectedEntity.id, ck.columnIds)"
              >
                Promote
              </button>
              <button
                type="button"
                class="flex h-6 w-6 items-center justify-center rounded"
                aria-label="Remove composite candidate key"
                style="color: var(--danger)"
                @click="store.removeCompositeCandidateKey(selectedEntity.id, ck.id)"
              >
                <Trash2 class="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="space-y-1.5 pt-1">
            <input
              v-model="newCkName"
              type="text"
              placeholder="Composite CK name (e.g. uq_email_org)"
              class="w-full rounded border px-2 py-1 font-mono text-[11px]"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline); color: var(--text-primary)"
            />
            <div class="flex flex-wrap gap-1">
              <button
                v-for="col in entityColumns"
                :key="`ck-pick-${col.id}`"
                type="button"
                class="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                :style="
                  newCkColIds.includes(col.id)
                    ? { backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
                    : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }
                "
                @click="toggleCkColumn(col.id)"
              >
                {{ col.name }}
              </button>
            </div>
            <button
              type="button"
              class="w-full rounded border py-1 text-[11px] font-medium"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
              @click="addEntityCompositeCk"
            >
              Add Composite Candidate Key
            </button>
          </div>
        </div>

        <!-- 2. Secondary Indexes -->
        <div class="rounded-lg border p-2.5 space-y-2" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
          <div class="font-semibold">Secondary Indexes (CREATE INDEX)</div>
          <div
            v-for="idx in selectedEntity.secondaryIndexes"
            :key="idx.id"
            class="flex items-center justify-between gap-2 rounded border px-2 py-1"
            style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
          >
            <span class="truncate font-mono text-[11px]">{{ idx.name }}</span>
            <button
              type="button"
              class="flex h-6 w-6 items-center justify-center rounded"
              aria-label="Remove secondary index"
              style="color: var(--danger)"
              @click="store.removeSecondaryIndex(selectedEntity.id, idx.id)"
            >
              <Trash2 class="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <select
              v-model="newIndexColId"
              aria-label="Secondary index column"
              class="rounded border px-2 py-1 font-mono text-[11px]"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline); color: var(--text-primary)"
            >
              <option value="" disabled>Column...</option>
              <option v-for="col in entityColumns" :key="col.id" :value="col.id">
                {{ col.name }}
              </option>
            </select>
            <input
              v-model="newIndexName"
              type="text"
              placeholder="idx_name"
              class="rounded border px-2 py-1 font-mono text-[11px]"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline); color: var(--text-primary)"
            />
          </div>
          <button
            type="button"
            class="w-full rounded border py-1 text-[11px] font-medium"
            style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
            @click="addEntityIndex"
          >
            Add Secondary Index
          </button>
        </div>

        <!-- 3. Foreign Keys -->
        <div class="rounded-lg border p-2.5 space-y-2" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
          <div class="font-semibold">Foreign Keys ({{ entityForeignKeys.length }})</div>
          <div
            v-for="fkRel in entityForeignKeys"
            :key="fkRel.id"
            class="flex items-center justify-between gap-2 rounded border px-2 py-1"
            style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
          >
            <button
              type="button"
              class="truncate text-left font-mono text-[11px]"
              @click="store.selectEdge(fkRel.id, true)"
            >
              → {{ entityNameById(fkRel.cardinality === 'N:1' ? fkRel.targetEntityId : fkRel.sourceEntityId) }}
              ({{ fkRel.onDelete }})
            </button>
          </div>
          <div class="flex gap-1.5">
            <select
              v-model="manualFkTargetId"
              aria-label="Foreign key reference table"
              class="flex-1 rounded border px-2 py-1 text-[11px]"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline); color: var(--text-primary)"
            >
              <option value="" disabled>Reference table...</option>
              <option v-for="e in store.activeProject.entities" :key="e.id" :value="e.id">
                {{ e.name }}
              </option>
            </select>
            <button
              type="button"
              class="rounded border px-2 py-1 text-[11px] font-medium"
              style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
              @click="createManualFkLink"
            >
              + FK
            </button>
          </div>
        </div>
      </div>

      <!-- Semantic Business Rules -->
      <div class="space-y-1.5 border-t pt-3" style="border-color: var(--border-hairline)">
        <div class="font-bold uppercase tracking-wider text-[11px]" style="color: var(--text-secondary)">
          Semantic / App Constraints
        </div>
        <div
          v-for="(note, idx) in selectedEntity.semanticNotes ?? []"
          :key="idx"
          class="flex items-center justify-between gap-2 rounded border px-2 py-1"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        >
          <span class="text-[11px]">{{ note }}</span>
          <button
            type="button"
            class="flex h-6 w-6 items-center justify-center rounded"
            aria-label="Remove semantic constraint"
            style="color: var(--danger)"
            @click="store.updateEntity(selectedEntity.id, { semanticNotes: (selectedEntity.semanticNotes ?? []).filter((_, i) => i !== idx) })"
          >
            <Trash2 class="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
        <div class="flex gap-1.5">
          <input
            v-model="newSemanticNote"
            type="text"
            placeholder="e.g. Max 20 carried items"
            class="flex-1 rounded border px-2 py-1 text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @keydown.enter="addEntitySemanticNote"
          />
          <button
            type="button"
            class="rounded border px-2 py-1 text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="addEntitySemanticNote"
          >
            Add
          </button>
        </div>
      </div>
    </template>

    <!-- 2. Selected Attribute (Entity or Relationship) -->
    <template v-else-if="selectedAttribute || selectedRelAttr">
      <template
        v-for="ctx in [{
          attr: selectedAttribute ?? selectedRelAttr!.attr,
          relId: selectedRelAttr?.rel.id ?? null,
        }]"
        :key="ctx.attr.id"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--accent-n-m)">
            {{ ctx.relId ? 'Relationship Attribute' : 'Attribute Inspector' }}
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
            style="background-color: var(--danger-bg); color: var(--danger)"
            @click="ctx.relId ? store.removeRelationshipAttribute(ctx.relId, ctx.attr.id) : store.deleteAttribute(ctx.attr.id)"
          >
            <Trash2 class="h-3 w-3" aria-hidden="true" />
            Delete
          </button>
        </div>

        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Name</span>
          <input
            :value="ctx.attr.name"
            type="text"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="ctx.relId ? store.updateRelationshipAttribute(ctx.relId, ctx.attr.id, { name: ($event.target as HTMLInputElement).value }) : store.updateAttribute(ctx.attr.id, { name: ($event.target as HTMLInputElement).value })"
          />
        </label>

        <div class="grid grid-cols-2 gap-2">
          <label class="block">
            <span class="font-semibold" style="color: var(--text-secondary)">Data Type</span>
            <input
              :value="ctx.attr.dataType"
              list="forgeer-type-presets"
              type="text"
              class="mt-1 w-full rounded-lg border px-2 py-1.5 font-mono text-xs"
              style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
              @change="ctx.relId ? store.updateRelationshipAttribute(ctx.relId, ctx.attr.id, { dataType: ($event.target as HTMLInputElement).value }) : store.updateAttribute(ctx.attr.id, { dataType: ($event.target as HTMLInputElement).value })"
            />
            <datalist id="forgeer-type-presets">
              <option v-for="t in SQL_DATA_TYPE_PRESETS" :key="t" :value="t" />
            </datalist>
          </label>

          <label v-if="!ctx.relId" class="block">
            <span class="font-semibold" style="color: var(--text-secondary)">ER Kind</span>
            <select
              :value="ctx.attr.kind"
              class="mt-1 w-full rounded-lg border px-2 py-1.5 text-xs"
              style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
              @change="store.updateAttribute(ctx.attr.id, { kind: ($event.target as HTMLSelectElement).value as AttributeKind })"
            >
              <option value="simple">Simple</option>
              <option value="composite">Composite</option>
              <option value="multivalued">Multivalued</option>
              <option value="derived">Derived</option>
            </select>
          </label>
        </div>

        <div v-if="!ctx.relId" class="grid grid-cols-2 gap-1.5 pt-1">
          <label class="flex items-center gap-1.5 rounded border px-2 py-1.5" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
            <input
              type="checkbox"
              :checked="ctx.attr.isPrimaryKey"
              @change="store.updateAttribute(ctx.attr.id, { isPrimaryKey: ($event.target as HTMLInputElement).checked })"
            />
            <span>Primary Key</span>
          </label>
          <label class="flex items-center gap-1.5 rounded border px-2 py-1.5" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
            <input
              type="checkbox"
              :checked="ctx.attr.isPartialKey"
              @change="store.updateAttribute(ctx.attr.id, { isPartialKey: ($event.target as HTMLInputElement).checked })"
            />
            <span>Partial Key</span>
          </label>
          <label class="flex items-center gap-1.5 rounded border px-2 py-1.5" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
            <input
              type="checkbox"
              :checked="ctx.attr.isCandidateKey"
              @change="store.updateAttribute(ctx.attr.id, { isCandidateKey: ($event.target as HTMLInputElement).checked, isUnique: ($event.target as HTMLInputElement).checked || ctx.attr.isUnique })"
            />
            <span>Candidate Key</span>
          </label>
          <label class="flex items-center gap-1.5 rounded border px-2 py-1.5" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
            <input
              type="checkbox"
              :checked="ctx.attr.isUnique"
              @change="store.updateAttribute(ctx.attr.id, { isUnique: ($event.target as HTMLInputElement).checked })"
            />
            <span>Unique (UQ)</span>
          </label>
          <label class="flex items-center gap-1.5 rounded border px-2 py-1.5" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
            <input
              type="checkbox"
              :checked="ctx.attr.isNullable"
              :disabled="ctx.attr.isPrimaryKey"
              @change="store.updateAttribute(ctx.attr.id, { isNullable: ($event.target as HTMLInputElement).checked })"
            />
            <span>Nullable (NULL)</span>
          </label>
          <label class="flex items-center gap-1.5 rounded border px-2 py-1.5" style="background-color: var(--bg-elevated); border-color: var(--border-hairline)">
            <input
              type="checkbox"
              :checked="ctx.attr.isAutoIncrement"
              @change="store.updateAttribute(ctx.attr.id, { isAutoIncrement: ($event.target as HTMLInputElement).checked })"
            />
            <span>Auto-Increment</span>
          </label>
        </div>

        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Default Value</span>
          <input
            :value="ctx.attr.defaultValue ?? ''"
            type="text"
            placeholder="e.g. 'pending' or 0"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="ctx.relId ? store.updateRelationshipAttribute(ctx.relId, ctx.attr.id, { defaultValue: ($event.target as HTMLInputElement).value || undefined }) : store.updateAttribute(ctx.attr.id, { defaultValue: ($event.target as HTMLInputElement).value || undefined })"
          />
        </label>

        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">CHECK Constraint</span>
          <input
            :value="ctx.attr.checkConstraint ?? ''"
            type="text"
            placeholder="e.g. quantity > 0"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="ctx.relId ? store.updateRelationshipAttribute(ctx.relId, ctx.attr.id, { checkConstraint: ($event.target as HTMLInputElement).value || undefined }) : store.updateAttribute(ctx.attr.id, { checkConstraint: ($event.target as HTMLInputElement).value || undefined })"
          />
        </label>

        <label v-if="!ctx.relId" class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Allowed ENUM Values (comma-separated)</span>
          <input
            :value="(ctx.attr.allowedValues ?? []).join(', ')"
            type="text"
            placeholder="pending, paid, shipped"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="updateAttrEnumText(ctx.attr, ($event.target as HTMLInputElement).value)"
          />
        </label>

        <label v-if="!ctx.relId && ctx.attr.kind === 'derived'" class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Derived SQL Expression</span>
          <input
            :value="ctx.attr.derivedExpression ?? ''"
            type="text"
            placeholder="e.g. price * qty"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.updateAttribute(ctx.attr.id, { derivedExpression: ($event.target as HTMLInputElement).value || undefined })"
          />
        </label>

        <div v-if="!ctx.relId && ctx.attr.kind === 'composite'" class="pt-1">
          <button
            type="button"
            class="w-full rounded-lg border py-1.5 font-medium"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="store.addAttribute(ctx.attr.entityId, { compositeParentId: ctx.attr.id, name: 'sub_part' })"
          >
            + Add Composite Sub-Attribute
          </button>
        </div>

        <label v-if="!ctx.relId" class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Move Attribute to Entity</span>
          <select
            :value="ctx.attr.entityId"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.moveAttributeToEntity(ctx.attr.id, ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="e in store.activeProject.entities" :key="e.id" :value="e.id">
              {{ e.name }}
            </option>
          </select>
        </label>
      </template>
    </template>

    <!-- 3. Selected Relationship -->
    <template v-else-if="selectedRelationship">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--accent-purple)">
          Relationship Inspector
        </span>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
          style="background-color: var(--danger-bg); color: var(--danger)"
          @click="store.deleteSelection([], [selectedRelationship.id])"
        >
          <Trash2 class="h-3 w-3" aria-hidden="true" />
          Delete
        </button>
      </div>

      <!-- Directional Relationship Header -->
      <div
        class="rounded-lg border px-2.5 py-2 font-mono text-xs font-semibold"
        data-testid="relationship-directional-header"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
      >
        {{ entityNameById(selectedRelationship.sourceEntityId) }} →
        {{ entityNameById(selectedRelationship.targetEntityId) }}
        <span class="ml-1" style="color: var(--accent-blue)">({{ selectedRelationship.cardinality }})</span>
      </div>

      <!-- Unconfirmed Default Cardinality Banner -->
      <div
        v-if="selectedRelationship.cardinalityConfirmed === false"
        class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px]"
        style="background-color: var(--bg-elevated); border-color: var(--accent-warning); color: var(--accent-warning)"
      >
        <span>Defaulted to {{ selectedRelationship.cardinality }} — confirm cardinality</span>
        <button
          type="button"
          class="shrink-0 rounded border px-2 py-0.5 font-semibold"
          style="background-color: var(--bg-surface); border-color: var(--accent-warning)"
          data-testid="confirm-cardinality-btn"
          @click="store.confirmRelationshipCardinality(selectedRelationship.id)"
        >
          Confirm
        </button>
      </div>

      <div class="space-y-1.5">
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Active Verb Label</span>
          <input
            :value="selectedRelationship.name"
            type="text"
            class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.updateRelationship(selectedRelationship.id, { name: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <div class="flex flex-wrap gap-1">
          <button
            v-for="verb in ['places', 'contains', 'belongs to', 'categorizes', 'references', 'has', 'enrolls in']"
            :key="verb"
            type="button"
            class="rounded-full border px-2 py-0.5 font-mono text-[10px]"
            :style="
              selectedRelationship.name === verb
                ? { backgroundColor: 'var(--bg-hover)', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }
                : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
            "
            @click="store.updateRelationship(selectedRelationship.id, { name: verb })"
          >
            {{ verb }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="rounded-lg border py-1.5 font-semibold"
          :style="
            selectedRelationship.relationshipType === 'strong'
              ? { backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
              : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
          "
          @click="store.updateRelationship(selectedRelationship.id, { relationshipType: 'strong' })"
        >
          Strong
        </button>
        <button
          type="button"
          class="rounded-lg border py-1.5 font-semibold"
          :style="
            selectedRelationship.relationshipType === 'weak'
              ? { backgroundColor: 'var(--bg-hover)', borderColor: 'var(--accent-weak)', color: 'var(--accent-weak)' }
              : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
          "
          @click="store.updateRelationship(selectedRelationship.id, { relationshipType: 'weak' })"
        >
          Weak / Identifying
        </button>
      </div>

      <div>
        <span class="font-semibold" style="color: var(--text-secondary)">Cardinality</span>
        <div class="mt-1 grid grid-cols-4 gap-1">
          <button
            v-for="card in (['1:1', '1:N', 'N:1', 'M:N'] as const)"
            :key="card"
            type="button"
            class="rounded border py-1 font-mono text-xs font-semibold"
            :style="
              selectedRelationship.cardinality === card
                ? { backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
                : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }
            "
            @click="store.updateRelationship(selectedRelationship.id, { cardinality: card as Cardinality })"
          >
            {{ card }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">
            {{ entityNameById(selectedRelationship.sourceEntityId) }} Side
          </span>
          <select
            :value="selectedRelationship.sourceParticipation"
            class="mt-1 w-full rounded border px-2 py-1 text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.updateRelationship(selectedRelationship.id, { sourceParticipation: ($event.target as HTMLSelectElement).value as 'partial' | 'total' })"
          >
            <option value="partial">Optional (o)</option>
            <option value="total">Mandatory (||)</option>
          </select>
        </label>
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">
            {{ entityNameById(selectedRelationship.targetEntityId) }} Side
          </span>
          <select
            :value="selectedRelationship.targetParticipation"
            class="mt-1 w-full rounded border px-2 py-1 text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.updateRelationship(selectedRelationship.id, { targetParticipation: ($event.target as HTMLSelectElement).value as 'partial' | 'total' })"
          >
            <option value="partial">Optional (o)</option>
            <option value="total">Mandatory (||)</option>
          </select>
        </label>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">ON DELETE</span>
          <select
            :value="selectedRelationship.onDelete"
            class="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.updateRelationship(selectedRelationship.id, { onDelete: ($event.target as HTMLSelectElement).value as ReferentialAction })"
          >
            <option value="RESTRICT">RESTRICT</option>
            <option value="CASCADE">CASCADE</option>
            <option value="SET NULL">SET NULL</option>
            <option value="NO ACTION">NO ACTION</option>
          </select>
        </label>
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">ON UPDATE</span>
          <select
            :value="selectedRelationship.onUpdate"
            class="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="store.updateRelationship(selectedRelationship.id, { onUpdate: ($event.target as HTMLSelectElement).value as ReferentialAction })"
          >
            <option value="CASCADE">CASCADE</option>
            <option value="RESTRICT">RESTRICT</option>
            <option value="SET NULL">SET NULL</option>
            <option value="NO ACTION">NO ACTION</option>
          </select>
        </label>
      </div>

      <label v-if="selectedRelationship.cardinality !== 'M:N'" class="block">
        <span class="font-semibold" style="color: var(--text-secondary)">Generated FK Column Name</span>
        <input
          :value="selectedRelationship.fkColumnName ?? ''"
          type="text"
          placeholder="auto (parent_id)"
          class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          @change="store.updateRelationship(selectedRelationship.id, { fkColumnName: ($event.target as HTMLInputElement).value || undefined })"
        />
      </label>

      <label v-if="selectedRelationship.cardinality === 'M:N'" class="block">
        <span class="font-semibold" style="color: var(--text-secondary)">Junction Table Name</span>
        <input
          :value="selectedRelationship.junctionTableName ?? ''"
          type="text"
          placeholder="auto_junction_name"
          class="mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          @change="store.updateRelationship(selectedRelationship.id, { junctionTableName: ($event.target as HTMLInputElement).value || undefined })"
        />
      </label>

      <div class="space-y-1.5 border-t pt-2.5" style="border-color: var(--border-hairline)">
        <div class="flex items-center justify-between">
          <span class="font-semibold" style="color: var(--text-secondary)">
            Relationship Attributes ({{ selectedRelationship.attributes.length }})
          </span>
          <button
            type="button"
            class="rounded border px-2 py-0.5 text-[11px]"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="store.addRelationshipAttribute(selectedRelationship.id)"
          >
            + Add
          </button>
        </div>
        <div
          v-for="ra in selectedRelationship.attributes"
          :key="ra.id"
          class="flex items-center justify-between gap-2 rounded border px-2 py-1"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        >
          <button
            type="button"
            class="truncate text-left font-mono"
            @click="store.selectAttribute(ra.id, true)"
          >
            {{ ra.name }} ({{ ra.dataType }})
          </button>
          <button
            type="button"
            class="flex h-6 w-6 items-center justify-center rounded"
            aria-label="Remove relationship attribute"
            style="color: var(--danger)"
            @click="store.removeRelationshipAttribute(selectedRelationship.id, ra.id)"
          >
            <Trash2 class="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>
    </template>

    <!-- 4. Selected Group or Note -->
    <template v-else-if="selectedGroup">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--accent-1-1)">
          Domain Group
        </span>
        <button
          type="button"
          class="rounded px-2 py-1 text-[11px]"
          style="background-color: var(--danger-bg); color: var(--danger)"
          @click="store.deleteSelection([selectedGroup.id], [])"
        >
          Delete
        </button>
      </div>
      <label class="block">
        <span class="font-semibold" style="color: var(--text-secondary)">Group Name</span>
        <input
          :value="selectedGroup.name"
          type="text"
          class="mt-1 w-full rounded border px-2 py-1.5 text-xs"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          @change="store.updateGroup(selectedGroup.id, { name: ($event.target as HTMLInputElement).value })"
        />
      </label>

      <div class="grid grid-cols-2 gap-2 pt-1">
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Width (px)</span>
          <input
            :value="selectedGroup.width"
            type="number"
            min="240"
            step="16"
            data-testid="group-width-input"
            class="mt-1 w-full rounded border px-2 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="
              store.updateGroupDimensions(selectedGroup.id, {
                width: Number(($event.target as HTMLInputElement).value) || 240,
              })
            "
          />
        </label>
        <label class="block">
          <span class="font-semibold" style="color: var(--text-secondary)">Height (px)</span>
          <input
            :value="selectedGroup.height"
            type="number"
            min="160"
            step="16"
            data-testid="group-height-input"
            class="mt-1 w-full rounded border px-2 py-1.5 font-mono text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
            @change="
              store.updateGroupDimensions(selectedGroup.id, {
                height: Number(($event.target as HTMLInputElement).value) || 160,
              })
            "
          />
        </label>
      </div>
      <p class="text-[11px]" style="color: var(--text-muted)">
        Minimum 240×160 px; automatically clamps around member tables inside this group.
      </p>
    </template>

    <template v-else-if="selectedNote">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--accent-n-m)">
          Constraint Note
        </span>
        <button
          type="button"
          class="rounded px-2 py-1 text-[11px]"
          style="background-color: var(--danger-bg); color: var(--danger)"
          @click="store.deleteSelection([selectedNote.id], [])"
        >
          Delete
        </button>
      </div>
      <textarea
        :value="selectedNote.content"
        rows="4"
        class="w-full rounded border p-2 text-xs"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
        @change="store.updateNote(selectedNote.id, { content: ($event.target as HTMLTextAreaElement).value })"
      />
    </template>

    <div
      v-else
      class="rounded-xl border border-dashed p-4 text-center text-xs"
      style="border-color: var(--border-hairline); color: var(--text-secondary)"
    >
      Select any Entity, Attribute, Relationship, Group, or Note on the canvas to inspect and edit its constraints.
    </div>
  </div>
</template>
