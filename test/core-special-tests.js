export const runCoreSpecialTests = ({ runCoreTest, assert, setMarkdownImgAttrToPCaption }) => {
  runCoreTest('preserves CRLF line endings', () => {
    const src = 'Paragraph.\r\n\r\n![A caption](image.jpg)\r\n\r\nParagraph.'
    const expected = 'Paragraph.\r\n\r\nFigure. A caption\r\n\r\n![](image.jpg)\r\n\r\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src)
    assert.strictEqual(out, expected)
    assert.ok(out.includes('\r\n'))
    assert.ok(!out.includes('\n\n'))
  })

  runCoreTest('preserves mixed endings across math, code and repeated image conversion', () => {
    for (const marker of ['~~~', '```', '$$']) {
      const open = marker + (marker === '$$' ? ' \t' : 'md')
      const block = [open, '', '![Keep](a)', '', marker + ' text', '', '![Keep](b)', '', marker + marker[0]].join('\r\n')
      const input = block + '\n\n![A](a){#a}  \r\n\n![B](b)\n'
      const expected = block + '\n\nFigure. A\r\n\r\n![](a){#a}  \r\n\nFigure. B\r\n\r\n![](b)\n'
      assert.strictEqual(setMarkdownImgAttrToPCaption(input), expected)
      assert.strictEqual(setMarkdownImgAttrToPCaption(expected), expected)
    }
  })

  runCoreTest('checks a long title separator once and retains ambiguous image lines', () => {
    const gap = ' \t'.repeat(8192)
    const convert = src => setMarkdownImgAttrToPCaption(src, { imgTitleCaption: true })
    for (const title of ['"Text"', "'Text'", '(Text)']) {
      const src = '![A](a(b)' + gap + title + '){#pic}'
      const expected = 'Figure. Text\n\n![A](a(b)){#pic}'
      assert.strictEqual(convert(src), expected)
      assert.strictEqual(convert(expected), expected)
    }
    for (const value of ['x' + gap + '"open', 'x' + gap + "'open", 'x' + gap + '(extra))', gap + '"no href"']) {
      const src = '![A](' + value + ')'
      assert.strictEqual(convert(src), src)
    }
    assert.strictEqual(convert('![A](<a b>  "Text")'), 'Figure. Text\n\n![A](<a b>)')
  })

  runCoreTest('ignores non-boolean imgTitleCaption option', () => {
    const src = 'Paragraph.\n\n![ALT text](image.jpg "Title text")\n\nParagraph.'
    const expected = 'Paragraph.\n\nFigure. ALT text\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, { imgTitleCaption: 'false' })
    assert.strictEqual(out, expected)
  })

  runCoreTest('supports disabling both caption modes', () => {
    const src = 'Paragraph.\n\n![ALT text](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, { imgAltCaption: false, imgTitleCaption: false })
    assert.strictEqual(out, src)
  })

  runCoreTest('ignores non-boolean autoLangDetection option', () => {
    const src = '段落。\n\n![猫](image.jpg)\n\n段落。'
    const expected = '段落。\n\n図　猫\n\n![](image.jpg)\n\n段落。'
    const out = setMarkdownImgAttrToPCaption(src, {
      labelLang: 'en',
      autoLangDetection: 'false',
    })
    assert.strictEqual(out, expected)
  })

  runCoreTest('throws clear error when markdown is not a string', () => {
    assert.throws(
      () => setMarkdownImgAttrToPCaption(null),
      /markdown must be a string/,
    )
  })

  runCoreTest('trims caption text while preserving retained alt in title mode', () => {
    const src = 'Paragraph.\n\n![  ALT text  ](image.jpg "  Title text  ")\n\nParagraph.'
    const expected = 'Paragraph.\n\nFigure. Title text\n\n![  ALT text  ](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, { imgTitleCaption: true })
    assert.strictEqual(out, expected)
  })

  runCoreTest('trims caption text before existing label detection', () => {
    const src = 'Paragraph.\n\n![ Figure 1 ](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\nFigure 1\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src)
    assert.strictEqual(out, expected)
  })

  runCoreTest('keeps explicit non-en labelLang for ASCII auto detection', () => {
    const src = 'Paragraph.\n\n![Bonjour](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\nFig. Bonjour\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, {
      labelLang: 'fr',
      autoLangDetection: true,
      labelSet: {
        fr: { label: 'Fig', joint: '.', space: ' ' },
      },
    })
    assert.strictEqual(out, expected)
  })

  runCoreTest('keeps upstream script detection ahead of custom language fallback', () => {
    const src = 'Paragraph.\n\n![猫](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\n図　猫\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, {
      labelLang: 'fr',
      autoLangDetection: true,
      labelSet: {
        fr: { label: 'Fig', joint: '.', space: ' ' },
      },
    })
    assert.strictEqual(out, expected)
  })

  runCoreTest('uses p-captions preferred-language tie-break for generated labels', () => {
    const src = 'Paragraph.\n\n![Caption](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\n図　Caption\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, {
      labelLang: 'ja',
      autoLangDetection: true,
    })
    assert.strictEqual(out, expected)
  })

  runCoreTest('uses p-captions sentence boundary for generated-label language', () => {
    const src = 'Paragraph.\n\n![Caption. 猫](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\nFigure. Caption. 猫\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src)
    assert.strictEqual(out, expected)
  })

  runCoreTest('ignores misspelled lable labelSet key', () => {
    const src = 'Paragraph.\n\n![Caption](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\nFigure. Caption\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, {
      autoLangDetection: false,
      labelSet: { lable: 'Fig' },
    })
    assert.strictEqual(out, expected)
  })

  runCoreTest('does not duplicate a shared label joint and space', () => {
    const src = 'Paragraph.\n\n![Caption](image.jpg)\n\nParagraph.'
    const expected = 'Paragraph.\n\nFig Caption\n\n![](image.jpg)\n\nParagraph.'
    const out = setMarkdownImgAttrToPCaption(src, {
      autoLangDetection: false,
      labelSet: { label: 'Fig', joint: ' ', space: ' ' },
    })
    assert.strictEqual(out, expected)
  })
}
