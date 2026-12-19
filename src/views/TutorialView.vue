<script setup lang="ts">
import { ArrowLeft, ArrowRight, ChevronDown, Database, Moon, Sparkles, Sun } from '@lucide/vue'
import { Motion } from 'motion-v'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import ChapterBuildWalkthrough from '@/components/tutorial/ChapterBuildWalkthrough.vue'
import ChapterConnectionPlayground from '@/components/tutorial/ChapterConnectionPlayground.vue'
import ChapterConstraintsAndSql from '@/components/tutorial/ChapterConstraintsAndSql.vue'
import {
  CONTROL_MAP_ZONES,
  type ControlMapZone,
  type ControlZoneCategory,
  TUTORIAL_CHAPTERS,
} from '@/core/tutorialData'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()

const scrollContainerRef = ref<HTMLElement | null>(null)
const activeCategory = ref<'all' | ControlZoneCategory>('all')
const activeZoneId = ref<string>('mode-link')
const fallbackProgress = ref(0)

const filterChips: { id: 'all' | ControlZoneCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'top-bar', label: 'Top Bar' },
  { id: 'mouse-zoom', label: 'Mouse & Zoom' },
  { id: 'right-rail', label: 'Right Rail' },
  { id: 'shortcuts', label: 'Shortcuts' },
]

const filteredZones = computed(() => {
  if (activeCategory.value === 'all') return CONTROL_MAP_ZONES
  return CONTROL_MAP_ZONES.filter((z) => z.category === activeCategory.value)
})

const zonesByArea = computed(() => {
  const byArea = {
    'header-left': [] as ControlMapZone[],
    'header-center': [] as ControlMapZone[],
    'header-right': [] as ControlMapZone[],
    'canvas-bottom': [] as ControlMapZone[],
    'right-rail': [] as ControlMapZone[],
  }
  for (const z of CONTROL_MAP_ZONES) {
    byArea[z.area].push(z)
  }
  return byArea
})

const activeZone = computed<ControlMapZone>(() => {
  return CONTROL_MAP_ZONES.find((z) => z.id === activeZoneId.value) ?? CONTROL_MAP_ZONES[0]
})

function isZoneDimmed(zone: ControlMapZone): boolean {
  if (activeCategory.value === 'all') return false
  return zone.category !== activeCategory.value
}

function scrollToChapter(chapterId: string) {
  const el = document.getElementById(`tut-${chapterId}`)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function handleScroll() {
  const el = scrollContainerRef.value
  if (!el) return
  const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight)
  fallbackProgress.value = Math.min(1, Math.max(0, el.scrollTop / maxScroll))
}

onMounted(() => {
  handleScroll()
  scrollContainerRef.value?.addEventListener('scroll', handleScroll, { passive: true })
})

onUnmounted(() => {
  scrollContainerRef.value?.removeEventListener('scroll', handleScroll)
})
</script>

