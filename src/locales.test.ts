// @vitest-environment node
import { describe, expect, it } from 'vitest'

import en from './locales/en.json'
import enText from './locales/en.json?raw'
import lv from './locales/lv.json'
import lvText from './locales/lv.json?raw'

type Tree = { [key: string]: string | Tree }

function leaves(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[prefix + k, v] as [string, string]] : leaves(v, `${prefix}${k}.`)))
}

/** The keys written twice in one object of a language's file, one key a line: reading the file keeps only the last. */
function writtenTwice(text: string): string[] {
  const open: { name: string; keys: Set<string> }[] = [{ name: '', keys: new Set() }]
  const twice: string[] = []
  for (const line of text.split('\n')) {
    const key = /^\s*"((?:[^"\\]|\\.)*)"\s*:/.exec(line)?.[1]
    const here = open[open.length - 1]!
    if (key !== undefined) {
      if (here.keys.has(key)) twice.push(here.name + key)
      here.keys.add(key)
    }
    if (/\{\s*$/.test(line) && key !== undefined) open.push({ name: `${here.name}${key}.`, keys: new Set() })
    else if (/^\s*\},?\s*$/.test(line) && open.length > 1) open.pop()
  }

  return twice
}

// A word missing in one language reads as its key on screen, which nothing else catches.
describe('the words these screens carry', () => {
  it('says every word in both languages', () => {
    const a = leaves(en as Tree).map(([k]) => k)
    const b = leaves(lv as Tree).map(([k]) => k)
    expect(a.filter((k) => !b.includes(k))).toEqual([])
    expect(b.filter((k) => !a.includes(k))).toEqual([])
  })

  // The first of two is lost without a word from anything: its place on the screen reads the second.
  it('writes no key twice', () => {
    expect(writtenTwice('{\n  "a": {\n    "b": "1",\n    "b": "2"\n  },\n  "b": "3"\n}')).toEqual(['a.b'])
    expect(writtenTwice(enText)).toEqual([])
    expect(writtenTwice(lvText)).toEqual([])
  })

  it('leaves no word empty', () => {
    expect([...leaves(en as Tree), ...leaves(lv as Tree)].filter(([, v]) => v.trim() === '').map(([k]) => k)).toEqual([])
  })

  // The globe marks the language everyone here has with it, beside the names each language gives itself.
  it('carries the word that marks the language everyone here has', () => {
    const word = (tree: Tree) => Object.fromEntries(leaves(tree))['configbyte.language.everyoneHere']
    expect([word(en as Tree), word(lv as Tree)]).toEqual(['everyone here', 'visiem šeit'])
  })

  // The sentence for a deployment that cannot add people says so in plain words: it never names the
  // register, which a person has never heard of.
  it('says an invitation refused for a deployment that cannot add people without the retired word, in both languages', () => {
    const key = 'configbyte.people.refused.inviteUnavailable'
    const english = Object.fromEntries(leaves(en as Tree))[key]
    const latvian = Object.fromEntries(leaves(lv as Tree))[key]
    expect(english).toBeTruthy()
    expect(latvian).toBeTruthy()
    expect(english).not.toMatch(/register/i)
    expect(latvian).not.toMatch(/reģistr/i)
  })

  // A program cannot bend a person's name into the case a Latvian sentence asks for, so the name stands
  // as it is written: after a colon (or the dot that parts two facts), with the sentence ending there.
  it('puts a person’s name, in Latvian, where it needs no case ending', () => {
    // Where `{name}` is not a person's: a workspace, an assistant, a way of signing in, the browser tab's title.
    const things = [
      'configbyte.signIn.',
      'configbyte.workspace.',
      'configbyte.frame.tab',
      'configbyte.people.assistants.',
      'configbyte.people.through',
      'configbyte.people.said.assistantRenamed',
      'configbyte.people.said.assistantRemoved',
      'configbyte.history.lines.directory',
    ]
    // Where the name opens a sentence as the one who does or stays, with no word that leans on their gender.
    const subjects = [
      'configbyte.people.users.panel.takeAllLead',
      'configbyte.deployment.company.administrators.removeLead',
      'configbyte.deployment.admins.removeLead',
    ]
    // A name in «quotes» is a thing's: a role, a user type, an assistant, a company.
    const person = /(?<!«)\{(?:name|person)\}/g
    const bent = (key: string, value: string) =>
      [...value.matchAll(person)].some((m) => {
        const before = value.slice(0, m.index)
        const after = value.slice(m.index + m[0].length)
        if (before === '' && subjects.includes(key)) return false

        return !(/[:·] $/.test(before) && /^(?:[.?]| →|$)/.test(after))
      })
    const wrong = leaves(lv as Tree).filter(([key, value]) => !things.some((t) => key.startsWith(t)) && bent(key, value))
    expect(wrong.map(([key]) => key)).toEqual([])
  })

  // One verb for taking something away.
  it('takes away, in Latvian, with «noņemt» alone', () => {
    expect(leaves(lv as Tree).filter(([, v]) => /atņ/i.test(v)).map(([k]) => k)).toEqual([])
  })

  it('keeps every placeholder a word carries in both languages', () => {
    // A plural repeats its placeholder once per form, so each is counted once.
    const holes = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()
    const lvWords = Object.fromEntries(leaves(lv as Tree))
    const differ = leaves(en as Tree).filter(([k, v]) => JSON.stringify(holes(v)) !== JSON.stringify(holes(lvWords[k] ?? '')))
    expect(differ.map(([k]) => k)).toEqual([])
  })
})
