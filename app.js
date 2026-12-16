/* B'z LIVE DATABASE — static SPA (hash routing). Data: data/db.json */
(() => {
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KIND = { bz: "B'z", tak: "TAK", inaba: "稲葉", other: "客演・その他", cover: "カバー" };
const kindChip = k => `<span class="chip k-${k}">${KIND[k] || k}</span>`;
const LS = "bzdb.v1";

let DB, S = {}, I = {};
const store = {
  get() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } },
  set(v) { localStorage.setItem(LS, JSON.stringify(v)); },
};
let ST = Object.assign({ att: [], theme: "dark", bzOnly: false }, store.get());
const save = () => store.set(ST);

/* ---------- theme ---------- */
const applyTheme = () => document.documentElement.classList.toggle("light", ST.theme === "light");
applyTheme();
$("#themeBtn").onclick = () => { ST.theme = ST.theme === "light" ? "dark" : "light"; save(); applyTheme(); };

/* ---------- index ---------- */
function build() {
  I.tour = new Map(DB.tours.map(t => [t.id, t]));
  I.song = new Map(DB.songs.map(s => [s.id, s]));
  I.show = new Map();
  I.plays = new Map();        // songId -> [{t, sh}]
  for (const t of DB.tours) {
    if (t.same_as) continue;
    for (const sh of t.shows) {
      I.show.set(sh.id, { t, sh });
      const seen = new Set();
      for (const it of sh.items) for (const id of it.songs || []) {
        if (seen.has(id)) continue; seen.add(id);
        if (!I.plays.has(id)) I.plays.set(id, []);
        I.plays.get(id).push({ t, sh });
      }
    }
  }
  S.nTours = DB.tours.filter(t => !t.same_as).length;
  S.nShows = I.show.size;
  S.nSongs = DB.songs.length;
  S.nSongsPlayed = [...I.plays.keys()].length;
}
const W = sh => (sh.dates && sh.dates.length) || 1;
const pc = (id, bzOnly) => plays(id, bzOnly).reduce((a, p) => a + W(p.sh), 0);
const plays = (id, bzOnly) => (I.plays.get(id) || []).filter(p => !bzOnly || p.t.kind === "bz");
/* ---------- attendance: [{t: tourId, d: "YYYY-MM-DD"|null, s: showId|null}] ---------- */
function migrateAtt() {
  ST.att = (ST.att || []).map(r => {
    if (typeof r !== "string") return r;
    const x = I.show.get(r);
    return { t: x ? x.t.id : +r.split("-")[0], d: x?.sh.date || null, s: r };
  });
  save();
}
const attKey = r => `${r.t}@${r.d || r.s}`;
function showForDate(t, d) {
  if (!d) return null;
  const hit = t.shows.find(sh => sh.date === d || (sh.dates || []).some(x => x.date === d));
  if (hit) return hit;
  return t.shows.length === 1 && !t.shows[0].date ? t.shows[0] : null;
}
function resolve(r) {
  const t = I.tour.get(r.t); if (!t) return null;
  let sh = r.s ? t.shows.find(x => x.id === r.s) : showForDate(t, r.d);
  const sc = (t.schedule || []).find(x => x.date === r.d);
  return { r, t, sh: sh || null, date: r.d || sh?.date || null, venue: sc?.venue || sh?.venue || null };
}
const attList = () => ST.att.map(resolve).filter(Boolean);
const isAtt = (t, d) => ST.att.some(r => r.t === t && r.d === d);
function setAtt(rec, on) {
  ST.att = ST.att.filter(r => attKey(r) !== attKey(rec));
  if (on) ST.att.push(rec);
  save();
}
const showAttended = sh => attList().some(x => x.sh && x.sh.id === sh.id);

const showName = (sh) => sh.date ? `${fmtDate(sh.date)}${sh.venue ? "・" + sh.venue : ""}` : sh.label;
const fmtDate = d => { const [y, m, dd] = d.split("-").map(Number); const w = "日月火水木金土"[new Date(y, m - 1, dd).getDay()]; return `${y}/${m}/${dd}(${w})`; };
const tourYear = t => t.year;

