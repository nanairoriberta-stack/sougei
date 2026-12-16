// 共通部品（変更しないでください）。画面側と同じコードをサーバーでも使います
/* カレンダー → 送迎表 の自動反映（純粋関数）
   カレンダーの予定に付いた「送迎表に反映」(sg) を、その日の送迎表に当てはめる。
   ・反映した内容は sheet.calApplied に記録し、予定の変更・削除で元に戻せるようにする
   ・作る便・予定のIDはカレンダーの予定IDから決まる（複数の端末が同時に反映しても重複しない）
   ・手で変えた箇所は、取り消し時に上書きしない */
(function (G) {
"use strict";
const toMinX = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const appTime = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "")); return m ? `${Number(m[1])}:${m[2]}` : ""; };
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TYPE_LABEL = { staff_off: "職員の休み・不在", staff_plan: "職員の予定", user_absent: "利用者の欠席", user_time: "送迎の変更", user_extra: "利用日外利用", help: "ヘルプ", hwork: "休日出勤", shift: "職員時間変更", help_cancel: "ヘルプキャンセル", liberta: "リベルタ利用" };
const HOLD_ID = "__hold__";                                  // 送迎表の「保留」欄（担当がまだ決まっていないヘルプ）

/* 送迎表に反映の指定（sg）が無い「その他」の予定も、送迎表のコマにする（sg の代わり）。
   利用者その他（uother）＝保留の欄（2026-11-10 依頼者「山崎 入浴」）。
   職員その他（sother）・その他予定（other）＝担当の職員の欄、担当がいなければ保留の欄（2026-11-10 依頼者「その他予定もコマで。利用者・職員のその他と同じように」）。
   シフト表から入った予定（ID sh…）・TimeTreeから写した予定（tt…）はコマにしない。担当がこの版の職員にいない・ほかの事業の予定（担当なし）は入れない */
function komaSg(master, ev) {
  if (!ev || ev.sg || ev.deleted || ev.biz === "mansion") return null;   // マンションの予定は送迎表に出さない
  const id = String(ev.id || "");
  // シフト表から入った予定（sh…）はコマにしない。TimeTreeから写した予定（tt…）も、写したままの「その他予定」はコマにしない（数が多い）。
  // 職員その他・利用者その他に直した予定はコマにする（2026-11-11 依頼者「小瀧 研修 出てない」＝写した予定を職員その他に直したものだった、と見て）
  // シフト表の予定（sh m|f 年月日 _…）・TimeTreeから写した予定（tt 年月日 _…）だけを形で見分ける（2026-11-24。以前は「sh」「tt」で始まるだけで外していた＝
  // ふつうの予定のID（ランダムな20文字）が偶然 sh・tt で始まると、送迎表にコマが出なかった。約4000件に1件）
  if (/^sh[mf]\d{8}_/.test(id) || (/^tt\d{8}_/.test(id) && ev.label === "other")) return null;
  if (ev.label === "uother") return (ev.users || []).length && !ev.noKoma ? { type: "staff_plan", staff: [], users: ev.users } : null;
  // いきいき（泊まり）：泊まる日（入る日〜帰る日の前の日）だけ、保留の欄の 18:00 にコマ。帰る日の朝はコマにしない（2026-11-27 依頼者「泊りの日は18:00〜のコマで送迎表に出るように。朝はコマつくらなくていい」）
  if (ev.label === "ikiiki") return (ev.users || []).length ? { type: "staff_plan", staff: [], users: ev.users, kAt: "18:00" } : null;
  if (ev.label !== "sother" && ev.label !== "other") return null;
  const names = new Set(((master && master.staff) || []).map((s) => s.name));
  const tanto = (ev.tanto || []).filter(Boolean);
  const edBiz = master && master.linkSeed2 ? "houkago" : "seikatsu", sameBiz = (ev.biz === "houkago" ? "houkago" : "seikatsu") === edBiz;
  if (tanto.length) {
    const hit = tanto.filter((n) => names.has(n));
    if (hit.length) return { type: "staff_plan", staff: hit, users: [] };
    // 担当がこの版の職員にいなくても、この版と同じ事業の予定なら保留の欄に出し、「反映中」に「送迎表に見つからない名前」と出す
    // （2026-11-11 依頼者「小瀧研修 出てない・検索でも引っかからない・保留の欄もない（現体制版）」＝担当がこの版の職員に見つからず、だまって入れていなかった）
    return sameBiz ? { type: "staff_plan", staff: tanto, users: [] } : null;
  }
  if (ev.label === "sother") return null;
  return sameBiz ? { type: "staff_plan", staff: [], users: [] } : null;
}

/* カレンダーのメモ（2026-11-10 依頼者「カレンダーのメモの部分は送迎表に出るように」）：コマの（ ）書きに付ける。改行は空白に、長いものは60字で切る */
const memoOf = (ev) => { const t = String((ev && ev.memo) || "").replace(/\s+/g, " ").trim(); return t.length > 60 ? t.slice(0, 60) + "…" : t; };
const withMemo = (note, memo) => [note, memo].filter(Boolean).join("・");

