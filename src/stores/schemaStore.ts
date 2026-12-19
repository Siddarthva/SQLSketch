import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { computeAutoLayout, type LayoutDirection, type LayoutResult } from '@/core/autoLayout'
import { copySelectedSubgraph, pasteSubgraph, type SchemaClipboardPayload } from '@/core/clipboard'
import { parseColumnShorthand } from '@/core/columnShorthand'
import { type ConstraintSummary, validateSchemaConstraints } from '@/core/constraintEngine'
import {
  clampGroupResizeRect,
  computeGroupMinimumBounds,
  estimateEntityBox,
  getGroupRect,
  type Rect,
  reconcileGroupBoundsAndSnap,
} from '@/core/groupGeometry'
import { diffSchemaToMigration, type SchemaDiffResult } from '@/core/schemaDiff'
import { getStarterTemplate, type StarterTemplateId } from '@/core/templates/starterTemplates'
import {
  type AttributeDef,
  type AttributeKind,
  type CandidateKeyDef,
  type Cardinality,
  createSnapshotFromGraph,
  type Dialect,
  type EntityDef,
  type EntityType,
  type GroupDef,
  type IndexDef,
  type NoteDef,
  normalizeAttribute,
  normalizeCardinality,
  normalizeSchemaGraph,
  type Participation,
  type Position,
  type ReferentialAction,
  type RelationshipDef,
  type RelationshipType,
  SCHEMA_VERSION,
  type SchemaChangeEvent,
  type SchemaChangeKind,
  type SchemaGraph,
  type ThemeMode,
  type WorkspaceState,
} from '@/core/types/schema'
import { runViewTransition } from '@/utils/viewTransition'

export const WORKSPACE_STORAGE_KEY = 'sqlsketch.workspace.v2'
const LEGACY_WORKSPACE_STORAGE_KEY = 'forgeer.workspace.v2'
const MAX_HISTORY = 50
const MAX_CHANGE_EVENTS = 120

export type RightTaskbarTab = 'add' | 'inspector' | 'explorer' | 'validation' | 'guide' | 'sql'

export type CanvasToolMode = 'select' | 'ent' | 'went' | 'group' | 'note' | 'del'
export type CanvasInteractionMode = 'move' | 'select' | 'link'
export type AppViewMode = 'studio' | 'tutorial'

export interface UndoToastState {
  id: number
  message: string
  canUndo: boolean
}

export interface ContextMenuRequest {
  targetKind: 'canvas' | 'table' | 'column' | 'edge'
  screenX: number
  screenY: number
  flowPosition: Position
  entityId?: string
  attributeId?: string
  relationshipId?: string
}

interface HistoryBucket {
  undo: SchemaGraph[]
  redo: SchemaGraph[]
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

function cloneGraph(graph: SchemaGraph): SchemaGraph {
  return JSON.parse(JSON.stringify(graph)) as SchemaGraph
}

function createBlankGraph(name: string, dialect: Dialect = 'postgresql'): SchemaGraph {
  return normalizeSchemaGraph({
    schemaVersion: SCHEMA_VERSION,
    id: generateId('proj'),
    name,
    dialect,
    entities: [],
    attributes: [],
    relationships: [],
    groups: [],
    notes: [],
    updatedAt: new Date().toISOString(),
  })
}

function createDefaultWorkspace(): WorkspaceState {
  const ecommerce = getStarterTemplate('ecommerce-orders', 'proj-ecommerce')
  const blog = getStarterTemplate('blog-platform', 'proj-blog')
  const university = getStarterTemplate('university-enrollment', 'proj-university')
  return {
    schemaVersion: SCHEMA_VERSION,
    activeProjectId: ecommerce.id,
    theme: 'dark',
    showConstraintBadges: true,
    snapToGrid: true,
    alwaysShowMinimap: false,
    projects: [ecommerce, blog, university],
  }
}

function isValidWorkspace(candidate: unknown): candidate is WorkspaceState {
  if (!candidate || typeof candidate !== 'object') return false
  const obj = candidate as Partial<WorkspaceState>
  return (
    obj.schemaVersion === SCHEMA_VERSION &&
    Array.isArray(obj.projects) &&
    obj.projects.length > 0 &&
    typeof obj.activeProjectId === 'string' &&
    (obj.theme === 'dark' || obj.theme === 'light')
  )
}

function loadInitialWorkspace(): WorkspaceState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultWorkspace()
  }
  try {
    const raw =
      window.localStorage.getItem(WORKSPACE_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_WORKSPACE_STORAGE_KEY)
    if (!raw) return createDefaultWorkspace()
    const parsed: unknown = JSON.parse(raw)
    if (isValidWorkspace(parsed)) {
      const normalizedProjects = parsed.projects.map((p) => normalizeSchemaGraph(p))
      const hasActive = normalizedProjects.some((p) => p.id === parsed.activeProjectId)
      return {
        ...parsed,
        showConstraintBadges: parsed.showConstraintBadges ?? true,
        snapToGrid: parsed.snapToGrid ?? true,
        alwaysShowMinimap: parsed.alwaysShowMinimap ?? false,
        projects: normalizedProjects,
        activeProjectId: hasActive ? parsed.activeProjectId : normalizedProjects[0].id,
      }
    }
  } catch {
    // Corrupted localStorage falls back cleanly to default starter templates.
  }
  return createDefaultWorkspace()
}

function sidesFromCardinality(cardinality: Cardinality): {
  sourceSide: '1' | 'N' | 'M'
  targetSide: '1' | 'N' | 'M'
} {
  switch (cardinality) {
    case '1:1':
      return { sourceSide: '1', targetSide: '1' }
    case '1:N':
      return { sourceSide: '1', targetSide: 'N' }
    case 'N:1':
      return { sourceSide: 'N', targetSide: '1' }
    case 'M:N':
      return { sourceSide: 'N', targetSide: 'M' }
  }
}

export function normalizeRelationshipId(edgeOrNodeId: string): string {
  if (edgeOrNodeId.endsWith('__src')) return edgeOrNodeId.slice(0, -5)
  if (edgeOrNodeId.endsWith('__tgt')) return edgeOrNodeId.slice(0, -5)
  return edgeOrNodeId
}

