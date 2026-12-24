// What an assistant's tools need of a role's boxes. The host hands over the list
// of tools; which of them this workspace shows, what each box is marked for,
// what a role still lacks and which roles hold a tool's boxes are worked out
// here, and the screens only draw it.
import type { AssistantTool, AssistantToolsOptions } from '../options'

/** A group of tools as it is shown: only the ones this workspace can use. */
export interface ShownToolGroup {
  key: string
  title: string
  tools: AssistantTool[]
}

/** The boxes a tool speaks of: the ones it needs, then the ones of its parts, each once. */
export function boxesOf(tool: AssistantTool): string[] {
  return [...new Set([...(tool.all ?? []), ...(tool.parts ?? []).map((p) => p.box)])]
}

/**
 * The tool as this workspace has it, or null when it cannot be used here: every
 * box of `all` must be offered, and of its parts only the offered ones stay. A
 * tool that has parts and nothing in `all` goes when no part is left. A tool
 * needing no box is always there.
 */
function shown(tool: AssistantTool, offered: Set<string>): AssistantTool | null {
  if (tool.all && !tool.all.every((b) => offered.has(b))) return null
  if (!tool.parts?.length) return tool
  const parts = tool.parts.filter((p) => offered.has(p.box))
  if (!parts.length && !tool.all?.length) return null

  return { ...tool, parts }
}

/** The groups in the host's order, each with its tools in the list's order; an empty group is left out. */
export function shownGroups(list: AssistantToolsOptions, offered: Set<string>): ShownToolGroup[] {
  return list.groups
    .map((g) => ({
      key: g.key,
      title: g.title,
      tools: list.tools.filter((t) => t.group === g.key).flatMap((t) => shown(t, offered) ?? []),
    }))
    .filter((g) => g.tools.length > 0)
}

/** Every box some tool needs: the ones that carry the mark. */
export function markedBoxes(tools: AssistantTool[]): Set<string> {
  return new Set(tools.flatMap(boxesOf))
}

export function toolsNeeding(tools: AssistantTool[], box: string): AssistantTool[] {
  return tools.filter((t) => boxesOf(t).includes(box))
}

/**
 * What the list under a box says of one tool. On a box it needs whole: the other
 * boxes it needs, then each part's, with the use that asks it. On a part's box:
 * the use the box is only for, the boxes the tool needs whole, and the other
 * boxes that same use needs.
 */
export function besides(tool: AssistantTool, box: string): { only: string; needs: { box: string; for?: string }[] } {
  const all = tool.all ?? []
  const others = all.filter((b) => b !== box).map((b) => ({ box: b }))
  if (all.includes(box)) return { only: '', needs: [...others, ...(tool.parts ?? [])] }

  const use = tool.parts?.find((p) => p.box === box)?.for
  const sameUse = (tool.parts ?? []).filter((p) => p.for === use && p.box !== box).map((p) => ({ box: p.box }))

  return { only: use ?? '', needs: [...others, ...sameUse] }
}

/** A phrase with its first letter in upper case, where it opens a line. */
export function opening(phrase: string): string {
  return phrase.charAt(0).toLocaleUpperCase() + phrase.slice(1)
}

/** One box a ticked box's tools still lack, and the names of what cannot work without it. */
export interface Lack {
  box: string
  names: string[]
}

/**
 * What a ticked box still lacks. It is said only on a box of a tool's own act,
 * and names the other boxes of its `all`, never a part's; several tools lacking
 * one box make one line, each name said once.
 */
export function lacking(tools: AssistantTool[], box: string, ticks: Set<string>): Lack[] {
  if (!ticks.has(box)) return []
  const lines = new Map<string, Set<string>>()
  for (const tool of tools) {
    if (!tool.own?.includes(box)) continue
    for (const other of tool.all ?? []) {
      if (other === box || ticks.has(other)) continue
      let names = lines.get(other)
      if (!names) lines.set(other, (names = new Set()))
      names.add(tool.short ?? tool.name)
    }
  }

  return [...lines].map(([missing, names]) => ({ box: missing, names: [...names] }))
}

/**
 * The roles holding every box of a tool, parts included, and for a tool with
 * parts those that can use it for less: all of `all` but not every part, or, with
 * nothing in `all`, at least one part. A role lacking a box of `all` is in
 * neither. A tool needing no box names no role.
 */
export function rolesHolding<R extends { permissions: string[] }>(tool: AssistantTool, roles: R[]): { full: R[]; some: R[] } {
  const boxes = boxesOf(tool)
  if (!boxes.length) return { full: [], some: [] }
  const holds = (r: R, b: string) => r.permissions.includes(b)
  const full = roles.filter((r) => boxes.every((b) => holds(r, b)))
  if (!tool.parts?.length) return { full, some: [] }
  const all = tool.all ?? []
  const some = roles.filter(
    (r) => !full.includes(r) && all.every((b) => holds(r, b)) && (all.length > 0 || boxes.some((b) => holds(r, b))),
  )

  return { full, some }
}

/**
 * The tools a search finds, by the tool's name or a box's name, in their groups.
 * `fold` says how two words are compared; nothing typed finds everything.
 */
export function findTools(
  groups: ShownToolGroup[],
  query: string,
  boxName: (box: string) => string,
  fold: (text: string) => string,
): ShownToolGroup[] {
  const needle = fold(query.trim())
  if (!needle) return groups

  return groups
    .map((g) => ({ ...g, tools: g.tools.filter((t) => [t.name, ...boxesOf(t).map(boxName)].some((s) => fold(s).includes(needle))) }))
    .filter((g) => g.tools.length > 0)
}

/** A box's name where a sentence names it: up to its first `;` or `:`. */
export function shortBoxName(label: string): string {
  return label.split(/[;:]/)[0]!.trim()
}
