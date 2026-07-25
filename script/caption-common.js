import {
  analyzeCaptionStart,
  getGeneratedLabelDefaults,
  getMarkRegStateForLanguages,
} from 'p7d-markdown-it-p-captions'

export const whitespaceOnlyReg = /^[\s\u3000]+$/

const FALLBACK_LABEL_CONFIG = Object.freeze({
  label: 'Figure',
  joint: '.',
  space: ' ',
})
const DEFAULT_MARK_REG_STATE = getMarkRegStateForLanguages()
const ENGLISH_MARK_REG_STATE = getMarkRegStateForLanguages(['en'])
const ENGLISH_GENERATED_LABEL_DEFAULTS = getGeneratedLabelDefaults('img', '', ENGLISH_MARK_REG_STATE)
const IMAGE_CAPTION_ANALYZE_OPTIONS = Object.freeze({
  markRegState: DEFAULT_MARK_REG_STATE,
  preferredMark: 'img',
})

export const CAPTION_RUNTIME_OPTION_DEFAULTS = Object.freeze({
  imgAltCaption: true,
  imgTitleCaption: false,
  labelLang: 'en',
  autoLangDetection: true,
  labelSet: null,
})

export const normalizeCaptionText = (value) => {
  if (typeof value !== 'string') return ''
  return value.trim()
}

export const getCaptionSourceText = (alt, title, opt) => {
  if (opt.imgTitleCaption) return title || ''
  if (opt.imgAltCaption) return alt || ''
  return ''
}

export const getCaptionDetectionText = (alt, title, opt) => {
  const captionText = normalizeCaptionText(getCaptionSourceText(alt, title, opt))
  return captionText || normalizeCaptionText(alt)
}

export const analyzeCaptionText = (value) => {
  const captionText = normalizeCaptionText(value)
  if (!captionText) {
    return {
      captionText: '',
      hasLabel: false,
    }
  }
  const captionAnalysis = analyzeCaptionStart(captionText, IMAGE_CAPTION_ANALYZE_OPTIONS)

  return {
    captionText,
    hasLabel: !!captionAnalysis,
  }
}

export const normalizeCaptionRuntimeOption = (option, defaults = CAPTION_RUNTIME_OPTION_DEFAULTS) => {
  const opt = {
    ...CAPTION_RUNTIME_OPTION_DEFAULTS,
    ...defaults,
  }
  if (!option || typeof option !== 'object') {
    if (opt.imgTitleCaption) opt.imgAltCaption = false
    return opt
  }

  if (typeof option.imgAltCaption === 'boolean') {
    opt.imgAltCaption = option.imgAltCaption
  }
  if (typeof option.imgTitleCaption === 'boolean') {
    opt.imgTitleCaption = option.imgTitleCaption
  }
  if (typeof option.labelLang === 'string') {
    const labelLang = option.labelLang.trim()
    if (labelLang) {
      opt.labelLang = labelLang
    }
  }
  if (option.labelSet && typeof option.labelSet === 'object') {
    opt.labelSet = option.labelSet
  }
  if (typeof option.autoLangDetection === 'boolean') {
    opt.autoLangDetection = option.autoLangDetection
  }
  if (opt.imgTitleCaption) opt.imgAltCaption = false
  return opt
}

const normalizeLabelConfig = (value) => {
  if (!value || typeof value !== 'object') return null
  const config = {}
  let hasConfig = false
  const labelValue = (typeof value.label === 'string') ? value.label : undefined
  if (labelValue !== undefined) {
    config.label = labelValue
    hasConfig = true
  }
  if (Object.prototype.hasOwnProperty.call(value, 'joint')) {
    config.joint = String(value.joint)
    hasConfig = true
  }
  if (Object.prototype.hasOwnProperty.call(value, 'space')) {
    config.space = String(value.space)
    hasConfig = true
  }
  if (!hasConfig) return null
  return config
}

