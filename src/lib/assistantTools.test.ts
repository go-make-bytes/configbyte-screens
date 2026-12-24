// The rules of an assistant's tools, on invented ones: which are shown for the
// boxes a workspace offers, what a ticked box still lacks, which roles hold a
// tool's boxes and what a search finds.
import { describe, expect, it } from 'vitest'

import type { AssistantTool, AssistantToolsOptions } from '../options'
import { besides, boxesOf, findTools, lacking, markedBoxes, opening, rolesHolding, shortBoxName, shownGroups } from './assistantTools'

const tool = (key: string, over: Partial<AssistantTool>): AssistantTool => ({ key, group: 'g', reads: true, name: key, does: '', ...over })
const part = (box: string, use: string) => ({ box, for: use })

const list: AssistantToolsOptions = {
  groups: [
    { key: 'g', title: 'Goods' },
    { key: 'none', title: 'Nothing here' },
  ],
  tools: [
    tool('look', { all: ['a:view'] }),
    tool('move', { all: ['a:move', 'a:view'], own: ['a:move'], short: 'Moving' }),
    tool('shift', { all: ['a:move', 'a:view'], own: ['a:move'], short: 'Moving' }),
    tool('swap', { all: ['a:add', 'a:move', 'a:view'], own: ['a:add'] }),
    tool('receive', { all: ['a:view'], parts: [part('a:add', 'for a new one'), part('a:move', 'for a moved one')] }),
    tool('half', { parts: [part('a:add', 'for a new one'), part('x:other', 'for another')] }),
    tool('spare', { all: ['a:view'], parts: [part('x:other', 'for another')] }),
    tool('gone', { group: 'none', all: ['x:other', 'a:view'] }),
    tool('lost', { group: 'none', parts: [part('x:other', 'for another')] }),
    tool('help', {}),
  ],
}
const offered = new Set(['a:view', 'a:move', 'a:add'])
const groups = shownGroups(list, offered)
const tools = groups.flatMap((g) => g.tools)
const of = (key: string) => tools.find((t) => t.key === key)!

describe('an assistant’s tools for the boxes a workspace offers', () => {
  it('shows a tool needing all its boxes only with every one, keeps the offered parts, and no empty group', () => {
    expect(groups.map((g) => g.key)).toEqual(['g'])
    expect(tools.map((t) => t.key)).toEqual(['look', 'move', 'shift', 'swap', 'receive', 'half', 'spare', 'help'])
    expect(of('half').parts).toEqual([part('a:add', 'for a new one')])
    // A tool with something needed whole stays when none of its parts is offered.
    expect(boxesOf(of('spare'))).toEqual(['a:view'])
    expect([...markedBoxes(tools)].sort()).toEqual(['a:add', 'a:move', 'a:view'])
    expect(shownGroups(list, new Set()).flatMap((g) => g.tools.map((t) => t.key))).toEqual(['help'])
  })

  it('names what else a box’s tool asks: the other boxes, each part’s with its use, and on a part its own use', () => {
    expect(besides(of('swap'), 'a:move')).toEqual({ only: '', needs: [{ box: 'a:add' }, { box: 'a:view' }] })
    expect(besides(of('receive'), 'a:view')).toEqual({ only: '', needs: [part('a:add', 'for a new one'), part('a:move', 'for a moved one')] })
    expect(besides(of('receive'), 'a:add')).toEqual({ only: 'for a new one', needs: [{ box: 'a:view' }] })
    expect(besides(of('half'), 'a:add')).toEqual({ only: 'for a new one', needs: [] })
  })

  it('names on a part’s box the other box the same use needs, and keeps another use apart', () => {
    const split = tool('split', {
      all: ['a:view'],
      parts: [part('a:add', 'for a new one'), part('a:move', 'for a new one'), part('a:drop', 'for a dropped one')],
    })
    expect(besides(split, 'a:add')).toEqual({ only: 'for a new one', needs: [{ box: 'a:view' }, { box: 'a:move' }] })
    expect(besides(split, 'a:drop')).toEqual({ only: 'for a dropped one', needs: [{ box: 'a:view' }] })
  })

  it('says one line for each missing box, only on the own box and only while it is ticked, never for a part', () => {
    expect(lacking(tools, 'a:move', new Set(['a:move']))).toEqual([{ box: 'a:view', names: ['Moving'] }])
    expect(lacking(tools, 'a:add', new Set(['a:add']))).toEqual([
      { box: 'a:move', names: ['swap'] },
      { box: 'a:view', names: ['swap'] },
    ])
    expect(lacking(tools, 'a:move', new Set(['a:move', 'a:view']))).toEqual([])
    expect(lacking(tools, 'a:move', new Set())).toEqual([])
    expect(lacking(tools, 'a:view', new Set(['a:view']))).toEqual([])
  })

  it('says on either own part’s box which box of all is missing, and nothing for the other part', () => {
    const either = tool('either', {
      all: ['a:view'],
      parts: [part('a:moveOwn', 'for own items'), part('a:moveAny', 'for anyone’s items')],
      own: ['a:moveOwn', 'a:moveAny'],
      short: 'Moving',
    })
    const lack = [{ box: 'a:view', names: ['Moving'] }]
    expect(lacking([either], 'a:moveOwn', new Set(['a:moveOwn']))).toEqual(lack)
    expect(lacking([either], 'a:moveAny', new Set(['a:moveAny']))).toEqual(lack)
    expect(lacking([either], 'a:moveOwn', new Set(['a:moveOwn', 'a:view']))).toEqual([])
    expect(lacking([either], 'a:view', new Set(['a:view']))).toEqual([])
  })

  it('names the roles holding every box, and for a tool with parts those holding all of what it needs whole', () => {
    const everything = { permissions: ['a:view', 'a:add', 'a:move'] }
    const viewer = { permissions: ['a:view'] }
    const adder = { permissions: ['a:add'] }
    const roles = [everything, viewer, adder, { permissions: [] }]
    expect(rolesHolding(of('look'), roles)).toEqual({ full: [everything, viewer], some: [] })
    expect(rolesHolding(of('receive'), roles)).toEqual({ full: [everything], some: [viewer] })
    expect(rolesHolding(of('half'), roles)).toEqual({ full: [everything, adder], some: [] })
    const either = tool('either', { parts: [part('a:add', 'x'), part('a:view', 'y')] })
    expect(rolesHolding(either, roles)).toEqual({ full: [everything], some: [viewer, adder] })
    expect(rolesHolding(of('help'), roles)).toEqual({ full: [], some: [] })
  })

  it('finds by a tool’s name or a box’s name, and everything when only spaces are typed', () => {
    const names: Record<string, string> = { 'a:move': 'Carry goods' }
    const found = (q: string) =>
      findTools(groups, q, (b) => names[b] ?? '', (s) => s.toLowerCase()).flatMap((g) => g.tools.map((t) => t.key))
    expect(found('SHIF')).toEqual(['shift'])
    expect(found('carry')).toEqual(['move', 'shift', 'swap', 'receive'])
    expect(found('zzz')).toEqual([])
    expect(found('   ')).toEqual(tools.map((t) => t.key))
  })

  it('cuts a box’s name at its first semicolon or colon, and opens a phrase with a capital', () => {
    expect([shortBoxName('See goods; some need more'), shortBoxName('Move: any'), shortBoxName('Add')]).toEqual(['See goods', 'Move', 'Add'])
    expect([opening('for a new one'), opening('īpašai'), opening('')]).toEqual(['For a new one', 'Īpašai', ''])
  })
})
