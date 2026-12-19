import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSchemaStore, WORKSPACE_STORAGE_KEY } from '@/stores/schemaStore'

describe('useSchemaStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  it('boots with clean starter templates, defaults to Minimal Monochrome Dark, and keeps right drawer closed', () => {
    const store = useSchemaStore()
    expect(store.projects.length).toBeGreaterThanOrEqual(2)
    expect(store.activeProject.name).toBe('E-Commerce Orders')
    expect(store.theme).toBe('dark')
    expect(store.isRightTaskbarOpen).toBe(false)
    expect(store.canvasInteractionMode).toBe('move')
  })

  it('supports flipRelationshipDirection symmetrically with undo support', () => {
    const store = useSchemaStore()
    const rel = store.activeProject.relationships.find((r) => r.id === 'rel-cust-orders')
    expect(rel?.cardinality).toBe('1:N')
    store.flipRelationshipDirection('rel-cust-orders')
    expect(rel?.sourceEntityId).toBe('ent-purchase-order')
    expect(rel?.targetEntityId).toBe('ent-customer')
    expect(rel?.cardinality).toBe('N:1')
    expect(store.undo()).toBe(true)
    expect(
      store.activeProject.relationships.find((r) => r.id === 'rel-cust-orders')?.sourceEntityId,
    ).toBe('ent-customer')
  })

  it('spawns new tables as new_entity with auto BIGINT PK and triggers inline rename', () => {
    const store = useSchemaStore()
    const t1 = store.addEntity()
    expect(t1.name).toBe('new_entity')
    expect(store.newlyCreatedEntityId).toBe(t1.id)
    const t1Cols = store.activeProject.attributes.filter((a) => a.entityId === t1.id)
    expect(t1Cols.some((a) => a.isPrimaryKey && a.name === 'id' && a.dataType === 'BIGINT')).toBe(
      true,
    )

    const t2 = store.addEntity()
    expect(t2.name).toBe('new_entity_2')
  })

  it('supports creating, renaming, duplicating, switching, and deleting projects', () => {
    const store = useSchemaStore()
    const initialCount = store.projects.length
    const created = store.createProject('Inventory System')
    expect(store.projects.length).toBe(initialCount + 1)
    expect(store.activeProject.id).toBe(created.id)
    expect(store.activeProject.name).toBe('Inventory System')

    store.renameProject(created.id, 'Warehouse Core')
    expect(store.activeProject.name).toBe('Warehouse Core')

    const copy = store.duplicateProject(created.id)
    expect(copy).not.toBeNull()
    expect(copy?.name).toBe('Warehouse Core (Copy)')
    expect(store.projects.length).toBe(initialCount + 2)

    if (copy) {
      store.deleteProject(copy.id)
    }
    expect(store.projects.length).toBe(initialCount + 1)
  })

  it('supports copy/paste of connected subgraphs, undo/redo, attribute move, candidate key promotion, and schemaDiff', () => {
    const store = useSchemaStore()
    store.captureBaselineSnapshot()
    expect(store.schemaDiff.hasChanges).toBe(false)

    // Copy & paste connected customer + purchase_order subgraph
    store.setCanvasSelection(['ent-customer', 'ent-purchase-order'], [])
    expect(store.copySelection()).toBe(true)
    const pastedIds = store.pasteClipboard(40)
    expect(pastedIds).toHaveLength(2)
    expect(store.schemaDiff.hasChanges).toBe(true)
    expect(store.undo()).toBe(true)

    const extraEnt = store.addEntity({ name: 'shipment' })
    expect(store.canUndo).toBe(true)

    // Move email from customer to shipment
    store.moveAttributeToEntity('attr-cust-email', extraEnt.id)
    const movedAttr = store.activeProject.attributes.find((a) => a.id === 'attr-cust-email')
    expect(movedAttr?.entityId).toBe(extraEnt.id)

    // Promote candidate key to PK
    store.promoteCandidateKeyToPrimary(extraEnt.id, ['attr-cust-email'])
    expect(movedAttr?.isPrimaryKey).toBe(true)
    expect(movedAttr?.isNullable).toBe(false)

    // Undo restores previous states cleanly
    expect(store.undo()).toBe(true)
    expect(
      store.activeProject.attributes.find((a) => a.id === 'attr-cust-email')?.isPrimaryKey,
    ).toBe(false)
    expect(store.undo()).toBe(true)
    expect(store.activeProject.attributes.find((a) => a.id === 'attr-cust-email')?.entityId).toBe(
      'ent-customer',
    )
    expect(store.redo()).toBe(true)
    expect(store.activeProject.attributes.find((a) => a.id === 'attr-cust-email')?.entityId).toBe(
      extraEnt.id,
    )
  })

  it('persists workspace state and preferences cleanly to localStorage', () => {
    const store = useSchemaStore()
    store.setTheme('light')
    store.toggleSnapToGrid()
    store.setDialect('sqlite')
    store.persistNow()

    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY)
    expect(raw).not.toBeNull()

    setActivePinia(createPinia())
    const restored = useSchemaStore()
    expect(restored.theme).toBe('light')
    expect(restored.snapToGrid).toBe(false)
    expect(restored.activeProject.dialect).toBe('sqlite')
  })

  it('uniquifies blank canvas projects, clears stale selection, and supports undoable clearCurrentCanvas', () => {
    const store = useSchemaStore()
    const originalId = store.activeProject.id
    store.selectNode('ent-customer', true)
    expect(store.isRightTaskbarOpen).toBe(true)

    const b1 = store.applyTemplateToNewProject('blank-canvas')
    expect(b1.name).toBe('Untitled Schema')
    expect(b1.entities).toHaveLength(0)
    expect(store.selectedNodeIds).toHaveLength(0)
    expect(store.isRightTaskbarOpen).toBe(false)
    expect(store.projects.some((p) => p.id === originalId)).toBe(true)

    const b2 = store.applyTemplateToNewProject('blank-canvas')
    expect(b2.name).toBe('Untitled Schema 2')

    store.switchProject(originalId)
    expect(store.activeProject.entities.length).toBeGreaterThan(0)
    const countBeforeClear = store.activeProject.entities.length
    store.clearCurrentCanvas()
    expect(store.activeProject.entities).toHaveLength(0)
    expect(store.undo()).toBe(true)
    expect(store.activeProject.entities).toHaveLength(countBeforeClear)
  })

  it('records one undo snapshot on group resizeEnd, clamps to enclosed cards, and persists dimensions', () => {
    const store = useSchemaStore()
    const group = store.activeProject.groups[0]
    expect(group).toBeDefined()
    const initialW = group.width
    const initialH = group.height

    store.beginGroupResize(group.id)
    expect(store.resizingGroupId).toBe(group.id)
    const committed = store.commitGroupResize(group.id, {
      x: group.position.x,
      y: group.position.y,
      width: initialW + 120,
      height: initialH + 80,
    })
    expect(store.resizingGroupId).toBeNull()
    expect(committed?.width).toBe(initialW + 120)
    expect(committed?.height).toBe(initialH + 80)

    // Attempting to shrink smaller than enclosed tables clamps safely
    const shrunk = store.updateGroupDimensions(group.id, { width: 100, height: 80 })
    expect(shrunk?.width).toBeGreaterThan(240)
    expect(shrunk?.height).toBeGreaterThan(160)

    store.persistNow()
    const savedWidth = store.activeProject.groups[0].width
    setActivePinia(createPinia())
    const restored = useSchemaStore()
    expect(restored.activeProject.groups[0].width).toBe(savedWidth)

    // Undo reverts numeric shrink and then entire drag resize in one step each
    expect(store.undo()).toBe(true)
    expect(store.activeProject.groups[0].width).toBe(initialW + 120)
    expect(store.undo()).toBe(true)
    expect(store.activeProject.groups[0].width).toBe(initialW)
  })
})
