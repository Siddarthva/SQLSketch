<script setup lang="ts">
import { Command, Search } from '@lucide/vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import { STARTER_TEMPLATES } from '@/core/templates/starterTemplates'
import { useSchemaStore } from '@/stores/schemaStore'

const emit = defineEmits<{
  fitView: []
}>()

const store = useSchemaStore()
const query = ref('')
const activeIndex = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

interface PaletteAction {
  id: string
  label: string
  category: string
  shortcut?: string
  run: () => void
}

const allActions = computed<PaletteAction[]>(() => {
  const list: PaletteAction[] = [
    {
      id: 'cmd-add-entity',
      label: 'Add Strong Table',
      category: 'Create',
      shortcut: 'E',
      run: () => store.addEntity({ entityType: 'strong' }),
    },
    {
      id: 'cmd-add-weak',
      label: 'Add Weak Table',
      category: 'Create',
      shortcut: 'W',
      run: () => store.addEntity({ entityType: 'weak' }),
    },
    {
      id: 'cmd-layout-lr',
      label: 'Auto-Layout: Left to Right',
      category: 'Layout',
      shortcut: 'L',
      run: () => void store.runAutoLayout('LR').then(() => emit('fitView')),
    },
    {
      id: 'cmd-layout-tb',
      label: 'Auto-Layout: Top to Bottom',
      category: 'Layout',
      run: () => void store.runAutoLayout('TB').then(() => emit('fitView')),
    },
    {
      id: 'cmd-fit',
      label: 'Fit Schema to View',
      category: 'View',
      run: () => emit('fitView'),
    },
    {
      id: 'cmd-sql',
      label: 'Open SQL Studio',
      category: 'SQL',
      run: () => {
        store.isSqlStudioOpen = true
      },
    },
    {
      id: 'cmd-snap',
      label: `${store.snapToGrid ? 'Disable' : 'Enable'} Snap to Grid (16px)`,
      category: 'Canvas',
      run: () => store.toggleSnapToGrid(),
    },
    {
      id: 'cmd-focus',
      label: `${store.focusMode ? 'Disable' : 'Enable'} Focus Mode`,
      category: 'View',
      shortcut: 'F',
      run: () => store.toggleFocusMode(),
    },
    {
      id: 'cmd-theme',
      label: `Switch to ${store.theme === 'dark' ? 'Light' : 'AMOLED Dark'} Theme`,
      category: 'Theme',
      run: () => store.toggleTheme(),
    },
    {
      id: 'cmd-tutorial',
      label: 'Open Interactive Tutorial',
      category: 'Help',
      run: () => store.openTutorial(),
    },
    {
      id: 'cmd-guide',
      label: 'Open Editor Guide',
      category: 'Help',
      run: () => store.openTaskbarTab('guide'),
    },
  ]

  for (const tpl of STARTER_TEMPLATES) {
    list.push({
      id: `tpl-${tpl.id}`,
      label: `Template: ${tpl.name}`,
      category: 'Templates',
      run: () => store.applyTemplateToNewProject(tpl.id),
    })
  }

  for (const ent of store.activeProject.entities) {
    list.push({
      id: `jump-ent-${ent.id}`,
      label: `Table: ${ent.name}`,
      category: 'Tables',
      run: () => {
        store.selectNode(ent.id, false)
        store.flashHighlightEntity(ent.id)
      },
    })
  }

  for (const attr of store.activeProject.attributes) {
    const ent = store.activeProject.entities.find((e) => e.id === attr.entityId)
    list.push({
      id: `jump-col-${attr.id}`,
      label: `Column: ${ent?.name ?? 'table'}.${attr.name} (${attr.dataType})`,
      category: 'Columns',
      run: () => {
        store.selectAttribute(attr.id, false)
        store.flashHighlightTarget({ entityId: attr.entityId, columnId: attr.id })
      },
    })
  }

  return list
})

function fuzzyMatch(text: string, needle: string): boolean {
  const t = text.toLowerCase()
  const n = needle.toLowerCase()
  if (t.includes(n)) return true
  let ti = 0
  for (let ni = 0; ni < n.length; ni += 1) {
    const idx = t.indexOf(n[ni], ti)
    if (idx === -1) return false
    ti = idx + 1
  }
  return true
}

const filteredActions = computed(() => {
  const q = query.value.trim()
  if (!q) return allActions.value
  return allActions.value.filter((a) => fuzzyMatch(a.label, q) || fuzzyMatch(a.category, q))
})

function execute(action: PaletteAction | undefined) {
  if (!action) return
  store.isCommandPaletteOpen = false
  action.run()
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = Math.min(
      activeIndex.value + 1,
      Math.max(filteredActions.value.length - 1, 0),
    )
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    execute(filteredActions.value[activeIndex.value])
  } else if (event.key === 'Escape') {
    store.isCommandPaletteOpen = false
  }
}

onMounted(() => {
  void nextTick().then(() => inputRef.value?.focus())
})
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-start justify-center bg-black/65 p-4 pt-20 backdrop-blur-xs"
    role="presentation"
    @click.self="store.isCommandPaletteOpen = false"
  >
    <div
      class="w-full max-w-lg overflow-hidden rounded-2xl border"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-strong);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      data-testid="command-palette"
      @keydown="handleKeyDown"
    >
      <div class="flex items-center gap-2.5 border-b px-4 py-3" style="border-color: var(--border-hairline)">
        <Search class="h-4 w-4" style="color: var(--accent-blue)" aria-hidden="true" />
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          placeholder="Search tables, columns, templates, commands…"
          aria-label="Search commands"
          data-testid="command-palette-input"
          class="flex-1 bg-transparent text-sm focus:outline-none"
          @input="activeIndex = 0"
        />
        <span
          class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px]"
          style="border-color: var(--border-hairline); color: var(--text-secondary)"
        >
          <Command class="h-2.5 w-2.5" aria-hidden="true" />K / /
        </span>
      </div>

      <div class="max-h-72 space-y-1 overflow-y-auto p-2" data-lenis-prevent>
        <button
          v-for="(item, idx) in filteredActions"
          :key="item.id"
          type="button"
          class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs"
          :style="
            idx === activeIndex
              ? { backgroundColor: 'var(--bg-hover)', color: 'var(--text-primary)' }
              : { color: 'var(--text-primary)' }
          "
          :data-testid="`palette-item-${item.id}`"
          @click="execute(item)"
          @mouseenter="activeIndex = idx"
        >
          <span class="truncate font-medium">{{ item.label }}</span>
          <span class="flex shrink-0 items-center gap-2">
            <kbd
              v-if="item.shortcut"
              class="rounded border px-1.5 py-0.5 font-mono text-[9.5px]"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--border-strong);
                color: var(--accent-blue);
              "
            >
              {{ item.shortcut }}
            </kbd>
            <span class="font-mono text-[10px]" style="color: var(--text-secondary)">
              {{ item.category }}
            </span>
          </span>
        </button>

        <div
          v-if="filteredActions.length === 0"
          class="p-4 text-center text-xs"
          style="color: var(--text-secondary)"
        >
          No matching tables, columns, templates, or commands.
        </div>
      </div>
    </div>
  </div>
</template>
