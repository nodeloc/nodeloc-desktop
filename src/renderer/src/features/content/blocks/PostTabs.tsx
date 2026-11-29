import { useState, type ReactNode } from 'react'
import { Button } from '../../../components/Button'

export function PostTabs({ panes }: { panes: Array<{ title: string; active: boolean; content: ReactNode }> }): React.JSX.Element | null {
  const [index, setIndex] = useState(() => Math.max(0, panes.findIndex(p => p.active)))
  if (!panes.length) return null
  return <div>
    <div>{panes.map((pane, i) => <Button key={i} size="sm" aria-pressed={index === i}
      variant={index === i ? 'primary' : 'ghost'} onClick={() => setIndex(i)}>{pane.title}</Button>)}</div>
    {panes[index]?.content}
  </div>
}
