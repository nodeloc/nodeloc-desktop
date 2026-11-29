import DOMPurify from 'dompurify'
import { SITE_ORIGIN } from '@shared/site'
import type { ReferenceKind } from '@shared/site-views'

/** Only the named card fragment from the site's dedicated card endpoint can supply this markup. */
export function referenceCardFragment(html: string, kind: ReferenceKind): string {
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['div', 'span', 'b', 'i', 'strong', 'small', 'p', 'a', 'img', 'button', 'svg', 'g', 'path', 'rect', 'circle', 'polyline', 'line', 'ellipse', 'polygon'],
    ALLOWED_ATTR: ['class', 'title', 'alt', 'role', 'src', 'href', 'style', 'width', 'height', 'type',
      'viewBox', 'fill', 'd', 'r', 'rx', 'ry', 'cx', 'cy', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points',
      'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'clip-rule', 'data-action', 'data-on'],
    ALLOW_DATA_ATTR: false
  })
  const root = fragment.firstElementChild
  if (!root?.matches('div.hc-' + kind)) throw Error('Unexpected reference card')
  for (const element of [root, ...root.querySelectorAll('*')]) {
    const css = element.getAttribute('style')
    if (css) {
      element.removeAttribute('style')
      for (const pair of css.split(';')) {
        const [property, value] = pair.trim().split(/\s*:\s*/, 2)
        const isColor = /^(?:background|background-color|color|--hc-c|--nm-g)$/.test(property) && /^#[\da-f]{3,8}$/i.test(value)
        const isSize = /^(?:height|width|font-size)$/.test(property) && /^(?:\d{1,2}|100)(?:\.\d+)?(?:px|%)$/.test(value)
        if (isColor || isSize) (element as HTMLElement).style.setProperty(property, value)
      }
    }
    for (const field of ['src', 'href']) {
      const value = element.getAttribute(field)
      if (!value) continue
      element.removeAttribute(field)
      try {
        const url = new URL(value, SITE_ORIGIN)
        if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) element.setAttribute(field, url.href)
      } catch { /* Invalid links retain their visible label. */ }
    }
    if (element.localName === 'button') element.setAttribute('type', 'button')
  }
  return root.outerHTML
}
