/* 就業規則のチャットボット：質問に近いQ&Aを探す（2026-12-10）。AIは使わない・外へは送らない。
   画面（calendar.html）とテスト（test-faq.js）で同じコード。
   items=[{q:質問, a:答え, k:"言いかえ、言いかえ", c:分類}] → search(items, 文) = [{i, score, hit}]（よく合う順） */
(function (root) {
  const STOP = ["について", "教えてください", "教えて", "知りたい", "ですか", "ますか", "でしょうか", "ください", "どうすれば", "どうしたら", "どうやって", "どうする", "どうなる", "いつから", "なんですか", "とは", "の", "は", "が", "を", "に", "で", "と", "も", "か", "?", "？"];
  function norm(s) {
    s = String(s == null ? "" : s).normalize("NFKC").toLowerCase().replace(/[（(]例[)）]/g, "");
    s = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));   // カタカナ→ひらがな
    return s.replace(/[\s、。・,.!！?？「」『』（）()【】\[\]:：;；~〜ー-]+/g, "");
  }
  function grams(s) { const g = new Set(); if (s.length === 1) g.add(s); for (let i = 0; i + 1 < s.length; i++) g.add(s.slice(i, i + 2)); return g; }
  function keysOf(it) { return String(it.k || "").split(/[、,，\/／\n]+/).map(norm).filter(Boolean); }
  function core(q) { let s = norm(q); for (const w of STOP) if (w.length > 1) s = s.split(norm(w)).join(""); return s; }
  function search(items, text) {
    const q = core(text), qn = norm(text);
    if (!q && !qn) return [];
    const qg = grams(q || qn);
    const out = [];
    (items || []).forEach((it, i) => {
      const keys = keysOf(it), qq = norm(it.q);
      let score = 0, hit = "";
      for (const k of keys) if (k.length >= 2 && qn.includes(k)) { const v = 0.6 + Math.min(k.length, 6) * 0.08; if (v > score) { score = v; hit = k; } }
      if (qq && (qq === qn || qq === q)) { score = 2; hit = "q"; }
      const tg = grams(qq + keys.join(""));
      let m = 0; qg.forEach((g) => { if (tg.has(g)) m++; });
      const cov = qg.size ? m / qg.size : 0;
      score = Math.max(score, cov) + (score > 0 && cov > 0 ? cov * 0.3 : 0);
      if (score >= 0.34) out.push({ i, score: Math.round(score * 1000) / 1000, hit });
    });
    return out.sort((a, b) => b.score - a.score || a.i - b.i);
  }
  const api = { norm, search };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SGFaq = api;
})(typeof window !== "undefined" ? window : globalThis);
