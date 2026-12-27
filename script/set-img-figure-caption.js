import {
  buildCaptionText,
  getCaptionDetectionText,
  getCaptionSourceText,
  normalizeCaptionRuntimeOption,
  resolveLabelConfig,
  whitespaceOnlyReg,
} from './caption-common.js'

const activeObserverByDocument = new WeakMap()
const sourceStateByImage = new WeakMap()

const disconnectObserverState = (state) => {
  if (!state) return
  if (typeof state.cancelPending === 'function') {
    state.cancelPending()
  }
  if (state.observer && typeof state.observer.disconnect === 'function') {
    state.observer.disconnect()
  }
}

const normalizeScope = (value) => {
  if (typeof value !== 'string') return 'all'
  const normalized = value.trim().toLowerCase()
  if (normalized === 'all' || normalized === 'standalone' || normalized === 'figure-only') {
    return normalized
  }
  return 'all'
}

const normalizeObserveAttributes = (value) => {
  if (!Array.isArray(value)) return null
  let hasAlt = false
  let hasTitle = false
  for (const item of value) {
    if (typeof item !== 'string') continue
    const attrName = item.trim().toLowerCase()
    if (attrName === 'alt') {
      hasAlt = true
      continue
    }
    if (attrName === 'title') {
      hasTitle = true
    }
    if (hasAlt && hasTitle) break
  }
  const attrs = []
  if (hasAlt) attrs.push('alt')
  if (hasTitle) attrs.push('title')
  return attrs
}

const normalizeRuntimeOption = (option = {}) => {
  const opt = normalizeCaptionRuntimeOption(option, {
    figureClass: 'f-img',
    readMeta: false,
    observe: false,
    scope: 'all',
    observeAttributes: ['alt', 'title'],
    observeMetaContent: true,
    observeChildList: true,
    observeDebounceMs: 0,
  })
  if (!option || typeof option !== 'object') return opt

  if (typeof option.readMeta === 'boolean') {
    opt.readMeta = option.readMeta
  }
  if (typeof option.observe === 'boolean') {
    opt.observe = option.observe
  }
  if (typeof option.observeMetaContent === 'boolean') {
    opt.observeMetaContent = option.observeMetaContent
  }
  if (typeof option.observeChildList === 'boolean') {
    opt.observeChildList = option.observeChildList
  }
  if (typeof option.observeDebounceMs === 'number' &&
      Number.isFinite(option.observeDebounceMs) &&
      option.observeDebounceMs >= 0) {
    opt.observeDebounceMs = Math.floor(option.observeDebounceMs)
  }
  if (Object.prototype.hasOwnProperty.call(option, 'scope')) {
    opt.scope = normalizeScope(option.scope)
  }
  if (Object.prototype.hasOwnProperty.call(option, 'observeAttributes')) {
    const observeAttributes = normalizeObserveAttributes(option.observeAttributes)
    if (observeAttributes !== null) {
      opt.observeAttributes = observeAttributes
    }
  }
  if (typeof option.figureClass === 'string') {
    opt.figureClass = option.figureClass
  }
  return opt
}

const isBlank = (value) => {
  if (!value) return true
  return whitespaceOnlyReg.test(value)
}

const isElementNode = (node) => node && node.nodeType === 1
const isImageNode = (node) => isElementNode(node) && node.tagName === 'IMG'

const isWhitespaceTextNode = (node) => (
  node && node.nodeType === 3 && isBlank(node.textContent || '')
)

const hasOnlyImageContent = (img) => {
  if (!img || !img.parentNode || !img.parentNode.childNodes) return false
  for (const node of img.parentNode.childNodes) {
    if (!node || node === img) continue
    if (isWhitespaceTextNode(node)) continue
    if (node.nodeType === 8) continue
    return false
  }
  return true
}

const isStandaloneImage = (img) => {
  if (!isImageNode(img)) return false
  const parent = img.parentNode
  if (!isElementNode(parent)) return false
  if (parent.tagName === 'FIGURE') return true
  return hasOnlyImageContent(img)
}

