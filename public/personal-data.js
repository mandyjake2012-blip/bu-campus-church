(function (root) {
  'use strict';
  const defaults = { hl: {}, notes: {}, fav: [], last: [18, 23], plan: {}, ss: {}, ssn: {}, ga: {}, gd: {}, egw: null, egwc: {}, rhythm: {}, name: '', fs: 18, hy: null, hymnal: 'SDAH', lt: 'ss', kids: false };
  const hymnId = v => (Number.isInteger(v) && v > 0 && v < 1000) || (typeof v === 'string' && /^(?:BRIDGE|NZK|HGPP1849|CH1941|WNY)-[1-9]\d{0,3}[AB]?$/.test(v));
  const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function normalize(raw, books) {
    const out = JSON.parse(JSON.stringify(defaults));
    out.rhythm = root.RhythmData ? root.RhythmData.normalize(raw?.rhythm || {}) : {};
    if (!object(raw)) return out;
    for (const key of ['hl', 'notes', 'plan', 'ss', 'ssn', 'ga', 'gd']) {
      if (!object(raw[key])) continue;
      for (const [k, v] of Object.entries(raw[key]).slice(0, 30000)) {
        if (['__proto__', 'prototype', 'constructor'].includes(k) || k.length > 150) continue;
        if ((key === 'hl' || key === 'notes') && !/^\d{1,2}:\d{1,3}:\d{1,3}$/.test(k)) continue;
        if (key === 'ss') { if (Array.isArray(v)) out[key][k] = v.slice(0, 7).map(Boolean); }
        else if (['notes', 'ssn', 'ga'].includes(key)) { if (typeof v === 'string') out[key][k] = v.slice(0, 20000); }
        else if (v === true || v === 1) out[key][k] = 1;
      }
    }
    if (Array.isArray(raw.fav)) out.fav = [...new Set(raw.fav.filter(hymnId))];
    if (Array.isArray(raw.last) && Number.isInteger(raw.last[0]) && raw.last[0] >= 0 && raw.last[0] < 66 && Number.isInteger(raw.last[1]) && raw.last[1] > 0 && raw.last[1] <= 150) out.last = raw.last.slice(0, 2);
    if (books && (!books[out.last[0]] || out.last[1] > books[out.last[0]][1])) out.last = defaults.last.slice();
    if (typeof raw.name === 'string') out.name = raw.name.slice(0, 80);
    if (Number.isFinite(raw.fs)) out.fs = Math.max(16, Math.min(30, raw.fs));
    if (typeof raw.egw === 'string') out.egw = raw.egw.slice(0, 200);
    if(object(raw.egwc)) for(const [id,count] of Object.entries({stc:13,doa:87,tgc:42,pp:73,pk:60,aa:58})) {
      const v=raw.egwc[id];if(v==='front'||typeof v==='string'&&/^\d{2}$/.test(v)&&+v>=1&&+v<=count)out.egwc[id]=v;
    }
    if (hymnId(raw.hy)) out.hy = raw.hy;
    if (['SDAH','BRIDGE','NZK','HGPP1849','CH1941','WNY','all'].includes(raw.hymnal)) out.hymnal = raw.hymnal;
    out.lt = raw.lt === 'g' ? 'g' : 'ss'; out.kids = raw.kids === true;
    return out;
  }
  function readBackup(text, books) {
    const b = JSON.parse(text);
    if (!object(b) || b.app !== 'bukcc' || b.version !== 1 || !object(b.data)) throw new Error('Choose a BU Church personal backup file.');
    return normalize(b.data, books);
  }
  const api = { defaults, normalize, readBackup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PersonalData = api;
})(typeof window === 'undefined' ? globalThis : window);
