export const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180

export function eventCounts(events) {
  const groups = new Map(),
    seen = new Set()
  for (const item of events) {
    if (!item.id || seen.has(item.id)) continue
    const id = item.categories?.[0]?.id
    if (!id) continue
    seen.add(item.id)
    groups.set(id, (groups.get(id) || 0) + 1)
  }
  return [...groups].sort((a, b) => b[1] - a[1])
}
