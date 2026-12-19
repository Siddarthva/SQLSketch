<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { prefersReducedMotion } from '@/utils/viewTransition'

const stageWrapperRef = ref<HTMLElement | null>(null)
const activeBeat = ref(0)
const reducedMotion = ref(false)

const beats = [
  {
    step: '01',
    title: 'Start blank, name strong entities',
    summary:
      'Use singular snake_case nouns (customer, purchase_order, product). Avoid bare SQL reserved words like order, user, or group.',
  },
  {
    step: '02',
    title: 'Add primary keys first',
    summary:
      'Every new strong table auto-creates id BIGINT PK NOT NULL. Primary keys guarantee uniqueness and non-null row identity.',
  },
  {
    step: '03',
    title: 'Add attributes, types & flags',
    summary:
      'Choose BIGINT, VARCHAR(n), INT, DECIMAL(10,2), TIMESTAMP, BOOLEAN, or UUID. Toggle NN, UQ, DEFAULT, and CHECK. Use up/down to reorder or drag a row onto another card to move it.',
  },
  {
    step: '04',
    title: 'Weak entities & domain groups',
    summary:
      'Group related tables inside a dashed, resizable Domain Group (layout & SQL section only). Use Weak entities (owner PK + partial key PK*) for dependent rows like order_item or dependent.',
  },
] as const

const progressWidth = computed(() => `${((activeBeat.value + 1) / beats.length) * 100}%`)

function handleScroll() {
  if (reducedMotion.value) return
  const el = stageWrapperRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const scrollable = Math.max(1, el.offsetHeight - window.innerHeight)
  const scrolled = Math.min(scrollable, Math.max(0, -rect.top))
  const ratio = scrolled / scrollable
  const idx = Math.min(beats.length - 1, Math.floor(ratio * beats.length))
  activeBeat.value = idx
}

function jumpToBeat(index: number) {
  activeBeat.value = index
  if (reducedMotion.value) return
  const el = stageWrapperRef.value
  if (!el) return
  const scrollable = Math.max(0, el.offsetHeight - window.innerHeight)
  const topOffset = el.offsetTop + (index / beats.length) * scrollable
  const scroller = el.closest('.tutorial-scroller')
  if (scroller) {
    scroller.scrollTo({ top: topOffset, behavior: 'smooth' })
  }
}

onMounted(() => {
  reducedMotion.value = prefersReducedMotion()
  const scroller = stageWrapperRef.value?.closest('.tutorial-scroller')
  scroller?.addEventListener('scroll', handleScroll, { passive: true })
})

onUnmounted(() => {
  const scroller = stageWrapperRef.value?.closest('.tutorial-scroller')
  scroller?.removeEventListener('scroll', handleScroll)
})
</script>

