import {
  analyzeCaptionText,
  buildCaptionText,
  buildLabelPrefix,
  getCaptionDetectionText,
  getCaptionSourceText,
  normalizeCaptionRuntimeOption,
  resolveLabelConfig,
} from './script/caption-common.js'

// Keep the complete suffix verbatim. A link or a second image after the
// destination is not part of a standalone image.
const imageLineReg = /^([ \t]*)!\[((?:\\.|[^\]\\]|\](?!\(|\[))*)\]\((.+?)\)([ \t]*(?:\{(?:[^{}"']|"[^"]*"|'[^']*')+\}[ \t]*)*)$/
const blankLineReg = /^[ \t]*$/
// Start the separator only at the beginning of a whitespace run. Retrying
// at every space makes an unfinished title quadratic in the gap length.
const imageTitleReg = /^((?:.*?[^ \t])?)[ \t]+(?:"((?:\\"|[^"])*)"|'((?:\\'|[^'])*)')[ \t]*$/
const imageParenTitleReg = /^((?:.*?[^ \t])?)[ \t]+\(((?:\\\(|\\\)|[^()])*)\)[ \t]*$/

const fenceStart = /^[ \t]*(`{3,}|~{3,}|\${2,})[ \t]*/

const parseImageLine = (line) => {
  const matched = line.match(imageLineReg)
  if (!matched) return null
  let hrefPart = matched[3]
  let title = ''

  const hasQuotedTitleCandidate = hrefPart.includes('"') || hrefPart.includes('\'')
  if (hasQuotedTitleCandidate) {
    const titleMatch = hrefPart.match(imageTitleReg)
    if (titleMatch) {
      hrefPart = titleMatch[1]
      title = titleMatch[2] ?? titleMatch[3]
    }
  }
  if (title === '' && hrefPart.endsWith(')') && hrefPart.includes('(')) {
    const parenTitleMatch = hrefPart.match(imageParenTitleReg)
    if (parenTitleMatch) {
      hrefPart = parenTitleMatch[1]
      title = parenTitleMatch[2]
    }
  }

  const href = hrefPart.trim()
  if (!href) return null
  if (/[ \t()]/.test(href) && !(href.startsWith('<') && href.endsWith('>'))) {
    if (/[ \t]/.test(href)) return null
    let depth = 0
    for (let i = 0; i < href.length; i++) {
      if (href[i] === '\\') i++
      else if (href[i] === '(') depth++
      else if (href[i] === ')' && --depth < 0) return null
    }
    if (depth !== 0) return null
  }

  return { indent: matched[1], alt: matched[2], href, title, attrs: matched[4] }
}

const setMarkdownImgAttrToPCaption = (markdown, option) => {
  if (typeof markdown !== 'string') {
    throw new TypeError('setMarkdownImgAttrToPCaption: markdown must be a string')
  }
  const opt = normalizeCaptionRuntimeOption(option)
  if (!opt.imgAltCaption && !opt.imgTitleCaption) return markdown
  if (markdown.indexOf('![') === -1 || markdown.indexOf('](') === -1) return markdown

  // Keep any CR on its original line so joining also preserves mixed endings.
  const lines = markdown.split('\n')
  const last = lines.length - 1
  const lineAt = n => n < last && lines[n].endsWith('\r') ? lines[n].slice(0, -1) : lines[n]
  const blankLines = new Array(lines.length)
  const isBlank = n => n < 0 || n > last || (blankLines[n] ??= blankLineReg.test(lineAt(n)))
  const br = last > 0 && lines[0].endsWith('\r') ? '\r\n' : '\n'
  let activeFence = null
  let labelMeta = null
  let lastConverted = -1

  for (let n = 0; n <= last; n++) {
    const line = lineAt(n)
    if (!line) continue
    const fence = fenceStart.exec(line)
    if (fence) {
      const marker = fence[1]
      const markerOnly = fence[0].length === line.length
      if (activeFence) {
        if (markerOnly && marker[0] === activeFence[0] && marker.length >= activeFence.length) {
          activeFence = null
        }
      } else if (markerOnly || marker[0] !== '$') {
        // Only backtick and tilde fences allow an info string.
        activeFence = marker
      }
      continue
    }
    if (activeFence || !line.includes('![') || !isBlank(n - 1) || !isBlank(n + 1)) continue
    const imgLine = parseImageLine(line)
    if (!imgLine) continue

    // A replaced line contains both a caption and its image. It cannot be
    // the preceding caption of the next standalone image in this pass.
    const previous = n >= 2 && n - 2 !== lastConverted && isBlank(n - 3)
      ? lines[n - 2].trim() : ''
    const captioned = previous && analyzeCaptionText(previous).hasLabel
    if (!captioned && n + 2 <= last && isBlank(n + 3) &&
        analyzeCaptionText(lines[n + 2]).hasLabel) continue
    if (!labelMeta) {
      const rawText = opt.autoLangDetection
        ? (captioned ? previous : getCaptionDetectionText(imgLine.alt, imgLine.title, opt))
        : ''
      labelMeta = resolveLabelConfig(opt, rawText)
    }
    if (captioned) continue
    // Also recognize a generated custom prefix or a bare label on repeat runs.
    const source = getCaptionSourceText(imgLine.alt, imgLine.title, opt)
    if (previous && !source &&
        (previous === buildLabelPrefix(labelMeta, false) ||
         previous.startsWith(buildLabelPrefix(labelMeta, true)))) continue
    const caption = buildCaptionText(source, labelMeta)
    const alt = opt.imgTitleCaption ? imgLine.alt : ''
    const eol = line.length < lines[n].length ? '\r' : ''
    lines[n] = imgLine.indent + caption + br + br + imgLine.indent +
      '![' + alt + '](' + imgLine.href + ')' + imgLine.attrs + eol
    lastConverted = n
  }
  return lastConverted < 0 ? markdown : lines.join('\n')
}

export default setMarkdownImgAttrToPCaption
