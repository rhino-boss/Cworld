// ═══════════════════════════════════════════════
// 山孩子 — 單頁網頁（hash 路由）
//   #records  #record/ID  #routes[/small|/mine]  #route/CODE
//   #map/big  #map/small[/名稱]  #builder  #done[/small|/tw3000|/jp]  #coef  #gear
// ═══════════════════════════════════════════════

// ── 儲存 ──
const LS = {
  get(k, d) { try { const v = localStorage.getItem('h2.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('h2.' + k, JSON.stringify(v)); } catch {} },
};
const DEFAULT_COEF = { heavy: 1, light: 1, same: true, rest: 10, fatigue: 0 };
const st = {
  coef: LS.get('coef', DEFAULT_COEF),
  records: LS.get('records', []),
  custom: LS.get('custom', []),
  q: '', tag: null, smallTag: null, dayFilter: 'all', undone: false,
  recQ: '', recCat: 'all',
};
const save = k => LS.set(k, st[k]);

// ── 完登紀錄 ──
//   百岳：hikeRecords（登山紀錄，sync.js 會同步到雲端 records.json）
//   小百岳：peaksSmallDone（原本小百岳地圖的勾選清單）
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const hikeRecords = () => readJson('hikeRecords', []);
Object.defineProperty(st, 'done', { get: () => [...completedSetIn(PEAKS, hikeRecords())] });
Object.defineProperty(st, 'doneSmall', { get: () => [...completedSetIn(SMALL_PEAKS, hikeRecords())] });
Object.defineProperty(st, 'done3000', { get: () => [...completedSetIn(TW3000, hikeRecords())] });
Object.defineProperty(st, 'doneJP', { get: () => [...completedSetIn(JP100, hikeRecords())] });
function markDone(names) {
  const done = st.done, add = [...new Set(names)].filter(n => !done.includes(n) && peakByName(n));
  if (!add.length) return add;
  const records = hikeRecords(), today = new Date().toISOString().slice(0, 10);
  add.forEach((n, i) => records.unshift({
    id: Date.now() + i, name: n, date: today, category: '百岳', peaks: [n],
    days: '', location: '', weight: '', distance: '', gain: '', note: '由完百計畫標記完登', photos: [], emoji: '🏔',
  }));
  localStorage.setItem('hikeRecords', JSON.stringify(records));
  warnNoToken();
  return add;
}
// sync.js 每次開頁都會用雲端 records.json 蓋掉本機，沒有 Token 的修改在換頁後會消失
function warnNoToken() {
  if (window.HikeSync && !HikeSync.hasToken()) setTimeout(() => toast('⚠ 未設定雲端 Token，這筆完登換頁後會被雲端資料蓋掉，請按頁尾「雲端同步設定」貼上 Token'), 50);
}

// 制霸地圖只負責顯示，完登狀態一律由「紀錄」裡的山頭標記換算出來；
// 這裡把舊版各自獨立存的勾選清單（h2.done/h2.doneSmall 是很舊的版本，
// peaksSmallDone/peaks3000Done/peaksJPDone 是制霸地圖四分類原本各自的勾選清單）
// 轉成一筆筆紀錄，併入之後就不再使用這些 key。
// nextId：同一次 migrate() 裡會連續呼叫好幾次 foldLegacyDone，若各自用 Date.now()
// 當 id 會撞號（同一毫秒內執行完），所以用共用的遞增計數器確保每筆紀錄 id 不重複
let legacyIdSeed = Date.now();
function foldLegacyDone(names, dataset, label) {
  if (!names || !names.length) return;
  const already = completedSetIn(dataset, hikeRecords());
  const add = names.filter(n => !already.has(n) && dataset.some(p => p.name === n));
  if (!add.length) return;
  const records = hikeRecords(), today = new Date().toISOString().slice(0, 10);
  add.forEach(n => records.unshift({
    id: legacyIdSeed++, name: n, date: today, category: label, peaks: [n],
    days: '', weight: '', distance: '', gain: '', note: '由制霸地圖舊資料轉入', photos: [], emoji: '🏔',
  }));
  localStorage.setItem('hikeRecords', JSON.stringify(records));
}
function migrate() {
  foldLegacyDone(LS.get('done', null), PEAKS, '百岳');
  foldLegacyDone(LS.get('doneSmall', null), SMALL_PEAKS, '小百岳');
  try { localStorage.removeItem('h2.done'); localStorage.removeItem('h2.doneSmall'); } catch {}

  foldLegacyDone(readJson('peaksSmallDone', null), SMALL_PEAKS, '小百岳');
  foldLegacyDone(readJson('peaks3000Done', null), TW3000, '台灣高峰');
  foldLegacyDone(readJson('peaksJPDone', null), JP100, '日本百名山');
  try {
    localStorage.removeItem('peaksSmallDone');
    localStorage.removeItem('peaks3000Done');
    localStorage.removeItem('peaksJPDone');
  } catch {}
}

// ── 工具 ──
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const hhmm = m => { m = Math.round(m); const d = Math.floor(m / 1440); m = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}` + (d > 0 ? '⁺¹' : ''); };
const dur = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${pad(r)}m` : `${r}m`; };
const km = v => (v >= 10 ? v.toFixed(1) : v.toFixed(1)) + 'k';
const DAY_COLORS = ['#e8457c', '#5aa86e', '#8a5fd8', '#2f7fc6', '#e0a020', '#2a9d8f', '#d86a3c', '#7a8a2e'];
const peakByName = n => PEAKS.find(p => p.name === n);
// 距離／爬升：任一段沒有資料，總和就算「未知」(null)
const has = v => v !== null && v !== undefined && v !== '';
const addK = (acc, v) => acc === null || !has(v) ? null : acc + v;
const kmup = (km, up, down) => [has(km) ? (+km).toFixed(1) + 'k' : '', has(up) ? '↑' + up : '', has(down) ? '↓' + down : ''].filter(Boolean).join(' ');
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), msg.length > 30 ? 4500 : 1800); }
function haversine(a, b, c, d) {
  const R = 6371000, r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function nearestPeak(lat, lng) {
  let best = null, bd = Infinity;
  PEAKS.forEach(p => { const d = haversine(lat, lng, p.lat, p.lng); if (d < bd) { bd = d; best = p; } });
  return { peak: best, dist: bd };
}
function modal(html) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box">${html}<button class="btn block" style="margin-top:10px" data-close>關閉</button></div>`;
  m.addEventListener('click', e => { if (e.target === m || e.target.hasAttribute('data-close')) m.remove(); });
  document.body.appendChild(m);
  return m;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('已複製'); } catch { toast('無法複製，請手動選取'); }
}
function showHelp() {
  modal(`<h3 style="font-family:var(--serif);margin-bottom:8px">怎麼用</h3>
  <p class="small muted" style="line-height:1.8">
  ・<b>紀錄</b>：新增一筆登山紀錄，上傳 GPX 會自動算日期、距離、爬升，還會偵測經過的百岳。<br>
  ・<b>路線</b>：挑一條百岳路線或自己建，參考上河步程規劃行程。<br>
  ・<b>上河係數</b>：實際行進時間 ÷ 上河步程。1.0 = 跟上河地圖一樣快，0.8 = 快兩成。<br>
  ・<b>制霸地圖</b>：百岳、小百岳、台灣高峰、日本百名山四類清單，勾選完登的山；百岳還能用照片 GPS 自動補登。<br>
  ・<b>裝備</b>：裝備清單，點一下切換已擁有，會算總重量。<br>
  ・<b>係數</b>：用過去的紀錄算出自己的上河係數，套用到行程規劃。<br><br>
  資料都存在這台裝置的瀏覽器裡。路線步程為示範資料，出發前請再查證。</p>`);
}

// ── 路線 ──
const allRoutes = () => [...ROUTES, ...st.custom];
const getRoute = code => allRoutes().find(r => r.code === code);
function routeStats(r) {
  let sh = 0, dist = 0, up = 0, down = 0;
  r.days.forEach(d => d.forEach((p, i) => { if (i) { sh += p[1]; dist = addK(dist, p[2]); up = addK(up, p[3]); down = addK(down, p[4]); } }));
  return { days: r.days.length, sh, dist, up, down };
}
const routeHasTag = (r, k) => k === 'single' ? r.days.length === 1 : (r.tags || []).includes(k);
const routeDone = r => r.peaks.length && r.peaks.every(n => st.done.includes(n));
function routeMatches(r, q) {
  if (!q) return true;
  const hay = [r.code, r.name, r.desc, ...r.peaks, ...r.days.flat().map(p => p[0])].join(' ');
  return hay.includes(q);
}

// ═══════════════ 畫面 ═══════════════
const view = () => $('#view');
let mapObj = null;