<template>
  <section
    id="tut-build-tables"
    ref="stageWrapperRef"
    class="relative mx-auto max-w-6xl border-t px-6"
    :class="reducedMotion ? 'py-20' : 'min-h-[240vh] py-16'"
    style="border-color: var(--border-hairline)"
    data-testid="chapter-build-tables"
  >
    <div :class="reducedMotion ? '' : 'sticky top-16'" class="pt-4">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p
            class="font-mono text-[11px] font-semibold uppercase tracking-widest"
            style="color: var(--accent-blue)"
          >
            Chapter 03 · Build Tables
          </p>
          <h2 class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Design a database from scratch
          </h2>
        </div>

        <!-- Step Pills (Manual Jump) -->
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Build walkthrough steps">
          <button
            v-for="(beat, idx) in beats"
            :key="beat.step"
            type="button"
            class="rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold"
            :style="
              activeBeat === idx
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
            :aria-pressed="activeBeat === idx"
            :data-testid="`build-step-pill-${idx + 1}`"
            @click="jumpToBeat(idx)"
          >
            {{ beat.step }}
          </button>
        </div>
      </div>

      <!-- Plain Vertical Fallback under prefers-reduced-motion -->
      <div v-if="reducedMotion" class="mt-8 grid gap-4 md:grid-cols-2">
        <article
          v-for="beat in beats"
          :key="beat.step"
          class="rounded-2xl border p-5"
          style="background-color: var(--bg-surface); border-color: var(--border-strong)"
        >
          <div class="font-mono text-[10px] font-bold" style="color: var(--accent-blue)">
            STEP {{ beat.step }}
          </div>
          <h3 class="mt-1 text-base font-bold">{{ beat.title }}</h3>
          <p class="mt-2 text-xs leading-relaxed" style="color: var(--text-secondary)">
            {{ beat.summary }}
          </p>
        </article>
      </div>

      <!-- Pinned Interactive Stage (Normal Motion) -->
      <div v-else class="mt-6 grid gap-5 lg:grid-cols-[1fr_1.45fr]">
        <div
          class="flex flex-col justify-between rounded-2xl border p-5"
          style="background-color: var(--bg-surface); border-color: var(--border-strong)"
        >
          <div>
            <span
              class="font-mono text-[11px] font-bold uppercase"
              style="color: var(--accent-purple)"
            >
              Beat {{ beats[activeBeat].step }} / 04
            </span>
            <h3 class="mt-2 text-xl font-bold">{{ beats[activeBeat].title }}</h3>
            <p class="mt-3 text-sm leading-relaxed" style="color: var(--text-secondary)">
              {{ beats[activeBeat].summary }}
            </p>
          </div>

          <div class="mt-6">
            <div class="h-1 w-full overflow-hidden rounded-full" style="background-color: var(--border-hairline)">
              <div
                class="h-full rounded-full transition-all duration-200"
                :style="{
                  width: progressWidth,
                  background: 'linear-gradient(90deg, var(--accent-blue), var(--accent-purple))',
                }"
              />
            </div>
            <p class="mt-2 font-mono text-[10px]" style="color: var(--text-muted)">
              Scroll down to scrub beats, or click 01–04 to jump.
            </p>
          </div>
        </div>

        <!-- Animated Mini Schema Canvas -->
        <div
          class="relative overflow-hidden rounded-2xl border p-5"
          style="
            background-color: var(--bg-canvas);
            border-color: var(--border-strong);
            min-height: 360px;
          "
        >
          <!-- Beat 4 Resizable Domain Group Frame -->
          <div
            class="relative rounded-2xl border border-dashed p-4 pt-11 transition-opacity duration-200"
            :style="{
              borderColor: activeBeat >= 3 ? 'var(--accent-blue)' : 'transparent',
              backgroundColor: activeBeat >= 3 ? 'var(--bg-group)' : 'transparent',
            }"
          >
            <div
              v-if="activeBeat >= 3"
              class="absolute top-2.5 left-4 right-4 flex items-center justify-between gap-2"
            >
              <span
                class="rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                style="
                  background-color: var(--bg-surface);
                  border-color: var(--border-hairline);
                  color: var(--text-primary);
                "
              >
                Order Fulfillment
              </span>
              <span
                class="rounded-full border px-2 py-0.5 font-mono text-[9.5px]"
                style="
                  background-color: var(--bg-surface);
                  border-color: var(--border-hairline);
                  color: var(--text-secondary);
                "
              >
                Layout &amp; SQL section only
              </span>
            </div>

            <!-- Corner Resize Affordance Indicator -->
            <span
              v-if="activeBeat >= 3"
              class="absolute -right-1.5 -bottom-1.5 h-3 w-3 rounded-xs border"
              style="
                background-color: var(--bg-surface);
                border-color: var(--accent-blue);
              "
              aria-hidden="true"
            />

            <div class="grid gap-3 sm:grid-cols-2">
              <!-- customer -->
              <div
                class="rounded-xl border font-mono text-[11px] transition-opacity duration-200"
                style="background-color: var(--bg-surface); border-color: var(--border-strong)"
              >
                <div
                  class="rounded-t-xl border-b px-3 py-1.5 font-bold"
                  style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
                >
                  customer
                </div>
                <div class="divide-y px-3 py-1.5" style="border-color: var(--border-hairline)">
                  <div
                    v-if="activeBeat >= 1"
                    class="flex items-center justify-between py-1"
                    style="color: var(--accent-blue)"
                  >
                    <span><strong>PK</strong> id</span>
                    <span>BIGINT NN</span>
                  </div>
                  <div v-if="activeBeat >= 2" class="flex items-center justify-between py-1">
                    <span style="color: var(--text-primary)">email</span>
                    <span style="color: var(--text-secondary)">VARCHAR UQ NN</span>
                  </div>
                  <div v-if="activeBeat >= 2" class="flex items-center justify-between py-1">
                    <span style="color: var(--text-primary)">is_active</span>
                    <span style="color: var(--text-secondary)">BOOLEAN</span>
                  </div>
                </div>
              </div>

              <!-- purchase_order -->
              <div
                class="rounded-xl border font-mono text-[11px] transition-opacity duration-200"
                style="background-color: var(--bg-surface); border-color: var(--border-strong)"
              >
                <div
                  class="rounded-t-xl border-b px-3 py-1.5 font-bold"
                  style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
                >
                  purchase_order
                </div>
                <div class="divide-y px-3 py-1.5" style="border-color: var(--border-hairline)">
                  <div
                    v-if="activeBeat >= 1"
                    class="flex items-center justify-between py-1"
                    style="color: var(--accent-blue)"
                  >
                    <span><strong>PK</strong> id</span>
                    <span>BIGINT NN</span>
                  </div>
                  <div
                    v-if="activeBeat >= 2"
                    class="flex items-center justify-between py-1"
                    style="color: var(--accent-purple)"
                  >
                    <span><strong>FK</strong> customer_id</span>
                    <span>BIGINT NN</span>
                  </div>
                  <div v-if="activeBeat >= 2" class="flex items-center justify-between py-1">
                    <span style="color: var(--text-primary)">total_cents</span>
                    <span style="color: var(--text-secondary)">INT CHECK</span>
                  </div>
                </div>
              </div>

              <!-- order_item (weak/junction) -->
              <div
                class="rounded-xl border border-dashed font-mono text-[11px] transition-opacity duration-200"
                :class="activeBeat >= 2 ? 'opacity-100' : 'opacity-20'"
                style="background-color: var(--bg-surface); border-color: var(--accent-purple)"
              >
                <div
                  class="flex items-center justify-between rounded-t-xl border-b px-3 py-1.5 font-bold"
                  style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
                >
                  <span>order_item</span>
                  <span class="text-[9px]" style="color: var(--accent-purple)">WEAK / M:N</span>
                </div>
                <div class="divide-y px-3 py-1.5" style="border-color: var(--border-hairline)">
                  <div class="flex items-center justify-between py-1" style="color: var(--accent-purple)">
                    <span>PK/FK purchase_order_id</span>
                    <span>BIGINT</span>
                  </div>
                  <div class="flex items-center justify-between py-1" style="color: var(--accent-purple)">
                    <span>PK/FK product_id</span>
                    <span>BIGINT</span>
                  </div>
                  <div v-if="activeBeat >= 2" class="flex items-center justify-between py-1">
                    <span style="color: var(--text-primary)">quantity</span>
                    <span style="color: var(--text-secondary)">INT</span>
                  </div>
                </div>
              </div>

              <!-- product -->
              <div
                class="rounded-xl border font-mono text-[11px] transition-opacity duration-200"
                style="background-color: var(--bg-surface); border-color: var(--border-strong)"
              >
                <div
                  class="rounded-t-xl border-b px-3 py-1.5 font-bold"
                  style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
                >
                  product
                </div>
                <div class="divide-y px-3 py-1.5" style="border-color: var(--border-hairline)">
                  <div
                    v-if="activeBeat >= 1"
                    class="flex items-center justify-between py-1"
                    style="color: var(--accent-blue)"
                  >
                    <span><strong>PK</strong> id</span>
                    <span>BIGINT NN</span>
                  </div>
                  <div v-if="activeBeat >= 2" class="flex items-center justify-between py-1">
                    <span style="color: var(--text-primary)">sku</span>
                    <span style="color: var(--text-secondary)">VARCHAR UQ</span>
                  </div>
                  <div v-if="activeBeat >= 2" class="flex items-center justify-between py-1">
                    <span style="color: var(--text-primary)">price_cents</span>
                    <span style="color: var(--text-secondary)">DECIMAL(10,2)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
