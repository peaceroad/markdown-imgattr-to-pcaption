import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import setMarkdownImgAttrToPCaption from '../index.js'
import {
  analyzeCaptionStart,
  getGeneratedLabelDefaults,
  getMarkRegStateForLanguages,
  isCaptionLabelBoundary,
  isCaptionLabelForMark,
} from 'p7d-markdown-it-p-captions'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
const dependencyPackageJson = JSON.parse(fs.readFileSync(
  path.join(rootDir, 'node_modules', 'p7d-markdown-it-p-captions', 'package.json'),
  'utf8',
))
const productionSource = [
  'index.js',
  path.join('script', 'caption-common.js'),
  path.join('script', 'set-img-figure-caption.js'),
].map(file => fs.readFileSync(path.join(rootDir, file), 'utf8')).join('\n')

assert.match(dependencyPackageJson.version, /^0\.26\./)
assert.strictEqual(packageJson.dependencies['p7d-markdown-it-p-captions'], '^0.26.1')
assert.strictEqual(packageJson.devDependencies['@peaceroad/markdown-it-figure-with-p-caption'], '^0.24.1')
assert.strictEqual(
  packageJson.dependencies['@peaceroad/markdown-it-figure-with-p-caption'],
  undefined,
)
assert.doesNotMatch(productionSource, /p7d-markdown-it-figure-with-p-caption/)
assert.doesNotMatch(productionSource, /createCaptionNumbering(?:Policy|Runtime)/)
assert.doesNotMatch(productionSource, /autoLabelNumberSets|setFigureNumber/)
assert.doesNotMatch(productionSource, /detectSimpleAutoLang|isJapaneseCodePoint|unicodeLetterReg/)
assert.doesNotMatch(productionSource, /ownAttributeMutationByImage/)

const markRegState = getMarkRegStateForLanguages(['en', 'ja'])
assert.strictEqual(markRegState, getMarkRegStateForLanguages(['en', 'ja']))
assert.deepStrictEqual(markRegState.languages, ['en', 'ja'])
assert.ok(markRegState.markReg && Array.isArray(markRegState.markRegEntries))
assert.ok(markRegState.generatedLabelDefaultsByLang)

assert.deepStrictEqual(
  getGeneratedLabelDefaults('img', '', getMarkRegStateForLanguages(['en'])),
  { label: 'Figure', joint: '.', space: ' ' },
)
assert.deepStrictEqual(
  getGeneratedLabelDefaults('img', '', getMarkRegStateForLanguages(['ja'])),
  { label: '図', joint: '　', space: '' },
)
assert.deepStrictEqual(
  getGeneratedLabelDefaults('img', 'Caption', markRegState, ['ja']),
  { label: '図', joint: '　', space: '' },
)
assert.deepStrictEqual(
  getGeneratedLabelDefaults('img', 'Caption. 猫', markRegState, ['en']),
  { label: 'Figure', joint: '.', space: ' ' },
)
assert.deepStrictEqual(
  getGeneratedLabelDefaults('img', '猫. Caption', markRegState, ['en']),
  { label: '図', joint: '　', space: '' },
)

const captionCases = [
  {
    sourceCaption: 'Caption',
    expectedCaption: 'Figure. Caption',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: 'Figure.',
      labelText: 'Figure',
      number: '',
      joint: '.',
      bodyText: 'Caption',
      hasExplicitNumber: false,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: 'Figure 1. Caption',
    expectedCaption: 'Figure 1. Caption',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: 'Figure 1.',
      labelText: 'Figure',
      number: '1',
      joint: '.',
      bodyText: 'Caption',
      hasExplicitNumber: true,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: 'Figure 1.2. Caption',
    expectedCaption: 'Figure 1.2. Caption',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: 'Figure 1.2.',
      labelText: 'Figure',
      number: '1.2',
      joint: '.',
      bodyText: 'Caption',
      hasExplicitNumber: true,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: 'Figure A-1. Caption',
    expectedCaption: 'Figure A-1. Caption',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: 'Figure A-1.',
      labelText: 'Figure',
      number: 'A-1',
      joint: '.',
      bodyText: 'Caption',
      hasExplicitNumber: true,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: 'Figure AB. Caption',
    expectedCaption: 'Figure AB. Caption',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: 'Figure AB.',
      labelText: 'Figure',
      number: 'AB',
      joint: '.',
      bodyText: 'Caption',
      hasExplicitNumber: true,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: '説明',
    expectedCaption: '図　説明',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: '図　',
      labelText: '図',
      number: '',
      joint: '　',
      bodyText: '説明',
      hasExplicitNumber: false,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: '図1　説明',
    expectedCaption: '図1　説明',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: '図1　',
      labelText: '図',
      number: '1',
      joint: '　',
      bodyText: '説明',
      hasExplicitNumber: true,
      prefixMarker: '',
    },
  },
  {
    sourceCaption: '図A-1　説明',
    expectedCaption: '図A-1　説明',
    expectedDecision: {
      mark: 'img',
      kind: 'caption',
      matchedText: '図A-1　',
      labelText: '図',
      number: 'A-1',
      joint: '　',
      bodyText: '説明',
      hasExplicitNumber: true,
      prefixMarker: '',
    },
  },
]

for (const testCase of captionCases) {
  const input = `![${testCase.sourceCaption}](image.jpg)`
  const output = setMarkdownImgAttrToPCaption(input)
  const expectedOutput = `${testCase.expectedCaption}\n\n![](image.jpg)`
  assert.strictEqual(output, expectedOutput, testCase.sourceCaption)

  const generatedCaption = output.slice(0, output.indexOf('\n\n'))
  const decision = analyzeCaptionStart(generatedCaption, {
    markRegState,
    preferredMark: 'img',
  })
  assert.deepStrictEqual(decision, testCase.expectedDecision, testCase.sourceCaption)
}

assert.strictEqual(
  setMarkdownImgAttrToPCaption('![Caption](image.jpg)'),
  'Figure. Caption\n\n![](image.jpg)',
)
assert.strictEqual(analyzeCaptionStart('FigureCaption', {
  markRegState,
  preferredMark: 'img',
}), null)
assert.strictEqual(analyzeCaptionStart('図説明', {
  markRegState,
  preferredMark: 'img',
}), null)

assert.strictEqual(
  isCaptionLabelBoundary('Figure. Caption', 6, { layout: 'spaced', hasNumber: false }),
  true,
)
assert.strictEqual(
  isCaptionLabelBoundary('FigureCaption', 6, { layout: 'spaced', hasNumber: false }),
  false,
)
assert.strictEqual(
  isCaptionLabelBoundary('図　説明', 1, { layout: 'compact', hasNumber: false }),
  true,
)
assert.strictEqual(
  isCaptionLabelBoundary('図説明', 1, { layout: 'compact', hasNumber: false }),
  false,
)
assert.strictEqual(isCaptionLabelForMark('Figure', 'img', markRegState), true)
assert.strictEqual(isCaptionLabelForMark('図', 'img', markRegState), true)
assert.strictEqual(isCaptionLabelForMark('Table', 'img', markRegState), false)

console.log(`Passed p7d-markdown-it-p-captions ${dependencyPackageJson.version} integration tests.`)
