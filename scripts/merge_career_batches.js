// Merge validated career batches into careers-data.js.
// Usage: node scripts/merge_career_batches.js [--apply]
//
// Each file in scripts/career-batches/batch-*.js exports an array of full
// career entries in the same shape as scripts/new_careers.js. Validation is
// shared in spirit with that script: no duplicate ids or titles, no alias that
// another career already owns, and every field the page renders must exist.

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const dataPath = path.join(ROOT, 'careers-data.js');
const batchDir = path.join(__dirname, 'career-batches');

const NOT_PUBLISHED = 'Not published';
const NO_OUTLOOK = 'No published outlook';

function loadExisting() {
  const src = fs.readFileSync(dataPath, 'utf8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox.window.CAREERS_ALL;
}

function loadBatches() {
  if (!fs.existsSync(batchDir)) return [];
  return fs.readdirSync(batchDir)
    .filter(f => /^batch-.*\.js$/.test(f))
    .sort()
    .flatMap(f => require(path.join(batchDir, f)));
}

// Region scope is about where the education/pay path is documented, not where
// the job exists. Most global roles use the house default {in,us}; public-sector
// posts that exist in one country are tagged to that country.
const REGIONS_OVERRIDES = {
  'railway-loco-pilot': ['in'],
  'bank-probationary-officer': ['in'],
  'anganwadi-child-development': ['in'],
  'panchayat-rural-development': ['in'],
  'agricultural-extension-officer': ['in'],
  'rural-banking-microfinance': ['in'],
  'aquaculture-production-manager': ['in'],
  'border-protection-officer': ['in', 'us'],
  'coast-guard-officer': ['in', 'us'],
  'port-operations-harbormaster': ['in', 'us', 'uk', 'ae'],
  'ship-surveyor-classification': ['in', 'us', 'uk', 'ae'],
  'company-secretary-governance': ['in', 'uk', 'us'],
  'notary-document-commissioner': ['in', 'us', 'uk'],
  'export-import-customs-broker': ['in', 'us', 'uk', 'ae'],
  'localization-project-manager': ['in', 'us', 'uk']
};

const AI_SCORE_BY_TAG = {
  protected: 20, people: 25, human: 30, creative: 35, hybrid: 45,
  augmented: 50, automation: 75, exposed: 80
};

function normalise(c) {
  const aiScore = typeof c.ai_score === 'number' ? c.ai_score : (AI_SCORE_BY_TAG[c.aiTag] ?? 50);
  const s = c.stream || '';
  const streamCode = c.stream_code || (
    /commerce/i.test(s) ? 'commerce-math'
      : /PCB|Bio/i.test(s) ? 'pcb'
        : /PCM|Math/i.test(s) ? 'pcm'
          : /arts|humanit/i.test(s) ? 'arts'
            : 'any'
  );
  const eduCode = c.edu_code || ({
    nodegree: 'no-degree', diploma: 'diploma', bachelor: 'bachelors',
    master: 'masters', doctorate: 'doctorate'
  }[c.edu] || 'bachelors');
  const regions = (Array.isArray(c.regions) && c.regions.length)
    ? c.regions : (REGIONS_OVERRIDES[c.id] || ['in', 'us']);
  const demandTier = c.demand_tier || (c.demand === 'High' ? 'High' : c.demand === 'Moderate' ? 'Moderate' : 'Steady');

  return Object.assign({}, c, {
    ai_score: aiScore,
    ai_label: c.ai_label || (aiScore >= 70 ? 'High exposure' : aiScore >= 40 ? 'Moderate exposure' : 'Low exposure'),
    regions,
    demand_tier: demandTier,
    salary_min: c.salary_min ?? null,
    salary_max: c.salary_max ?? null,
    salary_display: c.salary_display || c.salary,
    pay_by_region: c.pay_by_region || {},
    growth_pct: c.growth_pct ?? null,
    growth_label: c.growth_label ?? null,
    stream_code: streamCode,
    edu_code: eduCode,
    exams: c.exams || [],
    skills_list: c.skills_list || ((c.skills && c.skills.hardSkills) || []),
    roles_list: c.roles_list || c.roles || [],
    tools: c.tools ?? null,
    match_streams: c.match_streams || [streamCode],
    match_degrees: c.match_degrees || c.degrees || [],
    match_interests: c.match_interests || c.interests || [],
    match_edu: c.match_edu || [eduCode],
    match_fields: c.match_fields || [c.cat]
  });
}

const EXISTING = loadExisting();
const ALL_NEW = loadBatches().map(normalise);
const TO_ADD = ALL_NEW.filter(c => !EXISTING.some(x => x.id === c.id));

const vocab = key => {
  const set = new Set();
  for (const c of EXISTING) {
    const v = c[key];
    for (const x of Array.isArray(v) ? v : [v]) if (x) set.add(x);
  }
  return set;
};
const KNOWN = {
  catName: vocab('catName'),
  edu: vocab('edu'),
  aiTag: vocab('aiTag'),
  degrees: vocab('degrees'),
  interests: vocab('interests')
};

const termOwners = new Map();
for (const c of EXISTING) {
  for (const t of [c.title, c.id, ...(c.aka || [])]) {
    const k = String(t).toLowerCase().trim();
    if (k && !termOwners.has(k)) termOwners.set(k, c);
  }
}
for (const c of TO_ADD) {
  for (const t of [c.title, c.id, ...(c.aka || [])]) {
    const k = String(t).toLowerCase().trim();
    if (k && !termOwners.has(k)) termOwners.set(k, c);
  }
}

const problems = [];
const overlaps = [];
for (const c of TO_ADD) {
  if (EXISTING.some(x => x.title === c.title)) problems.push('duplicate title: ' + c.title);
  for (const k of ['tagline', 'desc', 'overview', 'aiImpact', 'salary', 'growth', 'stream']) {
    if (!c[k] || typeof c[k] !== 'string' || c[k].length < 3) problems.push(c.id + ': missing ' + k);
  }
  for (const k of ['catName', 'edu', 'aiTag']) {
    if (!KNOWN[k].has(c[k])) problems.push(c.id + ': ' + k + ' "' + c[k] + '" is not used anywhere else in the dataset');
  }
  for (const k of ['degrees', 'interests']) {
    for (const v of c[k] || []) if (!KNOWN[k].has(v)) problems.push(c.id + ': ' + k + ' "' + v + '" is not in the dataset vocabulary');
  }
  for (const k of ['highSchoolPrereqs', 'entranceExams', 'undergradDegrees', 'postgradDegrees', 'certifications', 'topInstitutes']) {
    if (!c.education || !c.education[k]) problems.push(c.id + ': education.' + k + ' is empty');
  }
  for (const k of ['phase1', 'phase2', 'phase3']) if (!c.roadmap || !c.roadmap[k]) problems.push(c.id + ': roadmap.' + k + ' is empty');
  if (!c.skills || c.skills.hardSkills.length < 5) problems.push(c.id + ': too few hardSkills');
  if (!c.skills || c.skills.softSkills.length < 5) problems.push(c.id + ': too few softSkills');
  if (!c.roles || c.roles.length < 5) problems.push(c.id + ': too few roles');
  if (!c.decisionFit || c.decisionFit.traits.length < 4) problems.push(c.id + ': too few decisionFit.traits');
  if (!c.decisionFit || c.decisionFit.pros.length < 3) problems.push(c.id + ': too few decisionFit.pros');
  if (!c.decisionFit || c.decisionFit.cons.length < 3) problems.push(c.id + ': too few decisionFit.cons');
  if (!c.reflectionQuestions || c.reflectionQuestions.length < 3) problems.push(c.id + ': too few reflectionQuestions');
  if (!c.resources || c.resources.length < 3) problems.push(c.id + ': too few resources');
  if (!c.aka || c.aka.length < 8) problems.push(c.id + ': too few aliases to be findable');

  const self = new Set();
  for (const a of c.aka || []) {
    const k = a.toLowerCase().trim();
    if (self.has(k)) problems.push(c.id + ': alias "' + a + '" is listed twice');
    self.add(k);
    const other = termOwners.get(k);
    if (other && other.id !== c.id) overlaps.push({ term: a, on: other.title, mine: c.title });
  }
  if (c.salary !== NOT_PUBLISHED && !c.bls) {
    problems.push(c.id + ': salary "' + c.salary + '" is a figure with no survey behind it. Use "' + NOT_PUBLISHED + '" or add real BLS data.');
  }
  if (c.growth !== NO_OUTLOOK && /\d/.test(c.growth)) {
    problems.push(c.id + ': growth "' + c.growth + '" contains a number but has no source.');
  }
}

if (overlaps.length) {
  console.error('ABORT - ' + overlaps.length + ' new aliases are already owned by an existing career.');
  overlaps.forEach(o => console.error('  "' + o.term + '" -> already on: ' + o.on + '  |  new career: ' + o.mine));
}
if (problems.length) {
  console.error('ABORT - ' + problems.length + ' problems:');
  problems.forEach(p => console.error('  ' + p));
}
if (overlaps.length || problems.length) process.exit(1);

const apply = process.argv.includes('--apply');
if (apply) {
  const merged = [...EXISTING.map(normalise), ...TO_ADD];
  fs.writeFileSync(dataPath, 'window.CAREERS_ALL = ' + JSON.stringify(merged, null, 2) + ';\n', 'utf8');
}

console.log('existing careers : ' + EXISTING.length);
console.log('batch entries    : ' + ALL_NEW.length);
console.log('to add           : ' + TO_ADD.length);
console.log('total            : ' + (EXISTING.length + TO_ADD.length));
if (apply) console.log('\nwrote careers-data.js');
else console.log('\nRe-run with --apply to write.');