const isScopedImage = (img, scope) => {
  if (!isImageNode(img)) return false
  if (scope === 'all') return true
  if (scope === 'figure-only') {
    return typeof img.closest === 'function' && Boolean(img.closest('figure'))
  }
  return isStandaloneImage(img)
}

const collectScopedImages = (scope, targets = null) => {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return []
  if (!targets) {
    if (scope === 'all') {
      return Array.from(document.querySelectorAll('img'))
    }
    if (scope === 'figure-only') {
      return Array.from(document.querySelectorAll('figure img'))
    }
  }
  const rawImages = targets || document.querySelectorAll('img')
  const images = []
  for (const img of rawImages) {
    if (!isImageNode(img)) continue
    if (typeof img.isConnected === 'boolean' && !img.isConnected) continue
    if (scope !== 'all' && !isScopedImage(img, scope)) continue
    images.push(img)
  }
  return images
}

const findFirstScopedImage = (scope) => {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return null
  if (scope === 'all') {
    return typeof document.querySelector === 'function' ? document.querySelector('img') : null
  }
  if (scope === 'figure-only') {
    return typeof document.querySelector === 'function' ? document.querySelector('figure img') : null
  }
  const images = document.querySelectorAll('img')
  for (const img of images) {
    if (typeof img.isConnected === 'boolean' && !img.isConnected) continue
    if (!isScopedImage(img, scope)) continue
    return img
  }
  return null
}

const setTextIfChanged = (element, value) => {
  if (!element) return
  const nextValue = value == null ? '' : String(value)
  if (element.textContent === nextValue) return
  element.textContent = nextValue
}

const findDirectFigcaption = (figure) => {
  if (!figure || !figure.childNodes) return null
  for (const child of figure.childNodes) {
    if (isElementNode(child) && child.tagName === 'FIGCAPTION') {
      return child
    }
  }
  return null
}

const createCaption = (documentRef, text) => {
  const caption = documentRef.createElement('figcaption')
  caption.textContent = text
  return caption
}

const readMetaFrontmatter = (cacheState) => {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null
  const metaTag = document.querySelector('meta[name="markdown-frontmatter"]')
  if (!metaTag) return null
  const content = metaTag.getAttribute('content')
  if (!content) return null

  if (cacheState.content === content) {
    return cacheState.parsed
  }

  const parseJson = (value) => {
    try {
      return JSON.parse(value)
    } catch {
      return null
    }
  }
  let parsed = parseJson(content)
  if (!parsed && content.includes('&quot;')) {
    parsed = parseJson(content.replace(/&quot;/g, '"'))
  }
  const parsedObject = (parsed && typeof parsed === 'object') ? parsed : null
  cacheState.content = content
  cacheState.parsed = parsedObject
  return parsedObject
}

const applyMetaOptions = (targetOpt, meta, overrideFlags) => {
  if (!meta || typeof meta !== 'object') return
  const extensionSettings = meta._extensionSettings && typeof meta._extensionSettings === 'object'
    ? meta._extensionSettings
    : null

  const setFlag = (key, isOverridden) => {
    if (isOverridden) return
    const directValue = (Object.prototype.hasOwnProperty.call(meta, key) && typeof meta[key] === 'boolean')
      ? meta[key]
      : null
    if (directValue !== null) {
      targetOpt[key] = directValue
      return
    }
    if (!extensionSettings || !Object.prototype.hasOwnProperty.call(extensionSettings, key)) return
    const extValue = typeof extensionSettings[key] === 'boolean' ? extensionSettings[key] : null
    if (extValue !== null) {
      targetOpt[key] = extValue
    }
  }

  setFlag('imgAltCaption', overrideFlags.imgAltCaption)
  setFlag('imgTitleCaption', overrideFlags.imgTitleCaption)
}

