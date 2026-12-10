// 文字から予定を読む（calimport.js）。2026-12-04 依頼者「画像やテキストから文言を読んで、カレンダーに予定を入れる」
const assert = require("assert");
const I = require("./calimport.js");
let ok = 0, ng = 0;
const t = (name, f) => { try { f(); ok++; console.log("✔", name); } catch (e) { ng++; console.log("✘", name, e.message); } };
const o = { base: "2026-12-04", staff: ["八壁", "白戸", "橋本 太郎", "日野", "森"], users: ["中村", "黒田", "馬場", "森井", "森"], kids: ["利用者1"], noRide: { meet: ["家族送り", "受診後送り"], send: ["家族迎え"] } };
const P = (s, x) => I.parse(s, Object.assign({}, o, x || {}));
const one = (s, x) => { const r = P(s, x); assert.strictEqual(r.length, 1, JSON.stringify(r)); return r[0]; };
t("日付だけの行はそのあとの行の日付", () => { const r = P("12月5日(金)\n八壁 休み\n白戸 AM休"); assert.deepStrictEqual(r.map((x) => [x.date, x.label, x.staff[0], x.w.leave, x.guessDate]), [["2026-12-05", "leave", "八壁", "day", false], ["2026-12-05", "leave", "白戸", "am", false]]); });
t("日付が無ければ選んでいる日（知らせる）", () => { const x = one("八壁 休み"); assert.strictEqual(x.date, "2026-12-04"); assert.ok(x.guessDate); });
t("年をまたぐ日付は来年", () => { assert.strictEqual(one("1/5 八壁 休み").date, "2027-01-05"); assert.strictEqual(one("2026年11月30日 八壁 休み").date, "2026-11-30"); });
t("何日も：12/24〜26・12/24〜12/26", () => { for (const s of ["12/24〜26 白戸 休み", "12/24(木)〜12/26(土) 白戸 休み", "１２／２４～２６　白戸　休み"]) { const x = one(s); assert.deepStrictEqual([x.date, x.endDate], ["2026-12-24", "2026-12-26"], s); } });
t("利用者の欠席・理由", () => { const x = one("中村 欠席（発熱）"); assert.deepStrictEqual([x.label, x.users, x.w.reason], ["user", ["中村"], "体調不良"]); });
t("職員と利用者が同じ名前：欠席は利用者・休みは職員", () => { assert.strictEqual(one("森 欠席").label, "user"); assert.strictEqual(one("森 休み").label, "leave"); });
t("1文字の名前は言葉の一部なら名前にしない", () => { const r = P("森林公園 散歩 10:00"); assert.strictEqual(r[0].label, "other"); });
t("2人なら1人ずつ", () => { const r = P("12/5 八壁・白戸 休み"); assert.deepStrictEqual(r.map((x) => x.staff[0]), ["八壁", "白戸"]); });
t("名字だけでも（橋本→橋本 太郎）", () => { const x = one("橋本 休日出勤 9:00〜18:00"); assert.deepStrictEqual([x.label, x.staff[0], x.start, x.end], ["hwork", "橋本 太郎", "09:00", "18:00"]); });
t("ヘルプ：時刻と終わり", () => { const x = one("黒田 ヘルプ 8:00〜9:30"); assert.deepStrictEqual([x.label, x.users, x.start, x.w.hdur, x.w.hend], ["help", ["黒田"], "08:00", "end", "09:30"]); const y = one("黒田さん 8時半からヘルプ"); assert.deepStrictEqual([y.start, y.w.hdur], ["08:30", "60"]); });
t("ヘルプに利用者がいなければエラー", () => { assert.match(one("白戸 ヘルプ 10:00").err, /利用者/); });
t("ヘルプキャンセル", () => { const x = one("中村 8:00のヘルプキャンセル"); assert.deepStrictEqual([x.label, x.w.hcM, x.w.hcSel], ["hcancel", "pick", ["08:00"]]); assert.strictEqual(one("中村 ヘルプなし").w.hcM, "all"); });
t("遅刻・早退", () => { const a = one("日野 10時出勤"); assert.deepStrictEqual([a.label, a.w.lt], ["late", "10:00"]); const b = one("日野 15:30 早退"); assert.deepStrictEqual([b.label, b.w.et], ["early", "15:30"]); const c = one("日野 遅刻（病院受診後）"); assert.deepStrictEqual([c.label, c.w.ltm], ["late", "tbd"]); });
t("迎え・送り", () => {
  const a = one("馬場 迎え9:30 送り15:00"); assert.deepStrictEqual([a.label, a.w.meet, a.w.send, a.w.rideBoth], ["ride", "09:30", "15:00", true]);
  const b = one("森井 家族迎え16:30"); assert.deepStrictEqual([b.label, b.w.sendM, b.w.nrst, b.w.meetM], ["rsend", "r:家族迎え", "16:30", "same"]);
  const c = one("中村 受診後来所"); assert.deepStrictEqual([c.label, c.w.meetM], ["ride", "r:受診後送り"]);
  const d = one("中村 家族送り"); assert.deepStrictEqual([d.label, d.w.meetM], ["ride", "r:家族送り"]);
  const e = one("中村 送り 16:15"); assert.deepStrictEqual([e.label, e.w.send], ["rsend", "16:15"]); });
t("モニタリング：利用者・担当", () => { const x = one("黒田 モニタリング 10:00〜11:00 八壁"); assert.deepStrictEqual([x.label, x.users, x.staff, x.start, x.end], ["monitor", ["黒田"], ["八壁"], "10:00", "11:00"]); });
t("移動支援：利用者・担当", () => { const x = one("中村 移動支援 13:00〜15:00 白戸"); assert.deepStrictEqual([x.label, x.users, x.staff, x.start, x.end], ["idou", ["中村"], ["白戸"], "13:00", "15:00"]); });
t("職員・利用者のその他・その他予定", () => {
  const a = one("日野 研修 13:00"); assert.deepStrictEqual([a.label, a.staff, a.title, a.start], ["sother", ["日野"], "研修", "13:00"]);
  const b = one("中村 入浴"); assert.strictEqual(b.label, "uother");
  const c = one("会議 14:00〜15:00"); assert.deepStrictEqual([c.label, c.title, c.start, c.end], ["other", "会議", "14:00", "15:00"]); });
t("午後3時", () => { assert.strictEqual(one("会議 午後3時").start, "15:00"); });
t("画像の文字（空白・全角）をそろえる", () => { assert.strictEqual(I.norm("１２ / １６ 日 野 休 み", true), "12/16 日野休み"); const x = one("１２ / ５ 白 戸 Ｐ Ｍ 休", { ocr: true }); assert.deepStrictEqual([x.date, x.staff[0], x.w.leave], ["2026-12-05", "白戸", "pm"]); });
t("12/16 日野（日付のあとの「日」で始まる名前）", () => { const x = one("12/16 日野 休み"); assert.deepStrictEqual([x.date, x.staff[0]], ["2026-12-16", "日野"]); const y = one("１２ 月 ５ 日 （金） 八 壁 休 み", { ocr: true }); assert.deepStrictEqual([y.date, y.staff[0]], ["2026-12-05", "八壁"]); });
t("特別休暇", () => { const x = one("白戸 忌引で休み"); assert.deepStrictEqual([x.w.toku, x.w.tokuK], [true, "忌引"]); });
t("時刻だけの行は読み取れない", () => { assert.match(one("12:00").err, /読み取れません/); });
console.log(`calimport: ${ok}件OK${ng ? ` ${ng}件NG` : ""}`); if (ng) process.exit(1);
