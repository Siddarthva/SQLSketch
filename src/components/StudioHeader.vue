<script setup lang="ts">
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  Database,
  Eye,
  FolderPlus,
  GraduationCap,
  Hand,
  HelpCircle,
  ImageDown,
  Info,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Magnet,
  Moon,
  MoreHorizontal,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  ShieldAlert,
  Sun,
  Trash2,
  Undo2,
} from '@lucide/vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { STARTER_TEMPLATES, type StarterTemplateId } from '@/core/templates/starterTemplates'
import { type CanvasInteractionMode, useSchemaStore } from '@/stores/schemaStore'
import { exportDiagramPng, exportDiagramSvg } from '@/utils/diagramExport'

const emit = defineEmits<{
  openAbout: []
  fitView: []
}>()

const store = useSchemaStore()

const isRenaming = ref(false)
const renameDraft = ref('')
const isMoreMenuOpen = ref(false)
const moreMenuRef = ref<HTMLElement | null>(null)
const isTemplatesMenuOpen = ref(false)
const templatesMenuRef = ref<HTMLElement | null>(null)

const blankTemplate = computed(() => STARTER_TEMPLATES[0])
const curatedTemplates = computed(() => STARTER_TEMPLATES.slice(1))

function selectHeaderTemplate(id: StarterTemplateId) {
  isTemplatesMenuOpen.value = false
  store.applyTemplateToNewProject(id)
}

const autosaveLabel = computed(() => {
  if (store.autosaveStatus === 'saving') return 'Saving…'
  if (store.autosaveStatus === 'error') return 'Error'
  return 'Saved'
})

const mouseModes: { id: CanvasInteractionMode; label: string; title: string; icon: typeof Hand }[] =
  [
    { id: 'move', label: 'Move', title: 'Pan canvas by dragging (H)', icon: Hand },
    {
      id: 'select',
      label: 'Select',
      title: 'Box-select tables (V) · Space+drag pans',
      icon: MousePointer2,
    },
    { id: 'link', label: 'Link', title: 'Click Source table then Target table (C)', icon: Link2 },
  ]

function startRename() {
  isMoreMenuOpen.value = false
  renameDraft.value = store.activeProject.name
  isRenaming.value = true
}

function commitRename() {
  if (renameDraft.value.trim()) {
    store.renameProject(store.activeProject.id, renameDraft.value)
  }
  isRenaming.value = false
}

function cancelRename() {
  isRenaming.value = false
}

function handleProjectSelect(event: Event) {
  const select = event.target as HTMLSelectElement
  store.switchProject(select.value)
}

function triggerAutoLayout() {
  void store.runAutoLayout(store.layoutDirection).then(() => emit('fitView'))
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as Node | null
  if (isMoreMenuOpen.value && moreMenuRef.value && target && !moreMenuRef.value.contains(target)) {
    isMoreMenuOpen.value = false
  }
  if (
    isTemplatesMenuOpen.value &&
    templatesMenuRef.value &&
    target &&
    !templatesMenuRef.value.contains(target)
  ) {
    isTemplatesMenuOpen.value = false
  }
}

onMounted(() => {
  window.addEventListener('pointerdown', handleDocumentClick)
})

onUnmounted(() => {
  window.removeEventListener('pointerdown', handleDocumentClick)
})
</script>