/* ---------- router ---------- */
const routes = [
  [/^#?\/?$/, home],
  [/^#\/songs$/, songs],
  [/^#\/song\/(\d+)$/, song],
  [/^#\/lives$/, lives],
  [/^#\/live\/(\d+)(?:\/(\d+))?$/, live],
  [/^#\/stats$/, stats],
  [/^#\/my$/, mypage],
];
function route() {
  const h = location.hash || "#/";
  const app = $("#app");
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) {
      app.innerHTML = fn(...m.slice(1)) || "";
      (fn.after || (() => {}))(...m.slice(1));
      document.querySelectorAll("[data-nav]").forEach(a => a.classList.toggle("on", h.startsWith("#/" + a.dataset.nav)));
      if (!route.keepScroll) window.scrollTo(0, 0);
      route.keepScroll = false;
      return;
    }
  }
  app.innerHTML = `<p class="empty">ページが見つかりません。<a href="#/">トップへ</a></p>`;
}
window.addEventListener("hashchange", route);

/* ---------- pages ---------- */
function todaySong() {
  const pool = DB.songs.filter(s => s.group === "bz" && !s.auto);
  const d = new Date(); const seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
  return pool[(seed * 2654435761 >>> 0) % pool.length];
}
function home() {
  const ts = todaySong();
  const tp = pc(ts.id);
  const latest = DB.tours.filter(t => !t.same_as && t.shows.length).slice(0, 6);
  const mostBz = topSongs(true).slice(0, 5);
  return `
  <section class="hero">
    <div class="en">ULTRA SOUL ARCHIVE</div>
    <div class="big">B'z <b>LIVE</b><br>DATABASE</div>
    <p style="margin:8px 0 0;color:#ddd">LIVE-GYMからソロ・客演まで。<br>セトリと「あの曲いつ演った？」がすぐわかる非公式アーカイブ。</p>
    <div class="hero-stats">
      <div><b>${S.nTours}</b>ツアー・イベント</div>
      <div><b>${S.nShows}</b>公演のセトリ</div>
      <div><b>${S.nSongs}</b>曲</div>
    </div>
    <div class="marquee"><span>${"WELCOME TO THE LIVE-GYM — ".repeat(16)}</span></div>
  </section>

  <section class="sec">
    <h2>今日の一曲 <span class="en">TODAY'S SONG</span></h2>
    <a class="card" href="#/song/${ts.id}" style="display:block">
      <div style="font-size:22px;font-weight:900">${esc(ts.title)}</div>
      <div class="sub">${ts.year ? ts.year + "年" : ""} ${ts.single ? '<span class="chip single">シングル</span>' : ""}　ライブ記録 ${tp}公演</div>
    </a>
  </section>

  <section class="sec">
    <h2>最新のライブ <span class="en">LATEST LIVES</span></h2>
    <div class="grid">${latest.map(tourCard).join("")}</div>
    <a class="more" href="#/lives">ライブ一覧へ →</a>
  </section>

  <section class="sec">
    <h2>よく演奏される曲 <span class="en">MOST PERFORMED</span></h2>
    <div class="list">${mostBz.map((x, i) => songRow(x.s, x.n, i + 1)).join("")}</div>
    <a class="more" href="#/stats">ランキングをもっと見る →</a>
  </section>

  <section class="sec">
    <h2>マイページ <span class="en">MY LIVE-GYM</span></h2>
    <a class="card" href="#/my" style="display:block">参戦したライブ <b>${ST.att.length}</b> 公演　／　聴けたB'z曲 <b>${heardSongs(true).size}</b> 曲 →</a>
  </section>`;
}
function tourCard(t) {
  const n = t.shows.length;
  const first = t.shows[0];
  const nSongs = first ? first.items.filter(i => i.kind === "song").length : 0;
  return `<a class="card" href="#/live/${t.id}">
    <div class="sub">${t.year}年 ${kindChip(t.kind)}</div>
    <div style="font-weight:900;margin:4px 0">${esc(t.title)}</div>
    <div class="sub">${n ? `セトリ ${n}公演・${nSongs}曲` : "セトリ未記録"}</div></a>`;
}
function songRow(s, n, rank) {
  return `<a class="row" href="#/song/${s.id}">
    ${rank ? `<span class="rank ${rank <= 3 ? "top" : ""}">${rank}</span>` : ""}
    <span class="main"><span class="t">${esc(s.title)}</span>
    <span class="m"> ${kindChip(s.group)} ${s.single ? '<span class="chip single">シングル</span>' : ""} ${s.year ? s.year + "年" : ""}</span></span>
    <span class="n">${n}<small>回</small></span></a>`;
}
function topSongs(bzOnly) {
  return DB.songs.map(s => ({ s, n: pc(s.id, bzOnly) }))
    .filter(x => x.n > 0 && (!bzOnly || x.s.group === "bz")).sort((a, b) => b.n - a.n);
}

/* songs list */
let SF = { g: "bz", sort: "year", only: "all", q: "" };
function songs() {
  return `<div class="en">SONGS</div><h1 class="pt">曲</h1>
  <p class="sub">タップで演奏記録が見られます。演奏回数は記録されている公演の数です。</p>
  <div class="filters" id="sgf">
    ${["bz", "tak", "inaba", "cover", "other", "all"].map(g => `<button data-g="${g}" class="${SF.g === g ? "on" : ""}">${g === "all" ? "すべて" : KIND[g]}</button>`).join("")}
  </div>
  <div class="filters">
    <select id="ssort"><option value="year">発売年順</option><option value="count">演奏回数順</option><option value="name">曲名順</option></select>
    <select id="sonly"><option value="all">すべて</option><option value="single">シングルのみ</option><option value="unplayed">未演奏のみ</option></select>
    <input id="sq" placeholder="絞り込み" value="${esc(SF.q)}">
  </div>
  <div id="slist"></div>`;
}
songs.after = () => {
  $("#ssort").value = SF.sort; $("#sonly").value = SF.only;
  const draw = () => {
    let arr = DB.songs.filter(s => SF.g === "all" || s.group === SF.g);
    if (SF.only === "single") arr = arr.filter(s => s.single);
    if (SF.only === "unplayed") arr = arr.filter(s => !pc(s.id));
    if (SF.q) { const q = norm(SF.q); arr = arr.filter(s => norm(s.title).includes(q)); }
    const cnt = s => pc(s.id);
    let html = "";
    if (SF.sort === "count") arr = [...arr].sort((a, b) => cnt(b) - cnt(a));
    if (SF.sort === "name") arr = [...arr].sort((a, b) => a.title.localeCompare(b.title, "ja"));
    if (SF.sort === "year") {
      arr = [...arr].sort((a, b) => (a.year || 9999) - (b.year || 9999) || a.id - b.id);
      let y = null;
      for (const s of arr) {
        const yy = s.year || "年不明";
        if (yy !== y) { html += `<div class="yearhead">${yy}</div>`; y = yy; }
        html += songRow(s, cnt(s));
      }
    } else html = arr.map(s => songRow(s, cnt(s))).join("");
    $("#slist").innerHTML = `<p class="sub">${arr.length}曲</p><div class="list">${html || '<p class="empty">該当なし</p>'}</div>`;
  };
  $("#sgf").onclick = e => { const g = e.target.dataset.g; if (!g) return; SF.g = g; document.querySelectorAll("#sgf button").forEach(b => b.classList.toggle("on", b.dataset.g === g)); draw(); };
  $("#ssort").onchange = e => { SF.sort = e.target.value; draw(); };
  $("#sonly").onchange = e => { SF.only = e.target.value; draw(); };
  $("#sq").oninput = e => { SF.q = e.target.value; draw(); };
  draw();
};

/* song detail */
function song(id) {
  const s = I.song.get(+id);
  if (!s) return `<p class="empty">曲が見つかりません</p>`;
  const ps = plays(s.id);
  const years = {};
  for (const p of ps) years[p.t.year] = (years[p.t.year] || 0) + 1;
  const ys = Object.keys(years).map(Number);
  let bars = "";
  if (ys.length) {
    const lo = Math.min(...ys, s.year || 9999), hi = Math.max(...ys);
    const mx = Math.max(...Object.values(years));
    for (let y = lo; y <= hi; y++) {
      const n = years[y] || 0;
      bars += `<div class="yb ${n ? "" : "zero"}" title="${y}年 ${n}回"><i style="height:${n ? Math.max(4, n / mx * 100) : 1}%"></i><span>${String(y).slice(2)}</span></div>`;
    }
  }
  // tours grouped
  const byTour = new Map();
  for (const p of ps) { if (!byTour.has(p.t.id)) byTour.set(p.t.id, { t: p.t, shows: [] }); byTour.get(p.t.id).shows.push(p.sh); }
  const mine = attList().filter(x => x.sh && ps.some(p => p.sh.id === x.sh.id)).length;
  const q = encodeURIComponent(`B'z ${s.title}`);
  return `<div class="en">SONG</div>
  <h1 class="pt">${esc(s.title)}</h1>
  <p class="sub">${kindChip(s.group)} ${s.single ? '<span class="chip single">シングル</span>' : ""} ${s.year ? s.year + "年" : ""}</p>
  <div class="grid" style="margin-top:14px">
    <div class="card"><div class="sub">ライブでの演奏記録</div><div class="bigcount">${pc(s.id)}<small style="font-size:18px">公演</small></div>
      <div class="sub">${byTour.size}ツアー・イベント${mine ? `／あなたは <b>${mine}</b> 回聴いています` : ""}</div></div>
    <div class="card"><dl class="kv">
      <dt>初演奏(記録)</dt><dd>${ps.length ? `<a href="#/live/${ps[ps.length - 1].t.id}">${esc(ps[ps.length - 1].t.title)}</a>` : "—"}</dd>
      <dt>最新演奏</dt><dd>${ps.length ? `<a href="#/live/${ps[0].t.id}">${esc(ps[0].t.title)}</a>` : "—"}</dd>
      ${s.aliases && s.aliases.length ? `<dt>別表記</dt><dd>${s.aliases.map(esc).join(" / ")}</dd>` : ""}
    </dl></div>
  </div>
  ${bars ? `<section class="sec"><h2>年ごとの演奏回数 <span class="en">BY YEAR</span></h2><div class="card"><div class="yearbars">${bars}</div></div></section>` : ""}
  <section class="sec"><h2>演奏されたライブ <span class="en">PERFORMED AT</span></h2>
    ${byTour.size ? `<div class="list">${[...byTour.values()].map(({ t, shows }) => `<a class="row" href="#/live/${t.id}"><span class="main"><span class="t">${esc(t.title)}</span><span class="m"> ${t.year}年 ${kindChip(t.kind)}　${shows.map(x => esc(showName(x))).join("・")}</span></span><span class="n">${shows.reduce((a, x) => a + W(x), 0)}<small>回</small></span></a>`).join("")}</div>` : `<p class="empty">ライブでの演奏記録はありません</p>`}
  </section>
  <section class="sec"><h2>聴く・調べる <span class="en">LINKS</span></h2>
    <div class="links"><a href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">YouTubeで探す ↗</a><a href="https://www.uta-net.com/search/?Keyword=${encodeURIComponent(s.title)}&Aselect=2&Bselect=3" target="_blank" rel="noopener">歌ネットで歌詞を見る ↗</a></div>
  </section>`;
}

/* lives list */
let LF = { k: "all", q: "" };
function lives() {
  return `<div class="en">LIVES</div><h1 class="pt">ライブ</h1>
  <p class="sub">ツアー・イベントごとのセトリ。各公演の「参戦」を押すとマイページに記録されます。</p>
  <div class="filters" id="lkf">${["all", "bz", "tak", "inaba", "other"].map(k => `<button data-k="${k}" class="${LF.k === k ? "on" : ""}">${k === "all" ? "すべて" : KIND[k]}</button>`).join("")}</div>
  <div class="filters"><input id="lq" placeholder="ツアー名で絞り込み" value="${esc(LF.q)}"></div>
  <div id="llist"></div>`;
}
lives.after = () => {
  const draw = () => {
    let arr = DB.tours.filter(t => LF.k === "all" || t.kind === LF.k);
    if (LF.q) { const q = norm(LF.q); arr = arr.filter(t => norm(t.title).includes(q)); }
    let html = "", y = null;
    for (const t of arr) {
      if (t.year !== y) { html += `<div class="yearhead">${t.year}</div>`; y = t.year; }
      const tt = t.same_as ? I.tour.get(t.same_as) : t;
      const n = tt.shows.length;
      const att = ST.att.filter(r => r.t === tt.id).length;
      html += `<a class="row" href="#/live/${tt.id}"><span class="main"><span class="t">${esc(t.title)}</span>
        <span class="m"> ${kindChip(t.kind)} ${n ? `セトリ${n}公演` : "セトリ未記録"}${t.same_as ? "（前年から継続）" : ""}${att ? ` ・<b style="color:var(--red2)">参戦${att}</b>` : ""}</span></span></a>`;
    }
    $("#llist").innerHTML = `<div class="list">${html || '<p class="empty">該当なし</p>'}</div>`;
  };
  $("#lkf").onclick = e => { const k = e.target.dataset.k; if (!k) return; LF.k = k; document.querySelectorAll("#lkf button").forEach(b => b.classList.toggle("on", b.dataset.k === k)); draw(); };
  $("#lq").oninput = e => { LF.q = e.target.value; draw(); };
  draw();
};

/* live detail */
function live(id, idx) {
  const t = I.tour.get(+id);
  if (!t) return `<p class="empty">ライブが見つかりません</p>`;
  const i = Math.min(Math.max((+idx || 1) - 1, 0), Math.max(t.shows.length - 1, 0));
  const sh = t.shows[i];
  const tabs = t.shows.length > 1 ? `<div class="tabs">${t.shows.map((x, k) => `<button data-i="${k + 1}" class="${k === i ? "on" : ""} ${showAttended(x) ? "att" : ""}">${esc(x.label)}${x.date ? `<small>${fmtDate(x.date)}</small>` : ""}</button>`).join("")}</div>` : "";
  let body = "";
  if (sh) {
    let enc = false;
    body = `<ol class="setlist">${sh.items.map(it => {
      if (it.kind !== "song") {
        const isEnc = /encore|アンコール/i.test(it.title);
        return `<li class="o ${isEnc ? "enc" : ""}">${esc(it.title)}</li>`;
      }
      const ids = it.songs || [];
      const n = ids.length ? pc(ids[0]) : 0;
      const link = ids.length ? `<a href="#/song/${ids[0]}">${esc(it.title)}</a>` : esc(it.title);
      return `<li><span class="no">${String(it.no).padStart(2, "0")}</span><span>${link}${it.rare ? '<span class="rare">日替わり</span>' : ""}</span>${ids.length ? `<span class="cnt">通算${n}回</span>` : ""}</li>`;
    }).join("")}</ol>`;
  }
  const nSongs = sh ? sh.items.filter(x => x.kind === "song").length : 0;
  let when = "";
  if (sh) {
    if (sh.date) when = fmtDate(sh.date) + (sh.venue ? "・" + esc(sh.venue) : "");
    else if (sh.dates && sh.dates.length) when = `このセトリの公演：${sh.dates.length}公演（${sh.dates.slice(0, 3).map(x => fmtDate(x.date)).join("、")}${sh.dates.length > 3 ? " ほか" : ""}）`;
    else if (sh.note) when = esc(sh.note.replace(/^複数公演に該当\(セットリスト共通\):\s*/, "").replace(/。?セットリストのパターン.*$/, ""));
  }
  const sched = t.schedule || [];
  const pats = t.shows.length > 1 ? t.shows : [];
  const schedHtml = sched.length ? `<section class="sec"><h2>公演日程・参戦登録 <span class="en">SCHEDULE</span></h2>
    <p class="sub">行ったライブの「参戦」を押してください。その日のセトリでマイページの「聴けた曲」が集計されます。</p>
    <div class="list">${sched.map(x => {
      const on = isAtt(t.id, x.date);
      const rec = ST.att.find(r => r.t === t.id && r.d === x.date);
      const auto = showForDate(t, x.date);
      let pat = "";
      if (auto) pat = pats.length ? `<span class="chip k-${t.kind}">${esc(auto.label)}</span>` : "";
      else if (pats.length && on) pat = `<select class="patsel" data-d="${x.date}"><option value="">セトリ：不明</option>${pats.map(p => `<option value="${p.id}" ${rec && rec.s === p.id ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</select>`;
      else if (pats.length) pat = `<span class="sub">パターン不明</span>`;
      return `<div class="row"><span class="main"><span class="t">${fmtDate(x.date)}</span><span class="m"> ${esc(x.venue || "")}${x.city ? `（${esc(x.city)}）` : ""} ${pat}</span></span>
        <button class="attend ${on ? "on" : ""}" data-att="${x.date}" style="padding:5px 12px;font-size:13px">${on ? "✓ 参戦" : "参戦"}</button></div>`;
    }).join("")}</div>${t.sched_note ? `<p class="sub">${esc(t.sched_note)}</p>` : ""}</section>` : "";
  const on = sh && showAttended(sh);
  return `<div class="en">LIVE</div>
  <p class="sub">${t.year}年 ${kindChip(t.kind)}${sched.length ? `　${fmtDate(sched[0].date)}〜${fmtDate(sched[sched.length - 1].date)}・全${sched.length}公演` : ""}</p>
  <h1 class="pt">${esc(t.title)}</h1>
  ${tabs}
  ${sh ? `<div class="card" style="margin-top:12px">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
      <div><div style="font-weight:900;font-size:17px">${esc(sh.label)}</div><div class="sub">${when || "日付不明"}　セトリ ${nSongs}曲</div></div>
      ${sched.length ? (on ? `<span class="chip k-bz">✓ 参戦済み</span>` : "") : `<button class="attend ${on ? "on" : ""}" id="attBtn">${on ? "✓ 参戦済み" : "🎫 この公演に参戦"}</button>`}
    </div>
    <div style="margin-top:10px">${body}</div></div>` : `<p class="empty">この公演のセトリは記録されていません</p>`}
  ${schedHtml}
  ${t.note ? `<section class="sec"><h2>メモ <span class="en">NOTE</span></h2><div class="card note">${esc(t.note)}</div></section>` : ""}
  <p class="sub" style="margin-top:20px">※「日替わり」は公演によって曲が入れ替わった枠です。日付は元サイトの解説・Wikipedia等をもとに整理しています。</p>`;
}
live.after = (id, idx) => {
  const t = I.tour.get(+id); if (!t) return;
  const rerender = () => { const y = scrollY; route.keepScroll = true; route(); scrollTo(0, y); };
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { route.keepScroll = true; location.hash = `#/live/${t.id}/${b.dataset.i}`; });
  document.querySelectorAll("[data-att]").forEach(b => b.onclick = () => {
    const d = b.dataset.att; setAtt({ t: t.id, d, s: null }, !isAtt(t.id, d)); rerender();
  });
  document.querySelectorAll(".patsel").forEach(sel => sel.onchange = () => {
    setAtt({ t: t.id, d: sel.dataset.d, s: sel.value || null }, true); rerender();
  });
  const btn = $("#attBtn"); if (!btn) return;
  const i = Math.min(Math.max((+idx || 1) - 1, 0), t.shows.length - 1);
  const sh = t.shows[i];
  btn.onclick = () => { setAtt({ t: t.id, d: sh.date || null, s: sh.id }, !showAttended(sh)); rerender(); };
};

/* stats */
function stats() {
  return `<div class="en">STATISTICS</div><h1 class="pt">統計</h1>
  <div class="filters" id="stf"><button data-b="1" class="${ST.bzOnly ? "on" : ""}">B'zのライブのみ</button><button data-b="0" class="${!ST.bzOnly ? "on" : ""}">ソロ・客演も含む</button></div>
  <div id="stbody"></div>`;
}
stats.after = () => {
  const draw = () => {
    const top = topSongs(ST.bzOnly).slice(0, 50);
    const mx = top[0]?.n || 1;
    const byYear = {};
    for (const t of DB.tours) if (!t.same_as && (!ST.bzOnly || t.kind === "bz")) byYear[t.year] = (byYear[t.year] || 0) + (t.schedule && t.schedule.length ? t.schedule.length : t.shows.reduce((x, sh) => x + W(sh), 0));
    const ys = Object.keys(byYear).map(Number).sort();
    const ym = Math.max(...Object.values(byYear), 1);
    const unplayedSingles = DB.songs.filter(s => s.group === "bz" && s.single && !pc(s.id));
    $("#stbody").innerHTML = `
    <section class="sec"><h2>ライブでよく演奏される曲 <span class="en">TOP 50</span></h2>
      <div class="list">${top.map((x, i) => `<a class="row" href="#/song/${x.s.id}"><span class="rank ${i < 3 ? "top" : ""}">${i + 1}</span><span class="main"><span class="t">${esc(x.s.title)}</span><div class="bar" style="width:${x.n / mx * 100}%"></div></span><span class="n">${x.n}<small>回</small></span></a>`).join("")}</div></section>
    <section class="sec"><h2>年ごとの公演数 <span class="en">SHOWS BY YEAR</span></h2>
      <div class="card"><div class="yearbars">${ys.map(y => `<div class="yb" title="${y}年 ${byYear[y]}公演"><i style="height:${byYear[y] / ym * 100}%"></i><span>${String(y).slice(2)}</span></div>`).join("")}</div></div></section>
    <section class="sec"><h2>ライブ未演奏のシングル <span class="en">NEVER PLAYED</span></h2>
      <div class="list">${unplayedSingles.map(s => songRow(s, 0)).join("") || '<p class="empty">なし</p>'}</div></section>`;
  };
  $("#stf").onclick = e => { const b = e.target.dataset.b; if (b == null) return; ST.bzOnly = b === "1"; save(); document.querySelectorAll("#stf button").forEach(x => x.classList.toggle("on", x.dataset.b === b)); draw(); };
  draw();
};

/* mypage */
function heardSongs(bzOnly) {
  const set = new Map();
  for (const x of attList()) {
    if (!x.sh) continue;
    for (const it of x.sh.items) for (const sid of it.songs || []) {
      const s = I.song.get(sid);
      if (bzOnly && s.group !== "bz") continue;
      set.set(sid, (set.get(sid) || 0) + 1);
    }
  }
  return set;
}
function mypage() {
  const shows = attList().sort((a, b) => (b.date || String(b.t.year)).localeCompare(a.date || String(a.t.year)));
  const heard = heardSongs(false);
  const heardBz = heardSongs(true);
  const bzPlayed = DB.songs.filter(s => s.group === "bz" && pc(s.id)).length;
  const rate = bzPlayed ? Math.round(heardBz.size / bzPlayed * 1000) / 10 : 0;
  const venues = new Set(shows.map(x => x.venue).filter(Boolean));
  const list = [...heard.entries()].sort((a, b) => b[1] - a[1]);
  return `<div class="en">MY LIVE-GYM</div><h1 class="pt">マイページ</h1>
  <p class="sub">参戦記録はこの端末のブラウザに保存されます。機種変更などの時は下の「引き継ぎコード」を使ってください。</p>
  <div class="kpis" style="margin-top:12px">
    <div class="kpi"><b>${shows.length}</b><span>参戦した公演</span></div>
    <div class="kpi"><b>${heardBz.size}</b><span>聴けたB'zの曲</span></div>
    <div class="kpi"><b>${rate}%</b><span>回収率（ライブで演奏記録のあるB'z曲 ${bzPlayed}曲中）</span></div>
    <div class="kpi"><b>${venues.size || "—"}</b><span>参戦した会場</span></div>
  </div>
  <div class="card" style="margin-top:12px"><div class="sub">回収率</div><div class="meter"><i style="width:${rate}%"></i></div></div>

  <section class="sec"><h2>参戦したライブ <span class="en">ATTENDED</span></h2>
    ${shows.length ? `<div class="list">${shows.map(({ t, sh, date, venue }) => `<a class="row" href="#/live/${t.id}${sh ? "/" + (t.shows.indexOf(sh) + 1) : ""}"><span class="main"><span class="t">${esc(t.title)}</span><span class="m"> ${date ? fmtDate(date) : t.year + "年"} ${esc(venue || "")} ${kindChip(t.kind)} ${sh ? (t.shows.length > 1 ? "セトリ:" + esc(sh.label) : "") : '<span style="color:var(--gold)">セトリ未選択</span>'}</span></span></a>`).join("")}</div>`
      : `<p class="empty">まだ参戦記録がありません。<a href="#/lives" style="color:var(--red2)">ライブ一覧</a>から公演を開いて「参戦」を押してください。</p>`}
  </section>

  <section class="sec"><h2>参戦ライブで聴いた曲 <span class="en">HEARD LIVE</span></h2>
    ${list.length ? `<div class="list">${list.map(([id, n]) => songRow(I.song.get(id), n)).join("")}</div>` : `<p class="empty">参戦を登録すると、ここに聴いた曲が並びます。</p>`}
  </section>

  <section class="sec"><h2>まだ聴けていない定番曲 <span class="en">NOT YET</span></h2>
    <div class="list">${topSongs(true).filter(x => !heardBz.has(x.s.id)).slice(0, 15).map(x => songRow(x.s, x.n)).join("")}</div>
  </section>

  <section class="sec"><h2>引き継ぎコード <span class="en">SYNC</span></h2>
    <div class="card">
      <p class="sub" style="margin-top:0">このコードを別の端末で貼り付けると、参戦記録を引き継げます。</p>
      <textarea class="code" id="syncOut" readonly>${esc(exportCode())}</textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 14px"><button class="btn" id="copyBtn">コピー</button></div>
      <textarea class="code" id="syncIn" placeholder="別の端末のコードを貼り付け"></textarea>
      <div style="margin-top:8px"><button class="btn" id="impBtn">読み込む（今の記録に追加）</button></div>
    </div>
  </section>`;
}
mypage.after = () => {
  $("#copyBtn").onclick = () => { navigator.clipboard.writeText($("#syncOut").value); $("#copyBtn").textContent = "コピーしました"; };
  $("#impBtn").onclick = () => {
    try {
      const arr = JSON.parse(decodeURIComponent(escape(atob($("#syncIn").value.trim().replace(/^BZDB1:/, "")))));
      const before = ST.att.length; ST.att = ST.att.concat(arr); migrateAtt();
      const seen = new Set(); ST.att = ST.att.filter(r => !seen.has(attKey(r)) && seen.add(attKey(r)));
      const n = ST.att.length - before; save();
      save(); alert(`${n}公演を追加しました`); route();
    } catch { alert("コードを読み込めませんでした"); }
  };
};
function exportCode() { return "BZDB1:" + btoa(unescape(encodeURIComponent(JSON.stringify(ST.att)))); }

/* ---------- search ---------- */
const norm = s => String(s).normalize("NFKC").toLowerCase().replace(/[\s'’"“”・.,!?～~\-]/g, "");
function setupSearch() {
  const q = $("#q"), box = $("#suggest");
  q.addEventListener("input", () => {
    const v = norm(q.value);
    if (!v) { box.hidden = true; return; }
    const ss = DB.songs.filter(s => norm(s.title).includes(v)).slice(0, 8)
      .map(s => `<a href="#/song/${s.id}"><span>${esc(s.title)}</span><small>曲・${pc(s.id)}回</small></a>`);
    const ts = DB.tours.filter(t => !t.same_as && norm(t.title).includes(v)).slice(0, 6)
      .map(t => `<a href="#/live/${t.id}"><span>${esc(t.title)}</span><small>ライブ・${t.year}</small></a>`);
    box.innerHTML = [...ss, ...ts].join("") || `<div class="empty">見つかりません</div>`;
    box.hidden = false;
  });
  box.addEventListener("click", () => { box.hidden = true; q.value = ""; });
  document.addEventListener("click", e => { if (!e.target.closest(".search-wrap")) box.hidden = true; });
}

/* ---------- boot ---------- */
fetch("data/db.json").then(r => r.json()).then(d => {
  DB = d; build(); migrateAtt(); setupSearch(); route();
  if (DB.updated) $("#updated").textContent = "データ最終更新: " + DB.updated;
}).catch(e => { $("#app").innerHTML = `<p class="empty">データを読み込めませんでした (${esc(e.message)})</p>`; });

const top = document.createElement("button"); top.className = "toTop"; top.textContent = "↑"; top.onclick = () => scrollTo({ top: 0, behavior: "smooth" });
document.body.appendChild(top);
})();
