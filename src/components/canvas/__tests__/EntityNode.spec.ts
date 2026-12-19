import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import EntityNode from '@/components/canvas/EntityNode.vue'
import { projectSchemaToFlow } from '@/core/canvasProjection'
import { useSchemaStore } from '@/stores/schemaStore'

vi.mock('@xyflow/vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    Position: { Top: 'top', Right: 'right', Bottom: 'bottom', Left: 'left' },
    Handle: defineComponent({
      name: 'HandleStub',
      setup() {
        return () => h('div', { class: 'handle-stub' })
      },
    }),
  }
})

describe('EntityNode', () => {
  it('renders no raw JS text and adds a column when clicking the + button', async () => {
    window.localStorage.clear()
    setActivePinia(createPinia())
    const store = useSchemaStore()
    const projected = projectSchemaToFlow(store.activeProject)
    const customerNode = projected.nodes.find((n) => n.id === 'ent-customer')
    expect(customerNode).toBeDefined()
    if (!customerNode) return

    const wrapper = mount(EntityNode, {
      props: {
        id: customerNode.id,
        data: customerNode.data as InstanceType<typeof EntityNode>['$props']['data'],
        selected: false,
      },
    })

    const text = wrapper.text()
    expect(text).not.toContain('function handleAddColumn')
    expect(text).not.toContain('props.data.isDerivedTablePreview')
    expect(text).not.toContain('store.addAttribute')

    const beforeCount = store.activeProject.attributes.filter(
      (a) => a.entityId === 'ent-customer',
    ).length
    await wrapper.get('button[aria-label="Add column to customer"]').trigger('click')
    const afterCount = store.activeProject.attributes.filter(
      (a) => a.entityId === 'ent-customer',
    ).length
    expect(afterCount).toBe(beforeCount + 1)
  })
})
