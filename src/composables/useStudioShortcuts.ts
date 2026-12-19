import { onMounted, onUnmounted } from 'vue'
import { useSchemaStore } from '@/stores/schemaStore'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (target.isContentEditable) return true
  return Boolean(target.closest('[contenteditable="true"]'))
}

export function useStudioShortcuts(options?: { onFitView?: () => void }) {
  const store = useSchemaStore()

  function handleKeyDown(event: KeyboardEvent) {
    if (store.activeView !== 'studio') return
    const mod = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()

    // Command Palette (Cmd/Ctrl + K) works anywhere
    if (mod && key === 'k') {
      event.preventDefault()
      store.isCommandPaletteOpen = !store.isCommandPaletteOpen
      return
    }

    if (key === 'escape') {
      if (store.isCommandPaletteOpen) {
        store.isCommandPaletteOpen = false
        return
      }
      if (store.isTemplateGalleryOpen) {
        store.isTemplateGalleryOpen = false
        return
      }
      if (store.isSqlStudioOpen) {
        store.isSqlStudioOpen = false
        return
      }
      if (store.activeEdgePopoverId) {
        store.closeEdgePopover()
        return
      }
      if (store.pendingLinkSourceId) {
        store.pendingLinkSourceId = null
        return
      }
      if (store.canvasInteractionMode !== 'move') {
        store.setCanvasInteractionMode('move')
        return
      }
      if (store.activeTool !== 'select') {
        store.setActiveTool('select')
        return
      }
      if (store.isRightTaskbarOpen) {
        store.isRightTaskbarOpen = false
        return
      }
      if (store.focusMode) {
        store.focusMode = false
        return
      }
      store.clearSelection()
      return
    }

    if (isEditableTarget(event.target)) return

    if (event.key === '/' && !mod && !event.altKey) {
      event.preventDefault()
      store.isCommandPaletteOpen = true
      return
    }

    if (
      event.key === 'Enter' &&
      !mod &&
      !event.altKey &&
      store.selectedNodeIds.length === 1 &&
      store.activeProject.entities.some((e) => e.id === store.selectedNodeIds[0])
    ) {
      event.preventDefault()
      store.requestRenameEntity(store.selectedNodeIds[0])
      return
    }

    if (
      (event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown') &&
      !mod &&
      !event.altKey &&
      store.activeProject.entities.length > 0
    ) {
      event.preventDefault()
      const entities = store.activeProject.entities
      const currentEnt = entities.find((e) => e.id === store.selectedNodeIds[0]) ?? entities[0]
      if (!store.selectedNodeIds.length) {
        store.selectNode(currentEnt.id, false)
        return
      }
      const candidates = entities.filter((e) => e.id !== currentEnt.id)
      const inDir = candidates.filter((e) => {
        if (event.key === 'ArrowRight') return e.position.x > currentEnt.position.x
        if (event.key === 'ArrowLeft') return e.position.x < currentEnt.position.x
        if (event.key === 'ArrowDown') return e.position.y > currentEnt.position.y
        return e.position.y < currentEnt.position.y
      })
      const pool = inDir.length > 0 ? inDir : candidates
      if (pool.length > 0) {
        const sorted = pool.slice().sort((a, b) => {
          const da = Math.hypot(
            a.position.x - currentEnt.position.x,
            a.position.y - currentEnt.position.y,
          )
          const db = Math.hypot(
            b.position.x - currentEnt.position.x,
            b.position.y - currentEnt.position.y,
          )
          return da - db
        })
        store.selectNode(sorted[0].id, false)
      }
      return
    }

    if (mod && key === 'z') {
      event.preventDefault()
      if (event.shiftKey) {
        store.redo()
      } else {
        store.undo()
      }
      return
    }

    if (mod && key === 'y') {
      event.preventDefault()
      store.redo()
      return
    }

    if (mod && key === 'c') {
      if (store.copySelection()) {
        event.preventDefault()
      }
      return
    }

    if (mod && key === 'v') {
      if (store.clipboardPayload) {
        event.preventDefault()
        store.pasteClipboard()
      }
      return
    }

    if (mod && key === 'd') {
      if (store.selectedNodeIds.length > 0) {
        event.preventDefault()
        store.duplicateSelection()
      }
      return
    }

    if (mod || event.altKey) return

    switch (key) {
      case 'h':
        event.preventDefault()
        store.setCanvasInteractionMode('move')
        break
      case 'v':
        event.preventDefault()
        store.setCanvasInteractionMode('select')
        store.setActiveTool('select')
        break
      case 'c':
        event.preventDefault()
        store.setCanvasInteractionMode(store.canvasInteractionMode === 'link' ? 'move' : 'link')
        break
      case 'e':
        event.preventDefault()
        store.setActiveTool('ent')
        break
      case 'w':
        event.preventDefault()
        store.setActiveTool('went')
        break
      case 'g':
        event.preventDefault()
        store.setActiveTool('group')
        break
      case 'n':
        event.preventDefault()
        store.setActiveTool('note')
        break
      case 'l':
        event.preventDefault()
        void store.runAutoLayout(store.layoutDirection).then(() => {
          options?.onFitView?.()
        })
        break
      case 'f':
        event.preventDefault()
        store.toggleFocusMode()
        break
      case 'delete':
      case 'backspace':
        if (store.selectedNodeIds.length > 0 || store.selectedEdgeIds.length > 0) {
          event.preventDefault()
          store.deleteSelection()
        }
        break
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeyDown)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeyDown)
  })
}