// Save only attributes changed by this helper. A null entry means the
// live DOM owns the value, including an absent alt or an empty title.
const hiddenTitleValue = img => typeof img.removeAttribute === 'function' ? null : ''

const getSourceValues = (img) => {
  const alt = img.getAttribute('alt')
  const title = img.getAttribute('title')
  const state = sourceStateByImage.get(img)
  if (state?.alt != null && alt !== '') state.alt = null
  if (state?.title != null && title !== hiddenTitleValue(img)) state.title = null
  return { alt: state?.alt ?? alt, title: state?.title ?? title }
}

const resolveLabelMetaWithCache = (opt, detectionState, firstImage, firstSource) => {
  if (opt.autoLangDetection) {
    const detectionMode = opt.imgTitleCaption ? 'title' : 'alt'
    const firstImageChanged = detectionState.firstImage !== firstImage
    if (
      detectionState.mode !== detectionMode ||
      firstImageChanged ||
      !detectionState.labelMeta
    ) {
      detectionState.mode = detectionMode
      detectionState.firstImage = firstImage || null
      let rawText = ''
      if (firstImage) {
        const { alt, title } = firstSource || getSourceValues(firstImage)
        rawText = getCaptionDetectionText(alt, title, opt)
      }
      detectionState.labelMeta = resolveLabelConfig(opt, rawText)
    }
  } else if (detectionState.mode !== 'off' || !detectionState.labelMeta) {
    detectionState.mode = 'off'
    detectionState.firstImage = null
    detectionState.labelMeta = resolveLabelConfig(opt)
  }

  return detectionState.labelMeta
}

const applyImageAttributes = (img, source, opt, state) => {
  if (opt.imgAltCaption) {
    if (state.alt === null && source.alt) {
      state.alt = source.alt
      img.setAttribute('alt', '')
    }
  } else if (state.alt !== null) {
    img.setAttribute('alt', state.alt)
    state.alt = null
  }

  if (opt.imgTitleCaption) {
    if (state.title === null && source.title != null) {
      state.title = source.title
      if (typeof img.removeAttribute === 'function') img.removeAttribute('title')
      else if (source.title) img.setAttribute('title', '')
    }
  } else if (state.title !== null) {
    img.setAttribute('title', state.title)
    state.title = null
  }
}

const ensureRestoreState = (img, figcaption) => {
  let state = sourceStateByImage.get(img)
  if (state) return state
  state = {
    alt: null,
    title: null,
    createdFigure: false,
    originalFigcaption: figcaption,
    originalFigcaptionText: figcaption ? figcaption.textContent : '',
  }
  sourceStateByImage.set(img, state)
  return state
}

const restoreImageState = (img) => {
  const state = sourceStateByImage.get(img)
  if (!state) return false

  // An external edit may arrive without an observer or another render.
  if (state.alt !== null && img.getAttribute('alt') === '') img.setAttribute('alt', state.alt)
  if (state.title !== null && img.getAttribute('title') === hiddenTitleValue(img)) {
    img.setAttribute('title', state.title)
  }

  const figure = typeof img.closest === 'function' ? img.closest('figure') : null
  if (figure) {
    const directFigcaption = findDirectFigcaption(figure)
    if (state.originalFigcaption) {
      const targetFigcaption = (state.originalFigcaption.parentNode === figure)
        ? state.originalFigcaption
        : directFigcaption

      if (targetFigcaption) {
        setTextIfChanged(targetFigcaption, state.originalFigcaptionText)
      } else {
        figure.appendChild(createCaption(figure.ownerDocument, state.originalFigcaptionText))
      }
    } else if (directFigcaption && directFigcaption.parentNode) {
      directFigcaption.parentNode.removeChild(directFigcaption)
    }
  }

  if (state.createdFigure && img.parentNode && img.parentNode.tagName === 'FIGURE') {
    const figure = img.parentNode
    const parent = figure.parentNode
    if (parent) {
      parent.insertBefore(img, figure)
      if (figure.childNodes && figure.childNodes.length === 0) {
        parent.removeChild(figure)
      }
    }
  }

  sourceStateByImage.delete(img)
  return true
}

