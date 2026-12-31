import { characterIds, matches, matchingCharacters, platforms,
  type Platform, type SelectedCharacter, type TimelineEntry } from './archive.ts'
import { authorKey } from './authors.ts'

export const characters = Object.values(characterIds)
export const platformKeys = Object.keys(platforms) as Platform[]

export interface Filters {
  characters: [] | [SelectedCharacter]
  platforms: Platform[]
  authors: string[]
  author: string
  query: string
}

export function toggle<T extends string>(items: T[], value: T) {
  return items.includes(value) ? items.filter(item => item !== value) : [...items, value]
}

export function parseFilters(search = ''): Filters {
  const params = new URLSearchParams(search)
  const list = (key: string) => params.getAll(key).flatMap(value => value.split(',')).map(value => value.trim())
  // Older links may list several characters, in one parameter or across repeats.
  const character = list('characters').find((id): id is keyof typeof characterIds => Object.hasOwn(characterIds, id))
  const sites = list('platforms')
  return {
    characters: character ? [characterIds[character]] : [],
    platforms: platformKeys.filter(site => sites.includes(site)),
    // Repeated parameters preserve handles containing commas or other punctuation.
    authors: [...new Set(params.getAll('authors').filter(key => {
      const separator = key.indexOf(':')
      return separator > 0 && separator < key.length - 1 && Object.hasOwn(platforms, key.slice(0, separator))
    }))],
    author: params.get('author') ?? '',
    query: params.get('q') ?? '',
  }
}

export function filterUrl(current: URL, filters: Filters) {
  const url = new URL(current)
  const params = url.searchParams
  for (const key of ['characters', 'platforms', 'authors', 'author', 'tags', 'tag', 'tagMode', 'q']) params.delete(key)
  const character = Object.entries(characterIds).find(([, name]) => name === filters.characters[0])
  if (character) params.set('characters', character[0])
  if (filters.platforms.length) params.set('platforms', filters.platforms.join(','))
  for (const key of filters.authors) params.append('authors', key)
  if (filters.author) params.set('author', filters.author)
  if (filters.query) params.set('q', filters.query)
  return url
}

export function filterArchive(entries: TimelineEntry[], filters: Filters) {
  const [character] = filters.characters
  const selected = new Set(filters.authors)
  const authorCounts = new Map<string, number>()
  const results: TimelineEntry[] = []
  const characterCounts = { All: 0, 'Neuro-sama': 0, 'Evil Neuro': 0 }
  const platformCounts = { all: 0, pixiv: 0, x: 0, bilibili: 0, telegram: 0, discord: 0, vgen: 0, skeb: 0 }

  for (const entry of entries) {
    const key = authorKey(entry)
    // A dedicated timeline temporarily supersedes the multi-selection on the main feed.
    if (filters.author && key !== filters.author) continue
    if (!matches(entry, 'All', filters.query)) continue
    const present = matchingCharacters(entry)
    const characterMatch = !character || present.includes(character)
    const platformMatch = !filters.platforms.length || filters.platforms.includes(entry.platform)

    // Category counts include all other filters, so alternatives remain discoverable.
    if (characterMatch && platformMatch) authorCounts.set(key, (authorCounts.get(key) ?? 0) + 1)
    if (!filters.author && selected.size && !selected.has(key)) continue
    if (platformMatch) {
      characterCounts.All++
      for (const name of present) characterCounts[name]++
    }
    if (characterMatch) {
      platformCounts.all++
      platformCounts[entry.platform]++
    }
    if (characterMatch && platformMatch) results.push(entry)
  }
  return { results, characterCounts, platformCounts, authorCounts }
}