<template>
  <div
    ref="scrollContainerRef"
    class="tutorial-scroller relative h-screen w-screen overflow-y-auto"
    style="background-color: var(--bg-canvas); color: var(--text-primary)"
    data-testid="tutorial-view"
  >
    <!-- Sticky Top Academy Header -->
    <header
      class="sticky top-0 z-40 border-b"
      style="background-color: var(--bg-canvas); border-color: var(--border-hairline)"
      data-testid="tutorial-header"
    >
      <div class="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 px-4">
        <div class="flex shrink-0 items-center gap-2">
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
          <span class="text-sm font-bold tracking-tight">
            ForgeER <span style="color: var(--accent-purple)"></span>
          </span>
        </div>

        <nav
          class="hidden items-center gap-1 overflow-x-auto md:flex"
          aria-label="Tutorial chapters"
        >
          <button
            v-for="ch in TUTORIAL_CHAPTERS"
            :key="ch.id"
            type="button"
            class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
            style="color: var(--text-secondary)"
            @click="scrollToChapter(ch.id)"
          >
            {{ ch.label }}
          </button>
        </nav>

        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            class="inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--text-primary);
            "
            data-testid="tutorial-back-to-studio"
            @click="store.openStudio()"
          >
            <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Studio</span>
          </button>
          <button
            type="button"
            class="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)]"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--text-primary);
            "
            :aria-label="store.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            data-testid="tutorial-theme-toggle"
            @click="store.toggleTheme()"
          >
            <Sun v-if="store.theme === 'dark'" class="h-3.5 w-3.5" aria-hidden="true" />
            <Moon v-else class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- Thin Neon Blue -> Purple Scroll Progress Bar -->
      <div class="h-0.5 w-full overflow-hidden" style="background-color: var(--border-hairline)">
        <div
          class="tutorial-progress-bar h-full w-full origin-left"
          :style="{
            background: 'linear-gradient(90deg, var(--accent-blue), var(--accent-purple))',
            transform: `scaleX(${fallbackProgress})`,
          }"
          aria-hidden="true"
        />
      </div>
    </header>

    <!-- Chapter 1: Atmospheric Hero (~90vh) -->
    <section
      id="tut-overview"
      class="tutorial-hero-grid relative flex min-h-[88vh] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center"
    >
      <Motion
        :initial="{ opacity: 0, y: 18 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.45 }"
        class="mx-auto max-w-4xl"
      >
        <div
          class="mx-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium"
          style="
            background-color: var(--bg-surface);
            color: var(--accent-blue);
          "
        >
          <span>Walkthrough</span>
        </div>

        <h1 class="mt-5 text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
          Master Relational Database Design —
          <span style="color: var(--accent-blue)">Visually.</span>
        </h1>
        <p
          class="mx-auto mt-4 max-w-2xl text-sm leading-relaxed sm:text-base"
          style="color: var(--text-secondary)"
        >
          Design tables → wire relationships → enforce keys and rules → export clean SQL.
        </p>

        <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            class="inline-flex h-10 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition-opacity hover:opacity-95"
            style="background-color: var(--cta-bg); color: var(--cta-fg)"
            data-testid="hero-start-walkthrough"
            @click="scrollToChapter('interface')"
          >
            <span>Start Guided Walkthrough</span>
            <ArrowRight class="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="inline-flex h-10 items-center gap-2 rounded-xl border px-5 text-sm font-semibold hover:bg-[var(--bg-hover)]"
            style="
              background-color: var(--bg-surface);
              border-color: var(--border-strong);
              color: var(--text-primary);
            "
            data-testid="hero-launch-blank"
            @click="store.openStudio('blank-canvas')"
          >
            <span>Launch Blank Canvas</span>
          </button>
        </div>
      </Motion>

      <!-- Self-Assembling Hero SVG Schema -->
      <div class="mx-auto mt-12 w-full max-w-4xl">
        <svg
          class="hero-schema-svg mx-auto h-auto w-full"
          viewBox="0 0 860 220"
          fill="none"
          role="img"
          aria-label="Animated preview showing customer, purchase_order, order_item, and product tables connected by neon blue and purple relationships"
        >
          <!-- Animated Connector Lines -->
          <path
            class="hero-draw-line"
            d="M 185 88 C 215 88, 215 88, 245 88"
            stroke="var(--accent-blue)"
            stroke-width="2"
          />
          <path
            class="hero-draw-line hero-draw-delay-1"
            d="M 415 88 C 445 88, 445 148, 475 148"
            stroke="var(--accent-purple)"
            stroke-width="2"
          />
          <path
            class="hero-draw-line hero-draw-delay-2"
            d="M 645 148 C 665 148, 665 88, 685 88"
            stroke="var(--accent-purple)"
            stroke-width="2"
          />

          <!-- Table 1: customer -->
          <g class="hero-card">
            <rect
              x="20"
              y="32"
              width="165"
              height="112"
              rx="10"
              fill="var(--bg-surface)"
              stroke="var(--border-strong)"
            />
            <rect x="20" y="32" width="165" height="28" rx="10" fill="var(--bg-elevated)" />
            <text x="34" y="50" fill="var(--text-primary)" font-size="11" font-weight="700" font-family="monospace">
              customer
            </text>
            <text x="34" y="80" fill="var(--accent-blue)" font-size="10" font-family="monospace">
              PK id · BIGINT
            </text>
            <text x="34" y="102" fill="var(--text-secondary)" font-size="10" font-family="monospace">
              email · VARCHAR
            </text>
            <text x="34" y="124" fill="var(--text-muted)" font-size="10" font-family="monospace">
              city · VARCHAR
            </text>
          </g>

          <!-- Table 2: purchase_order -->
          <g class="hero-card hero-card-delay-1">
            <rect
              x="245"
              y="32"
              width="170"
              height="112"
              rx="10"
              fill="var(--bg-surface)"
              stroke="var(--accent-blue)"
              stroke-opacity="0.65"
            />
            <rect x="245" y="32" width="170" height="28" rx="10" fill="var(--bg-elevated)" />
            <text x="259" y="50" fill="var(--text-primary)" font-size="11" font-weight="700" font-family="monospace">
              purchase_order
            </text>
            <text x="259" y="80" fill="var(--accent-blue)" font-size="10" font-family="monospace">
              PK id · BIGINT
            </text>
            <text x="259" y="102" fill="var(--accent-purple)" font-size="10" font-family="monospace">
              FK customer_id
            </text>
            <text x="259" y="124" fill="var(--text-secondary)" font-size="10" font-family="monospace">
              status · VARCHAR
            </text>
          </g>

          <!-- Table 3: order_item (Junction) -->
          <g class="hero-card hero-card-delay-2">
            <rect
              x="475"
              y="92"
              width="170"
              height="112"
              rx="10"
              fill="var(--bg-surface)"
              stroke="var(--accent-purple)"
              stroke-dasharray="5 3"
            />
            <rect x="475" y="92" width="170" height="28" rx="10" fill="var(--bg-elevated)" />
            <text x="489" y="110" fill="var(--accent-purple)" font-size="11" font-weight="700" font-family="monospace">
              order_item
            </text>
            <text x="489" y="140" fill="var(--accent-purple)" font-size="10" font-family="monospace">
              PK/FK purchase_order_id
            </text>
            <text x="489" y="162" fill="var(--accent-purple)" font-size="10" font-family="monospace">
              PK/FK product_id
            </text>
            <text x="489" y="184" fill="var(--text-secondary)" font-size="10" font-family="monospace">
              quantity · INT
            </text>
          </g>

          <!-- Table 4: product -->
          <g class="hero-card hero-card-delay-3">
            <rect
              x="685"
              y="32"
              width="155"
              height="112"
              rx="10"
              fill="var(--bg-surface)"
              stroke="var(--border-strong)"
            />
            <rect x="685" y="32" width="155" height="28" rx="10" fill="var(--bg-elevated)" />
            <text x="699" y="50" fill="var(--text-primary)" font-size="11" font-weight="700" font-family="monospace">
              product
            </text>
            <text x="699" y="80" fill="var(--accent-blue)" font-size="10" font-family="monospace">
              PK id · BIGINT
            </text>
            <text x="699" y="102" fill="var(--text-secondary)" font-size="10" font-family="monospace">
              sku · UNIQUE
            </text>
            <text x="699" y="124" fill="var(--text-muted)" font-size="10" font-family="monospace">
              price_cents · INT
            </text>
          </g>
        </svg>
      </div>

      <button
        type="button"
        class="mt-8 inline-flex flex-col items-center gap-1 text-[11px]"
        style="color: var(--text-muted)"
        @click="scrollToChapter('interface')"
      >
        <span>Scroll to explore</span>
        <ChevronDown class="h-4 w-4" aria-hidden="true" />
      </button>
    </section>

    <!-- Chapter 2: Interactive Control Map -->
    <section
      id="tut-interface"
      class="mx-auto max-w-6xl border-t px-6 py-20"
      style="border-color: var(--border-hairline)"
    >
      <div class="max-w-2xl">
        <p class="font-mono text-[11px] font-semibold uppercase tracking-widest" style="color: var(--accent-blue)">
          Chapter 02 · Interface
        </p>
        <h2 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          What every button does
        </h2>
        <p class="mt-2 text-sm leading-relaxed" style="color: var(--text-secondary)">
          Hover or click any zone in the Studio schematic below to inspect its exact role, keyboard shortcut, and pro tip.
        </p>
      </div>

      <!-- Filter Chips -->
      <div class="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter Studio controls">
        <button
          v-for="chip in filterChips"
          :key="chip.id"
          type="button"
          class="rounded-full border px-3 py-1 text-xs font-medium"
          :style="
            activeCategory === chip.id
              ? {
                  backgroundColor: 'var(--accent-primary)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-fg)',
                }
              : {
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }
          "
          :aria-pressed="activeCategory === chip.id"
          :data-testid="`control-filter-${chip.id}`"
          @click="
            activeCategory = chip.id;
            if (filteredZones.length > 0 && !filteredZones.some((z) => z.id === activeZoneId)) {
              activeZoneId = filteredZones[0].id
            }
          "
        >
          {{ chip.label }}
        </button>
      </div>

      <!-- Replica Studio Schematic + Detail Card -->
      <div class="mt-6 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div
          class="overflow-hidden rounded-2xl border"
          style="background-color: var(--bg-canvas); border-color: var(--border-strong)"
        >
          <!-- Top Bar Replica -->
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b p-2.5"
            style="border-color: var(--border-hairline); background-color: var(--bg-canvas)"
          >
            <div class="flex flex-wrap items-center gap-1">
              <button
                v-for="z in zonesByArea['header-left']"
                :key="z.id"
                type="button"
                class="rounded-md border px-2 py-1 text-[10.5px] font-medium transition-opacity"
                :class="isZoneDimmed(z) ? 'opacity-25' : 'opacity-100'"
                :style="{
                  backgroundColor: activeZoneId === z.id ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                  borderColor: activeZoneId === z.id ? 'var(--accent-blue)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }"
                :data-testid="`control-zone-${z.id}`"
                @mouseenter="activeZoneId = z.id"
                @click="activeZoneId = z.id"
              >
                {{ z.shortLabel }}
              </button>
            </div>
            <div class="flex items-center gap-1">
              <button
                v-for="z in zonesByArea['header-center']"
                :key="z.id"
                type="button"
                class="rounded-md border px-2 py-1 text-[10.5px] font-semibold transition-opacity"
                :class="isZoneDimmed(z) ? 'opacity-25' : 'opacity-100'"
                :style="{
                  backgroundColor: activeZoneId === z.id ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                  borderColor: activeZoneId === z.id ? 'var(--accent-purple)' : 'var(--border-hairline)',
                  color: activeZoneId === z.id ? 'var(--accent-purple)' : 'var(--text-primary)',
                }"
                :data-testid="`control-zone-${z.id}`"
                @mouseenter="activeZoneId = z.id"
                @click="activeZoneId = z.id"
              >
                {{ z.shortLabel }}
              </button>
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <button
                v-for="z in zonesByArea['header-right']"
                :key="z.id"
                type="button"
                class="rounded-md border px-2 py-1 text-[10.5px] font-medium transition-opacity"
                :class="isZoneDimmed(z) ? 'opacity-25' : 'opacity-100'"
                :style="{
                  backgroundColor: activeZoneId === z.id ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                  borderColor: activeZoneId === z.id ? 'var(--accent-blue)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }"
                :data-testid="`control-zone-${z.id}`"
                @mouseenter="activeZoneId = z.id"
                @click="activeZoneId = z.id"
              >
                {{ z.shortLabel }}
              </button>
            </div>
          </div>

          <!-- Canvas + Right Rail Replica -->
          <div class="grid min-h-72 grid-cols-[1fr_76px]">
            <div
              class="tutorial-mini-dots relative flex flex-col justify-between p-4"
              style="background-color: var(--bg-canvas)"
            >
              <div class="grid max-w-md grid-cols-2 gap-3">
                <div
                  class="rounded-lg border p-2.5 font-mono text-[10px]"
                  style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
                >
                  <div class="font-bold" style="color: var(--text-primary)">customer</div>
                  <div class="mt-1" style="color: var(--accent-blue)">PK id · BIGINT</div>
                  <div style="color: var(--text-secondary)">email · VARCHAR</div>
                </div>
                <div
                  class="rounded-lg border p-2.5 font-mono text-[10px]"
                  style="background-color: var(--bg-surface); border-color: var(--border-hairline)"
                >
                  <div class="font-bold" style="color: var(--text-primary)">purchase_order</div>
                  <div class="mt-1" style="color: var(--accent-blue)">PK id · BIGINT</div>
                  <div style="color: var(--accent-purple)">FK customer_id</div>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2 pt-8">
                <button
                  v-for="z in zonesByArea['canvas-bottom']"
                  :key="z.id"
                  type="button"
                  class="rounded-full border px-3 py-1 font-mono text-[10.5px] font-medium transition-opacity"
                  :class="isZoneDimmed(z) ? 'opacity-25' : 'opacity-100'"
                  :style="{
                    backgroundColor: activeZoneId === z.id ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                    borderColor: activeZoneId === z.id ? 'var(--accent-blue)' : 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }"
                  :data-testid="`control-zone-${z.id}`"
                  @mouseenter="activeZoneId = z.id"
                  @click="activeZoneId = z.id"
                >
                  {{ z.shortLabel }}
                </button>
              </div>
            </div>

            <div
              class="flex flex-col items-center gap-1.5 border-l py-3"
              style="background-color: var(--bg-canvas); border-color: var(--border-hairline)"
            >
              <button
                v-for="z in zonesByArea['right-rail']"
                :key="z.id"
                type="button"
                class="flex h-9 w-12 items-center justify-center rounded-lg border text-[10px] font-semibold transition-opacity"
                :class="isZoneDimmed(z) ? 'opacity-25' : 'opacity-100'"
                :style="{
                  backgroundColor: activeZoneId === z.id ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                  borderColor: activeZoneId === z.id ? 'var(--accent-purple)' : 'var(--border-hairline)',
                  color: activeZoneId === z.id ? 'var(--accent-purple)' : 'var(--text-primary)',
                }"
                :data-testid="`control-zone-${z.id}`"
                @mouseenter="activeZoneId = z.id"
                @click="activeZoneId = z.id"
              >
                {{ z.shortLabel }}
              </button>
            </div>
          </div>
        </div>

        <!-- Animated Detail Card -->
        <Motion
          :key="activeZone.id"
          :initial="{ opacity: 0, y: 8 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{ duration: 0.16 }"
          class="flex flex-col justify-between rounded-2xl border p-5"
          style="
            background-color: var(--bg-surface);
            border-color: var(--border-strong);
            box-shadow: var(--shadow-card);
          "
          data-testid="control-detail-card"
        >
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span
                class="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                style="border-color: var(--border-strong); color: var(--accent-blue)"
              >
                {{ activeZone.category.replace('-', ' ') }}
              </span>
              <kbd
                v-if="activeZone.shortcut"
                class="rounded border px-2 py-0.5 font-mono text-[10.5px]"
                style="
                  background-color: var(--bg-elevated);
                  border-color: var(--border-strong);
                  color: var(--accent-purple);
                "
              >
                {{ activeZone.shortcut }}
              </kbd>
            </div>

            <div>
              <h3 class="text-base font-bold" data-testid="control-detail-title">
                {{ activeZone.name }}
              </h3>
              <p class="mt-2 text-xs leading-relaxed" style="color: var(--text-secondary)">
                <strong style="color: var(--text-primary)">When to use it:</strong>
                {{ activeZone.whenToUse }}
              </p>
            </div>

            <div
              class="rounded-xl border p-3 text-xs leading-relaxed"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--border-hairline);
                color: var(--text-secondary);
              "
            >
              <strong style="color: var(--accent-blue)">Pro tip:</strong>
              {{ activeZone.proTip }}
            </div>
          </div>
        </Motion>
      </div>
    </section>

    <ChapterBuildWalkthrough />
    <ChapterConnectionPlayground />
    <ChapterConstraintsAndSql />
  </div>