function render() {
  const h = location.hash.slice(1) || 'records';
  const [a, b, c] = h.split('/').map(decodeURIComponent);
  const tab = { records: 'records', record: 'records', routes: 'routes', route: 'routes', map: 'routes', builder: 'routes', gear: 'gear', done: 'done', coef: 'coef' }[a] || 'records';
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
  document.querySelectorAll('.modal').forEach(m => m.remove());
  if (mapObj) { mapObj.remove(); mapObj = null; }
  ({
    records: renderRecords, record: () => renderRecordDetail(b), routes: () => renderRoutes(b || 'big'),
    route: () => renderRoute(b), map: () => renderMap(b, c), builder: renderBuilder,
    gear: renderGear, done: () => renderDone(b), coef: renderCoef,
  }[a] || renderRecords)();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

// ── 紀錄（上傳 GPX 自動算距離／爬升／經過的山頭，沿用舊版「紀錄列表」設計）──
const REC_CATS = ['百岳', '中級山', '郊山', '其他'];
// 手動搜尋加入山頭：百岳／小百岳／台灣高峰／日本百名山都能搜，制霸地圖的完登狀態就是從這裡（紀錄）算出來的
const PEAK_SOURCES = [
  { label: '百岳', data: () => PEAKS },
  { label: '小百岳', data: () => SMALL_PEAKS },
  { label: '高峰', data: () => TW3000 },
  { label: '日本百名山', data: () => JP100 },
];
function searchAllPeaks(q) {
  q = q.trim(); if (!q) return [];
  const seen = new Set(), out = [];
  for (const src of PEAK_SOURCES) {
    for (const p of src.data()) {
      if (!p.name.includes(q) || seen.has(p.name)) continue;
      seen.add(p.name);
      out.push({ name: p.name, alt: p.alt, label: src.label });
      if (out.length >= 30) return out;
    }
  }
  return out;
}
function analyzeGpxText(text, fileName) {
  const xml = new DOMParser().parseFromString(text, 'text/xml');
  if (xml.querySelector('parsererror')) throw new Error('檔案格式不是有效的 XML');
  const segs = [...xml.querySelectorAll('trkseg')];
  const segments = segs.length ? segs.map(s => [...s.querySelectorAll('trkpt')]) : [[...xml.querySelectorAll('trkpt, rtept')]];
  let dist = 0, gain = 0, loss = 0, maxAlt = -Infinity;
  const points = [];
  segments.forEach(pts => {
    let prev = null, refEle = null;
    pts.forEach(pt => {
      const lat = parseFloat(pt.getAttribute('lat')), lon = parseFloat(pt.getAttribute('lon'));
      if (!isFinite(lat) || !isFinite(lon)) return;
      const eleEl = pt.querySelector('ele'), ele = eleEl ? parseFloat(eleEl.textContent) : null;
      const timeEl = pt.querySelector('time'), time = timeEl ? new Date(timeEl.textContent) : null;
      const p = { lat, lon, ele, time: (time && !isNaN(time)) ? time : null };
      if (prev) dist += haversineM(prev.lat, prev.lon, lat, lon);
      if (ele !== null && isFinite(ele)) {
        if (ele > maxAlt) maxAlt = ele;
        if (refEle === null) refEle = ele;
        const diff = ele - refEle;
        if (diff > 3) { gain += diff; refEle = ele; } else if (diff < -3) { loss += -diff; refEle = ele; }
      }
      prev = p; points.push(p);
    });
  });
  if (!points.length) throw new Error('GPX 檔案中找不到軌跡點');
  const times = points.map(p => p.time).filter(Boolean);
  const t0 = times[0] || null, t1 = times[times.length - 1] || null;
  let durationH = null, startDate = '', dayCount = 0;
  if (t0) {
    startDate = t0.toISOString().slice(0, 10);
    if (t1) {
      durationH = (t1 - t0) / 3600000;
      const d0 = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate());
      const d1 = new Date(t1.getFullYear(), t1.getMonth(), t1.getDate());
      dayCount = Math.round((d1 - d0) / 86400000) + 1;
    }
  }
  const trkNameEl = xml.querySelector('trk > name');
  return {
    points,
    wptNames: [...xml.querySelectorAll('wpt > name')].map(n => n.textContent.trim()).filter(Boolean),
    stats: {
      distKm: +(dist / 1000).toFixed(2), gainM: Math.round(gain), lossM: Math.round(loss),
      maxAlt: isFinite(maxAlt) ? Math.round(maxAlt) : null, durationH, startDate, dayCount,
      trkName: trkNameEl ? trkNameEl.textContent.trim() : '', fileName,
    },
  };
}
function fmtDur(hours) {
  const h = Math.floor(hours), m = Math.round((hours - h) * 60);
  return h >= 24 ? `${Math.floor(h / 24)}天${h % 24}小時` : (h ? `${h}小時${m}分` : `${m}分`);
}
function compressImage(file, maxDim = 1400, quality = 0.72) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(null);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}
const saveRecords = list => { try { localStorage.setItem('hikeRecords', JSON.stringify(list)); return true; } catch { return false; } };

function renderRecords() {
  view().innerHTML = `<div class="page-head"><div><div class="hicon">📋</div><h1 class="page">紀錄</h1>
      <p>上傳 GPX，自動算距離、爬升、經過的山頭。</p></div>
      <button class="btn dark" id="add-rec">＋ 新增紀錄</button></div>
    <div class="toolbar"><div class="search">🔍<input id="rq" placeholder="搜尋山名、地點…" value="${esc(st.recQ)}"></div>
    <div class="filters">${['all', ...REC_CATS].map(c => `<button class="${st.recCat === c ? 'on' : ''}" data-cat="${c}">${c === 'all' ? '全部' : c}</button>`).join('')}</div></div>
    <div id="rec-body"></div>`;
  $('#rq').oninput = e => { st.recQ = e.target.value; drawRecList(); };
  view().querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
    st.recCat = b.dataset.cat;
    view().querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x === b));
    drawRecList();
  });
  $('#add-rec').onclick = openAddRecord;
  drawRecList();
}
// 還沒有任何紀錄時顯示的範例卡片（純示意，不可點、不存進 localStorage；一旦有真實紀錄就自動消失）
const REC_EXAMPLES = [
  { emoji: '🏔', name: '玉山主峰單攻', meta: '2026-03-14 · 當日來回 · 百岳 · 🏔 玉山' },
  { emoji: '🌄', name: '嘉明湖三天兩夜', meta: '2026-05-02 · 3天2夜 · 百岳 · 🏔 三叉山、向陽山' },
  { emoji: '🌲', name: '合歡群峰一日', meta: '2026-07-20 · 當日來回 · 百岳 · 🏔 合歡山、石門山' },
];
function drawRecList() {
  const all = hikeRecords();
  const q = st.recQ.toLowerCase();
  const list = all.filter(r => (st.recCat === 'all' || r.category === st.recCat)
    && (!q || (r.name + (r.location || '') + (r.peaks || []).join('')).toLowerCase().includes(q)));
  if (!all.length) {
    $('#rec-body').innerHTML = `<p class="xs muted" style="margin-bottom:8px">還沒有紀錄，點右上角「＋ 新增紀錄」開始吧！以下是範例：</p>
      <div class="list" style="opacity:.55">${REC_EXAMPLES.map(r => `<div class="item" style="cursor:default">
        <div class="rec-thumb">${r.emoji}</div>
        <div class="grow"><div class="t">${esc(r.name)}<span class="xs" style="margin-left:6px;font-weight:400;color:var(--ink-3)">範例</span></div>
          <div class="s">${esc(r.meta)}</div></div></div>`).join('')}</div>`;
    return;
  }
  $('#rec-body').innerHTML = list.length ? `<div class="list">${list.map(r => `<a class="item" href="#record/${r.id}">
        <div class="rec-thumb">${r.photos && r.photos.length ? `<img src="${r.photos[0]}">` : (r.emoji || '🏔')}</div>
        <div class="grow"><div class="t">${esc(r.name)}</div>
          <div class="s">${[r.date, r.days, r.category].filter(Boolean).join(' · ')}${r.peaks && r.peaks.length ? ' · 🏔 ' + r.peaks.join('、') : ''}</div></div>
        <span class="chev">›</span></a>`).join('')}</div>`
    : `<div class="card empty">沒有符合的紀錄</div>`;
}