export const useSchemaStore = defineStore('schema', () => {
  const initial = loadInitialWorkspace()

  const projects = ref<SchemaGraph[]>(initial.projects)
  const activeProjectId = ref<string>(initial.activeProjectId)
  const theme = ref<ThemeMode>(initial.theme)
  const showConstraintBadges = ref<boolean>(initial.showConstraintBadges ?? true)
  const snapToGrid = ref<boolean>(initial.snapToGrid ?? true)
  const alwaysShowMinimap = ref<boolean>(initial.alwaysShowMinimap ?? false)

  // Studio UI & selection state (non-persisted)
  const selectedNodeIds = ref<string[]>([])
  const selectedEdgeIds = ref<string[]>([])
  const selectedAttributeId = ref<string | null>(null)
  const selectedRelationshipAttrInfo = ref<{ relationshipId: string; attributeId: string } | null>(
    null,
  )
  const focusMode = ref(false)
  const isRightTaskbarOpen = ref(false)
  const rightTaskbarTab = ref<RightTaskbarTab>('add')
  const isCommandPaletteOpen = ref(false)
  const isTemplateGalleryOpen = ref(false)
  const isSqlStudioOpen = ref(false)
  const activeView = ref<AppViewMode>('studio')
  const activeTool = ref<CanvasToolMode>('select')
  const canvasInteractionMode = ref<CanvasInteractionMode>('move')
  const pendingLinkSourceId = ref<string | null>(null)
  const activeEdgePopoverId = ref<string | null>(null)
  const resizingGroupId = ref<string | null>(null)
  const connectionHoverEntityId = ref<string | null>(null)
  const shortcutHintDismissed = ref(false)
  const newlyCreatedEntityId = ref<string | null>(null)
  const renameRequestEntityId = ref<string | null>(null)
  const undoToast = ref<UndoToastState | null>(null)
  const contextMenuRequest = ref<ContextMenuRequest | null>(null)
  let undoToastTimer: ReturnType<typeof setTimeout> | null = null
  let undoToastSeq = 0
  const highlightedEntityId = ref<string | null>(null)
  const highlightedColumnId = ref<string | null>(null)
  const highlightedRelationshipId = ref<string | null>(null)
  const validationFilterEntityId = ref<string | null>(null)
  const clipboardPayload = ref<SchemaClipboardPayload | null>(null)
  const autosaveStatus = ref<'idle' | 'saving' | 'saved' | 'error'>('saved')
  const lastSavedAt = ref<string>(new Date().toISOString())
  const layoutDirection = ref<LayoutDirection>('LR')
  const layoutNonce = ref(0)

  const historyMap = ref<Record<string, HistoryBucket>>({})

  const activeProject = computed<SchemaGraph>(() => {
    return projects.value.find((p) => p.id === activeProjectId.value) ?? projects.value[0]
  })

  const constraintSummary = computed<ConstraintSummary>(() => {
    return validateSchemaConstraints(activeProject.value)
  })

  const schemaDiff = computed<SchemaDiffResult>(() => {
    return diffSchemaToMigration(
      activeProject.value.baselineSnapshot,
      activeProject.value,
      activeProject.value.dialect,
    )
  })

  function ensureHistoryBucket(projectId: string): HistoryBucket {
    if (!historyMap.value[projectId]) {
      historyMap.value[projectId] = { undo: [], redo: [] }
    }
    return historyMap.value[projectId]
  }

  const canUndo = computed(() => {
    return (historyMap.value[activeProject.value.id]?.undo.length ?? 0) > 0
  })

  const canRedo = computed(() => {
    return (historyMap.value[activeProject.value.id]?.redo.length ?? 0) > 0
  })

  const focusEntityId = computed<string | null>(() => {
    if (!focusMode.value) return null
    const project = activeProject.value
    const selectedEntity = selectedNodeIds.value.find((id) =>
      project.entities.some((e) => e.id === id),
    )
    if (selectedEntity) return selectedEntity
    if (selectedAttributeId.value) {
      const attr = project.attributes.find((a) => a.id === selectedAttributeId.value)
      if (attr) return attr.entityId
    }
    return null
  })

  let saveTimer: number | undefined

  function persistNow() {
    if (typeof window === 'undefined' || !window.localStorage) return
    const payload: WorkspaceState = {
      schemaVersion: SCHEMA_VERSION,
      activeProjectId: activeProjectId.value,
      theme: theme.value,
      showConstraintBadges: showConstraintBadges.value,
      snapToGrid: snapToGrid.value,
      alwaysShowMinimap: alwaysShowMinimap.value,
      projects: projects.value,
    }
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload))
      autosaveStatus.value = 'saved'
      lastSavedAt.value = new Date().toISOString()
    } catch {
      autosaveStatus.value = 'error'
    }
  }

  watch(
    [projects, activeProjectId, theme, showConstraintBadges, snapToGrid, alwaysShowMinimap],
    () => {
      autosaveStatus.value = 'saving'
      if (typeof window !== 'undefined') {
        if (saveTimer !== undefined) window.clearTimeout(saveTimer)
        saveTimer = window.setTimeout(() => {
          persistNow()
        }, 180)
      } else {
        persistNow()
      }
    },
    { deep: true },
  )

  function touchActiveProject() {
    const current = activeProject.value
    if (current) {
      current.updatedAt = new Date().toISOString()
    }
  }

  function logChange(kind: SchemaChangeKind, targetId: string, summary: string) {
    const current = activeProject.value
    if (!current) return
    const event: SchemaChangeEvent = {
      id: generateId('chg'),
      timestamp: new Date().toISOString(),
      kind,
      targetId,
      summary,
    }
    const existing = current.changeLog ?? []
    current.changeLog = [...existing.slice(-(MAX_CHANGE_EVENTS - 1)), event]
  }

  function captureBaselineSnapshot() {
    const current = activeProject.value
    if (!current) return
    current.baselineSnapshot = createSnapshotFromGraph(current)
    current.changeLog = []
    touchActiveProject()
  }

  function recordSnapshot() {
    const current = activeProject.value
    if (!current) return
    const bucket = ensureHistoryBucket(current.id)
    bucket.undo = [...bucket.undo.slice(-(MAX_HISTORY - 1)), cloneGraph(current)]
    bucket.redo = []
  }

  function replaceActiveProject(nextGraph: SchemaGraph) {
    projects.value = projects.value.map((p) => (p.id === nextGraph.id ? nextGraph : p))
  }

  function undo(): boolean {
    const current = activeProject.value
    const bucket = ensureHistoryBucket(current.id)
    const previous = bucket.undo.pop()
    if (!previous) return false
    bucket.redo = [...bucket.redo, cloneGraph(current)]
    replaceActiveProject(previous)
    clearSelection()
    return true
  }

  function redo(): boolean {
    const current = activeProject.value
    const bucket = ensureHistoryBucket(current.id)
    const next = bucket.redo.pop()
    if (!next) return false
    bucket.undo = [...bucket.undo, cloneGraph(current)]
    replaceActiveProject(next)
    clearSelection()
    return true
  }

  function showUndoToast(message: string, canUndo = true) {
    undoToastSeq += 1
    undoToast.value = { id: undoToastSeq, message, canUndo }
    if (undoToastTimer) clearTimeout(undoToastTimer)
    undoToastTimer = setTimeout(() => {
      undoToast.value = null
      undoToastTimer = null
    }, 6000)
  }

  function dismissUndoToast() {
    undoToast.value = null
    if (undoToastTimer) {
      clearTimeout(undoToastTimer)
      undoToastTimer = null
    }
  }

  function requestRenameEntity(entityId: string) {
    renameRequestEntityId.value = entityId
  }

  function clearRenameRequest() {
    renameRequestEntityId.value = null
  }

  function openContextMenu(req: ContextMenuRequest) {
    contextMenuRequest.value = req
  }

  function closeContextMenu() {
    contextMenuRequest.value = null
  }

  function openTutorial() {
    runViewTransition(() => {
      activeView.value = 'tutorial'
      isRightTaskbarOpen.value = false
      isCommandPaletteOpen.value = false
      isTemplateGalleryOpen.value = false
      isSqlStudioOpen.value = false
      activeEdgePopoverId.value = null
    })
  }

  function openStudio(templateId?: StarterTemplateId | 'blank') {
    runViewTransition(() => {
      if (templateId) {
        applyTemplateToNewProject(templateId)
      }
      activeView.value = 'studio'
    })
  }

  function clearSelection() {
    selectedNodeIds.value = []
    selectedEdgeIds.value = []
    selectedAttributeId.value = null
    selectedRelationshipAttrInfo.value = null
    activeEdgePopoverId.value = null
    pendingLinkSourceId.value = null
    connectionHoverEntityId.value = null
    highlightedEntityId.value = null
    highlightedColumnId.value = null
    highlightedRelationshipId.value = null
  }

  function setCanvasInteractionMode(mode: CanvasInteractionMode) {
    canvasInteractionMode.value = mode
    pendingLinkSourceId.value = null
    if (mode === 'link') {
      activeEdgePopoverId.value = null
      isRightTaskbarOpen.value = false
    }
  }

  function openEdgePopover(relId: string) {
    const clean = normalizeRelationshipId(relId)
    selectedEdgeIds.value = [clean]
    selectedNodeIds.value = []
    selectedAttributeId.value = null
    selectedRelationshipAttrInfo.value = null
    activeEdgePopoverId.value = clean
  }

  function closeEdgePopover() {
    activeEdgePopoverId.value = null
  }

  function dismissShortcutHint() {
    shortcutHintDismissed.value = true
  }

  function openTaskbarTab(tab: RightTaskbarTab) {
    isRightTaskbarOpen.value = true
    rightTaskbarTab.value = tab
  }

  function openValidationForEntity(entityId: string | null = null) {
    validationFilterEntityId.value = entityId
    openTaskbarTab('validation')
  }

  function setActiveTool(tool: CanvasToolMode) {
    activeTool.value = tool
  }

  function clearNewlyCreatedEntity() {
    newlyCreatedEntityId.value = null
  }

  function flashHighlightTarget(target: {
    entityId?: string | null
    columnId?: string | null
    relationshipId?: string | null
  }) {
    highlightedEntityId.value = target.entityId ?? null
    highlightedColumnId.value = target.columnId ?? null
    highlightedRelationshipId.value = target.relationshipId ?? null
  }

  function flashHighlightEntity(entityId: string) {
    highlightedEntityId.value = entityId
    highlightedColumnId.value = null
    highlightedRelationshipId.value = null
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (highlightedEntityId.value === entityId) {
          highlightedEntityId.value = null
        }
      }, 1800)
    }
  }

  function selectNode(nodeId: string, openInspector = false) {
    selectedNodeIds.value = [nodeId]
    selectedEdgeIds.value = []
    selectedRelationshipAttrInfo.value = null

    const entityAttr = activeProject.value.attributes.find((a) => a.id === nodeId)
    if (entityAttr) {
      selectedAttributeId.value = entityAttr.id
    } else {
      selectedAttributeId.value = null
      for (const rel of activeProject.value.relationships) {
        const rattr = rel.attributes.find((a) => a.id === nodeId)
        if (rattr) {
          selectedRelationshipAttrInfo.value = { relationshipId: rel.id, attributeId: rattr.id }
          break
        }
      }
    }

    if (openInspector) {
      openTaskbarTab('inspector')
    }
  }

  function selectAttribute(attrId: string, openInspector = false) {
    const attr = activeProject.value.attributes.find((a) => a.id === attrId)
    if (attr) {
      selectedAttributeId.value = attrId
      selectedRelationshipAttrInfo.value = null
      selectedNodeIds.value = [attr.entityId]
      selectedEdgeIds.value = []
      if (openInspector) {
        openTaskbarTab('inspector')
      }
      return
    }

    for (const rel of activeProject.value.relationships) {
      const rattr = rel.attributes.find((a) => a.id === attrId)
      if (rattr) {
        selectedAttributeId.value = null
        selectedRelationshipAttrInfo.value = { relationshipId: rel.id, attributeId: rattr.id }
        selectedNodeIds.value = []
        selectedEdgeIds.value = [rel.id]
        if (openInspector) {
          openTaskbarTab('inspector')
        }
        return
      }
    }
  }

  function selectEdge(edgeId: string, openInspector = false) {
    const relId = normalizeRelationshipId(edgeId)
    selectedEdgeIds.value = [edgeId]
    selectedNodeIds.value = []
    selectedAttributeId.value = null
    selectedRelationshipAttrInfo.value = null
    if (openInspector && activeProject.value.relationships.some((r) => r.id === relId)) {
      openTaskbarTab('inspector')
    }
  }

  function setCanvasSelection(nodeIds: string[], edgeIds: string[]) {
    selectedNodeIds.value = nodeIds
    selectedEdgeIds.value = edgeIds
    if (nodeIds.length === 1) {
      const attr = activeProject.value.attributes.find((a) => a.id === nodeIds[0])
      selectedAttributeId.value = attr ? attr.id : null
      if (!attr) {
        let foundRelAttr: { relationshipId: string; attributeId: string } | null = null
        for (const rel of activeProject.value.relationships) {
          if (rel.attributes.some((a) => a.id === nodeIds[0])) {
            foundRelAttr = { relationshipId: rel.id, attributeId: nodeIds[0] }
            break
          }
        }
        selectedRelationshipAttrInfo.value = foundRelAttr
      } else {
        selectedRelationshipAttrInfo.value = null
      }
    } else if (nodeIds.length === 0) {
      selectedAttributeId.value = null
      selectedRelationshipAttrInfo.value = null
    }
  }

  function switchProject(projectId: string) {
    if (projects.value.some((p) => p.id === projectId)) {
      activeProjectId.value = projectId
      clearSelection()
    }
  }

  function createProject(name?: string, templateId?: StarterTemplateId): SchemaGraph {
    const trimmed = name?.trim()
    const newId = generateId('proj')
    const graph = templateId
      ? getStarterTemplate(templateId, newId)
      : createBlankGraph(trimmed || `Untitled Schema ${projects.value.length + 1}`)
    if (trimmed) {
      graph.name = trimmed
    }
    graph.updatedAt = new Date().toISOString()
    graph.baselineSnapshot = createSnapshotFromGraph(graph)
    projects.value = [...projects.value, graph]
    activeProjectId.value = graph.id
    clearSelection()
    return graph
  }

  function renameProject(projectId: string, nextName: string) {
    const trimmed = nextName.trim()
    if (!trimmed) return
    const target = projects.value.find((p) => p.id === projectId)
    if (target) {
      target.name = trimmed
      target.updatedAt = new Date().toISOString()
    }
  }

  function duplicateProject(projectId: string): SchemaGraph | null {
    const source = projects.value.find((p) => p.id === projectId)
    if (!source) return null
    const copy = cloneGraph(source)
    copy.id = generateId('proj')
    copy.name = `${source.name} (Copy)`
    copy.updatedAt = new Date().toISOString()
    copy.baselineSnapshot = createSnapshotFromGraph(copy)
    projects.value = [...projects.value, copy]
    activeProjectId.value = copy.id
    clearSelection()
    return copy
  }

  function deleteProject(projectId: string) {
    delete historyMap.value[projectId]
    if (projects.value.length <= 1) {
      const replacement = createBlankGraph('Untitled Schema 1')
      projects.value = [replacement]
      activeProjectId.value = replacement.id
      clearSelection()
      return
    }
    const remaining = projects.value.filter((p) => p.id !== projectId)
    projects.value = remaining
    if (activeProjectId.value === projectId) {
      activeProjectId.value = remaining[0].id
    }
    clearSelection()
  }

  function uniquifyProjectName(baseName: string): string {
    const trimmed = baseName.trim() || 'Untitled Schema'
    if (!projects.value.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      return trimmed
    }
    let counter = 2
    while (
      projects.value.some((p) => p.name.toLowerCase() === `${trimmed} ${counter}`.toLowerCase())
    ) {
      counter += 1
    }
    return `${trimmed} ${counter}`
  }

  function applyTemplateToNewProject(templateId: StarterTemplateId | 'blank'): SchemaGraph {
    const tpl = getStarterTemplate(templateId, generateId('proj'))
    if (templateId === 'blank-canvas' || templateId === 'blank') {
      tpl.name = uniquifyProjectName('Untitled Schema')
    }
    tpl.updatedAt = new Date().toISOString()
    tpl.baselineSnapshot = createSnapshotFromGraph(tpl)
    projects.value = [...projects.value, tpl]
    activeProjectId.value = tpl.id
    clearSelection()
    isRightTaskbarOpen.value = false
    return tpl
  }

  function clearCurrentCanvas() {
    const current = activeProject.value
    if (
      current.entities.length === 0 &&
      current.attributes.length === 0 &&
      current.relationships.length === 0 &&
      current.groups.length === 0 &&
      current.notes.length === 0
    ) {
      clearSelection()
      isRightTaskbarOpen.value = false
      return
    }
    recordSnapshot()
    current.entities = []
    current.attributes = []
    current.relationships = []
    current.groups = []
    current.notes = []
    clearSelection()
    isRightTaskbarOpen.value = false
    logChange('entity-delete', current.id, 'Cleared current canvas')
    touchActiveProject()
  }

  function importGraphAsNewProject(rawGraph: SchemaGraph): SchemaGraph {
    const normalized = normalizeSchemaGraph({
      ...rawGraph,
      id: generateId('proj'),
      updatedAt: new Date().toISOString(),
    })
    normalized.baselineSnapshot = createSnapshotFromGraph(normalized)
    projects.value = [...projects.value, normalized]
    activeProjectId.value = normalized.id
    clearSelection()
    return normalized
  }

  function setTheme(nextTheme: ThemeMode) {
    theme.value = nextTheme
  }

  function toggleTheme() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
  }

  function toggleSnapToGrid() {
    snapToGrid.value = !snapToGrid.value
  }

  function toggleAlwaysShowMinimap() {
    alwaysShowMinimap.value = !alwaysShowMinimap.value
  }

  function setDialect(nextDialect: Dialect) {
    const current = activeProject.value
    if (current && current.dialect !== nextDialect) {
      recordSnapshot()
      current.dialect = nextDialect
      touchActiveProject()
    }
  }

  function toggleFocusMode() {
    focusMode.value = !focusMode.value
  }

  function uniquifyEntityName(base: string, existing: EntityDef[]): string {
    const taken = new Set(existing.map((e) => e.name.toLowerCase()))
    if (!taken.has(base.toLowerCase())) return base
    let n = 2
    while (taken.has(`${base}_${n}`.toLowerCase())) {
      n += 1
    }
    return `${base}_${n}`
  }

  function addEntity(options?: {
    name?: string
    entityType?: EntityType
    isWeak?: boolean
    position?: Position
    withDefaultId?: boolean
    autoRename?: boolean
  }): EntityDef {
    recordSnapshot()
    const current = activeProject.value
    const idx = current.entities.length + 1
    const entityType: EntityType = options?.entityType ?? (options?.isWeak ? 'weak' : 'strong')
    const isWeak = entityType === 'weak'
    const baseName = options?.name?.trim() || (isWeak ? 'new_weak_entity' : 'new_entity')
    const uniqueName = options?.name?.trim()
      ? options.name.trim()
      : uniquifyEntityName(baseName, current.entities)
    const entity: EntityDef = {
      id: generateId('ent'),
      name: uniqueName,
      entityType,
      isWeak,
      position: options?.position ?? {
        x: 160 + ((idx * 48) % 360),
        y: 120 + ((idx * 36) % 240),
      },
      description: '',
      comment: '',
      secondaryIndexes: [],
      compositeCandidateKeys: [],
      semanticNotes: [],
    }
    current.entities.push(entity)

    if (options?.withDefaultId !== false) {
      current.attributes.push(
        normalizeAttribute(
          {
            id: generateId('attr'),
            entityId: entity.id,
            kind: 'simple',
            name: isWeak ? 'code' : 'id',
            dataType: isWeak ? 'VARCHAR(64)' : 'BIGINT',
            isPrimaryKey: !isWeak,
            isPartialKey: isWeak,
            isUnique: !isWeak,
            isNullable: false,
            isAutoIncrement: !isWeak,
          },
          0,
        ),
      )
    }

    if (options?.autoRename !== false) {
      newlyCreatedEntityId.value = entity.id
    }
    logChange('entity-add', entity.id, `Added ${entityType} table "${entity.name}"`)
    touchActiveProject()
    selectNode(entity.id, false)
    return entity
  }

  function updateEntity(entityId: string, patch: Partial<Omit<EntityDef, 'id'>>) {
    const target = activeProject.value.entities.find((e) => e.id === entityId)
    if (!target) return
    recordSnapshot()
    Object.assign(target, patch)
    if (patch.entityType !== undefined) {
      target.isWeak = patch.entityType === 'weak'
    } else if (patch.isWeak !== undefined) {
      target.entityType = patch.isWeak ? 'weak' : 'strong'
    }
    if (patch.description !== undefined) {
      target.comment = patch.description
    }
    logChange('entity-update', entityId, `Updated entity "${target.name}"`)
    touchActiveProject()
  }

  function duplicateEntity(entityId: string, openInspector = false): EntityDef | null {
    const current = activeProject.value
    const source = current.entities.find((e) => e.id === entityId)
    if (!source) return null
    recordSnapshot()

    const newEntId = generateId('ent')
    const clonedEnt: EntityDef = {
      ...JSON.parse(JSON.stringify(source)),
      id: newEntId,
      name: `${source.name}_copy`,
      position: { x: source.position.x + 60, y: source.position.y + 60 },
      secondaryIndexes: [],
      compositeCandidateKeys: [],
    }
    current.entities.push(clonedEnt)

    const sourceAttrs = current.attributes.filter((a) => a.entityId === entityId)
    const idMap = new Map<string, string>()
    for (const a of sourceAttrs) {
      idMap.set(a.id, generateId('attr'))
    }
    for (const a of sourceAttrs) {
      const oldParent = a.compositeParentId ?? a.parentAttributeId
      const newParent = oldParent ? idMap.get(oldParent) : undefined
      const newAttrId = idMap.get(a.id) ?? generateId('attr')
      current.attributes.push({
        ...JSON.parse(JSON.stringify(a)),
        id: newAttrId,
        entityId: newEntId,
        compositeParentId: newParent,
        parentAttributeId: newParent,
      })
    }

    logChange('entity-add', newEntId, `Duplicated "${source.name}" as "${clonedEnt.name}"`)
    touchActiveProject()
    selectNode(newEntId, openInspector)
    return clonedEnt
  }

  function getEntityDeletionImpact(entityId: string): {
    attributeCount: number
    relationships: RelationshipDef[]
  } {
    const current = activeProject.value
    return {
      attributeCount: current.attributes.filter((a) => a.entityId === entityId).length,
      relationships: current.relationships.filter(
        (r) => r.sourceEntityId === entityId || r.targetEntityId === entityId,
      ),
    }
  }

  function addColumnFromShorthand(entityId: string, raw: string): AttributeDef | null {
    const parsed = parseColumnShorthand(raw)
    if (!parsed) return null
    const entity = activeProject.value.entities.find((e) => e.id === entityId)
    if (!entity) return null
    recordSnapshot()
    const existing = activeProject.value.attributes.filter((a) => a.entityId === entityId)
    const maxOrder = existing.reduce((acc, item) => Math.max(acc, item.order), -1)
    const attr = normalizeAttribute(
      {
        id: generateId('attr'),
        entityId,
        kind: 'simple',
        name: parsed.name,
        dataType: parsed.dataType,
        isPrimaryKey: parsed.isPrimaryKey,
        isUnique: parsed.isUnique,
        isNullable: parsed.isNullable,
        isAutoIncrement: parsed.isAutoIncrement,
      },
      maxOrder + 1,
    )
    activeProject.value.attributes.push(attr)
    if (parsed.isIndexed) {
      entity.secondaryIndexes = [
        ...(entity.secondaryIndexes ?? []),
        {
          id: generateId('idx'),
          name: `idx_${entity.name}_${attr.name}`,
          columnIds: [attr.id],
          isUnique: parsed.isUnique,
        },
      ]
    }
    logChange('attribute-add', attr.id, `Added column ${entity.name}.${attr.name}`)
    touchActiveProject()
    return attr
  }

  function duplicateAttribute(attrId: string): AttributeDef | null {
    const source = activeProject.value.attributes.find((a) => a.id === attrId)
    if (!source) return null
    recordSnapshot()
    const siblings = activeProject.value.attributes.filter((a) => a.entityId === source.entityId)
    const clone = normalizeAttribute(
      {
        ...JSON.parse(JSON.stringify(source)),
        id: generateId('attr'),
        name: `${source.name}_copy`,
        isPrimaryKey: false,
        isAutoIncrement: false,
        isUnique: false,
      },
      source.order + 1,
    )
    for (const s of siblings) {
      if (s.order > source.order) s.order += 1
    }
    activeProject.value.attributes.push(clone)
    logChange('attribute-add', clone.id, `Duplicated column "${source.name}"`)
    touchActiveProject()
    return clone
  }

  function toggleAttributeIndex(entityId: string, attrId: string) {
    const entity = activeProject.value.entities.find((e) => e.id === entityId)
    const attr = activeProject.value.attributes.find((a) => a.id === attrId)
    if (!entity || !attr) return
    recordSnapshot()
    const existing = (entity.secondaryIndexes ?? []).find(
      (idx) => idx.columnIds.length === 1 && idx.columnIds[0] === attrId,
    )
    if (existing) {
      entity.secondaryIndexes = entity.secondaryIndexes.filter((idx) => idx.id !== existing.id)
    } else {
      entity.secondaryIndexes = [
        ...(entity.secondaryIndexes ?? []),
        {
          id: generateId('idx'),
          name: `idx_${entity.name}_${attr.name}`,
          columnIds: [attr.id],
          isUnique: attr.isUnique,
        },
      ]
    }
    touchActiveProject()
  }

  function addAttribute(
    entityId: string,
    options?: Partial<Omit<AttributeDef, 'id' | 'entityId'>>,
  ): AttributeDef | null {
    const entity = activeProject.value.entities.find((e) => e.id === entityId)
    if (!entity) return null
    recordSnapshot()
    const existing = activeProject.value.attributes.filter((a) => a.entityId === entityId)
    const maxOrder = existing.reduce((acc, item) => Math.max(acc, item.order), -1)
    const kind: AttributeKind =
      options?.kind ??
      (options?.isMultiValued ? 'multivalued' : options?.isDerived ? 'derived' : 'simple')
    const compositeParentId = options?.compositeParentId ?? options?.parentAttributeId

    const attr = normalizeAttribute(
      {
        id: generateId('attr'),
        entityId,
        kind,
        compositeParentId,
        name: options?.name?.trim() || `column_${existing.length + 1}`,
        dataType: options?.dataType || 'VARCHAR(120)',
        isPrimaryKey: options?.isPrimaryKey ?? false,
        isPartialKey: options?.isPartialKey ?? false,
        isCandidateKey: options?.isCandidateKey ?? false,
        isForeignKey: options?.isForeignKey ?? false,
        isUnique: options?.isUnique ?? false,
        isNullable: options?.isNullable ?? true,
        isAutoIncrement: options?.isAutoIncrement ?? false,
        isMultiValued: kind === 'multivalued' || Boolean(options?.isMultiValued),
        isDerived: kind === 'derived' || Boolean(options?.isDerived),
        defaultValue: options?.defaultValue,
        checkConstraint: options?.checkConstraint,
        allowedValues: options?.allowedValues,
        derivedExpression: options?.derivedExpression,
        comment: options?.comment,
      },
      options?.order ?? maxOrder + 1,
    )

    activeProject.value.attributes.push(attr)

    // If creating a composite attribute with no children yet, add two starter sub-attributes
    if (kind === 'composite' && !compositeParentId) {
      activeProject.value.attributes.push(
        normalizeAttribute(
          {
            id: generateId('attr'),
            entityId,
            kind: 'simple',
            compositeParentId: attr.id,
            name: 'part_1',
            dataType: 'VARCHAR(80)',
            isNullable: false,
          },
          attr.order + 1,
        ),
        normalizeAttribute(
          {
            id: generateId('attr'),
            entityId,
            kind: 'simple',
            compositeParentId: attr.id,
            name: 'part_2',
            dataType: 'VARCHAR(80)',
            isNullable: false,
          },
          attr.order + 2,
        ),
      )
    }

    logChange('attribute-add', attr.id, `Added attribute ${entity.name}.${attr.name}`)
    touchActiveProject()
    selectAttribute(attr.id, true)
    return attr
  }

  function updateAttribute(attrId: string, patch: Partial<Omit<AttributeDef, 'id'>>) {
    const attr = activeProject.value.attributes.find((a) => a.id === attrId)
    if (!attr) return
    recordSnapshot()
    Object.assign(attr, patch)

    if (patch.kind !== undefined) {
      attr.isMultiValued = patch.kind === 'multivalued'
      attr.isDerived = patch.kind === 'derived'
      attr.isSingleValued = !attr.isMultiValued
    } else if (patch.isMultiValued !== undefined) {
      attr.kind = patch.isMultiValued ? 'multivalued' : attr.isDerived ? 'derived' : 'simple'
      attr.isSingleValued = !patch.isMultiValued
    } else if (patch.isDerived !== undefined) {
      attr.kind = patch.isDerived ? 'derived' : attr.isMultiValued ? 'multivalued' : 'simple'
    } else if (patch.isSingleValued !== undefined) {
      attr.isMultiValued = !patch.isSingleValued
      attr.kind = attr.isMultiValued ? 'multivalued' : attr.isDerived ? 'derived' : 'simple'
    }

    if (patch.compositeParentId !== undefined) {
      attr.parentAttributeId = patch.compositeParentId
    } else if (patch.parentAttributeId !== undefined) {
      attr.compositeParentId = patch.parentAttributeId
    }

    // Entity Integrity lock: PK cannot be nullable
    if (attr.isPrimaryKey) {
      attr.isNullable = false
      attr.isUnique = true
    }

    logChange('attribute-update', attr.id, `Updated attribute "${attr.name}"`)
    touchActiveProject()
  }

  function reorderAttribute(attrId: string, direction: 'up' | 'down') {
    const attr = activeProject.value.attributes.find((a) => a.id === attrId)
    if (!attr) return
    const siblings = activeProject.value.attributes
      .filter((a) => a.entityId === attr.entityId)
      .sort((a, b) => a.order - b.order)
    const idx = siblings.findIndex((s) => s.id === attrId)
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) return

    recordSnapshot()
    const temp = siblings[idx].order
    siblings[idx].order = siblings[swapIdx].order
    siblings[swapIdx].order = temp
    if (siblings[idx].order === siblings[swapIdx].order) {
      siblings.forEach((item, i) => {
        item.order = i
      })
    }
    touchActiveProject()
  }

  function reorderAttributeToIndex(entityId: string, attrId: string, targetIndex: number) {
    const siblings = activeProject.value.attributes
      .filter((a) => a.entityId === entityId)
      .sort((a, b) => a.order - b.order)
    const fromIdx = siblings.findIndex((s) => s.id === attrId)
    if (
      fromIdx === -1 ||
      targetIndex < 0 ||
      targetIndex >= siblings.length ||
      fromIdx === targetIndex
    ) {
      return
    }
    recordSnapshot()
    const [moved] = siblings.splice(fromIdx, 1)
    siblings.splice(targetIndex, 0, moved)
    siblings.forEach((item, i) => {
      item.order = i
    })
    touchActiveProject()
  }

  function moveAttributeToEntity(attrId: string, targetEntityId: string) {
    const current = activeProject.value
    const attr = current.attributes.find((a) => a.id === attrId)
    if (!attr || attr.entityId === targetEntityId) return
    const targetEntity = current.entities.find((e) => e.id === targetEntityId)
    if (!targetEntity) return

    recordSnapshot()
    const targetOrder =
      current.attributes
        .filter((a) => a.entityId === targetEntityId)
        .reduce((acc, item) => Math.max(acc, item.order), -1) + 1

    attr.entityId = targetEntityId
    attr.compositeParentId = undefined
    attr.parentAttributeId = undefined
    attr.order = targetOrder

    for (const child of current.attributes) {
      if ((child.compositeParentId ?? child.parentAttributeId) === attr.id) {
        child.entityId = targetEntityId
      }
    }

    logChange('attribute-move', attr.id, `Moved attribute "${attr.name}" to "${targetEntity.name}"`)
    touchActiveProject()
    selectAttribute(attr.id, true)
  }

  function deleteAttribute(attrId: string) {
    const current = activeProject.value
    const target = current.attributes.find((a) => a.id === attrId)
    if (!target) return
    recordSnapshot()
    const toRemove = new Set<string>([attrId])
    let added = true
    while (added) {
      added = false
      for (const a of current.attributes) {
        const pid = a.compositeParentId ?? a.parentAttributeId
        if (pid && toRemove.has(pid) && !toRemove.has(a.id)) {
          toRemove.add(a.id)
          added = true
        }
      }
    }
    current.attributes = current.attributes.filter((a) => !toRemove.has(a.id))
    for (const ent of current.entities) {
      ent.secondaryIndexes = ent.secondaryIndexes
        .map((idx) => ({ ...idx, columnIds: idx.columnIds.filter((c) => !toRemove.has(c)) }))
        .filter((idx) => idx.columnIds.length > 0)
      ent.compositeCandidateKeys = ent.compositeCandidateKeys
        .map((ck) => ({ ...ck, columnIds: ck.columnIds.filter((c) => !toRemove.has(c)) }))
        .filter((ck) => ck.columnIds.length > 0)
    }

    if (selectedAttributeId.value && toRemove.has(selectedAttributeId.value)) {
      selectedAttributeId.value = null
    }
    selectedNodeIds.value = selectedNodeIds.value.filter((id) => !toRemove.has(id))
    logChange('attribute-delete', attrId, `Deleted attribute "${target.name}"`)
    touchActiveProject()
  }

  function addCompositeCandidateKey(entityId: string, name: string, columnIds: string[]) {
    const ent = activeProject.value.entities.find((e) => e.id === entityId)
    if (!ent || columnIds.length === 0) return
    recordSnapshot()
    const ck: CandidateKeyDef = {
      id: generateId('ck'),
      name: name.trim() || `uq_${ent.name}_${columnIds.length}`,
      columnIds: [...columnIds],
    }
    ent.compositeCandidateKeys = [...ent.compositeCandidateKeys, ck]
    logChange('key-update', ck.id, `Added candidate key "${ck.name}" on "${ent.name}"`)
    touchActiveProject()
  }

  function removeCompositeCandidateKey(entityId: string, keyId: string) {
    const ent = activeProject.value.entities.find((e) => e.id === entityId)
    if (!ent) return
    recordSnapshot()
    ent.compositeCandidateKeys = ent.compositeCandidateKeys.filter((k) => k.id !== keyId)
    logChange('key-update', keyId, `Removed candidate key on "${ent.name}"`)
    touchActiveProject()
  }

  function promoteCandidateKeyToPrimary(entityId: string, columnIds: string[]) {
    const ent = activeProject.value.entities.find((e) => e.id === entityId)
    if (!ent || columnIds.length === 0) return
    recordSnapshot()
    const promoteSet = new Set(columnIds)
    for (const attr of activeProject.value.attributes) {
      if (attr.entityId !== entityId) continue
      if (promoteSet.has(attr.id)) {
        attr.isPrimaryKey = true
        attr.isPartialKey = false
        attr.isNullable = false
        attr.isUnique = true
        attr.isCandidateKey = false
      } else if (attr.isPrimaryKey) {
        attr.isPrimaryKey = false
        attr.isCandidateKey = true
        attr.isUnique = true
      }
    }
    logChange('key-update', entityId, `Promoted candidate key to Primary Key on "${ent.name}"`)
    touchActiveProject()
  }

  function addSecondaryIndex(
    entityId: string,
    options: { name?: string; columnIds: string[]; isUnique?: boolean; method?: 'BTREE' | 'HASH' },
  ) {
    const ent = activeProject.value.entities.find((e) => e.id === entityId)
    if (!ent || options.columnIds.length === 0) return
    recordSnapshot()
    const idx: IndexDef = {
      id: generateId('idx'),
      name: options.name?.trim() || `idx_${ent.name}_${ent.secondaryIndexes.length + 1}`,
      columnIds: [...options.columnIds],
      isUnique: Boolean(options.isUnique),
      method: options.method ?? 'BTREE',
    }
    ent.secondaryIndexes = [...ent.secondaryIndexes, idx]
    logChange('index-update', idx.id, `Added secondary index "${idx.name}" on "${ent.name}"`)
    touchActiveProject()
  }

  function removeSecondaryIndex(entityId: string, indexId: string) {
    const ent = activeProject.value.entities.find((e) => e.id === entityId)
    if (!ent) return
    recordSnapshot()
    ent.secondaryIndexes = ent.secondaryIndexes.filter((i) => i.id !== indexId)
    logChange('index-update', indexId, `Removed secondary index on "${ent.name}"`)
    touchActiveProject()
  }

  function addRelationship(options: {
    sourceEntityId: string
    targetEntityId: string
    cardinality?: Cardinality
    cardinalityConfirmed?: boolean
    fkColumnName?: string
    relationshipType?: RelationshipType
    sourceParticipation?: Participation
    targetParticipation?: Participation
    name?: string
    onDelete?: ReferentialAction
    onUpdate?: ReferentialAction
    openInspector?: boolean
  }): RelationshipDef | null {
    const current = activeProject.value
    const sourceEnt = current.entities.find((e) => e.id === options.sourceEntityId)
    const targetEnt = current.entities.find((e) => e.id === options.targetEntityId)
    if (!sourceEnt || !targetEnt) return null

    recordSnapshot()
    const cardinality = normalizeCardinality(options.cardinality ?? '1:N')
    const cardinalityConfirmed = options.cardinalityConfirmed ?? options.cardinality !== undefined
    const { sourceSide, targetSide } = sidesFromCardinality(cardinality)
    const isRecursive = sourceEnt.id === targetEnt.id
    const relType: RelationshipType =
      options.relationshipType ?? (targetEnt.isWeak ? 'weak' : 'strong')
    const srcPart: Participation = options.sourceParticipation ?? 'partial'
    const tgtPart: Participation =
      options.targetParticipation ?? (relType === 'weak' ? 'total' : 'partial')

    const rel: RelationshipDef = {
      id: generateId('rel'),
      name: options.name?.trim() || (relType === 'weak' ? 'identifies' : 'references'),
      relationshipType: relType,
      sourceEntityId: sourceEnt.id,
      targetEntityId: targetEnt.id,
      isRecursive,
      cardinality,
      cardinalityConfirmed,
      fkColumnName: options.fkColumnName?.trim() || undefined,
      sourceParticipation: srcPart,
      targetParticipation: tgtPart,
      sourceRoleLabel: isRecursive ? 'parent' : undefined,
      targetRoleLabel: isRecursive ? 'child' : undefined,
      source: {
        entityId: sourceEnt.id,
        cardinalitySide: sourceSide,
        isOptional: srcPart === 'partial',
        roleLabel: isRecursive ? 'parent' : undefined,
      },
      target: {
        entityId: targetEnt.id,
        cardinalitySide: targetSide,
        isOptional: tgtPart === 'partial',
        roleLabel: isRecursive ? 'child' : undefined,
      },
      onDelete: options.onDelete ?? (relType === 'weak' ? 'CASCADE' : 'RESTRICT'),
      onUpdate: options.onUpdate ?? 'CASCADE',
      attributes: [],
      semanticNotes: [],
      position: isRecursive
        ? { x: sourceEnt.position.x + 210, y: sourceEnt.position.y + 40 }
        : {
            x: Math.round((sourceEnt.position.x + targetEnt.position.x) / 2),
            y: Math.round((sourceEnt.position.y + targetEnt.position.y) / 2),
          },
    }
    current.relationships.push(rel)
    logChange(
      'relationship-add',
      rel.id,
      `Added ${relType} relationship "${rel.name}" (${sourceEnt.name} ${cardinality} ${targetEnt.name})`,
    )
    touchActiveProject()
    selectEdge(rel.id, options.openInspector ?? false)
    return rel
  }

  function flipRelationshipDirection(relId: string) {
    const normalizedId = normalizeRelationshipId(relId)
    const rel = activeProject.value.relationships.find((r) => r.id === normalizedId)
    if (!rel) return
    recordSnapshot()
    const prevSrcId = rel.sourceEntityId
    const prevTgtId = rel.targetEntityId
    const prevSrcPart = rel.sourceParticipation
    const prevTgtPart = rel.targetParticipation
    const prevSrcRole = rel.sourceRoleLabel
    const prevTgtRole = rel.targetRoleLabel
    const prevCard = rel.cardinality
    const nextCard: Cardinality = prevCard === '1:N' ? 'N:1' : prevCard === 'N:1' ? '1:N' : prevCard

    rel.sourceEntityId = prevTgtId
    rel.targetEntityId = prevSrcId
    rel.sourceParticipation = prevTgtPart
    rel.targetParticipation = prevSrcPart
    rel.sourceRoleLabel = prevTgtRole
    rel.targetRoleLabel = prevSrcRole
    rel.cardinality = nextCard
    const { sourceSide, targetSide } = sidesFromCardinality(nextCard)
    rel.source = {
      entityId: prevTgtId,
      cardinalitySide: sourceSide,
      isOptional: prevTgtPart === 'partial',
      roleLabel: prevTgtRole,
    }
    rel.target = {
      entityId: prevSrcId,
      cardinalitySide: targetSide,
      isOptional: prevSrcPart === 'partial',
      roleLabel: prevSrcRole,
    }
    logChange('relationship-update', rel.id, `Flipped direction of "${rel.name}"`)
    touchActiveProject()
  }

  function confirmRelationshipCardinality(relId: string, cardinality?: Cardinality) {
    const normalizedId = normalizeRelationshipId(relId)
    const rel = activeProject.value.relationships.find((r) => r.id === normalizedId)
    if (!rel) return
    recordSnapshot()
    if (cardinality) {
      const card = normalizeCardinality(cardinality)
      rel.cardinality = card
      const { sourceSide, targetSide } = sidesFromCardinality(card)
      rel.source.cardinalitySide = sourceSide
      rel.target.cardinalitySide = targetSide
    }
    rel.cardinalityConfirmed = true
    touchActiveProject()
  }

  function updateRelationship(
    relId: string,
    patch: Partial<Omit<RelationshipDef, 'id' | 'source' | 'target'>> & {
      source?: Partial<RelationshipDef['source']>
      target?: Partial<RelationshipDef['target']>
    },
  ) {
    const normalizedId = normalizeRelationshipId(relId)
    const rel = activeProject.value.relationships.find((r) => r.id === normalizedId)
    if (!rel) return
    recordSnapshot()

    if (patch.cardinality) {
      const card = normalizeCardinality(patch.cardinality)
      rel.cardinality = card
      rel.cardinalityConfirmed = true
      const { sourceSide, targetSide } = sidesFromCardinality(card)
      rel.source.cardinalitySide = sourceSide
      rel.target.cardinalitySide = targetSide
    }
    if (patch.cardinalityConfirmed !== undefined) {
      rel.cardinalityConfirmed = patch.cardinalityConfirmed
    }
    if (patch.fkColumnName !== undefined) {
      rel.fkColumnName = patch.fkColumnName.trim() || undefined
    }
    if (patch.relationshipType !== undefined) rel.relationshipType = patch.relationshipType
    if (patch.name !== undefined) rel.name = patch.name
    if (patch.onDelete !== undefined) rel.onDelete = patch.onDelete
    if (patch.onUpdate !== undefined) rel.onUpdate = patch.onUpdate
    if (patch.junctionTableName !== undefined) rel.junctionTableName = patch.junctionTableName
    if (patch.comment !== undefined) rel.comment = patch.comment
    if (patch.position !== undefined) rel.position = patch.position
    if (patch.semanticNotes !== undefined) rel.semanticNotes = patch.semanticNotes
    if (patch.sourceEntityId !== undefined) {
      rel.sourceEntityId = patch.sourceEntityId
      rel.source.entityId = patch.sourceEntityId
    }
    if (patch.targetEntityId !== undefined) {
      rel.targetEntityId = patch.targetEntityId
      rel.target.entityId = patch.targetEntityId
    }
    rel.isRecursive = rel.sourceEntityId === rel.targetEntityId

    if (patch.sourceParticipation !== undefined) {
      rel.sourceParticipation = patch.sourceParticipation
      rel.source.isOptional = patch.sourceParticipation === 'partial'
    }
    if (patch.targetParticipation !== undefined) {
      rel.targetParticipation = patch.targetParticipation
      rel.target.isOptional = patch.targetParticipation === 'partial'
    }
    if (patch.sourceRoleLabel !== undefined) {
      rel.sourceRoleLabel = patch.sourceRoleLabel
      rel.source.roleLabel = patch.sourceRoleLabel
    }
    if (patch.targetRoleLabel !== undefined) {
      rel.targetRoleLabel = patch.targetRoleLabel
      rel.target.roleLabel = patch.targetRoleLabel
    }
    if (patch.source) {
      Object.assign(rel.source, patch.source)
      rel.sourceParticipation = rel.source.isOptional ? 'partial' : 'total'
    }
    if (patch.target) {
      Object.assign(rel.target, patch.target)
      rel.targetParticipation = rel.target.isOptional ? 'partial' : 'total'
    }

    logChange('relationship-update', rel.id, `Updated relationship "${rel.name}"`)
    touchActiveProject()
  }

  function addRelationshipAttribute(relId: string, attr?: Partial<Omit<AttributeDef, 'id'>>) {
    const normalizedId = normalizeRelationshipId(relId)
    const rel = activeProject.value.relationships.find((r) => r.id === normalizedId)
    if (!rel) return
    recordSnapshot()
    const created = normalizeAttribute(
      {
        id: generateId('rattr'),
        entityId: rel.id,
        kind: 'simple',
        name: attr?.name?.trim() || `meta_${rel.attributes.length + 1}`,
        dataType: attr?.dataType || 'DATETIME',
        isNullable: attr?.isNullable ?? false,
        defaultValue: attr?.defaultValue,
      },
      rel.attributes.length,
    )
    rel.attributes.push(created)
    logChange('attribute-add', created.id, `Added attribute "${created.name}" to "${rel.name}"`)
    touchActiveProject()
  }

  function updateRelationshipAttribute(
    relId: string,
    attrId: string,
    patch: Partial<Omit<AttributeDef, 'id'>>,
  ) {
    const normalizedId = normalizeRelationshipId(relId)
    const rel = activeProject.value.relationships.find((r) => r.id === normalizedId)
    const target = rel?.attributes.find((a) => a.id === attrId)
    if (!rel || !target) return
    recordSnapshot()
    Object.assign(target, patch)
    touchActiveProject()
  }

  function removeRelationshipAttribute(relId: string, attrId: string) {
    const normalizedId = normalizeRelationshipId(relId)
    const rel = activeProject.value.relationships.find((r) => r.id === normalizedId)
    if (!rel) return
    recordSnapshot()
    rel.attributes = rel.attributes.filter((a) => a.id !== attrId)
    if (selectedRelationshipAttrInfo.value?.attributeId === attrId) {
      selectedRelationshipAttrInfo.value = null
    }
    logChange('attribute-delete', attrId, `Removed attribute from "${rel.name}"`)
    touchActiveProject()
  }

  function addGroup(options?: { name?: string; color?: string; position?: Position }): GroupDef {
    recordSnapshot()
    const current = activeProject.value
    const group: GroupDef = {
      id: generateId('grp'),
      name: options?.name?.trim() || `Domain ${current.groups.length + 1}`,
      color: options?.color || '#38BDF8',
      position: options?.position ?? { x: 80, y: 80 },
      width: 440,
      height: 300,
    }
    current.groups.push(group)
    touchActiveProject()
    selectNode(group.id, true)
    return group
  }

  const pendingGroupResizeSnapshots = new Map<string, SchemaGraph>()

  function updateGroup(groupId: string, patch: Partial<Omit<GroupDef, 'id'>>) {
    const group = activeProject.value.groups.find((g) => g.id === groupId)
    if (!group) return
    recordSnapshot()
    Object.assign(group, patch)
    touchActiveProject()
  }

  function beginGroupResize(groupId: string) {
    const current = activeProject.value
    if (!current.groups.some((g) => g.id === groupId)) return
    resizingGroupId.value = groupId
    pendingGroupResizeSnapshots.set(groupId, cloneGraph(current))
  }

  function commitGroupResize(groupId: string, nextRect: Rect): Rect | null {
    const current = activeProject.value
    const group = current.groups.find((g) => g.id === groupId)
    resizingGroupId.value = null
    if (!group) {
      pendingGroupResizeSnapshots.delete(groupId)
      return null
    }
    const minBounds = computeGroupMinimumBounds(groupId, current.entities, current.attributes)
    const clamped = clampGroupResizeRect(nextRect, minBounds.enclosedRect)
    const preSnapshot = pendingGroupResizeSnapshots.get(groupId)
    pendingGroupResizeSnapshots.delete(groupId)

    const didChange =
      group.position.x !== clamped.x ||
      group.position.y !== clamped.y ||
      group.width !== clamped.width ||
      group.height !== clamped.height

    if (!didChange) {
      touchActiveProject()
      return clamped
    }

    const bucket = ensureHistoryBucket(current.id)
    bucket.undo = [...bucket.undo.slice(-(MAX_HISTORY - 1)), preSnapshot ?? cloneGraph(current)]
    bucket.redo = []
    group.position = { x: clamped.x, y: clamped.y }
    group.width = clamped.width
    group.height = clamped.height
    touchActiveProject()
    return clamped
  }

  function updateGroupDimensions(
    groupId: string,
    patch: { width?: number; height?: number },
  ): Rect | null {
    const current = activeProject.value
    const group = current.groups.find((g) => g.id === groupId)
    if (!group) return null
    const minBounds = computeGroupMinimumBounds(groupId, current.entities, current.attributes)
    const clamped = clampGroupResizeRect(
      {
        x: group.position.x,
        y: group.position.y,
        width: patch.width ?? group.width,
        height: patch.height ?? group.height,
      },
      minBounds.enclosedRect,
    )
    recordSnapshot()
    group.position = { x: clamped.x, y: clamped.y }
    group.width = clamped.width
    group.height = clamped.height
    touchActiveProject()
    return clamped
  }

  function addNote(options?: { content?: string; position?: Position }): NoteDef {
    recordSnapshot()
    const current = activeProject.value
    const note: NoteDef = {
      id: generateId('note'),
      content: options?.content?.trim() || 'Architecture note...',
      position: options?.position ?? { x: 220, y: 220 },
      width: 240,
      height: 96,
    }
    current.notes.push(note)
    touchActiveProject()
    selectNode(note.id, true)
    return note
  }

  function updateNote(noteId: string, patch: Partial<Omit<NoteDef, 'id'>>) {
    const note = activeProject.value.notes.find((n) => n.id === noteId)
    if (!note) return
    recordSnapshot()
    Object.assign(note, patch)
    touchActiveProject()
  }

  function updateNodePositions(positions: Record<string, Position>) {
    const entries = Object.entries(positions)
    if (entries.length === 0) return
    const current = activeProject.value
    let changed = false

    for (const [id, pos] of entries) {
      const entity = current.entities.find((e) => e.id === id)
      if (entity && (entity.position.x !== pos.x || entity.position.y !== pos.y)) {
        if (!changed) {
          recordSnapshot()
          changed = true
        }
        entity.position = { x: Math.round(pos.x), y: Math.round(pos.y) }
        continue
      }
      const rel = current.relationships.find((r) => r.id === id)
      if (rel && (rel.position.x !== pos.x || rel.position.y !== pos.y)) {
        if (!changed) {
          recordSnapshot()
          changed = true
        }
        rel.position = { x: Math.round(pos.x), y: Math.round(pos.y) }
        continue
      }
      const group = current.groups.find((g) => g.id === id)
      if (group && (group.position.x !== pos.x || group.position.y !== pos.y)) {
        if (!changed) {
          recordSnapshot()
          changed = true
        }
        group.position = { x: Math.round(pos.x), y: Math.round(pos.y) }
        continue
      }
      const note = current.notes.find((n) => n.id === id)
      if (note && (note.position.x !== pos.x || note.position.y !== pos.y)) {
        if (!changed) {
          recordSnapshot()
          changed = true
        }
        note.position = { x: Math.round(pos.x), y: Math.round(pos.y) }
      }
    }

    if (changed) {
      touchActiveProject()
    }
  }

  function reconcileEntityDrag(entityId: string, finalPos: Position) {
    const current = activeProject.value
    const entity = current.entities.find((e) => e.id === entityId)
    if (!entity || current.groups.length === 0) return

    const attrsCount = current.attributes.filter((a) => a.entityId === entity.id).length
    const entRect = estimateEntityBox({ ...entity, position: finalPos }, attrsCount)
    const membersMap = new Map<string, ReturnType<typeof estimateEntityBox>[]>()

    for (const g of current.groups) {
      membersMap.set(g.id, [])
    }
    for (const other of current.entities) {
      if (other.id === entity.id || !other.groupId) continue
      const c = current.attributes.filter((a) => a.entityId === other.id).length
      const list = membersMap.get(other.groupId)
      if (list) list.push(estimateEntityBox(other, c))
    }

    const res = reconcileGroupBoundsAndSnap(entRect, entity.groupId, current.groups, membersMap)
    const posChanged =
      entity.position.x !== res.entityPosition.x || entity.position.y !== res.entityPosition.y
    const grpChanged = entity.groupId !== res.groupId || Boolean(res.updatedGroup)

    if (!posChanged && !grpChanged) return
    recordSnapshot()
    entity.position = { ...res.entityPosition }
    entity.groupId = res.groupId
    if (res.updatedGroup) {
      const targetGroup = current.groups.find((g) => g.id === res.updatedGroup?.id)
      if (targetGroup) {
        const gBox = getGroupRect(targetGroup)
        if (
          gBox.x !== res.updatedGroup.position.x ||
          gBox.y !== res.updatedGroup.position.y ||
          gBox.width !== res.updatedGroup.width ||
          gBox.height !== res.updatedGroup.height
        ) {
          targetGroup.position = { ...res.updatedGroup.position }
          targetGroup.width = res.updatedGroup.width
          targetGroup.height = res.updatedGroup.height
        }
      }
    }
    touchActiveProject()
  }

  function copySelection(): boolean {
    const entityIds = selectedNodeIds.value.filter((id) =>
      activeProject.value.entities.some((e) => e.id === id),
    )
    const copied = copySelectedSubgraph(activeProject.value, entityIds)
    if (!copied) return false
    clipboardPayload.value = copied
    return true
  }

  function pasteClipboard(offset = 40): string[] {
    if (!clipboardPayload.value) return []
    const current = activeProject.value
    recordSnapshot()
    const result = pasteSubgraph(clipboardPayload.value, current, offset, generateId)
    current.entities.push(...result.entities)
    current.attributes.push(...result.attributes)
    current.relationships.push(...result.relationships)
    // Shift clipboard baseline so consecutive pastes cascade cleanly
    clipboardPayload.value = copySelectedSubgraph(current, result.newEntityIds)
    setCanvasSelection(result.newEntityIds, [])
    touchActiveProject()
    return result.newEntityIds
  }

  function duplicateSelection(): string[] {
    if (!copySelection()) return []
    return pasteClipboard(40)
  }

  function deleteSelection(
    nodeIds: string[] = selectedNodeIds.value,
    edgeIds: string[] = selectedEdgeIds.value,
  ) {
    const current = activeProject.value
    const nodeSet = new Set(nodeIds)
    const relIdSet = new Set<string>(edgeIds.map(normalizeRelationshipId))

    for (const id of nodeSet) {
      if (current.relationships.some((r) => r.id === id)) {
        relIdSet.add(id)
      }
    }

    const removedEntities = new Set(
      current.entities.filter((e) => nodeSet.has(e.id)).map((e) => e.id),
    )

    const removedAttributes = new Set(
      current.attributes
        .filter((a) => nodeSet.has(a.id) || removedEntities.has(a.entityId))
        .map((a) => a.id),
    )
    let added = true
    while (added) {
      added = false
      for (const a of current.attributes) {
        const pid = a.compositeParentId ?? a.parentAttributeId
        if (pid && removedAttributes.has(pid) && !removedAttributes.has(a.id)) {
          removedAttributes.add(a.id)
          added = true
        }
      }
    }

    const removedRels = new Set(
      current.relationships
        .filter(
          (r) =>
            relIdSet.has(r.id) ||
            removedEntities.has(r.sourceEntityId) ||
            removedEntities.has(r.targetEntityId),
        )
        .map((r) => r.id),
    )

    // Also allow deleting relationship-attached attributes individually
    let removedRelAttrs = false
    for (const rel of current.relationships) {
      if (!removedRels.has(rel.id) && rel.attributes.some((a) => nodeSet.has(a.id))) {
        removedRelAttrs = true
      }
    }

    const removedGroups = new Set(current.groups.filter((g) => nodeSet.has(g.id)).map((g) => g.id))
    const removedNotes = new Set(current.notes.filter((n) => nodeSet.has(n.id)).map((n) => n.id))

    if (
      removedEntities.size === 0 &&
      removedAttributes.size === 0 &&
      removedRels.size === 0 &&
      !removedRelAttrs &&
      removedGroups.size === 0 &&
      removedNotes.size === 0
    ) {
      return
    }

    recordSnapshot()
    for (const eid of removedEntities) {
      const ent = current.entities.find((e) => e.id === eid)
      logChange('entity-delete', eid, `Deleted entity "${ent?.name ?? eid}"`)
    }
    for (const rid of removedRels) {
      const rel = current.relationships.find((r) => r.id === rid)
      logChange('relationship-delete', rid, `Deleted relationship "${rel?.name ?? rid}"`)
    }

    current.entities = current.entities
      .filter((e) => !removedEntities.has(e.id))
      .map((e) => (e.groupId && removedGroups.has(e.groupId) ? { ...e, groupId: undefined } : e))
    current.attributes = current.attributes.filter((a) => !removedAttributes.has(a.id))
    current.relationships = current.relationships
      .filter((r) => !removedRels.has(r.id))
      .map((r) => ({
        ...r,
        attributes: r.attributes.filter((a) => !nodeSet.has(a.id)),
      }))
    current.groups = current.groups.filter((g) => !removedGroups.has(g.id))
    current.notes = current.notes.filter((n) => !removedNotes.has(n.id))

    clearSelection()
    touchActiveProject()

    const parts: string[] = []
    if (removedEntities.size > 0) {
      parts.push(`${removedEntities.size} table${removedEntities.size === 1 ? '' : 's'}`)
    }
    if (removedRels.size > 0) {
      parts.push(`${removedRels.size} relationship${removedRels.size === 1 ? '' : 's'}`)
    }
    if (removedAttributes.size > 0 && removedEntities.size === 0) {
      parts.push(`${removedAttributes.size} column${removedAttributes.size === 1 ? '' : 's'}`)
    }
    if (removedGroups.size > 0) {
      parts.push(`${removedGroups.size} group${removedGroups.size === 1 ? '' : 's'}`)
    }
    if (removedNotes.size > 0) {
      parts.push(`${removedNotes.size} note${removedNotes.size === 1 ? '' : 's'}`)
    }
    showUndoToast(`Deleted ${parts.join(' and ') || 'selection'}`, true)
  }

  function applyLayoutResult(result: LayoutResult) {
    const current = activeProject.value
    recordSnapshot()
    for (const ent of current.entities) {
      const pos = result.entityPositions[ent.id]
      if (pos) ent.position = { ...pos }
    }
    for (const rel of current.relationships) {
      const pos = result.relationshipPositions[rel.id]
      if (pos) rel.position = { ...pos }
    }
    for (const grp of current.groups) {
      const gUpdate = result.groupUpdates[grp.id]
      if (gUpdate) {
        grp.position = { ...gUpdate.position }
        grp.width = gUpdate.width
        grp.height = gUpdate.height
      }
    }
    touchActiveProject()
    layoutNonce.value += 1
  }

  async function runAutoLayout(direction: LayoutDirection = layoutDirection.value) {
    layoutDirection.value = direction
    const result = await computeAutoLayout(activeProject.value, direction)
    applyLayoutResult(result)
  }

  return {
    projects,
    activeProjectId,
    activeProject,
    theme,
    showConstraintBadges,
    snapToGrid,
    alwaysShowMinimap,
    autosaveStatus,
    lastSavedAt,
    newlyCreatedEntityId,
    renameRequestEntityId,
    undoToast,
    contextMenuRequest,
    showUndoToast,
    dismissUndoToast,
    requestRenameEntity,
    clearRenameRequest,
    openContextMenu,
    closeContextMenu,
    selectedNodeIds,
    selectedEdgeIds,
    selectedAttributeId,
    selectedRelationshipAttrInfo,
    focusMode,
    focusEntityId,
    isRightTaskbarOpen,
    rightTaskbarTab,
    isCommandPaletteOpen,
    isTemplateGalleryOpen,
    isSqlStudioOpen,
    activeView,
    openTutorial,
    openStudio,
    activeTool,
    canvasInteractionMode,
    pendingLinkSourceId,
    activeEdgePopoverId,
    resizingGroupId,
    connectionHoverEntityId,
    shortcutHintDismissed,
    highlightedEntityId,
    highlightedColumnId,
    highlightedRelationshipId,
    validationFilterEntityId,
    clipboardPayload,
    layoutDirection,
    layoutNonce,
    constraintSummary,
    schemaDiff,
    canUndo,
    canRedo,
    undo,
    redo,
    clearSelection,
    clearNewlyCreatedEntity,
    setCanvasInteractionMode,
    openEdgePopover,
    closeEdgePopover,
    dismissShortcutHint,
    openTaskbarTab,
    openValidationForEntity,
    setActiveTool,
    flashHighlightEntity,
    flashHighlightTarget,
    selectNode,
    selectAttribute,
    selectEdge,
    setCanvasSelection,
    switchProject,
    createProject,
    renameProject,
    duplicateProject,
    deleteProject,
    applyTemplateToNewProject,
    clearCurrentCanvas,
    importGraphAsNewProject,
    setTheme,
    toggleTheme,
    toggleSnapToGrid,
    toggleAlwaysShowMinimap,
    setDialect,
    toggleFocusMode,
    captureBaselineSnapshot,
    addEntity,
    updateEntity,
    duplicateEntity,
    getEntityDeletionImpact,
    addAttribute,
    addColumnFromShorthand,
    duplicateAttribute,
    toggleAttributeIndex,
    updateAttribute,
    reorderAttribute,
    reorderAttributeToIndex,
    moveAttributeToEntity,
    deleteAttribute,
    addCompositeCandidateKey,
    removeCompositeCandidateKey,
    promoteCandidateKeyToPrimary,
    addSecondaryIndex,
    removeSecondaryIndex,
    addRelationship,
    updateRelationship,
    confirmRelationshipCardinality,
    flipRelationshipDirection,
    addRelationshipAttribute,
    updateRelationshipAttribute,
    removeRelationshipAttribute,
    addGroup,
    updateGroup,
    beginGroupResize,
    commitGroupResize,
    updateGroupDimensions,
    addNote,
    updateNote,
    updateNodePositions,
    reconcileEntityDrag,
    copySelection,
    pasteClipboard,
    duplicateSelection,
    deleteSelection,
    applyLayoutResult,
    runAutoLayout,
    persistNow,
  }
})
