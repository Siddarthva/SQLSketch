import { describe, expect, it } from 'vitest'
import shortcutsSource from '@/composables/useStudioShortcuts.ts?raw'
import { CONSTRAINT_CARDS, CONTROL_MAP_ZONES, VERIFIED_SHORTCUTS } from '@/core/tutorialData'

describe('tutorialData', () => {
  it('maps every documented shortcut to a real handler in useStudioShortcuts.ts', () => {
    for (const sc of VERIFIED_SHORTCUTS) {
      const hasCase = shortcutsSource.includes(`case '${sc.handlerKey}':`)
      const hasIf = shortcutsSource.includes(`key === '${sc.handlerKey}'`)
      expect(
        hasCase || hasIf,
        `Shortcut ${sc.keys} (${sc.handlerKey}) is missing a real handler`,
      ).toBe(true)
    }
  })

  it('covers all 6 right-rail tabs and 4 relational constraint cards', () => {
    const railZones = CONTROL_MAP_ZONES.filter((z) => z.area === 'right-rail')
    expect(railZones).toHaveLength(6)
    expect(CONSTRAINT_CARDS).toHaveLength(4)
  })
})
