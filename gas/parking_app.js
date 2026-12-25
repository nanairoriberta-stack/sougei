/* 駐車場わりあて（?page=parking。2026-12-24 依頼者が渡した見本のアプリ「駐車場わりあて」をなないろに入れたもの）
   5部署の公用車と通勤車を、月〜金の曜日ごとに駐車区画へ割り当てる（曜日パターン。日付ごとではない）。
   - 車は送迎表から：職員のタブで「車通勤」にした職員（普通車／軽）と、車両のタブの車（公用車）。名前・部署・大きさは送迎表で変える
   - 職員の休みは入れない（全員が来る形がいつものパターン）。職員のタブの固定休の曜日だけ「公休」。曜日別の部署もその曜日に効く。この画面で「来る／来ない」を変えられる（off）
   - 区画に「公用」「軽のみ」。自動では 通勤車は公用の区画に、普通車は軽のみの区画に入れない（手では置ける）
   - 保存はサーバー（park.save：ロックの中で3者マージ・変更履歴）。送る前に端末にも残し（pk:pend:…）、届かなければ自動で送り直す
   - 変えられるのは管理者と送迎表の担当者。ほかの人は見るだけ */
(function () {
  "use strict";
  const H = window.SGHost;
  const $ = (i) => document.getElementById(i), W = ["月", "火", "水", "木", "金"];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clone = (x) => JSON.parse(JSON.stringify(x == null ? null : x));
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const COL = ["#ff9d8c", "#ffd04a", "#93d99a", "#8ecbff", "#cfb8ff", "#ffb1d8", "#b9c4d0", "#7fdcd0"];
  const uid = () => "x" + Math.random().toString(36).slice(2, 10);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
  const pk = (p) => "pk:pend:" + p;
  const SC = ["", "朝いちばん", "職員が出勤", "公用車が移動"], NO = ["", "①", "②", "③"];   // 朝の3つの場面
  const D0 = /^\d{4}-\d{2}-\d{2}$/.test(window.__SG_DATE || "") ? window.__SG_DATE : "";
  const wd0 = D0 ? new Date(D0 + "T00:00:00Z").getUTCDay() : new Date().getDay();   // 送迎表から開いたときは、見ていた日の曜日
  let ui = { tab: "lot", site: "", open: "", day: wd0 > 0 && wd0 < 6 ? wd0 - 1 : 0, sc: +store.get("pk:scene") || 1 }, sel = null, drag = null, dirty = false;
  // サーバーの値（base）と、送る前の値（pend）。表示は pend があれば pend
  let R = null;   // park.get の返事 {conf, pat:{1〜5:{rev,v}}, cars, absent:{1〜5:{車:公休}}, canEdit}
  const server = {}, pend = {}, busy = {}, undo = [];
  let failed = "";

  const get = (p) => (p in pend ? pend[p] : server[p]);
  const can = () => !!(R && R.canEdit);
  // 設定・車の一覧は、中身が変わるまで覚えておく（1回の表示で何百回も使う。2026-12-25 依頼者「離すときの反映が遅い」）
  let CK = 0, CV = null, AR = null, AC = null, AM = {};
  const conf = () => { const c0 = get("park/conf"); if (CV && CK === c0) return CV; CK = c0; return (CV = conf0()); };
  const conf0 = () => { const c = get("park/conf") || { depts: [], areas: [], spots: [], homes: {} }; const A = c.areas && c.areas.length ? c.areas : [{ id: "a0", name: "駐車場", dept: null }], I = new Set(A.map((a) => a.id));
    return { ...c, homes: c.homes || {}, areas: A, spots: (c.spots || []).map((s) => (I.has(s.area) ? s : { ...s, area: A[0].id })) }; };
  const areaOf = (s) => conf().areas.find((a) => a.id === s.area);
  const sl = (s) => areaOf(s).name + " " + s.name;
  const site = () => (conf().depts.some((d) => d.id === ui.site) ? ui.site : "");
  const mine = (c) => !site() || c.dept === site();
  const shown = () => { const A = conf().areas, f = A.filter((a) => a.dept === site()); return site() && f.length ? f : A; };
  const spotsIn = (a) => conf().spots.filter((s) => s.area === a.id);
  // R.others＝「車通勤」のチェックがない職員（id は p:名前・nc）。区画に置いた曜日だけ車として出る
  const S0 = () => new Set(conf().spots.map((s) => s.id)), nameKey = (id) => id.replace(/^s:/, "p:");
  const cars = (d, x) => { if (!R) return []; const S = S0(), xs = x ? [x] : (d != null ? [d] : W.map((_, i) => i)).map(day); return allCars(d).filter((c) => !c.nc || xs.some((x) => S.has(x.at[c.id]) || S.has((x.mv[c.id] || {}).to))); };
  const allCars = (d) => { if (!R) return []; const C = conf(); if (AR !== R || AC !== C) { AR = R; AC = C; AM = {}; } const k = d == null ? "x" : d; return (AM[k] = AM[k] || allCars0(d)).slice(); };
  const allCars0 = (d) => { const C = conf(), o = C.depts.map((d) => d.id);
    return [...R.cars, ...(R.others || [])].map((c) => ({ ...c, dept: (d != null && c.deptBy && c.deptBy[d + 1]) || c.dept, home: C.homes[c.id] || null })).sort((a, b) => (o.indexOf(a.dept) + 1 || 99) - (o.indexOf(b.dept) + 1 || 99) || b.pub - a.pub || a.name.localeCompare(b.name, "ja")); };
  const dp = (d) => "park/pat/" + (d + 1);
  const day = (d) => { const x = get(dp(d)) || {}; return { off: { ...(x.off || {}) }, at: { ...(x.at || {}) }, mv: { ...(x.mv || {}) } }; };
  const col = (id) => COL[Math.max(0, conf().depts.findIndex((d) => d.id === id)) % COL.length];
  const absentOf = (c, d) => c.nc ? (c.offW.includes(d + 1) ? "公休" : "") : ((R && R.absent[d + 1]) || {})[c.id] || "";
  const isOff = (c, x, d) => (c.id in x.off ? !!x.off[c.id] : !!absentOf(c, d));
  const keiOk = (c, s) => !s.kei || c.kei;

  // その曜日だけ別の部署で働く人は、いつもの部署の定位置には入れない（場所はその部署の駐車場から決める）
  const away = (c) => { const o = R.cars.find((x) => x.id === c.id), s = conf().spots.find((x) => x.id === c.home), a = s && areaOf(s); return !!(o && o.dept !== c.dept && a && a.dept && a.dept !== c.dept); };
  function resolve(d, x) {
    x = x || day(d);
    const S = new Set(conf().spots.map((s) => s.id)), by = {}, at = {}, wait = [], off = [], imp = [];
    for (const c of cars(d, x)) {
      if (isOff(c, x, d)) { off.push(c); continue; }
      const p = nameKey(c.id); if (!c.nc && !(c.id in x.at) && S.has(x.at[p])) x.at[c.id] = x.at[p]; if (!c.nc && !(c.id in x.at) && !(c.id in x.mv) && x.mv[p]) { x.mv[c.id] = x.mv[p]; x.at[c.id] = null; }   // 置いたあとで「車通勤」にチェックした人は、そのままの場所
      if (c.id in x.at && (x.at[c.id] === null || S.has(x.at[c.id]))) { const s = x.at[c.id]; if (s && !by[s]) { by[s] = c; at[c.id] = s; } else wait.push(c); }
      else imp.push(c);
    }
    for (const c of imp) if (c.home && S.has(c.home) && !by[c.home] && !away(c)) { by[c.home] = c; at[c.id] = c.home; } else wait.push(c);
    return { by, at, wait, off, x };
  }

  /* 朝の3つの場面（2026-12-25 依頼者「朝一の配置、自車が全くない状態から、職員が各部署に出勤して、それぞれの部署に向かって公用車が移動していく」）
     ①朝いちばん＝公用車だけ（at） ②職員が出勤＝①＋職員の車（at） ③公用車が移動＝②から mv={車:{to:区画|"out", who:乗っていく人}} だけ動く。
     公用車が出たあとの区画に停める職員は at なしで mv だけ（later） */
  function view(d, sc, x) {
    const r = resolve(d, x), mv = r.x.mv, S = S0(); sc = sc || ui.sc;
    const later = r.wait.filter((c) => !c.pub && mv[c.id] && S.has(mv[c.id].to)), L = new Set(later.map((c) => c.id));
    if (sc === 1) { const by = {}, at = {}; for (const k in r.by) if (r.by[k].pub) { by[k] = r.by[k]; at[r.by[k].id] = k; } return { by, at, wait: r.wait.filter((c) => c.pub), off: r.off.filter((c) => c.pub), x: r.x, later: [], out: [], clash: [], moved: [], base: r }; }
    if (sc === 2) return { ...r, wait: r.wait.filter((c) => !L.has(c.id)), later, out: [], clash: [], moved: [], base: r };
    const by = {}, at = {}, wait = [], out = [], clash = [], moved = [], go = [];
    for (const c of [...Object.values(r.by), ...r.wait]) { const m = mv[c.id], b = r.at[c.id];
      if (m && (c.pub ? m.to === "out" || (S.has(m.to) && m.to !== b) : !b && S.has(m.to))) go.push(c); else if (b) { by[b] = c; at[c.id] = b; } else wait.push(c); }
    for (const c of go) { const to = mv[c.id].to; if (c.pub) moved.push(c); if (to === "out") out.push(c); else if (by[to]) { clash.push(c); wait.push(c); } else { by[to] = c; at[c.id] = to; } }
    return { by, at, wait, off: r.off, x: r.x, later: [], out, clash, moved, base: r };
  }
  const goal = (c) => (c.pub && c.work && c.work !== c.dept && dn(c.dept) === "嫁島" ? c.work : "");   // 公用車の行き先＝所属の部署。嫁島から出発する車だけ（ノンタン・トラッキー・ドラ・放デイの車は一日その部署にいる＝依頼者）
  const mine3 = (c) => mine(c) || (c.pub && c.work === site());

  /* ---------- 保存（端末に残してから送る。届かなければ15秒ごとに送り直す） ---------- */
  let seq = 0, loadNo = 0;   // seq＝変更の回数（読んでいる間に変えたら、その古い読み込みは使わない）
  const empty = (p) => (p === "park/conf" ? conf() : { off: {}, at: {} });
  function commit(ch, rec = true, what, bases) {
    if (!can()) { toast("見るだけの画面です（変えられるのは管理者と送迎表の担当者）"); return; }
    if (rec) { const o = {}; for (const p in ch) o[p] = { before: clone(get(p) || empty(p)), after: clone(ch[p]) }; undo.push(o); if (undo.length > 40) undo.shift(); }
    seq++;
    for (const p in ch) {
      const prev = store.get(pk(p));
      pend[p] = ch[p];
      store.set(pk(p), JSON.stringify({ base: prev ? JSON.parse(prev).base : bases && p in bases ? bases[p] : (p in server ? server[p] : null), mine: ch[p], what: what || "変更" }));
      flush(p);
    }
    render();
  }
  async function flush(p) {
    if (busy[p]) { busy[p] = 2; return; }
    const raw = store.get(pk(p)); if (!raw) return;
    busy[p] = 1;
    const q = JSON.parse(raw);
    try {
      const r = await H.call("park.save", { path: p, base: q.base, baseKnown: true, mine: q.mine, what: q.what });
      const now2 = store.get(pk(p));
      if (now2 === raw) { store.del(pk(p)); delete pend[p]; }
      else if (now2) { const n = JSON.parse(now2); n.base = q.mine; /* 送っている間に足した変更は、いま送った内容からの差分として送る（ほかの人の変更を消さない） */ store.set(pk(p), JSON.stringify(n)); }
      server[p] = r.value; failed = ""; seq++;
    } catch (e) {
      const perm = e && (e.code === "permission_denied" || e.code === "invalid_argument");
      if (perm) { store.del(pk(p)); delete pend[p]; toast((e && e.message) || "保存できませんでした"); }
      else { failed = (e && e.message) || "通信できませんでした"; setTimeout(() => flush(p), 15000); }
    }
    const again = busy[p] === 2; delete busy[p];
    if (again) flush(p);
    render();
  }
  function resendAll() {
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf("pk:pend:") === 0) flush(k.slice(8)); } } catch (e) {}
  }

  /* ---------- 読み込み ---------- */
  async function load(quiet) {
    const no = ++loadNo, sq = seq;
    if (!quiet) { R = null; $("view").innerHTML = '<p class="w">読み込み中…</p>'; render(); }
    try {
      const r = await H.call("park.get");
      if (no !== loadNo || (quiet && sq !== seq)) return;   // 読んでいる間に変えた
      R = r;
      server["park/conf"] = r.conf;
      W.forEach((_, d) => { server[dp(d)] = r.pat[d + 1].v; });
      // 送れていない変更が端末に残っていれば重ねる
      for (const p of ["park/conf", ...W.map((_, d) => dp(d))]) {
        const raw = store.get(pk(p)); if (raw) { pend[p] = JSON.parse(raw).mine; flush(p); } else delete pend[p];
      }
      $("view").dataset.loaded = "1";
    } catch (e) {
      if (!quiet && no === loadNo) $("view").innerHTML = `<div class="w err" data-park-err><p>${esc((e && e.message) || "読み込めませんでした。通信を確かめてください。")}</p><p style="margin-top:10px"><button data-retry>もう一度読み込む</button></p></div>`;
      return;
    }
    render();
  }

  function put(r, id, to) {   // to: 区画のID・null＝未定・"off"＝休み
    const x = r.x, c = allCars().find((c) => c.id === id); if (!c) return;
    const tw = (c.nc ? "s:" : "p:") + id.slice(2); if (!c.pub) { delete x.at[tw]; delete x.off[tw]; delete x.mv[tw]; delete x.mv[id]; } else if (to === "off") delete x.mv[id];   // 同じ人の、車通勤のチェックを変える前の指定は残さない
    if (c.nc && (!to || to === "off")) { delete x.at[id]; delete x.off[id]; return; }   // 車通勤でない職員は、外すと車ではなくなる
    if (to === "off") { x.off[id] = true; delete x.at[id]; return; }
    const from = r.at[id] || null;
    x.off[id] = false;
    if (to) { const o = r.by[to]; if (o && o.id !== id) { if (o.nc && !from) delete x.at[o.id]; else x.at[o.id] = from; } }
    x.at[id] = to;
  }
  // 送迎表の固定休と同じになった指定は外す（固定休が変わったら、そちらに合わせる）
  const tidy = (x, d) => { for (const id of Object.keys(x.off)) { const c = allCars().find((c) => c.id === id); if (c && !!x.off[id] === !!absentOf(c, d)) delete x.off[id]; } return x; };
  // ③の動かし方。できないときは理由を返す
  function put3(v, id, to) {
    const x = v.x, b = v.base, c = allCars(ui.day).find((c) => c.id === id); if (!c) return "";
    const o = to && to !== "off" && v.by[to];
    if (c.pub) {
      if (!to) { delete x.mv[id]; return ""; }
      if (to === "off") { x.mv[id] = { ...(x.mv[id] || {}), to: "out" }; return ""; }
      const cur = v.at[id];
      const set = (k, t) => { if (t === b.at[k]) delete x.mv[k]; else x.mv[k] = { ...(x.mv[k] || {}), to: t }; };
      if (o && o.id !== id) { if (!o.pub || !cur) return `「${sl(conf().spots.find((s) => s.id === to))}」には${o.name}の車がいます。空いている区画へ動かしてください`; set(o.id, cur); }
      set(id, to); return "";
    }
    if (o && o.id !== id) return `「${sl(conf().spots.find((s) => s.id === to))}」には${o.name}の車がいます。空いている区画へ動かしてください`;
    if (!to || to === "off" || !b.by[to] || b.by[to].id === id) { put(b, id, to); return ""; }
    put(b, id, null); if (!c.nc) x.at[id] = null; x.off[id] = false; x.mv[id] = { to }; return "";   // 公用車が出たあとの区画に停める
  }
  function move(id, to) {
    const d = ui.day, r = view(d), c = allCars().find((x) => x.id === id); sel = null; if (!c) return render();
    if (to && to !== "off" && r.at[id] === to) return render();
    if (c.nc && (!to || to === "off") && !(id in r.x.at) && !(id in r.x.mv)) return render();   // まだ置いていない職員を元の所へ戻した
    const s = to && to !== "off" && conf().spots.find((x) => x.id === to);
    if (ui.sc === 3) { const er = put3(r, id, to); if (er) { toast(er); return render(); }
      commit({ [dp(d)]: tidy(r.x, d) }, true, `③ ${c.name} → ${s ? sl(s) : to === "off" ? (c.pub ? "出たまま" : "来ない") : c.pub ? "動かさない" : "未定"}`);
      if (s && !keiOk(c, s)) toast(`「${sl(s)}」は軽のみの区画です（${c.name}は普通車）`); else if (s && !c.pub && r.x.mv[id]) toast(`${c.name}は、公用車が出たあとに「${sl(s)}」に停めます`); return; }
    const b = r.base, o = s && b.by[to], back = o && conf().spots.find((x) => x.id === b.at[id]);   // 入れ替わる車と、その行き先
    put(b, id, to);
    commit({ [dp(d)]: tidy(b.x, d) }, true, `${c.name} → ${c.nc && !s ? "外す" : to === "off" ? "来ない" : s ? sl(s) : "未定"}`);
    if (s && !keiOk(c, s)) toast(`「${sl(s)}」は軽のみの区画です（${c.name}は普通車）`);
    else if (o && back && !keiOk(o, back)) toast(`「${sl(back)}」は軽のみの区画です（入れ替わった${o.name}は普通車）`);
    else if (ui.sc === 1 && o && !o.pub) toast(`②でここに停める${o.name}の車は、${back ? "「" + sl(back) + "」に入れ替わりました" : o.nc ? "外れました" : "未定になりました"}`);
  }
  function auto(d, sc, x) {
    sc = sc || ui.sc; if (sc === 3) return auto3(d, x);
    const r = resolve(d, x), v = view(d, sc, x), C = conf(), all = cars(), rest = [], aim = new Set(Object.values(r.x.mv).map((m) => m.to)); let n = 0;
    const ok = (c, s) => { const a = C.areas.find((a) => a.id === s.area); return !a.dept || a.dept === c.dept; };
    for (const c of v.wait.filter(mine).sort((a, b) => b.pub - a.pub || a.kei - b.kei)) {
      const free = C.spots.filter((s) => !r.by[s.id] && (c.pub || !s.pub) && keiOk(c, s) && ok(c, s));
      const sc = (s) => (s.id === c.home ? 8 : 0) + (c.pub && s.pub ? 4 : 0) + (all.some((o) => o.home === s.id && o.dept === c.dept) ? 2 : 0) + (c.kei && s.kei ? 1 : 0) - (aim.has(s.id) ? 5 : 0);   // ③で公用車が来る区画はなるべくあけておく
      free.sort((a, b) => sc(b) - sc(a));
      if (free[0]) { r.x.at[c.id] = free[0].id; r.by[free[0].id] = c; n++; } else rest.push(c);
    }
    return { x: r.x, left: rest.length, rest, n };
  }
  // ③：所属の部署がちがう公用車を、その部署の空いた区画へ。そのあと、停める所がまだない職員を空いた区画へ
  function auto3(d, x) {
    const C = conf(), rest = []; let v = view(d, 3, x), n = 0;
    const dep = (s) => C.areas.find((a) => a.id === s.area).dept;
    const go = (c, D) => { const f = C.spots.filter((s) => !v.by[s.id] && (c.pub || !s.pub) && keiOk(c, s) && (dep(s) === D || (!c.pub && !dep(s)))).sort((a, b) => (c.pub ? b.pub - a.pub : 0) + (c.kei ? b.kei - a.kei : 0)); if (!f[0]) return rest.push(c); put3(v, c.id, f[0].id); v = view(d, 3, v.x); n++; };
    const bad = new Set(v.clash.map((c) => c.id));
    for (const c of cars(d, v.x).filter((c) => goal(c) && mine3(c) && v.base.at[c.id] && (!v.x.mv[c.id] || bad.has(c.id)))) go(c, goal(c));
    for (const c of v.wait.filter((c) => !c.pub && mine(c))) go(c, c.dept);
    return { x: v.x, left: rest.length, rest, n };
  }
  /* うまくいっていない所（2026-12-24 依頼者「駐車場がうまくいかなければ　エラー出るようにして」）。場面ごと。
     空きが足りない車（自動でも入れられない車）を部署ごとに・まだ場所を決めていない車・軽のみの区画に普通車 */
  function issues(d, sc) {
    sc = sc || ui.sc; const r = view(d, sc), C = conf(), names = (l) => l.map((c) => c.name).join("、"), out = [];
    const kei = () => C.spots.forEach((s) => { const c = r.by[s.id]; if (c && mine(c) && !keiOk(c, s)) out.push(`「${sl(s)}」は軽のみの区画ですが、普通車の${c.name}が入っています`); });
    if (sc === 3) {
      if (!Object.keys(r.x.mv).length) return [];   // まだ③を作っていない
      const bad = new Set(r.clash.map((c) => c.id));
      for (const c of r.clash.filter(mine3)) { const s = C.spots.find((s) => s.id === r.x.mv[c.id].to); out.push(`${c.name}の行き先「${sl(s)}」には${r.by[s.id].name}の車がいます`); }
      const full = auto3(d).rest.filter((c) => c.pub && !bad.has(c.id)); for (const D of C.depts) { const l = full.filter((c) => goal(c) === D.id); if (l.length) out.push(`${D.name}：公用車が来る区画が${l.length}台分足りません：${names(l)}`); }
      const w = r.wait.filter((c) => mine(c) && !bad.has(c.id)), p = w.filter((c) => c.pub), q = w.filter((c) => !c.pub);
      if (p.length) out.push(`①で場所が決まっていない公用車：${names(p)}`); if (q.length) out.push(`停める所がまだない職員：${names(q)}`);
      const who = {}; for (const c of r.moved) { const n = r.x.mv[c.id].who; if (n) (who[n] = who[n] || []).push(c); } for (const n in who) if (who[n].length > 1) out.push(`${n}さんが2台以上に乗ることになっています：${names(who[n])}`);
      kei(); return out;
    }
    const wait = r.wait.filter(mine); if (!wait.length && !Object.keys(r.by).length) return [];
    const a = auto(d, sc), restIds = new Set(a.rest.map((c) => c.id));
    for (const D of [...C.depts, null]) {
      const l = a.rest.filter((c) => (D ? c.dept === D.id : !C.depts.some((x) => x.id === c.dept))); if (!l.length) continue;
      if (!D) { out.push(`部署の駐車場が決まっていない車が${l.length}台あります：${names(l)}（送迎表の部署と同じ名前の部署を「登録」で足してください）`); continue; }
      const ok = C.areas.filter((x) => !x.dept || x.dept === D.id), cap = ok.reduce((n, x) => n + spotsIn(x).length, 0);
      if (!cap) out.push(`${D.name}：駐車場がまだありません（${l.length}台：${names(l)}）`);
      else { const free = ok.reduce((n, x) => n + spotsIn(x).filter((s) => !r.base.by[s.id]).length, 0) - wait.filter((c) => c.dept === D.id && !restIds.has(c.id)).length;
        out.push(`${D.name}：${l.length}台分の区画が足りません：${names(l)}${free > 0 ? "（空いているのは「公用」か「軽のみ」の区画だけです）" : ""}${sc === 2 ? "（公用車が出たあとの区画に停めるなら、③で入れてください）" : ""}`); }
    }
    const yet = wait.filter((c) => !restIds.has(c.id)); if (yet.length) out.push(`場所がまだ決まっていない車が${yet.length}台あります：${names(yet)}（「空きに自動で入れる」で入ります）`);
    kei(); return out;
  }

  let tt; function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 3600); }
  const carH = (c) => `<button class="car${c.pub ? " pub" : ""}${sel === c.id ? " sel" : ""}" data-car="${esc(c.id)}" style="--c:${col(c.work || c.dept)}" title="${esc(c.name)}（${c.work ? esc(dn(c.work)) + "の" : ""}${c.pub ? "公用車" : "通勤車"}・${c.kei ? "軽" : "普通車"}）">${esc(c.name)}${c.kei ? '<span class="kei">軽</span>' : ""}</button>`;
  const dn = (id) => (conf().depts.find((d) => d.id === id) || {}).name || "部署なし";

  // 建物のまわりの並びのまま出す駐車場（嫁島。area.map＝列の数・細い列・空きの行・建物の場所、区画の p＝[行, 列]）
  const mapH = (a, slotH) => { const m = a.map, B = m.box; return `${m.cols > 7 ? '<p class="maph">← 図は横に動かせます →</p>' : ""}<div class="mapw" data-park-map="${esc(a.id)}"><div class="map" style="grid-template-columns:${Array.from({ length: m.cols }, (_, i) => (i + 1 === m.thin ? "var(--th,14px)" : m.cols > 7 ? "minmax(var(--mn,66px),1fr)" : "minmax(var(--mn,54px),1fr)")).join(" ")};grid-template-rows:${Array.from({ length: Math.max(B[0] + B[2] - 1, ...spotsIn(a).map((s) => (s.p ? s.p[0] : 1))) }, (_, i) => (i + 1 === m.gap ? "var(--gp,24px)" : "var(--rh,78px)")).join(" ")}"><div class="bld" style="grid-area:${B[0]}/${B[1]}/span ${B[2]}/span ${B[3]}">たてもの</div>${spotsIn(a).filter((s) => s.p).map(slotH).join("")}</div></div>`; };
  // その曜日に出勤していて、まだ区画に置いていない職員（車通勤のチェックがない人）。つかんで区画へ（2026-12-25 依頼者「ポインターで掴んで移動できるように」）。パソコンは駐車場の左にいつも見えている
  const wide = () => innerWidth >= 1000;
  const freeStaff = (r) => allCars(ui.day).filter((c) => c.nc && !(c.id in r.at) && !r.wait.some((x) => x.id === c.id) && !(r.later || []).some((x) => x.id === c.id) && !absentOf(c, ui.day));
  const deptsBy = (first) => [...conf().depts].sort((a, b) => (b.id === first) - (a.id === first));
  function staffH(r) {
    const l = freeStaff(r), D = deptsBy(site()), on = ui.staff == null ? wide() : ui.staff;
    return `<div class="pool stf" data-drop="wait" data-park-staff><button class="stfb" data-stf aria-expanded="${on}">${on ? "▼" : "▶"} ${W[ui.day]}曜に出勤の職員 ${l.length}人</button>${on ? `<p class="hint">つかんで区画へ動かせます（スマホは長押し）。</p>` + [...D, null].map((d) => { const g = l.filter((c) => (d ? c.dept === d.id : !D.some((x) => x.id === c.dept))); return g.length ? `<h4 style="--c:${d ? col(d.id) : "#d5dae0"}">${esc(d ? d.name : "部署なし")}</h4><div class="chips">${g.map(carH).join("")}</div>` : ""; }).join("") : ""}</div>`;
  }
  const scH = () => `<div class="w scs" role="group" aria-label="朝の場面">${[1, 2, 3].map((n) => `<button data-sc="${n}" aria-pressed="${ui.sc === n}"><b>${NO[n]} ${SC[n]}</b>${ui.tab === "lot" && issues(ui.day, n).length ? '<span class="bad">⚠</span>' : ""}</button>`).join('<i>▶</i>')}</div>`;
  // ③の移動の一覧：どの公用車が、どこからどこへ・だれが乗っていくか
  function moveH(r) {
    const n = (id) => { const s = conf().spots.find((x) => x.id === id); return s ? sl(s) : ""; }, near = (c, id) => { const s = conf().spots.find((x) => x.id === id); return s && areaOf(s).dept === site(); };
    const l = r.moved.filter((c) => mine3(c) || near(c, r.x.mv[c.id].to)), yet = cars(ui.day).filter((c) => goal(c) && mine3(c) && r.base.at[c.id] && !r.x.mv[c.id]);
    const ppl = [...new Set(allCars(ui.day).filter((c) => !c.pub && !isOff(c, r.x, ui.day)).map((c) => c.name))], at = (c) => { const s = conf().spots.find((x) => x.id === r.base.at[c.id]); return s && s.area; };
    const sels = (c) => { const m = r.x.mv[c.id], here = Object.values(r.base.by).filter((o) => !o.pub && at(o) === at(c)).map((o) => o.name), oth = ppl.filter((x) => !here.includes(x)), op = (x) => `<option ${x === m.who ? "selected" : ""}>${esc(x)}</option>`;
      return `<select data-who="${esc(c.id)}" aria-label="${esc(c.name)}に乗っていく人" ${can() ? "" : "disabled"}><option value="">（乗っていく人）</option>${m.who && !ppl.includes(m.who) ? op(m.who) : ""}${here.length ? `<optgroup label="同じ駐車場に停めた人">${here.map(op).join("")}</optgroup>` : ""}<optgroup label="出勤の職員">${oth.map(op).join("")}</optgroup></select>`; };
    return `<div class="pool mvl" data-park-moves><h2>🚗 公用車の移動 ${l.length}台</h2>${l.map((c) => `<div class="mvr" data-move="${esc(c.id)}"><b>${esc(c.name)}</b><span>${esc(n(r.base.at[c.id]) || "未定")} → ${r.x.mv[c.id].to === "out" ? "出たまま" : esc(n(r.x.mv[c.id].to))}</span>${sels(c)}</div>`).join("") || '<p class="hint">まだ動かした公用車がありません。</p>'}${yet.length ? `<p class="hint">まだ動かしていない公用車：${yet.map((c) => `${esc(c.name)}（所属は${esc(dn(c.work))}）`).join("、")}</p>${can() ? '<button class="stfb" data-act="auto">所属の部署へ自動で動かす</button>' : ""}` : ""}</div>`;
  }
  /* パソコンで「すべて」のとき：全部の駐車場をスクロールなしで1画面に（2026-12-25 依頼者「縦にスクロールすると分かりづらい　1画面を4分割」）。
     左＝大きい図（嫁島）、右の2列＝ほかの部署。マスの高さ --rh は残りの高さから（fitH）。小さければ部署のボタンでその部署だけ大きく */
  const rowsOf = (a) => { const S = spotsIn(a), e = S.filter((x) => !a.map || !x.p).length; let n = Math.ceil(e / (a.map ? 5 : 3)); if (a.map) { n += Math.max(a.map.box[0] + a.map.box[2] - 1, ...S.map((x) => (x.p ? x.p[0] : 1))) - (a.map.gap ? 0.7 : 0); } return Math.max(1, n); };
  // 図のない小さな駐車場は横に2つ並べる → 段（高さの重なり）に分ける
  const tiers = (l) => { const o = []; l.forEach((a) => { const p = o[o.length - 1]; if (!a.map && p && p.length === 1 && !p[0].map) p.push(a); else o.push([a]); }); return o; };
  const colW = (l, head) => tiers(l).reduce((n, t) => n + Math.max(...t.map(rowsOf)) + head, 0);
  function fitCols(A) {
    const big = A.find((a) => a.map && a.map.cols > 7); if (!wide() || site() || !big || A.length < 3) return null;
    const L = A.filter((a) => a === big || (a.dept && a.dept === big.dept)), rest = A.filter((a) => !L.includes(a)), w = (l) => colW(l, 0.9);
    let k = 1, bs = 1e9; for (let i = 1; i < rest.length; i++) { const m = Math.max(w(rest.slice(0, i)), w(rest.slice(i))); if (m < bs) { bs = m; k = i; } }
    return [L, rest.slice(0, k), rest.slice(k)];
  }
  function fitH() {
    const el = document.querySelector(".lots.fit"); if (!el) return;
    const F = fitCols(shown()); if (!F) return;
    const top = el.getBoundingClientRect().top + scrollY, H = innerHeight - top - 10;
    [...el.children].forEach((c, i) => { const l = F[i]; c.style.setProperty("--rh", Math.max(29, Math.min(78, Math.floor((H - tiers(l).length * 56 + 8) / colW(l, 0)))) + "px"); });
  }
  function vLot() {
    const RR = W.map((_, d) => view(d)), r = RR[ui.day], A = shown(), fr = (r, a) => spotsIn(a).filter((s) => !r.by[s.id]).length, free = (r) => A.reduce((n, a) => n + fr(r, a), 0), wt = (r) => r.wait.filter(mine), w0 = wt(r), o0 = [...r.out.filter(mine3), ...r.off.filter(mine)], went = new Set(ui.sc === 3 ? r.moved.map((c) => r.base.at[c.id]) : []), mvd = new Set(r.moved.map((c) => c.id));
    if (!allCars().length) return `<div class="w"><p class="lead">まだ車がありません。送迎表（${esc(R.from || "新体制版")}・りんく・ぷれいす版）の職員のタブで「車通勤」にチェックを入れた人と、車両のタブの車がここに出ます。</p><p style="margin-top:10px"><button data-act="reread">🔄 送迎表の一覧を読み直す</button></p></div>`;
    const er = issues(ui.day), net = failed && Object.keys(pend).length ? [`保存がまだ届いていません（自動で送り直します）：${failed}`] : [];
    const at = (s) => (s.p ? ` style="grid-area:${s.p[0]}/${s.p[1]}"` : ""), slotH = (s) => { const c = r.by[s.id]; return `<div class="slot${c ? (mvd.has(c.id) ? " mvd" : "") : " free" + (went.has(s.id) ? " went" : "")}${s.kei ? " kei" : ""}" data-drop="${esc(s.id)}" data-spot-id="${esc(s.id)}"${at(s)} ${!c && can() ? `role="button" tabindex="0" aria-label="${esc(sl(s))}${sel ? "へ移動" : "に置く職員・車を選ぶ"}"` : ""}>${c ? carH(c) : `<i>${sel ? "ここへ" : can() ? "＋空き" : "空き"}</i>`}<small>${esc(s.name)}${s.pub ? " 公用" : ""}</small></div>`; };
    const lead = ["", "職員が来る前、公用車だけの置き場です。", "①のところへ、出勤した職員の車が入ります。", "職員が公用車に乗って各部署へ向かいます。公用車をつかんで行き先の区画へ動かしてください。空いた区画（点線）には職員の車も置けます。"][ui.sc];
    const F = fitCols(A), areaH = (a) => `<section class="area${a.map ? "" : " sm"}" data-area-box="${esc(a.id)}" style="--c:${a.dept ? col(a.dept) : "#d5dae0"}"><h3><b>${esc(a.name)}</b><span><em>空き </em>${fr(r, a)}／${spotsIn(a).length}台${can() ? ` <button class="plus" data-cnt="1" data-a="${esc(a.id)}" data-plus aria-label="${esc(a.name)}の区画を1台増やす">＋<em> 増やす</em></button>` : ""}</span></h3>${a.map ? mapH(a, slotH) : ""}<div class="lot">${a.map ? spotsIn(a).filter((s) => !s.p).map(slotH).join("") : spotsIn(a).map(slotH).join("")}</div></section>`;
    const erH = er.length + net.length ? `<div class="w"><div class="errbox" role="alert" data-park-issues><b>⚠ ${W[ui.day]}曜の${NO[ui.sc]}「${SC[ui.sc]}」にエラーがあります</b><ul>${[...net, ...er].map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>` : "";
    const offH = `<div class="w offp" data-drop="off" data-park-off><h2>${ui.sc === 3 ? "出たままの公用車・来ない車" : "来ない車（公休・外出）"} ${o0.length}台</h2><div class="chips">${o0.map(carH).join("") || `<span class="note">${ui.sc === 3 ? "公用車をここへ動かすと、出たまま（どこにも停めない）になります" : "車をここへ動かすと、その曜日は来ない車になります"}</span>`}</div></div>`;
    return `${F ? '<div class="w fbar">' : ""}${scH()}<p class="w note scl">毎週${W[ui.day]}曜はこの形です。${lead}</p><div class="w days">${W.map((w, d) => `<button data-day="${d}" aria-pressed="${d === ui.day}"><b>${w}</b><span class="${wt(RR[d]).length ? "bad" : ""}">${wt(RR[d]).length ? "未定" + wt(RR[d]).length : "空き" + free(RR[d])}</span></button>`).join("")}</div>
 ${F ? "</div>" : erH}
 <div class="road${sel ? " pick" : ""}"><div class="w lotg"><div class="side" data-side>
 ${F ? erH : ""}${ui.sc === 3 ? moveH(r) : ""} <div class="pool${w0.length ? " warn" : ""}" data-drop="wait" data-park-wait><h2>${w0.length ? `場所が未定 ${w0.length}台` : ui.sc === 1 ? "公用車の場所は全部決まっています" : "全員の場所が決まっています"}</h2><div class="chips">${w0.map(carH).join("")}</div>${can() ? `<p class="hint">${ui.sc === 1 ? "公用車をつかんで動かすか、空いている区画を押して選びます。" : `空いている区画を押すと、${W[ui.day]}曜に出勤する職員${ui.sc === 3 ? "・公用車" : ""}を選んで置けます。`}</p>` : ""}${r.later.length ? `<p class="hint" data-later>公用車が出たあと（③）に停める人：${esc(nm(r.later))}</p>` : ""}</div>
 ${can() && F && ui.sc < 3 && w0.length ? '<button class="main fauto" data-act="auto">空きに自動で入れる</button>' : ""}${can() && ui.sc > 1 ? staffH(r) : ""}${F ? offH : ""}</div><div class="lots${F ? " fit" : ""}">
 ${F ? F.map((l) => `<div class="fcol">${l.map(areaH).join("")}</div>`).join("") : A.map(areaH).join("")}</div></div></div>
 ${F ? "" : offH}
 ${can() ? `<div class="w tools row"><button class="main" data-act="auto">${ui.sc === 3 ? "所属の部署へ自動で動かす" : "空きに自動で入れる"}</button><button data-act="autoW">月〜金の①〜③をまとめて自動</button><button data-act="home">${ui.sc === 3 ? "③の移動をやり直す" : W[ui.day] + "曜を定位置に戻す"}</button><button data-act="toAll">${W[ui.day]}曜の配置を月〜金に写す</button><button data-act="addArea">${site() ? esc(dn(site())) + "に" : ""}駐車場を追加</button></div>
 <p class="w note">空いている区画を押すと、その曜日に出勤する職員（「車通勤」のチェックがない人も）と未定の車から選べます。車をタップして、移動先をタップ。長押し（マウスはドラッグ）でそのまま動かせます。車がいる場所を選ぶと入れ替わります。白い車体が公用車、「軽」の札が軽自動車です。職員の休みがない、いつもの曜日の配置です（休みの人の分も場所を取ってあります）。車の色は所属の部署です。パソコンの「すべて」は全部の駐車場を1画面に出します（部署のボタンを押すと、その部署だけ大きく出ます）。自動では停める所の駐車場にだけ入り、通勤車は「公用」に、普通車は「軽のみ」の区画に入りません。</p>` : `<p class="w note">職員の休みがない、いつもの曜日の配置です。白い車体が公用車、「軽」の札が軽自動車です。</p>`}`;
  }
  function vOff() {
    const RR = W.map((_, d) => resolve(d)), all = cars();
    return `<div class="w"><p class="lead note">毎週その曜日に来るかどうかです。灰色の「公休」は、送迎表の職員のタブの固定休です。タップすると「来る／来ない（公用車は外出）」を変えられます（送迎表は変わりません）。カレンダーで入れたその日だけの休みは、ここには入りません。部署の行は「来る車／停められる台数」で、赤は台数オーバーです。</p><table><thead><tr><th>曜日</th>${W.map((w) => `<th>${w}</th>`).join("")}</tr></thead><tbody>
 ${[...conf().depts, { id: null, name: "部署なし" }].map((D) => { const g = all.filter((c) => mine(c) && (D.id ? c.dept === D.id : !conf().depts.some((d) => d.id === c.dept))), cap = conf().areas.filter((a) => D.id && a.dept === D.id).reduce((n, a) => n + spotsIn(a).length, 0);
   return g.length ? `<tr class="g"><th><span class="dot" style="--c:${col(D.id)}"></span>${esc(D.name)}</th>${RR.map((r, d) => { const k = cars(d).filter((c) => (D.id ? c.dept === D.id : !conf().depts.some((x) => x.id === c.dept)) && !isOff(c, r.x, d)).length; return `<td class="${cap && k > cap ? "ovr" : ""}">${k}${cap ? "/" + cap : ""}</td>`; }).join("")}</tr>` +
     g.map((c) => `<tr><th>${esc(c.name)}${c.pub ? '<br><span class="note">公用車</span>' : c.kei ? '<br><span class="note">軽</span>' : ""}</th>${W.map((w, d) => { if (c.nc) return `<td class="note">${(RR[d].at[c.id] || RR[d].x.mv[c.id]) ? "○" : absentOf(c, d) || "−"}</td>`; const o = isOff(c, RR[d].x, d), a = absentOf(c, d), auto2 = !(c.id in RR[d].x.off) && !!a; return `<td><button class="tg${auto2 ? " auto" : ""}" data-off="${esc(c.id)}" data-d="${d}" aria-pressed="${o}" aria-label="${esc(c.name)} ${w}曜 ${c.pub ? "外出" : "来ない"}" ${can() ? "" : "disabled"}>${o ? (auto2 ? a : c.pub ? "外出" : "来ない") : "○"}</button></td>`; }).join("")}</tr>`).join("") : ""; }).join("")}</tbody></table></div>`;
  }
  function vSum() {
    const RR = W.map((_, d) => view(d));
    return `${scH()}<div class="w"><div class="row lead"><button class="main" data-act="copyW">一覧表をコピー</button><button data-act="copyD">${W[ui.day]}曜の連絡文をコピー</button></div>
 <table class="wt"><thead><tr><th>区画</th>${W.map((w, d) => `<th>${w}</th>`).join("")}</tr></thead><tbody>${shown().map((a) => `<tr class="g"><th colspan="6">${esc(a.name)}</th></tr>` + spotsIn(a).map((s) => `<tr><th>${esc(s.name)}${s.kei ? " 軽" : ""}</th>${RR.map((r) => { const c = r.by[s.id]; return c ? `<td class="f" style="--c:${col(c.work || c.dept)}">${esc(c.name)}</td>` : "<td></td>"; }).join("")}</tr>`).join("")).join("")}
 <tr><th>未定</th>${RR.map((r) => `<td class="wait">${r.wait.filter(mine).map((c) => esc(c.name)).join("<br>")}</td>`).join("")}</tr><tr><th>来ない 外出</th>${RR.map((r) => `<td>${[...r.out, ...r.off].filter(mine).map((c) => esc(c.name)).join("<br>")}</td>`).join("")}</tr></tbody></table>
 <p class="note lead">コピーした表は、そのままExcelに貼り付けられます。</p></div>`;
  }
  function vSet() {
    const C = conf(), all = cars().filter((c) => !c.nc), dis = can() ? "" : "disabled";
    return `<div class="w"><section class="s"><h2>車 ${all.length}台</h2><p class="note" style="margin:6px 0 10px"><b data-park-from>送迎表（${esc(R.from || "新体制版")}）とりんく・ぷれいす版の一覧から出しています。</b>公用車＝車両のタブの車（全部）、通勤車＝職員のタブで「車通勤」にチェックした人です（チェックがない人も、配置の画面で空いている区画を押すと選んで置けます）。名前・部署・軽／普通車も送迎表で変えます。<b>停める所</b>は、公用車は車両のタブの「朝の置き場」、職員は職員のタブの「車通勤」の下で選びます（いつもは「停:自部署」。嫁島に出勤してから公用車で移動する人は「停:嫁島」）。ここでは定位置（いつもの区画）を決めます。</p><p style="margin-bottom:10px"><button data-act="reread">🔄 送迎表の一覧を読み直す</button></p>
 <table class="carlist"><tbody>${all.map((c) => `<tr data-car-row="${esc(c.id)}"><td><span class="dot" style="--c:${col(c.work || c.dept)}"></span>${esc(c.name)}</td><td class="note">${c.work ? esc(dn(c.dept)) + "に停める（所属は" + esc(dn(c.work)) + "）" : esc(dn(c.dept))}${c.deptBy ? "（" + W.map((w, d) => (c.deptBy[d + 1] ? w + "曜は" + esc(dn(c.deptBy[d + 1])) : "")).filter(Boolean).join("・") + "）" : ""}・${c.pub ? "公用車" : "通勤車"}・${c.kei ? "軽" : "普通車"}</td><td><select data-home="${esc(c.id)}" aria-label="${esc(c.name)}の定位置" ${dis}><option value="">定位置なし（空いた所）</option>${C.spots.map((s) => { const o = all.find((x) => x.home === s.id && x.id !== c.id); return `<option value="${esc(s.id)}" ${s.id === c.home ? "selected" : ""}>${esc(sl(s))}${s.kei ? "（軽のみ）" : ""}${o ? "（" + esc(o.name) + "）" : ""}</option>`; }).join("")}</select></td></tr>`).join("") || '<tr><td class="note">まだ車がありません</td></tr>'}</tbody></table>
 ${can() ? '<p style="margin-top:10px"><button data-act="homesAuto">定位置のない車に、部署の空いた区画を定位置にする</button></p>' : ""}</section>
 <section class="s"><h2>部署</h2><div class="list">${C.depts.map((d) => `<div class="it"><span class="dot" style="--c:${col(d.id)}"></span><input data-dept="${esc(d.id)}" value="${esc(d.name)}" aria-label="部署名" ${dis}>${can() ? `<button data-deldept="${esc(d.id)}">削除</button>` : ""}</div>`).join("")}</div>${can() ? '<p style="margin-top:10px"><button data-act="addDept">部署を追加</button></p>' : ""}<p class="note" style="margin-top:6px">部署は送迎表の部署と同じ名前にすると、車がその部署に入ります（りんく・ぷれいす版の人は「放デイ」）。</p></section>
 <section class="s"><h2>駐車場 ${C.areas.length}か所・${C.spots.length}台分</h2>${can() ? `<p class="note" style="margin-bottom:8px">台数は＋−で増やせます。離れた場所に増えたときは、下のボタンで部署ごとに駐車場を足してください。</p><div class="row" style="margin-bottom:12px">${C.depts.map((d) => `<button data-act="addArea" data-dept="${esc(d.id)}">＋ ${esc(d.name)}に追加</button>`).join("")}</div>` : ""}<div class="areas">${C.areas.map((a) => { const S = spotsIn(a); return `<div class="ar"><div class="it"><input data-area="${esc(a.id)}" value="${esc(a.name)}" aria-label="駐車場名" ${dis}>${can() ? `<button data-delarea="${esc(a.id)}">削除</button>` : ""}</div>
 <label class="note">使う部署<select data-adept="${esc(a.id)}" ${dis}><option value="">どの部署でも</option>${C.depts.map((d) => `<option value="${esc(d.id)}" ${d.id === a.dept ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>
 <div class="row cnt">${can() ? `<button data-cnt="-1" data-a="${esc(a.id)}" aria-label="1台減らす" ${S.length ? "" : "disabled"}>−</button>` : ""}<b>${S.length}台</b>${can() ? `<button data-cnt="1" data-a="${esc(a.id)}" aria-label="1台増やす">＋</button>` : ""}<button data-open="${esc(a.id)}" aria-expanded="${ui.open === a.id}">区画の名前・公用・軽のみ</button></div>
 ${ui.open === a.id ? `<p class="note">「公用」の区画には自動で通勤車を、「軽のみ」の区画には自動で普通車を入れません。</p>` + S.map((s) => `<div class="it"><input data-spot="${esc(s.id)}" value="${esc(s.name)}" aria-label="区画名" ${dis}><label><input type="checkbox" data-pub="${esc(s.id)}" ${s.pub ? "checked" : ""} ${dis}>公用</label><label><input type="checkbox" data-kei="${esc(s.id)}" ${s.kei ? "checked" : ""} ${dis}>軽のみ</label></div>`).join("") : ""}</div>`; }).join("")}</div>${can() ? '<p style="margin-top:10px"><button data-act="addArea">どの部署でも使える駐車場を追加</button></p>' : ""}</section></div>`;
  }

  // 押している途中で画面を描き直すとタップが消えるので、離すまで待つ
  let pdown = false; const up = () => { if (pdown) { pdown = false; if (dirty) render(); } };
  document.addEventListener("pointerdown", () => (pdown = true), true);
  document.addEventListener("click", () => (pdown = false), true);
  document.addEventListener("pointercancel", up);
  document.addEventListener("pointerup", () => setTimeout(up, 60));
  function render() {
    const n = Object.keys(pend).length;
    $("pend").textContent = n ? (failed ? `未送信 ${n}件（自動で送り直します：${failed}）` : "保存中…") : "";
    if (!R) { $("sites").hidden = true; return; }
    if (drag || pdown) { dirty = true; return; }
    const a = document.activeElement;
    if (a && $("view").contains(a) && a.matches("input:not([type=checkbox])")) dirty = true;
    else { dirty = false; const sy = (document.querySelector("[data-side]") || {}).scrollTop || 0, mx = {}; document.querySelectorAll("[data-park-map]").forEach((m) => (mx[m.dataset.parkMap] = m.scrollLeft)); $("view").innerHTML = { lot: vLot, off: vOff, sum: vSum, set: vSet }[ui.tab](); document.querySelectorAll("[data-park-map]").forEach((m) => (m.scrollLeft = m.dataset.parkMap in mx ? mx[m.dataset.parkMap] : 1e4)); const sd = document.querySelector("[data-side]"); if (sd) sd.scrollTop = sy; fitH(); }
    const F = ui.tab !== "set"; $("sites").hidden = !F;
    if (F) { const x = $("sites").scrollLeft; $("sites").innerHTML = [{ id: "", name: "すべて" }, ...conf().depts].map((d) => `<button data-site="${esc(d.id)}" aria-pressed="${d.id === site()}">${esc(d.name)}</button>`).join(""); $("sites").scrollLeft = x; }
    $("ro").hidden = can(); $("undo").disabled = !undo.length || !can();
    for (const b of $("tabs").children) b.dataset.tab === ui.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
    const c = ui.tab === "lot" && sel && allCars().find((c) => c.id === sel); $("bar").hidden = !c;
    if (c) { const r = view(ui.day), s = r.at[c.id], cd = allCars(ui.day).find((x) => x.id === c.id), o = r.off.some((x) => x.id === c.id);
      $("barT").textContent = `${c.name}（${dn(cd.dept)}）の移動先をタップ`;
      $("barB").innerHTML = `${ui.sc === 3 && c.pub ? (o ? "" : `<button data-bar="off">出たままにする</button>${r.x.mv[c.id] ? '<button data-bar="wait">動かさない（元の場所）</button>' : ""}`) : c.nc ? "" : o ? '<button data-bar="on">来る曜日にする</button>' : `<button data-bar="off">${c.pub ? "外出" : "来ない曜日"}にする</button>`}${s ? '<button data-bar="all">月〜金ずっとここ</button>' + (ui.sc === 3 && c.pub ? "" : '<button data-bar="wait">場所から外す</button>') : ""}<button data-bar="x">やめる</button>`; }
  }

  const setConf = (f, what) => { const c = clone(conf()); if (f(c) === false) return; commit({ "park/conf": c }, true, what || "駐車場の設定"); };
  async function copy(t) { try { await navigator.clipboard.writeText(t); toast("コピーしました"); } catch (e) { toast("コピーできませんでした"); } }
  const nm = (a) => a.map((c) => c.name).join("、") || "なし";
  const act = {
    auto() { const r = auto(ui.day); if (r.n) commit({ [dp(ui.day)]: r.x }, true, "自動で配置"); toast(r.left ? `${r.n}台を配置。あと${r.left}台分の区画が足りません` : r.n ? `${r.n}台を配置しました` : "未定の車はありません"); },
    // 月〜金の①〜③をまとめて（2026-12-25 依頼者「自動配置みたいなボタンも」）。手で置いた車・動かした車はそのまま
    autoW() { const ch = {}, left = new Set(); let n = 0; W.forEach((w, d) => { let x = day(d), k = 0, l = 0; for (const sc of [1, 2, 3]) { const r = auto(d, sc, x); x = r.x; k += r.n; if (sc === 3) l = r.left; } if (k) ch[dp(d)] = x; n += k; if (l) left.add(w); });
      if (n) commit(ch, true, "月〜金の①〜③をまとめて自動で配置"); const l = left.size ? `。${[...left].join("・")}曜は③でまだ入らない車があります（⚠を見てください）` : ""; toast(n ? `月〜金の①〜③に、のべ${n}台を配置しました${l}` : "自動で入れる車はありません" + l); },
    home() { if (ui.sc === 3) { const x = day(ui.day); x.mv = {}; commit({ [dp(ui.day)]: x }, true, "③の移動をやり直す"); return toast("③を、②のままの形に戻しました（「元に戻す」で戻せます）"); } const n = cars(ui.day).filter((c) => c.nc).length, x = day(ui.day); x.at = {}; commit({ [dp(ui.day)]: x }, true, "定位置に戻す"); toast("定位置に戻しました" + (n ? `（選んで置いた職員${n}人は外れました。「元に戻す」で戻せます）` : "")); },
    // この曜日の場所を、ほかの曜日にも（公休などでこの曜日に来ない車は、その曜日の今の場所のまま。場所がかぶれば未定になる）
    toAll() { const r = resolve(ui.day), ch = {}; W.forEach((_, d) => { if (d === ui.day) return; const x = day(d), at = {}; for (const id in x.at) if (!r.by[x.at[id]]) at[id] = x.at[id]; for (const c of allCars(d)) if (c.nc && (!r.at[c.id] || absentOf(c, d))) continue; else if (r.at[c.id] && c.dept !== allCars(ui.day).find((o) => o.id === c.id).dept) { /* その曜日は別の部署の人は写さない */ if (c.id in x.at) at[c.id] = x.at[c.id]; } else if (r.at[c.id]) at[c.id] = r.at[c.id]; x.at = at; if (ui.sc === 3) { x.mv = {}; const o = new Set(allCars(d).filter((c) => !isOff(c, x, d)).map((c) => c.id)); for (const id in r.x.mv) if (o.has(id)) x.mv[id] = r.x.mv[id]; } ch[dp(d)] = x; }); commit(ch, true, W[ui.day] + "曜の配置を月〜金に写した"); toast(`${W[ui.day]}曜の配置を月〜金に写しました（「元に戻す」で戻せます）`); },
    copyW() { const RR = W.map((_, d) => view(d)); copy([["区画", ...W.map((w, d) => w)], ...shown().flatMap(spotsIn).map((s) => [sl(s), ...RR.map((r) => (r.by[s.id] || {}).name || "")]), ["未定", ...RR.map((r) => r.wait.filter(mine).map((c) => c.name).join("、"))], ["来ない・外出", ...RR.map((r) => r.off.filter(mine).map((c) => c.name).join("、"))]].map((r) => r.join("\t")).join("\n")); },
    copyD() { const r = view(ui.day), n = (id) => { const s = conf().spots.find((x) => x.id === id); return s ? sl(s) : "未定"; }; copy(`${W[ui.day]}曜の駐車場（${NO[ui.sc]}${SC[ui.sc]}）\n` + shown().map((a) => `【${a.name}】\n` + spotsIn(a).map((s) => `${s.name}：${(r.by[s.id] || {}).name || "空き"}`).join("\n")).join("\n") + `\n未定：${nm(r.wait.filter(mine))}\n来ない・外出：${nm([...r.out, ...r.off].filter(mine))}` + (r.moved.length ? "\n【公用車の移動】\n" + r.moved.filter(mine3).map((c) => { const m = r.x.mv[c.id]; return `${c.name}：${n(r.base.at[c.id])} → ${m.to === "out" ? "出たまま" : n(m.to)}${m.who ? "（" + m.who + "）" : ""}`; }).join("\n") : "")); },
    addDept() { setConf((c) => { c.depts.push({ id: uid(), name: "新しい部署" }); }, "部署を追加"); },
    // その部署の駐車場を足す（はじめは1台分。名前・台数はあとから直せる。2026-12-24 依頼者「後から各部署増やせるように」）
    async reread() { toast("送迎表の一覧を読み直しています…"); await load(true); toast("送迎表の一覧を読み直しました（" + R.cars.length + "台）"); },
    addArea(b) { const dp2 = (b && b.dataset.dept) || site() || null, id = uid(), nm2 = dp2 ? dn(dp2) + " 追加" + (conf().areas.filter((a) => a.dept === dp2 && a.name.indexOf(dn(dp2) + " 追加") === 0).length + 1) : "新しい駐車場"; setConf((c) => { c.areas.push({ id, name: nm2, dept: dp2 }); c.spots.push({ id: uid(), area: id, name: "1", pub: false, kei: false }); }, "駐車場を追加"); ui.tab = "set"; render(); const el = document.querySelector(`[data-area="${id}"]`); if (el) { el.scrollIntoView({ block: "center" }); el.focus(); el.select(); } toast("駐車場を追加しました。名前と台数（＋−）を直してください"); },
    homesAuto() { let n = 0; setConf((c) => { const used = new Set(Object.values(c.homes)); const list = cars().filter((x) => !x.home && !x.nc); [...list.filter((x) => x.pub), ...list.filter((x) => !x.pub)].forEach((x) => { const s = c.spots.find((s) => !used.has(s.id) && keiOk(x, s) && (x.pub || !s.pub) && (c.areas.find((a) => a.id === s.area) || {}).dept === x.dept); if (s) { used.add(s.id); c.homes[x.id] = s.id; n++; } }); if (!n) return false; }, "定位置をまとめて決める"); toast(n ? `${n}台の定位置を決めました` : "定位置を決められる車はありません"); },
  };

  let noClick = 0;
  const arm = (b, f) => { if (b.dataset.arm) return f(); b.dataset.arm = 1; b.dataset.o = b.textContent; b.textContent = "本当に消す"; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = b.dataset.o; } }, 3500); };
  $("view").addEventListener("click", (e) => {
    if (e.target.closest("[data-retry]")) return load();
    if (Date.now() < noClick || !R) return;
    const t = e.target, b = t.closest("button"), d = (b && b.dataset) || {};
    if (d.day) { ui.day = +d.day; sel = null; return render(); }
    if (d.sc) { ui.sc = +d.sc; store.set("pk:scene", d.sc); sel = null; return render(); }
    if (d.stf !== undefined) { ui.staff = b.getAttribute("aria-expanded") !== "true"; return render(); }
    if (d.act) return act[d.act](b);
    if (d.open) { ui.open = ui.open === d.open ? "" : d.open; return render(); }
    if (!can()) return;
    if (d.off) { const i = +d.d, x = day(i), c = cars().find((c) => c.id === d.off); x.off[c.id] = !isOff(c, x, i); if (!x.off[c.id]) delete x.at[c.id]; return commit({ [dp(i)]: tidy(x, i) }, true, `${c.name} ${W[i]}曜 ${x.off[c.id] ? "来ない" : "来る"}`); }
    if (d.deldept) { if (cars().some((c) => c.dept === d.deldept)) return toast("この部署の車があります。部署の名前を変えてください"); return arm(b, () => setConf((c) => { c.depts = c.depts.filter((x) => x.id !== d.deldept); c.areas.forEach((a) => { if (a.dept === d.deldept) a.dept = null; }); }, "部署を削除")); }
    if (d.delarea) { if (conf().areas.length < 2) return toast("駐車場は1か所以上必要です"); return arm(b, () => setConf((c) => { const gone = new Set(c.spots.filter((s) => s.area === d.delarea).map((s) => s.id)); c.areas = c.areas.filter((x) => x.id !== d.delarea); c.spots = c.spots.filter((s) => s.area !== d.delarea); for (const k in c.homes) if (gone.has(c.homes[k])) delete c.homes[k]; }, "駐車場を削除")); }
    if (d.cnt) return setConf((c) => { const S = c.spots.filter((s) => s.area === d.a); if (d.cnt === "1") c.spots.push({ id: uid(), area: d.a, name: String(Math.max(0, ...S.map((s) => parseInt(s.name, 10) || 0)) + 1), pub: false, kei: false }); else { const last = S[S.length - 1]; c.spots = c.spots.filter((s) => s !== last); for (const k in c.homes) if (last && c.homes[k] === last.id) delete c.homes[k]; } }, "区画の数");
    if (d.car && (!sel || sel === d.car)) { sel = sel ? null : d.car; return render(); }
    const p = t.closest("[data-drop]"); if (sel && p) drop(sel, p.dataset.drop); else if (p && p.matches(".slot.free")) pick(p.dataset.drop);
  });
  /* 空いた区画を押す → その曜日に出勤する職員（車通勤のチェックがない人も）と未定の車から選ぶ（2026-12-25 依頼者「その曜日出勤の職員の車を配置できるように」） */
  let picking = "";
  function pick(id) {
    const s = conf().spots.find((x) => x.id === id); if (!s) return;
    const r = view(ui.day), sc3 = ui.sc === 3, D = deptsBy(areaOf(s).dept), w = W[ui.day], pubs = sc3 ? cars(ui.day).filter((c) => c.pub && r.at[c.id] && !r.x.mv[c.id]).sort((a, b) => (goal(b) === areaOf(s).dept) - (goal(a) === areaOf(s).dept)) : [], oth = ui.sc === 1 ? [] : allCars(ui.day).filter((c) => c.nc && !(r.later || []).some((x) => x.id === c.id) && !r.at[c.id] && !r.wait.some((x) => x.id === c.id)), work = oth.filter((c) => !absentOf(c, ui.day)), off = [...r.off.filter((c) => !c.pub), ...oth.filter((c) => absentOf(c, ui.day))], set = Object.keys(r.by).map((k) => r.by[k]).filter((c) => !c.pub);
    picking = id;
    const btn = (c) => `<button data-pick-car="${esc(c.id)}" style="--c:${col(c.work || c.dept)}">${esc(c.name)}${c.pub ? "<small>公用車</small>" : ""}${c.kei ? "<small>軽</small>" : ""}</button>`;
    const grp = (t, l, c) => (l.length ? `<section${c ? ` style="--c:${c}"` : ""}><h3>${esc(t)}</h3><div class="pk">${l.map(btn).join("")}</div></section>` : "");
    $("pick").innerHTML = `<div class="pkb" role="dialog" aria-modal="true" aria-label="置く職員・車を選ぶ"><div class="pkh"><h2>${esc(sl(s))}（${w}曜）に置く人・車</h2><button data-pick-x aria-label="閉じる">×</button></div><div class="pks">${grp("ここへ移動する公用車", pubs.filter((c) => goal(c) === areaOf(s).dept), "#2c8a4b")}${grp("場所がまだ決まっていない車", r.wait)}${grp("ほかの公用車", pubs.filter((c) => goal(c) !== areaOf(s).dept), "#8a919c")}${[...D, null].map((d) => grp(d ? d.name + `（${w}曜に出勤）` : "部署なし", work.filter((c) => (d ? c.dept === d.id : !D.some((x) => x.id === c.dept))), d && col(d.id))).join("")}${!r.wait.length && !work.length && !pubs.length ? '<p class="note">選べる車・職員がいません</p>' : ""}${set.length ? `<p class="note">もう置いてある人：${esc(nm(set))}</p>` : ""}${off.length ? `<p class="note">${w}曜は公休・来ない人：${esc(nm(off))}</p>` : ""}</div></div>`;
    $("pick").hidden = false; $("pick").querySelector("[data-pick-x]").focus();
  }
  const pickX = () => { picking = ""; $("pick").hidden = true; $("pick").innerHTML = ""; };
  $("pick").addEventListener("click", (e) => { const b = e.target.closest("[data-pick-car]"), to = picking; if (b) { pickX(); if (view(ui.day).by[to]) return toast("この区画には、いま別の車が入りました"); return move(b.dataset.pickCar, to); } if (e.target === $("pick") || e.target.closest("[data-pick-x]")) pickX(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && picking) pickX(); });
  const drop = (id, to) => move(id, to === "wait" ? null : to);
  $("view").addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".slot")) { e.preventDefault(); e.target.click(); } });
  $("view").addEventListener("change", (e) => {
    if (!can()) return;
    const t = e.target, d = t.dataset, v = t.value.trim();
    if (d.home !== undefined) { const id = d.home; return setConf((c) => { for (const k in c.homes) if (v && c.homes[k] === v && k !== id) delete c.homes[k]; if (v) c.homes[id] = v; else delete c.homes[id]; }, "定位置"); }
    if (d.who) { const x = day(ui.day); if (!x.mv[d.who]) return; x.mv[d.who] = { ...x.mv[d.who], who: v }; if (!v) delete x.mv[d.who].who; return commit({ [dp(ui.day)]: x }, true, `③ ${d.who.slice(2)}に乗る人 ${v || "なし"}`); }
    if (d.pub) return setConf((c) => { c.spots.find((s) => s.id === d.pub).pub = t.checked; }, "区画の公用");
    if (d.kei) return setConf((c) => { c.spots.find((s) => s.id === d.kei).kei = t.checked; }, "区画の軽のみ");
    if (d.adept) return setConf((c) => { c.areas.find((a) => a.id === d.adept).dept = v || null; }, "駐車場の部署");
    if (!v) return;
    if (d.area) setConf((c) => { c.areas.find((x) => x.id === d.area).name = v; }, "駐車場の名前");
    if (d.dept) setConf((c) => { c.depts.find((x) => x.id === d.dept).name = v; }, "部署の名前");
    if (d.spot) setConf((c) => { c.spots.find((x) => x.id === d.spot).name = v; }, "区画の名前");
  });
  $("view").addEventListener("focusout", () => setTimeout(() => dirty && render(), 150));
  $("sites").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { ui.site = b.dataset.site; render(); } });
  $("tabs").addEventListener("click", (e) => { const t = e.target.dataset.tab; if (t) { ui.tab = t; sel = null; render(); scrollTo(0, 0); } });
  $("barB").addEventListener("click", (e) => {
    const a = e.target.dataset.bar; if (!a) return;
    if (a === "x") { sel = null; return render(); }
    if (a === "off") return move(sel, "off");
    if (a === "wait") return move(sel, null);
    if (a === "on") { const x = day(ui.day), c = cars().find((c) => c.id === sel); x.off[sel] = false; sel = null; return commit({ [dp(ui.day)]: tidy(x, ui.day) }, true, `${c ? c.name : ""} 来る`); }
    const to = view(ui.day).at[sel], ch = {}; let ng = ""; const me = allCars().find((c) => c.id === sel); W.forEach((_, d) => { const v = view(d), r = v.base; if (isOff(me, r.x, d) || v.at[sel] === to) return; if (ui.sc === 3) { if (put3(v, sel, to)) { ng += W[d]; return; } } else put(r, sel, to); ch[dp(d)] = tidy(r.x, d); }); sel = null; commit(ch, true, "月〜金ずっとここ"); toast(ng ? `${ng}曜は、ほかの車がいるので入れていません` : "来る曜日はすべてこの場所にしました");
  });
  $("undo").onclick = () => { const u = undo.pop(); if (u) { const ch = {}, bs = {}; for (const p in u) { ch[p] = u[p].before; bs[p] = u[p].after; } sel = null; commit(ch, false, "元に戻す", bs); toast("元に戻しました"); } };

  // ドラッグ：マウスは動かすと開始、指は長押しで開始（見るだけの人は動かせない）
  let pr = null;
  const begin = () => { if (!pr || !pr.el.isConnected) return; drag = pr; const g = drag.el.cloneNode(true), b = drag.el.getBoundingClientRect(); g.classList.add("ghost"); g.style.width = b.width + "px"; g.style.height = b.height + "px"; document.body.append(g); drag.g = g; try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} follow(pr.x, pr.y); };
  const follow = (x, y) => { drag.g.style.left = x + "px"; drag.g.style.top = y + "px"; const o = document.querySelector(".over"); if (o) o.classList.remove("over"); const el = document.elementFromPoint(x, y); drag.to = el && el.closest("[data-drop]"); if (drag.to) drag.to.classList.add("over"); };
  document.addEventListener("pointerdown", (e) => { const el = e.target.closest && e.target.closest("#view .car"); if (!el || e.button || pr || !can()) return; pr = { el, id: el.dataset.car, x: e.clientX, y: e.clientY, pid: e.pointerId, mouse: e.pointerType === "mouse" }; if (!pr.mouse) pr.t = setTimeout(begin, 280); });
  document.addEventListener("pointermove", (e) => { if (!pr || e.pointerId !== pr.pid) return; const far = Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 7;
    if (drag) { follow(e.clientX, e.clientY); if (e.clientY < 70) scrollBy(0, -10); else if (e.clientY > innerHeight - 70) scrollBy(0, 10); const mw = document.querySelector("[data-park-map]:hover") || (drag.to && drag.to.closest("[data-park-map]")); if (mw) { if (e.clientX < 40) mw.scrollLeft -= 14; else if (e.clientX > innerWidth - 40) mw.scrollLeft += 14; } }
    else if (far) { if (pr.mouse) { begin(); if (drag) follow(e.clientX, e.clientY); } else end(); } });
  const end = (ok) => { if (pr) clearTimeout(pr.t); const d = drag; drag = pr = null; if (!d) return; pdown = false; /* 離したらすぐ描く（クリックの待ちを入れない） */ d.g.remove(); const o = document.querySelector(".over"); if (o) o.classList.remove("over"); noClick = Date.now() + 300; if (ok && d.to) drop(d.id, d.to.dataset.drop); else render(); };
  document.addEventListener("pointerup", (e) => { if (pr && pr.pid === e.pointerId) end(true); });
  document.addEventListener("pointercancel", () => end(false));
  document.addEventListener("touchmove", (e) => { if (drag) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", (e) => { if (e.target.closest && e.target.closest(".car")) e.preventDefault(); });

  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => R && ui.tab === "lot" && render(), 200); });
  window.__parkDebug = { resolve: (d) => resolve(d), view: (d, sc) => view(d, sc), get: (p) => get(p), cars: (d) => cars(d) };
  H.ready.then(() => { load(); setTimeout(resendAll, 1500);
    setInterval(() => { if (R && !Object.keys(pend).length && !sel && !drag && document.visibilityState !== "hidden") load(true); }, 60000); });
})();
