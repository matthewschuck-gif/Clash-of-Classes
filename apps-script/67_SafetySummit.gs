/**
 * File 67: Safety Summit tie-in (Dec 2026).
 *
 * SAFETY_BADGES (ON/OFF) + SAFETY_SUMMIT_SHEET_ID: My Climb shows the student's Safety Summit badges
 * (read from that Sheet's Badges tab: 800#, Name, Squad, Gym, Badge, Earned At). Only the student sees
 * them. "safety" counts toward perks, so the Perks tab rule "safety: 6" (all five protocol badges + the
 * Elite Five) unlocks the SRP Elite Five title.
 *
 * Squad points for badges already arrive separately: Safety Summit queues them on its own Clash
 * Approvals tab and an admin sends them to the events tab (type safety_summit). Nothing here pays points.
 */
const SAFETY_GYMS_ = ['hold', 'secure', 'lockdown', 'evacuate', 'shelter', 'elite'];

// The badge pictures for My Climb (SafetyArt.html), fetched once per device instead of riding in every
// page load (Settings › FAST_LOAD). Pictures only, nothing about any student.
function clashSafetyArt() {
  const key = 'safety-art-' + String(FILE_STAMPS_['SafetyArt.html'] || '');
  const hit = cacheGetBig_(key);
  if (hit) return hit;
  const m = HtmlService.createHtmlOutputFromFile('SafetyArt').getContent().match(/window\.SAFETY_ART\s*=\s*(\{[\s\S]*?\});/);
  if (!m) return '{}'; // not found: the card shows without pictures, and nothing wrong is cached
  cachePutBig_(key, m[1], 21600);
  return m[1];
}

function safetyOn_() {
  return String(getSetting_('SAFETY_BADGES') || 'ON').toUpperCase() !== 'OFF' && !!String(getSetting_('SAFETY_SUMMIT_SHEET_ID') || '').trim();
}

// { badges: ['hold', ...], count: n } for one student; null when off, unreachable or no badges.
function safetyFor_(id) {
  if (!safetyOn_()) return null;
  id = String(id);
  const cache = CacheService.getScriptCache(), key = 'ssb-' + id, hit = cache.get(key);
  if (hit) return hit === '-' ? null : JSON.parse(hit);
  let out = null;
  try {
    const sh = SpreadsheetApp.openById(String(getSetting_('SAFETY_SUMMIT_SHEET_ID')).trim()).getSheetByName('Badges');
    if (sh && sh.getLastRow() > 1) {
      const vals = sh.getDataRange().getValues(), head = vals[0].map(function (h) { return String(h).trim(); });
      const ci = head.indexOf('800#'), gi = head.indexOf('Gym');
      const got = {};
      vals.slice(1).forEach(function (r) {
        const g = String(r[gi] || '').trim().toLowerCase();
        if (id800_(r[ci]) === id && SAFETY_GYMS_.indexOf(g) > -1) got[g] = true;
      });
      const badges = SAFETY_GYMS_.filter(function (g) { return got[g]; });
      if (badges.length) out = { badges: badges, count: badges.length };
    }
  } catch (e) { console.warn('Safety Summit badges: ' + e.message); }
  cache.put(key, out ? JSON.stringify(out) : '-', 600);
  return out;
}
function safetyCount_(id) { try { const s = safetyFor_(id); return s ? s.count : 0; } catch (e) { return 0; } }

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_67_SafetySummit = '29ba4ead1d';

// Run setup adds the SRP Elite Five title to the Perks tab once (never twice, never over an edit).
function ensureSafetyPerk_() {
  const sh = getSheetSafe_('Perks');
  if (!sh) return;
  const have = sheetRows_('Perks').some(function (r) { return String(r['Perk'] || '').trim() === 'SRP Elite Five'; });
  if (!have) sh.appendRow([true, 'SRP Elite Five', 'title', '', 'Earn all five Safety Summit badges and beat the Elite Five Summit.', 'safety: 6']);
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_67_SafetySummit = 'f01f9e0e9c';
