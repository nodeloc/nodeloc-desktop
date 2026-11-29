/** Exercise the two wrap points through the same bubbling key events as Electron. */
export function trapsTab(dialog: HTMLElement): boolean {
  const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button,input,textarea,select,a[href],[tabindex]'))
    .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
  const first = controls[0]
  const last = controls.at(-1)
  if (!first || !last) return false
  last.focus()
  last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
  if (document.activeElement !== first) return false
  first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
  return document.activeElement === last
}
