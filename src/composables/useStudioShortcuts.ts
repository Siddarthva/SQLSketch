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