function openAddRecord() {
  let gpx = null, photos = [], selectedPeaks = new Set(), detected = [];
  const m = modal(`<b>＋ 新增登山紀錄</b>
    <div class="field" style="margin-top:12px"><label>📂 上傳 GPX（自動算日期／距離／爬升／經過的山頭）</label>
      <input type="file" id="r-gpx" accept=".gpx"></div>
    <div id="r-gpx-sum" class="stats" style="display:none;grid-template-columns:repeat(3,1fr);margin:10px 0"></div>
    <div id="r-peaks" style="display:none">
      <div class="row" style="justify-content:space-between;align-items:center;margin-top:8px">
        <span class="xs muted">偵測到的山頭，點一下加入／排除</span>
        <select id="r-th" class="start-sel"><option value="200">200m</option><option value="400" selected>400m</option><option value="800">800m</option></select>
      </div>
      <div class="chips" id="r-chips" style="flex-wrap:wrap;margin-top:8px"></div>
    </div>
    <div class="field" style="margin-top:12px"><label>手動加入山頭（百岳／小百岳／台灣高峰／日本百名山都能搜）</label>
      <input id="r-peak-q" placeholder="輸入山名搜尋…" autocomplete="off">
      <div class="chips" id="r-peak-results" style="flex-wrap:wrap;margin-top:6px"></div>
      <div class="chips" id="r-manual-chips" style="flex-wrap:wrap;margin-top:6px"></div></div>
    <div class="field" style="margin-top:12px"><label>紀錄名稱（沒上傳 GPX 時手動填）</label><input id="r-name" placeholder="例：玉山主峰單攻"></div>
    <div class="field"><label>日期</label><input type="date" id="r-date"></div>
    <div class="field"><label>分類</label><select id="r-cat">${REC_CATS.map(c => `<option>${c}</option>`).join('')}</select></div>
    <div class="field"><label>天數</label><input id="r-days" placeholder="當日來回 / 2天1夜"></div>
    <div class="field"><label>🎒 背包負重 (kg)</label><input type="number" id="r-weight" min="0" step="0.5"></div>
    <div class="field"><label>📷 照片</label><input type="file" id="r-photos" accept="image/*" multiple>
      <div id="r-photo-row" class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px"></div></div>
    <div class="field"><label>備註 / 心得</label><textarea id="r-note" rows="3" style="width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:4px;background:var(--bg);font:inherit"></textarea></div>
    <button class="btn dark block" id="r-save">儲存紀錄</button>`);

  const drawChips = () => {
    m.querySelector('#r-chips').innerHTML = detected.length
      ? detected.map(p => `<button type="button" class="tag ${selectedPeaks.has(p.name) ? 'camp' : ''}" data-n="${esc(p.name)}">${esc(p.name)}<small>${p.alt}m</small></button>`).join('')
      : '<span class="xs muted">沒有偵測到百岳，紀錄會用軌跡名稱命名</span>';
    m.querySelector('#r-chips').querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      const n = b.dataset.n;
      selectedPeaks.has(n) ? selectedPeaks.delete(n) : selectedPeaks.add(n);
      drawChips();
      m.querySelector('#r-name').value = [...selectedPeaks].join('、') || gpx?.trkName || m.querySelector('#r-name').value;
    });
  };
  const drawManualChips = () => {
    const manual = [...selectedPeaks].filter(n => !detected.some(d => d.name === n));
    const el = m.querySelector('#r-manual-chips');
    el.innerHTML = manual.map(n => `<button type="button" class="tag camp" data-n="${esc(n)}">${esc(n)} ✕</button>`).join('');
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { selectedPeaks.delete(b.dataset.n); drawManualChips(); });
  };
  m.querySelector('#r-peak-q').oninput = e => {
    const hits = searchAllPeaks(e.target.value).filter(p => !selectedPeaks.has(p.name));
    m.querySelector('#r-peak-results').innerHTML = hits.length ? hits.map(p =>
      `<button type="button" class="tag" data-n="${esc(p.name)}">${esc(p.name)} <small>${esc(p.label)}</small></button>`).join('')
      : (e.target.value.trim() ? '<span class="xs muted">沒有符合的山頭</span>' : '');
    m.querySelector('#r-peak-results').querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      selectedPeaks.add(b.dataset.n); drawManualChips();
      m.querySelector('#r-peak-q').value = ''; m.querySelector('#r-peak-results').innerHTML = '';
    });
  };
  drawManualChips();
  m.querySelector('#r-gpx').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const res = analyzeGpxText(ev.target.result, f.name);
        gpx = { ...res.stats, points: res.points };
        const manualKept = [...selectedPeaks].filter(n => !detected.some(d => d.name === n));
        detected = detectPeaksNearTrack(res.points, +m.querySelector('#r-th').value);
        res.wptNames.forEach(n => PEAKS.forEach(p => {
          if (n.includes(p.name) && !detected.some(d => d.name === p.name)) detected.push({ rank: p.rank, name: p.name, alt: p.alt, distM: null });
        }));
        selectedPeaks = new Set([...detected.map(d => d.name), ...manualKept]);
        m.querySelector('#r-gpx-sum').style.display = 'grid';
        m.querySelector('#r-gpx-sum').innerHTML = `<div><small>距離</small><b>${gpx.distKm} km</b></div><div><small>爬升</small><b>↑${gpx.gainM}m</b></div><div><small>最高點</small><b>${gpx.maxAlt ?? '—'}m</b></div>`;
        m.querySelector('#r-peaks').style.display = 'block';
        drawChips(); drawManualChips();
        if (gpx.startDate) m.querySelector('#r-date').value = gpx.startDate;
        m.querySelector('#r-days').value = gpx.dayCount > 1 ? `${gpx.dayCount}天${gpx.dayCount - 1}夜` : '當日來回';
        const names = [...selectedPeaks];
        m.querySelector('#r-name').value = names.join('、') || gpx.trkName || f.name.replace(/\.gpx$/i, '');
        m.querySelector('#r-cat').value = names.length ? '百岳' : (gpx.maxAlt >= 1000 ? '中級山' : '郊山');
      } catch (err) { toast('GPX 解析失敗：' + err.message); }
    };
    reader.readAsText(f);
  };
  m.querySelector('#r-th').onchange = () => {
    if (!gpx) return;
    const manualKept = [...selectedPeaks].filter(n => !detected.some(d => d.name === n));
    detected = detectPeaksNearTrack(gpx.points, +m.querySelector('#r-th').value);
    selectedPeaks = new Set([...detected.map(d => d.name), ...manualKept]);
    drawChips(); drawManualChips();
  };
  m.querySelector('#r-photos').onchange = async e => {
    const files = [...e.target.files].slice(0, 9);
    m.querySelector('#r-photo-row').innerHTML = '<span class="xs muted">處理中…</span>';
    photos = (await Promise.all(files.map(f => compressImage(f)))).filter(Boolean);
    m.querySelector('#r-photo-row').innerHTML = photos.map(u => `<img src="${u}" style="width:52px;height:52px;object-fit:cover;border-radius:6px">`).join('');
  };
  m.querySelector('#r-save').onclick = () => {
    const name = m.querySelector('#r-name').value.trim();
    const date = m.querySelector('#r-date').value;
    if (!name || !date) { toast('請填紀錄名稱和日期'); return; }
    const emojis = ['🏔', '🌲', '🌿', '🌄', '❄️', '🗻', '⛰️', '🌅'];
    const record = {
      id: Date.now(), name, date, category: m.querySelector('#r-cat').value,
      days: m.querySelector('#r-days').value.trim(), peaks: [...selectedPeaks],
      distance: gpx?.distKm, gain: gpx?.gainM, loss: gpx?.lossM, maxAlt: gpx?.maxAlt,
      duration: gpx?.durationH != null ? fmtDur(gpx.durationH) : undefined, gpxFile: gpx?.fileName,
      weight: m.querySelector('#r-weight').value, note: m.querySelector('#r-note').value.trim(),
      photos, emoji: emojis[Math.floor(Math.random() * emojis.length)],
    };
    if (!saveRecords([record, ...hikeRecords()])) { toast('儲存失敗，瀏覽器空間可能已滿'); return; }
    m.remove(); renderRecords();
  };
}

function renderRecordDetail(id) {
  const all = hikeRecords(), r = all.find(x => x.id == id);
  if (!r) { view().innerHTML = '<div class="empty">找不到這筆紀錄。<br><a href="#records">回紀錄列表</a></div>'; return; }
  const cell = (k, v) => (v || v === 0) ? `<div><small>${k}</small><b>${v}</b></div>` : '';
  const stats = [
    cell('距離', r.distance ? Number(r.distance).toFixed(2) + ' km' : ''),
    cell('總爬升', r.gain ? '↑' + Number(r.gain).toLocaleString() + ' m' : ''),
    cell('總下降', r.loss ? '↓' + Number(r.loss).toLocaleString() + ' m' : ''),
    cell('最高點', r.maxAlt ? Number(r.maxAlt).toLocaleString() + ' m' : ''),
    cell('耗時', r.duration),
    cell('背包負重', r.weight ? r.weight + ' kg' : ''),
  ].filter(Boolean);
  view().innerHTML = `<a class="crumb" href="#records">‹ 紀錄</a>
    <div class="page-head"><div><div class="hicon">${r.emoji || '🏔'}</div><h1 class="page">${esc(r.name)}</h1>
      <p>${esc([r.date, r.days, r.category].filter(Boolean).join(' · '))}</p></div>
      <div class="row"><button class="btn" id="rd-edit">✏️ 編輯</button><button class="btn" id="rd-del" style="color:var(--red)">刪除</button></div></div>
    ${stats.length ? `<div class="card pad"><div class="stats" style="grid-template-columns:repeat(3,1fr)">${stats.join('')}</div></div>` : ''}
    ${r.peaks && r.peaks.length ? `<h2 class="h-serif">走過的山頭（${r.peaks.length}）</h2>
      <div class="row" style="flex-wrap:wrap">${r.peaks.map(p => { const rk = peakRankOf(p); return `<span class="tag camp">${rk ? 'No.' + rk + ' ' : ''}${esc(p)}</span>`; }).join('')}</div>` : ''}
    ${r.note ? `<h2 class="h-serif">備註</h2><p class="small">${esc(r.note).replace(/\n/g, '<br>')}</p>` : ''}
    ${r.photos && r.photos.length ? `<h2 class="h-serif">照片</h2><div class="row" style="flex-wrap:wrap">${r.photos.map(p => `<img src="${p}" style="width:84px;height:84px;object-fit:cover;border-radius:8px">`).join('')}</div>` : ''}`;
  $('#rd-del').onclick = () => {
    if (!confirm('確定刪除這筆紀錄？')) return;
    saveRecords(all.filter(x => x.id !== r.id));
    location.hash = '#records';
  };
  $('#rd-edit').onclick = () => openEditRecord(r);
}

