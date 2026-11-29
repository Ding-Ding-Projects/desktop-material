const maximumBytes = 1024 * 1024

export function validateVocabulary(raw) {
  if (!raw || raw.length > maximumBytes || new TextEncoder().encode(raw).length > maximumBytes) throw new Error()
  const data = JSON.parse(raw)
  if (!data || data.schemaVersion !== 1 || Object.keys(data).length !== 2 ||
      !data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries)) throw new Error()
  const pairs = Object.entries(data.entries)
  if (pairs.length > 2000) throw new Error()
  for (const [key, value] of pairs) {
    if (!key || key.length > 200 || ['__proto__', 'constructor', 'prototype'].includes(key) ||
        typeof value !== 'string' || value.length > 500) throw new Error()
  }
  return pairs.sort(([a], [b]) => b.length - a.length)
}

export async function readVocabulary(file) {
  if (!file || !file.name.toLowerCase().endsWith('.json') || file.size > maximumBytes) throw new Error()
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  return { raw, terms: validateVocabulary(raw) }
}

// Translate short, extension-authored labels only. Choose the longest literal
// match once at each position; replacements never become new search input.
export function replaceWording(text, terms) {
  let output = ''
  for (let index = 0; index < text.length;) {
    const match = terms.find(([key]) => text.startsWith(key, index))
    if (match) {
      output += match[1]
      index += match[0].length
    } else {
      output += text[index++]
    }
  }
  return output
}