const applyLabelConfig = (base, override) => {
  if (!override) return
  if (Object.prototype.hasOwnProperty.call(override, 'label')) {
    base.label = override.label
  }
  if (Object.prototype.hasOwnProperty.call(override, 'joint')) {
    base.joint = override.joint
  }
  if (Object.prototype.hasOwnProperty.call(override, 'space')) {
    base.space = override.space
  }
}

const cloneLabelConfig = (value) => ({
  label: value.label,
  joint: value.joint,
  space: value.space,
})

const findGeneratedLabelLanguage = (markRegState, defaults) => {
  if (!markRegState || !defaults) return ''
  const generatedDefaultsByLang = markRegState.generatedLabelDefaultsByLang
  if (!generatedDefaultsByLang) return ''
  for (const lang of markRegState.languages) {
    const generatedDefaults = generatedDefaultsByLang[lang]
    const candidate = generatedDefaults && generatedDefaults.img
    if (
      candidate === defaults ||
      (
        candidate &&
        candidate.label === defaults.label &&
        candidate.joint === defaults.joint &&
        candidate.space === defaults.space
      )
    ) {
      return lang
    }
  }
  return ''
}

const resolveGeneratedLabelConfig = (opt, captionText) => {
  const preferredLanguages = opt.labelLang ? [opt.labelLang] : null
  let markRegState = DEFAULT_MARK_REG_STATE
  let text = normalizeCaptionText(captionText)
  if (!opt.autoLangDetection) {
    const requestedState = getMarkRegStateForLanguages(preferredLanguages || [])
    if (requestedState.languages.length > 0) {
      markRegState = requestedState
    }
    text = ''
  }

  const defaults = getGeneratedLabelDefaults(
    'img',
    text,
    markRegState,
    opt.autoLangDetection ? preferredLanguages : null,
  )

  return {
    config: defaults || ENGLISH_GENERATED_LABEL_DEFAULTS || FALLBACK_LABEL_CONFIG,
    markRegState: defaults ? markRegState : ENGLISH_MARK_REG_STATE,
  }
}

export const resolveLabelConfig = (opt, captionText = '') => {
  const resolved = resolveGeneratedLabelConfig(opt, captionText)
  if (!opt.labelSet || typeof opt.labelSet !== 'object') {
    return resolved.config
  }

  let mapConfig = null
  const singleConfig = normalizeLabelConfig(opt.labelSet)
  if (!singleConfig) {
    const resolvedLanguage = findGeneratedLabelLanguage(
      resolved.markRegState,
      resolved.config,
    )
    const mapLanguage = opt.autoLangDetection
      ? resolvedLanguage
      : opt.labelLang
    mapConfig = normalizeLabelConfig(opt.labelSet[mapLanguage])
    const ambiguousFallbackLanguage = resolved.markRegState.languages[0] || ''
    if (
      !mapConfig &&
      mapLanguage !== opt.labelLang &&
      mapLanguage === ambiguousFallbackLanguage
    ) {
      mapConfig = normalizeLabelConfig(opt.labelSet[opt.labelLang])
    }
  }
  if (!mapConfig && !singleConfig) return resolved.config

  const config = cloneLabelConfig(resolved.config)
  applyLabelConfig(config, mapConfig)
  applyLabelConfig(config, singleConfig)

  if (!config.label) {
    config.label = FALLBACK_LABEL_CONFIG.label
  }
  return config
}

export const buildLabelPrefix = (labelConfig, hasCaption) => {
  const labelText = labelConfig.label || ''
  const labelJoint = labelConfig.joint || ''
  const space = labelConfig.space || ''
  let prefix = labelText

  if (labelJoint) {
    const jointIsWhitespace = whitespaceOnlyReg.test(labelJoint)
    if (hasCaption || !jointIsWhitespace) {
      if (!prefix.endsWith(labelJoint)) {
        prefix += labelJoint
      }
    }
  }

  if (hasCaption && space && !prefix.endsWith(space)) {
    prefix += space
  }
  return prefix
}

export const buildCaptionText = (value, labelConfig) => {
  const { captionText, hasLabel } = analyzeCaptionText(value)
  if (hasLabel) return captionText
  return buildLabelPrefix(labelConfig, captionText !== '') + captionText
}
