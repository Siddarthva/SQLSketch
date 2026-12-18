<script setup lang="ts">
import { ChevronDown, ChevronRight, KeyRound, Link2, Plus, Table2, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()
const expandedIds = ref<Set<string>>(new Set())

interface TreeNodeItem {
  id: string
  kind: 'entity' | 'attribute' | 'relationship'
  label: string
  sublabel?: string
  depth: number
  parentId?: string
  hasChildren: boolean
  isWeak?: boolean
  keyBadge?: string
}

function toggleExpand(id: string) {
  const next = new Set(expandedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedIds.value = next
}

const flatTreeItems = computed<TreeNodeItem[]>(() => {
  const items: TreeNodeItem[] = []
  const proj = store.activeProject

  for (const ent of proj.entities) {
    const attrs = proj.attributes
      .filter((a) => a.entityId === ent.id)
      .sort((a, b) => a.order - b.order)
    const isExpanded = expandedIds.value.has(ent.id)
    items.push({
      id: ent.id,
      kind: 'entity',
      label: ent.name,
      sublabel: `${attrs.length} cols`,
      depth: 0,
      hasChildren: attrs.length > 0,
      isWeak: ent.isWeak,
    })
    if (isExpanded) {
      for (const attr of attrs) {
        const badge = attr.isPrimaryKey
          ? 'PK'
          : attr.isPartialKey
            ? 'PK*'
            : attr.isCandidateKey
              ? 'AK'
              : attr.isForeignKey
                ? 'FK'
                : undefined
        items.push({
          id: attr.id,
          kind: 'attribute',
          label: attr.name,
          sublabel: attr.dataType,
          depth: 1,
          parentId: ent.id,
          hasChildren: false,
          keyBadge: badge,
        })
      }
    }
  }

  for (const rel of proj.relationships) {
    items.push({
      id: rel.id,
      kind: 'relationship',
      label: rel.name,
      sublabel: rel.cardinality,
      depth: 0,
      hasChildren: false,
      isWeak: rel.relationshipType === 'weak',
    })
  }

  return items
})

function isSelected(item: TreeNodeItem): boolean {
  if (item.kind === 'attribute') {
    return store.selectedAttributeId === item.id || store.selectedNodeIds.includes(item.id)
  }
  if (item.kind === 'relationship') {
    return (
      store.selectedNodeIds.includes(item.id) ||
      store.selectedEdgeIds.some((e) => e.startsWith(item.id))
    )
  }
  return store.selectedNodeIds.includes(item.id)
}

function activateItem(item: TreeNodeItem, openInspector: boolean) {
  if (item.kind === 'attribute') {
    store.selectAttribute(item.id, openInspector)
  } else if (item.kind === 'relationship') {
    store.selectEdge(item.id, openInspector)
  } else {
    store.selectNode(item.id, openInspector)
  }
}

function handleTreeKeyDown(event: KeyboardEvent, index: number) {
  const item = flatTreeItems.value[index]
  if (!item) return

  const focusSibling = (targetIndex: number) => {
    const target = flatTreeItems.value[targetIndex]
    if (!target) return
    const el = document.querySelector<HTMLElement>(`[data-tree-id="${target.id}"]`)
    el?.focus()
    activateItem(target, false)
  }

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      focusSibling(Math.min(index + 1, flatTreeItems.value.length - 1))
      break
    case 'ArrowUp':
      event.preventDefault()
      focusSibling(Math.max(index - 1, 0))
      break
    case 'ArrowRight':
      event.preventDefault()
      if (item.hasChildren && !expandedIds.value.has(item.id)) {
        toggleExpand(item.id)
      } else if (item.hasChildren) {
        focusSibling(index + 1)
      }
      break
    case 'ArrowLeft':
      event.preventDefault()
      if (item.hasChildren && expandedIds.value.has(item.id)) {
        toggleExpand(item.id)
      } else if (item.parentId) {
        const parentIdx = flatTreeItems.value.findIndex((i) => i.id === item.parentId)
        if (parentIdx !== -1) focusSibling(parentIdx)
      }
      break
    case 'Enter':
      event.preventDefault()
      activateItem(item, true)
      break
  }
}

function deleteItem(item: TreeNodeItem) {
  if (item.kind === 'attribute') {
    store.deleteAttribute(item.id)
  } else if (item.kind === 'relationship') {
    store.deleteSelection([], [item.id])
  } else {
    store.deleteSelection([item.id], [])
  }
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between">
      <span class="text-[11px] font-bold uppercase tracking-wider" style="color: var(--text-secondary)">
        Entities &amp; Keys Explorer
      </span>
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        @click="store.addEntity()"
      >
        <Plus class="h-3 w-3" aria-hidden="true" />
        Entity
      </button>
    </div>

    <div
      role="tree"
      aria-label="Schema entities and relationships tree"
      class="space-y-1"
    >
      <div
        v-for="(item, idx) in flatTreeItems"
        :key="item.id"
        role="treeitem"
        tabindex="0"
        :aria-selected="isSelected(item)"
        :aria-expanded="item.hasChildren ? expandedIds.has(item.id) : undefined"
        :data-tree-id="item.id"
        class="group flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-xs focus:outline-2"
        :style="{
          marginLeft: `${item.depth * 14}px`,
          backgroundColor: isSelected(item) ? 'var(--bg-hover)' : 'var(--bg-elevated)',
          borderColor: isSelected(item) ? 'var(--accent-1-1)' : 'var(--border-hairline)',
          color: 'var(--text-primary)',
          outlineColor: 'var(--accent-1-1)',
        }"
        @click="activateItem(item, true)"
        @keydown="handleTreeKeyDown($event, idx)"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <button
            v-if="item.hasChildren"
            type="button"
            tabindex="-1"
            class="flex h-6 w-6 items-center justify-center rounded"
            aria-label="Toggle entity attributes"
            @click.stop="toggleExpand(item.id)"
          >
            <ChevronDown v-if="expandedIds.has(item.id)" class="h-3.5 w-3.5" aria-hidden="true" />
            <ChevronRight v-else class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span v-else class="w-4 shrink-0" />

          <Table2 v-if="item.kind === 'entity'" class="h-3.5 w-3.5 shrink-0" style="color: var(--accent-blue)" aria-hidden="true" />
          <KeyRound v-else-if="item.kind === 'attribute'" class="h-3 w-3 shrink-0" style="color: var(--accent-purple)" aria-hidden="true" />
          <Link2 v-else class="h-3.5 w-3.5 shrink-0" style="color: var(--accent-blue)" aria-hidden="true" />

          <span class="truncate font-mono font-medium">{{ item.label }}</span>
          <span
            v-if="item.keyBadge"
            class="rounded border px-1 text-[10px] font-mono font-bold"
            style="background-color: var(--bg-surface); border-color: var(--border-strong)"
          >
            {{ item.keyBadge }}
          </span>
          <span
            v-if="item.isWeak"
            class="rounded border px-1 text-[10px] font-semibold"
            style="background-color: var(--bg-surface); border-color: var(--accent-weak); color: var(--accent-weak)"
          >
            WEAK
          </span>
        </div>

        <div class="flex items-center gap-1">
          <span class="font-mono text-[10px]" style="color: var(--text-secondary)">
            {{ item.sublabel }}
          </span>
          <button
            v-if="item.kind === 'entity'"
            type="button"
            tabindex="-1"
            class="flex h-6 w-6 items-center justify-center rounded opacity-70 hover:opacity-100"
            :aria-label="`Add attribute to ${item.label}`"
            @click.stop="store.addAttribute(item.id)"
          >
            <Plus class="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            tabindex="-1"
            class="flex h-6 w-6 items-center justify-center rounded opacity-70 hover:opacity-100"
            style="color: var(--danger)"
            :aria-label="`Delete ${item.label}`"
            @click.stop="deleteItem(item)"
          >
            <Trash2 class="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        v-if="flatTreeItems.length === 0"
        class="rounded-lg border border-dashed p-4 text-center text-xs"
        style="border-color: var(--border-hairline); color: var(--text-secondary)"
      >
        Canvas is empty. Add a Strong Table from the Add tab.
      </div>
    </div>
  </div>
</template>
