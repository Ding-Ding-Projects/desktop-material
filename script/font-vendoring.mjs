import { spawnSync } from 'node:child_process'

const inspectScript = `
from io import BytesIO
import json
import sys
from fontTools.ttLib import TTFont

with TTFont(BytesIO(sys.stdin.buffer.read())) as font:
    axes = font["fvar"].axes if "fvar" in font else []
    print(json.dumps({axis.axisTag: [axis.minValue, axis.maxValue] for axis in axes}))
`

export function inspectFontAxes(bytes, url) {
  if (bytes.subarray(0, 4).toString('ascii') !== 'wOF2') {
    throw new Error(`Expected WOFF2 bytes from ${url}`)
  }
  const inspection = spawnSync(
    process.env.FONTTOOLS_PYTHON || 'python3',
    ['-c', inspectScript],
    { input: bytes, encoding: 'utf8' }
  )
  if (inspection.error || inspection.status !== 0) {
    throw new Error(
      `Could not inspect WOFF2 axes from ${url}. Python with fonttools[woff] is required.`
    )
  }
  return JSON.parse(inspection.stdout)
}

export function assertFontWeight(weight, axes, url) {
  const [min, max, ...other] = weight.split(/\s+/).map(Number)
  if (
    !Number.isFinite(min) ||
    other.length > 0 ||
    (max !== undefined &&
      (!Number.isFinite(max) ||
        max < min ||
        !axes.wght ||
        min < axes.wght[0] ||
        max > axes.wght[1]))
  ) {
    throw new Error(
      `Weight range ${weight} is outside the WOFF2 axes from ${url}`
    )
  }
}

/**
 * Splits a Google Fonts CSS response into its @font-face blocks, keeping the
 * `/* latin *\/`-style comment that labels each one. A content-subsetted
 * response carries no such comment, so `subset` is null there.
 */
export function parseFontFaces(css, sourceUrl) {
  const faces = []
  const blocks = /(?:\/\*\s*([^*]+?)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g
  let match
  while ((match = blocks.exec(css)) !== null) {
    const body = match[2]
    const url = /src:\s*url\(([^)]+)\)/.exec(body)?.[1]
    if (!url)
      throw new Error(
        `A Google Fonts face from ${sourceUrl} is missing its source URL.`
      )
    faces.push({
      subset: match[1] ?? null,
      body,
      url: url.replace(/^['"]|['"]$/g, ''),
      style: /font-style:\s*([^;]+);/.exec(body)?.[1].trim() ?? 'normal',
      weight: /font-weight:\s*([^;]+);/.exec(body)?.[1].trim() ?? '400',
      unicodeRange: /unicode-range:\s*([^;]+);/.exec(body)?.[1].trim() ?? null,
    })
  }
  return faces
}