function openEditRecord(r) {
  const all = hikeRecords();
  let photos = [...(r.photos || [])], peaks = new Set(r.peaks || []);
  const m = modal(`<b>✏️ 編輯紀錄</b>
    <div class="field" style="margin-top:12px"><label>紀錄名稱</label><input id="e-name" value="${esc(r.name)}"></div>
    <div class="field"><label>日期</label><input type="date" id="e-date" value="${r.date || ''}"></div>
    <div class="field"><label>分類</label><select id="e-cat">${REC_CATS.map(c => `<option ${r.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <div class="field"><label>天數</label><input id="e-days" value="${esc(r.days || '')}"></div>
    <div class="field"><label>距離 (km)</label><input type="number" id="e-dist" step="0.01" value="${r.distance ?? ''}"></div>
    <div class="field"><label>總爬升 (m)</label><input type="number" id="e-gain" value="${r.gain ?? ''}"></div>
    <div class="field"><label>🎒 背包負重 (kg)</label><input type="number" id="e-weight" step="0.5" value="${r.weight ?? ''}"></div>
    <div class="field"><label>走過的山頭</label><div class="chips" id="e-chips" style="flex-wrap:wrap"></div>
      <input id="e-peak-q" placeholder="輸入山名搜尋加入（百岳／小百岳／台灣高峰／日本百名山）" autocomplete="off" style="margin-top:8px">
      <div class="chips" id="e-peak-results" style="flex-wrap:wrap;margin-top:6px"></div></div>
    <div class="field"><label>📷 照片</label><div id="e-photo-row" class="row" style="flex-wrap:wrap;gap:6px"></div>
      <input type="file" id="e-add-photo" accept="image/*" multiple style="margin-top:8px"></div>
    <div class="field"><label>備註 / 心得</label><textarea id="e-note" rows="3" style="width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:4px;background:var(--bg);font:inherit">${esc(r.note || '')}</textarea></div>
    <button class="btn dark block" id="e-save">儲存變更</button>`);
  const drawChips = () => {
    m.querySelector('#e-chips').innerHTML = [...peaks].map(n => `<button type="button" class="tag camp" data-n="${esc(n)}">${esc(n)} ✕</button>`).join('') || '<span class="xs muted">無</span>';
    m.querySelector('#e-chips').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { peaks.delete(b.dataset.n); drawChips(); });
  };
  m.querySelector('#e-peak-q').oninput = e => {
    const hits = searchAllPeaks(e.target.value).filter(p => !peaks.has(p.name));
    m.querySelector('#e-peak-results').innerHTML = hits.length ? hits.map(p =>
      `<button type="button" class="tag" data-n="${esc(p.name)}">${esc(p.name)} <small>${esc(p.label)}</small></button>`).join('')
      : (e.target.value.trim() ? '<span class="xs muted">沒有符合的山頭</span>' : '');
    m.querySelector('#e-peak-results').querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      peaks.add(b.dataset.n); drawChips();
      m.querySelector('#e-peak-q').value = ''; m.querySelector('#e-peak-results').innerHTML = '';
    });
  };
  const drawPhotos = () => {
    m.querySelector('#e-photo-row').innerHTML = photos.map((p, i) => `<span style="position:relative;display:inline-block"><img src="${p}" style="width:52px;height:52px;object-fit:cover;border-radius:6px">
      <button type="button" data-i="${i}" style="position:absolute;top:-6px;right:-6px;background:var(--dark);color:#fff;border-radius:50%;width:18px;height:18px;font-size:.65rem;line-height:1">✕</button></span>`).join('');
    m.querySelector('#e-photo-row').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { photos.splice(+b.dataset.i, 1); drawPhotos(); });
  };
  drawChips(); drawPhotos();
  m.querySelector('#e-add-photo').onchange = async e => {
    const added = (await Promise.all([...e.target.files].slice(0, 9 - photos.length).map(f => compressImage(f)))).filter(Boolean);
    photos = [...photos, ...added].slice(0, 9); drawPhotos();
  };
  m.querySelector('#e-save').onclick = () => {
    const name = m.querySelector('#e-name').value.trim(), date = m.querySelector('#e-date').value;
    if (!name || !date) { toast('紀錄名稱和日期不能空白'); return; }
    const updated = {
      ...r, name, date, category: m.querySelector('#e-cat').value, days: m.querySelector('#e-days').value.trim(),
      distance: m.querySelector('#e-dist').value, gain: m.querySelector('#e-gain').value, weight: m.querySelector('#e-weight').value,
      note: m.querySelector('#e-note').value.trim(), peaks: [...peaks], photos,
    };
    if (!saveRecords(all.map(x => x.id === r.id ? updated : x))) { toast('儲存失敗，瀏覽器空間可能已滿'); return; }
    m.remove(); renderRecordDetail(r.id);
  };
}

// ── 路線 ──
function renderRoutes(seg) {
  const segBar = `<div class="seg">
    <a href="#routes" class="${seg === 'big' ? 'on' : ''}">百岳路線<small>${ROUTES.length}</small></a>
    <a href="#routes/small" class="${seg === 'small' ? 'on' : ''}">小百岳<small>${SMALL_PEAKS.length}</small></a>
    <a href="#routes/mine" class="${seg === 'mine' ? 'on' : ''}">我的<small>${st.custom.length}</small></a></div>`;
  view().innerHTML = `<div class="page-head"><div><div class="hicon">⛰️</div><h1 class="page">路線</h1>
      <p>百岳路線、小百岳，或用 GPX／自組建立自己的路線。</p></div></div>
    <div class="toolbar"><div class="search">🔍<input id="q" placeholder="搜尋百岳、小百岳、山屋、登山口、路線…" value="${esc(st.q)}"></div>
    ${segBar}</div><div id="seg-body"></div>
    <p class="foot-note">內建路線步程取自上河文化 2004 步程示意圖（郡大山、羊頭山除外），上河圖沒有距離與爬升所以顯示「—」。地圖底圖 © OpenStreetMap contributors。出發前請再確認路況與水源。</p>`;
  $('#q').oninput = e => { st.q = e.target.value.trim(); body(); };
  const body = () => ({ big: segBig, small: segSmall, mine: segMine }[seg] || segBig)($('#seg-body'));
  body();
}

function segBig(el) {
  const doneN = st.done.length;
  const list = ROUTES.filter(r => routeMatches(r, st.q))
    .filter(r => !st.tag || routeHasTag(r, st.tag))
    .filter(r => st.dayFilter === 'all' || (st.dayFilter === '1' ? r.days.length === 1 : st.dayFilter === '23' ? r.days.length >= 2 && r.days.length <= 3 : r.days.length >= 4))
    .filter(r => !st.undone || !routeDone(r));
  const tag = ROUTE_TAGS.find(t => t.key === st.tag);
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div class="small">完登 <b style="font-size:1.2rem">${doneN}</b> / 100</div>
      <a class="pill" href="#map/big" style="text-decoration:none">百岳總覽地圖 ›</a></div>
    <div class="hscroll">${ROUTE_TAGS.map(t => `<button class="cat ${st.tag === t.key ? 'on' : ''}" data-tag="${t.key}"><b>${t.title}</b><span>${ROUTES.filter(r => routeHasTag(r, t.key)).length} 條</span></button>`).join('')}</div>
    ${tag ? `<div class="sec-h"><h3>${tag.title}</h3><button class="pill" data-tag="">× 看全部</button></div><p class="xs muted" style="margin-bottom:10px">${tag.sub}</p>` : ''}
    <div class="filters">
      <select id="df"><option value="all">天數</option><option value="1">1 天</option><option value="23">2–3 天</option><option value="4">4 天以上</option></select>
      <button id="ud" class="${st.undone ? 'on' : ''}">未完登</button>
    </div>
    <p class="xs muted" style="margin-bottom:6px">${list.length} 條</p>
    <div class="list cards">${list.map(routeItem).join('') || '<div class="empty">沒有符合的路線</div>'}</div>`;
  el.querySelector('#df').value = st.dayFilter;
  el.querySelector('#df').onchange = e => { st.dayFilter = e.target.value; segBig(el); };
  el.querySelector('#ud').onclick = () => { st.undone = !st.undone; segBig(el); };
  el.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => { st.tag = b.dataset.tag && b.dataset.tag !== st.tag ? b.dataset.tag : null; segBig(el); });
}
function routeItem(r) {
  const s = routeStats(r);
  const nDone = r.peaks.filter(n => st.done.includes(n)).length;
  return `<a class="item" href="#route/${encodeURIComponent(r.code)}"><div class="grow">
    <div class="t"><span class="code">${esc(r.code)}</span> ${esc(r.name)}</div>
    <div class="s">${s.days} 天 · 上河 ${s.sh} 分${has(s.dist) ? ` · ${s.dist.toFixed(1)} km` : ''}${has(s.up) ? ` · ↑${s.up}` : ''}</div>
    <div class="s">百岳 ${r.peaks.length} 座${nDone ? `（已完登 ${nDone}）` : ''}</div></div><span class="chev">›</span></a>`;
}

function segSmall(el) {
  const list = SMALL_PEAKS.filter(p => !st.q || (p.name + p.region + p.trail).includes(st.q)).filter(p => !st.smallTag || p.tags.includes(st.smallTag));
  const tag = SMALL_TAGS.find(t => t.key === st.smallTag);
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div class="small">完登 <b style="font-size:1.2rem">${st.doneSmall.length}</b> / ${SMALL_PEAKS.length}</div>
      <a class="pill" href="#map/small" style="text-decoration:none">小百岳總覽地圖 ›</a></div>
    <div class="hscroll">${SMALL_TAGS.map(t => `<button class="cat ${st.smallTag === t.key ? 'on' : ''}" data-tag="${t.key}"><b>${t.title}</b><span>${SMALL_PEAKS.filter(p => p.tags.includes(t.key)).length} 座</span></button>`).join('')}</div>
    ${tag ? `<div class="sec-h"><h3>${tag.title}</h3><button class="pill" data-tag="">× 看全部</button></div><p class="xs muted" style="margin-bottom:10px">${tag.sub}</p>` : ''}
    <p class="xs muted" style="margin-bottom:6px">${list.length} 座</p>
    <div class="list cards">${list.map(p => `<div class="item">
      <input type="checkbox" disabled ${st.doneSmall.includes(p.name) ? 'checked' : ''}>
      <a class="grow" href="#map/small/${encodeURIComponent(p.name)}" style="text-decoration:none">
        <div class="t">${p.n ? `<span class="n">${p.n}</span>` : ''}${esc(p.name)}</div>
        <div class="s">${p.alt} m · ${esc(p.region)} · ${esc(p.trail)}</div></a>
      <a class="chev" href="#map/small/${encodeURIComponent(p.name)}" style="text-decoration:none">›</a></div>`).join('') || '<div class="empty">沒有符合的山</div>'}</div>`;
  el.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => { st.smallTag = b.dataset.tag && b.dataset.tag !== st.smallTag ? b.dataset.tag : null; segSmall(el); });
}

function segMine(el) {
  const mine = st.custom.filter(r => routeMatches(r, st.q));
  el.innerHTML = `<div class="tools">
    <a class="action-card hl" href="#builder"><b>＋ 自組路線</b><p>一段一段填入地點與上河步程，也可以標記過夜點、輕裝單攻段。</p></a>
    <label class="action-card dashed" style="cursor:pointer"><b>＋ 匯入 GPX 建立新路線</b>
      <p>可用健行筆記、Hikingbook、Garmin 匯出的軌跡；有航點會自動帶入節點名稱，有時間紀錄會自動找出過夜點。</p>
      <input type="file" accept=".gpx,application/gpx+xml" id="gpx-in" hidden></label></div>
    ${mine.length ? `<div class="list cards">${mine.map(routeItem).join('')}</div>` : '<p class="small muted" style="line-height:1.7">還沒有自己的路線。用上面兩種方式建立。</p>'}`;
  el.querySelector('#gpx-in').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const r = gpxToRoute(await f.text(), f.name.replace(/\.gpx$/i, ''));
      st.custom.push(r); save('custom'); location.hash = '#route/' + encodeURIComponent(r.code);
    } catch (err) { toast('GPX 讀取失敗：' + err.message); }
  };
}

// ── 路線詳情 ──
function renderRoute(code) {
  const r = getRoute(code);
  if (!r) { view().innerHTML = '<div class="empty">找不到路線。<br><a href="#routes">回路線</a></div>'; return; }
  const s = routeStats(r);
  const custom = st.custom.includes(r);
  view().innerHTML = `
    <a class="crumb" href="${custom ? '#routes/mine' : '#routes'}">‹ 路線</a>
    <div class="page-head"><div>
      <div class="trip-title"><span class="code lg">${esc(r.code)}</span> ${esc(r.name)}</div>
      <div class="small muted">${esc(r.desc || '')}</div>
      <div class="xs muted" style="margin-top:4px">步程來源：${esc(r.src || '自建')}</div>
      ${r.note ? `<div class="warn" style="margin-bottom:0">⚠ ${esc(r.note)}</div>` : ''}</div></div>
    <div class="layout"><aside class="side">
    <div class="card pad" style="margin-bottom:14px">
      <div class="stats" style="margin:0">
        <div><small>天數</small><b>${s.days} 天</b></div>
        <div><small>上河</small><b>${s.sh} 分</b></div>
        <div><small>距離</small><b>${has(s.dist) ? s.dist.toFixed(1) + ' km' : '—'}</b></div>
        <div><small>爬升</small><b>${has(s.up) ? '↑' + s.up : '—'}</b></div>
        <div><small>下降</small><b>${has(s.down) ? '↓' + s.down : '—'}</b></div>
        <div><small>百岳</small><b>${r.peaks.length} 座</b></div>
      </div>
      ${r.peaks.length ? `<div class="row" style="flex-wrap:wrap;margin-top:12px">${r.peaks.map(n => { const p = peakByName(n); return `<span class="tag ${st.done.includes(n) ? 'camp' : ''}">${p ? 'No.' + p.rank + ' ' : ''}${esc(n)}</span>`; }).join('')}</div>` : ''}
    </div>
    ${custom ? '<button class="btn block" id="del" style="color:var(--red)">刪除這條自建路線</button>' : ''}
    </aside><section class="days-grid">
    ${r.days.map((d, i) => `<div class="card day" style="--c:${DAY_COLORS[i % 8]}">
      <div class="day-h"><div class="tt"><em>D${i + 1}</em>${esc(d[0][0])} → ${esc(d[d.length - 1][0])}</div></div>
      <table class="wp"><tr><th>地點</th><th style="text-align:center">上河（分）</th><th style="text-align:right">距離／爬升</th><th></th></tr>
      ${d.slice(1).map(p => `<tr><td class="nm">${esc(p[0])}</td><td class="num">${p[1]}</td><td class="time xs">${kmup(p[2], p[3], p[4]) || '—'}</td>
        <td style="text-align:right">${(p[5] || '').includes('camp') ? '<span class="tag camp">過夜</span>' : (p[5] || '').includes('light') ? '<span class="tag light">輕裝</span>' : ''}</td></tr>`).join('')}
      </table></div>`).join('')}</section></div>`;
  if (custom) $('#del').onclick = () => {
    if (!confirm('刪除這條路線？')) return;
    st.custom = st.custom.filter(x => x !== r);
    save('custom'); location.hash = '#routes/mine';
  };
}

// ── 自組路線 ──
function renderBuilder() {
  view().innerHTML = `<div class="narrow"><a class="crumb" href="#routes/mine">‹ 路線</a><div class="page-head"><div class="hicon">✏️</div><h1 class="page">自組路線</h1></div>
    <div class="card pad">
      <div class="field"><label>路線名稱</label><input id="b-name" placeholder="例：雪山主東"></div>
      <div class="field"><label>說明（選填）</label><input id="b-desc" placeholder="例：武陵雪山登山口出"></div>
      <div class="field"><label>起點</label><input id="b-start" placeholder="例：雪山登山口"></div>
      <p class="xs muted" style="margin:4px 0 8px">依序加入下一個點：上河分鐘、距離、爬升下降。勾「過夜」代表當天結束在這裡。</p>
      <div id="b-rows"></div>
      <button class="btn block" id="b-add" style="margin-top:6px">＋ 下一個點</button>
    </div>
    <button class="btn dark block" id="b-save" style="margin-top:14px">儲存路線</button></div>`;
  const rows = $('#b-rows');
  const addRow = () => {
    const d = document.createElement('div');
    d.className = 'card'; d.style.cssText = 'padding:10px;margin-bottom:8px;background:var(--bg)';
    d.innerHTML = `<div class="field" style="margin-bottom:6px"><input data-f="name" placeholder="地點名稱"></div>
      <div class="day-in" style="grid-template-columns:repeat(4,1fr)">
        <input data-f="sh" type="number" placeholder="上河分"><input data-f="km" type="number" step="0.1" placeholder="km">
        <input data-f="up" type="number" placeholder="↑m"><input data-f="down" type="number" placeholder="↓m"></div>
      <div class="row"><label class="check"><input type="checkbox" data-f="camp"> 過夜</label>
        <label class="check"><input type="checkbox" data-f="light"> 輕裝段</label>
        <button class="muted xs" style="margin-left:auto" data-rm>移除</button></div>`;
    d.querySelector('[data-rm]').onclick = () => d.remove();
    rows.appendChild(d);
  };
  addRow(); addRow();
  $('#b-add').onclick = addRow;
  $('#b-save').onclick = () => {
    const name = $('#b-name').value.trim(), start = $('#b-start').value.trim();
    if (!name || !start) { toast('請填路線名稱和起點'); return; }
    const pts = [...rows.children].map(d => {
      const g = f => d.querySelector(`[data-f=${f}]`);
      return [g('name').value.trim(), +g('sh').value || 0, +g('km').value || 0, +g('up').value || 0, +g('down').value || 0,
        [g('camp').checked && 'camp', g('light').checked && 'light'].filter(Boolean).join(' ')];
    }).filter(p => p[0]);
    if (!pts.length) { toast('至少加一個點'); return; }
    const days = []; let cur = [[start, 0, 0, 0, 0]];
    pts.forEach((p, i) => { cur.push(p); if (p[5].includes('camp') && i < pts.length - 1) { days.push(cur); cur = [[p[0], 0, 0, 0, 0]]; } });
    days.push(cur);
    const r = { code: nextCode(), name, desc: $('#b-desc').value.trim(), tags: [], peaks: detectPeaks(pts.map(p => p[0])), days };
    st.custom.push(r); save('custom'); location.hash = '#route/' + encodeURIComponent(r.code);
  };
}
const nextCode = () => 'M' + pad(st.custom.reduce((m, r) => Math.max(m, +r.code.slice(1) || 0), 0) + 1);
const detectPeaks = names => [...new Set(names.filter(n => peakByName(n)))];

// ── GPX ──
function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('不是有效的 GPX');
  const pts = [...doc.querySelectorAll('trkpt, rtept')].map(n => ({
    lat: +n.getAttribute('lat'), lon: +n.getAttribute('lon'),
    ele: +(n.querySelector('ele')?.textContent || 0),
    time: n.querySelector('time') ? new Date(n.querySelector('time').textContent) : null,
  }));
  const wpts = [...doc.querySelectorAll('wpt')].map(n => ({
    lat: +n.getAttribute('lat'), lon: +n.getAttribute('lon'), name: n.querySelector('name')?.textContent?.trim() || '航點',
  }));
  if (pts.length < 2) throw new Error('軌跡點太少');
  return { pts, wpts, name: doc.querySelector('trk > name, metadata > name')?.textContent?.trim() };
}
// 以距離與爬升估算「上河式」標準步程（分鐘）
const estSh = (km, up, down) => Math.round(1.2 * (20 * km + 0.2 * up + 0.1 * down));
function trackStats(pts, a = 0, b = pts.length - 1) {
  let dist = 0, up = 0, down = 0, moving = 0;
  for (let i = a + 1; i <= b; i++) {
    const p = pts[i - 1], q = pts[i];
    const d = haversine(p.lat, p.lon, q.lat, q.lon); dist += d;
    const dh = q.ele - p.ele; if (dh > 0) up += dh; else down -= dh;
    if (p.time && q.time) { const dt = (q.time - p.time) / 1000; if (dt > 0 && dt < 600 && d / dt > 0.15) moving += dt; }
  }
  const total = pts[a].time && pts[b].time ? (pts[b].time - pts[a].time) / 1000 : 0;
  return { km: dist / 1000, up: Math.round(up), down: Math.round(down), moving: moving / 60, total: total / 60 };
}
function gpxToRoute(text, fallback) {
  const { pts, wpts, name } = parseGpx(text);
  // 節點：起點 + 航點（依沿線順序）或每 ~2km 一段 + 終點
  let nodes = [];
  if (wpts.length) {
    nodes = wpts.map(w => {
      let bi = 0, bd = Infinity;
      pts.forEach((p, i) => { const d = haversine(w.lat, w.lon, p.lat, p.lon); if (d < bd) { bd = d; bi = i; } });
      return { i: bi, name: w.name };
    }).filter(n => n.i > 0 && n.i < pts.length - 1).sort((a, b) => a.i - b.i);
  } else {
    let acc = 0, k = 1;
    for (let i = 1; i < pts.length - 1; i++) {
      acc += haversine(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
      if (acc >= 2000 * k) { nodes.push({ i, name: `${2 * k}K` }); k++; }
    }
  }
  // 過夜：時間間隔 > 6 小時
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].time && pts[i - 1].time && pts[i].time - pts[i - 1].time > 6 * 3600e3) {
      const ex = nodes.find(n => Math.abs(n.i - (i - 1)) < 5);
      if (ex) ex.camp = true; else nodes.push({ i: i - 1, name: '營地', camp: true });
    }
  }
  nodes.sort((a, b) => a.i - b.i);
  const nameAt = i => { const n = nearestPeak(pts[i].lat, pts[i].lon); return n.dist < 300 ? n.peak.name : null; };
  nodes.forEach(n => { const pk = nameAt(n.i); if (pk && /^\d+K$|^航點$/.test(n.name)) n.name = pk; });
  nodes.push({ i: pts.length - 1, name: '終點' });
  const days = []; let cur = [['起點', 0, 0, 0, 0]], prev = 0;
  nodes.forEach((n, k) => {
    const s = trackStats(pts, prev, n.i);
    cur.push([n.name, estSh(s.km, s.up, s.down), +s.km.toFixed(1), s.up, s.down, n.camp ? 'camp' : '']);
    prev = n.i;
    if (n.camp && k < nodes.length - 1) { days.push(cur); cur = [[n.name, 0, 0, 0, 0]]; }
  });
  days.push(cur);
  const peaks = [...new Set(pts.filter((_, i) => i % 5 === 0)
    .map(p => { const n = nearestPeak(p.lat, p.lon); return n.dist < 150 ? n.peak.name : null; }).filter(Boolean))];
  return { code: nextCode(), name: name || fallback || '匯入路線', desc: 'GPX 匯入（步程為估算）', tags: [], peaks, days };
}

// ── 地圖（OSM 底圖＋▲山名標籤，依縮放顯示）──
function renderMap(kind, focus) {
  const big = kind !== 'small';
  const data = big ? PEAKS.map(p => ({ name: p.name, alt: p.alt, lat: p.lat, lng: p.lng, sub: `第 ${p.rank} 名`, sort: p.rank }))
    : SMALL_PEAKS.map(p => ({ name: p.name, alt: p.alt, lat: p.lat, lng: p.lng, sub: (p.n ? `小百岳 #${p.n} · ` : '') + p.region, sort: p.n || 999 }));
  data.sort((a, b) => a.sort - b.sort);
  const doneList = () => big ? st.done : st.doneSmall;
  const inRoutes = big ? new Set(ROUTES.flatMap(r => r.peaks)).size : SMALL_PEAKS.length;
  view().innerHTML = `
    <a class="crumb" href="${big ? '#routes' : '#routes/small'}">‹ 路線</a>
    <div class="page-head"><div><h1 class="page">${big ? '高山百岳總覽' : '台灣小百岳總覽'}</h1>
      <p>已完登的山頭，資料來自「紀錄」裡登記過的山；${big ? '放大地圖會顯示更多山頭。' : ''}</p></div>
      <div class="kpis" style="margin:0"><div><small>已完登</small><b id="k-done">${doneList().length} / ${data.length}</b></div>
        <div><small>有內建路線</small><b>${inRoutes} 座</b></div></div></div>
    <div class="layout map-layout">
      <div class="map-wrap"><div id="map"></div>${big ? '<div class="zoom-hint" id="zoom-hint">🔍 放大地圖可看到更多山頭</div>' : ''}</div>
      <aside class="card peak-side"><div class="search">🔍<input id="pq" placeholder="搜尋山名"></div><div class="peak-list" id="plist"></div></aside>
    </div>
    <p class="foot-note">底圖 © OpenStreetMap contributors。座標為近似值。</p>`;
  mapObj = L.map('map', { center: [23.8, 121.0], zoom: big ? 8 : 9 });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(mapObj);
  if (!big) mapObj.setView([25.07, 121.6], 10);

  const markers = {};
  const isGot = p => doneList().includes(p.name);
  const icon = p => L.divIcon({
    className: '',
    html: `<div class="marker-triangle"><span class="tri ${isGot(p) ? 'tri-visited' : 'tri-unvisited'}">▲</span>
      <div class="label-wrap"><span class="lbl-name ${isGot(p) ? 'visited' : ''}">${esc(p.name)}</span><span class="lbl-alt">${p.alt.toLocaleString()}m</span></div></div>`,
    iconSize: [1, 1], iconAnchor: [0, 8],
  });
  const minAlt = z => !big ? 0 : z <= 8 ? 3500 : z <= 9 ? 3300 : z <= 10 ? 3100 : z <= 11 ? 2900 : 0;
  const updateZoom = () => {
    if (!mapObj) return;
    const z = mapObj.getZoom(), m = minAlt(z), hint = $('#zoom-hint');
    if (hint) hint.style.display = z >= 12 ? 'none' : '';
    data.forEach(p => {
      const mk = markers[p.name], show = isGot(p) || p.alt >= m || p.name === focus;
      if (show && !mapObj.hasLayer(mk)) mk.addTo(mapObj);
      if (!show && mapObj.hasLayer(mk)) mk.remove();
    });
  };
  const popup = p => {
    const got = isGot(p), div = document.createElement('div');
    div.className = 'popup-inner';
    div.innerHTML = `<div class="popup-title">${esc(p.name)}</div>
      <div class="popup-sub">${esc(p.sub)} · ${p.alt.toLocaleString()} m</div>
      ${got ? '<div class="popup-date">✓ 已完登</div>' : '<div class="popup-sub">尚未完登</div>'}
      <div class="popup-actions"><a class="pbtn pbtn-primary" href="#records">${got ? '到紀錄查看／編輯' : '到紀錄新增這座山'}</a></div>`;
    return div;
  };
  data.forEach(p => {
    const mk = L.marker([p.lat, p.lng], { icon: icon(p) });
    mk.bindPopup(() => popup(p), { maxWidth: 300 });
    markers[p.name] = mk;
  });
  const flyTo = name => {
    const p = data.find(x => x.name === name), mk = markers[name]; if (!p) return;
    focus = name; mk.addTo(mapObj);
    mapObj.flyTo([p.lat, p.lng], 13, { duration: 0.8 });
    setTimeout(() => mk.openPopup(), 900);
  };
  const drawList = () => {
    const q = $('#pq').value.trim();
    $('#plist').innerHTML = data.filter(p => !q || p.name.includes(q)).map(p => `<div class="peak-row ${isGot(p) ? 'got' : ''}" data-n="${esc(p.name)}">
      <i></i><div class="grow"><div class="nm">${esc(p.name)}</div><div class="mt">${esc(p.sub)} · ${p.alt.toLocaleString()} m</div></div></div>`).join('')
      || '<div class="empty">找不到</div>';
    $('#plist').querySelectorAll('[data-n]').forEach(r => r.onclick = () => flyTo(r.dataset.n));
  };
  $('#pq').oninput = drawList;
  drawList();
  mapObj.on('zoomend', updateZoom);
  updateZoom();
  if (focus && markers[focus]) { const p = data.find(x => x.name === focus); mapObj.setView([p.lat, p.lng], 13); markers[focus].openPopup(); }
  setTimeout(() => mapObj && mapObj.invalidateSize(), 50);
}

// ── 完百 ──
// ── 制霸地圖：百岳／小百岳／台灣高峰／日本百名山 四類完登清單 ──
const CONQUEST = {
  big:    { label: '百岳',   title: '百岳',         data: () => PEAKS,      done: () => st.done,     num: p => p.rank, cam: true,  poster: true, map: 'big' },
  small:  { label: '小百岳', title: '小百岳',       data: () => SMALL_PEAKS,done: () => st.doneSmall,num: p => p.n || '', cam: false, poster: false, map: 'small' },
  tw3000: { label: '高峰',   title: '台灣高峰',     data: () => TW3000,     done: () => st.done3000, num: p => p.rank, cam: false, poster: false, map: null },
  jp:     { label: '百名山', title: '日本百名山',   data: () => JP100,      done: () => st.doneJP,   num: p => p.rank, cam: false, poster: false, map: null },
};
// 制霸地圖純顯示用，完登狀態都是從「紀錄」算出來的（見 st.done / st.doneSmall / ...），
// 這裡不再提供點擊標記／取消完登；要新增或取消，到「紀錄」新增或編輯紀錄即可
function renderDone(seg) {
  seg = CONQUEST[seg] ? seg : 'big';
  const cfg = CONQUEST[seg], list = cfg.data(), done = cfg.done(), n = done.length;
  view().innerHTML = `<div class="page-head"><div><div class="hicon">🗺️</div><h1 class="page">制霸地圖</h1>
      <p>四類山頭清單，依照「紀錄」裡登記過的山自動統計完登進度。</p></div></div>
    <div class="seg" style="grid-template-columns:repeat(4,1fr)">${Object.entries(CONQUEST).map(([k, c]) =>
      `<a class="${seg === k ? 'on' : ''}" href="#done/${k}">${c.label}<small>${c.done().length}/${c.data().length}</small></a>`).join('')}</div>
    <div class="layout"><aside class="side"><div class="card pad">
      <div class="small muted">已完登</div>
      <div class="big-num">${n} <small>/ ${list.length} 座</small></div>
      <div class="bar light"><i style="width:${list.length ? n / list.length * 100 : 0}%"></i></div>
      ${cfg.poster ? `<canvas id="poster" style="width:100%;height:auto;border-radius:6px;border:1px solid var(--line)"></canvas>
      <button class="btn dark block" id="poster-dl" style="margin-top:12px">⬇ 下載完百海報</button>` : ''}
    </div></aside>
    <section>
      ${cfg.cam || cfg.map ? `<div class="tools">
        ${cfg.map ? `<a class="action-card dashed" href="#map/${cfg.map}"><b>🗺️ ${esc(cfg.title)}總覽地圖</b>
          <p>在地圖上看哪些山登過、哪些還沒。</p></a>` : ''}
        ${cfg.cam ? `<label class="action-card dashed" style="cursor:pointer"><b>📷 登頂相機</b>
          <p>依照片或 GPS 找出最近的百岳，印上「▲ 山名・海拔・編號」戳記並記錄完登（會自動加一筆紀錄）。</p>
          <input type="file" accept="image/*" capture="environment" id="cam" hidden></label>
        <label class="action-card dashed" style="cursor:pointer"><b>🖼️ 匯入以前爬過的照片</b>
          <p>選取有 GPS 的照片，找出在哪些百岳拍過，一次補上完登（會自動加紀錄）。</p>
          <input type="file" accept="image/jpeg" multiple id="old-photos" hidden></label>` : ''}
      </div>` : ''}
      <h2 class="h-serif" style="margin-top:0">${esc(cfg.title)}集章
        <a href="#records" class="xs" style="font-family:var(--sans);text-decoration:underline">到紀錄新增／編輯 ›</a></h2>
      <div class="grid100 light">${list.map(p => `<div class="${done.includes(p.name) ? 'got' : ''}">
        <small>${cfg.num(p) ? 'No.' + cfg.num(p) : ''}</small>${esc(p.name)}<small>${p.alt}m</small></div>`).join('') || '<div class="empty">沒有資料</div>'}</div>
    </section></div>`;
  if (cfg.poster) {
    drawPoster($('#poster'), 2);
    $('#poster-dl').onclick = () => {
      const cv = document.createElement('canvas'); drawPoster(cv, 5);
      const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = '完百計畫.png'; a.click();
    };
  }
  const stay = fn => async (...args) => { const y = scrollY; await fn(...args); renderDone(seg); scrollTo(0, y); };
  if (cfg.cam) {
    $('#old-photos').onchange = stay(async e => toast(await importPhotos([...e.target.files])));
    $('#cam').onchange = e => e.target.files[0] && summitCamera(e.target.files[0]);
  }
}

function drawPoster(cv, scale = 1) {
  const W = cv.width = 240 * scale, H = cv.height = 340 * scale, g = cv.getContext('2d');
  g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, W, H);
  const x = lng => (lng - 119.9) / (122.1 - 119.9) * W * 0.86 + W * 0.07;
  const y = lat => (25.4 - lat) / (25.4 - 21.8) * H * 0.78 + H * 0.12;
  g.fillStyle = '#222'; g.font = `700 ${14 * scale}px ${getComputedStyle(document.body).fontFamily}`;
  g.fillText('我的完百計畫', 12 * scale, 22 * scale);
  g.font = `${9 * scale}px sans-serif`; g.fillStyle = '#777';
  g.fillText(`完登 ${st.done.length} / 100`, 12 * scale, 36 * scale);
  PEAKS.forEach(p => {
    const got = st.done.includes(p.name);
    g.beginPath(); g.arc(x(p.lng), y(p.lat), (got ? 3.2 : 2.2) * scale, 0, 7);
    g.fillStyle = got ? '#d4891c' : '#9a9a9a'; g.fill();
  });
}

