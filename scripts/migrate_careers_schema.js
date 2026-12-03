// scripts/migrate_careers_schema.js
// One-off (idempotent) conversion script for FutureScape Improved Career Database.
// Reads careers-data.js, computes structured fields (salary_min, salary_max,
// salary_display, pay_by_region, growth_pct, growth_label, demand_tier,
// ai_score, ai_label, regions, stream_code, edu_code, bls_code, exams,
// skills_list, roles_list), writes a human-review report for edge cases,
// and regenerates careers-data.js without match_* tags.
//
// Usage:
//   node scripts/migrate_careers_schema.js --dry-run
//   node scripts/migrate_careers_schema.js

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'careers-data.js');
const REPORT_FILE = path.join(__dirname, 'migration_review.json');

function loadCareers() {
  const src = fs.readFileSync(DATA_FILE, 'utf8');
  const sandbox = { window: {}, global: {} };
  const fn = new Function('window', 'global', src + '\n; return window.CAREERS_ALL || global.CAREERS_ALL;');
  return fn(sandbox.window, sandbox.global);
}

function parseSalaryUsdThousands(c) {
  const raw = String(c.salary_display || c.salary || '').trim();
  const isUnpublished = !raw || /not published|varies widely|unpublished/i.test(raw);

  // Extract explicit $XXK or $XX-$YYK or $XX,XXX patterns
  const kMatches = [...raw.matchAll(/\$(\d+(?:\.\d+)?)\s*K\b/gi)].map(m => parseFloat(m[1]));
  const fullDollarMatches = [...raw.matchAll(/\$(\d{2,3}),(\d{3})\b/g)].map(m => parseInt(m[1] + m[2], 10) / 1000);
  const allUsd = [...kMatches, ...fullDollarMatches].filter(n => Number.isFinite(n) && n > 0 && n < 5000);

  if (allUsd.length >= 2) {
    const min = Math.round(Math.min(...allUsd) * 10) / 10;
    const max = Math.round(Math.max(...allUsd) * 10) / 10;
    return { min, max, source: 'salary_string' };
  }
  if (allUsd.length === 1) {
    const val = Math.round(allUsd[0] * 10) / 10;
    return { min: val, max: val, source: 'salary_string_single' };
  }

  // Fallback to BLS structured pay if available
  if (c.bls && typeof c.bls === 'object') {
    const p10 = typeof c.bls.payP10 === 'number' ? Math.round((c.bls.payP10 / 1000) * 10) / 10 : null;
    const med = typeof c.bls.medianPay === 'number' ? Math.round((c.bls.medianPay / 1000) * 10) / 10 : null;
    const p90 = typeof c.bls.payP90 === 'number' ? Math.round((c.bls.payP90 / 1000) * 10) / 10 : null;
    const nums = [p10, med, p90].filter(n => n !== null && n > 0);
    if (nums.length) {
      return { min: Math.min(...nums), max: Math.max(...nums), source: 'bls' };
    }
  }

  if (typeof c.medianPay === 'number' && c.medianPay > 0) {
    const med = Math.round((c.medianPay / 1000) * 10) / 10;
    return { min: med, max: med, source: 'medianPay' };
  }

  // Try globalPay.us
  if (c.globalPay && typeof c.globalPay === 'object' && !Array.isArray(c.globalPay) && c.globalPay.us) {
    const usNums = [...String(c.globalPay.us).matchAll(/\$(\d+(?:\.\d+)?)\s*K\b/gi)].map(m => parseFloat(m[1]));
    if (usNums.length) {
      return { min: Math.min(...usNums), max: Math.max(...usNums), source: 'globalPay.us' };
    }
  }

  return { min: null, max: null, source: isUnpublished ? 'unpublished' : 'unparseable' };
}