const CROSS_BIZ_TYPES = { staff_off: 1, hwork: 1, shift: 1 };
function specsFor(master, events, date) {
  const staffBy = new Map((master.staff || []).map((s) => [s.name, s]));
  const userBy = new Map((master.users || []).map((u) => [u.name, u]));
  const out = [];
  for (const ev of events || []) {
    // 利用者その他（uother）で時間が入っているものは、送迎表の保留の欄にコマとして出す（2026-11-10 依頼者「山崎 入浴」がコマに出ない）。終日のものは特記事項だけ
    // 終日の予定も 8:30 にコマ（2026-11-10 依頼者「基本終日予定もコマが出るように。時間は8:30」）。要らないコマは送迎表で「コマだけ消す」
    const sg0 = ev && ev.biz !== "mansion" && (ev.sg || komaSg(master, ev));   // マンションの予定は送迎表に出さない
    if (!ev || ev.deleted || !sg0 || !sg0.type) continue;
    if (!(ev.date <= date && ev.endDate >= date)) continue;
    // 宿直（休日出勤の泊まり）：送迎表は泊まる日（出勤した日）だけ。翌日には出さない（2026-11-27 依頼者「職員の休日出勤に宿直のチェックボタン。泊まる日の送迎表には表示するけど翌日には表示しない」）
    if (sg0.type === "hwork" && sg0.shuku && date !== ev.date) continue;
    // ほかの事業の予定は入れない（2026-11-25 依頼者「生活介護のカレンダーの予定がりんくぷれいす版にも表示されている」＝名前が同じ職員（白戸・小瀧など両方にいる人）で入っていた）。
    // ただし職員の休み・休日出勤・時間変更はその人の出勤のことなので、両方にいる職員なら両方の送迎表に入れる（CROSS_BIZ_TYPES）
    if ((ev.biz === "houkago" ? "houkago" : "seikatsu") !== (master && master.linkSeed2 ? "houkago" : "seikatsu") && !CROSS_BIZ_TYPES[sg0.type]) continue;
    const whole = !!ev.allDay || (ev.date < date && ev.endDate > date);
    const from = whole ? "" : appTime(ev.date === date ? ev.start : "0:00");
    const to = whole ? "" : (ev.endDate === date ? appTime(ev.end) : "24:00");
    const staff = (sg0.staff || []).map((n) => staffBy.get(n)).filter(Boolean);
    const users = (sg0.users || []).map((n) => userBy.get(n)).filter(Boolean);
    const missingStaff = (sg0.staff || []).filter((n) => !staffBy.has(n)), missingUsers = (sg0.users || []).filter((n) => !userBy.has(n));
    const missing = [...missingStaff, ...missingUsers];
    const half = sg0.type === "staff_off" && (sg0.half === "am" || sg0.half === "pm") ? sg0.half : "";
    // ヘルプは、この版の職員も利用者（行き先）もいなければ、この版の送迎表には入れない（ほかの事業所の予定）
    // 2026-11-09 依頼者「カレンダーに入れた『園山 ヘルプ』が送迎表に出ていない」：名前がこの版の利用者に見つからないと、だまって入れていなかった。
    // この版と同じ事業の予定なら、名前のまま保留の欄に入れて「送迎表に見つからない名前」に出す（消えない・気づける）。ほかの事業の予定は今までどおり入れない
    const edBiz = master && master.linkSeed2 ? "houkago" : "seikatsu";
    if (sg0.type === "help" && !users.length && !staff.length && (!missingUsers.length || (ev.biz === "houkago" ? "houkago" : "seikatsu") !== edBiz)) continue;
    const dept = (sg0.type === "hwork" || sg0.type === "shift") && sg0.dept ? (master.departments || []).find((d) => d.name === sg0.dept) : null;
    if ((sg0.type === "hwork" || sg0.type === "shift") && sg0.dept && !dept) { missing.push(sg0.dept); missingStaff.push(sg0.dept); }
    // 職員・利用者の「その他」から作るコマは「名前 内容」（題名に名前が無い以前の予定でも。2026-11-10 依頼者「利用者が消えてただのその他予定で表示」）
    const nm0 = !ev.sg && ev.label === "uother" ? (ev.users || [])[0] : !ev.sg && ev.label === "sother" ? (ev.tanto || [])[0] : "", t0 = String(ev.title || "").trim();
    const title0 = nm0 && !(t0 === nm0 || t0.startsWith(nm0 + " ") || t0.startsWith(nm0 + "　") || t0.startsWith(nm0)) ? `${nm0} ${t0 || "その他"}` : (t0 || (nm0 ? `${nm0} その他` : ""));
    // いきいきのコマは「中村 いきいき」だけ（日付・時刻は送迎表には出さない。2026-11-27 依頼者「いきいきサービスに日付と時間は送迎表の中には表示しないように」）
    // 移動支援は「ヘルプ（移動支援）森」（2026-12-16 依頼者。以前の題名「移動支援（森）」も直して出す）
    const titleK = ev.label === "ikiiki" ? `${(ev.users || [])[0] || ""} いきいき`.trim() : ev.label === "idou" ? String(title0).replace(/^移動支援（(.*)）(.*)$/, "ヘルプ（移動支援）$1$2") : title0;
    out.push({ id: ev.id, rev: ev.rev, type: sg0.type, koma: !ev.sg, ik: ev.label === "ikiiki", idou: ev.label === "idou", title: ev.tbd && titleK ? `${titleK}（時間未定）` : titleK, whole: half ? true : whole, from, to, staff, users, half, wd: wdOf(date), biz: ev.biz === "houkago" ? "houkago" : "seikatsu", missingStaff,
      meet: appTime(sg0.meet), send: appTime(sg0.send), noMeet: sg0.noMeet || "", noSend: sg0.noSend || "", missing,
      reason: sg0.reason || "", note: sg0.note || "", deptId: dept ? dept.id : "",
      goMeet: !!sg0.goMeet, goSend: !!sg0.goSend, meetTbd: !!sg0.meetTbd, sendTbd: !!sg0.sendTbd, wstart: appTime(sg0.wstart), wend: appTime(sg0.wend), meetPlace: sg0.meetPlace || "", sendPlace: sg0.sendPlace || "", noRide: !!sg0.noRide, libOnly: !!sg0.libOnly, afrom: appTime(sg0.afrom), ato: appTime(sg0.ato), noAway: !!sg0.noAway, shuku: !!sg0.shuku, tbd: !!sg0.tbd, kAt: appTime(sg0.kAt), at: appTime(sg0.at), ats: (sg0.ats || []).map(appTime).filter(Boolean),
      evTbd: !!ev.tbd, memo: memoOf(ev), missUsers: missingUsers, lib: sg0.lib || "off", libParts: sg0.type === "liberta" ? libParts(ev, date) : null });
  }
  return out;
}