// EXIF GPS 讀取（JPEG）
async function exifGps(file) {
  const buf = await file.slice(0, 256 * 1024).arrayBuffer(); const v = new DataView(buf);
  if (v.getUint16(0) !== 0xFFD8) return null;
  let o = 2;
  while (o < v.byteLength - 4) {
    const mk = v.getUint16(o), len = v.getUint16(o + 2);
    if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
      const t = o + 10, le = v.getUint16(t) === 0x4949;
      const u16 = p => v.getUint16(t + p, le), u32 = p => v.getUint32(t + p, le);
      const ifd = (p, want) => { const n = u16(p), out = {}; for (let i = 0; i < n; i++) { const e = p + 2 + i * 12, tag = u16(e); if (want.includes(tag)) out[tag] = e; } return out; };
      const i0 = ifd(u32(4), [0x8825]); if (!i0[0x8825]) return null;
      const g = ifd(u32(i0[0x8825] + 8), [1, 2, 3, 4]); if (!g[2] || !g[4]) return null;
      const rat = e => { const p = u32(e + 8); let r = 0; for (let k = 0; k < 3; k++) r += (u32(p + k * 8) / u32(p + k * 8 + 4)) / [1, 60, 3600][k]; return r; };
      let lat = rat(g[2]), lng = rat(g[4]);
      if (g[1] && String.fromCharCode(v.getUint8(t + g[1] + 8)) === 'S') lat = -lat;
      if (g[3] && String.fromCharCode(v.getUint8(t + g[3] + 8)) === 'W') lng = -lng;
      return isFinite(lat) && isFinite(lng) ? { lat, lng } : null;
    }
    o += 2 + len;
  }
  return null;
}
async function importPhotos(files) {
  let withGps = 0; const hits = [];
  for (const f of files) {
    try {
      const g = await exifGps(f); if (!g) continue; withGps++;
      const n = nearestPeak(g.lat, g.lng); if (n.dist < 300) hits.push(n.peak.name);
    } catch {}
  }
  const added = markDone([...new Set(hits)]);
  return `讀了 ${files.length} 張，${withGps} 張有 GPS，新增完登 ${added.length} 座${added.length ? '：' + added.join('、') : ''}`;
}