</template>

<style scoped>
.tutorial-hero-grid {
  background-image: radial-gradient(var(--grid-dot) 1.2px, transparent 1.2px);
  background-size: 24px 24px;
}

.tutorial-mini-dots {
  background-image: radial-gradient(var(--grid-dot) 1px, transparent 1px);
  background-size: 16px 16px;
}

@supports (animation-timeline: scroll()) {
  .tutorial-scroller {
    scroll-timeline-name: --academy-scroll;
  }

  .tutorial-progress-bar {
    transform: scaleX(0);
    animation: tutorialProgress linear forwards;
    animation-timeline: --academy-scroll;
  }
}

@keyframes tutorialProgress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

.hero-card {
  opacity: 0;
  transform: translateY(10px);
  animation: heroCardIn 550ms ease forwards;
}
.hero-card-delay-1 {
  animation-delay: 140ms;
}
.hero-card-delay-2 {
  animation-delay: 280ms;
}
.hero-card-delay-3 {
  animation-delay: 420ms;
}

@keyframes heroCardIn {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.hero-draw-line {
  stroke-dasharray: 220;
  stroke-dashoffset: 220;
  animation: heroLineDraw 700ms ease 250ms forwards;
}
.hero-draw-delay-1 {
  animation-delay: 420ms;
}
.hero-draw-delay-2 {
  animation-delay: 580ms;
}

@keyframes heroLineDraw {
  to {
    stroke-dashoffset: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-card,
  .hero-draw-line {
    opacity: 1;
    transform: none;
    stroke-dashoffset: 0;
    animation: none;
  }

  .tutorial-progress-bar {
    animation: none;
  }
}
</style>
