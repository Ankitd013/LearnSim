/** Limited, deterministic preservation checks for identifiable facts in an original request.
 * This is not a natural-language truth detector. It never modifies a lesson.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Models = node ? require('./model-registry') : root.LearnSimModels;
function extractExplicitConstraints(prompt, conceptId) {
  // A limited deterministic guard for common stated givens, not a claim of full NLP verification.
  // Ranges and comparison exercises require teacher interpretation and are not treated as fixed givens.
  const text = String(prompt).replace(/(\d),(?=\d{3}\b)/g, '$1');
  const bounds = Models.getEngine(conceptId)?.BOUNDS || {};
  const constraints = [];
  const add = (key, re, unit, scale = 1) => {
    if (!bounds[key]) return;
    const matches = [...text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))];
    if (matches.length !== 1) return;
    const match = matches[0];
    const prefix = text.slice(Math.max(0, match.index - 25), match.index);
    if (/between|vary|range|from\s*\d.*to|adjust.*from|double|triple|compare/i.test(prefix)) return;
    const value = Number(match[1]) * scale;
    if (Number.isFinite(value)) constraints.push({ key, value, unit, source: match[0] });
  };
  add('mass', /(-?\d+(?:\.\d+)?)\s*kg\b/i, 'kg');
  add('speed', /(-?\d+(?:\.\d+)?)\s*m\s*\/\s*s(?![\w²^])/i, 'm/s');
  add('voltage', /(-?\d+(?:\.\d+)?)\s*(?:V\b|volts?\b)/i, 'V');
  add('length', /(?:length(?:\s+of)?|long)\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*m\b/i, 'm');
  add('inclineDeg', /(-?\d+(?:\.\d+)?)\s*(?:degrees?|deg|°)(?:\s*(?:ramp|incline|slope))?/i, '°');
  add('mu', /(?:μ|\bmu|coefficient of friction|friction coefficient)\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)/i, '');
  add('rampLength', /(?:within|ramp length(?:\s+of)?)\s*(\d+(?:\.\d+)?)\s*(?:metres?|meters?|m)\b/i, 'm');
  if (/frictionless|no friction|without friction/i.test(text) && bounds.mu) constraints.push({ key: 'mu', value: 0, unit: '', source: 'frictionless' });
  if (/released? from rest|starts? from rest|initial(?:ly)? (?:at )?rest/i.test(text) && bounds.speed) constraints.push({ key: 'speed', value: 0, unit: 'm/s', source: 'released from rest' });
  if (conceptId === 'energy' && /downhill|slides? down|sliding down|descend/i.test(text) && !/uphill/i.test(text)) {
    for (const given of constraints) if (given.key === 'inclineDeg' && given.value > 0) given.value = -given.value;
    const match = /(?:height(?:\s+of)?|elevation(?:\s+of)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:metres?|meters?|m)\b/i.exec(text);
    if (match) constraints.push({ key: 'verticalDrop', value: Number(match[1]), unit: 'm', source: match[0], derived: true });
  }
  if (bounds.gravity) {
    if (/\bearth\b/i.test(text)) constraints.push({ key: 'gravity', value: 9.81, unit: 'm/s²', source: 'Earth gravity' });
    else if (/\bmoon\b|\blunar\b/i.test(text)) constraints.push({ key: 'gravity', value: 1.62, unit: 'm/s²', source: 'Moon gravity' });
    else if (/\bmars\b|\bmartian\b/i.test(text)) constraints.push({ key: 'gravity', value: 3.72, unit: 'm/s²', source: 'Mars gravity' });
  }
  return constraints;
}

  function auditRequest(draft) {
    const source = draft?.sourceRequest;
    if (source === undefined) return [];
    const issues = [];
    const add = (code, path, message) => issues.push({ severity: 'error', code, path, message, category: 'numeric' });
    if (!source || typeof source !== 'object' || Array.isArray(source) || typeof source.prompt !== 'string' || !source.prompt.trim() || source.prompt.length > 4000 || typeof source.selectedConceptId !== 'string') {
      add('INVALID_SOURCE_REQUEST', 'sourceRequest', 'Original request context needs a prompt of 1–4,000 characters and a model ID. To intentionally author a different question, remove sourceRequest and review the new lesson.');
      return issues;
    }
    if (source.selectedConceptId !== draft.conceptId) add('REQUEST_MODEL_CHANGED', 'conceptId', 'The model differs from the model associated with the original request. Revise the request or explicitly begin a different manual lesson.');
    const constraints = extractExplicitConstraints(source.prompt, draft.conceptId);
    const observed = (given) => given.key === 'verticalDrop'
      ? -draft.params?.rampLength * Math.sin(draft.params?.inclineDeg * Math.PI / 180)
      : draft.params?.[given.key];
    for (const given of constraints) {
      const value = observed(given);
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value - given.value) > Math.max(1e-6, Math.abs(given.value) * (given.derived ? 1e-4 : 1e-9))) {
        add('REQUEST_VALUE_CHANGED', given.derived ? 'params' : `params.${given.key}`, `The original request states ${given.source}, but this draft represents ${value} ${given.unit}. Correct the values or intentionally begin a different manual question.`);
      }
    }
    const limit = constraints.find((given) => given.key === 'rampLength');
    if (draft.conceptId === 'energy' && limit && /stop.*within|stopp?ing.*within/is.test(source.prompt)) {
      const locked = new Set([...(Array.isArray(draft.lockedParams) ? draft.lockedParams : []), ...(Array.isArray(draft.hiddenParams) ? draft.hiddenParams : [])]);
      const meetsTarget = (rule, depth = 0) => {
        if (!rule || typeof rule !== 'object' || depth > 2) return false;
        if (Array.isArray(rule.all)) return rule.all.some((item) => meetsTarget(item, depth + 1));
        if (rule.metric === 'stoppingDistance') return rule.op === '<=' && typeof rule.value === 'number' && rule.value <= limit.value;
        return rule.metric === 'stopsWithinRamp' && rule.op === 'equals' && [true, 1].includes(rule.value) && locked.has('rampLength');
      };
      if (!(Array.isArray(draft.exercises) ? draft.exercises : []).some((exercise) => meetsTarget(exercise.rule))) {
        add('REQUEST_TARGET_CHANGED', 'exercises', `The original request requires stopping within ${limit.value} m, but no exercise grades that condition. Grade stoppingDistance with that upper bound, or stopsWithinRamp with the allowed ramp length fixed.`);
      }
    }
    issues.push({ severity: 'info', code: 'REQUEST_AUDIT_SCOPE', path: 'sourceRequest', category: 'review',
      message: `Original-request checks cover ${constraints.length} recognisable given${constraints.length === 1 ? '' : 's'}, supported downhill geometry and the escape-ramp stopping target. They do not interpret every sentence, unit conversion or combined physical process; review the original request alongside the lesson.` });
    return issues;
  }
  const api = { extractExplicitConstraints, auditRequest };
  if (node) module.exports = api;
  else root.LearnSimRequestAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