async function summitCamera(file) {
  let pos = await exifGps(file).catch(() => null);
  if (!pos && navigator.geolocation) {
    pos = await new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { enableHighAccuracy: true, timeout: 12000 }));
  }
  const n = pos ? nearestPeak(pos.lat, pos.lng) : null;
  const ok = n && n.dist < 300;
  const img = await createImageBitmap(file);
  const cv = document.createElement('canvas'), sc = Math.min(1, 1600 / Math.max(img.width, img.height));
  cv.width = img.width * sc; cv.height = img.height * sc;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
  const fs = cv.width / 18;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, cv.height - fs * 3.2, cv.width, fs * 3.2);
  g.fillStyle = '#fff'; g.font = `700 ${fs}px sans-serif`;
  g.fillText(ok ? `▲ ${n.peak.name}　${n.peak.alt}m` : '▲ 未在百岳附近', fs * .6, cv.height - fs * 1.7);
  g.font = `${fs * .45}px sans-serif`;
  g.fillText(`${ok ? '百岳 No.' + n.peak.rank + '　' : ''}${new Date().toLocaleDateString()}${pos ? `　${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}` : ''}`, fs * .6, cv.height - fs * .8);
  if (ok) markDone([n.peak.name]);
  const url = cv.toDataURL('image/jpeg', .9);
  modal(`<b>${ok ? '登頂！已記錄 ' + esc(n.peak.name) : '找不到附近的百岳'}</b>
    ${!ok && n ? `<p class="xs muted">最近的是 ${esc(n.peak.name)}（${(n.dist / 1000).toFixed(1)} km）</p>` : ''}
    <img src="${url}" style="width:100%;margin:10px 0;border-radius:4px">
    <a class="btn dark block" href="${url}" download="${ok ? n.peak.name : 'summit'}.jpg">⬇ 存照片</a>`);
  render();
}