function buildPayByRegion(c) {
  if (c.pay_by_region && typeof c.pay_by_region === 'object' && Object.keys(c.pay_by_region).length > 0) {
    return c.pay_by_region;
  }
  const out = {};
  if (c.globalPay && typeof c.globalPay === 'object' && !Array.isArray(c.globalPay)) {
    if (c.globalPay.in) out.in = String(c.globalPay.in).trim();
    if (c.globalPay.us) out.us = String(c.globalPay.us).trim();
    if (c.globalPay.uk) out.uk = String(c.globalPay.uk).trim();
    if (c.globalPay.uae || c.globalPay.ae) out.ae = String(c.globalPay.uae || c.globalPay.ae).trim();
  } else if (Array.isArray(c.globalPay)) {
    for (const row of c.globalPay) {
      if (!row || !row.country) continue;
      const country = String(row.country).toLowerCase();
      const band = [row.entry, row.median, row.top10].filter(Boolean).join(' · ');
      if (!band) continue;
      if (country.includes('india')) out.in = band;
      else if (country.includes('united states') || country === 'us' || country === 'usa') out.us = band;
      else if (country.includes('united kingdom') || country === 'uk') out.uk = band;
      else if (country.includes('emirates') || country.includes('uae')) out.ae = band;
    }
  }

  // Supplement from salary string if missing
  const sal = String(c.salary || '');
  if (!out.in && /₹/.test(sal)) {
    const m = sal.match(/₹[^·|]+/);
    if (m) out.in = m[0].trim();
  }
  if (!out.us && /\$/.test(sal)) {
    const m = sal.match(/\$[^·|]+/);
    if (m) out.us = m[0].trim();
  }
  if (!out.uk && /£/.test(sal)) {
    const m = sal.match(/£[^·|]+/);
    if (m) out.uk = m[0].trim();
  }
  if (!out.ae && /AED/i.test(sal)) {
    const m = sal.match(/AED[^·|]+/i);
    if (m) out.ae = m[0].trim();
  }
  return out;
}

function parseGrowth(c) {
  const raw = String(c.growth || '').trim();
  let pct = null;
  const m = raw.match(/(-?\d+)\s*%/);
  if (m) {
    pct = parseInt(m[1], 10);
  } else if (c.bls && typeof c.bls.growthPct === 'number') {
    pct = Math.round(c.bls.growthPct);
  }

  let label = null;
  const paren = raw.match(/\(([^)]+)\)/);
  if (paren) {
    label = paren[1].trim();
  } else if (pct !== null) {
    if (pct >= 15) label = 'Much faster than average';
    else if (pct >= 7) label = 'Faster than average';
    else if (pct >= 2) label = 'As fast as average';
    else if (pct >= 0) label = 'Slower than average';
    else label = 'Decline';
  }
  return { pct, label };
}

function normalizeDemand(demand) {
  const d = String(demand || '').toLowerCase();
  if (/extreme|very high|urgent|critical|top|boom|infinite|mega|ultra/.test(d)) return 'High';
  if (/high/.test(d)) return 'High';
  if (/moderate|medium|specialized|competitive|niche/.test(d)) return 'Moderate';
  if (/steady|growing|declining|falling/.test(d)) return 'Steady';
  return 'Steady';
}

function computeAiScore(c) {
  if (typeof c.ai_score === 'number' && c.ai_score >= 0 && c.ai_score <= 100) {
    const score = Math.round(c.ai_score);
    return {
      score,
      label: score >= 70 ? 'High exposure' : score >= 40 ? 'Moderate exposure' : 'Low exposure'
    };
  }
  const tag = String(c.aiTag || '').toLowerCase();
  const impact = String(c.aiImpact || '').toLowerCase();
  let base = 50;
  if (tag === 'protected') base = 20;
  else if (tag === 'people') base = 25;
  else if (tag === 'human') base = 30;
  else if (tag === 'creative') base = 42;
  else if (tag === 'hybrid' || tag === 'augmented') base = 52;
  else if (tag === 'automation') base = 76;

  // Light deterministic nudge from aiImpact text
  if (/hands-on|physical|clinical|surgery|field|safety/.test(impact)) base = Math.max(8, base - 8);
  if (/routine|predictable|repetitive|automated|data entry/.test(impact)) base = Math.min(92, base + 8);

  const score = Math.max(0, Math.min(100, Math.round(base)));
  const label = score >= 70 ? 'High exposure' : score >= 40 ? 'Moderate exposure' : 'Low exposure';
  return { score, label };
}

