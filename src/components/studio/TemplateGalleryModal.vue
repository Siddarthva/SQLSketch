<script setup lang="ts">
import { Layers, X } from '@lucide/vue'
import { Motion } from 'motion-v'
import { computed } from 'vue'
import { STARTER_TEMPLATES, type StarterTemplateId } from '@/core/templates/starterTemplates'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()

const blankTemplate = computed(() => STARTER_TEMPLATES[0])
const starterTemplates = computed(() => STARTER_TEMPLATES.slice(1))

function chooseTemplate(id: StarterTemplateId) {
  store.applyTemplateToNewProject(id)
  store.isTemplateGalleryOpen = false
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    @click.self="store.isTemplateGalleryOpen = false"
  >
    <Motion
      :initial="{ opacity: 0, scale: 0.97 }"
      :animate="{ opacity: 1, scale: 1 }"
      :transition="{ duration: 0.16 }"
      class="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-hairline);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-gallery-title"
    >
      <div
        class="flex items-center justify-between border-b px-5 py-3.5"
        style="border-color: var(--border-hairline)"
      >
        <div class="flex items-center gap-2">
          <Layers class="h-5 w-5" style="color: var(--accent-1-1)" aria-hidden="true" />
          <h2 id="template-gallery-title" class="text-sm font-bold">
            New Schema &amp; Templates Gallery
          </h2>
        </div>
        <button
          type="button"
          class="rounded-lg border p-1.5"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          aria-label="Close templates gallery"
          @click="store.isTemplateGalleryOpen = false"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto p-5" data-lenis-prevent>
        <button
          type="button"
          class="flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-opacity hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--accent-blue)"
          :data-testid="`template-card-${blankTemplate.id}`"
          @click="chooseTemplate(blankTemplate.id)"
        >
          <svg
            class="mt-0.5 h-5 w-5 shrink-0"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="2.5"
              y="2.5"
              width="15"
              height="15"
              rx="3"
              stroke="var(--accent-blue)"
              stroke-width="1.6"
              stroke-dasharray="3.5 2.5"
            />
          </svg>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-bold">{{ blankTemplate.name }}</span>
              <span
                class="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                style="background-color: var(--bg-surface); color: var(--accent-blue)"
              >
                EMPTY
              </span>
            </div>
            <p class="mt-1 text-xs leading-relaxed" style="color: var(--text-secondary)">
              {{ blankTemplate.description }}
            </p>
          </div>
        </button>

        <div class="border-t" style="border-color: var(--border-hairline)" />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            v-for="tpl in starterTemplates"
            :key="tpl.id"
            type="button"
            class="flex flex-col justify-between rounded-xl border p-4 text-left transition-opacity hover:opacity-95"
            style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
            :data-testid="`template-card-${tpl.id}`"
            @click="chooseTemplate(tpl.id)"
          >
            <div>
              <div class="flex items-center justify-between gap-2">
                <span
                  class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style="background-color: var(--bg-surface); color: var(--accent-blue)"
                >
                  {{ tpl.category }}
                </span>
                <span class="font-mono text-[10px] uppercase" style="color: var(--text-secondary)">
                  RELATIONAL
                </span>
              </div>
              <div class="mt-2 text-sm font-bold">{{ tpl.name }}</div>
              <p class="mt-1.5 text-xs leading-relaxed" style="color: var(--text-secondary)">
                {{ tpl.description }}
              </p>
            </div>
          </button>
        </div>
      </div>
    </Motion>
  </div>
</template>