// ── 裝備（跟 Google 試算表「清單_裝備」分頁雙向同步，見 gear-sync-apps-script.gs）──
const GEAR_API_URL = ''; // TODO: 貼上 Apps Script 部署後的網址（.../exec）
const GEAR_TOKEN = ''; // 若 Apps Script 裡設了 ACCESS_TOKEN，這裡填一樣的值
let gearCache = readJson('gearCache', null);

const toInputDate = s => { const m = String(s || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const gearNum = v => +String(v ?? '').replace(/,/g, '') || 0;

async function gearFetchAll() {
  const res = await fetch(GEAR_API_URL + '?t=' + Date.now() + (GEAR_TOKEN ? '&token=' + encodeURIComponent(GEAR_TOKEN) : ''));
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || '讀取失敗');
  return data.items;
}
async function gearApi(action, payload) {
  const res = await fetch(GEAR_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token: GEAR_TOKEN, ...payload }) });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || '同步失敗');
  return data;
}
async function gearRefresh() {
  gearCache = await gearFetchAll();
  try { localStorage.setItem('gearCache', JSON.stringify(gearCache)); } catch {}
}

function renderGear() {
  if (!GEAR_API_URL) {
    view().innerHTML = `<div class="page-head"><div><div class="hicon">🏷️</div><h1 class="page">裝備</h1>
      <p>尚未連接雲端清單。</p></div></div>
      <div class="card pad"><p>還沒設定 Google 試算表同步網址（GEAR_API_URL）。</p></div>`;
    return;
  }
  drawGear();
  gearFetchAll().then(items => {
    gearCache = items; try { localStorage.setItem('gearCache', JSON.stringify(items)); } catch {}
    drawGear();
  }).catch(err => drawGear(err.message));
}

function drawGear(err) {
  const list = gearCache || [];
  const bought = list.filter(g => g.狀態 !== '準備要買');
  const wishlist = list.filter(g => g.狀態 === '準備要買');
  const total = bought.reduce((a, g) => a + gearNum(g.金額), 0);
  const section = (title, icon, items) => !items.length ? '' : `<div class="card sec" style="--accent:#d4cba8">
    <div class="sec-title row">${icon} ${title}<span class="xs muted" style="margin-left:auto;font-weight:400">${items.length}</span></div>
    <div class="gear-items">${items.map(g => `<div class="gear-item" data-row="${g._row}">
      <span class="grow">${esc(g.裝備 || '')}${g.名字 ? ` <span class="xs muted">(${esc(g.名字)})</span>` : ''}${g.備註 ? ` <span class="xs muted">· ${esc(g.備註)}</span>` : ''}</span>
      ${gearNum(g.數量) ? `<span class="gear-w">×${esc(String(g.數量))}</span>` : ''}
      ${gearNum(g.金額) ? `<span class="gear-w">$${gearNum(g.金額).toLocaleString()}</span>` : ''}
      <button class="gear-del" data-del="${g._row}" title="刪除">✕</button></div>`).join('')}</div></div>`;
  view().innerHTML = `<div class="page-head"><div><div class="hicon">🏷️</div><h1 class="page">裝備</h1>
      <p>跟 Google 試算表同步，新增、刪除都會直接改到表格。</p></div>
      <button class="btn dark" id="g-add">＋ 新增裝備</button></div>
    ${err ? `<div class="card pad"><p class="xs" style="color:#c0392b">同步失敗：${esc(err)}（顯示上次快取的資料）</p></div>` : ''}
    <div class="gear-sum">
      <div class="card"><b>${list.length}</b><small>件裝備</small></div>
      <div class="card"><b>${bought.length}</b><small>已買</small></div>
      <div class="card"><b>${wishlist.length}</b><small>想買</small></div>
      <div class="card"><b>${total.toLocaleString()}</b><small>已花費 (NT$)</small></div>
    </div>
    ${section('已買', '✅', bought)}${section('想買清單', '🛒', wishlist)}
    ${!list.length && !err ? '<p class="hint">讀取中…</p>' : ''}`;
  view().querySelectorAll('.gear-item').forEach(el => el.onclick = e => {
    if (e.target.closest('[data-del]')) return;
    const g = list.find(x => x._row == el.dataset.row); if (g) openGearModal(g);
  });
  view().querySelectorAll('[data-del]').forEach(b => b.onclick = async e => {
    e.stopPropagation(); if (!confirm('確定刪除此裝備？')) return;
    toast('刪除中…');
    try { await gearApi('delete', { _row: b.dataset.del }); await gearRefresh(); drawGear(); toast('已刪除'); }
    catch (e2) { toast('刪除失敗：' + e2.message); }
  });
  $('#g-add').onclick = () => openGearModal();
}

