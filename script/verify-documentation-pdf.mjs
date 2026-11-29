import { readFile } from 'node:fs/promises'

export async function verifyDocumentationPdf(output, articleIds, require) {
  const {
    PDFArray,
    PDFDict,
    PDFDocument,
    PDFHexString,
    PDFName,
    PDFString,
  } = require('pdf-lib')
  const name = PDFName.of
  const pdf = await PDFDocument.load(await readFile(output), {
    updateMetadata: false,
    throwOnInvalidObject: true,
  })
  const pages = pdf.getPages()
  const pageNumbers = new Map(pages.map((page, index) => [page.ref, index]))

  if (
    pages.length === 0 ||
    pages.some(page => {
      const { width, height } = page.getMediaBox()
      return Math.abs(width - 108 * 72 / 25.4) > 1 ||
        Math.abs(height - 192 * 72 / 25.4) > 1
    })
  ) {
    throw new Error('Every documentation PDF page must use the 108 × 192 mm phone format')
  }

  const outline = pdf.catalog.lookupMaybe(name('Outlines'), PDFDict)
  if (!outline?.has(name('First')) || !pdf.catalog.has(name('StructTreeRoot'))) {
    throw new Error('The documentation PDF must contain bookmarks and accessibility tags')
  }

  const destinations = pdf.catalog.lookup(name('Dests'), PDFDict)
  const destinationPage = target => {
    if (target instanceof PDFArray) {
      return pageNumbers.get(target.get(0))
    }
    if (
      target instanceof PDFName ||
      target instanceof PDFString ||
      target instanceof PDFHexString
    ) {
      const pageTarget = destinations.lookupMaybe(
        name(target.decodeText()),
        PDFArray
      )
      return pageTarget ? pageNumbers.get(pageTarget.get(0)) : undefined
    }
    return undefined
  }

  const articlePages = new Map(
    articleIds.map(id => [id, destinationPage(name(id))])
  )
  const firstArticle = Math.min(...articlePages.values())
  const contentsPage = destinationPage(name('contents'))
  if (!Number.isFinite(firstArticle) || contentsPage !== 0) {
    throw new Error('The documentation PDF is missing contents or article destinations')
  }

  const tocTargets = new Set()
  const backLinkPages = new Set()
  let internalLinks = 0
  for (const [pageIndex, page] of pages.entries()) {
    const annotations = page.node.Annots()
    for (let index = 0; index < (annotations?.size() ?? 0); index++) {
      const annotation = annotations.lookup(index, PDFDict)
      if (annotation.get(name('Subtype')) !== name('Link')) {
        continue
      }
      const action = annotation.lookupMaybe(name('A'), PDFDict)
      const direct = annotation.get(name('Dest'))
      if (direct === undefined && action?.get(name('S')) !== name('GoTo')) {
        continue
      }
      const target = direct ?? action.get(name('D'))
      if (destinationPage(target) === undefined) {
        throw new Error('Unresolved internal PDF link on page ' + (pageIndex + 1))
      }
      internalLinks++
      if (target instanceof PDFName && pageIndex < firstArticle) {
        tocTargets.add(target.decodeText())
      }
      if (target === name('contents')) {
        backLinkPages.add(pageIndex)
      }
    }
  }

  const missing = articleIds.find(
    id => !tocTargets.has(id) || !backLinkPages.has(articlePages.get(id))
  )
  if (missing) {
    throw new Error('The PDF is missing a contents or return link for ' + missing)
  }

  return { pages: pages.length, internalLinks }
}