const restoreProcessedImages = (images) => {
  const restored = []
  for (const img of images) {
    if (restoreImageState(img)) {
      restored.push(img)
    }
  }
  return restored
}

const updateFigure = (img, captionText, opt, state, figure, figcaption) => {
  if (figure) {
    if (isBlank(captionText)) {
      if (figcaption && figcaption.parentNode) {
        figcaption.parentNode.removeChild(figcaption)
      }
      return
    }
    if (figcaption) {
      setTextIfChanged(figcaption, captionText)
    } else {
      figure.appendChild(createCaption(figure.ownerDocument, captionText))
    }
    return
  }

  if (isBlank(captionText)) return
  const parent = img.parentNode
  if (!parent) return
  const figureEl = img.ownerDocument.createElement('figure')
  if (opt.figureClass) {
    figureEl.className = opt.figureClass
  }
  parent.insertBefore(figureEl, img)
  figureEl.appendChild(img)
  figureEl.appendChild(createCaption(figureEl.ownerDocument, captionText))
  state.createdFigure = true
}

const processImages = (images, opt, labelMeta, firstSource) => {
  for (const img of images) {
    const source = firstSource || getSourceValues(img)
    firstSource = null
    const captionText = buildCaptionText(getCaptionSourceText(source.alt, source.title, opt), labelMeta)
    const figure = img.closest('figure')
    const figcaption = figure ? findDirectFigcaption(figure) : null
    const state = ensureRestoreState(img, figcaption)
    applyImageAttributes(img, source, opt, state)
    updateFigure(img, captionText, opt, state, figure, figcaption)
  }
  return images
}

const resolveFirstImageForDetection = (scope, detectionState) => {
  const cachedFirstImage = detectionState.firstImage
  const cachedConnected = cachedFirstImage && (
    typeof cachedFirstImage.isConnected !== 'boolean' || cachedFirstImage.isConnected
  )
  if (cachedConnected) {
    return cachedFirstImage
  }
  return findFirstScopedImage(scope)
}