function openGearModal(editing) {
  const g = editing || {};
  const today = new Date().toISOString().slice(0, 10);
  const m = modal(`<b>${editing ? '編輯裝備' : '＋ 新增裝備'}</b>
    <div class="field" style="margin-top:12px"><label>狀態</label><select id="gs">
      <option value="已買" ${g.狀態 !== '準備要買' ? 'selected' : ''}>已買</option>
      <option value="準備要買" ${g.狀態 === '準備要買' ? 'selected' : ''}>準備要買</option></select></div>
    <div class="field"><label>裝備名稱</label><input id="gn" value="${esc(g.裝備 || '')}" placeholder="例：防水外套"></div>
    <div class="field"><label>名字（暱稱）</label><input id="gnick" value="${esc(g.名字 || '')}" placeholder="選填"></div>
    <div class="field"><label>數量</label><input id="gq" type="number" min="0" value="${g.數量 || ''}"></div>
    <div class="field"><label>金額</label><input id="gp" type="number" min="0" value="${gearNum(g.金額) || ''}"></div>
    <div class="field"><label>日期</label><input id="gd" type="date" value="${g.日期 ? toInputDate(g.日期) : today}"></div>
    <div class="field"><label>備註</label><input id="gnote" value="${esc(g.備註 || '')}" placeholder="品牌、型號、購買連結…"></div>
    <button class="btn dark block" id="gsave">${editing ? '儲存' : '新增'}</button>`);
  m.querySelector('#gsave').onclick = async () => {
    const name = m.querySelector('#gn').value.trim(); if (!name) { toast('請輸入裝備名稱'); return; }
    const payload = {
      狀態: m.querySelector('#gs').value, 裝備: name, 名字: m.querySelector('#gnick').value.trim(),
      數量: m.querySelector('#gq').value, 金額: m.querySelector('#gp').value,
      日期: m.querySelector('#gd').value.replace(/-/g, '/'), 備註: m.querySelector('#gnote').value.trim(),
    };
    m.remove(); toast(editing ? '儲存中…' : '新增中…');
    try {
      if (editing) await gearApi('update', { _row: editing._row, ...payload });
      else await gearApi('add', payload);
      await gearRefresh(); drawGear(); toast('已同步');
    } catch (e) { toast('同步失敗：' + e.message); }
  };
}

// ── 我的係數 ──
function recCoef(r) {
  const sh = r.days.reduce((a, d) => a + d.sh, 0), act = r.days.reduce((a, d) => a + d.actual * 60, 0), rest = r.days.reduce((a, d) => a + (d.rest || 0), 0);
  return { coef: sh ? (act - rest) / sh : 0, rest: act - rest > 0 ? rest / (act - rest) * 60 : 0 };
}
function renderCoef() {
  const by = gear => st.records.filter(r => r.gear === gear).map(recCoef);
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const hv = avg(by('重裝').map(c => c.coef)), lt = avg(by('輕裝').map(c => c.coef));
  const rs = avg(st.records.map(recCoef).map(c => c.rest).filter(x => x > 0));
  const c = st.coef;
  view().innerHTML = `<div class="page-head"><div><div class="hicon">⏱️</div><h1 class="page">我的係數</h1>
      <p>用過去的紀錄算出自己的上河係數與休息比例，新行程會自動套用。</p></div></div>
    <div class="card pad">
      <div class="xs muted" style="margin-bottom:8px">新行程的預設值</div>
      <div class="stats" style="margin:0;grid-template-columns:repeat(4,1fr)">
        <div><small>重裝</small><b>${c.heavy.toFixed(2)}</b></div><div><small>輕裝</small><b>${(c.same ? c.heavy : c.light).toFixed(2)}</b></div>
        <div><small>休息</small><b>${Math.round(c.rest)}分/時</b></div><div><small>掉速</small><b>${c.fatigue}%</b></div></div>
      ${st.records.length ? `<p class="xs muted" style="margin-top:12px;line-height:1.6">依 ${st.records.length} 筆紀錄算出：重裝 ${hv?.toFixed(2) ?? '—'}、輕裝 ${lt?.toFixed(2) ?? '—'}、休息 ${rs ? Math.round(rs) : '—'} 分/時</p>
        <button class="btn dark block" id="apply" style="margin-top:8px">套用為新行程預設</button>` : ''}
    </div>

    <div class="two-col"><div>
    <h2 class="h-serif">方法 A：用 GPX 軌跡估算</h2>
    <p class="xs muted" style="line-height:1.7;margin-bottom:8px">選一個有時間紀錄的 GPX，用距離與爬升估算標準步程，再跟實際移動時間比較。</p>
    <label class="btn" style="cursor:pointer">選擇 GPX 檔…<input type="file" accept=".gpx" id="c-gpx" hidden></label>
    <div id="c-gpx-out"></div>

    </div><div>
    <h2 class="h-serif">方法 B：手動輸入爬過的百岳</h2>
    <p class="xs muted" style="line-height:1.7;margin-bottom:8px">填上河總時間與你實際花的時間。知道休息多久就填，不知道會依預設休息比例扣掉。多日行程分天填。</p>
    <div class="card pad">
      <div class="field"><label>行程名稱</label><input id="c-name" placeholder="例：雪山主東"></div>
      <div class="field"><label>日期</label><input type="date" id="c-date" value="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="field"><label>裝備</label><select id="c-gear"><option>重裝</option><option>輕裝</option></select></div>
      <div class="field"><label>天數</label><select id="c-days">${[1, 2, 3, 4, 5, 6, 7].map(d => `<option>${d}</option>`).join('')}</select></div>
      <div class="day-in xs muted"><span></span><span>上河</span><span>實際</span><span>休息</span></div>
      <div id="c-rows"></div>
      <button class="btn dark" id="c-add" style="margin-top:8px">新增紀錄</button>
    </div>

    </div></div>
    <h2 class="h-serif">我的紀錄（${st.records.length}）</h2>
    <div class="list cards">${st.records.map((r, i) => { const k = recCoef(r); return `<div class="item"><div class="grow">
      <div class="t">${esc(r.name)} <span class="tag">${r.gear}</span></div>
      <div class="s">${r.date} · ${r.days.length} 天 · 係數 ${k.coef.toFixed(2)} · 休息 ${Math.round(k.rest)} 分/時</div></div>
      <button class="muted" data-rm="${i}" style="padding:6px">×</button></div>`; }).join('') || '<div class="empty">還沒有紀錄</div>'}</div>`;

  const rowsEl = $('#c-rows');
  const drawRows = () => { rowsEl.innerHTML = Array.from({ length: +$('#c-days').value }, (_, i) => `<div class="day-in"><b class="small">D${i + 1}</b>
    <input type="number" placeholder="分" data-sh><input type="number" step="0.1" placeholder="小時" data-act><input type="number" placeholder="分（選填）" data-rest></div>`).join(''); };
  drawRows(); $('#c-days').onchange = drawRows;
  $('#c-add').onclick = () => {
    const days = [...rowsEl.children].map(d => ({ sh: +d.querySelector('[data-sh]').value, actual: +d.querySelector('[data-act]').value, rest: d.querySelector('[data-rest]').value === '' ? null : +d.querySelector('[data-rest]').value }));
    if (days.some(d => !d.sh || !d.actual)) { toast('每天都要填上河和實際時間'); return; }
    days.forEach(d => { if (d.rest === null) d.rest = Math.round(d.actual * 60 * st.coef.rest / (60 + st.coef.rest)); });
    st.records.unshift({ name: $('#c-name').value.trim() || '未命名', date: $('#c-date').value, gear: $('#c-gear').value, days });
    save('records'); render();
  };
  view().querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { st.records.splice(+b.dataset.rm, 1); save('records'); render(); });
  $('#apply') && ($('#apply').onclick = () => {
    if (hv) st.coef.heavy = +hv.toFixed(2);
    if (lt) { st.coef.light = +lt.toFixed(2); st.coef.same = false; }
    if (rs) st.coef.rest = Math.round(rs);
    save('coef'); toast('已套用，新行程會用這組係數'); render();
  });
  $('#c-gpx').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const { pts } = parseGpx(await f.text());
      if (!pts[0].time) throw new Error('這個 GPX 沒有時間紀錄');
      const s = trackStats(pts), sh = estSh(s.km, s.up, s.down);
      const coef = s.moving / sh, rest = s.total - s.moving;
      $('#c-gpx-out').innerHTML = `<div class="card pad" style="margin-top:10px">
        <div class="stats" style="margin:0">
          <div><small>距離</small><b>${s.km.toFixed(1)} km</b></div><div><small>爬升</small><b>↑${s.up}</b></div><div><small>估算上河</small><b>${sh} 分</b></div>
          <div><small>總時間</small><b>${dur(s.total)}</b></div><div><small>移動時間</small><b>${dur(s.moving)}</b></div><div><small>估算係數</small><b>${coef.toFixed(2)}</b></div></div>
        <button class="btn dark block" id="c-gpx-save" style="margin-top:12px">存成一筆紀錄</button></div>`;
      $('#c-gpx-save').onclick = () => {
        st.records.unshift({ name: f.name.replace(/\.gpx$/i, ''), date: pts[0].time.toISOString().slice(0, 10), gear: '重裝', days: [{ sh, actual: s.total / 60, rest: Math.round(rest) }] });
        save('records'); render();
      };
    } catch (err) { $('#c-gpx-out').innerHTML = `<p class="warn">${esc(err.message)}</p>`; }
  };
}

render();
const refresh = () => { if (!document.querySelector('.dark-sheet, .modal') && !/^#(trip|builder|coef|gear)/.test(location.hash)) render(); };
if (window.HikeSync) HikeSync.onReady(() => { migrate(); refresh(); }); else migrate();
window.addEventListener('storage', e => { if (e.key === 'hikeRecords' || e.key === 'peaksSmallDone') refresh(); });