function computeRegions(c, payByRegion) {
  const set = new Set();
  if (Array.isArray(c.regions)) {
    for (const r of c.regions) {
      const norm = String(r).toLowerCase().trim();
      if (norm === 'me' || norm === 'uae') set.add('ae');
      else if (['in', 'us', 'uk', 'ae', 'global'].includes(norm)) set.add(norm);
    }
  }
  const sal = String(c.salary || '');
  const exams = String((c.education && c.education.entranceExams) || '');

  if (payByRegion.in || /₹/.test(sal) || /\b(JEE|NEET|UPSC|CAT|CLAT|GATE|CA|CUET|NATA|NDA|CDS)\b/i.test(exams)) {
    set.add('in');
  }
  if (payByRegion.us || c.bls || (c.id && c.id.startsWith('ooh-')) || /\$/.test(sal) || /\b(SAT|ACT|GRE|MCAT|LSAT|USMLE)\b/i.test(exams)) {
    set.add('us');
  }
  if (payByRegion.uk || /£/.test(sal) || /\b(A-Level|UCAS|UCAT|SQE)\b/i.test(exams)) {
    set.add('uk');
  }
  if (payByRegion.ae || /AED|Tax-Free/i.test(sal) || /\b(DHA|MOH|Golden Visa)\b/i.test(exams)) {
    set.add('ae');
  }
  if (set.size === 0) set.add('global');
  return [...set];
}

function normalizeStream(stream) {
  const s = String(stream || '').toLowerCase();
  if (s.includes('any')) return 'any';
  if (s.includes('pcb') || s.includes('bio')) return 'pcb';
  if (s.includes('pcm') || s.includes('math')) return 'pcm';
  if (s.includes('commerce')) return 'commerce-math';
  if (s.includes('arts') || s.includes('humanities')) return 'arts';
  if (s.includes('vocational') || s.includes('iti') || s.includes('trade')) return 'vocational';
  return 'any';
}

function normalizeEdu(edu) {
  const e = String(edu || '').toLowerCase().trim();
  if (e === 'nodegree' || e === 'no-degree') return 'no-degree';
  if (e === 'diploma') return 'diploma';
  if (e === 'bachelor' || e === 'bachelors') return 'bachelors';
  if (e === 'master' || e === 'masters') return 'masters';
  if (e === 'doctorate' || e === 'phd' || e === 'md' || e === 'professional') return 'doctorate';
  return 'bachelors';
}

