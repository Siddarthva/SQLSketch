<script setup lang="ts">
import { Database, Lock, ShieldCheck, X } from '@lucide/vue'
import { Motion } from 'motion-v'
import { onMounted, onUnmounted, ref } from 'vue'
import { SCHEMA_VERSION } from '@/core/types/schema'

const emit = defineEmits<{
  close: []
}>()

const closeButtonRef = ref<HTMLButtonElement | null>(null)

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  closeButtonRef.value?.focus()
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    @click.self="emit('close')"
  >
    <Motion
      :initial="{ opacity: 0, scale: 0.97 }"
      :animate="{ opacity: 1, scale: 1 }"
      :transition="{ duration: 0.16 }"
      class="w-full max-w-lg rounded-xl border p-6"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-hairline);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-dialog-title"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-center gap-3">
          <div
            class="flex h-10 w-10 items-center justify-center rounded-lg border"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--accent-1-1);
            "
          >
            <Database class="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="about-dialog-title" class="text-lg font-semibold">
              SQLSketch <span class="text-xs font-mono" style="color: var(--text-secondary)">Spec v2</span>
            </h2>
            <p class="text-xs" style="color: var(--text-secondary)">
              Visual ER Diagram Designer &amp; Live SQL Studio
            </p>
          </div>
        </div>

        <button
          ref="closeButtonRef"
          type="button"
          class="rounded-lg border p-1.5 transition-colors hover:opacity-90 focus:outline-2 focus:outline-offset-2"
          style="
            background-color: var(--bg-elevated);
            border-color: var(--border-hairline);
            color: var(--text-primary);
            outline-color: var(--accent-1-1);
          "
          aria-label="Close About dialog"
          @click="emit('close')"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div
        class="mt-5 rounded-lg border p-4"
        style="
          background-color: var(--bg-elevated);
          border-color: var(--border-hairline);
        "
      >
        <div class="flex items-center gap-2 font-semibold" style="color: var(--accent-1-1)">
          <ShieldCheck class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Your data never leaves your browser</span>
        </div>
        <p class="mt-2 text-sm leading-relaxed" style="color: var(--text-secondary)">
          SQLSketch runs 100% locally with zero backend, zero accounts, zero analytics, and zero
          telemetry. Projects autosave directly to your browser&apos;s local storage.
        </p>
      </div>

      <dl class="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div
          class="rounded-lg border p-3"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        >
          <dt class="font-medium" style="color: var(--text-secondary)">Schema Format</dt>
          <dd class="mt-1 font-mono font-semibold">schemaVersion: {{ SCHEMA_VERSION }}</dd>
        </div>
        <div
          class="rounded-lg border p-3"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        >
          <dt class="font-medium" style="color: var(--text-secondary)">Target Dialects</dt>
          <dd class="mt-1 font-mono font-semibold">PostgreSQL · MySQL · SQLite</dd>
        </div>
      </dl>

      <div class="mt-5 flex items-center justify-between text-xs" style="color: var(--text-secondary)">
        <span class="inline-flex items-center gap-1.5">
          <Lock class="h-3.5 w-3.5" aria-hidden="true" />
          Offline-ready PWA · Strict CSP
        </span>
        <button
          type="button"
          class="rounded-lg px-3.5 py-1.5 text-sm font-medium focus:outline-2 focus:outline-offset-2"
          style="
            background-color: var(--accent-primary);
            color: var(--accent-primary-fg);
            outline-color: var(--accent-1-1);
          "
          @click="emit('close')"
        >
          Done
        </button>
      </div>
    </Motion>
  </div>
</template>
