export const runDomTests = async ({
  runDomTest,
  withDocument,
  withMutationObserver,
  assert,
  setImgFigureCaption,
  setMarkdownImgAttrToPCaption,
}) => {
  const findDirectFigcaption = (figure) => {
    for (const child of figure.childNodes) {
      if (child && child.nodeType === 1 && child.tagName === 'FIGCAPTION') {
        return child
      }
    }
    return null
  }

  await runDomTest('matches markdown output across caption option flows', async () => {
    const cases = [
      {
        alt: 'Caption',
        title: 'Title',
        option: {},
      },
      {
        alt: 'ALT text',
        title: 'Title caption',
        option: { imgTitleCaption: true },
      },
      {
        alt: '猫',
        title: '',
        option: { autoLangDetection: true },
      },
      {
        alt: 'Caption',
        title: '',
        option: { autoLangDetection: true, labelLang: 'ja' },
      },
      {
        alt: 'Caption',
        title: '',
        option: { autoLangDetection: false, labelLang: 'ja' },
      },
      {
        alt: 'Caption',
        title: '',
        option: {
          autoLangDetection: false,
          labelSet: { label: 'Fig', joint: ':', space: ' ' },
        },
      },
      {
        alt: 'Caption',
        title: '',
        option: {
          autoLangDetection: false,
          labelLang: 'fr',
          labelSet: {
            fr: { label: 'Fig', joint: '.', space: ' ' },
          },
        },
      },
      {
        alt: 'Figure A-1. Caption',
        title: '',
        option: {},
      },
    ]

    for (const testCase of cases) {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', testCase.alt)
        if (testCase.title) img.setAttribute('title', testCase.title)
        doc.body.appendChild(img)

        await setImgFigureCaption(testCase.option)

        const markdownTitle = testCase.title
          ? ` "${testCase.title}"`
          : ''
        const markdown = `![${testCase.alt}](image.jpg${markdownTitle})`
        const transformed = setMarkdownImgAttrToPCaption(markdown, testCase.option)
        const expectedCaption = transformed.slice(0, transformed.indexOf('\n\n'))
        const figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, expectedCaption)
      })
    }
  })

  await runDomTest('wraps image and caption', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgAltCaption: true })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
      const figcaption = figure.querySelector('figcaption')
      assert.ok(figcaption, 'figcaption should be created')
      assert.strictEqual(figcaption.textContent, 'Figure. Caption')
      assert.strictEqual(figure.childNodes[0].tagName, 'IMG')
      assert.strictEqual(img.getAttribute('alt'), '')
      assert.strictEqual(img.getAttribute('data-pcaption-alt-source'), null)
      assert.strictEqual(img.getAttribute('data-pcaption-title-source'), null)
    })
  })

  await runDomTest('updates existing caption', async () => {
    await withDocument(async (doc) => {
      const figure = doc.createElement('figure')
      const img = doc.createElement('img')
      img.setAttribute('alt', 'New caption')
      const caption = doc.createElement('figcaption')
      caption.textContent = 'Old caption'
      figure.appendChild(img)
      figure.appendChild(caption)
      doc.body.appendChild(figure)

      await setImgFigureCaption({ imgAltCaption: true })

      const figcaption = figure.querySelector('figcaption')
      assert.ok(figcaption, 'figcaption should exist')
      assert.strictEqual(figcaption.textContent, 'Figure. New caption')
      assert.strictEqual(img.getAttribute('alt'), '')
    })
  })

  await runDomTest('preserves p-captions compound and alphanumeric image labels', async () => {
    await withDocument(async (doc) => {
      const captions = [
        'Figure 1.2. Compound number',
        'Figure A-1. Alphanumeric number',
        '図A-1　英数字番号',
      ]
      const images = []
      for (const captionText of captions) {
        const img = doc.createElement('img')
        img.setAttribute('alt', captionText)
        doc.body.appendChild(img)
        images.push(img)
      }

      await setImgFigureCaption({ imgAltCaption: true })

      for (let index = 0; index < images.length; index++) {
        const img = images[index]
        const figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, captions[index])
        assert.strictEqual(img.getAttribute('alt'), '')
      }
    })
  })

  await runDomTest('keeps label-only caption when blank', async () => {
    await withDocument(async (doc) => {
      const figure = doc.createElement('figure')
      const img = doc.createElement('img')
      img.setAttribute('alt', '')
      const caption = doc.createElement('figcaption')
      caption.textContent = 'To remove'
      figure.appendChild(img)
      figure.appendChild(caption)
      doc.body.appendChild(figure)

      await setImgFigureCaption({ imgAltCaption: true })

      const figcaption = figure.querySelector('figcaption')
      assert.ok(figcaption, 'figcaption should exist')
      assert.strictEqual(figcaption.textContent, 'Figure.')
    })
  })

  await runDomTest('uses title caption and clears title attribute', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'ALT text')
      img.setAttribute('title', 'A title caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgTitleCaption: true, autoLangDetection: false, labelLang: 'en' })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
      const figcaption = figure.querySelector('figcaption')
      assert.ok(figcaption, 'figcaption should be created')
      assert.strictEqual(figcaption.textContent, 'Figure. A title caption')
      assert.strictEqual(img.getAttribute('alt'), 'ALT text')
      assert.strictEqual(img.getAttribute('title'), null)
    })
  })

  await runDomTest('switching from title to alt mode restores the source title', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'ALT caption')
      img.setAttribute('title', 'Title caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgTitleCaption: true })
      assert.strictEqual(img.getAttribute('alt'), 'ALT caption')
      assert.strictEqual(img.getAttribute('title'), null)
      assert.strictEqual(
        img.closest('figure').querySelector('figcaption').textContent,
        'Figure. Title caption',
      )

      await setImgFigureCaption({ imgAltCaption: true, imgTitleCaption: false })
      assert.strictEqual(img.getAttribute('alt'), '')
      assert.strictEqual(img.getAttribute('title'), 'Title caption')
      assert.strictEqual(
        img.closest('figure').querySelector('figcaption').textContent,
        'Figure. ALT caption',
      )

      await setImgFigureCaption({ imgTitleCaption: true })
      assert.strictEqual(img.getAttribute('alt'), 'ALT caption')
      assert.strictEqual(img.getAttribute('title'), null)
      assert.strictEqual(
        img.closest('figure').querySelector('figcaption').textContent,
        'Figure. Title caption',
      )
    })
  })

  await runDomTest('mode switching respects empty edits on unowned source attributes', async () => {
    await withDocument(async (doc) => {
      const altModeImage = doc.createElement('img')
      altModeImage.setAttribute('alt', 'ALT caption')
      altModeImage.setAttribute('title', 'Title caption')
      doc.body.appendChild(altModeImage)

      await setImgFigureCaption({ imgAltCaption: true })
      altModeImage.setAttribute('title', '')
      await setImgFigureCaption({ imgTitleCaption: true })

      assert.strictEqual(
        altModeImage.closest('figure').querySelector('figcaption').textContent,
        'Figure.',
      )
      assert.strictEqual(altModeImage.getAttribute('alt'), 'ALT caption')

      const titleModeImage = doc.createElement('img')
      titleModeImage.setAttribute('alt', 'Second ALT')
      titleModeImage.setAttribute('title', 'Second title')
      doc.body.appendChild(titleModeImage)

      await setImgFigureCaption({ imgTitleCaption: true })
      titleModeImage.setAttribute('alt', '')
      await setImgFigureCaption({ imgAltCaption: true })

      assert.strictEqual(
        titleModeImage.closest('figure').querySelector('figcaption').textContent,
        'Figure.',
      )
      assert.strictEqual(titleModeImage.getAttribute('title'), 'Second title')
    })
  })

  await runDomTest('trims caption text while preserving retained alt whitespace in title mode', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', '  ALT text  ')
      img.setAttribute('title', '  Title text  ')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgTitleCaption: true, autoLangDetection: false, labelLang: 'en' })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
      const figcaption = figure.querySelector('figcaption')
      assert.ok(figcaption, 'figcaption should be created')
      assert.strictEqual(figcaption.textContent, 'Figure. Title text')
      assert.strictEqual(img.getAttribute('alt'), '  ALT text  ')
      assert.strictEqual(img.getAttribute('title'), null)
    })
  })

  await runDomTest('ignores non-boolean imgTitleCaption option', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'ALT text')
      img.setAttribute('title', 'Title text')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgTitleCaption: 'false', autoLangDetection: false, labelLang: 'en' })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
      const figcaption = figure.querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, 'Figure. ALT text')
      assert.strictEqual(img.getAttribute('alt'), '')
      assert.strictEqual(img.getAttribute('title'), 'Title text')
    })
  })

  await runDomTest('ignores non-boolean imgAltCaption option', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgAltCaption: 'false', imgTitleCaption: false })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
      const figcaption = figure.querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, 'Figure. Caption')
      assert.strictEqual(img.getAttribute('alt'), '')
    })
  })

  await runDomTest('skips processing when both caption modes are disabled', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

      const figure = doc.body.querySelector('figure')
      assert.strictEqual(figure, null)
      assert.strictEqual(img.getAttribute('alt'), 'Caption')
    })
  })

  await runDomTest('disabling caption modes restores helper-created figure and source attributes', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgAltCaption: true })
      assert.ok(img.closest('figure'), 'figure should be created')
      assert.strictEqual(img.getAttribute('alt'), '')

      await setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

      assert.strictEqual(img.closest('figure'), null)
      assert.strictEqual(doc.body.querySelector('figure'), null)
      assert.strictEqual(img.getAttribute('alt'), 'Caption')
    })
  })

  await runDomTest('disabling preserves external edits to both image attributes', async () => {
    for (const imgTitleCaption of [true, false]) {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Old alt')
        img.setAttribute('title', 'Old title')
        doc.body.appendChild(img)
        const enable = () => setImgFigureCaption({ imgTitleCaption })
        const disable = () => setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

        await enable()
        const visible = imgTitleCaption ? 'alt' : 'title'
        img.setAttribute(visible, 'External')
        await disable()
        assert.strictEqual(img.getAttribute(visible), 'External')
        assert.strictEqual(img.getAttribute(imgTitleCaption ? 'title' : 'alt'), imgTitleCaption ? 'Old title' : 'Old alt')

        await enable()
        img.removeAttribute('alt')
        img.setAttribute('title', '')
        await disable()
        assert.strictEqual(img.getAttribute('alt'), null)
        assert.strictEqual(img.getAttribute('title'), '')
      })
    }
  })

  await runDomTest('standalone detection reuses the collected images and their source attributes', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', '猫')
      doc.body.appendChild(img)
      let reads = 0
      let queries = 0
      const read = img.getAttribute.bind(img)
      const query = doc.querySelectorAll.bind(doc)
      img.getAttribute = name => { reads++; return read(name) }
      doc.querySelectorAll = selector => { queries++; return query(selector) }
      await setImgFigureCaption({ scope: 'standalone' })
      assert.strictEqual(queries, 1)
      assert.strictEqual(reads, 2)
      assert.strictEqual(img.closest('figure').querySelector('figcaption').textContent, '図　猫')
    })
  })

  await runDomTest('re-enabling captions starts from the restored DOM source', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Old caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgAltCaption: true })
      await setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

      img.setAttribute('alt', '')
      await setImgFigureCaption({ imgAltCaption: true })

      const figcaption = img.closest('figure').querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, 'Figure.')
    })
  })

  await runDomTest('disabling caption modes restores existing figure caption text', async () => {
    await withDocument(async (doc) => {
      const figure = doc.createElement('figure')
      const img = doc.createElement('img')
      img.setAttribute('alt', 'New caption')
      const caption = doc.createElement('figcaption')
      caption.textContent = 'Original caption'
      figure.appendChild(img)
      figure.appendChild(caption)
      doc.body.appendChild(figure)

      await setImgFigureCaption({ imgAltCaption: true })
      assert.strictEqual(caption.textContent, 'Figure. New caption')
      assert.strictEqual(img.getAttribute('alt'), '')

      await setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

      assert.strictEqual(img.closest('figure'), figure)
      assert.strictEqual(caption.textContent, 'Original caption')
      assert.strictEqual(img.getAttribute('alt'), 'New caption')
    })
  })

  await runDomTest('disabling caption modes restores title mode attributes', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Alt text')
      img.setAttribute('title', 'Title caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({
        imgTitleCaption: true,
        autoLangDetection: false,
        labelLang: 'en',
      })
      assert.strictEqual(img.getAttribute('alt'), 'Alt text')
      assert.strictEqual(img.getAttribute('title'), null)

      await setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

      assert.strictEqual(img.closest('figure'), null)
      assert.strictEqual(img.getAttribute('alt'), 'Alt text')
      assert.strictEqual(img.getAttribute('title'), 'Title caption')
    })
  })

  await runDomTest('disabling caption modes restores empty source attribute presence', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Alt text')
      img.setAttribute('title', '')
      doc.body.appendChild(img)

      await setImgFigureCaption({
        imgTitleCaption: true,
        autoLangDetection: false,
        labelLang: 'en',
      })
      assert.strictEqual(img.getAttribute('title'), null)

      await setImgFigureCaption({ imgAltCaption: false, imgTitleCaption: false })

      assert.strictEqual(img.hasAttribute('title'), true)
      assert.strictEqual(img.getAttribute('title'), '')
    })
  })

  await runDomTest('updates only direct figcaption inside existing figure', async () => {
    await withDocument(async (doc) => {
      const figure = doc.createElement('figure')
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      const wrapper = doc.createElement('div')
      const nestedCaption = doc.createElement('figcaption')
      nestedCaption.textContent = 'Nested caption'
      wrapper.appendChild(nestedCaption)
      figure.appendChild(img)
      figure.appendChild(wrapper)
      doc.body.appendChild(figure)

      await setImgFigureCaption({ imgAltCaption: true })

      const directCaption = findDirectFigcaption(figure)
      assert.ok(directCaption, 'direct figcaption should be created')
      assert.notStrictEqual(directCaption, nestedCaption)
      assert.strictEqual(directCaption.textContent, 'Figure. Caption')
      assert.strictEqual(nestedCaption.textContent, 'Nested caption')
    })
  })

  await runDomTest('scope figure-only processes only images inside figure', async () => {
    await withDocument(async (doc) => {
      const outside = doc.createElement('img')
      outside.setAttribute('alt', 'Outside')
      doc.body.appendChild(outside)

      const figure = doc.createElement('figure')
      const inside = doc.createElement('img')
      inside.setAttribute('alt', 'Inside')
      figure.appendChild(inside)
      doc.body.appendChild(figure)

      await setImgFigureCaption({ imgAltCaption: true, scope: 'figure-only' })

      const outsideFigure = outside.closest('figure')
      assert.strictEqual(outsideFigure, null)
      assert.strictEqual(outside.getAttribute('alt'), 'Outside')

      const figcaption = figure.querySelector('figcaption')
      assert.ok(figcaption, 'figcaption should be created for inside image')
      assert.strictEqual(figcaption.textContent, 'Figure. Inside')
      assert.strictEqual(inside.getAttribute('alt'), '')
    })
  })

  await runDomTest('scope standalone skips inline-like sibling content', async () => {
    await withDocument(async (doc) => {
      const standaloneContainer = doc.createElement('p')
      const standaloneImg = doc.createElement('img')
      standaloneImg.setAttribute('alt', 'Standalone')
      standaloneContainer.appendChild(standaloneImg)
      doc.body.appendChild(standaloneContainer)

      const inlineContainer = doc.createElement('p')
      const inlineImg = doc.createElement('img')
      inlineImg.setAttribute('alt', 'Inline')
      const sibling = doc.createElement('span')
      sibling.textContent = 'text'
      inlineContainer.appendChild(inlineImg)
      inlineContainer.appendChild(sibling)
      doc.body.appendChild(inlineContainer)

      await setImgFigureCaption({ imgAltCaption: true, scope: 'standalone' })

      const standaloneFigure = standaloneContainer.querySelector('figure')
      assert.ok(standaloneFigure, 'standalone image should be wrapped')
      const standaloneCaption = standaloneFigure.querySelector('figcaption')
      assert.strictEqual(standaloneCaption.textContent, 'Figure. Standalone')

      const inlineFigure = inlineContainer.querySelector('figure')
      assert.strictEqual(inlineFigure, null)
      assert.strictEqual(inlineImg.getAttribute('alt'), 'Inline')
    })
  })

  await runDomTest('scope standalone ignores empty text nodes', async () => {
    await withDocument(async (doc) => {
      const container = doc.createElement('p')
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Standalone')
      container.appendChild({ nodeType: 3, textContent: '', parentNode: null })
      container.appendChild(img)
      doc.body.appendChild(container)

      await setImgFigureCaption({ imgAltCaption: true, scope: 'standalone' })

      const figure = container.querySelector('figure')
      assert.ok(figure, 'empty text should not make an image inline-like')
      assert.strictEqual(
        figure.querySelector('figcaption').textContent,
        'Figure. Standalone',
      )
    })
  })

  await runDomTest('applies custom figureClass', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgAltCaption: true, figureClass: 'custom-figure' })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
      assert.strictEqual(figure.className, 'custom-figure')
    })
  })

  await runDomTest('applies labelSet override in DOM helper', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({
        imgAltCaption: true,
        autoLangDetection: false,
        labelLang: 'en',
        labelSet: { label: 'Fig', joint: ':', space: ' ' },
      })

      const figcaption = img.closest('figure').querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, 'Fig: Caption')
    })
  })

  await runDomTest('readMeta can disable caption conversion', async () => {
    await withDocument(async (doc) => {
      const meta = doc.createElement('meta')
      meta.setAttribute('name', 'markdown-frontmatter')
      meta.setAttribute('content', JSON.stringify({ imgAltCaption: false, imgTitleCaption: false }))
      doc.body.appendChild(meta)

      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ readMeta: true })

      const figure = doc.body.querySelector('figure')
      assert.strictEqual(figure, null)
    })
  })

  await runDomTest('explicit options override readMeta flags', async () => {
    await withDocument(async (doc) => {
      const meta = doc.createElement('meta')
      meta.setAttribute('name', 'markdown-frontmatter')
      meta.setAttribute('content', JSON.stringify({ imgAltCaption: false, imgTitleCaption: false }))
      doc.body.appendChild(meta)

      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ readMeta: true, imgAltCaption: true })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
    })
  })

  await runDomTest('non-boolean explicit options do not block readMeta booleans', async () => {
    await withDocument(async (doc) => {
      const meta = doc.createElement('meta')
      meta.setAttribute('name', 'markdown-frontmatter')
      meta.setAttribute('content', JSON.stringify({ imgAltCaption: false, imgTitleCaption: false }))
      doc.body.appendChild(meta)

      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ readMeta: true, imgAltCaption: 'false' })

      const figure = doc.body.querySelector('figure')
      assert.strictEqual(figure, null)
    })
  })

  await runDomTest('parses readMeta when content uses &quot;', async () => {
    await withDocument(async (doc) => {
      const meta = doc.createElement('meta')
      meta.setAttribute('name', 'markdown-frontmatter')
      meta.setAttribute('content', '{&quot;imgAltCaption&quot;:false,&quot;imgTitleCaption&quot;:false}')
      doc.body.appendChild(meta)

      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ readMeta: true })

      const figure = doc.body.querySelector('figure')
      assert.strictEqual(figure, null)
    })
  })

  await runDomTest('readMeta can use _extensionSettings fallback', async () => {
    await withDocument(async (doc) => {
      const meta = doc.createElement('meta')
      meta.setAttribute('name', 'markdown-frontmatter')
      meta.setAttribute('content', JSON.stringify({
        _extensionSettings: { imgAltCaption: false, imgTitleCaption: false },
      }))
      doc.body.appendChild(meta)

      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ readMeta: true })

      const figure = doc.body.querySelector('figure')
      assert.strictEqual(figure, null)
    })
  })

  await runDomTest('readMeta ignores non-boolean values', async () => {
    await withDocument(async (doc) => {
      const meta = doc.createElement('meta')
      meta.setAttribute('name', 'markdown-frontmatter')
      meta.setAttribute('content', JSON.stringify({ imgAltCaption: 'false' }))
      doc.body.appendChild(meta)

      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({ readMeta: true })

      const figure = doc.body.querySelector('figure')
      assert.ok(figure, 'figure should be created')
    })
  })

  await runDomTest('title mode falls back to alt for auto language detection when title is empty', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', '猫')
      img.setAttribute('title', '')
      doc.body.appendChild(img)

      await setImgFigureCaption({ imgTitleCaption: true, autoLangDetection: true })

      const figcaption = img.closest('figure').querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, '図')
      assert.strictEqual(img.getAttribute('alt'), '猫')
    })
  })

  await runDomTest('auto language detection keeps explicit non-en labelLang for ASCII text', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Bonjour')
      doc.body.appendChild(img)

      await setImgFigureCaption({
        imgAltCaption: true,
        autoLangDetection: true,
        labelLang: 'fr',
        labelSet: {
          fr: { label: 'Fig', joint: '.', space: ' ' },
        },
      })

      const figcaption = img.closest('figure').querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, 'Fig. Bonjour')
    })
  })

  await runDomTest('uses p-captions preferred-language tie-break in DOM helper', async () => {
    await withDocument(async (doc) => {
      const img = doc.createElement('img')
      img.setAttribute('alt', 'Caption')
      doc.body.appendChild(img)

      await setImgFigureCaption({
        imgAltCaption: true,
        autoLangDetection: true,
        labelLang: 'ja',
      })

      const figcaption = img.closest('figure').querySelector('figcaption')
      assert.strictEqual(figcaption.textContent, '図　Caption')
    })
  })

  await runDomTest('observe mode does not miss external alt updates right after init', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Initial')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })

        const observer = ObserverClass.instances[0]
        assert.strictEqual(observer.observeCallCount, 1)
        assert.strictEqual(observer.disconnectCallCount, 0)
        img.setAttribute('alt', 'External')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        const figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. External')
        assert.strictEqual(observer.disconnectCallCount, 1)
        assert.strictEqual(observer.observeCallCount, 2)
        assert.strictEqual(observer.disconnected, false)
      })
    })
  })

  await runDomTest('observe mode treats an immediate empty alt write as external', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Initial')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })

        const observer = ObserverClass.instances[0]
        img.setAttribute('alt', '')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        await setImgFigureCaption({
          imgAltCaption: false,
          imgTitleCaption: false,
          observe: false,
        })
        assert.strictEqual(img.getAttribute('alt'), '')
      })
    })
  })

  await runDomTest('restore uses latest externally synced source attribute', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Initial')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })

        const observer = ObserverClass.instances[0]
        img.setAttribute('alt', 'External')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        const figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. External')
        assert.strictEqual(img.getAttribute('alt'), '')

        await setImgFigureCaption({
          imgAltCaption: false,
          imgTitleCaption: false,
          observe: false,
        })

        assert.strictEqual(img.closest('figure'), null)
        assert.strictEqual(img.getAttribute('alt'), 'External')
      })
    })
  })

  await runDomTest('observe mode keeps childList observation enabled by default', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })

        const observer = ObserverClass.instances[0]
        assert.ok(observer.observeOptions, 'observe options should exist')
        assert.strictEqual(observer.observeOptions.childList, true)
      })
    })
  })

  await runDomTest('observe mode respects observeAttributes for image attribute mutations', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'ALT text')
        img.setAttribute('title', 'Initial title')
        doc.body.appendChild(img)

        await setImgFigureCaption({
          imgTitleCaption: true,
          autoLangDetection: false,
          observe: true,
          observeAttributes: ['title'],
        })

        const observer = ObserverClass.instances[0]
        assert.deepStrictEqual(observer.observeOptions.attributeFilter, ['title'])

        img.setAttribute('alt', 'Changed alt')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        let figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Initial title')

        img.setAttribute('title', 'Changed title')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'title',
          },
        ])

        figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Changed title')
      })
    })
  })

  await runDomTest('observe mode can disable meta content attribute observation', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const meta = doc.createElement('meta')
        meta.setAttribute('name', 'markdown-frontmatter')
        meta.setAttribute('content', JSON.stringify({ imgAltCaption: false }))
        doc.body.appendChild(meta)

        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({
          readMeta: true,
          observe: true,
          observeMetaContent: false,
        })
        assert.strictEqual(doc.body.querySelector('figure'), null)

        const observer = ObserverClass.instances[0]
        assert.deepStrictEqual(observer.observeOptions.attributeFilter, ['alt', 'title'])

        meta.setAttribute('content', JSON.stringify({ imgAltCaption: true }))
        observer.trigger([
          {
            type: 'attributes',
            target: meta,
            attributeName: 'content',
          },
        ])

        assert.strictEqual(doc.body.querySelector('figure'), null)
      })
    })
  })

  await runDomTest('readMeta cache reuses parse result until meta content changes', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const meta = doc.createElement('meta')
        meta.setAttribute('name', 'markdown-frontmatter')
        meta.setAttribute('content', JSON.stringify({ imgAltCaption: false }))
        doc.body.appendChild(meta)

        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        const originalParse = JSON.parse
        let parseCount = 0
        JSON.parse = (...args) => {
          parseCount++
          return originalParse(...args)
        }

        try {
          await setImgFigureCaption({ readMeta: true, observe: true })
          assert.strictEqual(parseCount, 1)

          const observer = ObserverClass.instances[0]
          img.setAttribute('alt', 'Caption updated')
          observer.trigger([
            {
              type: 'attributes',
              target: img,
              attributeName: 'alt',
            },
          ])
          assert.strictEqual(parseCount, 1)

          meta.setAttribute('content', JSON.stringify({ imgAltCaption: true }))
          observer.trigger([
            {
              type: 'attributes',
              target: meta,
              attributeName: 'content',
            },
          ])
          assert.strictEqual(parseCount, 2)

          const figure = doc.body.querySelector('figure')
          assert.ok(figure, 'figure should be created after meta content update')
        } finally {
          JSON.parse = originalParse
        }
      })
    })
  })

  await runDomTest('observe mode can disable childList handling', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const container = doc.createElement('p')
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        const sibling = doc.createElement('span')
        sibling.textContent = 'x'
        container.appendChild(img)
        container.appendChild(sibling)
        doc.body.appendChild(container)

        await setImgFigureCaption({
          imgAltCaption: true,
          scope: 'standalone',
          observe: true,
          observeChildList: false,
        })
        assert.strictEqual(container.querySelector('figure'), null)

        const observer = ObserverClass.instances[0]
        assert.strictEqual(observer.observeOptions.childList, undefined)

        container.removeChild(sibling)
        observer.trigger([
          {
            type: 'childList',
            target: container,
            addedNodes: [],
            removedNodes: [sibling],
          },
        ])

        assert.strictEqual(container.querySelector('figure'), null)
      })
    })
  })

  await runDomTest('observe mode supports quiet-period debounce', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Initial')
        doc.body.appendChild(img)

        await setImgFigureCaption({
          imgAltCaption: true,
          observe: true,
          observeDebounceMs: 40,
        })

        const observer = ObserverClass.instances[0]
        img.setAttribute('alt', 'First')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        await new Promise((resolve) => setTimeout(resolve, 10))
        img.setAttribute('alt', 'Second')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        let figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Initial')

        await new Promise((resolve) => setTimeout(resolve, 20))
        figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Initial')

        await new Promise((resolve) => setTimeout(resolve, 50))
        figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Second')
      })
    })
  })

  await runDomTest('observe mode clears pending debounce timer when observe is disabled', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Initial')
        doc.body.appendChild(img)

        await setImgFigureCaption({
          imgAltCaption: true,
          observe: true,
          observeDebounceMs: 40,
        })

        const observer = ObserverClass.instances[0]
        img.setAttribute('alt', 'Pending')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        await setImgFigureCaption({
          imgAltCaption: false,
          imgTitleCaption: false,
          observe: false,
        })

        await new Promise((resolve) => setTimeout(resolve, 70))
        assert.strictEqual(img.closest('figure'), null)
        assert.strictEqual(img.getAttribute('alt'), 'Pending')
      })
    })
  })

  await runDomTest('stale animation-frame work cannot reprocess after observe is disabled', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const hadCancelAnimationFrame = Object.prototype.hasOwnProperty.call(
          global,
          'cancelAnimationFrame',
        )
        const previousCancelAnimationFrame = global.cancelAnimationFrame
        let scheduledFrame = null
        global.requestAnimationFrame = (callback) => {
          scheduledFrame = callback
          return 1
        }
        delete global.cancelAnimationFrame

        try {
          const img = doc.createElement('img')
          img.setAttribute('alt', 'Initial')
          doc.body.appendChild(img)

          await setImgFigureCaption({
            imgAltCaption: true,
            observe: true,
          })

          const observer = ObserverClass.instances[0]
          img.setAttribute('alt', 'Pending')
          observer.trigger([
            {
              type: 'attributes',
              target: img,
              attributeName: 'alt',
            },
          ])
          assert.strictEqual(typeof scheduledFrame, 'function')

          await setImgFigureCaption({
            imgAltCaption: false,
            imgTitleCaption: false,
            observe: false,
          })
          assert.strictEqual(img.closest('figure'), null)
          assert.strictEqual(img.getAttribute('alt'), 'Pending')

          scheduledFrame()
          assert.strictEqual(img.closest('figure'), null)
          assert.strictEqual(img.getAttribute('alt'), 'Pending')
        } finally {
          if (hadCancelAnimationFrame) {
            global.cancelAnimationFrame = previousCancelAnimationFrame
          } else {
            delete global.cancelAnimationFrame
          }
        }
      })
    })
  })

  await runDomTest('observe mode clears pending debounce timer when observer is replaced', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Initial')
        doc.body.appendChild(img)

        await setImgFigureCaption({
          imgAltCaption: true,
          observe: true,
          observeDebounceMs: 40,
        })

        const firstObserver = ObserverClass.instances[0]
        img.setAttribute('alt', 'Pending')
        firstObserver.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        await setImgFigureCaption({
          imgAltCaption: false,
          imgTitleCaption: false,
          observe: true,
          observeDebounceMs: 0,
        })

        assert.strictEqual(firstObserver.disconnected, true)
        await new Promise((resolve) => setTimeout(resolve, 70))

        assert.strictEqual(img.closest('figure'), null)
        assert.strictEqual(img.getAttribute('alt'), 'Pending')
      })
    })
  })

  await runDomTest('observe mode respects scope for attribute mutations', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const standaloneContainer = doc.createElement('p')
        const standalone = doc.createElement('img')
        standalone.setAttribute('alt', 'Standalone')
        standaloneContainer.appendChild(standalone)
        doc.body.appendChild(standaloneContainer)

        const inlineContainer = doc.createElement('p')
        const inline = doc.createElement('img')
        inline.setAttribute('alt', 'Inline')
        inlineContainer.appendChild(inline)
        inlineContainer.appendChild(doc.createElement('span'))
        doc.body.appendChild(inlineContainer)

        await setImgFigureCaption({ imgAltCaption: true, scope: 'standalone', observe: true })
        assert.strictEqual(inline.closest('figure'), null)

        const observer = ObserverClass.instances[0]
        inline.setAttribute('alt', 'Inline changed')
        observer.trigger([
          {
            type: 'attributes',
            target: inline,
            attributeName: 'alt',
          },
        ])

        assert.strictEqual(inline.closest('figure'), null)
        const standaloneCaption = standalone.closest('figure').querySelector('figcaption')
        assert.strictEqual(standaloneCaption.textContent, 'Figure. Standalone')
      })
    })
  })

  await runDomTest('observe mode rechecks standalone scope on sibling childList changes', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const container = doc.createElement('p')
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        const sibling = doc.createElement('span')
        sibling.textContent = 'x'
        container.appendChild(img)
        container.appendChild(sibling)
        doc.body.appendChild(container)

        await setImgFigureCaption({ imgAltCaption: true, scope: 'standalone', observe: true })
        assert.strictEqual(container.querySelector('figure'), null)

        const observer = ObserverClass.instances[0]
        container.removeChild(sibling)
        observer.trigger([
          {
            type: 'childList',
            target: container,
            addedNodes: [],
            removedNodes: [sibling],
          },
        ])

        const figure = container.querySelector('figure')
        assert.ok(figure, 'figure should be created after sibling removal')
        const figcaption = figure.querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Caption')
      })
    })
  })

  await runDomTest('observe mode reprocesses when meta frontmatter content changes', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const meta = doc.createElement('meta')
        meta.setAttribute('name', 'markdown-frontmatter')
        meta.setAttribute('content', JSON.stringify({ imgAltCaption: false }))
        doc.body.appendChild(meta)

        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ readMeta: true, observe: true })
        assert.strictEqual(doc.body.querySelector('figure'), null)

        const observer = ObserverClass.instances[0]
        meta.setAttribute('content', JSON.stringify({ imgAltCaption: true }))
        observer.trigger([
          {
            type: 'attributes',
            target: meta,
            attributeName: 'content',
          },
        ])

        const figure = doc.body.querySelector('figure')
        assert.ok(figure, 'figure should be created after meta content update')
        const figcaption = figure.querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure. Caption')
      })
    })
  })

  await runDomTest('observe mode restores title when meta switches to alt captions', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const meta = doc.createElement('meta')
        meta.setAttribute('name', 'markdown-frontmatter')
        meta.setAttribute('content', JSON.stringify({
          imgAltCaption: false,
          imgTitleCaption: true,
        }))
        doc.body.appendChild(meta)

        const img = doc.createElement('img')
        img.setAttribute('alt', 'ALT caption')
        img.setAttribute('title', 'Title caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ readMeta: true, observe: true })
        assert.strictEqual(img.getAttribute('title'), null)
        assert.strictEqual(
          img.closest('figure').querySelector('figcaption').textContent,
          'Figure. Title caption',
        )

        const observer = ObserverClass.instances[0]
        meta.setAttribute('content', JSON.stringify({
          imgAltCaption: true,
          imgTitleCaption: false,
        }))
        observer.trigger([
          {
            type: 'attributes',
            target: meta,
            attributeName: 'content',
          },
        ])

        assert.strictEqual(img.getAttribute('alt'), '')
        assert.strictEqual(img.getAttribute('title'), 'Title caption')
        assert.strictEqual(
          img.closest('figure').querySelector('figcaption').textContent,
          'Figure. ALT caption',
        )
      })
    })
  })

  await runDomTest('observe mode restores helper changes when readMeta disables captions', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const meta = doc.createElement('meta')
        meta.setAttribute('name', 'markdown-frontmatter')
        meta.setAttribute('content', JSON.stringify({ imgAltCaption: true }))
        doc.body.appendChild(meta)

        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ readMeta: true, observe: true })
        const figure = img.closest('figure')
        assert.ok(figure, 'figure should be created before meta disables captions')
        assert.strictEqual(img.getAttribute('alt'), '')

        const observer = ObserverClass.instances[0]
        meta.setAttribute('content', JSON.stringify({ imgAltCaption: false, imgTitleCaption: false }))
        observer.trigger([
          {
            type: 'attributes',
            target: meta,
            attributeName: 'content',
          },
        ])

        assert.strictEqual(img.closest('figure'), null)
        assert.strictEqual(doc.body.querySelector('figure'), null)
        assert.strictEqual(img.getAttribute('alt'), 'Caption')
      })
    })
  })

  await runDomTest('replaces previous observer on repeated observe calls', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })
        assert.strictEqual(ObserverClass.instances.length, 1)
        const firstObserver = ObserverClass.instances[0]
        assert.strictEqual(firstObserver.disconnected, false)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })
        assert.strictEqual(ObserverClass.instances.length, 2)
        assert.strictEqual(firstObserver.disconnected, true)
      })
    })
  })

  await runDomTest('disconnects observer when observe is disabled', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })
        assert.strictEqual(ObserverClass.instances.length, 1)
        const firstObserver = ObserverClass.instances[0]
        assert.strictEqual(firstObserver.disconnected, false)

        await setImgFigureCaption({ imgAltCaption: true, observe: false })
        assert.strictEqual(firstObserver.disconnected, true)
      })
    })
  })

  await runDomTest('re-detects language when first image changes in observe mode', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const imgJa = doc.createElement('img')
        imgJa.setAttribute('alt', '猫')
        const imgEn = doc.createElement('img')
        imgEn.setAttribute('alt', 'Dog')
        doc.body.appendChild(imgJa)
        doc.body.appendChild(imgEn)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })

        const jaBefore = imgJa.closest('figure').querySelector('figcaption')
        const enBefore = imgEn.closest('figure').querySelector('figcaption')
        assert.strictEqual(jaBefore.textContent, '図　猫')
        assert.strictEqual(enBefore.textContent, '図　Dog')

        const observer = ObserverClass.instances[0]
        const imgFirst = doc.createElement('img')
        imgFirst.setAttribute('alt', 'Cat')
        doc.body.insertBefore(imgFirst, doc.body.childNodes[0])
        observer.trigger([{ type: 'childList', addedNodes: [imgFirst], removedNodes: [] }])

        const firstCaption = imgFirst.closest('figure').querySelector('figcaption')
        const jaAfter = imgJa.closest('figure').querySelector('figcaption')
        const enAfter = imgEn.closest('figure').querySelector('figcaption')
        assert.strictEqual(firstCaption.textContent, 'Figure. Cat')
        assert.strictEqual(jaAfter.textContent, 'Figure. 猫')
        assert.strictEqual(enAfter.textContent, 'Figure. Dog')
      })
    })
  })

  await runDomTest('syncs source when alt is externally cleared in observe mode', async () => {
    await withMutationObserver(async (ObserverClass) => {
      await withDocument(async (doc) => {
        const img = doc.createElement('img')
        img.setAttribute('alt', 'Caption')
        doc.body.appendChild(img)

        await setImgFigureCaption({ imgAltCaption: true, observe: true })
        await new Promise((resolve) => setTimeout(resolve, 0))

        const observer = ObserverClass.instances[0]
        img.setAttribute('alt', '')
        observer.trigger([
          {
            type: 'attributes',
            target: img,
            attributeName: 'alt',
          },
        ])

        const figcaption = img.closest('figure').querySelector('figcaption')
        assert.strictEqual(figcaption.textContent, 'Figure.')
      })
    })
  })
}
