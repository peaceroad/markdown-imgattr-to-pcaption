import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import upstream from 'markdown-it-attrs'
import fork from '@peaceroad/markdown-it-attrs'
import figure from '@peaceroad/markdown-it-figure-with-p-caption'
import convert from '../index.js'

for (const imgTitleCaption of [false, true]) {
  const options = { imgTitleCaption }
  const suffix = '{#photo .small} {#gallery .wide data-name="two words"}  '
  const source = imgTitleCaption ? '![A `B`](a.png "Map")' : '![Map](a.png)'
  const retained = imgTitleCaption ? 'A `B`' : ''
  const output = convert('Text\r\n\r\n' + source + suffix + '\n', options)
  assert.equal(output, 'Text\r\n\r\nFigure. Map\r\n\r\n![' + retained + '](a.png)' + suffix + '\n')
  assert.equal(convert(output, options), output)
  assert.ok(new MarkdownIt().render(output).includes('{#photo .small}'))
  for (const attrs of [fork, upstream]) {
    for (const first of [true, false]) {
      const md = new MarkdownIt()
      const filter = { allowedAttributes: ['id'] }
      if (first) md.use(attrs, filter)
      md.use(figure, { autoLabelNumber: true, imageLink: true })
      if (!first) md.use(attrs, filter)
      const html = md.render(output)
      assert.match(html, /<figure class="f-img" id="gallery">/)
      assert.match(html, /<figcaption[^>]*>.*Figure 1.* Map<\/figcaption>/)
      assert.match(html, /<a href="a.png"[^>]*><img src="a.png" alt="[^"]*" id="photo"><\/a>/)
      assert.ok(html.includes(imgTitleCaption ? 'alt="A B"' : 'alt=""'))
      assert.doesNotMatch(html, /small|wide|two words/)
      assert.equal(html.match(/Map/g)?.length, 1)
    }
  }
}
for (const input of [
  '![Map](a)\n\nFigure. Existing',
  '![Map](a){.one}![Other](b){.two}', '![Map](a)[Link](b)',
  '[![Map](a){.photo}](url)', '![Map](a) {.one} prose {.two}',
  '![Map][ref]{.photo}\n\n[ref]: a', 'Figure. Existing {#id}\n\n![Map](a)',
]) assert.equal(convert(input), input)
for (const input of ['![猫](a){.photo}', '![Map](a(b).png){title="(x)"}', '![](a)']) {
  const once = convert(input)
  assert.notEqual(once, input)
  assert.equal(convert(once), once)
}
const pair = convert('![A](a)\n\n![B](b)')
assert.equal(pair, 'Figure. A\n\n![](a)\n\nFigure. B\n\n![](b)')
assert.equal(convert(pair), pair)
const mixed = convert('![猫](a)\n\n![](b)')
assert.equal(convert(mixed), mixed)
const titleMode = { imgTitleCaption: true }
const blankTitle = convert('![猫](a "")', titleMode)
assert.equal(convert(blankTitle, titleMode), blankTitle)
const custom = { labelSet: { label: 'Example', joint: ':', space: ' ' } }
const customCaption = convert('![Map](a){#photo}', custom)
assert.equal(convert(customCaption, custom), customCaption)
console.log('Passed Markdown attribute integration tests.')
