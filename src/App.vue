<script setup lang="ts">
import { MotionConfig } from 'motion-v'
import { defineAsyncComponent, ref, watch } from 'vue'
import CanvasWorkspace from '@/components/CanvasWorkspace.vue'
import StudioHeader from '@/components/StudioHeader.vue'
import RightTaskbar from '@/components/studio/RightTaskbar.vue'
import { useStudioShortcuts } from '@/composables/useStudioShortcuts'
import { useSchemaStore } from '@/stores/schemaStore'

const AboutDialog = defineAsyncComponent(() => import('@/components/AboutDialog.vue'))
const CommandPalette = defineAsyncComponent(() => import('@/components/studio/CommandPalette.vue'))
const SqlStudioDrawer = defineAsyncComponent(
  () => import('@/components/studio/SqlStudioDrawer.vue'),
)
const TemplateGalleryModal = defineAsyncComponent(
  () => import('@/components/studio/TemplateGalleryModal.vue'),
)
const TutorialView = defineAsyncComponent(() => import('@/views/TutorialView.vue'))

const store = useSchemaStore()
const isAboutOpen = ref(false)
const canvasRef = ref<{ fitView: () => Promise<boolean> } | null>(null)

function handleFitView() {
  void canvasRef.value?.fitView()
}

useStudioShortcuts({
  onFitView: handleFitView,
})

watch(
  () => store.theme,
  (nextTheme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', nextTheme)
    }
  },
  { immediate: true },
)
</script>

<template>
  <MotionConfig reduced-motion="user">
    <TutorialView v-if="store.activeView === 'tutorial'" />
    <div v-else class="flex h-screen w-screen flex-col overflow-hidden">
      <StudioHeader
        @open-about="isAboutOpen = true"
        @fit-view="handleFitView"
      />

      <main class="relative flex flex-1 overflow-hidden">
        <div class="relative flex-1 overflow-hidden">
          <CanvasWorkspace ref="canvasRef" />
        </div>

        <RightTaskbar />
      </main>

      <SqlStudioDrawer v-if="store.isSqlStudioOpen" />
      <TemplateGalleryModal v-if="store.isTemplateGalleryOpen" />
      <CommandPalette v-if="store.isCommandPaletteOpen" @fit-view="handleFitView" />
      <AboutDialog v-if="isAboutOpen" @close="isAboutOpen = false" />
    </div>
  </MotionConfig>
</template>
