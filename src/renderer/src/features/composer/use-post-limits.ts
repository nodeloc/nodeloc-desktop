/** Limits used by the v1 topic and post handlers. Lengths count Unicode code points. */
export const POST_LIMITS = { minTitleLength: 6, maxTitleLength: 255, minFirstPostLength: 8, maxPostLength: 99_999 }

export function bodyLength(raw: string): number {
  return Array.from(raw.replace(/\r\n/g, '\n').trim()).length
}

export function titleLength(title: string): number {
  return Array.from(title.trim().replace(/\s+/g, ' ')).length
}

/** Fenced code is literal. Elsewhere these former restrictions expose their contents to readers. */
export function hasLegacyHiddenTags(raw: string): boolean {
  const plain = raw.replace(/^(?:```|~~~)[\s\S]*?^(?:```|~~~)/gm, '')
  return /\[(?:pay(?:\s+[^\]]*)?|reply|upvote)\]/i.test(plain)
}
