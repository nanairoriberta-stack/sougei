/* ブログ当番（?page=blog。2026-12-25）。当番の計算はサーバー（BlogServer.gs）。
   設定（順番・特別休暇・開所日・交代）は、送る前に端末に残し（bl:pend）、届かなければ自動で送り直す。サーバーは3者マージ */
(function () {
  "use strict";
  const H = window.SGHost, $ = (i) => document.getElementById(i);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clone = (x) => JSON.parse(JSON.stringify(x)), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const K = "bl:pend", store = { get() { try { return JSON.parse(localStorage.getItem(K) || "null"); } catch (e) { return null; } }, set(v) { try { v ? localStorage.setItem(K, JSON.stringify(v)) : localStorage.removeItem(K); } catch (e) {} } };
  let R = null, tab = "plan", P = store.get(), busy = false, failed = "", ym = "", code = "", timer = 0;
  const conf = () => (P ? P.mine : R.conf), can = () => R && R.canEdit;
  const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), wd = (d) => new Date(d + "T00:00:00Z").getUTCDay();
  const dl = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}(${"日月火水木金土"[wd(d)]})`, ymAdd = (m, n) => { const x = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return x.toISOString().slice(0, 7); };
  let tt; const toast = (m) => { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 3800); };
  const spOf = (d) => (conf().special || []).find((s) => s.from <= d && d <= s.to);
  const offOf = (d) => { const s = spOf(d); return s ? s.name || "特別休暇" : R.hol[d] || (wd(d) === 0 ? "日曜" : wd(d) === 6 ? "土曜" : ""); };
  const openOf = (m) => (conf().open || {})[m];

  /* ---------- 保存 ---------- */
  function edit(f, what) {
    if (!can()) return toast("変えられるのは、管理者と送迎表の担当者だけです");
    const mine = clone(conf()); if (f(mine) === false) return;
    P = { base: P ? P.base : R.conf, mine, what, n: Date.now() + Math.random() }; store.set(P); render(); flush();
  }
  async function flush() {
    if (busy || !P) return; busy = true; clearTimeout(timer); const q = clone(P);
    try {
      const r = await H.call("blog.save", { base: q.base, mine: q.mine, what: q.what }); failed = "";
      if (P && P.n === q.n) P = null; else if (P) P.base = q.mine;   // 送っている間の変更は、いま送った内容からの差分として送る
      store.set(P); R = r;
    } catch (e) {
      if (e && (e.code === "permission_denied" || e.code === "invalid_argument")) { P = null; store.set(null); toast(e.message || "保存できませんでした"); }
      else { failed = (e && e.message) || "通信できませんでした"; timer = setTimeout(flush, 15000); }
      busy = false; return render();
    }
    busy = false; render(); if (P) flush();
  }
  async function load(quiet) {
    try { const r = await H.call("blog.get"); if (busy || (quiet && document.activeElement && document.activeElement.matches("#view input,#view textarea,#view select"))) return; R = r; if (!ym) ym = r.today.slice(0, 7); }
    catch (e) { if (!quiet) $("view").innerHTML = `<div class="w err"><p>${esc((e && e.message) || "読み込めませんでした。")}</p><p style="margin-top:10px"><button data-act="retry">もう一度読み込む</button></p></div>`; return; }
    render(); if (P) flush();
  }
  async function op(m, a, ok) { try { const r = await H.call(m, a); if (r && r.conf) { R = r; render(); } if (ok) toast(ok); return r; } catch (e) { toast((e && e.message) || "通信できませんでした"); return null; } }

  /* ---------- 画面 ---------- */
  const ST = { ok: ["ok", "更新あり"], after: ["ok", "夜7時のあとに更新あり"], none: ["ng", "更新なし"], sent: ["ng", "更新なし・LINEでお知らせ"], unknown: ["ng", "確かめられず・LINEでお知らせ"], fail: ["ng", "お知らせを送れず"], nobody: ["ng", "出勤者なし"], late: ["ng", "確かめていません"], check: ["", "確かめ中"] };
  // 更新を忘れた日：もう一度この人に／次の人へ進める
  const redo = (l) => !can() || !l.n || l.st === "ok" || l.st === "after" ? "" : R.owed.includes(l.n) && l.redo ? `<button data-redo="${l.d}" data-on="">次の人へ進める</button>` : `<button data-redo="${l.d}" data-on="1">もう一度この人に</button>`;
  function vPlan() {
    const c = conf(); if (!c.order.length) return `<p>まだ順番が入っていません。${can() ? "「順番」のタブで、ブログを書く人を順番に入れてください。" : "担当者が順番を入れると、ここに当番が出ます。"}</p>${can() ? '<p style="margin-top:12px"><button class="main" data-go="order">順番を入れる</button></p>' : ""}`;
    const t = R.today, td = R.rows.find((r) => r.d === t), lg = R.log.find((l) => l.d === t), who = lg || td;
    const nm = (r) => `${r.n ? esc(r.n) : "出勤者がいません"}${r.open ? '<span class="tag">開所日</span>' : ""}${r.n && R.line[r.n] !== "ok" ? '<span class="tag ng">LINE未登録</span>' : ""}<small>${[r.skip && r.skip.length ? `${esc(r.skip.join("・"))}さんは休みのため、次の出勤日へ` : "", r.plan && r.plan !== r.n ? `${esc(r.plan)}さんと交代` : ""].filter(Boolean).join("／")}</small>`;
    return `<section class="now" data-blog-today><span class="note">今日 ${dl(t)}</span><b>${who ? (who.n ? esc(who.n) + " さん" : "出勤者がいません") : "ブログはお休み"}</b><span class="note">${lg ? esc((ST[lg.st] || ["", ""])[1]) : who ? "夜7時をすぎても更新がなければ、LINEでお知らせします" : esc(offOf(t))}</span></section>
 <section><h2>これからの当番</h2>${P ? '<p class="note" style="margin-bottom:6px">変更を送っています。終わると並びが新しくなります。</p>' : ""}<ul class="plan">${R.rows.filter((r) => r.d > t || (r.d === t && !lg)).map((r) => `<li data-blog-row="${r.d}"><span class="d">${dl(r.d)}</span><span class="n">${nm(r)}</span>${can() ? `<select data-swap="${r.d}" aria-label="${dl(r.d)}の交代"><option value="">順番どおり</option>${c.order.map((n) => `<option value="${esc(n)}" ${(c.swap || {})[r.d] === n ? "selected" : ""}>${esc(n)}に交代</option>`).join("")}</select>` : ""}</li>`).join("")}</ul><p class="note" style="margin-top:8px">休みは、送迎表とカレンダーに入っている内容です。休みが変わると、当番も自動で変わります。</p></section>
 ${R.log.length ? `<section><h2>これまで</h2><ul class="plan" data-blog-log>${R.log.map((l) => `<li><span class="d">${dl(l.d)}</span><span class="n">${esc(l.n || "―")}<small>${l.err ? esc(l.err) + "<br>" : ""}<span class="tag ${(ST[l.st] || [""])[0]}" style="margin-left:0">${esc((ST[l.st] || ["", l.st])[1])}</span></small></span>${redo(l)}</li>`).join("")}</ul></section>` : ""}
 <section class="row"><a href="${esc(R.url)}" target="_blank" rel="noopener">ブログのページを開く</a>${can() ? '<button data-act="look">いまのブログの更新を確かめる</button>' : ""}</section>`;
  }
  function vOrder() {
    const c = conf(), rest = R.staff.filter((n) => !c.order.includes(n));
    return `<section><h2>書く順番 ${c.order.length}人</h2><p class="note" style="margin-bottom:8px">上から順に回り、最後の人のあとは最初に戻ります。当番の日に休みの人は飛ばして、次に出勤した日にその人が書きます。</p>
 <label class="chk"><input type="checkbox" id="redo" ${c.noRedo ? "" : "checked"} ${can() ? "" : "disabled"}> 更新を忘れた日は、次のブログの日も同じ人にする</label>
 <ul class="plan ord">${c.order.map((n, i) => `<li data-blog-order="${esc(n)}"><span class="no">${i + 1}</span><span class="n">${esc(n)}${R.next === n ? '<span class="tag ok">次の人</span>' : ""}${R.owed.includes(n) ? '<span class="tag">次の出勤日に書く</span>' : ""}</span>${can() ? `<span class="row"><button data-up="${i}" aria-label="${esc(n)}を上へ" ${i ? "" : "disabled"}>▲</button><button data-down="${i}" aria-label="${esc(n)}を下へ" ${i < c.order.length - 1 ? "" : "disabled"}>▼</button><button data-start="${esc(n)}">この人から</button><button class="danger" data-rm="${i}">外す</button></span>` : ""}</li>`).join("") || '<li><span></span><span class="note">まだ入っていません</span></li>'}</ul></section>
 ${can() ? `<section><h2>人を足す</h2><div class="sp"><label class="f">職員を選ぶ<select id="addOne"><option value="">選んでください</option>${rest.map((n) => `<option>${esc(n)}</option>`).join("")}</select></label></div>
 <label class="f" style="margin-top:14px;max-width:420px">まとめて入れる（1行に1人、順番どおりに）<textarea id="bulk" rows="5"></textarea></label><p style="margin-top:8px"><button data-act="bulk">この順番で足す</button></p></section>` : ""}`;
  }
  function vDays() {
    const c = conf(), o = openOf(ym), f = ym + "-01", lead = (wd(f) + 6) % 7, n = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(), dis = can() ? "" : "disabled";
    return `<section><h2>開所日（特別出勤日）</h2><p class="note" style="margin-bottom:10px">灰色の休みの日を押すと「開所日」になり、その日はブログありになります。もう一度押すと戻ります。</p>
 <div class="mh"><button data-ym="-1" aria-label="前の月">‹</button><b>${+ym.slice(0, 4)}年${+ym.slice(5)}月</b><button data-ym="1" aria-label="次の月">›</button></div>
 ${o ? `<p data-open-state style="margin-bottom:10px">${o.days.length ? `開所日：${o.days.map(dl).join("、")}` : "この月は開所日なし"} <span class="tag ok">入力済み</span></p>` : `<div class="errbox" data-open-state>${+ym.slice(5)}月の開所日がまだ入っていません。</div>`}
 <div class="cal">${["月", "火", "水", "木", "金", "土", "日"].map((w) => `<b>${w}</b>`).join("")}${"<i></i>".repeat(lead)}${Array.from({ length: n }, (_, i) => { const d = add(f, i), off = offOf(d), op2 = o && o.days.includes(d); return off || op2 ? `<button class="${op2 ? "open" : "off"}" data-open="${d}" aria-pressed="${!!op2}" ${dis}><strong>${i + 1}</strong>${op2 ? "開所日" : esc(off)}</button>` : `<i class="on" style="border-color:var(--line)"><strong>${i + 1}</strong></i>`; }).join("")}</div>
 ${can() ? `<p style="margin-top:12px"><button data-act="none" ${o && !o.days.length ? "disabled" : ""}>この月は開所日なし</button></p>` : ""}</section>
 <section><h2>特別休暇（年末年始・お盆など）</h2><p class="note" style="margin-bottom:8px">土日と祝日は、はじめからお休みになっています。</p><ul class="plan ord">${c.special.slice().sort((a, b) => (a.from < b.from ? -1 : 1)).map((s) => `<li><span></span><span class="n">${esc(s.name || "特別休暇")}<small>${dl(s.from)}${s.to !== s.from ? "〜" + dl(s.to) : ""}（${s.from.slice(0, 4)}年）</small></span>${can() ? `<span class="row"><button class="danger" data-sprm="${esc(s.id)}">消す</button></span>` : ""}</li>`).join("") || '<li><span></span><span class="note">まだ入っていません</span></li>'}</ul>
 ${can() ? '<div class="sp" style="margin-top:12px"><label class="f">名前<input id="spN" placeholder="年末年始" maxlength="30"></label><label class="f">はじめの日<input type="date" id="spF"></label><label class="f">おわりの日<input type="date" id="spT"></label><button data-act="sp">足す</button></div>' : ""}</section>`;
  }
  function vLine() {
    const c = conf();
    return `<section><h2>あなたのLINEの登録</h2>${R.mine ? '<p><span class="tag ok" style="margin:0">登録済み</span></p><p class="row" style="margin-top:10px"><button data-act="testLine">自分にLINEを送ってみる</button><button class="danger" data-act="unlink">登録を外す</button></p>'
      : !R.hasToken ? "<p>まだLINEの準備ができていません。管理者の設定が終わると、ここで登録できます。</p>" : `<ol class="how"><li>なないろのLINE公式アカウントを友だち追加します。${/^https:\/\//.test(c.friend || "") ? `<br><a href="${esc(c.friend)}" target="_blank" rel="noopener">友だち追加のページを開く</a>` : ""}</li><li>下のボタンで6けたの番号を出します。</li><li>その番号を、公式アカウントのトークに送ります。</li></ol>${code ? `<p class="code" data-blog-code>${esc(code)}</p><p class="note">1時間使えます。送ったら「登録できたか見る」を押してください。</p><p style="margin-top:8px"><button data-act="retry">登録できたか見る</button></p>` : '<p><button class="main" data-act="code">登録の番号を出す</button></p>'}`}</section>
 ${c.order.length ? `<section><h2>順番の人の登録</h2><ul class="plan reg">${c.order.map((n) => { const l = R.line[n] || "no"; return `<li><span class="n">${esc(n)}</span><span class="tag ${l === "ok" ? "ok" : "ng"}">${l === "ok" ? "登録済み" : l === "none" ? "職員IDの表に名前がありません" : "未登録"}</span></li>`; }).join("")}</ul></section>` : ""}
 ${can() ? `<section><h2>友だち追加のアドレス</h2><label class="f" style="max-width:520px">LINE公式アカウントの「友だち追加」のアドレス（https://lin.ee/…）<input id="friend" value="${esc(c.friend || "")}" inputmode="url"></label></section>` : ""}
 ${R.admin ? `<section data-blog-admin><h2>LINEの準備（管理者）</h2><p>${R.hasToken ? '<span class="tag ok" style="margin:0">鍵は入っています</span>' : '<span class="tag ng" style="margin:0">鍵がまだ入っていません</span>'}</p><label class="f" style="max-width:520px;margin-top:10px">チャネルアクセストークン（長期）<input id="token" type="password" autocomplete="off"></label><p style="margin-top:8px"><button data-act="token">鍵を保存する</button></p>
 <p style="margin-top:16px">LINEの「Webhook URL」に貼るアドレス</p><p class="copy" data-blog-hook>${R.hook ? esc(R.hook) : "「設定」シートのB2に公開URLを入れると出ます"}</p>${R.hook ? '<p style="margin-top:8px"><button data-act="copy">コピーする</button></p>' : ""}</section>` : ""}`;
  }
  function render() {
    $("pend").textContent = P ? (failed ? `未送信（自動で送り直します：${failed}）` : "保存中…") : "";
    for (const b of $("tabs").children) b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
    if (!R) return;
    const keep = {}; ["bulk", "spN", "spF", "spT", "token", "friend"].forEach((i) => { const e = $(i); if (e && (e.value || i === "friend")) keep[i] = [e.value, document.activeElement === e]; });   // 書きかけの文字は、画面を作り直しても残す
    const al = P && tab === "days" ? R.alerts.filter((a) => !/開所日/.test(a)) : R.alerts;
    $("view").innerHTML = `<div class="w">${al.length ? `<div class="errbox" role="alert" data-blog-alerts><b>⚠ ブログ当番の確認</b><ul>${al.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>` : ""}${{ plan: vPlan, order: vOrder, days: vDays, line: vLine }[tab]()}</div>`;
    for (const i in keep) { const e = $(i); if (e) { e.value = keep[i][0]; if (keep[i][1]) e.focus(); } }
    $("view").dataset.loaded = "1";
  }

  const norm = (s) => String(s).normalize("NFKC").replace(/[\s　・]/g, "");
  const act = {
    retry: () => load(), async look() { toast("ブログのページを見ています…"); const r = await op("blog.look"); if (r) toast(!r.ok ? r.why : r.updated ? "今日の記事が出ています" : `今日の記事はまだありません（いちばん新しい日付：${dl(r.last)}）`); if (r && r.ok) load(true); },
    bulk() { const ls = $("bulk").value.split(/[\n、,]/).map((x) => x.trim()).filter(Boolean), miss = [], ok = []; ls.forEach((x) => { const k = norm(x), ex = R.staff.filter((n) => norm(n) === k), c = ex.length ? ex : R.staff.filter((n) => norm(n).startsWith(k) || k.startsWith(norm(n))); c.length === 1 ? ok.push(c[0]) : miss.push(x); }); $("bulk").value = miss.join("\n");
      const add2 = ok.filter((n, i) => ok.indexOf(n) === i && !conf().order.includes(n)); if (add2.length) edit((c) => { c.order.push(...add2); }, "順番に足した：" + add2.join("、")); toast(miss.length ? `職員の一覧から1人に決められない名前：${miss.join("、")}` : add2.length ? `${add2.length}人を足しました` : "足す人がいません"); },
    none() { edit((c) => { c.open[ym] = { days: [], none: true }; }, `${+ym.slice(5)}月は開所日なし`); },
    sp() { const n = $("spN").value.trim(), f = $("spF").value, t = $("spT").value || f; if (!f) return toast("はじめの日を入れてください"); if (t < f) return toast("おわりの日が、はじめの日より前です"); $("spN").value = $("spF").value = $("spT").value = ""; edit((c) => { c.special.push({ id: "s" + Math.random().toString(36).slice(2, 10), from: f, to: t, name: n || "特別休暇" }); }, `特別休暇 ${n} ${f}〜${t}`); },
    async code() { const r = await op("blog.code"); if (r) { code = r; render(); } }, testLine: () => op("blog.testLine", undefined, "送りました。LINEを見てください"), async unlink() { code = ""; await op("blog.unlink", undefined, "登録を外しました"); },
    async token() { const v = $("token").value; if (!v.trim()) return toast("鍵を貼ってください"); const r = await op("blog.token", v, "鍵を保存しました"); if (r && $("token")) $("token").value = ""; },
    async copy() { try { await navigator.clipboard.writeText(R.hook); toast("コピーしました"); } catch (e) { const s = getSelection(); s.selectAllChildren(document.querySelector("[data-blog-hook]")); toast("選んだ文字をコピーしてください"); } },
  };
  $("tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; render(); scrollTo(0, 0); } });
  $("view").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.go) { tab = d.go; return render(); }
    if (d.act) return act[d.act]();
    if (d.ym) { ym = ymAdd(ym, +d.ym); return render(); }
    if (d.open) { const m = d.open.slice(0, 7); return edit((c) => { const o = c.open[m] || { days: [] }, has = o.days.includes(d.open), l = has ? o.days.filter((x) => x !== d.open) : [...o.days, d.open].sort(); if (l.length) c.open[m] = { days: l }; else delete c.open[m]; }, `開所日 ${d.open}`); }
    if (d.redo) return op("blog.redo", { d: d.redo, on: !!d.on }, d.on ? "もう一度この人が当番になります" : "次の人へ進めました");
    if (d.sprm) return edit((c) => { c.special = c.special.filter((s) => s.id !== d.sprm); }, "特別休暇を消した");
    if (d.up || d.down) return edit((c) => { const i = +(d.up || d.down), j = d.up ? i - 1 : i + 1; [c.order[i], c.order[j]] = [c.order[j], c.order[i]]; }, "順番を入れ替えた");
    if (d.rm) return edit((c) => { c.order.splice(+d.rm, 1); }, "順番から外した");
    if (d.start) { if (P) return toast("保存が終わってから、もう一度押してください"); return op("blog.start", d.start, `次は${d.start}さんからです`); }
  });
  $("view").addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "addOne" && t.value) return edit((c) => { c.order.push(t.value); }, "順番に足した：" + t.value);
    if (t.id === "redo") return edit((c) => { if (t.checked) delete c.noRedo; else c.noRedo = true; }, t.checked ? "忘れた日は同じ人にする" : "忘れた日も次の人へ進む");
    if (t.id === "friend") { const v = t.value.trim(); if (v && !/^https:\/\//.test(v)) return toast("https:// から始まるアドレスを貼ってください"); return edit((c) => { c.friend = v; }, "友だち追加のアドレス"); }
    if (t.dataset.swap) { const d = t.dataset.swap, v = t.value; return edit((c) => { c.swap = c.swap || {}; if (v) c.swap[d] = v; else delete c.swap[d]; }, `${dl(d)}の交代 ${v || "なし"}`); }
  });
  H.ready.then(() => { load(); setInterval(() => { if (R && !P && document.visibilityState !== "hidden") load(true); }, 90000); });
})();