function parseExams(c) {
  if (Array.isArray(c.exams) && c.exams.length > 0) return c.exams;
  const raw = String((c.education && c.education.entranceExams) || '').trim();
  if (!raw || /^none/i.test(raw)) return [];
  return raw
    .split(/[,;]/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map(name => {
      let stage = 'entry';
      if (/JEE|NEET|SAT|ACT|CLAT|CUET|NATA|NDA|UCAT/i.test(name)) stage = 'after Class 12';
      else if (/GATE|GRE|GMAT|CAT|MCAT|LSAT|USMLE/i.test(name)) stage = 'postgrad / licensing';
      return { name, stage, note: '' };
    });
}

function extractSkillsList(c) {
  if (Array.isArray(c.skills_list) && c.skills_list.length) return c.skills_list;
  if (Array.isArray(c.skills)) return c.skills.slice(0, 8).map(String);
  if (c.skills && Array.isArray(c.skills.hardSkills)) return c.skills.hardSkills.slice(0, 8).map(String);
  return [];
}

function extractRolesList(c) {
  if (!Array.isArray(c.roles)) return [];
  return c.roles
    .map(r => (typeof r === 'string' ? r : (r && r.title) || ''))
    .map(s => s.trim())
    .filter(Boolean);
}

function migrateCareer(c) {
  const { min, max, source } = parseSalaryUsdThousands(c);
  const pay_by_region = buildPayByRegion(c);
  const { pct: growth_pct, label: growth_label } = parseGrowth(c);
  const demand_tier = normalizeDemand(c.demand);
  const { score: ai_score, label: ai_label } = computeAiScore(c);
  const regions = computeRegions(c, pay_by_region);
  const stream_code = normalizeStream(c.stream);
  const edu_code = normalizeEdu(c.edu);
  const bls_code = c.bls_code || (c.bls && (c.bls.code || c.bls.soc)) || null;
  const exams = parseExams(c);
  const skills_list = extractSkillsList(c);
  const roles_list = extractRolesList(c);
  const salary_display = String(c.salary_display || c.salary || 'Not published').trim();

  // Drop match_* tags from careers-data.js offline bundle per spec §5.4
  const cleaned = { ...c };
  delete cleaned.match_streams;
  delete cleaned.match_degrees;
  delete cleaned.match_interests;
  delete cleaned.match_edu;
  delete cleaned.match_fields;

  Object.assign(cleaned, {
    salary_min: min,
    salary_max: max,
    salary_display,
    pay_by_region,
    growth_pct,
    growth_label,
    demand_tier,
    ai_score,
    ai_label,
    regions,
    stream_code,
    edu_code,
    bls_code,
    exams,
    skills_list,
    roles_list
  });

  return { cleaned, meta: { salarySource: source } };
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const careers = loadCareers();
  if (!Array.isArray(careers)) throw new Error('CAREERS_ALL is not an array');

  const review = {
    total: careers.length,
    generatedAt: new Date().toISOString(),
    unpublishedOrUnparsedSalary: [],
    missingGrowthPct: [],
    missingRoadmapPhases: [],
    longTaglines: []
  };

  const migrated = careers.map(c => {
    const { cleaned, meta } = migrateCareer(c);
    if (cleaned.salary_min === null || cleaned.salary_max === null) {
      review.unpublishedOrUnparsedSalary.push({
        id: cleaned.id,
        title: cleaned.title,
        salary: cleaned.salary_display,
        reason: meta.salarySource
      });
    }
    if (cleaned.growth_pct === null) {
      review.missingGrowthPct.push({ id: cleaned.id, title: cleaned.title, growth: cleaned.growth });
    }
    if (!cleaned.roadmap || !cleaned.roadmap.phase1 || !cleaned.roadmap.phase2 || !cleaned.roadmap.phase3) {
      review.missingRoadmapPhases.push({ id: cleaned.id, title: cleaned.title });
    }
    if ((cleaned.tagline || '').length > 120) {
      review.longTaglines.push({ id: cleaned.id, len: cleaned.tagline.length, tagline: cleaned.tagline });
    }
    return cleaned;
  });

  console.log(`Processed ${migrated.length} careers:`);
  console.log(`  - Structured salary parsed: ${migrated.length - review.unpublishedOrUnparsedSalary.length}/${migrated.length}`);
  console.log(`  - Unpublished/unparsed salary: ${review.unpublishedOrUnparsedSalary.length}`);
  console.log(`  - Missing growth_pct: ${review.missingGrowthPct.length}`);
  console.log(`  - Missing roadmap phases: ${review.missingRoadmapPhases.length}`);
  console.log(`  - Taglines > 120 chars: ${review.longTaglines.length}`);

  if (!dryRun) {
    fs.writeFileSync(REPORT_FILE, JSON.stringify(review, null, 2) + '\n', 'utf8');
    const out = 'window.CAREERS_ALL = ' + JSON.stringify(migrated, null, 2) + ';\n';
    fs.writeFileSync(DATA_FILE, out, 'utf8');
    console.log(`Wrote ${DATA_FILE} (${out.length} bytes)`);
    console.log(`Wrote ${REPORT_FILE}`);
  } else {
    console.log('Dry run complete — no files modified.');
  }
}

if (require.main === module) {
  main();
}

module.exports = { migrateCareer };