<template>
  <header
    class="relative z-40 flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3"
    style="
      background-color: var(--bg-canvas);
      border-color: var(--border-hairline);
      color: var(--text-primary);
    "
    data-testid="studio-header"
  >
    <!-- Left: Brand + Active Schema Select + Subtle Saved Dot -->
    <div class="flex min-w-0 items-center gap-2">
      <div class="flex shrink-0 items-center gap-1.5">
        <div
          class="flex h-7 w-7 items-center justify-center rounded-lg border"
          style="
            background-color: var(--bg-elevated);
            border-color: var(--border-hairline);
            color: var(--accent-blue);
          "
        >
          <Database class="h-3.5 w-3.5" aria-hidden="true" />
        </div>
        <span class="text-sm font-bold tracking-tight">ForgeER</span>
      </div>

      <div class="h-4 w-px shrink-0" style="background-color: var(--border-hairline)" aria-hidden="true" />

      <div class="flex min-w-0 items-center gap-1.5">
        <label for="project-switcher" class="sr-only">Active project</label>
        <template v-if="!isRenaming">
          <select
            id="project-switcher"
            :value="store.activeProject.id"
            class="h-7 max-w-44 truncate rounded-lg border px-2 text-xs font-medium focus:outline-2"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--text-primary);
              outline-color: var(--accent-blue);
            "
            aria-label="Active project"
            @change="handleProjectSelect"
          >
            <option v-for="proj in store.projects" :key="proj.id" :value="proj.id">
              {{ proj.name }}
            </option>
          </select>
        </template>

        <form v-else class="flex items-center gap-1" @submit.prevent="commitRename">
          <input
            v-model="renameDraft"
            type="text"
            aria-label="Project name"
            class="h-7 w-36 rounded-lg border px-2 text-xs font-medium"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--accent-blue);
              color: var(--text-primary);
            "
          />
          <button
            type="submit"
            class="h-7 rounded-lg px-2 text-xs font-semibold"
            style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
          >
            Save
          </button>
          <button
            type="button"
            class="h-7 rounded-lg border px-2 text-xs"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            @click="cancelRename"
          >
            Cancel
          </button>
        </form>

        <!-- Direct Header Templates Dropdown (Blank Canvas first) -->
        <div ref="templatesMenuRef" class="relative shrink-0">
          <button
            type="button"
            class="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs font-medium"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--text-primary);
            "
            aria-haspopup="menu"
            :aria-expanded="isTemplatesMenuOpen"
            data-testid="header-templates-btn"
            @click="isTemplatesMenuOpen = !isTemplatesMenuOpen"
          >
            <Layers class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
            <span class="hidden sm:inline">Templates</span>
            <ChevronDown class="h-3 w-3" style="color: var(--text-secondary)" aria-hidden="true" />
          </button>

          <div
            v-if="isTemplatesMenuOpen"
            role="menu"
            aria-label="Templates menu"
            class="absolute left-0 z-50 mt-1.5 w-72 rounded-xl border p-1.5 shadow-lg"
            style="
              background-color: var(--bg-surface);
              border-color: var(--border-strong);
              color: var(--text-primary);
              box-shadow: var(--shadow-elevated);
            "
          >
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--bg-hover)]"
              data-testid="header-template-blank-canvas"
              @click="selectHeaderTemplate(blankTemplate.id)"
            >
              <svg
                class="mt-0.5 h-4 w-4 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="2"
                  y="2"
                  width="12"
                  height="12"
                  rx="2.5"
                  stroke="var(--accent-blue)"
                  stroke-width="1.5"
                  stroke-dasharray="3 2"
                />
              </svg>
              <span class="min-w-0">
                <span class="block text-xs font-semibold">{{ blankTemplate.name }}</span>
                <span class="block text-[11px]" style="color: var(--text-secondary)">
                  {{ blankTemplate.description }}
                </span>
              </span>
            </button>

            <div class="my-1 border-t" style="border-color: var(--border-hairline)" />

            <button
              v-for="tpl in curatedTemplates"
              :key="tpl.id"
              type="button"
              role="menuitem"
              class="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              :data-testid="`header-template-${tpl.id}`"
              @click="selectHeaderTemplate(tpl.id)"
            >
              <span class="text-xs font-medium">{{ tpl.name }}</span>
              <span class="truncate text-[10.5px]" style="color: var(--text-secondary)">
                {{ tpl.description }}
              </span>
            </button>

            <div class="my-1 border-t" style="border-color: var(--border-hairline)" />

            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
              style="color: var(--text-secondary)"
              data-testid="clear-current-canvas-btn"
              @click="isTemplatesMenuOpen = false; store.clearCurrentCanvas()"
            >
              <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Current Canvas (Undoable)</span>
            </button>

            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
              style="color: var(--accent-blue)"
              data-testid="open-templates-gallery-btn"
              @click="isTemplatesMenuOpen = false; store.isTemplateGalleryOpen = true"
            >
              <Layers class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browse All Templates…</span>
            </button>
          </div>
        </div>

        <!-- Subtle Saved Status Indicator -->
        <div
          class="hidden items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] lg:inline-flex"
          style="color: var(--text-secondary)"
          data-testid="autosave-status-pill"
          :title="`Last saved at ${store.lastSavedAt}`"
        >
          <Loader2
            v-if="store.autosaveStatus === 'saving'"
            class="h-3 w-3 animate-spin"
            style="color: var(--accent-blue)"
            aria-hidden="true"
          />
          <span
            v-else-if="store.autosaveStatus === 'error'"
            class="h-2 w-2 rounded-full"
            style="background-color: var(--accent-error)"
            aria-hidden="true"
          />
          <Check
            v-else
            class="h-3 w-3"
            style="color: var(--accent-blue)"
            aria-hidden="true"
          />
          <span>{{ autosaveLabel }}</span>
        </div>
      </div>
    </div>

    <!-- Center: Compact 3-Mode Mouse Capsule (Move | Select | Link) -->
    <div
      class="inline-flex shrink-0 items-center rounded-lg border p-0.5"
      role="group"
      aria-label="Canvas mouse mode"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
    >
      <button
        v-for="m in mouseModes"
        :key="m.id"
        type="button"
        class="inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium"
        :style="
          store.canvasInteractionMode === m.id
            ? m.id === 'link'
              ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }
              : { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
            : { color: 'var(--text-secondary)' }
        "
        :aria-pressed="store.canvasInteractionMode === m.id"
        :title="m.title"
        :data-testid="`mode-${m.id}-btn`"
        @click="store.setCanvasInteractionMode(m.id)"
      >
        <component :is="m.icon" class="h-3.5 w-3.5" aria-hidden="true" />
        <span>{{ m.label }}</span>
      </button>
    </div>

    <!-- Right: + Table, Auto-Layout, Validation Pill, Undo/Redo, SQL, Overflow Menu -->
    <div class="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        class="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
        style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
        data-testid="header-add-table-btn"
        @click="store.addEntity({ entityType: 'strong' })"
      >
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Table</span>
      </button>

      <button
        type="button"
        class="hidden h-7 items-center gap-1 rounded-lg border px-2 text-xs font-medium md:inline-flex"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        title="Auto-Layout schema (L)"
        aria-label="Auto-Layout schema"
        data-testid="header-layout-btn"
        @click="triggerAutoLayout"
      >
        <LayoutGrid class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
        <span class="hidden xl:inline">Auto-Layout</span>
      </button>

      <button
        type="button"
        class="inline-flex h-7 items-center gap-1 rounded-lg border px-2 font-mono text-[11px] font-medium"
        style="
          background-color: var(--bg-elevated);
          border-color: var(--border-hairline);
          color: var(--text-primary);
        "
        data-testid="health-pill-btn"
        :aria-label="`${store.constraintSummary.errorCount} err · ${store.constraintSummary.warningCount} warn — Open validation diagnostics`"
        @click="store.openValidationForEntity(null)"
      >
        <ShieldAlert
          class="h-3.5 w-3.5"
          :style="{
            color:
              store.constraintSummary.errorCount > 0
                ? 'var(--accent-error)'
                : store.constraintSummary.warningCount > 0
                  ? 'var(--accent-warning)'
                  : 'var(--accent-blue)',
          }"
          aria-hidden="true"
        />
        <span>
          {{ store.constraintSummary.errorCount }} err · {{ store.constraintSummary.warningCount }} warn
        </span>
      </button>

      <div class="hidden items-center gap-1 sm:flex">
        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-40"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          :disabled="!store.canUndo"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          @click="store.undo()"
        >
          <Undo2 class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-40"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          :disabled="!store.canRedo"
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          @click="store.redo()"
        >
          <Redo2 class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        class="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold"
        style="
          background-color: var(--cta-bg);
          border-color: var(--cta-bg);
          color: var(--cta-fg);
        "
        data-testid="open-sql-studio-btn"
        @click="store.isSqlStudioOpen = true"
      >
        <Code2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>SQL</span>
      </button>

      <!-- Single Overflow Menu (•••) -->
      <div ref="moreMenuRef" class="relative">
        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-lg border"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          aria-label="More workspace options"
          :aria-expanded="isMoreMenuOpen"
          data-testid="header-more-btn"
          @click="isMoreMenuOpen = !isMoreMenuOpen"
        >
          <MoreHorizontal class="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          v-if="isMoreMenuOpen"
          role="menu"
          aria-label="Workspace actions"
          class="absolute right-0 z-50 mt-1.5 w-56 rounded-xl border p-1.5 shadow-lg"
          style="
            background-color: var(--bg-surface);
            border-color: var(--border-strong);
            color: var(--text-primary);
            box-shadow: var(--shadow-elevated);
          "
        >
          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            data-testid="open-templates-btn"
            @click="isMoreMenuOpen = false; store.isTemplateGalleryOpen = true"
          >
            <Layers class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
            <span>Templates &amp; Blank Canvas</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="isMoreMenuOpen = false; store.createProject()"
          >
            <FolderPlus class="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Blank Project</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="startRename"
          >
            <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Rename Project</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="isMoreMenuOpen = false; store.duplicateProject(store.activeProject.id)"
          >
            <Copy class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Duplicate Project</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            style="color: var(--accent-error)"
            @click="isMoreMenuOpen = false; store.deleteProject(store.activeProject.id)"
          >
            <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delete Project</span>
          </button>

          <div class="my-1 border-t" style="border-color: var(--border-hairline)" />

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="isMoreMenuOpen = false; void store.runAutoLayout(store.layoutDirection === 'LR' ? 'TB' : 'LR').then(() => emit('fitView'))"
          >
            <span class="flex items-center gap-2">
              <LayoutGrid class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Layout Direction</span>
            </span>
            <span class="font-mono text-[10px]" style="color: var(--text-secondary)">
              {{ store.layoutDirection }}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            data-testid="snap-toggle-btn"
            @click="store.toggleSnapToGrid()"
          >
            <span class="flex items-center gap-2">
              <Magnet class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Snap to Grid (16px)</span>
            </span>
            <span class="font-mono text-[10px]" style="color: var(--accent-blue)">
              {{ store.snapToGrid ? 'ON' : 'OFF' }}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="store.toggleFocusMode()"
          >
            <span class="flex items-center gap-2">
              <Eye class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Focus Mode (F)</span>
            </span>
            <span class="font-mono text-[10px]" style="color: var(--accent-blue)">
              {{ store.focusMode ? 'ON' : 'OFF' }}
            </span>
          </button>

          <div class="my-1 border-t" style="border-color: var(--border-hairline)" />

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="isMoreMenuOpen = false; exportDiagramPng(store.activeProject, store.theme)"
          >
            <ImageDown class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PNG</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            @click="isMoreMenuOpen = false; exportDiagramSvg(store.activeProject, store.theme)"
          >
            <ImageDown class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Vector SVG</span>
          </button>

          <div class="my-1 border-t" style="border-color: var(--border-hairline)" />

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            data-testid="theme-toggle-btn"
            @click="isMoreMenuOpen = false; store.toggleTheme()"
          >
            <Sun v-if="store.theme === 'dark'" class="h-3.5 w-3.5" aria-hidden="true" />
            <Moon v-else class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ store.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme' }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            data-testid="menu-open-tutorial"
            @click="isMoreMenuOpen = false; store.openTutorial()"
          >
            <GraduationCap class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
            <span>Tutorial / Learn</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            data-testid="open-guide-btn"
            @click="isMoreMenuOpen = false; store.openTaskbarTab('guide')"
          >
            <HelpCircle class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Editor Guide</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
            data-testid="open-about-btn"
            @click="isMoreMenuOpen = false; emit('openAbout')"
          >
            <Info class="h-3.5 w-3.5" aria-hidden="true" />
            <span>About ForgeER</span>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>
