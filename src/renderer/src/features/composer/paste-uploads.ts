import type { ClipboardEvent } from 'react'

export function pasteUploads(event: ClipboardEvent<HTMLTextAreaElement>, upload: (files: File[]) => void): void {
  const clipboard = event.clipboardData
  const files = Array.from(clipboard.files)
  if (files.length === 0) {
    for (const item of clipboard.items) {
      if (item.kind !== 'file') continue
      const file = item.getAsFile()
      if (file) files.push(file)
    }
  }
  if (files.length === 0) return

  if (clipboard.getData('text/plain').trim()) {
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) return

    // A copied image can include its source URL. Keep native paste for rich text with images.
    const content = document.createElement('template')
    content.innerHTML = clipboard.getData('text/html')
    for (const node of content.content.querySelectorAll('head, script, style, title')) node.remove()
    if (content.content.textContent?.trim()) return

    event.preventDefault()
    upload(images)
    return
  }

  event.preventDefault()
  upload(files)
}