export default async function setImgFigureCaption(option = {}) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return []

  const optionObject = option && typeof option === 'object' ? option : {}
  const opt = normalizeRuntimeOption(optionObject)
  const overrideFlags = {
    imgAltCaption: typeof optionObject.imgAltCaption === 'boolean',
    imgTitleCaption: typeof optionObject.imgTitleCaption === 'boolean',
  }
  const autoLangDetectionState = {
    mode: '',
    firstImage: null,
    labelMeta: null,
  }
  const metaFrontmatterCache = opt.readMeta ? { content: '', parsed: null } : null

  const buildContext = () => {
    if (!opt.readMeta) return opt
    const meta = readMetaFrontmatter(metaFrontmatterCache)
    if (!meta) return opt
    const currentOpt = { ...opt }
    applyMetaOptions(currentOpt, meta, overrideFlags)
    if (currentOpt.imgTitleCaption) currentOpt.imgAltCaption = false
    return currentOpt
  }

  const runProcess = (targets = null) => {
    const currentOpt = buildContext()
    if (!currentOpt.imgAltCaption && !currentOpt.imgTitleCaption) {
      return restoreProcessedImages(collectScopedImages('all', targets))
    }
    const images = collectScopedImages(currentOpt.scope, targets)
    if (images.length === 0) return []
    // Only an incremental observer update can start after the first image.
    let firstImage = null
    if (currentOpt.autoLangDetection) {
      firstImage = targets ? resolveFirstImageForDetection(currentOpt.scope, autoLangDetectionState) : images[0]
    }
    const firstSource = firstImage === images[0] ? getSourceValues(firstImage) : null
    const labelMeta = resolveLabelMetaWithCache(currentOpt, autoLangDetectionState, firstImage, firstSource)
    return processImages(images, currentOpt, labelMeta, firstSource)
  }

  const activeObserverState = activeObserverByDocument.get(document)
  if (!opt.observe || typeof MutationObserver !== 'function') {
    if (activeObserverState) {
      disconnectObserverState(activeObserverState)
      activeObserverByDocument.delete(document)
    }
    return runProcess()
  }

  const observeImageAttributeSet = new Set(opt.observeAttributes)
  const observeMetaContent = opt.readMeta && opt.observeMetaContent
  const observeAttributesEnabled = observeImageAttributeSet.size > 0 || observeMetaContent
  const observeChildListEnabled = opt.observeChildList
  const root = document.documentElement || document.body
  if (!root || (!observeAttributesEnabled && !observeChildListEnabled)) {
    if (activeObserverState) {
      disconnectObserverState(activeObserverState)
      activeObserverByDocument.delete(document)
    }
    return runProcess()
  }
  if (activeObserverState) {
    disconnectObserverState(activeObserverState)
  }

  const attributeFilter = opt.observeAttributes.slice()
  if (observeMetaContent) attributeFilter.push('content')

  let scheduled = false
  let scheduleTimeoutId = null
  let scheduleAnimationFrameId = null
  let pendingAll = false
  let observerState = null
  const pendingImages = new Set()

  const resetAutoLangDetectionState = () => {
    autoLangDetectionState.mode = ''
    autoLangDetectionState.firstImage = null
    autoLangDetectionState.labelMeta = null
  }

  const clearScheduledProcess = () => {
    scheduled = false
    if (scheduleTimeoutId !== null) {
      clearTimeout(scheduleTimeoutId)
      scheduleTimeoutId = null
    }
    if (scheduleAnimationFrameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(scheduleAnimationFrameId)
      scheduleAnimationFrameId = null
    }
  }

  const scheduleProcess = () => {
    const debounceMs = opt.observeDebounceMs
    if (debounceMs > 0) {
      if (scheduleTimeoutId !== null) {
        clearTimeout(scheduleTimeoutId)
      }
      scheduleTimeoutId = setTimeout(() => {
        scheduleTimeoutId = null
        runProcessLoop()
      }, debounceMs)
      return
    }

    if (scheduled) return
    scheduled = true
    const run = () => {
      scheduled = false
      scheduleAnimationFrameId = null
      scheduleTimeoutId = null
      runProcessLoop()
    }
    if (typeof requestAnimationFrame === 'function') {
      scheduleAnimationFrameId = requestAnimationFrame(run)
    } else {
      scheduleTimeoutId = setTimeout(run, 50)
    }
  }

  const runProcessLoop = () => {
    if (activeObserverByDocument.get(document) !== observerState) return
    const targets = pendingAll ? null : Array.from(pendingImages)
    pendingAll = false
    pendingImages.clear()
    observer.disconnect()
    try {
      runProcess(targets)
    } finally {
      if (activeObserverByDocument.get(document) === observerState) {
        observer.observe(root, observeConfig)
      }
    }
  }

  const isMetaNode = (node) => {
    if (!opt.readMeta || !isElementNode(node)) return false
    return node.tagName === 'META'
      && node.getAttribute('name') === 'markdown-frontmatter'
  }

  const queueImageIfScoped = (img) => {
    if (!isImageNode(img)) return false
    if (opt.scope !== 'all' && !isScopedImage(img, opt.scope)) return false
    pendingImages.add(img)
    return true
  }

  const collectScopedImagesFromChildListTarget = (target) => {
    if (opt.scope !== 'standalone') return false
    if (!isElementNode(target)) return false
    if (!target.childNodes || target.childNodes.length === 0) return false
    let found = false
    for (const child of target.childNodes) {
      if (queueImageIfScoped(child)) found = true
    }
    return found
  }

  const inspectMutationNodes = (nodes, queueImages, trackAnyImage) => {
    let queuedScopedImage = false
    let hasAnyImage = false
    let hasMeta = false
    if (!nodes) {
      return { queuedScopedImage, hasAnyImage, hasMeta }
    }
    for (const node of nodes) {
      if (!isElementNode(node)) continue
      if (node.tagName === 'FIGCAPTION') continue

      if (isImageNode(node)) {
        if (trackAnyImage) hasAnyImage = true
        if (queueImages && queueImageIfScoped(node)) {
          queuedScopedImage = true
        }
      } else if (node.querySelectorAll && queueImages) {
        const images = node.querySelectorAll('img')
        for (const image of images) {
          if (queueImageIfScoped(image)) {
            queuedScopedImage = true
          }
        }
      } else if (trackAnyImage && node.querySelector && node.querySelector('img')) {
        hasAnyImage = true
      }

      if (!hasMeta && opt.readMeta && (
        isMetaNode(node) ||
        (node.querySelector && node.querySelector('meta[name="markdown-frontmatter"]'))
      )) {
        hasMeta = true
      }
    }
    return { queuedScopedImage, hasAnyImage, hasMeta }
  }

  const observer = new MutationObserver((mutations) => {
    let shouldSchedule = false
    let metaChanged = false
    let imageTreeChanged = false
    for (const mutation of mutations) {
      if (!mutation) continue
      if (mutation.type === 'attributes') {
        if (!observeAttributesEnabled) continue
        const target = mutation.target
        const attrName = mutation.attributeName
        if (!attrName) continue
        if (isImageNode(target) && observeImageAttributeSet.has(attrName)) {
          if (typeof target.isConnected === 'boolean' && !target.isConnected) {
            continue
          }
          if (!isScopedImage(target, opt.scope)) {
            continue
          }
          const state = sourceStateByImage.get(target)
          if (state) state[attrName] = null
          if (!pendingAll) {
            if (opt.autoLangDetection && target === resolveFirstImageForDetection(opt.scope, autoLangDetectionState)) {
              resetAutoLangDetectionState()
              pendingAll = true
              pendingImages.clear()
            } else {
              pendingImages.add(target)
            }
          }
          shouldSchedule = true
          continue
        }
        if (observeMetaContent && isMetaNode(target) && attrName === 'content') {
          metaChanged = true
          shouldSchedule = true
          continue
        }
        continue
      }
      if (mutation.type !== 'childList' || !observeChildListEnabled) continue
      if (mutation.addedNodes && mutation.addedNodes.length > 0) {
        const addedInfo = inspectMutationNodes(mutation.addedNodes, true, false)
        if (addedInfo.queuedScopedImage) {
          imageTreeChanged = true
          shouldSchedule = true
        }
        if (addedInfo.hasMeta) {
          metaChanged = true
          shouldSchedule = true
        }
      }
      if (mutation.removedNodes && mutation.removedNodes.length > 0) {
        const removedInfo = inspectMutationNodes(
          mutation.removedNodes,
          false,
          opt.autoLangDetection
        )
        if (removedInfo.hasAnyImage) {
          imageTreeChanged = true
          shouldSchedule = true
        }
        if (removedInfo.hasMeta) {
          metaChanged = true
          shouldSchedule = true
        }
      }
      if (collectScopedImagesFromChildListTarget(mutation.target)) {
        imageTreeChanged = true
        shouldSchedule = true
      }
    }
    if (metaChanged || (imageTreeChanged && opt.autoLangDetection)) {
      resetAutoLangDetectionState()
      pendingAll = true
      pendingImages.clear()
    }
    if (shouldSchedule && (pendingAll || pendingImages.size > 0)) {
      scheduleProcess()
    }
  })

  const observeConfig = { subtree: true }
  if (observeChildListEnabled) {
    observeConfig.childList = true
  }
  if (observeAttributesEnabled) {
    observeConfig.attributes = true
    observeConfig.attributeFilter = attributeFilter
  }
  const processedImages = runProcess()
  observer.observe(root, observeConfig)
  observerState = { observer, cancelPending: clearScheduledProcess }
  activeObserverByDocument.set(document, observerState)

  return processedImages
}