const wdOf = (date) => { const [y, m, d] = String(date).split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
const fmt = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
/* その日の勤務時間（曜日別の勤務 → 基本）の真ん中から off 分ずらした時刻。真ん中は15分単位に切り下げ
   半休は昼休みの分をはさむ：8:30〜17:30 の人は AM休＝13:30から・PM休＝12:30まで（真ん中13:00の±30分） */
function midOf(s, wd, off) {
  const sh = (s.shiftByDay || {})[wd] || {};
  const st = toMinX(sh.start || s.start || "8:30"), en = toMinX(sh.end || s.end || "17:30");
  if (st == null || en == null || en === st) return null;
  const end = en < st ? en + 1440 : en;                     // 夜勤（22:00〜6:00など日をまたぐ勤務）
  return fmt(((Math.floor((st + end) / 2 / 15) * 15) + (off || 0) + 1440) % 1440);
}

function blocksOf(spec) {
  if (spec.type === "help") {                              // ヘルプ：開始時刻に【ヘルプ（利用者）】。職員が無ければ保留欄（担当者が送迎表で割り当てる）。長さは送迎表の決まり（既定1時間）
    if (!spec.from && !spec.evTbd) return [];
    const who = spec.staff.length ? spec.staff.map((s) => s.id) : [HOLD_ID];
    const names = spec.users.map((u) => u.name).concat(spec.users.length ? [] : (spec.missUsers || [])).join("・");
    const note = withMemo(names && spec.note && spec.note !== names ? spec.note : "", spec.memo);   // 家以外の行き先・メモは（ ）書きで出る
    // ヘルプの時間（カレンダーで30分・1時間などを選ぶ＝開始〜終了。2026-10-30〜）。選んでいない古い予定は送迎表の決まり（既定1時間）
    const f0 = toMinX(spec.from), t0 = toMinX(spec.to), dur = f0 != null && t0 != null && t0 > f0 ? t0 - f0 : 0;
    // 時間未定のヘルプは 8:30 に「時間未定」のコマ（特記事項に時刻を出さない wholeDay。2026-12-15）
    return who.map((sid) => Object.assign({ id: `cal_${spec.id}_${sid}`, kind: "help", time: spec.from || "8:30", staffId: sid,
      label: (names || spec.note) + (spec.evTbd ? "（時間未定）" : ""), vehicleId: "", userIds: spec.users.map((u) => u.id), calId: spec.id }, note ? { note } : {}, dur > 0 ? { durMin: dur } : {}, spec.from ? {} : { wholeDay: true }));
  }
  if (spec.type !== "staff_off" && spec.type !== "staff_plan") return [];
  if (spec.type === "staff_off" && (spec.whole || spec.half)) return [];
  // モニタリング・支援会議などで対応者が決まっていない（利用者だけ）：保留の欄に1つ（2026-11-05 依頼者「職員は誰が入るかわからないので保留に」）。担当は送迎表で決める（同じIDなので職員の欄へ動かしても残る）
  if (spec.type === "staff_plan" && !spec.staff.length) {
    if (!spec.users.length && !spec.koma) return [];
    const from = spec.kAt || (spec.whole ? "8:30" : spec.from);   // 終日は 8:30（2026-11-10 依頼者）。いきいきは 18:00（kAt）
    const dur = spec.whole || spec.kAt ? 60 : Math.max(15, (toMinX(spec.to) ?? toMinX(from) + 60) - toMinX(from));
    return [Object.assign({ id: `cal_${spec.id}_hold`, kind: "block", time: from, durMin: dur, staffId: HOLD_ID, label: spec.title, userIds: spec.users.map((u) => u.id), calId: spec.id }, spec.whole && !spec.kAt ? { wholeDay: true } : {}, spec.memo ? { note: spec.memo } : {})];
  }
  return spec.staff.map((s) => {
    // その他の予定から作るコマ（koma）の終日は 8:30 から1時間（利用者その他と同じ。勤務時間いっぱいのコマにしない）
    const from = spec.whole ? (spec.koma || spec.evTbd ? "8:30" : (s.start || "8:30")) : spec.from;
    const to = spec.whole ? (spec.koma || spec.evTbd ? "9:30" : (s.end || "17:30")) : spec.to;
    const dur = Math.max(15, (toMinX(to) ?? toMinX(from) + 60) - toMinX(from));
    return Object.assign({ id: `cal_${spec.id}_${s.id}`, kind: "block", time: from, durMin: dur, staffId: s.id,
      label: spec.type === "staff_off" ? `不在（${spec.title}）` : spec.title, calId: spec.id }, spec.whole ? { wholeDay: true } : {}, spec.memo && spec.type !== "staff_off" ? { note: spec.memo } : {});
  });
}

const isObj = (x) => x != null && typeof x === "object" && !Array.isArray(x);
/* 反映で変えた項目（off / start / end / meet / send） */
const appliedKeys = (prev, mine) => Object.keys(mine || {}).filter((k) => !isObj(prev) || !same(prev[k], mine[k]));
/* 同じ人・同じ欄に、カレンダーの予定が2つ重なっているとき（2026-11-25 依頼者「利用者の休みを1/1〜1/3と入れてキャンセルで消しても、送迎表で休みのまま」）：
   あとから当てた予定の「前の値」が、先の予定が入れた値（休み）になっていて、先の予定を消したあとでもう1つを消すと「前の値＝休み」に戻して休みが残っていた。
   → 前の値は、ほかの予定が入れた値ではなく、その下の値（カレンダーの予定が無いときの値）にする（basePrev）。
     以前に入ってしまった分も、予定を消すときに、重なっているほかの予定の「前の値」を消した予定の「前の値」に付け替える（revert の relink） */
function basePrev(next, field, id, cur) {
  let prev = cur;
  for (const r of Object.values(next.calApplied || {})) {
    const e = r && r[field] && r[field][id]; if (!e) continue;
    if (isObj(prev) && isObj(e.mine)) {
      const out = Object.assign({}, prev);
      for (const k of appliedKeys(e.prev, e.mine)) if (same(out[k], e.mine[k])) { if (isObj(e.prev) && e.prev[k] !== undefined) out[k] = clone(e.prev[k]); else delete out[k]; }
      prev = Object.keys(out).length ? out : null;
    } else if (same(prev, e.mine)) prev = e.prev == null ? null : clone(e.prev);
  }
  return prev;
}
function revert(next, rec, selfId) {
  const relink = (field, id, prev, mine) => {
    for (const [rid, r] of Object.entries(next.calApplied || {})) {
      if (r === rec || rid === selfId) continue;
      const e = r && r[field] && r[field][id]; if (!e) continue;
      if (isObj(e.prev) && isObj(mine)) {
        const out = Object.assign({}, e.prev);
        for (const k of appliedKeys(prev, mine)) if (same(out[k], mine[k])) { if (isObj(prev) && prev[k] !== undefined) out[k] = clone(prev[k]); else delete out[k]; }
        e.prev = Object.keys(out).length ? out : null;
      } else if (e.prev != null && same(e.prev, mine)) e.prev = prev == null ? null : clone(prev);
    }
  };
  const set0 = (field, id, prev, mine) => { relink(field, id, prev, mine); set(field, id, prev, mine); };
  const set = (field, id, prev, mine) => {
    const map = next[field] || (next[field] = {});
    const cur = map[id];
    if (isObj(cur) && isObj(mine)) {                        // 項目ごとに戻す。手で変えた項目には触らない
      const out = Object.assign({}, cur);
      for (const k of appliedKeys(prev, mine)) if (same(out[k], mine[k])) { if (isObj(prev) && prev[k] !== undefined) out[k] = prev[k]; else delete out[k]; }
      if (Object.keys(out).length) map[id] = out; else delete map[id];
      return;
    }
    if (!same(cur, mine)) return;                           // 手で変えていたら触らない
    if (prev == null) delete map[id]; else map[id] = prev;
  };
  for (const [sid, r] of Object.entries(rec.staffOv || {})) set0("staffOv", sid, r.prev, r.mine);
  for (const [uid, r] of Object.entries(rec.userAbsent || {})) set0("userAbsent", uid, r.prev, r.mine);
  for (const [uid, r] of Object.entries(rec.userTime || {})) set0("userTime", uid, r.prev, r.mine);
  for (const [uid, r] of Object.entries(rec.noRide || {})) set0("noRide", uid, r.prev, r.mine);
  for (const [uid, r] of Object.entries(rec.userExtra || {})) set0("userExtra", uid, r.prev, r.mine);
  for (const f of ["libertaOff", "libertaOn"]) for (const [uid, r] of Object.entries(rec[f] || {})) set0(f, uid, r.prev, r.mine);
  // 迎え先・送り先：反映した値のままの便だけ元に戻す（手で別の行き先に変えていたら触らない）
  for (const [key, e] of Object.entries(rec.places || {})) {
    const [k, uid] = key.split(":");
    for (const r of next.runs || []) {
      if (r.kind !== k || !r.places || r.places[uid] !== e.mine) continue;
      const pl = Object.assign({}, r.places);
      if (r.id === e.run && e.prev != null) pl[uid] = e.prev; else delete pl[uid];
      if (Object.keys(pl).length) r.places = pl; else delete r.places;
    }
  }
  // 迎え・送りの便から外した人：その種類の便にまだだれも乗せていなければ、元の便の元の位置に戻す（手で別の便に乗せていたら触らない）
  for (const e of rec.pulled || []) {
    if (runOf(next, e.k, e.uid)) continue;
    const r = (next.runs || []).find((x) => x.id === e.run && x.kind === e.k);
    if (!r) continue;
    const ids = (r.userIds || []).slice(); ids.splice(Math.min(e.idx, ids.length), 0, e.uid); r.userIds = ids;
  }
  // 保留へ移した便・予定：まだ保留のままなら元の担当に戻す（手で誰かに割り当てていたら触らない）
  for (const h of rec.held || []) {
    const it = (next[h.t] || []).find((x) => x.id === h.id);
    if (it && it.staffId === HOLD_ID) it.staffId = h.staff;
  }
  const ids = new Set(rec.blocks || []);
  if (ids.size) next.blocks = (next.blocks || []).filter((b) => !ids.has(b.id));
  // ヘルプキャンセルで消したヘルプを戻す（同じ名前・時刻のヘルプがもうあれば二重にしない）
  if ((rec.cancelled || []).length) {
    const have = new Set((next.blocks || []).map((b) => b.id)), haveK = new Set((next.blocks || []).map(hcKey));
    const back = rec.cancelled.filter((b) => !have.has(b.id) && !haveK.has(hcKey(b)));
    if (back.length) next.blocks = (next.blocks || []).concat(back.map(clone));
  }
}

/* ヘルプキャンセル（2026-11-07 依頼者「常設ヘルプのキャンセルもカレンダーから」）：その日のその利用者のヘルプ（週間パターンから入ったものなど。カレンダーのヘルプ cal_・りんく依頼 lk_ は除く）を消す。
   時刻を選んだときはその時刻のヘルプだけ。名前は「中村ヘルプ」「井上入浴」「黒田入浴（ヘルプ）」のように名前のすぐ後に区切りがあるものだけ（森 と 森井 を混ぜない）。
   消したコマは記録して、予定を消したら元に戻す。パターン読込などでまた入ったら、また消す（heal） */
const HC_SEP = /^(ヘルプ|入浴|家事|通院|トイレ|対応|付き?添い?|受診|[（(・･\s　]|$)/;
function helpCancelHits(sheet, spec) {
  // 時刻はいくつか選べる（ats。2026-11-27 依頼者「1日に2回ヘルプがある人のヘルプキャンセルをまとめて」）。何も選んでいなければその日のこの人のヘルプ全部
  const names = spec.users.map((u) => u.name).filter(Boolean), ats = new Set([...(spec.ats || []), spec.at].map(toMinX).filter((x) => x != null));
  return (sheet.blocks || []).filter((b) => {
    if (!b || b.kind !== "help" || /^(cal_|lk_)/.test(String(b.id || ""))) return false;
    if (ats.size && !ats.has(toMinX(b.time))) return false;
    return names.some((n) => helpOfUser(b.label, n));
  });
}
// ヘルプの名前がその利用者のものか（「中村ヘルプ」「中村入浴」「中村（通院）」。森と森井は混ぜない）
function helpOfUser(label, name) { const lb = String(label || "").trim(); return !!name && lb.startsWith(name) && HC_SEP.test(lb.slice(name.length)); }
const hcKey = (b) => `${String(b.label || "").trim()}@${toMinX(b.time)}`;
/* リベルタ（ﾏﾝｼｮﾝ）の泊まり：その日に当たるのは朝（迎え）・夜（送り）のどちらか（2026-11-07 依頼者「〇日の夜から〜〇日の朝がいない」）。
   開始日は「朝から」なら朝・夜、「夜から」なら夜だけ。終了日は「夜まで」なら朝・夜、「朝まで」なら朝だけ。間の日は朝・夜 */
function libParts(ev, date) {
  const s = ev.sg || {}, first = date === ev.date, last = date === ev.endDate;
  const am = !(first && s.lfrom === "pm"), pm = !(last && s.lto === "am");
  return { am: am || (first && last && s.lfrom === "am" && s.lto === "am"), pm: pm && !(first && last && s.lto === "am") };
}
/* 迎え・送りの便からその人を外す（同じ種類の便のすべてから）。外した便・位置を返す */
function pullRider(sheet, k, uid) {
  const out = [];
  for (const r of sheet.runs || []) {
    if (r.kind !== k || !(r.userIds || []).includes(uid)) continue;
    const idx = r.userIds.indexOf(uid);
    r.userIds = r.userIds.filter((x) => x !== uid);
    out.push({ k, uid, run: r.id, idx });
  }
  return out;
}
/* いつもの送迎なし（送迎表の noRideDefaults と同じ決め方）：利用者のタブの迎え先・送り先が「家族…・母…・父…」ならそれ、空欄なら以前からの基本の送迎なし（曜日指定つき） */
function familyDefaults(u, wd) {
  const e = {};
  for (const k of ["meet", "send"]) {
    const v = String((k === "send" ? u.sendPlace : u.meetPlace) || "").trim();
    if (v) { if (/^(家族|母|父)/.test(v)) e[k] = v; continue; }
    const d = u.noRideDefault;
    if (d && d[k] && (!d[k + "Days"] || wd == null || d[k + "Days"].includes(wd))) e[k] = d[k];
  }
  return e;
}
function applySpec(next, spec, keepStaff) {
  const rec = { rev: spec.rev, title: spec.title, type: spec.type, staffOv: {}, userAbsent: {}, userTime: {}, noRide: {}, userExtra: {}, libertaOff: {}, libertaOn: {}, blocks: [] };
  const put = (field, id, val) => {
    const map = next[field] || (next[field] = {});
    const prev = basePrev(next, field, id, map[id] === undefined ? null : clone(map[id]));
    map[id] = val; rec[field][id] = { prev, mine: clone(val) };
  };
  if (spec.type === "staff_off" && spec.half) spec.staff.forEach((s) => {
    const mid = midOf(s, spec.wd, spec.half === "am" ? 30 : -30); if (!mid) return;
    // AM休 = 勤務時間の半分＋30分から出勤 / PM休 = 勤務時間の半分−30分で退勤（送迎表の遅刻・早退と同じ扱い）
    put("staffOv", s.id, Object.assign({}, (next.staffOv || {})[s.id] || {}, spec.half === "am" ? { start: mid } : { end: mid }));
  });
  else if (spec.type === "staff_off" && spec.whole) spec.staff.forEach((s) => put("staffOv", s.id, Object.assign({}, (next.staffOv || {})[s.id] || {}, { off: true })));
  // 休日出勤：固定休の日でも出勤に。時間指定ならその時間、部署を選んだらその日の部署
  if (spec.type === "hwork") spec.staff.forEach((s) => put("staffOv", s.id, Object.assign({}, (next.staffOv || {})[s.id] || {}, { workToday: true },
    spec.whole ? {} : { start: spec.from, end: spec.to === "24:00" ? "23:59" : spec.to }, spec.deptId ? { deptId: spec.deptId } : {},
    spec.afrom && spec.ato ? { awayFrom: spec.afrom, awayTo: spec.ato } : {}, spec.noAway ? { noAway: true } : {}, spec.libOnly ? { libOnly: true } : {})));   // 休日出勤の中抜け（2026-11-10 依頼者）
  // 勤務時間変更：その日の出勤・退勤の時刻（送迎表の遅刻・早退・早出・残業と同じ欄）。部署を選んだらその日の部署
  if (spec.type === "shift") spec.staff.forEach((s) => {
    const patch = Object.assign({}, spec.wstart ? { start: spec.wstart } : {}, spec.wend ? { end: spec.wend } : {}, spec.deptId ? { deptId: spec.deptId } : {}, spec.noRide ? { noRide: true } : {}, spec.libOnly ? { libOnly: true } : {},   // その日はﾘﾍﾞﾙﾀのみ（送迎表の出勤の時刻のマスに「ﾘﾍﾞﾙﾀのみ」・下の部署の職員の欄に出さない。2026-11-23 依頼者）
      spec.tbd ? { lateTbd: spec.note || "用事" } : {},   // 出勤時刻未定（用事が済み次第出勤。2026-11-16）：送迎表の職員の欄・出力前の確認に出す
      spec.afrom && spec.ato ? { awayFrom: spec.afrom, awayTo: spec.ato } : {}, spec.noAway ? { noAway: true } : {});   // 中抜け（その日の不在の時間）
    if (Object.keys(patch).length) put("staffOv", s.id, Object.assign({}, (next.staffOv || {})[s.id] || {}, patch));
  });
  // 休み・半休・不在・勤務時間変更で、勤務していない時間にかかるその職員の便・予定（ヘルプなど）は保留へ移す。
  // 移したものは記録し、予定を消したら（まだ保留のままなら）元の担当に戻す。反映した時だけ動かす（その後に手で戻したものは触らない）
  if (spec.type === "staff_off" || spec.type === "shift" || (spec.type === "hwork" && spec.libOnly)) spec.staff.forEach((s) => {   // ﾘﾍﾞﾙﾀのみ＝ﾏﾝｼｮﾝ（送迎なし）の休日出勤も便は保留へ
    for (const [t2, it] of offItems(next, spec, s)) { it.staffId = HOLD_ID; (rec.held = rec.held || []).push({ t: t2, id: it.id, staff: s.id }); }
  });
  if (spec.type === "help_cancel") {
    const hits = helpCancelHits(next, spec);
    if (hits.length) { const ids = new Set(hits.map((b) => b.id)); rec.cancelled = hits.map(clone); next.blocks = (next.blocks || []).filter((b) => !ids.has(b.id)); }
  }
  // 欠席：その日の迎え・送りの便からも外す（2026-11-11 依頼者「欠席者含むになっていじれない。パターンから読み込みしたときも消えるように」）。予定を消すと元の便に戻る
  if (spec.type === "user_absent") spec.users.forEach((u) => { put("userAbsent", u.id, true); for (const k of ["meet", "send"]) for (const e of pullRider(next, k, u.id)) (rec.pulled = rec.pulled || []).push(e); });
  // リベルタ：なし＝libertaOff、あり＝libertaOn に、その日の朝(am)・夜(pm)（送迎表の「リベルタ泊の調整」と同じ欄）
  if (spec.type === "liberta" && spec.libParts) spec.users.forEach((u) => {
    const f = spec.lib === "on" ? "libertaOn" : "libertaOff", p = spec.libParts, add = Object.assign({}, p.am ? { am: true } : {}, p.pm ? { pm: true } : {});
    if (Object.keys(add).length) put(f, u.id, Object.assign({}, (next[f] || {})[u.id] || {}, add));
  });
  // 利用日外利用：その日だけ利用日にする（送迎表の「今日だけ利用」）。迎え・送りが未割当として出るので担当者が気づける
  if (spec.type === "user_extra") spec.users.forEach((u) => put("userExtra", u.id, true));
  if (spec.type === "user_time" || spec.type === "user_extra") spec.users.forEach((u) => {
    if (spec.meet || spec.send) put("userTime", u.id, Object.assign({}, (next.userTime || {})[u.id] || {}, spec.meet ? { meet: spec.meet } : {}, spec.send ? { send: spec.send } : {}));
    // いつもは家族送り・家族迎え（送迎なし）の人を、この日はこちらから迎える／送る（2026-11-11 依頼者「馬場・猪原など」）：
    // 送迎表の送迎なしの欄にその日の値を入れて、いつもの送迎なしを止める（迎え・送りを ""＝この日は送迎する）。迎え・送りの未割当に出て、担当は送迎表で決める。予定を消すといつもどおり
    if (spec.type === "user_time" && (spec.goMeet || spec.goSend)) {
      const cur = Object.assign({}, familyDefaults(u, spec.wd), (next.noRide || {})[u.id] || {});
      if (spec.goMeet) cur.meet = ""; if (spec.goSend) cur.send = "";
      put("noRide", u.id, cur);
    }
    if (spec.noMeet || spec.noSend) put("noRide", u.id, Object.assign({}, (next.noRide || {})[u.id] || {}, spec.noMeet ? { meet: spec.noMeet } : {}, spec.noSend ? { send: spec.noSend } : {}));
    // 迎えなし（受診後来所・家族送りなど）／送りなしにしたら、その日の迎え／送りの便からその人を外す（2026-11-10 依頼者「受診後来所を選んだら迎えの欄から自動で消えるように」）。
    // 外した便と位置を覚えておき、予定を消したら元の便に戻す
    for (const [k, on] of [["meet", spec.noMeet], ["send", spec.noSend]]) if (on) for (const e of pullRider(next, k, u.id)) (rec.pulled = rec.pulled || []).push(e);
  });
  // 迎え先・送り先：その日その人が乗る迎え／送りの便に「その日だけの行き先」を入れる。まだ便に入っていなければ、入ったときに入れる（healPlaces）
  if (spec.type === "user_time" || spec.type === "user_extra") for (const [k, place] of [["meet", spec.meetPlace], ["send", spec.sendPlace]]) {
    if (!place) continue;
    rec.places = rec.places || {};
    spec.users.forEach((u) => {
      const r = runOf(next, k, u.id);
      if (!r) { rec.places[`${k}:${u.id}`] = { run: null, prev: null, mine: place }; return; }
      const prev = r.places && r.places[u.id] !== undefined ? r.places[u.id] : null;
      r.places = Object.assign({}, r.places, { [u.id]: place });
      rec.places[`${k}:${u.id}`] = { run: r.id, prev, mine: place };
    });
  }
  const bl = blocksOf(spec);
  // 保留に入れたコマ（ヘルプ・対応者の決まっていないモニタリングなど）を送迎表で職員の欄へ動かしていたら、予定を直しても担当はそのまま
  bl.forEach((x) => { if (x.staffId !== HOLD_ID) return; const old = (next.blocks || []).find((b) => b.id === x.id), k = (old && old.staffId !== HOLD_ID && old.staffId) || (keepStaff || {})[x.id]; if (k) x.staffId = k; });
  bl.forEach((x) => { const old = (next.blocks || []).find((b) => b.id === x.id); if ((old && old.noteOnly) || (keepStaff || {})["note:" + x.id]) x.noteOnly = true; });
  next.blocks = (next.blocks || []).filter((b) => !bl.some((x) => x.id === b.id)).concat(bl);
  rec.blocks = bl.map((b) => b.id);
  return rec;
}

/* 反映済みなのに、パターン読込・Excel取込などで消えてしまった項目を入れ直す。
   手で別の値に変えた項目（休み→出勤など）はそのまま */
/* 休み・半休・不在・勤務時間変更の職員の、勤務していない時間にかかる便・予定（カレンダーから入れた「不在」「予定」は除く） */
function offItems(sheet, spec, s) {
  const ov = (sheet.staffOv || {})[s.id] || {};
  const st = toMinX(spec.type === "shift" ? spec.wstart : spec.half === "am" ? ov.start : ""), en = toMinX(spec.type === "shift" ? spec.wend : spec.half === "pm" ? ov.end : "");
  const f = toMinX(spec.from), t = toMinX(spec.to === "24:00" ? "23:59" : spec.to);
  const off = (t0, dur) => t0 == null ? false
    : spec.type === "staff_off" && spec.whole && !spec.half ? true
    : spec.type === "staff_off" && !spec.whole ? (f != null && t != null && t0 < t && t0 + dur > f)
    : (st != null && t0 < st) || (en != null && t0 + dur > en);
  const a0 = spec.type === "shift" ? toMinX(spec.afrom) : null, a1 = spec.type === "shift" ? toMinX(spec.ato) : null;
  const inAway = (t0, dur) => t0 != null && a0 != null && a1 != null && t0 < a1 && t0 + dur > a0;   // その日の中抜けの時間にかかる
  const out = [];
  for (const t2 of ["runs", "blocks"]) for (const it of sheet[t2] || []) {
    if (it.staffId !== s.id || String(it.id || "").startsWith("cal_")) continue;
    if (((spec.noRide || spec.libOnly) && t2 === "runs") || off(toMinX(it.time), Number(it.durMin) || 30) || inAway(toMinX(it.time), Number(it.durMin) || 30)) out.push([t2, it]);   // 送迎なしの日は便をすべて保留へ
  }
  return out;
}
/* 反映したあとに休みの人に入った便・予定も保留へ（2026-10-31 依頼者：パターン読込・取込・以前の版で反映した休みなどで、休みの人の枠に残っていた）。
   一度保留へ移したもの（held に記録あり）は、手で戻した可能性があるので触らない */
function healHeld(get, work, sp) {
  if (sp.type !== "staff_off" && sp.type !== "shift") return;
  for (const s of sp.staff) {
    const rec = get().calApplied[sp.id], done = new Set((rec.held || []).map((h) => h.t + ":" + h.id));
    for (const [t2, it] of offItems(get(), sp, s)) {
      if (done.has(t2 + ":" + it.id)) continue;
      const n = work(); const nit = (n[t2] || []).find((x) => x.id === it.id); if (!nit) continue;
      nit.staffId = HOLD_ID;
      const r2 = n.calApplied[sp.id]; r2.held = (r2.held || []).concat([{ t: t2, id: it.id, staff: s.id }]);
    }
  }
}
/* 迎えなし・送りなしの人が、パターン読込などでまた便に入っていたら外す。
   送迎表の「迎えなし／送りなし」をカレンダーの理由のままにしている間だけ（手で迎えなしを外した・理由を変えたなら触らない） */
function healPulled(get, work, sp) {
  if (sp.type !== "user_time" && sp.type !== "user_extra" && sp.type !== "user_absent") return;
  const abs = sp.type === "user_absent";
  for (const [k, on] of abs ? [["meet", true], ["send", true]] : [["meet", sp.noMeet], ["send", sp.noSend]]) {
    if (!on) continue;
    for (const u of sp.users) {
      // 欠席は送迎表の欠席がついている間だけ（手で欠席を外したら触らない）
      if (abs ? !((get().userAbsent || {})[u.id]) : (((get().noRide || {})[u.id]) || {})[k] !== on) continue;
      const hits = (get().runs || []).filter((r) => r.kind === k && (r.userIds || []).includes(u.id));
      if (!hits.length) continue;
      const n = work(), ids = new Set(hits.map((r) => r.id)), r2 = n.calApplied[sp.id];
      for (const r of n.runs || []) if (ids.has(r.id)) {
        const idx = r.userIds.indexOf(u.id); r.userIds = r.userIds.filter((x) => x !== u.id);
        if (!(r2.pulled || []).some((e) => e.k === k && e.uid === u.id && e.run === r.id)) r2.pulled = (r2.pulled || []).concat([{ k, uid: u.id, run: r.id, idx }]);
      }
    }
  }
}
function heal(sheet, rec, work) {
  let changed = false;
  for (const field of ["staffOv", "userTime", "noRide", "userAbsent", "userExtra", "libertaOff", "libertaOn"]) {
    for (const [id, r] of Object.entries(rec[field] || {})) {
      const cur = (sheet[field] || {})[id];
      if (isObj(r.mine)) {
        const miss = appliedKeys(r.prev, r.mine).filter((k) => !isObj(cur) || cur[k] === undefined);
        if (!miss.length) continue;
        const n = work(); n[field] = n[field] || {};
        const base = isObj(n[field][id]) ? n[field][id] : {};
        n[field][id] = Object.assign({}, base, Object.fromEntries(miss.map((k) => [k, r.mine[k]])));
        changed = true;
      } else if (cur === undefined && r.mine !== undefined && r.mine !== null) {
        const n = work(); n[field] = n[field] || {}; n[field][id] = r.mine; changed = true;
      }
    }
  }
  return changed;
}

const runOf = (sheet, k, uid) => (sheet.runs || []).find((r) => r.kind === k && (r.userIds || []).includes(uid));
/* 迎え先・送り先の補い：便に入った（入り直した）のに行き先が入っていなければ入れる。手で入れた行き先はそのまま */
function healPlaces(get, work, id) {
  const rec = get().calApplied[id];
  for (const [key, e] of Object.entries(rec.places || {})) {
    const [k, uid] = key.split(":");
    const r = runOf(get(), k, uid);
    if (!r || (r.places && r.places[uid] !== undefined)) continue;
    const n = work(); const rr = n.runs.find((x) => x.id === r.id);
    rr.places = Object.assign({}, rr.places, { [uid]: e.mine });
    n.calApplied[id].places[key] = { run: r.id, prev: null, mine: e.mine };
  }
}

/* sheet を events に合わせる。変更がなければ同じ sheet を返す */
function reconcile(master, sheet, events, date) {
  if (!master || !sheet) return sheet;
  master = peopleAt(master, date);   // その日の職員・利用者（日付で切り替わる変更）
  const specs = specsFor(master, events, date);
  const applied = sheet.calApplied || {};
  const want = new Map(specs.map((s) => [s.id, s]));
  let next = null;
  const work = () => (next || (next = clone(sheet)));
  const keepStaff = {};
  for (const [id, rec] of Object.entries(applied)) {
    const sp = want.get(id);
    if (!sp || sp.rev !== rec.rev) {
      // 保留から送迎表で職員の欄へ動かした担当を覚えておく（予定を直して入れ直すときにそのまま使う）
      ((next || sheet).blocks || []).forEach((b) => { if ((rec.blocks || []).includes(b.id) && b.staffId && b.staffId !== HOLD_ID) keepStaff[b.id] = b.staffId; });
      // 送迎表で「コマだけ消す」にしたコマは、予定を直しても消したまま（2026-11-10 依頼者「送迎表作成者がそのコマを消せるように」）
      ((next || sheet).blocks || []).forEach((b) => { if ((rec.blocks || []).includes(b.id) && b.noteOnly) keepStaff["note:" + b.id] = true; });
      const n = work(); revert(n, rec, id); delete n.calApplied[id];
    }
  }
  for (const sp of specs) {
    const cur = (next || sheet).calApplied && (next || sheet).calApplied[sp.id];
    if (!cur) { const n = work(); n.calApplied = n.calApplied || {}; n.calApplied[sp.id] = applySpec(n, sp, keepStaff); continue; }
    // 反映済みの予定は、消えてしまった項目と便・予定の欠けを補う（パターン読込・Excel取込で消えた場合など）
    heal(next || sheet, cur, work);
    healPlaces(() => next || sheet, work, sp.id);
    healHeld(() => next || sheet, work, sp);
    healPulled(() => next || sheet, work, sp);
    if (sp.type === "help_cancel") {   // パターン読込などでまた入ったヘルプは、また消す（元に戻すために記録も足す）
      const hits = helpCancelHits(next || sheet, sp);
      if (hits.length) { const n = work(), ids = new Set(hits.map((b) => b.id)), r2 = n.calApplied[sp.id], ks = new Set((r2.cancelled || []).map(hcKey));
        r2.cancelled = (r2.cancelled || []).concat(hits.filter((b) => !ks.has(hcKey(b))).map(clone)); n.blocks = (n.blocks || []).filter((b) => !ids.has(b.id)); }
    }
    const bl = blocksOf(sp); const have = new Set(((next || sheet).blocks || []).map((b) => b.id));
    // 終日の予定から入ったコマに「終日」の印が無いもの（2026-11-11 より前に入ったコマ）は印を足す＝特記事項に 8:30〜 を出さない（2026-11-13 依頼者「コマ消したら時間消えるようになってる？」）
    for (const x of bl) if (x.wholeDay) { const old = ((next || sheet).blocks || []).find((b) => b.id === x.id); if (old && !old.wholeDay) { const n = work(), o2 = n.blocks.find((b) => b.id === x.id); o2.wholeDay = true; } }
    // 以前に入ったいきいきのコマ（題名に日付・時刻つき）は「中村 いきいき」に直す（2026-11-27）
    // 以前に入った移動支援のコマ「移動支援（森）」は「ヘルプ（移動支援）森」に直す（2026-12-16）
    if (sp.idou) for (const x of bl) { const old = ((next || sheet).blocks || []).find((b) => b.id === x.id); if (old && old.label !== x.label && /^移動支援（/.test(String(old.label || ""))) { const n = work(), o2 = n.blocks.find((b) => b.id === x.id); o2.label = x.label; } }
    if (sp.ik) for (const x of bl) { const old = ((next || sheet).blocks || []).find((b) => b.id === x.id); if (old && old.label !== x.label && /いきいき（/.test(String(old.label || ""))) { const n = work(), o2 = n.blocks.find((b) => b.id === x.id); o2.label = x.label; } }
    if (bl.some((b) => !have.has(b.id))) { const n = work(); n.blocks = (n.blocks || []).filter((b) => !bl.some((x) => x.id === b.id)).concat(bl); }
  }
  if (next && next.calApplied && !Object.keys(next.calApplied).length) delete next.calApplied;
  return next || sheet;
}

/* 画面表示用：その日に反映中のカレンダー予定 */
function summary(master, sheet, events, date) {
  master = peopleAt(master, date);
  return summary0(master, sheet, events, date).map((x) => {           // 保留へ移した数（まだ保留のままのもの）も見せる
    const rec = ((sheet && sheet.calApplied) || {})[x.id];
    const n = ((rec && rec.held) || []).filter((h) => ((sheet[h.t] || []).find((y) => y.id === h.id) || {}).staffId === HOLD_ID).length;
    return n ? Object.assign(x, { time: `${x.time ? x.time + "・" : ""}担当の予定${n}件を保留へ` }) : x;
  });
}
function summary0(master, sheet, events, date) {
  return specsFor(master, events, date).filter((s) => s.staff.length || s.users.length || (s.type === "help" && (s.missUsers || []).length) || (s.koma && (s.missingStaff || []).length)).map((s) => ({ id: s.id, type: s.type, typeLabel: TYPE_LABEL[s.type], title: s.title,
    who: [...s.staff.map((x) => x.name), ...s.users.map((x) => x.name)], missing: s.missing, missingStaff: s.missingStaff, biz: s.biz,
    time: s.half ? (s.half === "am" ? "AM休（午後から出勤）" : "PM休（午前で退勤）") :
      s.type === "help" ? `${s.from}〜${s.note ? `・${s.note}` : ""}${s.staff.length ? "" : "・担当は未定（保留欄）"}` :
      s.type === "shift" ? [s.tbd && `${s.note ? s.note + "後" : "用事が済み次第"}出勤（時刻未定）`, s.wstart && `${s.tbd ? "見込み" : "出勤"}${s.wstart}`, s.wend && `退勤${s.wend}`, s.afrom && `中抜け${s.afrom}〜${s.ato}`, s.noAway && "中抜けなし", s.noRide && "送迎なし", s.libOnly && "ﾘﾍﾞﾙﾀのみ"].filter(Boolean).join("・") || "部署の変更" :
      s.type === "liberta" ? `リベルタ${[s.libParts && s.libParts.am && "朝", s.libParts && s.libParts.pm && "夜"].filter(Boolean).join("・")}${s.lib === "on" ? "あり" : "なし"}` :
      s.type === "help_cancel" ? `${(s.ats || []).length ? s.ats.join("・") + "の" : s.at ? s.at + "の" : "その日の"}ヘルプをなしに${(() => { const r = ((sheet && sheet.calApplied) || {})[s.id]; const n = ((r && r.cancelled) || []).length; return n ? `（${n}件）` : "（送迎表にまだ無い）"; })()}` :
      s.type === "hwork" ? (s.whole ? "いつもの勤務時間" : `${s.from}〜${s.to}`) + (s.libOnly ? "・ﾘﾍﾞﾙﾀのみ" : "") + (s.shuku ? "・宿直" : "") : s.type === "user_time" || s.type === "user_extra" ? [s.type === "user_extra" ? "今日だけ利用" : "", s.goMeet && "こちらから迎える", s.goSend && "こちらから送る", s.meet && `迎え${s.meet}`, s.meetTbd && "迎え時刻未定", s.meetPlace && `迎え先:${s.meetPlace}`, s.send && `送り${s.send}`, s.sendTbd && "送り時刻未定", s.sendPlace && `送り先:${s.sendPlace}`, s.noMeet && `迎えなし(${s.noMeet})`, s.noSend && `送りなし(${s.noSend})`].filter(Boolean).join("・") : s.type === "user_absent" || s.whole ? "終日" : `${s.from}〜${s.to}` }));
}

/* ===== りんく・ぷれいす版（放課後デイ）→ 生活介護への送迎の依頼 =====
   りんく・ぷれいす版で担当を「生活介護へ依頼」(REQ_ID) にした迎え・送りの便を、その日の生活介護の送迎表の保留欄に
   【りんく依頼】として出す（ID lk_<便のID>、kind:"help"）。担当・車は生活介護が決め、それをりんく側に返す（linkStatus）。
   時刻・名前・行き先の変更は付いていく。取り消されたら、まだ保留ならそのまま消し、担当が決まっていれば【取消】と付けて残す（担当者が消す） */
const REQ_ID = "__req__";
function linkReqs(sheet, master) {
  const un = (id) => (((master && master.users) || []).find((u) => u.id === id) || {}).name || "";
  return ((sheet && sheet.runs) || []).filter((r) => r && r.staffId === REQ_ID && (r.kind === "meet" || r.kind === "send")).map((r) => ({
    id: r.id, kind: r.kind, time: r.time || "", names: (r.userIds || []).map(un).filter(Boolean),
    place: Object.values(r.places || {}).filter(Boolean).join("・"), note: String(r.note || "").trim(), durMin: r.durMin }));
}
const linkLabel = (q) => `【りんく依頼】${q.names.join("・") || "（名前なし）"} ${q.kind === "meet" ? "迎え" : "送り"}`;
function linkApply(sheet, reqs) {
  if (!sheet) return sheet;
  let next = null;
  const work = () => (next || (next = clone(sheet)));
  const cur = () => next || sheet;
  const want = new Set(reqs.map((q) => "lk_" + q.id));
  for (const q of reqs) {
    const id = "lk_" + q.id, label = linkLabel(q), note = [q.place, q.note].filter(Boolean).join("・");
    const b = (cur().blocks || []).find((x) => x && x.id === id);
    if (!b) {                                                   // 新しい依頼（パターン読込などで消えた分もここで戻る）
      const n = work(); n.blocks = (n.blocks || []).concat([Object.assign({ id, kind: "help", time: q.time, staffId: HOLD_ID, label, vehicleId: "", userIds: [], linkReq: q.id },
        note ? { note } : {}, q.durMin ? { durMin: q.durMin } : {})]);
      continue;
    }
    if (b.label !== label || b.time !== q.time || (b.note || "") !== note || b.linkCancelled || b.linkReq !== q.id) {
      const n = work(), x = n.blocks.find((y) => y && y.id === id);
      x.label = label; x.time = q.time; x.linkReq = q.id; delete x.linkCancelled;
      if (note) x.note = note; else delete x.note;
    }
  }
  for (const b of (cur().blocks || []).slice()) {
    if (!b || !String(b.id || "").startsWith("lk_") || want.has(b.id)) continue;
    if (b.staffId === HOLD_ID) { const n = work(); n.blocks = n.blocks.filter((x) => !(x && x.id === b.id)); }
    else if (!b.linkCancelled) { const n = work(), x = n.blocks.find((y) => y && y.id === b.id); x.linkCancelled = true; if (!String(x.label || "").startsWith("【取消】")) x.label = "【取消】" + x.label; }
  }
  return next || sheet;
}
/* 生活介護の送迎表で決まった担当・車（りんく側の便ID → {staff, veh}）。担当が決まっていなければ staff は空 */
function linkStatus(sheet, master) {
  const out = {};
  for (const b of (sheet && sheet.blocks) || []) {
    if (!b || !b.linkReq || b.linkCancelled) continue;
    const st = ((master && master.staff) || []).find((s) => s.id === b.staffId);
    const vid = String(b.vehicleId || ""), veh = ((master && master.vehicles) || []).find((v) => v.id === vid);
    out[b.linkReq] = { staff: st ? st.name : "", veh: veh ? veh.name : vid.startsWith("own:") ? "自車" : "" };
  }
  return out;
}

/* ===== Excel出力のあとのカレンダーの変更 =====
   出力したときに、その日に反映していたカレンダーの予定（calApplied の ID と版）を exportSnap に残す。
   いまの calApplied と比べて、追加・変更・取り消しを返す（送迎表の画面のお知らせに使う） */
function exportSnapOf(sheet) {
  return Object.fromEntries(Object.entries((sheet && sheet.calApplied) || {}).map(([id, r]) => [id, { rev: r.rev, title: r.title || "" }]));
}
function exportChanges(sheet) {
  if (!sheet || !sheet.exportedAt || !sheet.exportSnap) return [];
  const snap = sheet.exportSnap, cur = sheet.calApplied || {}, out = [];
  for (const [id, r] of Object.entries(cur)) {
    const s = snap[id];
    if (!s) out.push({ id, title: r.title || "", what: "追加" });
    else if (s.rev !== r.rev) out.push({ id, title: r.title || s.title || "", what: "変更" });
  }
  for (const [id, s] of Object.entries(snap)) if (!cur[id]) out.push({ id, title: s.title || "", what: "取り消し" });
  return out;
}

/* その日の職員・利用者（日付で切り替わる変更。2026-11-14）。sougei.jsx の peopleAtDate と同じ計算（直すときは両方）
   master.peopleUntil=[{until, staff:{id:人|null}, users:{id:人|null}}]（古い順）。新しい区切りから順に当てる */
function peopleAt(master, date) {
  const cuts = (master && master.peopleUntil) || [];
  if (!date || !cuts.length) return master;
  let st = master;
  for (let i = cuts.length - 1; i >= 0; i--) {
    const c = cuts[i]; if (!c || String(date) > c.until) continue;
    const o = Object.assign({}, st);
    ["staff", "users"].forEach((k) => {
      const d = c[k] || {}; if (!Object.keys(d).length) return;
      const list = (o[k] || []).filter((x) => !(x && x.id in d && d[x.id] === null)).map((x) => (x && d[x.id] ? d[x.id] : x));
      Object.keys(d).forEach((id) => { if (d[id] && !list.some((x) => x && x.id === id)) list.push(d[id]); });
      o[k] = list;
    });
    st = o;
  }
  return st;
}
// いまの一覧に、日付の区切りにだけいる人（このあといなくなる人など）も足したもの（カレンダーの名前の候補用）
function peopleWithPast(master) {
  const cuts = (master && master.peopleUntil) || [];
  if (!cuts.length) return master;
  const o = Object.assign({}, master);
  ["staff", "users"].forEach((k) => { const list = (o[k] || []).slice();
    cuts.forEach((c) => Object.keys((c && c[k]) || {}).forEach((id) => { const v = c[k][id]; if (v && !list.some((x) => x && x.id === id)) list.push(v); }));
    o[k] = list; });
  return o;
}

const API = { helpOfUser, peopleAt, peopleWithPast, reconcile, specsFor, komaSg, summary, TYPE_LABEL, appTime, REQ_ID, linkReqs, linkApply, linkStatus, exportSnapOf, exportChanges };
if (typeof module !== "undefined" && module.exports) module.exports = API; else G.SGCal = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
