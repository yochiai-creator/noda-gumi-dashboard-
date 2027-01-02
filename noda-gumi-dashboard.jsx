import React, { useState, useEffect } from "react";
import {
  FileText, Package, Boxes, AlertTriangle,
  Clock, CircleAlert, Truck, Wrench, RefreshCw
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  野田組 業務ダッシュボード（プロトタイプ / ダミーデータ）           */
/* ------------------------------------------------------------------ */

const NAVY = "#0f2942";
const NAVY_SOFT = "#173a5e";
const SAFETY = "#f2b705"; // 安全標識イエロー = アクセント

/* ---------- 読み込み中アニメーション用：フォークリフト ---------- */
/* ★ 12/8 落合さん「売れるような完成度に」：TypeError などの中身をそのまま画面に出さない。
   よくある原因は言葉にし、日本語で書いたメッセージ（サーバで作ったもの）はそのまま。元の文は console に残す。 */
function errMsg_(e) {
  const raw = String((e && e.message) || e || "").trim();
  try { if (raw) console.warn("[dashboard error]", raw); } catch (x) { /* 出せなくてよい */ }
  if (!raw) return "うまくいきませんでした。少し待ってもう一度試してください";
  if (/is not a function|is not defined|Cannot read prop|of undefined|of null|TypeError|ReferenceError|SyntaxError/i.test(raw))
    return "サーバの更新が追いついていないようです。少し待って読み直してください";
  if (/Exceeded maximum execution time|timed? ?out/i.test(raw)) return "時間がかかりすぎました。少し待って読み直してください";
  if (/Service invoked too many times|Rate ?Limit|too many|quota/i.test(raw)) return "Google の使える回数を超えました。しばらく待ってから読み直してください";
  if (/NetworkError|Failed to fetch|network|offline|ScriptError/i.test(raw)) return "通信できませんでした。電波のよい所で読み直してください";
  if (/Authorization|permission|access denied|not have access|You do not have/i.test(raw)) return "ファイルを開く権限がありません。管理者に確認してください";
  if (/lock/i.test(raw) && !/[ぁ-んァ-ヶ一-龥]/.test(raw)) return "ほかの人が保存中でした。もう一度押してください";
  if (/[ぁ-んァ-ヶ一-龥]/.test(raw)) return raw.replace(/^(Error|Exception):\s*/, "");
  return "うまくいきませんでした。少し待ってもう一度試してください";
}

/* ★ 12/9 落合さん「毎回読み込みなんとかならん？」：タブや切り替えを行き来するたびに読み直していた部品のために、
   読んだ結果を覚えておく（この端末の localStorage にも。アプリを開き直しても前の結果をすぐ出す）。
   5分より新しければ読み直さない。古ければ前の結果を出したまま裏で読み直す。「読み直す」ボタンはいつでも読む */
const MEMO_ = {};
const MEMO_TTL_MS = 5 * 60 * 1000, MEMO_MAX_AGE_MS = 24 * 3600 * 1000;
function memoGet_(key) {
  if (MEMO_[key]) return MEMO_[key];
  try {
    const o = JSON.parse(window.localStorage.getItem("nodaMemo:" + key) || "null");
    if (o && o.v === snapVersion_() && Date.now() - o.t < MEMO_MAX_AGE_MS) { MEMO_[key] = o; return o; }
  } catch (e) { /* 読めなければ無し */ }
  return null;
}
function memoData_(key) { const m = memoGet_(key); return m ? m.data : null; }
function memoSet_(key, data) {
  if (!data || data.error) return;
  const o = { data, t: Date.now(), v: snapVersion_() };
  MEMO_[key] = o;
  try { window.localStorage.setItem("nodaMemo:" + key, JSON.stringify(o)); } catch (e) { /* 入らなくても動く */ }
}
function memoStale_(key, data) { const m = memoGet_(key); return !data || !m || Date.now() - m.t > MEMO_TTL_MS; }

function ForkliftLoader() {
  return (
    <div style={{ position: "relative", width: 320, height: 64, overflow: "hidden" }}>
      {/* 地面のライン */}
      <div style={{ position: "absolute", bottom: 12, left: 0, right: 0, height: 2, background: "#cbd5e1" }} />
      <div className="forklift-move" style={{ position: "absolute", left: 132, bottom: 9, width: 56, height: 46 }}>
        <svg className="forklift-flip" width="56" height="46" viewBox="0 0 56 46" fill="none">
        <g className="forklift-bob">
          {/* 影 */}
          <ellipse cx="35" cy="41" rx="24" ry="2.5" fill="#94a3b8" opacity="0.25" />

          {/* フォーク（爪・平たい板） */}
          <rect x="0" y="34" width="17" height="3.4" rx="1" fill="#475569" />
          <rect x="12" y="26" width="4" height="11" rx="1" fill="#475569" />

          {/* マスト（太い1本の支柱） */}
          <rect x="15" y="4" width="6" height="34" rx="1.5" fill={NAVY_SOFT} />

          {/* 車体（黄色いシャーシ） */}
          <rect x="19" y="26" width="36" height="11" rx="2.5" fill="#FFCC00" />

          {/* ROPS（安全フレーム・大きなコの字） */}
          <path d="M25 26 V6 h26 v20" stroke={NAVY_SOFT} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />

          {/* ボンネット・座席 */}
          <rect x="26" y="18" width="17" height="9" rx="1.5" fill={NAVY_SOFT} />
          <rect x="41" y="17" width="9" height="10" rx="2" fill={NAVY} />

          {/* ハンドル */}
          <circle cx="31" cy="16" r="3" fill="none" stroke={NAVY} strokeWidth="1.4" />
          <line x1="31" y1="16" x2="31" y2="20" stroke={NAVY} strokeWidth="1.2" />

          {/* タイヤ（大小2つ、ホイールの模様付き） */}
          <g>
            <circle cx="22" cy="38" r="7.5" fill={NAVY} />
            <circle cx="22" cy="38" r="1.6" fill="#94a3b8" />
            <circle cx="22" cy="33.5" r="1.1" fill="#94a3b8" />
            <circle cx="22" cy="42.5" r="1.1" fill="#94a3b8" />
            <circle cx="17.5" cy="38" r="1.1" fill="#94a3b8" />
            <circle cx="26.5" cy="38" r="1.1" fill="#94a3b8" />
          </g>
          <g>
            <circle cx="47" cy="38" r="6.5" fill={NAVY} />
            <circle cx="47" cy="38" r="1.4" fill="#94a3b8" />
            <circle cx="47" cy="34" r="1" fill="#94a3b8" />
            <circle cx="47" cy="42" r="1" fill="#94a3b8" />
            <circle cx="43" cy="38" r="1" fill="#94a3b8" />
            <circle cx="51" cy="38" r="1" fill="#94a3b8" />
          </g>
        </g>
        </svg>
      </div>
    </div>
  );
}

// 信号色（正常 / 注意 / 要対応）
const TONE = {
  ok:     { text: "text-emerald-700", bg: "bg-emerald-50",  dot: "#059669", ring: "ring-emerald-200" },
  warn:   { text: "text-amber-700",   bg: "bg-amber-50",    dot: "#d97706", ring: "ring-amber-200" },
  alert:  { text: "text-red-700",     bg: "bg-red-50",      dot: "#dc2626", ring: "ring-red-200" },
  neutral:{ text: "text-slate-600",   bg: "bg-slate-50",    dot: "#64748b", ring: "ring-slate-200" },
};

/* ---------- ダミーデータ ---------- */
const KPIS = [
  { label: "指図書 保存済(8月)", value: "202", unit: "件", tone: "ok",      icon: FileText,      sub: "本日 " + "0" + "件" },
  { label: "当月の受注",     value: "48", unit: "件", tone: "ok",      icon: Package,       sub: "前月比 +6件" },
  { label: "在庫合計",       value: "6,111", unit: "本", tone: "neutral", icon: Boxes,         sub: "50k 1,429 / 20k 4,682" },
  { label: "要対応",         value: "1",     unit: "件", tone: "alert",   icon: AlertTriangle, sub: "下の一覧を確認" },
];


// 出荷作業指図書（8月分フォルダ）GAS実機確認の実データ。依頼No・PDFリンク付き
const SHIPPING_ORDERS_FALLBACK = [
  { date: "08/21", orderNo: "26-10555", fileName: "出荷作業指図書_26.08.21_26-10555-0(1).pdf", url: "https://drive.google.com/file/d/1dnANgjr7EHBN-hptgFkj3XRDqky5DNfo/view?usp=drivesdk" },
  { date: "08/21", orderNo: "26-50284", fileName: "出荷作業指図書_26.08.21_26-50284-0(2).pdf", url: "https://drive.google.com/file/d/1-3S5bFHPs5QXZjI4k1fx_qTaxewxfeAq/view?usp=drivesdk" },
  { date: "08/21", orderNo: "26-30392", fileName: "出荷作業指図書_26.08.21_26-30392-0(3).pdf", url: "https://drive.google.com/file/d/1tVVQsCexqL5vsflm7GgTVndesZ76l_xH/view?usp=drivesdk" },
  { date: "08/21", orderNo: "26-60556", fileName: "出荷作業指図書_26.08.21_26-60556-0(3).pdf", url: "https://drive.google.com/file/d/1VGihqtWJxEZXpSFWSRcM4IFJ9PY2YP64/view?usp=drivesdk" },
  { date: "08/21", orderNo: "26-30389", fileName: "出荷作業指図書_26.08.21_26-30389-0(1).pdf", url: "https://drive.google.com/file/d/12enlFod8p-yofBzuCPCFjNt8za1P8_k8/view?usp=drivesdk" },
];
const SHIPPING_TOTAL_FALLBACK = 202;   // 8月分フォルダの総件数（重複バージョン除去後）
const SHIPPING_TODAY_FALLBACK = 0;     // 本日分件数

// 受注出荷計画表（8/6受注終了分）GAS実機確認前の実データ。共有ドライブから日次取得予定
const ORDERPLAN_TOTAL_FALLBACK = 274;  // 総受注件数（未出荷含む全件）
const ORDERPLAN_BYSIZE_FALLBACK = [
  { label: "2K",         count: 0 },
  { label: "5K",         count: 10 },
  { label: "8K",         count: 34 },
  { label: "10K",        count: 114 },
  { label: "20K(三部軽量)", count: 70 },
  { label: "20K(直付)",   count: 4120 },
  { label: "30K",        count: 140 },
  { label: "50K(軽量型)", count: 3762 },
  { label: "50K(S)",     count: 0 },
];
const ORDERPLAN_RECENT_FALLBACK = [
  { date: "26/08/07", orderNo: "26-60562", name: "71L(30kg)LPガス容器(把手付)", qty: 30, dest: "りゅうせき" },
  { date: "26/08/07", orderNo: "26-10065", name: "新軽量118L(50kg)LPガス容器", qty: 100, dest: "甲賀協同ガス" },
  { date: "26/08/07", orderNo: "26-10066", name: "新軽量47L(20kg)LPガス容器", qty: 50, dest: "甲賀協同ガス" },
  { date: "26/08/07", orderNo: "26-60573", name: "新軽量47L(20kg)LPガス容器", qty: 10, dest: "㈱エネライフ長崎" },
];

// 配車・本日出荷（トラック運行スケジュール）GAS実機で確認済みの実データ
const DISPATCH_DATE_FALLBACK = "8/6";
const DISPATCH_SHIPMENTS_FALLBACK = [
  { vehicle: "10t平", company: "浅津運送 自社便", destination: "福岡県田川市", orderNo: null },
  { vehicle: "4t平標準", company: "浅津運送 自社便", destination: "愛知県豊川市", orderNo: null },
  { vehicle: "10t平", company: "浅津運送 庸車便", destination: "群馬県伊勢崎市 (7000L竪×2)", orderNo: null },
];

// 在庫照会CSV（8/6分）の集計。GAS実機で確定した実データ
const INVENTORY_FALLBACK = [
  { size: "50k", label: "50kg 容器", total: 1429, tone: "ok" },
  { size: "20k", label: "20kg 容器", total: 4682, tone: "ok" },
];
const INV_TOTAL_FALLBACK = 6111;

// 製造年の内訳（在庫の新しさ / 古いロットの滞留チェック）※全在庫
const INV_BY_YEAR_FALLBACK = [
  { year: "2026年 製造", count: 6101 },
  { year: "2025年 製造", count: 10 },
];
const OLDEST_KOKUIN_FALLBACK = "'25/04"; // 最古の刻印月（50k）

/* ---------- 小さな部品 ---------- */
function Dot({ tone }) {
  return <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: TONE[tone].dot }} />;
}

function Chip({ tone, children }) {
  const t = TONE[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${t.bg} ${t.text}`}>
      <Dot tone={tone} />{children}
    </span>
  );
}

function Card({ children, className = "", style, "data-card": dataCard }) {
  // data-card は「カードへ飛ぶ」の目印（野外置場タブ）。広げる書き方（{...rest}）はこのビルドで使えない
  return (
    <div data-card={dataCard} className={`bg-white rounded-xl border border-slate-200 shadow-sm ${className}`} style={style}>{children}</div>
  );
}

/* 見出しをタップして中身を畳めるようにする共通の枠。
   ★ 中身は外さずに隠す。外すと中の状態（選んでいた日・開いていた表など）が
     消えて、開き直したときに初期状態に戻ってしまう。
   ★ 畳んでいる間も closedNote を出す。何も見えなくなると畳んだ意味が無い。 */
/* ★ 12/5 たたんだ・開いたは端末で覚えておく（見出しごと）。次に開いたときも同じ形で出る。覚えられなくても動く */
const FOLD_KEY = "nodaFold";
const foldLoad_ = () => { try { return JSON.parse(localStorage.getItem(FOLD_KEY) || "{}") || {}; } catch (e) { return {}; } };
const foldSave_ = (title, open) => {
  try { const m = foldLoad_(); m[title] = open ? 1 : 0; localStorage.setItem(FOLD_KEY, JSON.stringify(m)); } catch (e) { /* 覚えられなくても動く */ }
};
function Collapsible({ title, note, closedNote, tone, defaultOpen, openSignal, remember, children }) {
  // remember={false}：たたんだことを覚えず、開くたびに defaultOpen で出す
  const keep = remember !== false && typeof title === "string";
  const [open, setOpenRaw] = useState(() => {
    const m = keep ? foldLoad_() : {};
    return keep && title in m ? m[title] === 1 : defaultOpen !== false;
  });
  const setOpen = (v) => { setOpenRaw(v); if (keep) foldSave_(title, v); };
  // 外から開かせる（敷地図の「ここから移動」で、たたんであった在庫の動きを開く）
  useEffect(() => { if (openSignal) setOpenRaw(true); }, [openSignal]);
  const isCard = tone === "card";
  return (
    <div>
      <button onClick={() => setOpen(!open)}
        className={`w-full text-left flex items-baseline gap-2 ${isCard ? "mb-2" : "mb-3"}`}
        style={{ background: "none", border: "none", padding: 0 }}>
        <span className={`text-sm font-bold shrink-0 ${isCard ? "" : "tracking-wide"}`}
          style={{ color: isCard ? NAVY : "#1e293b" }}>{title}</span>
        <span className={`${isCard ? "text-[10px]" : "text-xs"} text-slate-400 truncate`}>
          {open ? note : (closedNote || note)}
        </span>
        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>
          {open ? "たたむ ▲" : "ひらく ▼"}
        </span>
      </button>
      <div style={{ display: open ? undefined : "none" }}>{children}</div>
    </div>
  );
}

/* ★ 12/5 長い説明は「使い方」でたたんでおく（いつも出ていると画面が長く、読まれない） */
function Help({ children, label }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-1.5" data-help="1">
      <button type="button" onClick={() => setOpen(!open)} className="text-[11px] font-semibold"
        style={{ background: "none", border: "none", padding: 0, color: NAVY }}>{open ? "▲ " : "？ "}{label || "使い方"}</button>
      {open && <div className="text-[11px] rounded-md px-2 py-1.5 mt-1" style={{ background: "#f8fafc", color: VIZ.ink2 }}>{children}</div>}
    </div>
  );
}

function SectionTitle({ children, note }) {
  return (
    <div className="flex items-baseline justify-between mb-3">
      <h2 className="text-sm font-bold text-slate-800 tracking-wide">{children}</h2>
      {note && <span className="text-xs text-slate-400">{note}</span>}
    </div>
  );
}

/* ---------- アームの出荷予定 ---------- */
/* ★ 中身は「アーム出荷明細pdf生成」が書き出したJSONそのもの。
     落合さんが見ているPDFと同じ内容を、日ごとにたためる形で出す。
   ★ トラック（どの便で運ぶか）はまだどこにも無いので出していない。
     決まったら、この日の見出しの横に足せる形にしてある。 */
/* amingの段階（刻印を撮って記録するアプリ「aming」の記録から）。
   ★ 呼び方と絞り込みはamingの一覧と同じにする。現場はamingで見ているので、言葉がずれると迷う。 */
const AMING_STAGE = {
  未: { label: "未塗装", bg: "#fef3c7", fg: "#b45309" },
  塗装完了: { label: "塗装済", bg: "#dbeafe", fg: "#1d4ed8" },
  塗装後チェック済: { label: "修正済", bg: "#dcfce7", fg: "#15803d" },
  要処置: { label: "要処置", bg: "#fee2e2", fg: "#b91c1c" },
  出荷済: { label: "出荷済", bg: "#f1f5f9", fg: "#64748b" },
};
const AMING_FILTERS = {
  全部: () => true,
  未塗装: (r) => !r.painted,
  塗装済: (r) => !!r.painted,
  未塗装後修正: (r) => !r.fixed,
  塗装後修正済: (r) => !!r.fixed,
};

function ArmPlan({ plan }) {
  const allDays = (plan && plan.days) || [];
  // 一番近い日だけ開けておく。全部開くとスクロールが終わらない。
  const [openDate, setOpenDate] = useState(null);
  const [flt, setFlt] = useState("全部");
  const hasAming = !!(plan && plan.aming);
  const f = (hasAming && AMING_FILTERS[flt]) || AMING_FILTERS.全部;
  // 絞り込んだら、該当が1本も無い日は出さない
  const days = allDays.map((g) => ({ ...g, shownRows: g.rows.filter(f) }))
    .filter((g) => flt === "全部" || g.shownRows.length > 0);
  const allRows = allDays.reduce((a, g) => a.concat(g.rows), []);
  /* ★ 12/13 落合さん「数の出し方がわかりにくい」：塗装後修正（タップ）の記録がamingに1本も無いあいだは
       「未塗装後修正 305・塗装後修正済 0」が全部と同じ数になるだけなので、修正の絞り込みは出さない */
  const hasFix = allRows.some((r) => r.fixed || r.stage === "要処置" || r.stage === "塗装後チェック済");
  const fltKeys = Object.keys(AMING_FILTERS).filter((k) => hasFix || (k !== "未塗装後修正" && k !== "塗装後修正済"));
  const shown = openDate == null ? (days[0] && days[0].date) : openDate;

  if (plan && plan.error) {
    return <p className="text-xs text-slate-500">{errMsg_(plan.error)}</p>;
  }
  if (allDays.length === 0) {
    return <p className="text-xs text-slate-500">直近1か月の出荷予定はありません。</p>;
  }

  return (
    <div>
      {plan.stale && (
        <p className="text-[11px] mb-2" style={{ color: "#b45309" }}>
          元のExcel（{plan.sourceName}）のほうが新しいので、この予定は1つ前の版かもしれません。
        </p>
      )}
      {/* ★ 機種別の内訳。どの機種が何台あるのかは日をひとつずつ開かないと
             分からなかったので、まとめてここに出す。数え方は実績（アーム
             月別出荷）と同じで、13ton仕上げ・13ton ｼｮｰﾄ は 13ton にまとめる。 */}
      {plan.byKind && plan.byKind.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {plan.byKind.map((k) => (
            <span key={k.名} className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md bg-slate-100">
              <span className="text-[11px]" style={{ color: VIZ.ink2 }}>{k.名}</span>
              <span className="text-[12px] font-bold tabular-nums" style={{ color: NAVY }}>{k.台数}</span>
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[11px] text-slate-400">
          {plan.snapshotAt ? plan.snapshotAt + " 時点" : ""}
        </span>
        {plan.amingUrl && (
          <a href={plan.amingUrl} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-white ml-auto"
            style={{ background: "#00A7B5", textDecoration: "none" }}>
            amingを開く
          </a>
        )}
        {plan.pdfUrl && (
          <a href={plan.pdfUrl} target="_blank" rel="noopener noreferrer"
            className={"inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-white" + (plan.amingUrl ? "" : " ml-auto")}
            style={{ background: "#2563eb", textDecoration: "none" }}>
            <FileText size={11} />明細PDF
          </a>
        )}
      </div>

      {plan.amingError && (
        <p className="text-[11px] mb-2" style={{ color: "#b45309" }}>{plan.amingError}</p>
      )}
      {hasAming && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {fltKeys.map((k) => {
            const on = k === flt;
            return (
              <button key={k} onClick={() => setFlt(k)}
                className="inline-flex items-baseline gap-1 px-2 py-1 rounded-md text-[11px] font-semibold"
                style={{ background: on ? "#00A7B5" : "#f1f5f9", color: on ? "#fff" : VIZ.ink2, border: "none" }}>
                {k}
                <span className="tabular-nums">{allRows.filter(AMING_FILTERS[k]).length}</span>
              </button>
            );
          })}
        </div>
      )}
      {days.length === 0 && <p className="text-xs text-slate-500 py-2">該当なし</p>}

      <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
        {days.map((g) => {
          const open = g.date === shown;
          return (
            <div key={g.date}>
              <button onClick={() => setOpenDate(open ? "" : g.date)}
                className="w-full text-left px-3 py-2 flex items-baseline gap-2"
                style={{ background: "none", border: "none" }}>
                <span className="text-sm font-bold tabular-nums shrink-0" style={{ color: NAVY }}>
                  {g.label}
                </span>
                <span className="text-[11px] text-slate-400 shrink-0">({g.weekday})</span>
                <span className="text-sm font-bold tabular-nums shrink-0">{g.count}</span>
                <span className="text-[10px] text-slate-400 shrink-0">台</span>
                {/* ★ 日の見出しは塗装完了の本数（落合さん 10/25：修正済ではなく塗装完了を出す）。
                     12/13 呼び方を行の印（塗装済・未塗装）とそろえ、残りを「未塗装 n」で出す */}
                {hasAming && (
                  <span className="text-[10px] tabular-nums shrink-0 px-1 rounded"
                    style={{ background: g.paintedN >= g.count ? "#dcfce7" : "#f1f5f9", color: g.paintedN >= g.count ? "#15803d" : VIZ.ink2 }}>
                    塗装済 {g.paintedN || 0}/{g.count}
                  </span>
                )}
                {hasAming && g.count - (g.paintedN || 0) > 0 && (
                  <span className="text-[10px] font-semibold tabular-nums shrink-0 px-1 rounded"
                    style={{ background: AMING_STAGE.未.bg, color: AMING_STAGE.未.fg }}>
                    未塗装 {g.count - (g.paintedN || 0)}
                  </span>
                )}
                <span className="text-[10px] text-slate-400 truncate">
                  {g.byDest.map((x) => x.名 + " " + x.台数).join("・")}
                </span>
                <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>
                  {open ? "▲" : "▼"}
                </span>
              </button>
              <div style={{ display: open ? undefined : "none" }}>
                {g.shownRows.map((r, i) => (
                  <div key={r.key || i} className="px-3 py-1.5 border-t border-slate-100"
                    style={{ background: r.is13 ? "#fefce8" : undefined }}>
                    <span className="flex items-baseline gap-2">
                      <span className="text-[13px] font-semibold" style={{ color: VIZ.ink }}>
                        {r.kiki}{r.kishu ? " " + r.kishu : ""}
                      </span>
                      <span className="text-[13px] tabular-nums" style={{ color: VIZ.ink2 }}>
                        {r.go ? r.go + "号機" : ""}
                      </span>
                      {r.info && (
                        <span className="text-[10px] px-1 rounded bg-slate-100 shrink-0"
                          style={{ color: VIZ.ink2 }}>{r.info}</span>
                      )}
                      {hasAming && r.stage && AMING_STAGE[r.stage] && (
                        <span className="text-[10px] font-semibold px-1 rounded shrink-0"
                          style={{ background: AMING_STAGE[r.stage].bg, color: AMING_STAGE[r.stage].fg }}>
                          {AMING_STAGE[r.stage].label}{r.stage === "塗装後チェック済" && r.by ? "・" + r.by : ""}
                        </span>
                      )}
                      <span className="text-[10px] ml-auto shrink-0" style={{ color: VIZ.ink2 }}>
                        {r.dest}
                      </span>
                    </span>
                    <span className="block text-[11px]" style={{ color: VIZ.muted }}>
                      {r.zu}{r.spec ? "　" + r.spec : ""}
                      {r.insp ? "　検査 " + r.insp : "　検査まだ"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- 生産の流れ（未受検 → 受検済 → 入庫済 → 出荷済） ---------- */
/* ★ 出荷は人が押さない。指図書の容器Noと突き合わせて自動で引く。
     押し忘れで数字がずれるのを防ぐため（落合さんの指示）。 */
const LOT_TONE = {
  未受検: { bg: "#fef3c7", fg: "#b45309" },
  受検済: { bg: "#dbeafe", fg: "#1d4ed8" },
  入庫済: { bg: "#dcfce7", fg: "#15803d" },
  出荷済: { bg: "#f1f5f9", fg: "#64748b" },
};

/* 生産計画（当日ぶんと当月ぶん）。
   ★ 置場の話と並べる意味
     「今日どれだけ作るか」が分かると、置場に入る余地があるかをその場で判断できる。
     置場の本数だけ見ていても、今日の入荷ぶんは読めない。 */
/* 計画の工場名・サイズ → 実績のサイズ（50k工場 → 50kg）。当てられなければ '' */
function planSizeOf_(name) { const m = String(name || "").match(/(20|30|50)/); return m ? m[1] + "kg" : ""; }
/* 実績を計画と並べる1行（2026/11/01 落合さん「重量転記アプリのログで生産数がわかる」） */
function ActualLine({ n, plan }) {
  if (n == null) return null;
  const rate = plan > 0 ? n / plan : null;
  return (
    <span data-actual="1" className="block text-[11px] tabular-nums font-semibold" style={{ color: rate != null && rate >= 1 ? "#15803d" : VIZ.ink }}>
      実績 {vizComma(n)}本{rate != null ? "（" + Math.round(rate * 100) + "%）" : ""}
    </span>
  );
}

function ProdPlanCard({ plan, actual }) {
  if (!plan) return <p className="text-xs text-slate-500 py-2">読み込み中…</p>;
  if (plan.error) return <p className="text-xs text-amber-700 py-2">{errMsg_(plan.error)}</p>;
  const d = plan.daily || {};
  const m = plan.monthly || {};
  const 工場 = d.工場 || [];
  const 月行 = m.行 || [];
  /* 実績は重量転記アプリで量った本数（1時間おきに取り込む）。今日のぶんの計画を出しているときだけ並べる */
  const act = actual && !actual.error ? actual : null;
  const todayAct = (size) => (act && d.今日 && size ? ((act.today && act.today[size]) || 0) : null);
  const monthAct = (size) => {
    if (!act || !size || !m.月) return null;
    const mm = (act.months || []).find((x) => x.月 === m.月);
    return mm ? (mm[size] || 0) : 0;
  };

  return (
    <div>
      {/* ---- 当日 ---- */}
      <span className="flex items-baseline gap-2 mb-1">
        <span className="text-[11px] font-semibold" style={{ color: VIZ.ink2 }}>
          当日計画{d.日付ラベル ? "　" + d.日付ラベル : ""}
        </span>
        {/* ★ 今日のファイルが無い日がある（休日・作成前）。黙って前の日を出すと
               今日の計画だと思ってしまうので、いつのぶんかを必ず言う */}
        {/* ★ 明日のぶんは前の日の夕方に置かれる。今日のぶんがあれば今日を出し、
               休日など今日のぶんが無い日は次の稼働日のぶんを出す（サーバで選ぶ） */}
        {d.fileDate && !d.今日 && (
          <span className="text-[10px]" style={{ color: "#b45309" }}>
            {d.区分 === "次"
              ? "今日のぶんはありません（次の稼働日 " + d.fileDate + " のぶん）"
              : "今日のぶんはまだありません（" + d.fileDate + " のぶん）"}
          </span>
        )}
      </span>
      {d.error ? (
        <p className="text-xs text-amber-700 py-1">{errMsg_(d.error)}</p>
      ) : 工場.length === 0 ? (
        <p className="text-xs text-slate-500 py-1">当日計画がありません。</p>
      ) : (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {工場.map((p) => (
            <span key={p.工場} className="px-2 py-1 rounded-md" style={{ background: "#f1f5f9" }}>
              {/* ★ どの工程の数かを添える。工場ごとに採った工程が違うことがある
                     （処理の行が無い工場は最後の工程で代えている） */}
              <span className="block text-[10px]" style={{ color: VIZ.ink2 }}>
                {p.工場}{p.基準 ? "　" + p.基準 : ""}
              </span>
              <span className="block text-[15px] font-bold tabular-nums" style={{ color: NAVY }}>
                {vizComma(p.計画数)}<span className="text-[10px] font-normal"> 本</span>
              </span>
              {/* ★ 元の表で1つの欄に数が並んでいた（例「100　200　1100」）。
                     足した数だけだと元の表と見比べられないので、並びを添える */}
              {p.内訳 && (
                <span className="block text-[10px] tabular-nums" style={{ color: VIZ.ink2 }}>
                  {p.内訳.map(vizComma).join("＋")}
                </span>
              )}
              <span className="block text-[10px] tabular-nums" style={{ color: VIZ.muted }}>
                社員{p.社員} 協力{p.協力}
              </span>
              <ActualLine n={todayAct(planSizeOf_(p.工場))} plan={p.計画数} />
            </span>
          ))}
        </div>
      )}
      {/* 工程ごとの内訳。同じ本数が流れるので、上の数字は工程の最大 */}
      {工場.length > 0 && (
        <span className="block text-[10px] mb-2" style={{ color: VIZ.muted }}>
          {工場.map((p) => p.工場 + "：" +
            p.工程.map((x) => x.工程 + " " +
              (x.内訳 ? x.内訳.map(vizComma).join("＋") + "＝" : "") + vizComma(x.計画数)).join("・")).join("　")}
        </span>
      )}

      {/* ---- 当月 ---- */}
      <span className="flex items-baseline gap-2 mb-1">
        <span className="text-[11px] font-semibold" style={{ color: VIZ.ink2 }}>
          当月計画{m.月 ? "　" + Number(m.月.slice(0, 4)) + "年" + Number(m.月.slice(5, 7)) + "月" : ""}
        </span>
        {m.仮 && (
          <span className="text-[10px] px-1 rounded"
            style={{ background: "#fef3c7", color: "#b45309" }}>仮</span>
        )}
      </span>
      {m.error ? (
        <p className="text-xs text-amber-700 py-1">{errMsg_(m.error)}</p>
      ) : 月行.length === 0 ? (
        <p className="text-xs text-slate-500 py-1">当月計画がありません。</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {月行.map((x) => (
            <span key={x.サイズ} className="px-2 py-1 rounded-md" style={{ background: "#f1f5f9" }}>
              <span className="block text-[10px]" style={{ color: VIZ.ink2 }}>{x.サイズ}</span>
              <span className="block text-[15px] font-bold tabular-nums" style={{ color: NAVY }}>
                {vizComma(x.月計)}<span className="text-[10px] font-normal"> 本</span>
              </span>
              <ActualLine n={monthAct(planSizeOf_(x.サイズ))} plan={x.月計} />
            </span>
          ))}
          <span className="px-2 py-1 rounded-md" style={{ background: "#e2e8f0" }}>
            <span className="block text-[10px]" style={{ color: VIZ.ink2 }}>合計</span>
            <span className="block text-[15px] font-bold tabular-nums" style={{ color: NAVY }}>
              {vizComma(m.合計)}<span className="text-[10px] font-normal"> 本</span>
            </span>
          </span>
        </div>
      )}

      {act && (
        <span className="block text-[10px] mt-2" style={{ color: VIZ.ink2 }}>
          実績は重量転記アプリで量った本数（欠番・底黒は数えない）{act.syncedAt ? "。" + act.syncedAt.slice(5).replace("-", "/") + " 取込" : ""}
          {act.today && act.today.その他 > 0 ? "。ほかに置場の無いサイズ " + vizComma(act.today.その他) + "本" : ""}
        </span>
      )}
      <span className="block text-[10px] mt-2" style={{ color: VIZ.muted }}>
        {d.fileName ? "当日：" + d.fileName : ""}
        {m.fileName ? "　当月：" + m.fileName : ""}
      </span>
      <span className="flex flex-wrap gap-3 mt-1">
        {d.fileUrl && (
          <a href={d.fileUrl} target="_blank" rel="noreferrer"
            className="text-[11px] underline" style={{ color: NAVY }}>当日計画を開く</a>
        )}
        {m.fileUrl && (
          <a href={m.fileUrl} target="_blank" rel="noreferrer"
            className="text-[11px] underline" style={{ color: NAVY }}>当月計画を開く</a>
        )}
      </span>
    </div>
  );
}

const LOT_AUTO_WHO = "（自動：重量転記）";
/* 20kg のバラ（パレット28本の側）を置く置場。サーバの WLOG_CONFIG.PALLET20.BARA_PLACES と合わせる */
const LOT_BARA_PLACES = ["11", "19", "18"];
const LOT_FULL_PLACES = ["15"];   // 20kgの満タン（パレット72本）を置く所
/* 状態の見せ方（11/14 落合さん）：成績表をメールで送ったら「生産・未受検」、2営業日後に受検を受けて「受検済・未入庫」、置場に置いて入庫済 */
function lotStateLabel_(s) { return s === "未受検" ? "生産・未受検" : s === "受検済" ? "受検済・未入庫" : s; }
/* 11/4 落合さん「このログ長くて見にくい」：生産の流れのロット一覧で、もう何もしなくてよい入庫済・出荷済は1行にする。
   重量転記から自動でできた20kgの満タン・バラは、同じ成績表（100本の組）のものを1行にまとめる。
   未受検・受検済（ボタンを押すもの）はカードのまま（純関数） */
function lotListItems_(lots) {
  const out = [], idx = {};
  (lots || []).forEach((l) => {
    if (l.状態 !== "入庫済" && l.状態 !== "出荷済") { out.push({ key: "c" + l.ロットID, lots: [l] }); return; }
    const a = Number(l.容器No開始);
    const k = l.登録者 === LOT_AUTO_WHO && a > 0
      ? "g" + [l.状態, l.容器接頭辞, l.サイズ, Math.floor((a - 1) / 100)].join("|")
      : "l" + l.ロットID;
    if (idx[k] != null) { out[idx[k]].lots.push(l); return; }
    idx[k] = out.length;
    out.push({ key: k, line: true, lots: [l] });
  });
  out.forEach((it) => {
    if (!it.line) return;
    const ls = it.lots.slice().sort((x, y) => Number(x.容器No開始) - Number(y.容器No開始));
    it.lots = ls;
    const pre = ls[0].容器接頭辞 || "";
    const hi = ls.reduce((m, x) => (Number(x.容器No終了) > Number(m.容器No終了) ? x : m), ls[0]);
    it.label = pre + ls[0].容器No開始 + "〜" + (hi.容器No終了 || "");
    it.qty = ls.reduce((m, x) => m + (x.状態 === "出荷済" ? x.本数 : x.本数 - (x.出荷済本数 || 0)), 0);
    it.where = ls.map((x) => {
      const part = /満タン/.test(x.備考 || "") ? "満タン" : /バラ/.test(x.備考 || "") ? "バラ" : "";
      const at = x.状態 === "出荷済" ? (x.出荷日 ? lotMd_(x.出荷日) + " 出荷" : "出荷") : (x.置場番号 ? "→" + x.置場番号 + (ls.length === 1 && x.置場名 ? " " + x.置場名 : "") : "");
      return (ls.length > 1 ? part + x.本数 : "") + at;
    }).join("・");
  });
  return out;
}
function lotMd_(d) { const s = String(d || ""); return s.length >= 10 ? Number(s.slice(5, 7)) + "/" + Number(s.slice(8, 10)) : s; }

/* ★ 11/19 落合さん「前もって置場の番号を指定できるようにしたい」（両方）：
     いつもの置場（サイズ・区分ごと）と、入力中の成績表ごとの置場。成績表ごとが先。
     ロットができたとき（毎時の取込）、決めてある置場に自動で「置場に置く」（状態は生産・未受検のまま）。 */
function PlacePlan({ locations }) {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [rg, setRg] = useState({ size: "50kg", lo: "", hi: "", part: "", no: "" });
  const run = (fn, arg, done) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setMsg("サーバにつながっていません"); return; }
    google.script.run.withSuccessHandler((r) => { setBusy(""); done(r); })
      .withFailureHandler((e) => { setBusy(""); setMsg("できませんでした：" + errMsg_(e)); })[fn](arg);
  };
  useEffect(() => { if (open && !plan) run("getPlacePlan", undefined, (r) => setPlan(r)); }, [open]);
  const save = (key, no) => {
    setBusy(key); setMsg("");
    run("setPlacePlan", { key, no }, (r) => { if (r && r.error) setMsg(r.error); else { setPlan(r); setMsg("保存しました"); } });
  };
  // ★ 11/22 ボードと同じ書き方：番号（上3桁）の範囲で決める
  const addRange = () => {
    const lo = String(rg.lo).trim(), hi = String(rg.hi).trim() || lo;
    if (!/^\d{1,3}$/.test(lo) || !/^\d{1,3}$/.test(hi)) { setMsg("番号は3けたまでの数字で入れてください（例 822）"); return; }
    if (Number(lo) > Number(hi)) { setMsg("はじめ ≦ おわり にしてください"); return; }
    if (!rg.no) { setMsg("置場を選んでください"); return; }
    const key = "番号|" + rg.size + "|" + Number(lo) + "-" + Number(hi) + "|" + (rg.size === "20kg" ? rg.part : "");
    save(key, rg.no);
    setRg(Object.assign({}, rg, { lo: "", hi: "" }));
  };
  const locName = (no) => { const l = (locations || []).find((x) => String(x.no) === String(no)); return l ? l.no + " " + l.name : no; };
  const sel = (key, no, emptyLabel) => (
    <select value={no || ""} disabled={busy === key} data-plan-key={key} onChange={(e) => save(key, e.target.value)}
      className="text-[12px] px-1.5 py-1 rounded-md border border-slate-300 bg-white" style={{ maxWidth: 210 }}>
      <option value="">{emptyLabel}</option>
      {(locations || []).map((l) => <option key={l.no} value={l.no}>{l.no} {l.name}{l.position ? "（" + l.position + "）" : ""}</option>)}
    </select>
  );
  const pad = (n, w) => { const t = String(n); return t.length >= (w || 0) ? t : "0".repeat(w - t.length) + t; };
  return (
    <div className="mb-2 rounded-md border border-slate-200" data-place-plan="1">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left flex items-baseline gap-2 px-2.5 py-1.5" style={{ background: "#f8fafc", border: "none" }}>
        <span className="text-[12px] font-bold" style={{ color: NAVY }}>置場の予定</span>
        <span className="text-[10px] text-slate-500">前もって置場を決めておく</span>
        <span className="ml-auto text-[11px]" style={{ color: NAVY }}>{open ? "たたむ ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <div className="px-2.5 py-2 space-y-2">
          {!plan && <p className="text-[11px] text-slate-500">読み込み中…</p>}
          {plan && plan.error && <p className="text-[11px] text-amber-700">{errMsg_(plan.error)}</p>}
          {plan && (
            <div>
              <div className="text-[11px] font-semibold mb-1" style={{ color: VIZ.ink2 }}>いつもの置場</div>
              {(plan.defaults || []).map((d) => (
                <div key={d.key} data-plan-default={d.key} className="flex items-center gap-2 py-0.5">
                  <span className="text-[12px] font-semibold" style={{ color: VIZ.ink, minWidth: 82 }}>{d.size}{d.part ? " " + d.part : ""}</span>
                  {sel(d.key, d.no, "決めない（その都度選ぶ）")}
                </div>
              ))}
            </div>
          )}
          {plan && (
            <div data-plan-ranges="1">
              <div className="text-[11px] font-semibold mb-1" style={{ color: VIZ.ink2 }}>番号で決める（ボードと同じ。822 → 82201〜82300）　いつもの置場より先</div>
              {(plan.ranges || []).length === 0 && <p className="text-[11px] text-slate-500">まだありません。先の番号も決められます。</p>}
              {(plan.ranges || []).map((r) => (
                <div key={r.key} data-plan-range={r.key} className="flex items-center gap-2 py-0.5">
                  <span className="text-[12px] font-semibold tabular-nums" style={{ color: VIZ.ink, minWidth: 130 }}>{r.size}{r.part ? " " + r.part : ""}　{r.lo === r.hi ? pad(r.lo, 3) : pad(r.lo, 3) + "〜" + pad(r.hi, 3)}</span>
                  <span className="text-[12px]" style={{ color: VIZ.ink2 }}>→ {locName(r.no)}</span>
                  <button type="button" disabled={busy === r.key} onClick={() => save(r.key, "")} data-plan-range-del={r.key}
                    className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white" style={{ marginLeft: "auto", color: "#b45309" }}>消す</button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-1.5 mt-1 border-t border-slate-100" style={{ paddingTop: 6 }} data-plan-range-form="1">
                <select value={rg.size} onChange={(e) => setRg(Object.assign({}, rg, { size: e.target.value }))} data-plan-range-size="1" className="text-[12px] px-1.5 py-1 rounded-md border border-slate-300 bg-white tabular-nums">
                  <option value="50kg">50kg</option><option value="20kg">20kg</option><option value="30kg">30kg</option>
                </select>
                <input type="text" inputMode="numeric" placeholder="822" value={rg.lo} onChange={(e) => setRg(Object.assign({}, rg, { lo: e.target.value }))} data-plan-range-lo="1" className="text-[12px] px-1.5 py-1 rounded-md border border-slate-300 bg-white tabular-nums" style={{ width: 56 }} />
                <span className="text-[12px] text-slate-500">〜</span>
                <input type="text" inputMode="numeric" placeholder="825" value={rg.hi} onChange={(e) => setRg(Object.assign({}, rg, { hi: e.target.value }))} data-plan-range-hi="1" className="text-[12px] px-1.5 py-1 rounded-md border border-slate-300 bg-white tabular-nums" style={{ width: 56 }} />
                {rg.size === "20kg" && (
                  <select value={rg.part} onChange={(e) => setRg(Object.assign({}, rg, { part: e.target.value }))} data-plan-range-part="1" className="text-[12px] px-1.5 py-1 rounded-md border border-slate-300 bg-white tabular-nums">
                    <option value="">満タン・バラ</option><option value="満タン">満タン</option><option value="バラ">バラ</option>
                  </select>
                )}
                <select value={rg.no} onChange={(e) => setRg(Object.assign({}, rg, { no: e.target.value }))} data-plan-range-no="1" className="text-[12px] px-1.5 py-1 rounded-md border border-slate-300 bg-white tabular-nums" style={{ maxWidth: 170 }}>
                  <option value="">置場を選ぶ</option>
                  {(locations || []).map((l) => <option key={l.no} value={l.no}>{l.no} {l.name}{l.position ? "（" + l.position + "）" : ""}</option>)}
                </select>
                <button type="button" onClick={addRange} data-plan-range-add="1" className="text-[12px] font-semibold px-3 py-1 rounded-md text-white" style={{ background: NAVY, border: "none" }}>決める</button>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">おわりを空けると1つだけ（例 822）。</p>
            </div>
          )}
          {plan && (
            <div>
              <div className="text-[11px] font-semibold mb-1" style={{ color: VIZ.ink2 }}>成績表ごと（入力中）　決めるといつもの置場より先</div>
              {(plan.wlots || []).length === 0 && <p className="text-[11px] text-slate-500">入力中の成績表はありません。</p>}
              {(plan.wlots || []).map((w) => (
                <div key={w.id} data-plan-wlot={w.id} className="py-1 border-t border-slate-100">
                  <div className="text-[12px] font-semibold tabular-nums" style={{ color: VIZ.ink }}>{w.pre}{pad(w.a, w.width)}〜{pad(w.b, w.width)}　<span className="text-[11px] font-normal text-slate-500">{w.kind}</span></div>
                  {w.parts.map((p) => (
                    <div key={p.key} className="flex items-center gap-2 py-0.5">
                      {p.part && <span className="text-[11px]" style={{ color: VIZ.ink2, minWidth: 40 }}>{p.part}</span>}
                      {sel(p.key, p.no, p.def ? (p.defFrom === "番号" ? "番号で決めた置場（" : "いつもの置場（") + locName(p.def) + "）" : "決めない（その都度選ぶ）")}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
          {msg && <p className="text-[11px] font-semibold" style={{ color: /できません|ません|おかしい/.test(msg) ? "#b45309" : "#15803d" }}>{msg}</p>}
        </div>
      )}
    </div>
  );
}

function ProdLotCard({ data, types, locations, onAdd, onInspect, onStockIn, onCancel, onPlace, onPlaceBara, onHold, saving }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(null);
  const [pickFor, setPickFor] = useState(null);   // 入庫先を選んでいるロット
  const [cancelFor, setCancelFor] = useState(null);   // 取り消そうとしているロット
  const [filter, setFilter] = useState("");
  const [openLines, setOpenLines] = useState({});   // 1行にまとめた入庫済のロットのうち開いているもの
  const toggleLine = (k) => setOpenLines((o) => Object.assign({}, o, { [k]: !o[k] }));

  const lots = (data && data.lots) || [];
  const t = (data && data.totals) || null;
  const today = (() => {
    const d = new Date(), p = (n) => (n < 10 ? "0" + n : String(n));
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  })();

  const typeList = (types && types.types) || [];
  const openAdd = () => {
    setForm({ 生産日: today, 機種コード: typeList.length > 0 ? typeList[0].コード : "",
              接頭辞: "", 開始: "", 終了: "", 置場: "", 備考: "" });
    setAdding(true);
  };
  const pickedType = form ? typeList.filter((t) => t.コード === form.機種コード)[0] : null;
  // 本数はここでも見せる。登録してから違うと気づくのは遅い
  const count = (() => {
    if (!form) return null;
    const a = Number(form.開始), b = Number(form.終了);
    if (!form.開始 || !form.終了 || isNaN(a) || isNaN(b) || b < a) return null;
    return b - a + 1;
  })();

  const shown = filter ? lots.filter((l) => l.状態 === filter) : lots;
  /* 1つのロットのカード（未受検・受検済はいつも、入庫済・出荷済は1行をタップしたとき） */
  const renderLot = (l) => {
            const tone = LOT_TONE[l.状態] || LOT_TONE.未受検;
            const nokori = l.本数 - l.出荷済本数;
            return (
              <div key={l.ロットID} className="px-3 py-2">
                <span className="flex items-baseline gap-2">
                  <span className="text-[10px] px-1 rounded shrink-0"
                    style={{ background: tone.bg, color: tone.fg }}>{lotStateLabel_(l.状態)}</span>
                  <span className="text-[13px] font-semibold" style={{ color: VIZ.ink }}>
                    {l.サイズ || (l.機種コード ? "#" + l.機種コード : "—")}
                  </span>
                  <span className="text-[13px] tabular-nums" style={{ color: VIZ.ink }}>
                    {vizComma(nokori)}<span className="text-[10px]"> 本</span>
                  </span>
                  {l.出荷済本数 > 0 && l.状態 !== "出荷済" && (
                    <span className="text-[10px]" style={{ color: VIZ.muted }}>
                      （{vizComma(l.出荷済本数)}本 出荷済）
                    </span>
                  )}
                  {l.登録者 === LOT_AUTO_WHO && (
                    <span data-lot-auto="1" className="text-[10px] px-1 rounded shrink-0" style={{ background: "#e0f2fe", color: "#0369a1" }}>重量転記から</span>
                  )}
                  {/(満タン|バラ)/.test(l.備考 || "") && (
                    <span data-lot-part="1" className="text-[10px] px-1 rounded shrink-0" style={{ background: "#f1f5f9", color: VIZ.ink2 }}>{/満タン/.test(l.備考) ? "満タン" : "バラ"}</span>
                  )}
                  <span className="text-[10px] ml-auto shrink-0" style={{ color: VIZ.muted }}>{l.生産日}</span>
                </span>
                {l.機種名 && (
                  <span className="block text-[11px] truncate" style={{ color: VIZ.ink2 }}>{l.機種名}</span>
                )}
                <span className="block text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>
                  {l.容器接頭辞}{l.容器No開始}〜{l.容器接頭辞}{l.容器No終了}
                </span>
                <span className="block text-[10px]" style={{ color: VIZ.muted }}>
                  {l.置場名 ? "置場 " + l.置場名 + "（" + l.置場番号 + "）" : ""}
                  {l.依頼No ? "　指図書 " + l.依頼No : ""}
                  {l.出荷日 ? "　" + l.出荷日 + " 出荷" : ""}
                </span>
                {/* ★ 12/3 保留（品質不良など）。置場の本数はそのまま。押すと解く */}
                {l.保留 ? (
                  <span className="flex flex-wrap items-center gap-2 mt-0.5" data-lot-hold={l.ロットID}>
                    <span className="text-[10px] font-bold px-1.5 rounded" style={{ color: "#fff", background: "#7c3aed" }}>保留</span>
                    <span className="text-[10px] font-semibold" style={{ color: "#7c3aed" }}>{l.保留}{l.保留日 ? "（" + l.保留日.slice(5).replace("-", "/") + "〜）" : ""}{l.保留残 != null ? (l.保留残 ? "　残り " + l.保留残 + "本（ほかは基幹で解けた）" : "　基幹では全部解けた") : ""}</span>
                    {onHold && (
                      <button type="button" disabled={saving} data-lot-unhold={l.ロットID}
                        onClick={() => { if (window.confirm(l.容器接頭辞 + l.容器No開始 + "〜 の保留を解きますか？")) onHold(l.ロットID, ""); }}
                        className="px-2 py-0.5 rounded-md text-[10px] bg-slate-100" style={{ color: VIZ.ink2 }}>保留を解く</button>
                    )}
                  </span>
                ) : (onHold && l.状態 !== "出荷済" && l.状態 !== "取消" && (
                  <button type="button" disabled={saving} data-lot-holdbtn={l.ロットID}
                    onClick={() => { const why = window.prompt(l.容器接頭辞 + l.容器No開始 + "〜 を保留にします。理由は？", "品質不良"); if (why && why.trim()) onHold(l.ロットID, why.trim()); }}
                    className="mt-0.5 px-2 py-0.5 rounded-md text-[10px] bg-slate-100" style={{ color: "#7c3aed" }}>保留にする</button>
                ))}
                {/* ★ 12/2 引当（指図書が出て出荷日前。実物はまだ置場にある） */}
                {l.引当本数 > 0 && (
                  <span className="block text-[10px] font-semibold" data-lot-reserve={l.ロットID} style={{ color: "#1d4ed8" }}>
                    引当 {l.引当本数}本　{l.引当の依頼}
                  </span>
                )}

                {/* ★ 置場の無い未受検のロット（重量転記から自動でできたもの）。置場を選ぶと、すぐ置場の本数に足す */}
                {l.状態 === "未受検" && !l.置場番号 && onPlace && (
                  pickFor === "place:" + l.ロットID ? (
                    <span className="block mt-1">
                      <span className="block text-[10px] mb-1" style={{ color: VIZ.ink2 }}>どの置場に置きましたか</span>
                      {/* ★ 20kg のバラ（28本の側）は 11・19・18 のどれかに置く（11/2 落合さん）。満タンは15（11/14）。先に大きく出す */}
                      {/(満タン|バラ)/.test(l.備考 || "") && (
                        <span className="flex flex-wrap gap-1 mb-1.5" data-bara-places="1">
                          {(/満タン/.test(l.備考) ? LOT_FULL_PLACES : LOT_BARA_PLACES).map((no) => locations.find((loc) => String(loc.no) === no)).filter(Boolean).map((loc) => (
                            <button key={"b" + loc.no} disabled={saving} data-place-lot={loc.no}
                              onClick={() => onPlace(l.ロットID, loc.no, () => setPickFor(null))}
                              className="px-3 py-1.5 rounded-md text-[12px] font-bold text-white" style={{ background: NAVY }}>
                              {loc.no} {loc.name}{loc.position ? "（" + loc.position + "）" : ""}
                            </button>
                          ))}
                          <span className="text-[10px] self-center" style={{ color: VIZ.muted }}>ほかの置場：</span>
                        </span>
                      )}
                      <span className="flex flex-wrap gap-1">
                        {locations.map((loc) => (
                          <button key={loc.no} disabled={saving} data-place-lot={loc.no}
                            onClick={() => onPlace(l.ロットID, loc.no, () => setPickFor(null))}
                            className="px-2 py-1 rounded-md text-[11px] bg-slate-100" style={{ color: VIZ.ink2 }}>
                            {loc.no} {loc.name}
                          </button>
                        ))}
                        <button onClick={() => setPickFor(null)} className="px-2 py-1 rounded-md text-[11px] bg-slate-200" style={{ color: VIZ.ink2 }}>やめる</button>
                      </span>
                    </span>
                  ) : (
                    <button data-lot-place={l.ロットID} onClick={() => setPickFor("place:" + l.ロットID)}
                      className="mt-1 mr-2 px-3 py-1 rounded-md text-[11px] font-semibold text-white" style={{ background: "#b45309" }}>置場に置く</button>
                  )
                )}
                {l.状態 === "未受検" && pickFor !== "place:" + l.ロットID && (
                  <button disabled={saving} onClick={() => onInspect(l.ロットID)}
                    className="mt-1 px-3 py-1 rounded-md text-[11px] font-semibold text-white"
                    style={{ background: NAVY, opacity: saving ? 0.5 : 1 }}>受検OK</button>
                )}
                {l.状態 === "受検済" && l.置場番号 && pickFor !== l.ロットID && (
                  /* ★ 登録のときに置場が決まっているので、入庫は押すだけ。
                         置き場所を変えたときだけ「別の置場へ」を使う。 */
                  <span className="flex flex-wrap items-center gap-2 mt-1">
                    <button disabled={saving}
                      onClick={() => onStockIn(l.ロットID, l.置場番号)}
                      className="px-3 py-1 rounded-md text-[11px] font-semibold text-white"
                      style={{ background: NAVY, opacity: saving ? 0.5 : 1 }}>
                      {l.置場名} に入庫
                    </button>
                    <button onClick={() => setPickFor(l.ロットID)}
                      className="px-2 py-1 rounded-md text-[11px] bg-slate-100"
                      style={{ color: VIZ.muted }}>別の置場へ</button>
                  </span>
                )}
                {l.状態 === "受検済" && (!l.置場番号 || pickFor === l.ロットID) && (
                  pickFor === l.ロットID ? (
                    <span className="block mt-1">
                      <span className="block text-[10px] mb-1" style={{ color: VIZ.ink2 }}>
                        どの置場に入れますか
                      </span>
                      {/* 20kgの満タンは15、バラは11・19・18を先に大きく出す */}
                      {/(満タン|バラ)/.test(l.備考 || "") && (
                        <span className="flex flex-wrap gap-1 mb-1.5" data-quick-places="1">
                          {(/満タン/.test(l.備考) ? LOT_FULL_PLACES : LOT_BARA_PLACES).map((no) => locations.find((loc) => String(loc.no) === no)).filter(Boolean).map((loc) => (
                            <button key={"q" + loc.no} disabled={saving} data-quick-place={loc.no}
                              onClick={() => onStockIn(l.ロットID, loc.no, () => setPickFor(null))}
                              className="px-3 py-1.5 rounded-md text-[12px] font-bold text-white" style={{ background: NAVY }}>
                              {loc.no} {loc.name}
                            </button>
                          ))}
                          <span className="text-[10px] self-center" style={{ color: VIZ.muted }}>ほかの置場：</span>
                        </span>
                      )}
                      <span className="flex flex-wrap gap-1">
                        {locations.map((loc) => (
                          <button key={loc.no} disabled={saving}
                            onClick={() => onStockIn(l.ロットID, loc.no, () => setPickFor(null))}
                            className="px-2 py-1 rounded-md text-[11px] bg-slate-100"
                            style={{ color: VIZ.ink2 }}>
                            {loc.no} {loc.name}
                          </button>
                        ))}
                        <button onClick={() => setPickFor(null)}
                          className="px-2 py-1 rounded-md text-[11px] bg-slate-200"
                          style={{ color: VIZ.ink2 }}>やめる</button>
                      </span>
                    </span>
                  ) : (
                    <button onClick={() => setPickFor(l.ロットID)}
                      className="mt-1 px-3 py-1 rounded-md text-[11px] font-semibold text-white"
                      style={{ background: NAVY }}>入庫する</button>
                  )
                )}
                {l.状態 === "入庫済" && (
                  <span className="block text-[10px] mt-0.5" style={{ color: VIZ.muted }}>
                    指図書が出たら自動で引かれます
                  </span>
                )}
                {l.状態 !== "入庫済" && l.状態 !== "出荷済" && l.置場名 && (
                  <span className="block text-[10px] mt-0.5" style={{ color: VIZ.muted }}>
                    {l.置場名} の本数には入っています
                  </span>
                )}
                {/* ★ 打ち間違いを直す手段。無いと置場の数字が間違ったまま残り、
                       現場が画面を信じなくなる。出荷済ぶんがあるロットには出さない
                       （出て行った容器は無かったことにできない）。 */}
                {l.出荷済本数 === 0 && l.状態 !== "出荷済" && (
                  cancelFor === l.ロットID ? (
                    <span className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="text-[10px]" style={{ color: "#b45309" }}>
                        {l.状態 === "入庫済"
                          ? "置場から " + vizComma(l.本数) + " 本 引き戻します"
                          : "この登録を取り消します"}
                      </span>
                      <button disabled={saving}
                        onClick={() => onCancel(l.ロットID, () => setCancelFor(null))}
                        className="px-2 py-1 rounded-md text-[11px] font-semibold text-white"
                        style={{ background: "#b45309", opacity: saving ? 0.5 : 1 }}>
                        {saving ? "取消中…" : "取り消す"}
                      </button>
                      <button onClick={() => setCancelFor(null)}
                        className="px-2 py-1 rounded-md text-[11px] bg-slate-200"
                        style={{ color: VIZ.ink2 }}>やめる</button>
                    </span>
                  ) : (
                    <button onClick={() => setCancelFor(l.ロットID)}
                      className="mt-1 ml-2 px-2 py-1 rounded-md text-[11px] bg-slate-100"
                      style={{ color: VIZ.muted }}>打ち間違い</button>
                  )
                )}
              </div>
            );
  };

  return (
    <div>
      {/* 状態ごとの本数。ここが「流れ」の全体像 */}
      <div className="flex flex-wrap gap-1.5 mb-2">
        {[["未受検", t && t.未受検], ["受検済", t && t.受検済], ["入庫済", t && t.入庫済],
          ["出荷済", t && t.出荷済今月]].map(([k, v]) => (
          <button key={k} onClick={() => setFilter(filter === k ? "" : k)}
            className="px-2 py-1 rounded-md text-left"
            style={{ background: filter === k ? LOT_TONE[k].fg : LOT_TONE[k].bg, border: "none" }}>
            <span className="block text-[10px]"
              style={{ color: filter === k ? "#fff" : LOT_TONE[k].fg }}>
              {k === "出荷済" ? "今月 出荷済" : lotStateLabel_(k)}
            </span>
            <span className="block text-[15px] font-bold tabular-nums"
              style={{ color: filter === k ? "#fff" : LOT_TONE[k].fg }}>
              {v == null ? "—" : vizComma(v)}<span className="text-[10px] font-normal"> 本</span>
            </span>
          </button>
        ))}
      </div>

      {/* ★ 11/3 落合さん「20kgバラの入力が細かくてダルい」：まだ置いていないバラを、置場を1回押すだけでまとめて置く */}
      {(() => {
        const bw = (data && data.baraWaiting) || [];
        if (!bw.length || !onPlaceBara) return null;
        const total = bw.reduce((a, x) => a + (Number(x.n) || 0), 0);
        return (
          <div data-bara-bulk="1" className="rounded-md p-2 mb-2" style={{ background: "#fff7ed", border: "1px solid #fed7aa" }}>
            <span className="block text-[12px] font-bold" style={{ color: "#9a3412" }}>
              20kgのバラ {bw.length}件・{vizComma(total)}本 がまだ置場に入っていません
            </span>
            <span className="block text-[10px] mb-1.5" style={{ color: VIZ.ink2 }}>置いた置場を押すと、全部まとめて入庫にします</span>
            <span className="flex flex-wrap gap-1.5">
              {LOT_BARA_PLACES.map((no) => locations.find((loc) => String(loc.no) === no)).filter(Boolean).map((loc) => (
                <button key={loc.no} data-bara-all={loc.no} disabled={saving}
                  onClick={() => onPlaceBara([], loc.no)}
                  className="px-3 py-2 rounded-md text-[13px] font-bold text-white" style={{ background: NAVY, opacity: saving ? 0.5 : 1 }}>
                  {saving ? "置いています…" : loc.no + " " + loc.name + (loc.position ? "（" + loc.position + "）" : "") + " に全部"}
                </button>
              ))}
            </span>
          </div>
        );
      })()}
      {/* ★ 2026/11/01〜 重量転記アプリで量った容器は、1時間おきに自動でロットになる（未受検・置場なし）。
             現場は「置場に置く」で置場を選ぶだけ。手で登録するのは、重量転記を通らないものだけ。 */}
      <Help>
        重量転記アプリで成績表（100本）の入力を終えると、100本ごとのロット（生産・未受検）になります。置いたら「置場に置く」（20kgの満タンは15、バラは11・19・18を先に出します）。2営業日後に受検済・未入庫になり、「◯◯ に入庫」で入庫済です。
        下の「置場の予定」で前もって置場を決めておくと（いつもの置場・番号・成績表ごと）、ロットができたときにその置場に置きます。
      </Help>
      <PlacePlan locations={locations} />
      {!adding ? (
        <button onClick={openAdd}
          className="px-3 py-1.5 rounded-md text-xs font-semibold text-white mb-2"
          style={{ background: NAVY }}>＋ 手で登録（重量転記を通らないもの）</button>
      ) : (
        <div className="rounded-md border border-slate-200 bg-slate-50 p-2 mb-2">
          <span className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] w-12 shrink-0" style={{ color: VIZ.ink2 }}>生産日</span>
            <input value={form.生産日} onChange={(e) => setForm({ ...form, 生産日: e.target.value })}
              className="w-28 px-2 py-1 rounded-md border border-slate-200 text-xs tabular-nums" />
          </span>
          {/* ★ 機種は在庫照会CSVから取り込んだマスタから選ぶ。
                 手で打たせると表記がぶれて、集計が合わなくなる。 */}
          <span className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] w-12 shrink-0" style={{ color: VIZ.ink2 }}>機種</span>
            {typeList.length === 0 ? (
              <span className="text-[11px]" style={{ color: "#b45309" }}>
                {(types && types.error) || "機種を読み込み中…"}
              </span>
            ) : (
              <select value={form.機種コード}
                onChange={(e) => setForm({ ...form, 機種コード: e.target.value })}
                className="flex-1 min-w-0 px-2 py-1 rounded-md border border-slate-200 text-xs"
                style={{ background: "#fff" }}>
                {typeList.map((t) => (
                  <option key={t.コード} value={t.コード}>{t.分類}｜{t.品名}</option>
                ))}
              </select>
            )}
          </span>
          <span className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[11px] w-12 shrink-0" style={{ color: VIZ.ink2 }}>容器No</span>
            <input value={form.接頭辞} placeholder="HEP" inputMode="text"
              onChange={(e) => setForm({ ...form, 接頭辞: e.target.value })}
              className="w-14 px-2 py-1 rounded-md border border-slate-200 text-sm" />
            <input value={form.開始} placeholder="54401" inputMode="numeric"
              onChange={(e) => setForm({ ...form, 開始: e.target.value })}
              className="w-20 px-2 py-1 rounded-md border border-slate-200 text-sm tabular-nums" />
            <span className="text-[11px]" style={{ color: VIZ.muted }}>〜</span>
            <input value={form.終了} placeholder="54480" inputMode="numeric"
              onChange={(e) => setForm({ ...form, 終了: e.target.value })}
              className="w-20 px-2 py-1 rounded-md border border-slate-200 text-sm tabular-nums" />
          </span>
          {/* ★ 本数は番号から数える。人に数えさせると必ずずれる */}
          <span className="block text-[11px] mb-1.5" style={{ color: count == null ? VIZ.muted : VIZ.ink }}>
            {count == null ? "番号を入れると本数が出ます" : "本数 " + vizComma(count) + " 本"}
          </span>
          {/* ★ 置場容量シートは20/30/50の3列しか無い。それ以外は在庫数に足せない
                 ので、登録する前に伝えておく（入庫してから気づくのは遅い）。 */}
          {pickedType && !pickedType.サイズ && (
            <span className="block text-[10px] mb-1.5" style={{ color: "#b45309" }}>
              この機種は置場の在庫数には足しません（置場容量に {pickedType.分類} の欄がないため）。
              流れだけ記録します。
            </span>
          )}
          {/* ★ 置場は作った時点で選ぶ。現場は作ってすぐ置くので、受検まで
                 置場が決まらない形にすると実物と帳簿がずれる。
                 野外置場の実績数に足すのは入庫のときのまま。 */}
          <span className="block text-[11px]" style={{ color: VIZ.ink2 }}>
            どこに置きますか{form.置場 ? "" : "（後で決めてもかまいません）"}
          </span>
          <span className="block text-[10px] mb-1" style={{ color: VIZ.muted }}>
            選ぶと、その置場の本数にすぐ足されます（受検を待ちません）
          </span>
          <span className="flex flex-wrap gap-1 mb-2">
            {locations.map((loc) => (
              <button key={loc.no}
                onClick={() => setForm({ ...form, 置場: form.置場 === loc.no ? "" : loc.no })}
                className="px-2 py-1 rounded-md text-[11px]"
                style={form.置場 === loc.no
                  ? { background: NAVY, color: "#fff" }
                  : { background: "#f1f5f9", color: VIZ.ink2 }}>
                {loc.no} {loc.name}
              </button>
            ))}
          </span>
          <span className="flex items-center gap-2">
            <button disabled={saving || count == null || !form.機種コード}
              onClick={() => onAdd(form, () => { setAdding(false); setForm(null); })}
              className="px-3 py-1.5 rounded-md text-xs font-semibold text-white"
              style={{ background: NAVY,
                opacity: saving || count == null || !form.機種コード ? 0.5 : 1 }}>
              {saving ? "登録中…" : "登録"}
            </button>
            <button onClick={() => { setAdding(false); setForm(null); }}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-200"
              style={{ color: VIZ.ink2 }}>やめる</button>
          </span>
        </div>
      )}

      {data && data.error && (
        <p className="text-xs text-amber-700 py-1">{errMsg_(data.error)}</p>
      )}
      {lots.length === 0 ? (
        <p className="text-xs text-slate-500 py-2">まだ登録がありません。</p>
      ) : shown.length === 0 ? (
        <p className="text-xs text-slate-500 py-2">「{filter}」のロットはありません。</p>
      ) : (
        <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {lotListItems_(shown).slice(0, 60).map((it) => {
            if (it.lots.length === 1 && !it.line) return renderLot(it.lots[0]);
            if (openLines[it.key]) return (
              <div key={it.key} data-lot-line-open="1">
                <button type="button" onClick={() => toggleLine(it.key)} className="w-full text-left px-3 py-1 text-[10px]" style={{ color: VIZ.muted, background: "#f8fafc", border: "none" }}>▴ たたむ</button>
                {it.lots.map(renderLot)}
              </div>
            );
            const l0 = it.lots[0], tone = LOT_TONE[l0.状態] || LOT_TONE.未受検;
            return (
              <button key={it.key} type="button" data-lot-line={it.lots.length} onClick={() => toggleLine(it.key)}
                className="w-full text-left px-3 py-1.5 flex items-baseline flex-wrap" style={{ columnGap: 8, rowGap: 0, background: "transparent", border: "none" }}>
                <span className="text-[10px] px-1 rounded shrink-0" style={{ background: tone.bg, color: tone.fg }}>{lotStateLabel_(l0.状態)}</span>
                <span className="text-[11px] tabular-nums" style={{ color: VIZ.muted }}>{lotMd_(l0.入庫日 || l0.生産日)}</span>
                <span className="text-[12px] font-semibold" style={{ color: VIZ.ink }}>{l0.サイズ || "—"}</span>
                <span className="text-[12px] tabular-nums" style={{ color: VIZ.ink }}>{it.label}</span>
                <span className="text-[12px] tabular-nums font-semibold" style={{ color: VIZ.ink }}>{vizComma(it.qty)}本</span>
                <span className="text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>{it.where}</span>
                <span className="ml-auto text-[10px]" style={{ color: VIZ.muted }}>▾</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- タブ本体 ---------- */
/* アームは容器とは別の製品なので、配車と混ぜずに独立したタブにしてある。 */
/* ---------- 出荷の進捗（指図書 → チェック完了 → 出荷済） ----------
   ★ 業務の基幹として広げる最初の画面（2026/10/26 落合さん）。
     指図書が来た・チェック完了は自動で分かるので押させない。現場で押すのは「出荷済」だけ。
     記録は「作業記録」シートに足していくだけ（取消は印を付ける）。誰が押したかは
     端末で選んだ「記録する人」（全員がGoogleアカウントを持っているわけではないため）。 */
const WORKER_KEY = "nodaWorker";
const workerLoad_ = () => { try { return localStorage.getItem(WORKER_KEY) || ""; } catch (e) { return ""; } };
const workerSave_ = (v) => { try { localStorage.setItem(WORKER_KEY, v); } catch (e) { /* 覚えられなくても動く */ } };
const shipLabel_ = (o) => o.no + (o.eda ? "-" + o.eda : "") + (o.ver != null ? "(" + o.ver + ")" : "");
const hhmm_ = (at) => String(at || "").slice(11, 16);

/* 撮った写真を長辺1600pxのJPEGに縮める（送る量を減らす。iPhoneの写真は数MBある） */
const shrinkPhoto_ = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    resolve(c.toDataURL("image/jpeg", 0.85));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("写真を読めませんでした")); };
  img.src = url;
});
const VERDICT_TONE = { 一致: ["#dcfce7", "#15803d"], 違う: ["#fee2e2", "#b91c1c"], 読めない: ["#fef3c7", "#b45309"] };

/* マークの写真照合の結果（その行の下に出す） */
function MarkVerdict({ r, onForce, onRetry, onClose }) {
  const v = r.verdict || {};
  const t = VERDICT_TONE[v.result] || VERDICT_TONE.読めない;
  return (
    <div data-mark-verdict="1" className="mt-1.5 rounded-md px-2.5 py-2 text-[11px]" style={{ background: t[0], color: "#334155" }}>
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold" style={{ color: t[1] }}>写真照合：{v.result}{r.recorded ? "（マークを記録しました）" : ""}</span>
        {r.photoUrl && <a href={r.photoUrl} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "#2563eb" }}>写真</a>}
        <button onClick={onClose} className="ml-auto text-[10px] text-slate-500">閉じる</button>
      </div>
      <div className="mt-1 tabular-nums">写真：{v.photoShop || "—"}{v.photoTel ? "　" + v.photoTel : ""}</div>
      <div className="tabular-nums">指図書：{v.docShop || "—"}{v.docTel ? "　" + v.docTel : ""}</div>
      <div>ロゴ・社章：{v.logo || "—"}</div>
      {v.reason && <div className="mt-0.5">{v.reason}</div>}
      {!r.recorded && (
        <div className="flex gap-2 mt-1.5">
          <button onClick={onRetry} className="text-[11px] px-2 py-1 rounded-md font-semibold text-white" style={{ background: "#0e7490" }}>撮り直す</button>
          <button onClick={onForce} className="text-[11px] px-2 py-1 rounded-md font-semibold bg-white" style={{ color: "#0e7490", border: "1px solid #0e7490" }}>見て確かめたのでマークにする</button>
        </div>
      )}
    </div>
  );
}

/* 段階の小さな札。済んだら緑で押した人、まだなら灰色 */
function StepPill({ label, rec, state }) {
  const done = state === "done" || (!!rec && state !== "todo");
  const warn = state === "warn";
  const bg = done ? "#dcfce7" : warn ? "#fef3c7" : "#f1f5f9";
  const fg = done ? "#15803d" : warn ? "#b45309" : "#94a3b8";
  return (
    <span className="inline-flex items-center px-1.5 rounded text-[10px] font-semibold whitespace-nowrap" style={{ background: bg, color: fg }}>
      {done ? "✓" : ""}{label}{rec && rec.by ? " " + rec.by : ""}
    </span>
  );
}

/* チェックの実績（10/26 落合さん「チェック実績を残したい」）。
   記録は作業記録シートにずっと残る（消さない・取消も印で残す）。ここは直近7日を見るための一覧と、人ごとの本数。 */
function WorkLogPanel({ log }) {
  if (!log) return <p className="text-xs text-slate-500 py-2">読み込み中…</p>;
  if (log.error) return <p className="text-xs text-amber-700 py-2">{errMsg_(log.error)}</p>;
  const rows = log.rows || [];
  const steps = ["マーク", "ダブルチェック", "出荷済"];
  const per = {};
  rows.filter((r) => !r.canceled).forEach((r) => {
    const p = per[r.name] = per[r.name] || { マーク: 0, ダブルチェック: 0, 出荷済: 0 };
    if (p[r.kind] != null) p[r.kind] += r.qty || 0;
  });
  const md = (at) => { const s = String(at || ""); return s.length >= 16 ? Number(s.slice(5, 7)) + "/" + Number(s.slice(8, 10)) + " " + s.slice(11, 16) : s; };
  return (
    <div className="space-y-3">
      <div className="text-[11px] text-slate-500">
        {log.from}〜{log.to} の記録（取り消したものも残します）。
        {log.sheetUrl && <a href={log.sheetUrl} target="_blank" rel="noopener noreferrer" className="ml-1 underline" style={{ color: "#2563eb" }}>全部を表で見る（作業記録）</a>}
      </div>
      {Object.keys(per).length > 0 && (
        <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
          {Object.keys(per).map((nm) => (
            <div key={nm} className="flex items-baseline flex-wrap px-2.5 py-1.5" style={{ columnGap: 10, rowGap: 2 }}>
              <span className="text-sm font-semibold" style={{ color: NAVY }}>{nm}</span>
              {steps.map((k) => per[nm][k] > 0 && (
                <span key={k} className="text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>{k} {Number(per[nm][k]).toLocaleString()}本</span>
              ))}
            </div>
          ))}
        </div>
      )}
      {rows.length === 0 && <p className="text-xs text-slate-500">この期間の記録はありません。</p>}
      <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
        {rows.map((r) => (
          <div key={r.id} data-log-row="1" className="flex items-baseline flex-wrap px-2.5 py-1.5"
            style={{ columnGap: 8, rowGap: 2, opacity: r.canceled ? 0.55 : 1 }}>
            <span className="text-[11px] tabular-nums text-slate-500">{md(r.at)}</span>
            <span className="text-[12px] font-semibold" style={{ color: NAVY }}>{r.name}</span>
            <span className="text-[11px] px-1 rounded font-semibold" style={{ background: "#f1f5f9", color: VIZ.ink2 }}>{r.kind}</span>
            <span className="text-[12px] tabular-nums" style={{ color: VIZ.ink }}>{r.target}</span>
            {r.qty > 0 && <span className="text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>{r.qty}本</span>}
            {r.canceled && (
              <span className="text-[10px] px-1 rounded" style={{ background: "#fee2e2", color: "#b91c1c" }}>
                取消{r.canceledBy ? "（" + r.canceledBy + " " + md(r.canceledAt) + "）" : ""}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- 番号で調べる（12/4 落合さん：出荷で「番号で出荷先を調べる」） ----------
   容器番号を1つ入れると、ロット・指図書（出荷先）・基幹の在庫を1画面で出す。読むだけ。 */
const TRACE_TONE = { 出荷済: ["#dbeafe", "#1d4ed8"], 出荷予定: ["#ede9fe", "#6d28d9"], 在庫: ["#dcfce7", "#15803d"],
  保留: ["#f3e8ff", "#7e22ce"], 見つかりません: ["#f1f5f9", "#475569"] };
function TraceBox() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = () => {
    const v = q.trim();
    if (!v) return;
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    google.script.run
      .withSuccessHandler((r) => { setBusy(false); if (r && r.error) { setErr(r.error); setRes(null); } else setRes(r); })
      .withFailureHandler((e) => { setBusy(false); setErr("調べられませんでした：" + errMsg_(e)); })
      .traceContainer(v);
  };
  const tone = res ? (TRACE_TONE[res.状態] || ["#fef3c7", "#b45309"]) : null;
  const row = (label, body, key) => (
    <div key={key} className="flex gap-2 text-[12px]" style={{ color: VIZ.ink }}>
      <span className="text-[11px] text-slate-500 shrink-0" style={{ minWidth: 44 }}>{label}</span>
      <span style={{ overflowWrap: "anywhere" }}>{body}</span>
    </div>
  );
  return (
    <div data-trace="1">
    <Card className="p-3 space-y-2">
      <div className="text-xs font-semibold" style={{ color: NAVY }}>番号で調べる</div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="容器番号（例：HEP85123）" data-trace-input="1"
          autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          className="text-sm px-2 py-1 rounded-md border border-slate-300" style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" disabled={busy || !q.trim()} data-trace-go="1"
          className="text-xs px-3 py-1 rounded-md font-semibold text-white shrink-0" style={{ background: NAVY, opacity: busy || !q.trim() ? 0.5 : 1 }}>{busy ? "調べ中…" : "調べる"}</button>
      </form>
      {err && <p className="text-[11px] text-amber-700" data-trace-err="1">{err}</p>}
      {res && (
        <div className="space-y-2" data-trace-result="1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[13px] font-bold tabular-nums" style={{ color: NAVY }}>{res.q}</span>
            <span className="text-[12px] px-1.5 rounded font-bold" style={{ background: tone[0], color: tone[1] }} data-trace-state="1">{res.状態}</span>
            <span className="text-[12px]" style={{ color: VIZ.ink, overflowWrap: "anywhere" }}>{res.説明}</span>
          </div>
          {res.ships.length > 0 && (
            <div className="rounded-md border border-slate-200 p-2" data-trace-ships="1">
              <div className="text-[11px] font-semibold text-slate-500">指図書（出荷先）</div>
              {res.ships.map((s, i) => (
                <div key={i} style={{ paddingTop: i ? 4 : 0, borderTop: i ? "1px solid #f1f5f9" : "none" }}>
                  {row("出荷日", <span className="tabular-nums">{s.出荷希望日 || "—"}{s.出た ? "" : "（予定）"}</span>, "d")}
                  {row("出荷先", <span className="font-semibold">{s.出荷先 || "—"}{s.住所 ? "　" + s.住所 : ""}</span>, "n")}
                  {row("依頼No", <span className="tabular-nums">{s.url ? <a href={s.url} target="_blank" rel="noreferrer" style={{ color: NAVY, textDecoration: "underline" }}>{s.依頼No}</a> : s.依頼No}{s.枝番 && s.枝番 !== "0" ? "-" + s.枝番 : ""}　{s.番号}（{s.数量}本）</span>, "o")}
                </div>
              ))}
            </div>
          )}
          {res.lots.length > 0 && (
            <div className="rounded-md border border-slate-200 p-2" data-trace-lots="1">
              <div className="text-[11px] font-semibold text-slate-500">生産ロット</div>
              {res.lots.map((l, i) => (
                <div key={i} style={{ paddingTop: i ? 4 : 0, borderTop: i ? "1px solid #f1f5f9" : "none" }}>
                  {row("ロット", <span className="tabular-nums">{l.ロットID}　{l.番号}</span>, "id")}
                  {row("生産", <span className="tabular-nums">{l.生産日}　{l.機種名 || l.サイズ}</span>, "p")}
                  {row("状態", <span>{[l.状態, l.受検日 && "受検 " + l.受検日, l.入庫日 && "入庫 " + l.入庫日].filter(Boolean).join("・")}</span>, "s")}
                  {row("置場", <span>{l.置場 || "—"}{l.置場 && !l.置場にある ? "（この番号はもう置場に無い）" : ""}</span>, "y")}
                  {l.保留 && row("保留", <span style={{ color: "#7e22ce" }}>{l.保留}{l.保留日 ? "（" + l.保留日 + "）" : ""}</span>, "h")}
                  {l.引当 && row("引当", <span>{l.引当}</span>, "r")}
                </div>
              ))}
            </div>
          )}
          <div className="rounded-md border border-slate-200 p-2" data-trace-kikan="1">
            <div className="text-[11px] font-semibold text-slate-500">基幹の在庫（引当可能）</div>
            {!res.kikanRead ? <p className="text-[11px] text-amber-700">在庫照会CSVが読めませんでした</p>
              : res.kikan.length === 0 ? <p className="text-[12px]" style={{ color: VIZ.ink }}>載っていない{res.file ? "（" + res.file + "）" : ""}</p>
                : res.kikan.map((k, i) => row("在庫", <span className="tabular-nums">{k.番号}（{k.本数}本）{[k.仕様, k.刻印月 && "刻印" + k.刻印月].filter(Boolean).map((x) => "・" + x).join("")}</span>, i))}
          </div>
          {(res.notes || []).map((n, i) => <p key={i} className="text-[10px] text-amber-700">{n}</p>)}
        </div>
      )}
    </Card>
    </div>
  );
}

/* ---------- 在庫の見通し（12/7 落合さん「出荷予定と生産予定を見て在庫推移と出荷可能本数がわかる様にしたい」） ----------
   サイズごとに今日から30日。線2本（同じ「本」なので縦軸は1本）：在庫の見通し・出荷可能本数。タップでその日の数。開いたら読む。 */
function ForecastChart({ rows }) {
  const [pick, setPick] = useState(null);
  const W = 340, H = 150, padL = 40, padR = 44, padT = 10, padB = 18;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const vals = rows.reduce((a, r) => a.concat([r.在庫, r.出荷可能]), []);
  const lo = Math.min(0, Math.min.apply(null, vals)), hi = Math.max(1, Math.max.apply(null, vals));
  /* ★ 12/9 落合さん「グラフが意味わからん」：前は下を切りのいい数に下げたぶん上が足りず、線が上にはみ出していた。
       上も下も目盛りの幅で切りのいい数にそろえる */
  const step = vizNiceTicks(hi - lo, 4).ticks[1] || 1;
  const yMin = Math.floor(lo / step) * step;
  const yMax = Math.max(Math.ceil(hi / step) * step, yMin + step);
  const ticks = [];
  for (let v = yMin; v <= yMax + step / 2; v += step) ticks.push(v);
  const xAt = (i) => padL + (rows.length <= 1 ? plotW / 2 : (plotW * i) / (rows.length - 1));
  const yAt = (v) => padT + plotH - (plotH * (v - yMin)) / (yMax - yMin);
  const last = rows.length - 1, sel = pick != null ? rows[pick] : null;
  const line = (k) => rows.map((r, i) => xAt(i) + "," + yAt(r[k])).join(" ");
  const bounds = vizMonthBounds(rows, "日付");
  return (
    <div data-forecast-chart="1">
      <div className="flex items-center gap-3 flex-wrap" style={{ fontSize: 11, color: VIZ.ink2 }}>
        <span className="flex items-center gap-1"><span style={{ width: 14, height: 3, background: VIZ.s1, display: "inline-block" }} />在庫の見通し</span>
        <span className="flex items-center gap-1"><span style={{ width: 14, height: 0, borderTop: "2px dashed " + VIZ.s2, display: "inline-block" }} />出荷可能本数（引当済を引いた数）</span>
        <span style={{ marginLeft: "auto", color: VIZ.muted, fontSize: 10 }} data-forecast-pick="1">
          {sel ? vizShortDate(sel.日付) + "：在庫 " + vizComma(sel.在庫) + "・出荷可能 " + vizComma(sel.出荷可能) : "タップでその日の数"}
        </span>
      </div>
      {/* パソコンの広い画面で大きくなりすぎないように、幅は 720px まで */}
      <svg viewBox={"0 0 " + W + " " + H} style={{ width: "100%", maxWidth: 720, height: "auto", display: "block", margin: "0 auto", overflow: "hidden" }}>
        {ticks.map((v, i) => (
          <g key={"t" + i}>
            <line x1={padL} y1={yAt(v)} x2={padL + plotW} y2={yAt(v)} stroke={v === 0 ? VIZ.ink2 : VIZ.grid} strokeWidth="1" />
            <text x={padL - 6} y={yAt(v) + 3} textAnchor="end" fontSize="7.5" fill={VIZ.muted} style={{ fontVariantNumeric: "tabular-nums" }}>{vizComma(v)}</text>
          </g>
        ))}
        {bounds.map((b) => <line key={"mb" + b.i} x1={xAt(b.i - 0.5)} y1={padT} x2={xAt(b.i - 0.5)} y2={padT + plotH} stroke={VIZ.divider} strokeWidth="1" />)}
        {sel && <line x1={xAt(pick)} y1={padT} x2={xAt(pick)} y2={padT + plotH} stroke={VIZ.muted} strokeWidth="1" />}
        {/* 引当が無い日は2本が重なるので、在庫は太め・出荷可能は点線にして両方見えるようにする */}
        <polyline points={line("在庫")} fill="none" stroke={VIZ.s1} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={line("出荷可能")} fill="none" stroke={VIZ.s2} strokeWidth="2" strokeDasharray="5 3" strokeLinejoin="round" strokeLinecap="round" />
        {[["在庫", VIZ.s1], ["出荷可能", VIZ.s2]].map(([k, c]) => (
          <g key={k}>
            <circle cx={xAt(last)} cy={yAt(rows[last][k])} r="4" fill={c} stroke={VIZ.surface} strokeWidth="2" />
            {sel && <circle cx={xAt(pick)} cy={yAt(sel[k])} r="3.5" fill={c} stroke={VIZ.surface} strokeWidth="2" />}
          </g>
        ))}
        {(() => {
          const a = yAt(rows[last].在庫), b = yAt(rows[last].出荷可能), far = Math.abs(a - b) >= 10;
          // 同じ数なら1つだけ書く（重なって2つ並ぶと分かりにくい）
          const same = rows[last].在庫 === rows[last].出荷可能;
          return [["在庫", a, VIZ.ink2]].concat(same ? [] : [["出荷可能", far ? b : a + 10, VIZ.ink2]]).map(([k, y, c]) => (
            <text key={"l" + k} x={xAt(last) + 7} y={y + 3} fontSize="9" fill={c} style={{ fontVariantNumeric: "tabular-nums" }}>{vizComma(rows[last][k])}</text>
          ));
        })()}
        {vizXAxisItems(rows, bounds, "日付", xAt, padL, plotW, 7.5).map((it, k) => (
          <text key={"x" + k} x={it.x} y={H - 4} textAnchor={it.anchor} fontSize="7.5" fontWeight={it.month ? "700" : "400"} fill={it.month ? VIZ.ink2 : VIZ.muted}>{it.text}</text>
        ))}
        {rows.map((r, i) => {
          const half = rows.length <= 1 ? plotW / 2 : plotW / (rows.length - 1) / 2;
          return <rect key={"h" + i} x={xAt(i) - half} y={0} width={half * 2} height={H} fill="transparent" onClick={() => setPick(pick === i ? null : i)} style={{ cursor: "pointer" }} data-forecast-hit={i} />;
        })}
      </svg>
    </div>
  );
}

const WD_JA = ["日", "月", "火", "水", "木", "金", "土"];
/* ★ 12/7 2回目（落合さん「違う」→ 出荷は配車表、生産は容器班別日程計画の日別、日ごとの表が主） */
function StockForecast({ defaultOpen }) {
  // 12/8 タブの中の切り替えで1つずつ出すようにしたので、最初から開いておく
  const [open, setOpen] = useState(!!defaultOpen);
  const [data, setData] = useState(() => memoData_("stockForecast"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [size, setSize] = useState("50kg");
  const [chart, setChart] = useState(false);
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    try {
      google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("stockForecast", r); })
        .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); }).getStockForecast(!!force);
    } catch (e) { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); }
  };
  useEffect(() => { if (open && !busy && memoStale_("stockForecast", data)) load(false); }, [open]);
  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString());
  const wd = (x) => new Date(Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10))).getUTCDay();
  const md = (d) => { const x = String(d || ""); if (!x) return "—"; return Number(x.slice(5, 7)) + "/" + Number(x.slice(8, 10)) + "(" + WD_JA[wd(x)] + ")"; };
  const sizes = (data && data.sizes) || [];
  const S = sizes.find((x) => x.size === size) || sizes[0];
  const stat = (label, value, sub, color) => (
    <div className="rounded-md border border-slate-200 p-2" style={{ flex: 1, minWidth: 0 }}>
      <div className="text-[10px] text-slate-500 truncate">{label}</div>
      <div className="text-[17px] font-bold tabular-nums" style={{ color: color || VIZ.ink }}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500 truncate">{sub}</div>}
    </div>
  );
  return (
    <div data-stock-forecast="1">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left flex items-baseline gap-2" style={{ background: "none", border: "none", padding: 0 }}>
        <span className="text-sm font-bold shrink-0 tracking-wide" style={{ color: "#1e293b" }}>在庫の見通し</span>
        <span className="text-xs text-slate-400 truncate">配車表と日程計画から、日ごとの在庫と出荷可能本数</span>
        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>{open ? "たたむ ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <Card className="p-3 space-y-3" style={{ marginTop: 12 }}>
          <div className="flex items-center gap-1 flex-wrap">
            {sizes.map((x) => (
              <button key={x.size} type="button" onClick={() => setSize(x.size)} data-forecast-size={x.size}
                className="text-[12px] px-3 py-1 rounded-md border font-semibold"
                style={{ borderColor: S && S.size === x.size ? NAVY : "#cbd5e1", background: S && S.size === x.size ? NAVY : "#fff", color: S && S.size === x.size ? "#fff" : "#475569" }}>{x.size}</button>
            ))}
            <button type="button" disabled={busy} onClick={() => load(true)} data-forecast-reload="1"
              className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white shrink-0" style={{ marginLeft: "auto", color: NAVY }}>{busy ? "読み込み中…" : "読み直す"}</button>
          </div>
          {busy && !data && <p className="text-[11px] text-slate-500">読み込み中…（日程計画のPDFを読むので少しかかります）</p>}
          {err && <p className="text-[11px] text-amber-700" style={{ overflowWrap: "anywhere" }}>{err}</p>}
          {data && data.error && <p className="text-[11px] text-amber-700">{errMsg_(data.error)}</p>}
          {S && (
            <div className="space-y-3" data-forecast-body={S.size}>
              <div className="flex gap-2">
                {stat("今日 出せる本数", fmt(Math.max(0, S.今日の出荷可能)) + "本", "置場 " + fmt(S.実在庫) + (S.受検待ち ? "・" + (S.受検予定表 ? "未受検 " : "受検待ち ") + fmt(S.受検待ち) : "") + (S.引当済 ? "・引当済 " + fmt(S.引当済) + (data.計画表の引当 && data.計画表の引当[S.size] ? "（うち指図書まだ " + fmt(data.計画表の引当[S.size]) + "）" : "") : ""), S.今日の出荷可能 > 0 ? "#15803d" : "#b91c1c")}
                {stat("いちばん少ない日", fmt(S.最少の在庫) + "本", md(S.最少の日), S.最少の在庫 < 0 ? "#b91c1c" : null)}
                {stat(md(S.終わりの日) + "の在庫", fmt(S.終わりの在庫) + "本", "今日から 生産 " + fmt(S.生産計) + "・出荷 " + fmt(S.出荷計))}
              </div>
              {(data.plans || []).some((p) => p.月計 && p.月計[S.size] != null) && (
                <p className="text-[11px] text-slate-600" data-forecast-month="1">
                  {(data.plans || []).filter((p) => p.月計 && p.月計[S.size] != null).map((p) => Number(p.月.slice(5, 7)) + "月の生産 " + fmt(p.月計[S.size]) + "本").join("・")}（日程計画・{S.size}）
                </p>
              )}
              {S.足りなくなる日 && (
                <p className="text-[12px] font-semibold" style={{ color: "#b91c1c" }} data-forecast-short="1">
                  {md(S.足りなくなる日)} に在庫がマイナスになります（配車表の出荷に、在庫と生産が追いつかない）
                </p>
              )}
              {S.予算の出荷計 > 0 && (
                <div className="text-[11px] text-slate-600" style={{ display: "flex", flexDirection: "column", gap: 2 }} data-forecast-budget-note="1">
                  <p><b style={{ color: "#7c3aed" }}>紫の「予」の出荷</b>は予定です。配車表が空いた平日に、予算達成の理論値を日割りで入れています（{data.予算の元 || "予算"}{data.配車表まで ? "。配車表は " + md(data.配車表まで) + " まで" : ""}）。</p>
                  {Object.keys(data.予算の計算 || {}).sort().map((ym) => {
                    const c = data.予算の計算[ym] && data.予算の計算[ym][S.size];
                    if (!c || !c.日数) return null;
                    return (
                      <p key={ym} className="tabular-nums" data-forecast-budget-month={ym}>
                        {Number(ym.slice(5, 7))}月：予算 {fmt(c.予算)} − 出荷済 {fmt(c.出荷済)} − 配車表 {fmt(c.配車表)} ＝ 残り {fmt(c.残り)} → 空いた{c.日数}日で <b style={{ color: VIZ.ink }}>1日 {fmt(c.一日)}本</b>
                      </p>
                    );
                  })}
                </div>
              )}
              <div className="rounded-md border border-slate-200 overflow-hidden" data-forecast-table="1">
                <div className="flex text-[10px] font-semibold text-slate-500 bg-slate-50 px-2 py-1.5 tabular-nums">
                  <span style={{ width: 58 }}>日</span><span style={{ flex: 1, textAlign: "right" }}>生産</span>
                  {S.受検予定表 && <span style={{ flex: 1, textAlign: "right" }}>受検</span>}
                  <span style={{ flex: 1, textAlign: "right" }}>出荷</span>
                  <span style={{ flex: 1, textAlign: "right" }}>在庫</span><span style={{ flex: 1.2, textAlign: "right" }}>出荷可能</span>
                </div>
                {S.rows.map((r) => {
                  const w = wd(r.日付), today = data && r.日付 === data.today;
                  return (
                    <div key={r.日付} className="flex text-[12px] px-2 py-1.5 border-t border-slate-100 tabular-nums" data-forecast-row={r.日付}
                      style={{ color: VIZ.ink, background: today ? "#eff6ff" : w === 0 || w === 6 ? "#f8fafc" : undefined, fontWeight: today ? 600 : 400 }}>
                      <span style={{ width: 58, color: w === 0 ? "#b91c1c" : w === 6 ? "#1d4ed8" : undefined }}>{md(r.日付)}</span>
                      <span style={{ flex: 1, textAlign: "right", color: r.生産 ? "#15803d" : VIZ.muted }}>{r.生産 == null ? "計画なし" : r.生産 ? "+" + fmt(r.生産) : "—"}</span>
                      {S.受検予定表 && <span style={{ flex: 1, textAlign: "right", color: r.受検 ? "#0369a1" : VIZ.muted }}>{r.受検 == null ? "なし" : r.受検 ? fmt(r.受検) : "—"}</span>}
                      <span style={{ flex: 1, textAlign: "right", color: r.出荷 ? (r.予算 ? "#7c3aed" : "#c2410c") : VIZ.muted }} data-forecast-budget={r.予算 ? "1" : undefined}>{r.出荷 ? "−" + fmt(r.出荷) + (r.予算 ? "予" : "") : "—"}</span>
                      <span style={{ flex: 1, textAlign: "right", color: r.在庫 < 0 ? "#b91c1c" : undefined }}>{fmt(r.在庫)}</span>
                      <span style={{ flex: 1.2, textAlign: "right", fontWeight: 700, color: r.出荷可能 < 0 ? "#b91c1c" : "#15803d" }}>{fmt(r.出荷可能)}</span>
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={() => setChart(!chart)} data-forecast-chart-toggle="1" className="text-[11px]" style={{ background: "none", border: "none", padding: 0, color: NAVY }}>{chart ? "グラフをたたむ ▲" : "グラフで見る ▼"}</button>
              {chart && <ForecastChart rows={S.rows} />}
            </div>
          )}
          {data && (data.notes || []).map((n, i) => <p key={i} className="text-[10px] text-amber-700">{n}</p>)}
          {data && !data.error && (
            <Help label="この表の出し方">
              在庫は、受検が済んだ容器だけです。アプリの置場の本数（{data.在庫の元 || "野外置場"}）から未受検を引き、毎日「受検」（受検予定表が無い月は作った日の翌々日）を足して「出荷」を引いたものです。
              出荷は配車表のその日の合計です。配車表が空いた平日（明日から。そのサイズの出荷が0の日。年末年始・祝日を除く）には、予算を達成するための理論値を日割りで入れています（紫の字・「予」）。理論値＝（{data.予算の元 || "予算"}の月の本数 − 今月の出荷済（配車表の今日より前の日）− 配車表に書いてある分）÷ 空いた日の数。生産は容器班別日程計画の日別（{(data.plans || []).map((p) => p.ファイル).join("・") || "—"}。「品」の行）です。
              出荷可能は、その日に出せる在庫です。在庫のうち受検が済んだ容器から、その日までの配車表の出荷と、引当済み（その日より後に出荷するもの）を引いたものです。引当済みは、指図書の容器番号と、受注出荷計画表の「引当数」のうち指図書がまだの分（基幹は指図書の前から引当している。希望日が過ぎたものは今日から引く）です。作った容器は受検の日から出せるとして数えます（受検予定表{(data.insp || []).length ? "：" + data.insp.map((x) => x.ファイル).join("・") : "が無い月は作った日の翌々日"}。今日の出せる在庫は置場の本数から生産ロットの未受検を引いたもの）。
            </Help>
          )}
        </Card>
      )}
    </div>
  );
}

/* ---------- 出荷前の準備（12/4 落合さん：出荷で「出荷前に在庫が足りるか」） ----------
   1. サイズごと：2週間先までの注文のまだ引当していない本数 と 基幹の引当可能な在庫
   2. 指図書ごと：容器が受検済か・保留が混ざっていないか。開いたときに読む。 */
const READY_TONE = { 足りる: ["#dcfce7", "#15803d"], 生産で間に合う見込み: ["#fef3c7", "#b45309"], 足りない: ["#fee2e2", "#b91c1c"] };
function ShipReady() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(() => memoData_("shipReady"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [show, setShow] = useState({});
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("shipReady", r); })
      .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); }).getShipReady(!!force);
  };
  useEffect(() => { if (open && !busy && memoStale_("shipReady", data)) load(false); }, [open]);
  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString());
  const md = (d) => String(d || "").slice(5).replace("-", "/");
  const toggle = (k) => setShow(Object.assign({}, show, { [k]: !show[k] }));
  const bad = data ? (data.orders || []).filter((o) => o.保留 || o.未受検).length : 0;
  return (
    <div data-ship-ready="1">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left flex items-baseline gap-2" style={{ background: "none", border: "none", padding: 0 }}>
        <span className="text-sm font-bold shrink-0 tracking-wide" style={{ color: "#1e293b" }}>出荷前の準備</span>
        <span className="text-xs text-slate-400 truncate">2週間先まで：在庫は足りるか・指図書の容器は出せるか</span>
        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>{open ? "たたむ ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <Card className="p-3 space-y-3" style={{ marginTop: 12 }}>
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] text-slate-500 truncate">{data ? md(data.today) + "〜" + md(data.until) + "　" + (data.at || "") : busy ? "読み込み中…" : ""}</span>
            <button type="button" disabled={busy} onClick={() => load(true)} data-ready-reload="1"
              className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white shrink-0" style={{ marginLeft: "auto", color: NAVY }}>{busy ? "読み込み中…" : "読み直す"}</button>
          </div>
          {err && <p className="text-[11px] text-amber-700">{err}</p>}
          {data && data.error && <p className="text-[11px] text-amber-700">{errMsg_(data.error)}</p>}
          {data && (data.notes || []).map((n, i) => <p key={i} className="text-[10px] text-amber-700">{n}</p>)}
          {data && !data.error && (
            <div data-ready-sizes="1">
              <div className="text-[12px] font-bold mb-1" style={{ color: NAVY }}>在庫は足りるか（サイズごと）</div>
              {(data.sizes || []).filter((S) => S.未引当 || S.在庫).map((S) => {
                const tone = READY_TONE[S.判定] || READY_TONE.足りる, k = "s|" + S.size;
                const extra = Object.keys(S.特殊 || {}).map((x) => x + " " + fmt(S.特殊[x])).join("・");
                return (
                  <div key={S.size} data-ready-size={S.size} className="rounded-md border border-slate-200 p-2" style={{ marginTop: 6 }}>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[13px] font-bold" style={{ color: NAVY }}>{S.size}</span>
                      <span className="text-[11px] px-1 rounded font-semibold" style={{ background: tone[0], color: tone[1] }} data-ready-judge="1">{S.判定}</span>
                      {S.不足 > 0 && <span className="text-[11px] font-semibold tabular-nums" style={{ color: tone[1] }}>{md(S.不足の日)}から {fmt(S.不足)}本 足りない</span>}
                    </div>
                    <div className="text-[11px] text-slate-600 tabular-nums" style={{ marginTop: 2 }}>
                      まだ引当していない注文 {fmt(S.未引当)}本（{S.注文の数}件）・基幹の引当可能 {fmt(S.在庫)}本
                    </div>
                    {extra && <div className="text-[10px] text-slate-500">ほかに {extra}（仕様つき。数えていない）</div>}
                    {S.計画 != null && <div className="text-[10px] text-slate-500 tabular-nums">今月の生産：計画 {fmt(S.計画)}本・実績 {fmt(S.実績)}本・残り {fmt(S.生産の残り)}本</div>}
                    {S.注文.length > 0 && (
                      <button type="button" onClick={() => toggle(k)} data-ready-toggle={k} className="text-[11px]" style={{ background: "none", border: "none", padding: 0, color: NAVY, marginTop: 2 }}>{show[k] ? "注文をたたむ ▲" : "注文を見る ▼"}</button>
                    )}
                    {show[k] && (
                      <div data-ready-list={k} style={{ marginTop: 2 }}>
                        {S.注文.map((o, i) => (
                          <div key={i} className="text-[11px] tabular-nums flex gap-2" style={{ color: o.累計 > S.在庫 ? "#b91c1c" : VIZ.ink }}>
                            <span className="shrink-0" style={{ minWidth: 40, color: o.過ぎた ? "#c2410c" : undefined }}>{md(o.日)}</span>
                            <span className="shrink-0" style={{ minWidth: 44, textAlign: "right" }}>{fmt(o.本数)}本</span>
                            <span className="truncate">{o.出荷先}</span>
                            <span className="shrink-0 text-slate-400" style={{ marginLeft: "auto" }}>計 {fmt(o.累計)}</span>
                          </div>
                        ))}
                        {S.注文の数 > S.注文.length && <p className="text-[10px] text-slate-400">ほか {S.注文の数 - S.注文.length} 件</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {data && !data.error && (
            <div data-ready-orders="1">
              <div className="text-[12px] font-bold mb-1" style={{ color: NAVY }}>指図書の容器は出せるか{bad ? "（要確認 " + bad + "件）" : ""}</div>
              {(data.orders || []).length === 0 && <p className="text-[11px] text-slate-500">2週間先までの指図書はありません</p>}
              {(data.orders || []).map((o) => {
                const k = "o|" + o.依頼No + "|" + o.枝番, ok = !o.保留 && !o.未受検;
                return (
                  <div key={k} data-ready-order={o.依頼No} className="border-t border-slate-100" style={{ paddingTop: 4, marginTop: 4 }}>
                    <button type="button" onClick={() => toggle(k)} className="w-full text-left flex items-baseline gap-2 flex-wrap" style={{ background: "none", border: "none", padding: 0 }}>
                      <span className="text-[11px] tabular-nums shrink-0" style={{ color: VIZ.ink, minWidth: 34 }}>{md(o.出荷希望日)}</span>
                      <span className="text-[12px] font-semibold tabular-nums shrink-0" style={{ color: NAVY }}>{o.依頼No}</span>
                      <span className="text-[11px] tabular-nums shrink-0" style={{ color: VIZ.ink }}>{o.サイズ} {fmt(o.本数)}本</span>
                      {o.保留 > 0 && <span className="text-[10px] px-1 rounded font-semibold" style={{ background: "#f3e8ff", color: "#7e22ce" }}>保留 {fmt(o.保留)}</span>}
                      {o.未受検 > 0 && <span className="text-[10px] px-1 rounded font-semibold" style={{ background: "#fef3c7", color: "#b45309" }}>未受検 {fmt(o.未受検)}</span>}
                      {ok && (o.出せる ? <span className="text-[10px] px-1 rounded" style={{ background: "#dcfce7", color: "#15803d" }}>出せる</span>
                        : <span className="text-[10px] px-1 rounded" style={{ background: "#f1f5f9", color: "#475569" }}>ロット無し</span>)}
                      <span className="text-[11px] text-slate-500 truncate" style={{ flex: 1, minWidth: 80 }}>{o.出荷先}</span>
                    </button>
                    {show[k] && (
                      <div className="text-[11px] text-slate-600" data-ready-detail={o.依頼No} style={{ paddingLeft: 8, overflowWrap: "anywhere" }}>
                        <div className="tabular-nums">番号：{o.番号.join("、")}</div>
                        <div className="tabular-nums">受検済・入庫済 {fmt(o.出せる)}本{o.ロット無し ? "・ロット無し " + fmt(o.ロット無し) + "本（アプリを使う前の在庫など）" : ""}</div>
                        {o.保留のロット.map((x, i) => <div key={"h" + i} style={{ color: "#7e22ce" }}>保留：{x}</div>)}
                        {o.未受検のロット.map((x, i) => <div key={"u" + i} style={{ color: "#b45309" }}>未受検：{x}</div>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <Help label="この画面の見方">在庫は基幹の在庫照会CSV（引当可能・仕様が空のもの）、注文は受注出荷計画表（数量 − 引当数）です。生産で間に合うかは今月の計画の残りで見た目安です（作ってから受検・基幹に入るまで日がかかります）。</Help>
        </Card>
      )}
    </div>
  );
}

function ShipProgressTab({ data, staff, worker, onWorker, onStep, onCancel, onAddStaff, busy, onRefresh, log, onLoadLog, saving, msg, onMsg,
  markAi, onPhoto, markResults, onCloseResult, onSetKey }) {
  const [keyInput, setKeyInput] = useState("");
  const camRef = React.useRef(null);
  const camKey = React.useRef(null);
  const canPhoto = !!(markAi && markAi.hasKey);
  // 撮る：ファイルの入力を1つだけ持ち、どの指図書の写真かを覚えておいて開く
  const openCamera = (o) => { camKey.current = o; if (camRef.current) { camRef.current.value = ""; camRef.current.click(); } };
  const onCamChange = (e) => {
    const f = e.target.files && e.target.files[0];
    const o = camKey.current;
    if (!f || !o) return;
    shrinkPhoto_(f).then((dataUrl) => onPhoto(o, dataUrl)).catch((err) => onMsg && onMsg(errMsg_(err), "error"));
  };
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [showLog, setShowLog] = useState(false);
  /* ★ 12/15 落合さん「出荷の進捗で日ごとにしまえるようにして」：日ごとにたたむ。最初は過ぎた日をたたみ、今日から先を開く。
       押して変えた日はこの端末で覚えておく */
  const [dayOpen, setDayOpen] = useState(() => { try { return JSON.parse(localStorage.getItem("nodaShipDayOpen") || "{}") || {}; } catch (e) { return {}; } });
  const setDay = (date, v) => setDayOpen((m) => { const n = { ...m, [date]: v }; try { localStorage.setItem("nodaShipDayOpen", JSON.stringify(n)); } catch (e) { /* 覚えられなくても動く */ } return n; });
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("現場");
  const names = ((staff && staff.staff) || []).map((x) => x.名前);
  const knownWorker = worker && names.indexOf(worker) >= 0;

  // ★ 番号で調べるは進捗とは別に読むので、進捗が読み込み中・エラーでも出す
  if (!data) return <div className="space-y-4"><ShipReady /><p className="text-xs text-slate-500 py-2">読み込み中…</p></div>;
  if (data.error) return <div className="space-y-4"><ShipReady /><p className="text-xs text-amber-700 py-2" style={{ overflowWrap: "anywhere" }}>{errMsg_(data.error)}</p></div>;
  const days = data.days || [];
  const n = (v) => Number(v || 0).toLocaleString();
  const isDayOpen = (d) => (d.date in dayOpen ? dayOpen[d.date] : !d.past);
  const allOpen = days.length > 0 && days.every(isDayOpen);
  /* ★ 段階は「指図書 → マーク → ダブルチェック → チェック完了 → 出荷」（10/26 落合さん）。
       人が押すのはマーク・ダブルチェック（と、前もって出したときの出荷済）。押すボタンは
       次にやる段階の1つだけ出す（どれを押せばよいか迷わないように）。 */
  const nextStep = (o) => !o.mark ? "マーク" : !o.dcheck ? "ダブルチェック" : !o.shipped ? "出荷済" : null;
  const lastRec = (o) => (o.shipped && !o.shipped.auto && !o.shipped.list) ? ["出荷済", o.shipped] : o.dcheck ? ["ダブルチェック", o.dcheck] : o.mark ? ["マーク", o.mark] : null;
  const isPending = (o) => o.pending != null ? o.pending : (!o.mark || !o.dcheck || o.check === "チェック前");

  const MSG_TONE = { ok: ["#dcfce7", "#15803d"], info: ["#e0f2fe", "#0369a1"], warn: ["#fef3c7", "#b45309"], error: ["#fee2e2", "#b91c1c"] };
  return (
    <div className="space-y-4">
      {msg && (
        <div data-ship-msg="1" className="text-[12px] font-semibold px-3 py-2 rounded-md"
          style={{ position: "sticky", top: 4, zIndex: 20, background: MSG_TONE[msg.tone][0], color: MSG_TONE[msg.tone][1], boxShadow: "0 1px 4px rgba(0,0,0,.12)" }}>
          {msg.text}
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" onChange={onCamChange} style={{ display: "none" }} data-mark-camera="1" />
      <ShipReady />
      {/* AIのキー（持ち主だけに出す。入っていなければマークの写真照合は出さない） */}
      {markAi && !markAi.hasKey && markAi.canSetKey && (
        <Card className="p-3">
          <div className="text-xs font-semibold mb-1" style={{ color: NAVY }}>マークの写真照合を使うには、AI（Gemini）のキーを入れてください</div>
          <div className="flex gap-2 flex-wrap">
            <input value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="AIza…" type="password"
              className="text-sm px-2 py-1 rounded-md border border-slate-300" style={{ width: 220 }} />
            <button onClick={() => onSetKey(keyInput.trim(), () => setKeyInput(""))} disabled={!keyInput.trim()}
              className="text-xs px-3 py-1 rounded-md font-semibold text-white" style={{ background: NAVY, opacity: keyInput.trim() ? 1 : 0.5 }}>入れる</button>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">キーはスクリプトの設定にしまい、画面には出しません。入れられるのはスクリプトの持ち主だけです。</div>
        </Card>
      )}
      {/* 記録する人 */}
      <Card className="p-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold" style={{ color: NAVY }}>記録する人</span>
          <select id="ship-worker" value={knownWorker ? worker : ""} onChange={(e) => onWorker(e.target.value)}
            className="text-sm px-2 py-1 rounded-md border bg-white"
            style={{ minWidth: 140, borderColor: knownWorker ? "#cbd5e1" : "#f59e0b", borderWidth: knownWorker ? 1 : 2 }}>
            <option value="">— 名前を選ぶ —</option>
            {names.map((nm) => <option key={nm} value={nm}>{nm}</option>)}
          </select>
          <button onClick={() => setAdding(!adding)}
            className="text-[11px] px-2 py-1 rounded-md bg-slate-100 text-slate-600">{adding ? "やめる" : "名前を足す"}</button>
          {!knownWorker && <span className="text-[11px] font-semibold text-amber-700">押す前に、名前を選んでください</span>}
        </div>
        {adding && (
          <div className="flex items-center gap-2 flex-wrap mt-2">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="名前（例：野田 太郎）"
              className="text-sm px-2 py-1 rounded-md border border-slate-300" style={{ width: 170 }} />
            <select value={newRole} onChange={(e) => setNewRole(e.target.value)}
              className="text-sm px-2 py-1 rounded-md border border-slate-300 bg-white">
              {((staff && staff.roles) || ["事務", "出荷", "現場", "管理"]).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button disabled={!newName.trim() || busy}
              onClick={() => onAddStaff(newName.trim(), newRole, () => { onWorker(newName.trim().replace(/[\s　]+/g, " ")); setNewName(""); setAdding(false); })}
              className="text-xs px-3 py-1 rounded-md font-semibold text-white" style={{ background: NAVY, opacity: !newName.trim() || busy ? 0.5 : 1 }}>足す</button>
          </div>
        )}
      </Card>

      <div className="flex items-center gap-2 flex-wrap">
        {[["すべて", false], ["まだのもの", true]].map(([lab, v]) => (
          <button key={lab} onClick={() => setOnlyTodo(v)}
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold"
            style={{ background: onlyTodo === v ? NAVY : "#f1f5f9", color: onlyTodo === v ? "#fff" : VIZ.ink2, border: "none" }}>{lab}</button>
        ))}
        <button onClick={() => { const v = !showLog; setShowLog(v); if (v && onLoadLog) onLoadLog(); }}
          className="px-2.5 py-1 rounded-md text-[11px] font-semibold"
          style={{ background: showLog ? "#7c3aed" : "#f5f3ff", color: showLog ? "#fff" : "#6d28d9", border: "none" }}>チェックの実績</button>
        {days.length > 1 && (
          <button onClick={() => { const v = !allOpen; days.forEach((d) => setDay(d.date, v)); }} data-ship-allday="1"
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold" style={{ background: "#f1f5f9", color: NAVY, border: "none" }}>
            {allOpen ? "全部たたむ ▲" : "全部ひらく ▼"}</button>
        )}
        <button onClick={onRefresh} className="ml-auto text-[11px] text-slate-500 inline-flex items-center gap-1">
          <RefreshCw size={12} className={busy ? "animate-spin" : ""} />読み直す
        </button>
      </div>

      {showLog && <Card className="p-3"><WorkLogPanel log={log} /></Card>}

      {days.length === 0 && <p className="text-xs text-slate-500">この期間の指図書はありません。</p>}
      {days.map((d) => {
        const items = onlyTodo ? d.items.filter(isPending) : d.items;
        if (onlyTodo && items.length === 0) return null;
        const sum = (f) => d.items.reduce((a, o) => a + (f(o) ? o.qty : 0), 0);
        const mq = d.markQty != null ? d.markQty : sum((o) => o.mark);
        const dq = d.dcheckQty != null ? d.dcheckQty : sum((o) => o.dcheck);
        const sq = d.shippedQty != null ? d.shippedQty : sum((o) => o.shipped);
        const head = (label, v) => (
          <span className="text-[10px] font-semibold tabular-nums px-1.5 rounded whitespace-nowrap"
            style={{ background: v >= d.qty ? "#dcfce7" : "#f1f5f9", color: v >= d.qty ? "#15803d" : VIZ.ink2 }}>
            {label} {n(v)}/{n(d.qty)}
          </span>
        );
        return (
          <Card key={d.date} className="p-0 overflow-hidden">
            <div className="flex items-baseline flex-wrap px-3 py-2 border-b border-slate-100" role="button" data-ship-day={d.date}
              onClick={() => setDay(d.date, !isDayOpen(d))}
              style={{ background: d.today ? "#eff6ff" : undefined, columnGap: 8, rowGap: 4, cursor: "pointer" }}>
              <span className="text-sm font-bold tabular-nums" style={{ color: NAVY }}>{d.label}</span>
              <span className="text-[11px] text-slate-400">({d.weekday}){d.today ? " 今日" : ""}</span>
              <span className="text-[11px] text-slate-500 tabular-nums">{n(d.qty)}本</span>
              <span className="ml-auto flex flex-wrap" style={{ columnGap: 4, rowGap: 4 }}>
                {head("マーク", mq)}{head("ダブル", dq)}{head("出荷済", sq)}
                <span className="text-[11px]" style={{ color: NAVY }}>{isDayOpen(d) ? "▲" : "▼"}</span>
              </span>
            </div>
            <div className="divide-y divide-slate-100" style={{ display: isDayOpen(d) ? undefined : "none" }}>
              {items.map((o) => {
                const step = nextStep(o);
                const last = lastRec(o);
                const mine = saving === o.key;   // この行を記録中
                /* ★ ボタンは止めない（止めると押しても何も起きないように見える）。
                     名前がまだなら、押したときにそう言って、名前の欄へ連れて行く */
                const press = (fn) => {
                  if (saving) return;
                  if (!knownWorker) {
                    onMsg && onMsg("先に上の「記録する人」で名前を選んでください", "warn");
                    const el = document.getElementById("ship-worker");
                    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus(); }
                    return;
                  }
                  fn();
                };
                return (
                  <div key={o.key} data-ship-row={o.key} className="px-3 py-2"
                    style={{ background: !isPending(o) ? "#f8fafc" : undefined }}>
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline flex-wrap" style={{ columnGap: 6, rowGap: 2 }}>
                          <span className="text-sm font-semibold tabular-nums" style={{ color: NAVY }}>{shipLabel_(o)}</span>
                          {o.size && <span className="text-[10px] px-1 rounded bg-slate-100 text-slate-600">{o.size}</span>}
                          <span className="text-[12px] tabular-nums" style={{ color: VIZ.ink2 }}>{o.qty}本</span>
                        </span>
                        <span className="block text-[11px] truncate" style={{ color: VIZ.muted }}>{o.dest}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {(o.copyUrl || o.url) && (
                          <a href={o.copyUrl || o.url} target="_blank" rel="noopener noreferrer"
                            onClick={(e) => openPdfQuick_(e, o.copyUrl || o.url, "指図書 " + shipLabel_(o))}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-white"
                            style={{ background: "#2563eb" }}><FileText size={11} />開く</a>
                        )}
                        {/* ★ マークは写真で照合できる（AIのキーが入っていれば）。写真なしで押すこともできる */}
                        {step === "マーク" && canPhoto && (
                          <button onClick={() => press(() => openCamera(o))}
                            className="text-xs px-3 py-1.5 rounded-md font-bold text-white whitespace-nowrap"
                            style={{ background: "#0e7490", opacity: mine ? 0.6 : 1 }}>
                            {mine ? "照合中…" : "📷 マーク"}
                          </button>
                        )}
                        {step && !(step === "マーク" && canPhoto) && (
                          <button onClick={() => press(() => onStep(o, step))}
                            className="text-xs px-3 py-1.5 rounded-md font-bold text-white whitespace-nowrap"
                            style={{ background: step === "出荷済" ? "#15803d" : step === "マーク" ? "#0e7490" : "#7c3aed", opacity: mine ? 0.6 : 1 }}>
                            {mine ? "記録中…" : step}
                          </button>
                        )}
                      </span>
                    </div>
                    {step === "マーク" && canPhoto && !mine && (
                      <div className="text-right -mt-0.5">
                        <button onClick={() => press(() => onStep(o, "マーク"))} className="text-[10px] text-slate-500 underline">写真なしでマークにする</button>
                      </div>
                    )}
                    {markResults && markResults[o.key] && (
                      <MarkVerdict r={markResults[o.key]} onClose={() => onCloseResult(o.key)}
                        onRetry={() => press(() => openCamera(o))}
                        onForce={() => press(() => onStep(o, "マーク", "写真照合:" + (markResults[o.key].verdict || {}).result + "→人が確認 写真:" + (markResults[o.key].photoId || "")))} />
                    )}
                    {/* 段階：マーク → ダブルチェック → チェック完了 → 出荷 */}
                    <div className="flex items-center flex-wrap mt-1" style={{ columnGap: 4, rowGap: 4 }}>
                      <StepPill label="マーク" rec={o.mark} />
                      <span className="text-[10px] text-slate-300">›</span>
                      <StepPill label="ダブルチェック" rec={o.dcheck} />
                      <span className="text-[10px] text-slate-300">›</span>
                      {o.check
                        ? <StepPill label={o.check === "チェック前" ? "チェック前" : "チェック完了"} state={o.check === "チェック前" ? "warn" : "done"} />
                        : <StepPill label="チェック —" state="todo" />}
                      <span className="text-[10px] text-slate-300">›</span>
                      {o.shipped && o.shipped.list
                        ? <StepPill label="出荷（一覧表チェック）" state="done" />
                        : o.shipped && o.shipped.auto
                        ? <StepPill label="出荷（出荷日）" state="done" />
                        : <StepPill label="出荷" rec={o.shipped} />}
                      {last && (
                        <button
                          onClick={() => press(() => { if (window.confirm(shipLabel_(o) + " の「" + last[0] + "」を取り消しますか？")) onCancel(last[1].id, o, last[0]); })}
                          className="ml-auto text-[10px] px-1.5 py-0.5 rounded text-slate-500 bg-slate-100">
                          {last[0]}を取消
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
      <Help label="この画面の見方">
        段階：指図書 → マーク（指図書の商店名・社章などを現品と照らす）→ ダブルチェック（対比表と照らす）→ チェック完了（書き込みアプリ。50kg・30kg）→ 出荷。
        出荷は出荷希望日の当日で自動（前もって出したときだけ押す）。指図書は {data.from}〜{data.to} の出荷希望日のぶん（1時間おきに取り込み）。
      </Help>
    </div>
  );
}

function ArmTab({ plan }) {
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <Collapsible tone="card" title="アーム出荷予定"
          note={plan && plan.sourceName ? "元：" + plan.sourceName : ""}
          closedNote={plan && plan.total ? "直近1か月 " + plan.total + "台" : ""}>
          <ArmPlan plan={plan} />
        </Collapsible>
      </div>
    </div>
  );
}

function DispatchTab({ grid, onSaveCell, onWeek, saving }) {
  /* 畳んだときに見出しの横に出す内容（週と出荷台数）。
     何も見えなくなると畳んだ意味が無い。 */
  const closedNote = (() => {
    if (!grid || !grid.days || grid.days.length === 0) return "";
    const trucks = grid.trucks || [];
    const days = grid.days;
    const ship = days.reduce((sum, d) => sum + trucks.filter((t) => {
      const c = t.cells[d.col];
      return c && c.kind === "出荷";
    }).length, 0);
    return (grid.weekLabel ? grid.weekLabel + "・" : "") + "出荷 " + ship + "台";
  })();

  return (
    <div className="space-y-6">
      {/* ---- 配車表（トラック×日付）。細かく見て、その場で直せる ---- */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <Collapsible tone="card" title="トラック運行スケジュール"
          note={grid && grid.source && grid.source !== "スプレッドシート" ? "元：" + grid.source : ""}
          closedNote={closedNote}>
          <DispatchGrid grid={grid} onSave={onSaveCell} onWeek={onWeek} saving={saving} />
        </Collapsible>
      </div>

      {/* ★ ここにあった「日ごとの内訳」は削除した。
             同じ配車表を読んだ getDispatchTodayData の結果を、日のチップ＋
             カード＋出荷リストでもう一度描いていたので、1画面に同じ日が
             3回出ていた（表・チップ・リスト）。しかも行き先は県名を含むマス
             だけに絞られ、車種と会社名は左右にさかのぼる推測で拾っていて、
             上の表（構造どおりに読んでいる）より情報が少なく不正確だった。
             上の「日」表示が同じことを全部やっている。 */}
    </div>
  );
}


/* ---------- 今日（12/5 落合さん「もっと分かりやすく簡単で完成度の高いアプリにして」） ----------
   アプリを開いたら最初に出る画面。今日の出荷と、気をつけること（ほかのタブの数字を集めたもの）を1画面で。
   どの行もタップすると、くわしいタブへ。番号で調べるもここで使える。 */
const HOME_LEVEL = { red: ["#fee2e2", "#b91c1c", "!"], amber: ["#fef3c7", "#b45309", "!"], info: ["#ede9fe", "#6d28d9", "i"] };
const HOME_TAB_NAME = { orders: "受注", ship: "出荷", yard: "在庫", yardcap: "在庫", stock: "在庫", dispatch: "出荷", arm: "出荷", actuals: "生産", prod: "生産" };
function HomeTab({ data, onGo, onRefresh }) {
  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString());
  const ship = (data && data.ship) || {};
  const row = (key, left, main, sub, go) => (
    <button key={key} type="button" onClick={() => onGo(go)} data-home-go={go}
      className="w-full text-left flex items-center gap-3 py-2.5 border-t border-slate-100"
      style={{ background: "none", borderLeft: "none", borderRight: "none", borderBottom: "none", padding: "10px 0" }}>
      {left}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="block text-[14px] font-semibold" style={{ color: VIZ.ink }}>{main}</span>
        {sub && <span className="block text-[11px] text-slate-500">{sub}</span>}
      </span>
      <span className="text-slate-400 shrink-0" style={{ fontSize: 18 }}>›</span>
    </button>
  );
  const dayBox = (d, title) => (
    <div className="rounded-lg border border-slate-200 p-3" style={{ flex: 1, minWidth: 0 }}>
      <div className="text-[11px] text-slate-500">{title}{d ? "　" + d.label + "(" + d.weekday + ")" : ""}</div>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-bold tabular-nums" style={{ color: VIZ.ink }}>{d ? fmt(d.本数) : "—"}</span>
        <span className="text-[11px] text-slate-400">本</span>
      </div>
      <div className="text-[11px] tabular-nums" style={{ color: d && d.まだ ? "#b45309" : "#15803d" }}>
        {d ? (d.まだ ? "まだ " + fmt(d.まだ) + "本" : "準備できています") : "予定なし"}
      </div>
    </div>
  );
  const alerts = (data && data.alerts) || [];
  return (
    <div className="space-y-4" data-home="1">
      {/* 気をつけること */}
      <Card className="p-4">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold" style={{ color: NAVY }}>気をつけること</span>
          {data && data.at && <span className="text-[10px] text-slate-400">{String(data.at).slice(11)} 時点</span>}
          <button type="button" onClick={onRefresh} data-home-reload="1" className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white"
            style={{ marginLeft: "auto", color: NAVY }}>読み直す</button>
        </div>
        {!data && <p className="text-[12px] text-slate-500" style={{ marginTop: 8 }}>読み込み中…</p>}
        {data && data.error && <p className="text-[12px] text-amber-700" style={{ marginTop: 8 }}>{errMsg_(data.error)}</p>}
        {data && !data.error && alerts.length === 0 && (
          <div className="flex items-center gap-2" style={{ marginTop: 10 }} data-home-ok="1">
            <span className="inline-flex items-center justify-center rounded-full text-white font-bold" style={{ width: 22, height: 22, background: "#16a34a", fontSize: 13 }}>✓</span>
            <span className="text-[14px] font-semibold" style={{ color: "#15803d" }}>いま気をつけることはありません</span>
          </div>
        )}
        {alerts.length > 0 && (
          <div style={{ marginTop: 6 }}>
            {alerts.map((a) => {
              const t = HOME_LEVEL[a.level] || HOME_LEVEL.info;
              return row(a.key, <span className="inline-flex items-center justify-center rounded-full font-bold shrink-0" style={{ width: 24, height: 24, background: t[0], color: t[1], fontSize: 13 }}>{t[2]}</span>,
                a.text, HOME_TAB_NAME[a.go] ? HOME_TAB_NAME[a.go] + "で見る" : "", a.go);
            })}
          </div>
        )}
        {data && (data.notes || []).map((n, i) => <p key={i} className="text-[10px] text-slate-400">{n}</p>)}
      </Card>

      {/* 出荷 */}
      <Card className="p-4">
        <button type="button" onClick={() => onGo("ship")} className="w-full text-left flex items-baseline" style={{ background: "none", border: "none", padding: 0 }}>
          <span className="text-sm font-bold" style={{ color: NAVY }}>出荷</span>
          <span className="text-[11px] ml-auto" style={{ color: NAVY }}>出荷の進捗 ›</span>
        </button>
        <div className="flex gap-2" style={{ marginTop: 8 }} data-home-ship="1">
          {dayBox(ship.today, "今日")}
          {dayBox(ship.next, "次の出荷日")}
        </div>
        {data && data.arm && row("arm", <span className="text-[11px] font-bold shrink-0 rounded-md px-1.5 py-0.5" style={{ background: "#e0f2fe", color: "#0369a1" }}>アーム</span>,
          "次の出荷 " + data.arm.label + "(" + data.arm.weekday + ") " + data.arm.台数 + "台", "", "arm")}
        {data && data.lots && row("lots", <span className="text-[11px] font-bold shrink-0 rounded-md px-1.5 py-0.5" style={{ background: "#f1f5f9", color: "#475569" }}>生産</span>,
          "未受検 " + fmt(data.lots.未受検本数) + "本・受検済 " + fmt(data.lots.受検済本数) + "本", "まだ入庫していない生産ロット", "yardcap")}
      </Card>

      {/* 番号で調べる */}
      <TraceBox />
    </div>
  );
}

/* ---------- 受注：注文の一覧 ----------
   12/12 落合さん「全部の注文だして配車済み引当済みわかるよぉにして」、12/29「もっとわかりやすくて見やすい形にしたい」。
   上から ① 希望日を過ぎて、まだ出ていない注文（理由つき） ② 新しい注文・未出荷・出荷済み の切り替え ③ 日ごとの注文。
   日の見出しには「何が足りないか」だけを出す（未配車 n・未引当 n。無ければ「準備できた」）。
   細かいこと（引当案・容器番号・説明）は、注文を押したときと一番下のたたみに。
   ★ 本数は「まだ出していない本数」（一部出荷の注文は残りだけ）。出荷済みは出した本数を、出荷した日ごとに新しい順で。 */
const AO_FORM = 17;   // サーバ（getOrderWatch の form）とそろえる。前の形を覚えていたら読み直す
// ★ 12/29 落合さん「新しい注文を1番左にして」。12/30「開いたらこの形をデフォルトにして」：新しい注文を選び、月はたたんでおく
const AO_VIEWS = [["new", "新しい注文"], ["open", "未出荷"], ["shipped", "出荷済み"]];
const aoShipped_ = (o) => !!(o.出荷 && o.出荷.済);
const aoLeft_ = (o) => Math.max(0, o.本数 - (o.出荷 ? o.出荷.本数 : 0));
const aoFull_ = (o) => o.本数 > 0 && o.引当数 >= o.本数;
const aoSize_ = (o) => (o.サイズ === "50kg" || o.サイズ === "20kg" ? o.サイズ : "ほか");
function aoView_(list, v) { return (list || []).filter((o) => (v === "shipped" ? !!o.出荷 : aoShipped_(o) ? false : v === "new" ? !!o.新しい : true)); }
function aoNarrow_(list, size, need) {
  return list.filter((o) => (!size || aoSize_(o) === size) && (need === "disp" ? !o.配車 : need === "asg" ? !aoFull_(o) : true));
}
const aoQty_ = (o, v) => (v === "shipped" ? Math.min(o.本数, o.出荷.本数) : aoLeft_(o));
const aoSum_ = (list, v) => list.reduce((t, o) => t + aoQty_(o, v), 0);
/* 日ごと（純関数）。未出荷は出荷希望日の早い順、出荷済みは出荷した日の新しい順 */
function aoDays_(list, v) {
  const g = {};
  list.forEach((o) => { const k = (v === "shipped" ? o.出荷.日 : o.希望日) || ""; (g[k] = g[k] || []).push(o); });
  const keys = Object.keys(g).sort();
  if (v === "shipped") keys.reverse();
  return keys.map((k) => ({ date: k, items: g[k], qty: aoSum_(g[k], v), disp: g[k].filter((o) => !o.配車).length, asg: g[k].filter((o) => !aoFull_(o)).length }));
}
/* 月ごと（純関数） */
function aoMonths_(days) {
  const g = {}, out = [];
  days.forEach((d) => {
    const k = d.date.slice(0, 7);
    if (!g[k]) { g[k] = { month: k, label: k ? Number(k.slice(0, 4)) + "年" + Number(k.slice(5, 7)) + "月" : "日付なし", days: [], count: 0, qty: 0 }; out.push(g[k]); }
    g[k].days.push(d); g[k].count += d.items.length; g[k].qty += d.qty;
  });
  return out;
}
const aoFmt_ = (n) => Number(n || 0).toLocaleString();
const aoMd_ = (d) => { const x = String(d || ""); return x ? Number(x.slice(5, 7)) + "/" + Number(x.slice(8, 10)) : "—"; };
const aoWd_ = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); return m ? "日月火水木金土"[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] : ""; };
const AO_GRID = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 330px), 1fr))", columnGap: 20, alignItems: "start" };
const AO_TONE = { ok: ["#dcfce7", "#166534", "#dcfce7"], part: ["#fef3c7", "#92400e", "#fef3c7"], none: ["#fff", "#64748b", "#cbd5e1"], ng: ["#fee2e2", "#b91c1c", "#fee2e2"] };
function AoTag({ tone, children }) {
  const t = AO_TONE[tone];
  return <span className="text-[11px] font-semibold tabular-nums" style={{ background: t[0], color: t[1], border: "1px " + (tone === "none" ? "dashed " : "solid ") + t[2], borderRadius: 5, padding: "0 6px", lineHeight: "18px", whiteSpace: "nowrap" }}>{children}</span>;
}

/* 注文1件。押すと、住所・配車・引当案などの細かいこと */
function AoRow({ o, view, data, late }) {
  const [on, setOn] = useState(false);
  const no = o.依頼No + (o.枝番 && o.枝番 !== "0" ? "-" + o.枝番 : "");
  const plan = o.引当案, truck = o.配車 ? o.配車[0] : null;
  const col = o.サイズ === "50kg" ? VIZ.s1 : o.サイズ === "20kg" ? VIZ.s2 : "#64748b";
  const more = [
    ["依頼No", no], ["住所", o.住所], ["出荷希望日", o.希望日 ? aoMd_(o.希望日) + "（" + aoWd_(o.希望日) + "）" : ""],
    ["注文の本数", aoFmt_(o.本数) + "本" + (o.出荷 ? "（出荷 " + aoFmt_(o.出荷.本数) + "本・" + aoMd_(o.出荷.日) + "）" : "")],
    ["配車", o.配車 ? o.配車.map((x) => aoMd_(x.日) + " " + x.車).join("、") : ""],
    ["引当", o.指図書 ? "指図書が出ている" : aoShipped_(o) ? "" : aoFmt_(o.引当数) + " / " + aoFmt_(o.本数) + "本"],
    ["引当案", plan ? plan.番号.join("・") + (plan.置場.length ? "（" + plan.置場.join("・") + "）" : "") + (plan.不足 ? " 不足 " + aoFmt_(plan.不足) + "本" : "") : ""]];
  return (
    <button type="button" onClick={() => setOn(!on)} className="w-full text-left" data-ao-row={o.依頼No} aria-expanded={on}
      style={{ background: "none", border: "none", borderTop: "1px solid #f1f5f9", padding: "8px 0", display: "block" }}>
      <span className="flex items-start gap-2">
        <span className="font-bold tabular-nums shrink-0" style={{ fontSize: 11, color: "#fff", background: col, borderRadius: 5, width: 40, textAlign: "center", lineHeight: "20px" }}>{o.サイズ || "—"}</span>
        <span className="min-w-0" style={{ flex: 1 }}>
          <span className="block truncate font-semibold" style={{ color: VIZ.ink, fontSize: 14, lineHeight: "20px" }}>{o.出荷先 || o.住所 || "（出荷先不明）"}</span>
          <span className="block text-[11px] text-slate-500 truncate tabular-nums">{late ? "希望日 " + aoMd_(o.希望日) + "・" : ""}{no}{o.住所 && o.出荷先 ? "・" + o.住所 : ""}</span>
          {late && o.遅れ && o.遅れ.理由 && <span className="block text-[12px]" style={{ color: "#9a3412" }} data-ao-why="1">{o.遅れ.理由}</span>}
          <span className="flex gap-1 flex-wrap" style={{ marginTop: 4 }}>
            {view === "shipped" ? (
              <React.Fragment>
                {aoShipped_(o) ? <AoTag tone="ok">✓ 出荷済み</AoTag> : <AoTag tone="part">一部だけ出荷・残り {aoFmt_(aoLeft_(o))}本</AoTag>}
                {o.希望日 !== o.出荷.日 && <AoTag tone="none">希望日 {aoMd_(o.希望日)}</AoTag>}
              </React.Fragment>
            ) : (
              <React.Fragment>
                {o.出荷 && <AoTag tone="part">一部出荷 {aoFmt_(o.出荷.本数)}/{aoFmt_(o.本数)}</AoTag>}
                {truck ? <AoTag tone="ok">✓ 配車 {aoMd_(truck.日)} {truck.車}{o.配車.length > 1 ? " ほか" : ""}</AoTag> : <AoTag tone="none">{data.dispatchOk ? "未配車" : "配車 —"}</AoTag>}
                {o.指図書 ? <AoTag tone="ok">✓ 指図書あり</AoTag> : aoFull_(o) ? <AoTag tone="ok">✓ 引当済み</AoTag>
                  : o.引当数 > 0 ? <AoTag tone="part">引当 {aoFmt_(o.引当数)}/{aoFmt_(o.本数)}</AoTag> : <AoTag tone="none">未引当</AoTag>}
                {plan && plan.不足 > 0 && <AoTag tone="ng">在庫が {aoFmt_(plan.不足)}本 足りない</AoTag>}
                {view !== "new" && o.新しい && <AoTag tone="part">新しい</AoTag>}
              </React.Fragment>
            )}
          </span>
        </span>
        <span className="shrink-0 tabular-nums" style={{ textAlign: "right", lineHeight: "20px" }}>
          <span className="font-bold" style={{ color: VIZ.ink, fontSize: 17 }}>{aoFmt_(aoQty_(o, view))}</span><span className="text-[11px] text-slate-500">本</span>
          <span className="block text-[11px] text-slate-400">{on ? "▲" : "▼"}</span>
        </span>
      </span>
      {on && (
        <span className="block rounded-md" style={{ background: "#f8fafc", padding: "6px 10px", marginTop: 6 }} data-ao-more={o.依頼No}>
          {more.filter((x) => x[1]).map(([k, v]) => (
            <span key={k} className="flex gap-2 text-[12px]" style={{ lineHeight: 1.6 }}>
              <span className="text-slate-500 shrink-0" style={{ width: 72 }}>{k}</span><span style={{ color: VIZ.ink, overflowWrap: "anywhere", minWidth: 0 }}>{v}</span></span>
          ))}
        </span>
      )}
    </button>
  );
}

function AllOrders({ ow, first }) {
  const { data, busy, err, load } = ow;
  const [picked, setView] = useState(first || "");
  const [size, setSize] = useState("");
  const [need, setNeed] = useState("");
  const [open, setOpen] = useState({});
  const [mOpen, setMOpen] = useState({});   // ★ 12/12「月でタブを畳める様にして」
  const [lateAll, setLateAll] = useState(false);
  const [help, setHelp] = useState(false);
  const now = new Date(), p2 = (n) => (n < 10 ? "0" : "") + n;
  const ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const today = ymd(now), tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const all = (data && !data.error && data.form === AO_FORM && data.all) || null;
  // 押すまでは「新しい注文」。前の計画表が無くて出せないときだけ「未出荷」
  const view = picked || (all && !data.allNew ? "open" : "new");
  const fmt = aoFmt_, md = aoMd_;
  const base = aoView_(all, view), isShip = view === "shipped";
  const list = aoNarrow_(base, size, isShip ? "" : need);
  // 過ぎた注文は「未出荷」のときだけ上の赤い枠に出し、下の日ごとには重ねない
  const lateList = view === "open" ? list.filter((o) => o.遅れ) : [];
  const days = aoDays_(view === "open" ? list.filter((o) => !o.遅れ) : list, view);
  const months = aoMonths_(days), thisMonth = today.slice(0, 7);
  // 最初に開く日：未出荷は今日から先の3日、出荷済みは新しい3日。新しい注文は月をたたんでおき、月を押すと中は全部見える
  const firstOpen = {};
  (isShip ? days : days.filter((d) => d.date >= today)).slice(0, 3).forEach((d) => { firstOpen[d.date] = true; });
  const isOpen = (d) => (view + d in open ? open[view + d] : view === "new" || !!firstOpen[d]);
  const isMOpen = (m) => (view + m.month in mOpen ? mOpen[view + m.month] : view === "new" ? months.length === 1 : m.days.some((d) => firstOpen[d.date]) || (!isShip && m.month <= thisMonth));
  const allOpen = days.length > 0 && months.every(isMOpen) && days.every((d) => isOpen(d.date));
  const openAll = () => { const o = Object.assign({}, open), mo = Object.assign({}, mOpen); days.forEach((d) => { o[view + d.date] = !allOpen; }); months.forEach((m) => { mo[view + m.month] = !allOpen; }); setOpen(o); setMOpen(mo); };
  const sizes = ["50kg", "20kg", "ほか"].filter((z) => base.some((o) => aoSize_(o) === z));
  const chip = (key, on, label, onClick) => (
    <button key={key} type="button" data-ao-chip={key} onClick={onClick} aria-pressed={on} className="text-[12px] rounded-md border tabular-nums"
      style={{ padding: "5px 10px", borderColor: on ? NAVY : "#cbd5e1", background: on ? NAVY : "#fff", color: on ? "#fff" : "#475569" }}>{label}</button>
  );
  const plan = data && data.引当案;
  return (
    <div data-all-orders="1"><Card className="p-3">
      <div className="flex items-center gap-2">
        <span className="font-bold shrink-0" style={{ color: NAVY, fontSize: 16 }}>注文</span>
        <span className="text-[11px] text-slate-500 truncate">{data && data.file ? data.file.replace(/^受注出荷計画表\(?/, "計画表 ").replace(/\)?\.pdf$/i, "") : "受注出荷計画表のLP容器"}{data && data.at ? "・" + String(data.at).slice(11) + " 集計" : ""}</span>
        <button type="button" disabled={busy} onClick={() => load(true)} data-ao-reload="1"
          className="text-[12px] rounded-md border border-slate-300 bg-white shrink-0" style={{ marginLeft: "auto", color: NAVY, padding: "4px 10px" }}>{busy ? "読み込み中…" : "読み直す"}</button>
      </div>
      {err && <p className="text-[12px] text-amber-700">{err}</p>}
      {data && data.error && <p className="text-[12px] text-amber-700">{errMsg_(data.error)}</p>}
      {!all && !err && !(data && data.error) && <p className="text-[12px] text-slate-500" style={{ marginTop: 6 }}>読み込み中…（計画表と配車表を読むので少しかかります）</p>}
      {all && (
        <div>
          {(data.notes || []).length > 0 && (
            <div className="text-[12px] rounded-md" style={{ background: "#fef3c7", color: "#92400e", padding: "6px 10px", marginTop: 8 }} data-ao-notes="1">
              {data.notes.map((n, i) => <div key={i}>{n}</div>)}
            </div>
          )}
          <div className="flex gap-1.5" style={{ marginTop: 10 }}>
            {AO_VIEWS.map(([k, lab]) => {
              const l = aoNarrow_(aoView_(all, k), size, ""), on = view === k,   /* サイズで絞ったら、この数も合わせる */
                off = (k === "shipped" && !data.shipDoneOk) || (k === "new" && !data.allNew);
              return (
                <button key={k} type="button" data-ao-view={k} aria-pressed={on} onClick={() => setView(k)} className="rounded-lg tabular-nums"
                  style={{ flex: 1, minWidth: 0, padding: "8px 4px", textAlign: "center", border: "1px solid " + (on ? NAVY : "#cbd5e1"), background: on ? NAVY : "#fff", color: on ? "#fff" : NAVY }}>
                  <span className="block text-[12px] font-semibold">{lab}</span>
                  <span className="block font-bold" style={{ fontSize: 18, lineHeight: 1.3 }}>{off ? "—" : fmt(l.length)}<span style={{ fontSize: 11, fontWeight: 400 }}>{off ? "" : "件"}</span></span>
                  <span className="block text-[11px]" style={{ color: on ? "#cbd5e1" : "#64748b" }}>{off ? "読めません" : fmt(aoSum_(l, k)) + "本"}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap" style={{ marginTop: 8 }}>
            {sizes.length > 1 && sizes.map((z) => chip(z, size === z, z, () => setSize(size === z ? "" : z)))}
            {!isShip && data.dispatchOk && chip("disp", need === "disp", "未配車 " + fmt(aoNarrow_(base, size, "disp").length) + "件", () => setNeed(need === "disp" ? "" : "disp"))}
            {!isShip && chip("asg", need === "asg", "未引当 " + fmt(aoNarrow_(base, size, "asg").length) + "件", () => setNeed(need === "asg" ? "" : "asg"))}
          </div>

          {view === "open" && (lateList.length > 0 ? (
            <div className="rounded-lg" style={{ border: "2px solid #ea580c", padding: "8px 10px 2px", marginTop: 10 }} data-ao-late={lateList.length}>
              <div className="flex items-baseline gap-2 flex-wrap" style={{ color: "#c2410c", paddingBottom: 6 }}>
                <span className="font-bold" style={{ fontSize: 14 }}>希望日を過ぎて、まだ出ていない</span>
                <span className="font-bold tabular-nums" style={{ marginLeft: "auto", fontSize: 14 }}>{fmt(lateList.length)}件・{fmt(aoSum_(lateList, view))}本</span>
              </div>
              <div style={AO_GRID}>
                {(lateAll ? lateList : lateList.slice(0, 5)).map((o, i) => <AoRow key={o.依頼No + o.枝番 + o.サイズ + o.希望日 + i} o={o} view={view} data={data} late />)}
              </div>
              {lateList.length > 5 && <button type="button" onClick={() => setLateAll(!lateAll)} data-ao-late-all="1" className="w-full text-[12px] font-semibold"
                style={{ background: "none", border: "none", borderTop: "1px solid #fed7aa", padding: "8px 0", color: "#c2410c" }}>{lateAll ? "5件だけにする ▲" : "あと " + fmt(lateList.length - 5) + "件を見る ▼"}</button>}
            </div>
          ) : !size && !need && data.shipDoneOk && !data.shipPartial ? (
            <p className="text-[13px] font-semibold rounded-md" style={{ background: "#dcfce7", color: "#166534", padding: "8px 10px", margin: "10px 0 0" }} data-ao-late="0">✓ 希望日を過ぎて残っている注文はありません</p>
          ) : null)}

          {days.length > 0 && (
            <div className="flex items-baseline gap-2" style={{ marginTop: 12 }}>
              <span className="text-[12px] text-slate-500">{isShip ? "出荷した日ごと（新しい順）" : view === "new" ? (data.prevFile ? "前の計画表（" + data.prevFile.replace(/^受注出荷計画表\(?/, "").replace(/\)?\.pdf$/i, "") + "）に無かった注文" : "") : "出荷希望日ごと"}</span>
              <button type="button" data-ao-all="1" className="text-[12px] shrink-0" style={{ marginLeft: "auto", whiteSpace: "nowrap", background: "none", color: NAVY, border: "none", padding: "4px 0" }} onClick={openAll}>{allOpen ? "全部たたむ ▲" : "全部ひらく ▼"}</button>
            </div>
          )}
          {days.length === 0 && lateList.length === 0 && <p className="text-[13px] text-slate-500" style={{ marginTop: 12 }}>{size || need ? "当てはまる注文はありません" : view === "new" ? (data.allNew ? "前の計画表から増えた注文はありません" : "前の計画表が無いので、新しい注文は出せません") : isShip ? (data.shipDoneOk ? "出荷済みの注文はありません" : "作業指示一覧表が読めていません") : "未出荷の注文はありません"}</p>}
          {months.map((m) => {
            const mon = isMOpen(m);
            return (
              <div key={m.month} data-ao-month={m.month} style={{ marginTop: 4 }}>
                {months.length > 1 && (
                  <button type="button" data-ao-month-btn={m.month} onClick={() => setMOpen(Object.assign({}, mOpen, { [view + m.month]: !mon }))}
                    className="w-full text-left flex items-baseline gap-2 rounded-md" style={{ background: "#e2e8f0", color: NAVY, border: "none", padding: "7px 10px", marginTop: 4 }}>
                    <span className="text-[13px] font-bold">{m.label}</span>
                    <span className="text-[12px] tabular-nums" style={{ marginLeft: "auto" }}>{fmt(m.count)}件・{fmt(m.qty)}本 {mon ? "▲" : "▼"}</span>
                  </button>
                )}
                {(mon || months.length === 1) && m.days.map((d) => {
                  const on = isOpen(d.date), ready = !d.disp && !d.asg;
                  return (
                    <div key={d.date} data-ao-day={d.date} style={{ borderBottom: "1px solid #cbd5e1" }}>
                      <button type="button" onClick={() => setOpen(Object.assign({}, open, { [view + d.date]: !on }))} className="w-full text-left flex items-baseline gap-2 flex-wrap"
                        style={{ background: "none", border: "none", padding: "10px 0" }}>
                        <span className="font-bold tabular-nums shrink-0" style={{ color: NAVY, fontSize: 15 }}>{d.date ? md(d.date) + "（" + aoWd_(d.date) + "）" : "日付なし"}</span>
                        {(d.date === today || d.date === tomorrow) && <span className="text-[11px] font-bold shrink-0" style={{ background: SAFETY, color: NAVY, borderRadius: 5, padding: "0 6px" }}>{d.date === today ? "今日" : "明日"}</span>}
                        <span className="text-[12px] text-slate-500 tabular-nums shrink-0">{fmt(d.items.length)}件・{fmt(d.qty)}本</span>
                        <span className="text-[12px] font-semibold tabular-nums shrink-0" style={{ marginLeft: "auto", color: ready ? "#166534" : "#b45309" }}>
                          {isShip ? "" : ready ? "✓ 準備できた" : [data.dispatchOk && d.disp ? "未配車 " + d.disp : "", d.asg ? "未引当 " + d.asg : ""].filter(Boolean).join("・")}<span className="text-slate-400" style={{ marginLeft: 6 }}>{on ? "▲" : "▼"}</span></span>
                      </button>
                      {on && <div style={AO_GRID}>{d.items.map((o, i) => <AoRow key={o.依頼No + o.枝番 + o.サイズ + o.希望日 + i} o={o} view={view} data={data} />)}</div>}
                    </div>
                  );
                })}
              </div>
            );
          })}

          <button type="button" onClick={() => setHelp(!help)} data-ao-help="1" className="w-full text-left text-[12px]" style={{ background: "none", border: "none", padding: "10px 0 0", color: "#475569" }}>引当案のまとめと、言葉の説明 {help ? "▲" : "▼"}</button>
          {help && (
            <div data-ao-legend="1">
              {plan && plan.注文 > 0 && (
                <p className="text-[12px] tabular-nums" style={{ marginTop: 6, color: plan.不足 ? "#b45309" : "#475569" }} data-ao-plansum="1">
                  引当案（若い番号から・まだ書いていない）：配車済み {fmt(plan.注文)}件・{fmt(plan.本数)}本{plan.不足 ? "　不足 " + fmt(plan.不足) + "本" : "　全部当てられる"}
                </p>
              )}
              {plan && plan.当たり && <AllocHit hit={plan.当たり} fmt={fmt} md={md} />}
              <dl className="text-[11px] text-slate-500" style={{ marginTop: 6, lineHeight: 1.6 }}>
                {[["配車", "配車表（トラック運行スケジュール）に依頼Noが書いてある注文。住所だけの便はつないでいない"],
                  ["指図書あり", "計画表から消えて指図書が出ている注文（出荷希望日が2週間前から先）"],
                  ["出荷済み", "出荷日が過ぎた作業指示一覧表" + (data.shipDoneLast ? "（最後は " + md(data.shipDoneLast) + "）" : "") + "に載った注文と、集計業務の入力シートに「出荷」と入力された注文"],
                  ["引当案", "配車済みの注文に、出せる在庫（受検済・入庫済、保留なし）から若い番号順に当てた案。まだどこにも書いていない"],
                  ["出荷先名", "指図書の読み取りで崩れることがあるので、同じ出荷先コードのきれいな名前で出す"]].map(([k, v]) => (
                  <div key={k} className="flex gap-2"><dt className="shrink-0 font-semibold" style={{ width: 60 }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}
    </Card></div>
  );
}

/* ★ 12/14 引当の案の当たり具合（設計書 作る順番1）：案と、あとで出た指図書の容器番号を比べる。
   比べた注文が無いあいだは「指図書が出たら比べます（待ち n件）」だけ */
function AllocHit({ hit, fmt, md }) {
  const [open, setOpen] = useState(false);
  const pct = hit.本数 ? Math.round((hit.一致本数 / hit.本数) * 100) : 0;
  return (
    <div style={{ marginTop: 4 }} data-ao-hit="1">
      <button type="button" onClick={() => setOpen(!open)} disabled={!hit.件数} className="text-left text-[11px] tabular-nums w-full"
        style={{ background: "none", border: "none", padding: 0, color: "#475569" }}>
        {hit.件数
          ? <span>案の当たり：指図書が出た {fmt(hit.件数)}件で 容器番号 {pct}% 一致（全部同じ {fmt(hit.全部)}件・一部 {fmt(hit.一部)}件・違う {fmt(hit.外れ)}件）{hit.待ち ? "・待ち " + fmt(hit.待ち) + "件" : ""} {open ? "▲" : "▼"}</span>
          : <span>案の当たり：指図書が出たら、案と容器番号を比べます{hit.待ち ? "（待ち " + fmt(hit.待ち) + "件）" : ""}</span>}
      </button>
      {open && hit.list && hit.list.map((r, i) => (
        <div key={i} className="text-[10px] tabular-nums" style={{ padding: "3px 0 3px 8px", borderTop: "1px dashed #e2e8f0" }} data-ao-hit-row={r.依頼No}>
          <span className="flex gap-2">
            <span className="font-semibold" style={{ color: VIZ.ink }}>{r.依頼No}{r.枝番 && r.枝番 !== "0" ? "-" + r.枝番 : ""}</span>
            <span className="text-slate-500">{r.サイズ}・出荷 {md(r.出荷日)}</span>
            <span className="font-semibold" style={{ marginLeft: "auto", color: r.一致 >= r.本数 ? "#15803d" : r.一致 > 0 ? "#b45309" : "#b91c1c" }}>{fmt(r.一致)}/{fmt(r.本数)}本</span>
          </span>
          <span className="block text-slate-500 truncate">案 {r.案.join("・")}</span>
          <span className="block text-slate-500 truncate">指図書 {r.指図書.join("・")}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- コンテナ予定（12/15 落合さん「コンテナ予定表を出荷の所で見れるよぉにして」） ----------
   神鋼機器の「委託品出荷計画配布分」を日ごとに。12/24 からはスプレッドシート「コンテナ・トラック予定表」を読み、無い月だけ '010_コンテナ予定表 の Excel。今日から先を出し、過ぎた日はたたむ。
   サーバは getContainerPlan（noda_container_plan.js） */
/* ---------- 廃却・欠番（本社の書類）（12/17 落合さん「50キロ2型廃却数」→「1」）----------
   Drive「永久欠番・廃却」の書類を月ごとに。50kg は1型・2型に分ける（近くの番号の指図書の品名で）。開いたら読む */
function ScrapBody() {
  const [data, setData] = useState(() => memoData_("scrap"));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) return;
    const run = google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("scrap", r); })
      .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); });
    if (!run || typeof run.getScrapStats !== "function") return;
    setBusy(true); setErr("");
    run.getScrapStats(!!force);
  };
  useEffect(() => { const m = memoGet_("scrap"); if (!data || !m || Date.now() - m.t > 30 * 60 * 1000) load(false); }, []);
  const months = (data && data.months) || [], list = (data && data.list) || [];
  const [showAll, setShowAll] = useState(false);
  const unknown = months.reduce((a, m) => a + (m["50kg 不明"] || 0), 0);
  const md = (d) => Number(d.slice(5, 7)) + "/" + Number(d.slice(8, 10));
  return (
    <div>
      {err && <p className="text-[11px] text-amber-700">{err}</p>}
      {!data ? (
        <div className="text-xs text-slate-400 py-4 text-center">{busy ? "読み込み中…（書類を文字にするので少しかかります）" : "読み込み中…"}</div>
      ) : data.error ? (
        <div className="text-xs text-amber-700 py-2">{errMsg_(data.error)}</div>
      ) : (
        <div data-scrap="1">
          <div className="rounded-md border border-slate-200 overflow-hidden">
            <div className="flex text-[11px] font-semibold text-slate-500 bg-slate-50 px-2.5 py-2">
              <span className="w-16">月</span>
              <span className="flex-1 text-right">50kg 2型</span>
              <span className="flex-1 text-right">50kg 1型</span>
              <span className="flex-1 text-right">20kg</span>
            </div>
            {months.length === 0 ? (
              <div className="text-xs text-slate-500 px-2.5 py-2">書類がありません</div>
            ) : months.slice().reverse().map((m) => (
              <div key={m.月} className="flex text-[13px] tabular-nums px-2.5 py-2 border-t border-slate-100" data-scrap-month={m.月}>
                <span className="w-16 text-slate-600">{m.月.slice(2, 4)}年{Number(m.月.slice(5, 7))}月</span>
                <span className="flex-1 text-right font-bold" style={{ color: NAVY }}>{vizComma(m["50kg 2型"] || 0)}</span>
                <span className="flex-1 text-right">{vizComma(m["50kg 1型"] || 0)}</span>
                <span className="flex-1 text-right">{vizComma(m["20kg"] || 0)}</span>
              </div>
            ))}
          </div>
          {/* ★ 12/17 落合さん「メール」：容器課の「永久欠番処理のお願い」1通ずつ（新しい順） */}
          <div className="mt-2" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(showAll ? list : list.slice(0, 8)).map((f, i) => (
              <div key={i} className="text-[11px]" style={{ color: VIZ.ink2 }} data-scrap-file="1">
                <div className="flex gap-2">
                  <span className="shrink-0 tabular-nums" style={{ minWidth: 40 }}>{md(f.date)}</span>
                  <span className="min-w-0" style={{ flex: 1, overflowWrap: "anywhere" }}>
                    <span className="font-semibold" style={{ color: f.label === "50kg 2型" ? NAVY : VIZ.ink2 }}>{f.label} {f.count}本</span>
                    {f.why ? "　" + f.why : ""}
                  </span>
                  {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer" className="shrink-0" style={{ color: NAVY }}>{f.src === "メール" ? "メール" : "書類"}</a>}
                </div>
                {f.nums && f.nums.length > 0 && (
                  <div className="tabular-nums" style={{ marginLeft: 48, color: VIZ.muted, overflowWrap: "anywhere" }}>{f.nums.join("、")}{f.count > f.nums.length ? " ほか" : ""}</div>
                )}
              </div>
            ))}
            {list.length > 8 && (
              <button type="button" onClick={() => setShowAll(!showAll)} className="text-[11px] text-left" style={{ color: NAVY }} data-scrap-more="1">
                {showAll ? "たたむ" : "ほかの " + (list.length - 8) + "件も見る"}
              </button>
            )}
          </div>
          <p className="text-[10px] mt-1.5" style={{ color: VIZ.muted }}>
            容器課のメール「永久欠番処理のお願い」（Ｏ．Ｎｏ．－１６８＝2型・－１２３＝1型）と、Drive「永久欠番・廃却」の書類から数えています。同じ番号は1本。【訂正】のメールは番号を直し、返信（RE:）は数えません。書類は型が書いていないので、近くの番号の指図書の品名で分けています。
            {unknown ? " 近くに指図書が無く型が分からないもの " + unknown + "本。" : ""}
            {(data.notes || []).length ? " " + data.notes.join(" ") : ""}
          </p>
        </div>
      )}
    </div>
  );
}

function ContainerTab() {
  const [data, setData] = useState(() => memoData_("containerPlan"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showPast, setShowPast] = useState(false);
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    const run = google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("containerPlan", r); })
      .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); });
    if (!run || typeof run.getContainerPlan !== "function") return;
    setBusy(true); setErr("");
    run.getContainerPlan(!!force);
  };
  /* ★ 12/24 予定表（スプレッドシート）はみんなが直すので、3分より古ければ裏で取り直す。前の予定は出したまま。
     サーバは、表が直されていなければ控えをすぐ返す */
  useEffect(() => { const m = memoGet_("containerPlan"); if (!data || !m || Date.now() - m.t > 3 * 60 * 1000) load(false); }, []);
  const W = ["日", "月", "火", "水", "木", "金", "土"];
  const now = new Date(), p2 = (n) => (n < 10 ? "0" : "") + n;
  const today = now.getFullYear() + "-" + p2(now.getMonth() + 1) + "-" + p2(now.getDate());
  const md = (d) => Number(d.slice(5, 7)) + "/" + Number(d.slice(8, 10));
  const wd = (d) => W[new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay()];
  const fmt = (n) => Number(n || 0).toLocaleString();
  const days = (data && data.days) || [];
  const past = days.filter((d) => d.date < today), next = days.filter((d) => d.date >= today);
  const dayRow = (d) => (
    <div key={d.date} className="flex gap-3 px-3 py-2 border-t border-slate-100" data-ctnr-day={d.date}>
      <span className="shrink-0 text-[13px] font-bold tabular-nums" style={{ color: d.date === today ? "#c2410c" : NAVY, minWidth: 64 }}>
        {md(d.date)}（{wd(d.date)}）{d.date === today && <span className="block text-[10px]">今日</span>}
      </span>
      <span className="min-w-0" style={{ flex: 1 }}>
        {d.items.map((it, i) => (
          <span key={i} className="block" style={{ marginTop: i ? 6 : 0 }}>
            {/* ★ 12/24 落合さん「変更後の字は赤くして」：3日以内に直した便は赤い字、下に前の内容（カレンダーと同じ） */}
            <span className="text-[13px] font-semibold" style={{ color: it.変更 ? "#cc0000" : VIZ.ink }}>{it.name}</span>
            {/* ★ 12/24 予定表の「状態」と、3日以内に直した便の印・メモ */}
            {(it.状態 === "確定" || it.状態 === "出荷済") && <span className="text-[10px] font-semibold" data-ctnr-state={it.状態}
              style={{ marginLeft: 6, padding: "1px 5px", borderRadius: 4, color: it.状態 === "確定" ? "#1d4ed8" : "#475569", background: it.状態 === "確定" ? "#dbeafe" : "#e2e8f0" }}>{it.状態}</span>}
            {it.変更 && <span className="text-[10px] font-semibold" data-ctnr-changed="1" style={{ marginLeft: 6, color: "#b45309" }}>★最近変更</span>}
            {it.メモ && <span className="block text-[11px]" style={{ color: VIZ.ink2 }}>{it.メモ}</span>}
            {/* ★ 12/18 落合さん「引き当て済みは色変えて」：全部引当済みは緑の地、一部は「引当 n」を黄で */}
            {it.lines.map((l, j) => {
              const full = l.引当 != null && l.引当 >= l.qty, part = l.引当 > 0 && !full;
              return (
                <span key={j} className="flex items-baseline gap-2 text-[12px] tabular-nums" data-ctnr-line={full ? "full" : part ? "part" : "none"}
                  style={{ color: VIZ.ink2, background: full ? "#dcfce7" : part ? "#fef3c7" : undefined, borderRadius: 4, padding: "1px 4px", margin: "1px -4px" }}>
                  <span>{l.刻印 || ""}</span>
                  <span className="font-semibold" style={{ color: it.変更 ? "#cc0000" : VIZ.ink }}>{l.size}</span>
                  {full && <span className="text-[10px] font-semibold" style={{ color: "#15803d" }}>引当済</span>}
                  {part && <span className="text-[10px] font-semibold" style={{ color: "#b45309" }}>引当 {fmt(l.引当)}</span>}
                  <span className="font-bold ml-auto" style={{ color: it.変更 ? "#cc0000" : VIZ.ink }}>{fmt(l.qty)}本</span>
                </span>
              );
            })}
            {it.変更 && it.前 && <span className="block text-[11px]" data-ctnr-before="1" style={{ color: VIZ.ink2, marginTop: 1 }}>{it.前}</span>}
            {it.orders && it.orders.length > 0 && (
              <span className="block text-[10px]" style={{ color: VIZ.muted, marginTop: 1 }} data-ctnr-orders="1">
                {/* ★ 12/18 「下の字なに？」：このコンテナに当てた注文（指図書）だと分かるように、1件ずつ行で */}
                <span className="block font-semibold">このコンテナに当てた注文</span>
                {it.orders.map((o, k) => (
                  <span key={k} className="block">・{o.no}　{o.dest || ""}　{o.size} {fmt(o.qty)}本{o.src === "計画表" ? "（指図書まだ・計画表の引当）" : ""}</span>
                ))}
              </span>
            )}
            {/* ★ 12/24 予定を減らすと入りきらない注文が見えなかったので、残りを出す */}
            {it.残り && it.残り.length > 0 && (
              <span className="block text-[10px]" style={{ color: "#b45309", marginTop: 1 }} data-ctnr-rest="1">
                <span className="block font-semibold">この便に入りきらない注文</span>
                {it.残り.map((o, k) => (
                  <span key={k} className="block">・{o.no}　{o.dest || ""}　{o.size} あと{fmt(o.qty)}本</span>
                ))}
              </span>
            )}
          </span>
        ))}
      </span>
    </div>
  );
  return (
    <div className="space-y-4" data-ctnr="1"><Card className="p-3">
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-bold shrink-0" style={{ color: NAVY }}>委託品出荷計画</span>
        {data && data.sheetUrl
          ? <a href={data.sheetUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] truncate" data-ctnr-sheet="1" style={{ color: "#2563eb" }}>予定表を開いて直す</a>
          : <span className="text-[10px] text-slate-400 truncate">神鋼機器の Excel から</span>}
        {/* ★ 12/16「毎回読み込みダルい」：前に読んだ予定はすぐ出し、取り直しているあいだは丸い印だけ（文字を「読み込み中」に変えない） */}
        <button type="button" disabled={busy} onClick={() => load(true)} data-ctnr-reload="1"
          className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white shrink-0 inline-flex items-center gap-1" style={{ marginLeft: "auto", color: NAVY }}>
          <RefreshCw size={11} className={busy ? "animate-spin" : ""} />{data || !busy ? "読み直す" : "読み込み中…"}</button>
      </div>
      {err && <p className="text-[11px] text-amber-700">{err}</p>}
      {data && data.error && <p className="text-[11px] text-amber-700">{errMsg_(data.error)}</p>}
      {!data && !err && <p className="text-[11px] text-slate-400" style={{ marginTop: 6 }}>読み込み中…</p>}
      {data && !data.error && (
        <div>
          {(data.months || []).map((m) => (
            <div key={m.month} className="rounded-md bg-slate-50 px-3 py-2" style={{ marginTop: 8 }} data-ctnr-month={m.month}>
              <span className="flex items-baseline gap-2">
                <span className="text-[12px] font-bold" style={{ color: NAVY }}>{Number(m.month.slice(5, 7))}月</span>
                {m.url && !m.sheet && <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-[10px] truncate" style={{ color: "#2563eb" }}>{m.file}</a>}
              </span>
              {m.totals.map((t) => (
                <span key={t.行き先} className="flex items-baseline gap-2 text-[12px] tabular-nums" style={{ color: VIZ.ink2 }}>
                  <span className="font-semibold" style={{ color: VIZ.ink, minWidth: 48 }}>{t.行き先}</span>
                  <span>{t.台}台</span>
                  <span className="ml-auto">20k <b style={{ color: VIZ.ink }}>{fmt(t["20kg"])}</b>・50k <b style={{ color: VIZ.ink }}>{fmt(t["50kg"])}</b>{t["30kg"] > 0 && <span>・30k <b style={{ color: VIZ.ink }}>{fmt(t["30kg"])}</b></span>}本</span>
                </span>
              ))}
            </div>
          ))}
          {(data.notes || []).map((n, i) => <p key={i} className="text-[11px] text-amber-700" style={{ marginTop: 6 }} data-ctnr-note="1">{n}</p>)}
          <div className="rounded-md border border-slate-200" style={{ marginTop: 8 }}>
            {past.length > 0 && (
              <button type="button" onClick={() => setShowPast(!showPast)} data-ctnr-past="1" className="w-full text-left px-3 py-2 text-[11px]"
                style={{ background: "none", border: "none", color: VIZ.ink2 }}>過ぎた日 {past.length}日 {showPast ? "▲" : "▼"}</button>
            )}
            {showPast && past.map(dayRow)}
            {next.length === 0 && <p className="px-3 py-3 text-[11px] text-slate-500">今日から先のコンテナの予定はありません</p>}
            {next.map(dayRow)}
          </div>
          <p className="text-[10px] text-slate-400" style={{ marginTop: 6 }}>予定はスプレッドシート「委託品出荷計画」から。表を直すとここにも出ます（取消の便は出しません）。中身（どの指図書か）は配車表の「日」の「コンテナ・小口の中身」で見られます。
            緑の地は引当済み（その日・その行き先（北海道・東北の住所）の指図書、指図書がまだなら受注出荷計画表の引当数で、表の上の行から当てています）、黄は一部だけ引当済み。</p>
        </div>
      )}
    </Card></div>
  );
}

/* 全部の注文が使うサーバの答え（getOrderWatch）。受注タブで読む（12/12 注文の動きはやめた） */
function useOrderWatch_() {
  const [data, setData] = useState(() => memoData_("orderWatch"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    /* ★ 受注タブは最初に開くタブ。サーバに関数が無い（古い版・テストの見本）ときに落ちると画面ぜんぶが出なくなるので確かめてから呼ぶ */
    const run = google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("orderWatch", r); })
      .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); });
    if (!run || typeof run.getOrderWatch !== "function") return;
    setBusy(true); setErr("");
    run.getOrderWatch(!!force);
  };
  // 前の形を覚えていたら読み直す（AO_FORM）
  useEffect(() => { if (memoStale_("orderWatch", data) || (data && !data.error && data.form !== AO_FORM)) load(false); }, []);
  return { data, busy, err, load };
}
/* ---------- 受注出荷計画表が届いているか（12/11 落合さん「受注前日比が変わってない」） ----------
   計画表は毎日（平日）翌朝9時ごろにフォルダへ入る。12/9・12/10分が入らず、12/8分の前日比がそのまま出ていた。
   ファイル名の日付と、今日から見た「前の平日」を比べて、届いていない平日を数える（朝10時までは前の前の平日まで） */
function planFileDate_(name) {
  const m = /受注出荷計画表\((\d+)\.(\d+)\.(\d+)受注終了分\)/.exec(String(name || ""));
  if (!m) return null;
  const p2 = (n) => (n < 10 ? "0" : "") + n;
  return (2000 + Number(m[1])) + "-" + p2(Number(m[2])) + "-" + p2(Number(m[3]));
}
function planStale_(name, now) {
  const d = planFileDate_(name);
  if (!d) return null;
  const t = new Date(now || Date.now());
  const ymd = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  const prevWeekday = (x) => { const y = new Date(x.getFullYear(), x.getMonth(), x.getDate() - 1); while (y.getDay() === 0 || y.getDay() === 6) y.setDate(y.getDate() - 1); return y; };
  let expect = prevWeekday(t);
  if (t.getHours() < 10) expect = prevWeekday(expect);
  const missing = [];
  for (let x = expect; ymd(x) > d; x = prevWeekday(x)) missing.unshift(ymd(x));
  return { date: d, missing };
}

/* ---------- 受注残の推移（12/9 落合さん「受注残の推移入れて」） ----------
   受注出荷計画表（毎日）のLP容器の残り本数を、サーバの「受注推移」シートに1日1行貯めたもの。
   50kg・20kg を上下2段の線で。縦軸は0から（どれだけ積み上がったかを見るため） */
function OrderBacklogCard() {
  const [data, setData] = useState(() => memoData_("orderBacklog"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState(null);
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    try {
      google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("orderBacklog", r); setPick(null); })
        .withFailureHandler((e) => { setBusy(false); setErr(errMsg_(e)); }).getOrderBacklogTrend(!!force);
    } catch (e) { setBusy(false); setErr(errMsg_(e)); }
  };
  useEffect(() => { if (memoStale_("orderBacklog", data)) load(false); }, []);
  const all = (data && data.days) || [];
  const days = all.filter((r) => r["50kg"] != null);
  const last = days.length ? days[days.length - 1] : null;
  // 30日前（無ければいちばん古い日）と比べる
  const ago = (() => {
    if (!last) return null;
    const t = new Date(last.日付 + "T00:00:00").getTime() - 30 * 86400000;
    let best = days[0];
    days.forEach((r) => { if (new Date(r.日付 + "T00:00:00").getTime() <= t) best = r; });
    return best === last ? null : best;
  })();
  const sel = pick != null && days[pick] ? days[pick] : null;
  const bounds = vizMonthBounds(days, "日付");
  const stat = (z, color) => {
    const v = last ? last[z] : null, d = ago && v != null ? v - ago[z] : null;
    return (
      <div className="rounded-md border border-slate-200 p-2" style={{ flex: 1, minWidth: 0 }} data-backlog-stat={z}>
        <div className="text-[11px] text-slate-500"><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: color, marginRight: 4 }} />{z} の受注残</div>
        <div className="font-bold tabular-nums" style={{ color: VIZ.ink, fontSize: 18 }}>{vizComma(v)}<span className="text-[11px] text-slate-400" style={{ marginLeft: 2 }}>本</span></div>
        {d != null && <div className="text-[11px] tabular-nums" style={{ color: d > 0 ? "#b45309" : "#047857" }}>
          {vizShortDate(ago.日付)}より {vizSigned_(d)}本</div>}
      </div>
    );
  };
  return (
    <div data-order-backlog="1"><Card className="p-3">
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-bold shrink-0 tracking-wide" style={{ color: "#1e293b" }}>受注残の推移</span>
        <span className="text-xs text-slate-400 truncate">受注出荷計画表のLP容器・まだ出していない本数</span>
        <button type="button" onClick={() => load(true)} disabled={busy}
          className="ml-auto shrink-0 text-[11px] px-2 py-1 rounded-md border border-slate-300 bg-white" style={{ color: NAVY }}>
          {busy ? "読み込み中…" : "読み直す"}</button>
      </div>
      {err && <p className="text-[12px] text-amber-700" style={{ marginTop: 8, overflowWrap: "anywhere" }}>{err}</p>}
      {data && data.error && <p className="text-[12px] text-amber-700" style={{ marginTop: 8 }}>{errMsg_(data.error)}</p>}
      {!data && !err && <p className="text-[12px] text-slate-400" style={{ marginTop: 8 }}>読み込み中…</p>}
      {last && (
        <div style={{ marginTop: 10 }}>
          <div style={{ display: "flex", gap: 8 }}>{stat("50kg", VIZ.s1)}{stat("20kg", VIZ.s2)}</div>
          <div style={{ fontSize: 11, color: VIZ.ink2, margin: "10px 0 2px", textAlign: "right" }} data-backlog-pick="1">
            {sel ? vizShortDate(sel.日付) + "：50kg " + vizComma(sel["50kg"]) + "本 / 20kg " + vizComma(sel["20kg"]) + "本（全サイズ " + vizComma(sel.合計) + "本・" + sel.件数 + "件）"
              : vizShortDate(last.日付) + " 時点。グラフを押すとその日の本数"}
          </div>
          <InventoryTrendMini label="50kg" color={VIZ.s1} dataKey="50kg" days={days} bounds={bounds} pick={pick} setPick={setPick} showX={false} fromZero />
          <InventoryTrendMini label="20kg" color={VIZ.s2} dataKey="20kg" days={days} bounds={bounds} pick={pick} setPick={setPick} showX={true} fromZero />
          <div style={{ fontSize: 10, color: VIZ.muted, marginTop: 2 }}>※ 縦の線は月の区切り。注文は出荷希望日のおよそ1週間前に計画表から消えます</div>
        </div>
      )}
      {data && !data.error && !last && all.length > 0 && (
        <p className="text-[12px] text-slate-500" style={{ marginTop: 8 }}>サイズ別の本数を7月までさかのぼって読んでいる途中です。1時間ごとに進みます。</p>
      )}
      {data && data.missing > 0 && last && (
        <p className="text-[11px] text-slate-400" style={{ marginTop: 6 }} data-backlog-missing="1">古い日のサイズ別をさかのぼって読んでいる途中です（あと {data.missing} 日分。1時間ごとに進みます）</p>
      )}
    </Card></div>
  );
}

function OrdersTab({ orders, total, today, planBySize, planRecent, monthLabel, planStale, first }) {
  const ow = useOrderWatch_();
  // サイズ別が読めていなければ「—」（0本と見分ける）
  const planLpTotal = planBySize.length ? planBySize.reduce((sum, s) => sum + s.count, 0) : null;
  const fmt = (n) => (n == null ? "—" : n.toLocaleString());
  return (
    <div className="nd-tab">
      {/* パソコンでは横いっぱい（下の「受注出荷計画表 概要」と「出荷作業指図書 最新」は今までどおり横に並べる） */}
      {planStale && planStale.missing.length > 0 && (
        <div className="nd-full" style={{ marginBottom: 12 }} data-plan-stale="1">
          <p className="text-[12px] rounded-md" style={{ background: "#fef3c7", color: "#92400e", padding: "8px 10px", margin: 0 }}>
            受注出荷計画表が {vizShortDate(planStale.date)} 分から届いていません（{planStale.missing.map(vizShortDate).join("・")} 分なし）。
            前日比・全部の注文・受注残は {vizShortDate(planStale.date)} 分のままです。
          </p>
        </div>
      )}
      <div className="nd-full" style={{ marginBottom: 12 }}>
        <AllOrders ow={ow} first={first} />
      </div>
      <div className="nd-full" style={{ marginBottom: 12 }}>
        <OrderBacklogCard />
      </div>

      <Collapsible title="受注出荷計画表 概要" note="基幹の受注出荷計画表（毎日）"
        closedNote={"受注 " + fmt(planLpTotal) + " 本"}>
        <Card className="p-4 mb-3" style={{ background: NAVY }}>
          <div className="text-xs text-slate-300 mb-1">受注 合計本数（LP容器）</div>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums text-white">{fmt(planLpTotal)}</span>
            <span className="text-xs text-slate-400">本</span>
          </div>
        </Card>
        <SectionTitle note="LP容器・サイズ別未出荷数">サイズ別受注本数</SectionTitle>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-3">
          {planBySize.map((s, i) => (
            <Card key={i} className="p-3">
              <div className="text-[11px] text-slate-500 mb-0.5 truncate">{s.label}</div>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold tabular-nums text-slate-900">{s.count.toLocaleString()}</span>
                <span className="text-[10px] text-slate-400">本</span>
              </div>
            </Card>
          ))}
        </div>
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            {planRecent.length === 0 && (
              <p className="px-4 py-3 text-xs text-slate-400">前日の表から増えた受注はありません。</p>
            )}
            {planRecent.map((o, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <span className="text-xs font-mono tabular-nums text-slate-400 w-20 shrink-0">{o.date}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-800 truncate">{o.name}</div>
                  <div className="text-xs text-slate-500 truncate">依頼No. {o.orderNo} ・ {o.dest}</div>
                </div>
                <span className="text-sm font-bold tabular-nums text-slate-700 shrink-0">{o.qty}</span>
              </div>
            ))}
          </div>
        </Card>
      </Collapsible>

      <Collapsible title="出荷作業指図書 最新" note={`${monthLabel}の指図書`}
        closedNote={orders.length + " 件"}>
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            {orders.length === 0 && (
              <p className="px-4 py-3 text-xs text-slate-400">この月の指図書はまだありません。</p>
            )}
            {orders.map((o, i) => (
              <a key={i} href={o.url} target="_blank" rel="noopener noreferrer"
                onClick={(e) => openPdfQuick_(e, o.url, "指図書 " + o.orderNo)}
                className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors">
                <span className="text-xs font-mono tabular-nums text-slate-400 w-10 shrink-0">{o.date}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-800 truncate">依頼No. {o.orderNo}</div>
                  <div className="text-xs text-slate-500 truncate">{o.fileName}</div>
                </div>
                <FileText size={16} className="text-blue-600 shrink-0" />
              </a>
            ))}
          </div>
        </Card>
      </Collapsible>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          { label: `指図書 保存済（${monthLabel}・累計）`, value: total == null ? "—" : String(total), unit: "件", icon: FileText, tone: "ok" },
          { label: "本日 保存分",              value: today == null ? "—" : String(today), unit: "件", icon: Clock,    tone: today > 0 ? "warn" : "neutral" },
        ].map((s, i) => {
          const Icon = s.icon;
          return (
            <Card key={i} className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon size={16} className={TONE[s.tone].text} />
                <span className="text-xs text-slate-500">{s.label}</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold tabular-nums text-slate-900">{s.value}</span>
                <span className="text-xs text-slate-400">{s.unit}</span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}







const MAP_50K = {"viewBox": "0 0 632 443", "blocks": [{"pos": 1, "grp": 463, "rng": "46201〜46300", "cnt": 100, "kind": "fill", "x": 39, "y": 33, "w": 44, "h": 26, "orders": []}, {"pos": 2, "grp": 464, "rng": "46301〜46400", "cnt": 100, "kind": "fill", "x": 84, "y": 33, "w": 44, "h": 26, "orders": []}, {"pos": 3, "grp": null, "rng": null, "cnt": null, "kind": "empty", "x": 144, "y": 33, "w": 44, "h": 26, "orders": []}, {"pos": 4, "grp": 465, "rng": "46401〜46500", "cnt": 100, "kind": "fill", "x": 24, "y": 177, "w": 44, "h": 26, "orders": []}, {"pos": 5, "grp": null, "rng": null, "cnt": null, "kind": "empty", "x": 24, "y": 213, "w": 44, "h": 26, "orders": []}, {"pos": 6, "grp": 456, "rng": "45501〜45600", "cnt": 100, "kind": "fill", "x": 24, "y": 249, "w": 44, "h": 26, "orders": []}, {"pos": 7, "grp": 457, "rng": "45601〜45700", "cnt": 100, "kind": "fill", "x": 24, "y": 285, "w": 44, "h": 26, "orders": []}, {"pos": 8, "grp": 421, "rng": "42001〜42100", "cnt": 100, "kind": "fill", "x": 24, "y": 321, "w": 44, "h": 26, "orders": []}, {"pos": 9, "grp": 119, "rng": "11801〜11900", "cnt": 100, "kind": "fill", "x": 234, "y": 393, "w": 44, "h": 26, "orders": []}, {"pos": 10, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 234, "y": 357, "w": 44, "h": 26, "orders": []}, {"pos": 11, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 234, "y": 321, "w": 44, "h": 26, "orders": []}, {"pos": 12, "grp": 471, "rng": "47001〜47100", "cnt": 100, "kind": "fill", "x": 234, "y": 285, "w": 44, "h": 26, "orders": []}, {"pos": 13, "grp": 470, "rng": "46901〜47000", "cnt": 100, "kind": "fill", "x": 234, "y": 249, "w": 44, "h": 26, "orders": []}, {"pos": 14, "grp": 469, "rng": "46801〜46900", "cnt": 100, "kind": "fill", "x": 234, "y": 213, "w": 44, "h": 26, "orders": []}, {"pos": 15, "grp": 467, "rng": "46601〜46700", "cnt": 100, "kind": "fill", "x": 234, "y": 177, "w": 44, "h": 26, "orders": []}, {"pos": 16, "grp": 466, "rng": "46501〜46600", "cnt": 100, "kind": "fill", "x": 234, "y": 141, "w": 44, "h": 26, "orders": []}, {"pos": 17, "grp": 472, "rng": "47101〜47200", "cnt": 100, "kind": "fill", "x": 234, "y": 105, "w": 44, "h": 26, "orders": []}, {"pos": 18, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 234, "y": 69, "w": 44, "h": 26, "orders": []}, {"pos": 19, "grp": 473, "rng": "47201〜47300", "cnt": 100, "kind": "fill", "x": 234, "y": 33, "w": 44, "h": 26, "orders": []}, {"pos": 20, "grp": 478, "rng": "47701〜47800", "cnt": 100, "kind": "fill", "x": 324, "y": 24, "w": 44, "h": 26, "orders": []}, {"pos": 21, "grp": 468, "rng": "46701〜46800", "cnt": 100, "kind": "fill", "x": 369, "y": 24, "w": 44, "h": 26, "orders": []}, {"pos": 22, "grp": 479, "rng": "47801〜47900", "cnt": 100, "kind": "fill", "x": 414, "y": 24, "w": 44, "h": 26, "orders": []}, {"pos": 23, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 369, "y": 132, "w": 44, "h": 26, "orders": []}, {"pos": 24, "grp": 454, "rng": "45301〜45400", "cnt": 100, "kind": "fill", "x": 369, "y": 186, "w": 44, "h": 26, "orders": []}, {"pos": 25, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 414, "y": 132, "w": 44, "h": 26, "orders": []}, {"pos": 26, "grp": null, "rng": null, "cnt": null, "kind": "empty", "x": 414, "y": 186, "w": 44, "h": 26, "orders": []}, {"pos": 27, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 489, "y": 96, "w": 44, "h": 26, "orders": []}, {"pos": 28, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 489, "y": 60, "w": 44, "h": 26, "orders": []}, {"pos": 29, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 489, "y": 24, "w": 44, "h": 26, "orders": []}, {"pos": 30, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 564, "y": 24, "w": 44, "h": 26, "orders": []}, {"pos": 31, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 564, "y": 60, "w": 44, "h": 26, "orders": []}, {"pos": 32, "grp": null, "rng": null, "cnt": 100, "kind": "empty", "x": 564, "y": 96, "w": 44, "h": 26, "orders": []}], "landmarks": []};
const MAP_20K = {"viewBox": "0 0 890 518", "blocks": [{"pos": 1, "grp": 524, "rng": "76151〜76200", "cnt": 50, "kind": "fill", "x": 16, "y": 40, "w": 42, "h": 24, "orders": [{"no": "30368", "url": "https://drive.google.com/file/d/1r1Vsfs789OInNM-8tSRt2_cVaVbexarw/view"}]}, {"pos": 3, "grp": 526, "rng": "76251〜76300", "cnt": 50, "kind": "fill", "x": 62, "y": 40, "w": 42, "h": 24, "orders": [{"no": "20237", "url": "https://drive.google.com/file/d/1hT3virTIikAtVaqtsXv_Uh3R2VWgugqg/view"}, {"no": "10536", "url": "https://drive.google.com/file/d/1pMCHcdcA8dsUvgmR-CW1s8l8xhAs9WW0/view"}, {"no": "30381", "url": "https://drive.google.com/file/d/13Bv7fqdm09C1r_xJT9kYARFO-xQMVT3T/view"}, {"no": "10539", "url": "https://drive.google.com/file/d/1FCt4NbccqmX2x8R5JjEHOhMduQXydcRZ/view"}, {"no": "20241", "url": "https://drive.google.com/file/d/1WiPHZ8Yib7lBg0gjc-U76omDnr9k5Z--/view"}, {"no": "10470", "url": "https://drive.google.com/file/d/1Sq1hAbcfVzYqQPj-4UFrt7lh3QrWXLGL/view"}]}, {"pos": 5, "grp": 398, "rng": "69851〜69900", "cnt": 50, "kind": "fill", "x": 108, "y": 40, "w": 42, "h": 24, "orders": [{"no": "60597", "url": "https://drive.google.com/file/d/17vCvo3-GMgrAAjWz_MgUGpoVM9P_4jHN/view"}]}, {"pos": 7, "grp": 452, "rng": "42551〜42600", "cnt": 50, "kind": "fill", "x": 155, "y": 40, "w": 42, "h": 24, "orders": [{"no": "60563", "url": "https://drive.google.com/file/d/1VxAguew80xDGJ3DaX5_FYta0SGoquL14/view"}]}, {"pos": 9, "grp": 556, "rng": "77751〜77800", "cnt": 50, "kind": "fill", "x": 216, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 11, "grp": 558, "rng": "77851〜77900", "cnt": 50, "kind": "fill", "x": 262, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 13, "grp": 512, "rng": "75551〜75600", "cnt": 50, "kind": "fill", "x": 309, "y": 40, "w": 42, "h": 24, "orders": [{"no": "30369", "url": "https://drive.google.com/file/d/1uh_S_Hm6G9Tl_8fHWKLxQrWH7G6wHRtO/view"}, {"no": "30357", "url": "https://drive.google.com/file/d/1SzF6NlDZeSiy6Z3sVcMydhpi5FHySmBh/view"}]}, {"pos": 15, "grp": 554, "rng": "77651〜77700", "cnt": 50, "kind": "fill", "x": 355, "y": 40, "w": 42, "h": 24, "orders": [{"no": "60585", "url": "https://drive.google.com/file/d/14U-n2NkQOUJZJ3EBoQZ0urmVc77WC_sI/view"}]}, {"pos": 41, "grp": 534, "rng": "76651〜76700", "cnt": 50, "kind": "fill", "x": 416, "y": 40, "w": 42, "h": 24, "orders": [{"no": "10465", "url": "https://drive.google.com/file/d/1Qn_i8WdqnsysItMIoaH84cddej_uxDPn/view"}, {"no": "10531", "url": "https://drive.google.com/file/d/1km26RMRkONEKZ41c-mmT5Vq7A2Wv4ZFk/view"}]}, {"pos": 43, "grp": 536, "rng": "76751〜76800", "cnt": 50, "kind": "fill", "x": 463, "y": 40, "w": 42, "h": 24, "orders": [{"no": "10513", "url": "https://drive.google.com/file/d/1BmeV0RxfIHAad9Ku2cUBZEmOzATyUz_j/view"}]}, {"pos": 45, "grp": 454, "rng": "72651〜72700", "cnt": 50, "kind": "fill", "x": 509, "y": 40, "w": 42, "h": 24, "orders": [{"no": "60567", "url": "https://drive.google.com/file/d/1rUc_DAa_2pypbKGXMQI29hevQeWaCFDt/view"}]}, {"pos": 47, "grp": 458, "rng": "72851〜72900", "cnt": 50, "kind": "fill", "x": 555, "y": 40, "w": 42, "h": 24, "orders": [{"no": "60565", "url": "https://drive.google.com/file/d/1TLZoOQnnJ-NdX6dPc21QApXeUD_EztkC/view"}]}, {"pos": 49, "grp": 632, "rng": "81551〜81600", "cnt": 50, "kind": "fill", "x": 601, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 63, "grp": 672, "rng": "83551〜83600", "cnt": 50, "kind": "fill", "x": 690, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 65, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 736, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 67, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 782, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 69, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 828, "y": 40, "w": 42, "h": 24, "orders": []}, {"pos": 2, "grp": 523, "rng": "76101〜76150", "cnt": 50, "kind": "fill", "x": 16, "y": 111, "w": 42, "h": 24, "orders": [{"no": "30368", "url": "https://drive.google.com/file/d/1r1Vsfs789OInNM-8tSRt2_cVaVbexarw/view"}]}, {"pos": 4, "grp": 525, "rng": "76201〜76250", "cnt": 50, "kind": "fill", "x": 62, "y": 111, "w": 42, "h": 24, "orders": [{"no": "10527", "url": "https://drive.google.com/file/d/1JDSdk8ticsXhWV4Kjg7BY5ZnTVf9E6kF/view"}]}, {"pos": 6, "grp": 397, "rng": "69801〜69850", "cnt": 50, "kind": "fill", "x": 108, "y": 111, "w": 42, "h": 24, "orders": [{"no": "60597", "url": "https://drive.google.com/file/d/17vCvo3-GMgrAAjWz_MgUGpoVM9P_4jHN/view"}]}, {"pos": 8, "grp": 451, "rng": "72501〜72550", "cnt": 50, "kind": "fill", "x": 155, "y": 111, "w": 42, "h": 24, "orders": [{"no": "60563", "url": "https://drive.google.com/file/d/1VxAguew80xDGJ3DaX5_FYta0SGoquL14/view"}]}, {"pos": 10, "grp": 555, "rng": "77701〜77750", "cnt": 50, "kind": "fill", "x": 216, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 12, "grp": 557, "rng": "77801〜77850", "cnt": 50, "kind": "fill", "x": 262, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 14, "grp": 511, "rng": "75501〜75550", "cnt": 50, "kind": "fill", "x": 309, "y": 111, "w": 42, "h": 24, "orders": [{"no": "30357", "url": "https://drive.google.com/file/d/1SzF6NlDZeSiy6Z3sVcMydhpi5FHySmBh/view"}]}, {"pos": 16, "grp": 544, "rng": "77161〜77200", "cnt": 40, "kind": "fill", "x": 355, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 42, "grp": 533, "rng": "76601〜76650", "cnt": 50, "kind": "fill", "x": 416, "y": 111, "w": 42, "h": 24, "orders": [{"no": "60575", "url": "https://drive.google.com/file/d/1DfqoKfoX1Zl0e3GqtZl3St0Uh-DnmIGD/view"}]}, {"pos": 44, "grp": 535, "rng": "76701〜76750", "cnt": 50, "kind": "fill", "x": 463, "y": 111, "w": 42, "h": 24, "orders": [{"no": "10531", "url": "https://drive.google.com/file/d/1km26RMRkONEKZ41c-mmT5Vq7A2Wv4ZFk/view"}]}, {"pos": 46, "grp": 453, "rng": "72601〜72650", "cnt": 50, "kind": "fill", "x": 509, "y": 111, "w": 42, "h": 24, "orders": [{"no": "60566", "url": "https://drive.google.com/file/d/11--l66_4kmnYsqDHrTvW00Cl35-oBuU0/view"}]}, {"pos": 48, "grp": 457, "rng": "72801〜72850", "cnt": 50, "kind": "fill", "x": 555, "y": 111, "w": 42, "h": 24, "orders": [{"no": "60575", "url": "https://drive.google.com/file/d/1DfqoKfoX1Zl0e3GqtZl3St0Uh-DnmIGD/view"}]}, {"pos": 50, "grp": 459, "rng": "72901〜72950", "cnt": 50, "kind": "fill", "x": 601, "y": 111, "w": 42, "h": 24, "orders": [{"no": "60575", "url": "https://drive.google.com/file/d/1DfqoKfoX1Zl0e3GqtZl3St0Uh-DnmIGD/view"}]}, {"pos": 64, "grp": 671, "rng": "83501〜83550", "cnt": 50, "kind": "fill", "x": 690, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 66, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 736, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 68, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 782, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 70, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 828, "y": 111, "w": 42, "h": 24, "orders": []}, {"pos": 17, "grp": null, "rng": "〜", "cnt": 40, "kind": "empty", "x": 16, "y": 218, "w": 42, "h": 24, "orders": [{"no": "60585", "url": "https://drive.google.com/file/d/14U-n2NkQOUJZJ3EBoQZ0urmVc77WC_sI/view"}]}, {"pos": 19, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 62, "y": 218, "w": 42, "h": 24, "orders": []}, {"pos": 31, "grp": 527, "rng": "76301〜76350", "cnt": 50, "kind": "fill", "x": 262, "y": 218, "w": 42, "h": 24, "orders": [{"no": "10474", "url": "https://drive.google.com/file/d/1g1otzj4Z2wMGS4yF60KubzW8cFwfFlzp/view"}]}, {"pos": 20, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 62, "y": 246, "w": 42, "h": 24, "orders": []}, {"pos": 32, "grp": 528, "rng": "76351〜76400", "cnt": 50, "kind": "fill", "x": 262, "y": 246, "w": 42, "h": 24, "orders": [{"no": "10474", "url": "https://drive.google.com/file/d/1g1otzj4Z2wMGS4yF60KubzW8cFwfFlzp/view"}]}, {"pos": 18, "grp": 549, "rng": "77401〜77450", "cnt": 50, "kind": "fill", "x": 16, "y": 274, "w": 42, "h": 24, "orders": [{"no": "60585", "url": "https://drive.google.com/file/d/14U-n2NkQOUJZJ3EBoQZ0urmVc77WC_sI/view"}]}, {"pos": 21, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 62, "y": 274, "w": 42, "h": 24, "orders": []}, {"pos": 33, "grp": 529, "rng": "76401〜76450", "cnt": 50, "kind": "fill", "x": 262, "y": 274, "w": 42, "h": 24, "orders": [{"no": "10474", "url": "https://drive.google.com/file/d/1g1otzj4Z2wMGS4yF60KubzW8cFwfFlzp/view"}]}, {"pos": 22, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 62, "y": 303, "w": 42, "h": 24, "orders": []}, {"pos": 34, "grp": 530, "rng": "76451〜76500", "cnt": 50, "kind": "fill", "x": 262, "y": 303, "w": 42, "h": 24, "orders": [{"no": "10474", "url": "https://drive.google.com/file/d/1g1otzj4Z2wMGS4yF60KubzW8cFwfFlzp/view"}]}, {"pos": 23, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 16, "y": 331, "w": 42, "h": 24, "orders": []}, {"pos": 35, "grp": 531, "rng": "76501〜76550", "cnt": 50, "kind": "fill", "x": 262, "y": 331, "w": 42, "h": 24, "orders": [{"no": "60572", "url": "https://drive.google.com/file/d/1FviEZg8DzmI7s9C5kssUMjcQCr8anPJL/view"}]}, {"pos": 51, "grp": 564, "rng": "78151〜78200", "cnt": 50, "kind": "fill", "x": 463, "y": 331, "w": 42, "h": 24, "orders": []}, {"pos": 57, "grp": 562, "rng": "78051〜78100", "cnt": 50, "kind": "fill", "x": 601, "y": 331, "w": 42, "h": 24, "orders": []}, {"pos": 24, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 16, "y": 360, "w": 42, "h": 24, "orders": []}, {"pos": 36, "grp": 532, "rng": "76551〜76600", "cnt": 50, "kind": "fill", "x": 262, "y": 360, "w": 42, "h": 24, "orders": [{"no": "60572", "url": "https://drive.google.com/file/d/1FviEZg8DzmI7s9C5kssUMjcQCr8anPJL/view"}]}, {"pos": 52, "grp": 563, "rng": "78101〜78150", "cnt": 50, "kind": "fill", "x": 463, "y": 360, "w": 42, "h": 24, "orders": []}, {"pos": 58, "grp": 561, "rng": "78001〜78050", "cnt": 50, "kind": "fill", "x": 601, "y": 360, "w": 42, "h": 24, "orders": []}, {"pos": 25, "grp": null, "rng": "〜", "cnt": 50, "kind": "empty", "x": 16, "y": 388, "w": 42, "h": 24, "orders": []}, {"pos": 27, "grp": 548, "rng": "77351〜77400", "cnt": 50, "kind": "fill", "x": 62, "y": 388, "w": 42, "h": 24, "orders": [{"no": "30365", "url": "https://drive.google.com/file/d/1c7Xh6TJrAOTMS0UO0-rNSM-_N76NKjWI/view"}]}, {"pos": 37, "grp": 553, "rng": "77601〜77650", "cnt": 50, "kind": "fill", "x": 262, "y": 388, "w": 42, "h": 24, "orders": [{"no": "60586", "url": "https://drive.google.com/file/d/1BR55NJiejFdqyvqA5ktzbDmUp6ZvOH7J/view"}]}, {"pos": 53, "grp": 565, "rng": "78201〜78250", "cnt": 50, "kind": "fill", "x": 463, "y": 388, "w": 42, "h": 24, "orders": []}, {"pos": 59, "grp": 559, "rng": "77901〜77950", "cnt": 50, "kind": "fill", "x": 601, "y": 388, "w": 42, "h": 24, "orders": []}, {"pos": 28, "grp": 547, "rng": "77301〜77350", "cnt": 50, "kind": "fill", "x": 62, "y": 416, "w": 42, "h": 24, "orders": [{"no": "30365", "url": "https://drive.google.com/file/d/1c7Xh6TJrAOTMS0UO0-rNSM-_N76NKjWI/view"}]}, {"pos": 38, "grp": 552, "rng": "77551〜77600", "cnt": 50, "kind": "fill", "x": 262, "y": 416, "w": 42, "h": 24, "orders": [{"no": "60586", "url": "https://drive.google.com/file/d/1BR55NJiejFdqyvqA5ktzbDmUp6ZvOH7J/view"}]}, {"pos": 54, "grp": 566, "rng": "78251〜78300", "cnt": 50, "kind": "fill", "x": 463, "y": 416, "w": 42, "h": 24, "orders": []}, {"pos": 60, "grp": 560, "rng": "77951〜78000", "cnt": 50, "kind": "fill", "x": 601, "y": 416, "w": 42, "h": 24, "orders": []}, {"pos": 26, "grp": null, "rng": "〜", "cnt": null, "kind": "empty", "x": 16, "y": 437, "w": 42, "h": 24, "orders": []}, {"pos": 29, "grp": 546, "rng": "77251〜77300", "cnt": 50, "kind": "fill", "x": 62, "y": 445, "w": 42, "h": 24, "orders": [{"no": "30362", "url": "https://drive.google.com/file/d/1UAJbBc4xYJBQDWwuKzREHTiANHUGSBJR/view"}]}, {"pos": 39, "grp": 551, "rng": "77501〜77550", "cnt": 50, "kind": "fill", "x": 262, "y": 445, "w": 42, "h": 24, "orders": [{"no": "60586", "url": "https://drive.google.com/file/d/1BR55NJiejFdqyvqA5ktzbDmUp6ZvOH7J/view"}]}, {"pos": 55, "grp": 567, "rng": "78301〜78350", "cnt": 50, "kind": "fill", "x": 463, "y": 445, "w": 42, "h": 24, "orders": []}, {"pos": 61, "grp": 569, "rng": "78401〜78450", "cnt": 50, "kind": "fill", "x": 601, "y": 445, "w": 42, "h": 24, "orders": []}, {"pos": 30, "grp": 545, "rng": "77201〜77250", "cnt": 50, "kind": "fill", "x": 62, "y": 473, "w": 42, "h": 24, "orders": []}, {"pos": 40, "grp": 550, "rng": "77451〜77500", "cnt": 50, "kind": "fill", "x": 262, "y": 473, "w": 42, "h": 24, "orders": [{"no": "60586", "url": "https://drive.google.com/file/d/1BR55NJiejFdqyvqA5ktzbDmUp6ZvOH7J/view"}]}, {"pos": 56, "grp": 568, "rng": "78351〜78400", "cnt": 50, "kind": "fill", "x": 463, "y": 473, "w": 42, "h": 24, "orders": [{"no": "70211", "url": "https://drive.google.com/file/d/1S-SGHCM2tSoXCGa77u3o24qLFAuZabE7/view"}]}, {"pos": 62, "grp": 570, "rng": "78451〜78500", "cnt": 50, "kind": "fill", "x": 601, "y": 473, "w": 42, "h": 24, "orders": []}], "landmarks": [
  /* ★ 位置63〜70の一帯。名前は20kマスタの見出しどおり
       「小容器ﾎﾞﾋﾞﾝ（50本単位ｴﾘｱ)」。
       位置63〜70を足したときにマップ幅を890に広げたため全体が36%まで縮み、
       右端のこの一帯は区画ラベルが6pxで読めなくなっていた。
       見出しを置いて、縮尺が小さいままでも場所が分かるようにする。 */
  {"x": 676, "y": 8, "w": 210, "h": 24, "label": "小容器ボビン", "kind": "area"}
], "focus": [
  /* ズームで一発で寄れるようにする範囲 */
  {"label": "小容器ボビン", "x": 668, "y": 4, "w": 222, "h": 145}
]};

const YARD_STYLE = {
  "50k": { fill: "#dbe6f2", stroke: "#173a5e", text: "#0f2942" },
  "20k": { fill: "#d9ebe6", stroke: "#2f7d6b", text: "#134a3d" },
};

function YardBlock({ b, size, selected, matched, dimmed, onSelect }) {
  const st = YARD_STYLE[size];
  let fill = st.fill, stroke = st.stroke, tcol = st.text;
  if (b.kind === "empty") { fill = "#f8fafc"; stroke = "#cbd5e1"; tcol = "#94a3b8"; }
  const hasOrder = b.orders && b.orders.length > 0;
  if (hasOrder) { fill = "#ffe4c7"; stroke = "#ea7a17"; tcol = "#9a4b06"; }

  const narrow = b.w <= 44;
  const grpFontSize = narrow ? "9" : "10.5";
  const midY = b.y + b.h / 2 + (narrow ? 2 : 3);

  return (
    <g onClick={() => onSelect(b)} style={{ cursor: "pointer", opacity: dimmed ? 0.25 : 1 }}>
      {/* 検索ヒットは外側に太い枠を出す（塗りは変えないので状態の色が読める） */}
      {matched && (
        <rect x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} rx="5"
          fill="none" stroke="#2563eb" strokeWidth="2.5" />
      )}
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="3" fill={fill}
        stroke={selected ? SAFETY : stroke} strokeWidth={selected ? 3 : 1.2}
        strokeDasharray={b.kind === "empty" ? "4 3" : undefined} />

      {/* 上段：位置番号（左）とバッジ（右）— 群番号と重ならないよう上端に固定 */}
      <text x={b.x + 3} y={b.y + 8} textAnchor="start" fontSize="5.5" fontWeight="700"
        fill={b.kind === "empty" ? tcol : stroke}>{"<" + b.pos + ">"}</text>
      {/* ★ チェック済は緑の丸に✓、一部だけなら白抜き。チェック前は印なし
             （引当済のオレンジで「出荷待ち」は分かるので、済んだものだけを目立たせる） */}
      {(b.check === "チェック済" || b.check === "一部チェック済") && (
        <g>
          <circle cx={b.x + b.w - (hasOrder ? 16 : 6)} cy={b.y + 6} r="4.5"
            fill={b.check === "チェック済" ? "#059669" : "#fff"} stroke="#059669" strokeWidth="1" />
          <path d={`M ${b.x + b.w - (hasOrder ? 18.2 : 8.2)} ${b.y + 6.1} l 1.6 1.6 l 3 -3.2`}
            fill="none" stroke={b.check === "チェック済" ? "#fff" : "#059669"} strokeWidth="1.3"
            strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {hasOrder && (
        <>
          <circle cx={b.x + b.w - 6} cy={b.y + 6} r="4.5" fill="#ea7a17" />
          <text x={b.x + b.w - 6} y={b.y + 8} textAnchor="middle" fontSize="6" fontWeight="700" fill="#fff">{b.orders.length}</text>
        </>
      )}

      {b.kind === "empty" ? (
        <text x={b.x + b.w / 2} y={b.y + b.h - 4} textAnchor="middle" fontSize="6.5" fill="#b6c0cc">空き</text>
      ) : (
        <>
          <text x={b.x + b.w / 2} y={midY} textAnchor="middle" fontSize={grpFontSize} fontWeight="700" fill={tcol}>{b.grp}</text>
          {b.cnt != null && <text x={b.x + b.w / 2} y={b.y + b.h - 3} textAnchor="middle" fontSize="6.5" fill="#475569">{b.cnt + "本"}</text>}
        </>
      )}
    </g>
  );
}

// ISO形式の日付文字列("2026-08-21T07:00:00.000Z"など)が来た場合は「8月21日」形式に、
// すでに「8月21日」「8/21(2件)」のようなテキストならそのまま表示する
function yard_formatShipDateDisplay(v) {
  if (!v) return "";
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (m) return `${Number(m[2])}月${Number(m[3])}日`;
  return String(v);
}

/* 見た目（位置・建屋配置）は静的データのまま、群番号・容器番号・本数・依頼No・
   状態・出荷希望日だけを、実際のスプレッドシートの最新値（あれば）で上書きする。
   ★ YardMap（表示用）と App（搬入可能数のKPI用）の両方で使うので関数に切り出す。 */
function yard_mergeLiveBlocks_(rawData, liveForSize) {
  return {
    ...rawData,
    blocks: rawData.blocks.map((b) => {
      const liveB = liveForSize[String(b.pos)];
      if (!liveB) return b;
      // GAS側が依頼No＋PDFリンクまで一括で解決して返してくるので、そのまま使う
      const orders = liveB.orders != null ? liveB.orders : b.orders;
      return {
        ...b,
        grp: liveB.groupNo != null ? liveB.groupNo : b.grp,
        rng: (liveB.rangeStart != null && liveB.rangeEnd != null) ? `${liveB.rangeStart}〜${liveB.rangeEnd}` : b.rng,
        cnt: liveB.qty != null ? liveB.qty : b.cnt,
        kind: liveB.kind || b.kind,
        /* ★ liveB.shipDate || b.shipDate にすると、GASが空き区画に対して
             はっきり shipDate: null を返しても null は偽値なので静的データの
             古い値に戻ってしまい、「空きなのに出荷希望日が出る」ことになる。
             undefined（そもそも返ってきていない）のときだけ静的値に戻す。 */
        shipDate: liveB.shipDate !== undefined ? liveB.shipDate : b.shipDate,
        orders,
        // チェック前／チェック済／一部チェック済（50kだけ。◆チェック完了のコピーから）
        check: liveB.check || null,
        // ★ 12/16 同じ容器番号に別の注文の指図書が2つ（二重の引当か番号ちがい）
        conflicts: liveB.conflicts || null,
      };
    }),
  };
}

function YardMap({ yardLive, onRefresh }) {
  const [size, setSize] = useState("50k");
  const [view, setView] = useState("map");
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ grpNo: "", rangeStart: "", rangeEnd: "", qty: "" });
  const [saveStatus, setSaveStatus] = useState(null); // null | "saving" | "done" | "error"
  const rawData = size === "50k" ? MAP_50K : MAP_20K;
  const liveForSize = (yardLive && yardLive[size]) || {};
  /* ★ 毎回の描画で作り直さない。指でマップを動かしているあいだも描画は走るので、
       ここで区画を全部組み直すと、その回数だけ無駄が乗る。 */
  const data = React.useMemo(
    () => yard_mergeLiveBlocks_(rawData, liveForSize), [rawData, liveForSize]);
  // 指図書が付いている区画の数（どこをタップすればよいかの手がかり）
  const ordersOnMap = data.blocks.filter((b) => b.orders && b.orders.length > 0).length;
  /* ---------- 区画検索 ---------- */
  // 依頼No / 容器番号 / GNo / 位置ラベル で該当区画を探す。
  // 検索に必要な値はすべてこの時点の data.blocks に揃っているので、
  // GASへの問い合わせは不要（＝入力するたびに即座に絞り込める）。
  const [query, setQuery] = useState("");

  // "76151〜76200" のような表記から数値の範囲を取り出す
  const parseRange = (rng) => {
    if (!rng) return null;
    const m = String(rng).match(/(\d+)\s*[〜~～-]\s*(\d+)/);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2]);
    if (!a || !b || a > b) return null;   // "-99〜0"（未入力）は範囲として扱わない
    return { start: a, end: b };
  };

  const matchBlock = (b, q) => {
    const hit = [];
    // 位置ラベル（完全一致のみ。部分一致だと1と10などが混ざる）
    if (String(b.pos) === q) hit.push("位置");
    // GNo（完全一致）
    if (b.grp != null && String(b.grp) === q) hit.push("GNo");
    // 依頼No（部分一致。「30462」でも「26-30462」でも引っかかるように）
    if (b.orders && b.orders.some((o) => o && o.no && String(o.no).indexOf(q) !== -1)) hit.push("依頼No");
    // 容器番号（数字ならレンジに含まれるかを見る）
    const n = Number(q);
    if (q !== "" && !isNaN(n)) {
      const r = parseRange(b.rng);
      if (r && n >= r.start && n <= r.end) hit.push("容器番号");
    }
    return hit;
  };

  const q = query.trim();
  // ヒットした区画の位置ラベル→ヒット理由
  const searchHits = {};
  let hitCount = 0;
  if (q) {
    data.blocks.forEach((b) => {
      const why = matchBlock(b, q);
      if (why.length > 0) { searchHits[String(b.pos)] = why; hitCount++; }
    });
  }
  const isHit = (b) => q !== "" && !!searchHits[String(b.pos)];

  /* ---------- マップのピンチズーム／パン ---------- */
  // viewBoxを書き換える方式にしている（CSSのtransformだとタップ位置と
  // 図形のずれが出るため）。zoom が null のときは等倍・全体表示。
  const [zoom, setZoom] = useState(null);   // null | { x, y, scale }
  const svgRef = React.useRef(null);
  // ジェスチャ中の一時的な値。再描画に関係ないのでrefに置く
  /* ★ 指を動かしているあいだは live に入れて、SVGのviewBoxを直に書き換える。
       setZoom を毎回呼ぶと、そのたびにマップ全体（区画・一覧・凡例）が
       React で描き直されて指に付いてこない。指を離したときに1回だけ state に移す。
       実測（CPUを6分の1に落として計測）で 1コマ37msかかっていたのが17msになった。 */
  const gest = React.useRef({ mode: null, moved: 0, px: 0, py: 0, startZoom: null,
                              startDist: 0, suppressClick: false, live: null,
                              raf: 0, pending: null });

  const vbNums = data.viewBox.split(" ").map(Number);   // [x, y, w, h]
  const baseX = vbNums[0], baseY = vbNums[1], baseW = vbNums[2], baseH = vbNums[3];
  const MIN_SCALE = 1, MAX_SCALE = 5;
  const curScale = zoom ? zoom.scale : 1;
  const curViewBox = zoom
    ? zoom.x + " " + zoom.y + " " + (baseW / zoom.scale) + " " + (baseH / zoom.scale)
    : data.viewBox;

  // 表示範囲がマップの外に出ないように収める
  const clampZoom = (x, y, scale) => {
    const s = Math.min(Math.max(scale, MIN_SCALE), MAX_SCALE);
    const w = baseW / s, h = baseH / s;
    return {
      x: Math.min(Math.max(x, baseX), baseX + baseW - w),
      y: Math.min(Math.max(y, baseY), baseY + baseH - h),
      scale: s,
    };
  };
  // 画面上の1pxが viewBox 何単位に相当するか
  const unitPerPx = (scale) => {
    const el = svgRef.current;
    const rect = el ? el.getBoundingClientRect() : null;
    const s = scale || curScale;
    if (!rect || !rect.width) return baseW / 360;
    return (baseW / s) / rect.width;
  };
  /* ★ 指で動かしているあいだは区画の文字を消す。
       実測（CPUを6分の1に落として計測）で、20kのマップは1コマ76msかかるが、
       文字を外すと17msまで落ちた。重いのは区画の枠ではなく文字のほう。
       動かしている最中の文字はどうせ読めないので、指を離したら戻す。 */
  const setDragging = (on) => {
    const el = svgRef.current;
    if (!el) return;
    if (on) el.classList.add("ymap-drag");
    else el.classList.remove("ymap-drag");
  };
  /* ジェスチャ中だけ使う。Reactを通さずSVGの表示範囲を直に書き換える。
     ★ 1コマに1回しか書かない。touchmove は1コマに何度も飛んでくることがあり、
       そのたびに書くと、同じ絵を何度も描き直すだけで重くなる。 */
  const applyViewBox = (z) => {
    const g = gest.current;
    g.pending = z;
    setDragging(true);
    if (g.raf) return;
    g.raf = requestAnimationFrame(() => {
      g.raf = 0;
      const el = svgRef.current;
      const v = g.pending;
      if (!el || !v) return;
      el.setAttribute("viewBox",
        v.x + " " + v.y + " " + (baseW / v.scale) + " " + (baseH / v.scale));
    });
  };
  const midOf = (t1, t2) => ({ x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 });
  const distOf = (t1, t2) => {
    const dx = t1.clientX - t2.clientX, dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };
  // 画面座標 → viewBox座標
  const toVb = (clientX, clientY, z) => {
    const el = svgRef.current;
    const rect = el ? el.getBoundingClientRect() : null;
    if (!rect || !rect.width) return { x: baseX, y: baseY };
    const w = baseW / z.scale, h = baseH / z.scale;
    return {
      x: z.x + (clientX - rect.left) * (w / rect.width),
      y: z.y + (clientY - rect.top) * (h / rect.height),
    };
  };

  const onTouchStart = (e) => {
    const t = e.touches;
    const z = gest.current.live || zoom || { x: baseX, y: baseY, scale: 1 };
    /* ★ 前のジェスチャで立てた「タップ扱いにしない」印をここで落とす。
         指で動かしたあとは click が飛んでこないので、印が残ったままになり、
         次の本物のタップが1回分食われていた（2回タップしないと区画が開かない）。 */
    gest.current.suppressClick = false;
    gest.current.moved = 0;
    gest.current.startZoom = z;
    gest.current.live = z;
    if (t.length === 2) {
      gest.current.mode = "pinch";
      gest.current.startDist = distOf(t[0], t[1]);
      const m = midOf(t[0], t[1]);
      gest.current.anchorVb = toVb(m.x, m.y, z);
    } else if (t.length === 1) {
      gest.current.mode = "pan";
      gest.current.px = t[0].clientX;
      gest.current.py = t[0].clientY;
    }
  };

  const onTouchMove = (e) => {
    const t = e.touches;
    const g = gest.current;
    if (g.mode === "pinch" && t.length === 2 && g.startDist > 0) {
      const ratio = distOf(t[0], t[1]) / g.startDist;
      const nextScale = Math.min(Math.max(g.startZoom.scale * ratio, MIN_SCALE), MAX_SCALE);
      const m = midOf(t[0], t[1]);
      const el = svgRef.current;
      const rect = el ? el.getBoundingClientRect() : null;
      g.moved = 999;   // ピンチはタップ扱いにしない
      if (rect && rect.width) {
        const w = baseW / nextScale, h = baseH / nextScale;
        // つまんだ点がずれないように、その点を基準に表示範囲を決める
        const nx = g.anchorVb.x - (m.x - rect.left) * (w / rect.width);
        const ny = g.anchorVb.y - (m.y - rect.top) * (h / rect.height);
        g.live = clampZoom(nx, ny, nextScale);
      } else {
        g.live = clampZoom(g.startZoom.x, g.startZoom.y, nextScale);
      }
      applyViewBox(g.live);
    } else if (g.mode === "pan" && t.length === 1) {
      const dx = t[0].clientX - g.px;
      const dy = t[0].clientY - g.py;
      g.moved += Math.abs(dx) + Math.abs(dy);
      g.px = t[0].clientX;
      g.py = t[0].clientY;
      const z0 = g.live || zoom;
      if (z0 && z0.scale > MIN_SCALE) {   // 等倍のときは動かさない（区画のタップを邪魔しないため）
        const u = unitPerPx(z0.scale);
        g.live = clampZoom(z0.x - dx * u, z0.y - dy * u, z0.scale);
        applyViewBox(g.live);
      }
    }
  };

  const onTouchEnd = (e) => {
    // 指を動かしていたらタップ扱いにしない（パン中に区画が選択されるのを防ぐ）
    if (gest.current.moved > 8) gest.current.suppressClick = true;
    gest.current.mode = null;
    // ★ 指が全部離れたときに1回だけ state に移す。1本残っているなら続きがある
    if (e && e.touches && e.touches.length > 0) return;
    if (gest.current.raf) { cancelAnimationFrame(gest.current.raf); gest.current.raf = 0; }
    gest.current.pending = null;
    setDragging(false);
    const live = gest.current.live;
    gest.current.live = null;
    if (!live) return;
    setZoom(live.scale <= MIN_SCALE ? null : live);
  };

  const onClickCapture = (e) => {
    if (gest.current.suppressClick) {
      gest.current.suppressClick = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const zoomBy = (mul) => {
    gest.current.live = null;
    const z = zoom || { x: baseX, y: baseY, scale: 1 };
    const nextScale = Math.min(Math.max(z.scale * mul, MIN_SCALE), MAX_SCALE);
    if (nextScale === 1) { setZoom(null); return; }
    // 表示中の中心を保ったまま拡大縮小する
    const w = baseW / z.scale, h = baseH / z.scale;
    const cx = z.x + w / 2, cy = z.y + h / 2;
    const nw = baseW / nextScale, nh = baseH / nextScale;
    setZoom(clampZoom(cx - nw / 2, cy - nh / 2, nextScale));
  };
  const resetZoom = () => { gest.current.live = null; setZoom(null); };

  // ★ 指定した範囲が画面いっぱいになるように寄る。
  //   マップ全体が36%まで縮んでいて、小容器ボビンのように端にある一帯は
  //   最初の表示では区画の判別ができない。1タップで寄れるようにする。
  const zoomToRect = (r) => {
    gest.current.live = null;
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(baseW / r.w, baseH / r.h)));
    if (s <= MIN_SCALE) { setZoom(null); return; }
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    setZoom(clampZoom(cx - (baseW / s) / 2, cy - (baseH / s) / 2, s));
  };

  const switchSize = (s) => {
    gest.current.live = null;
    setSize(s); setSel(null); setEditing(false); setZoom(null);
  };

  const [orderLookupStatus, setOrderLookupStatus] = useState(null); // null | "loading" | "done" | "error"

  // ブロックをタップしたときに、実際のドライブ内の指図書PDFリンクを取得する
  // （マップ全体の一括更新では行わない＝Drive検索が重いため、タップ時だけ）
  const selectBlock = (b) => {
    setSel(b);
    setEditing(false);
    /* ★ 指図書が1件だけ付いている区画は、タップした流れでそのままPDFを開く。
         URLはマップの一括取得のときに解決済みなので、ここで開けば
         「タップの中で開く」形になりポップアップブロックに掛からない。
         （あとから非同期で開こうとするとiPhoneでは止められる）
         2件以上あるときはどれを開くか決められないので、今までどおり
         下のボタンから選んでもらう。 */
    const withUrl = (b.orders || []).filter((o) => o && o.url);
    if (withUrl.length === 1) {
      const o1 = withUrl[0];
      try {
        // アプリの中で開ければそれで（ポップアップの制限も関係ない）。だめなら新しいタブ
        if (!(PDF_VIEW.open && drivePreviewUrl_(o1.url)
              && (PDF_VIEW.open(o1.url, "指図書 " + o1.no + (o1.ban || "") + (o1.check ? "　" + o1.check : "")), true))) {
          window.open(o1.url, "_blank", "noopener");
        }
      } catch (err) { /* 開けなくても選択は続ける */ }
    }

    /* ★ タップのたびに「指図書PDFを検索中…」が出るのをやめる。
         マップを読み込むときの一括取得（getYardMapUpdatesBothWithOrderText）で
         全区画ぶんの依頼NoとPDFリンクまで解決済みなので、その区画の結果が
         手元にあるなら取り直す必要がない。Drive検索は重く、押すたびに
         待たされていた。
         最新にしたいときは上の「更新」で一括取得からやり直す。 */
    if (liveForSize[String(b.pos)]) {
      setOrderLookupStatus(null);
      return;
    }

    if (typeof google !== "undefined" && google.script && google.script.run) {
      setOrderLookupStatus("loading");
      google.script.run
        .withSuccessHandler((detail) => {
          setOrderLookupStatus("done");
          if (detail && detail.found && detail.orders) {
            setSel((prev) => (prev && prev.pos === b.pos && prev.x === b.x) ? { ...prev, orders: detail.orders } : prev);
          }
        })
        .withFailureHandler((err) => {
          setOrderLookupStatus("error: " + String(err));
        })
        .getYardBlockDetailWithPdf(size, String(b.pos));
    } else {
      setOrderLookupStatus("no-gas-env");
    }
  };

  const startEdit = () => {
    if (!sel) return;
    const [rs, re] = (sel.rng || "").split("〜");
    setEditForm({
      grpNo: sel.grp != null ? String(sel.grp) : "",
      rangeStart: rs || "",
      rangeEnd: re || "",
      qty: sel.cnt != null ? String(sel.cnt) : "",
    });
    setSaveStatus(null);
    setEditing(true);
  };

  const saveEdit = () => {
    if (!sel) return;
    if (typeof google === "undefined" || !google.script || !google.script.run) {
      setSaveStatus("error");
      return;
    }
    setSaveStatus("saving");
    google.script.run
      .withSuccessHandler((res) => {
        if (res && res.success) {
          setSaveStatus("done");
          setEditing(false);
          // ローカル表示も即座に反映（次回の自動更新で実データに置き換わる）
          sel.grp = editForm.grpNo ? Number(editForm.grpNo) : sel.grp;
          sel.rng = editForm.rangeStart && editForm.rangeEnd ? `${editForm.rangeStart}〜${editForm.rangeEnd}` : sel.rng;
          sel.cnt = editForm.qty ? Number(editForm.qty) : sel.cnt;
          sel.kind = editForm.grpNo ? "fill" : "empty";
          setSel({ ...sel });
          // 保存直後は、まだ古いライブデータ(yardLive)がキャッシュされたままなので、
          // 再取得しないとマップ・一覧側の表示がすぐ古い数字に上書きされてしまう。
          // ここで最新データを取り直す。
          if (onRefresh) onRefresh();
        } else {
          setSaveStatus("error");
        }
      })
      .withFailureHandler(() => setSaveStatus("error"))
      .updateYardBlock({
        sizeKey: size,
        pos: String(sel.pos),
        groupNo: editForm.grpNo,
        rangeStart: editForm.rangeStart,
        rangeEnd: editForm.rangeEnd,
        qty: editForm.qty,
        // GNoが入っていれば「在庫(fill)」として明示的に記録する。
        // 指定しないと一覧タブの状態(kind)が古い「空き」のままになり、
        // マップのアイコンが空き表示のままになってしまうため。
        kind: editForm.grpNo ? "fill" : "empty",
      });
  };

  const statusOf = (b) => (b.orders && b.orders.length > 0) ? "引当済" : b.kind === "empty" ? "空き" : "在庫";
  const toneOf = (b) => (b.orders && b.orders.length > 0) ? "warn" : b.kind === "empty" ? "neutral" : "ok";
  const blocksSorted = [...data.blocks].sort((a, b) => {
    const ao = a.orders && a.orders.length ? 0 : 1;
    const bo = b.orders && b.orders.length ? 0 : 1;
    return ao - bo || a.pos - b.pos;
  });
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex gap-1">
          {["50k", "20k"].map((s) => (
            <button key={s} onClick={() => switchSize(s)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${size === s ? "text-white" : "text-slate-500 bg-slate-100"}`}
              style={size === s ? { background: NAVY } : undefined}>
              {s} 入込場
            </button>
          ))}
        </div>
        <div className="flex gap-1 ml-auto">
          {[["map", "マップ"], ["list", "一覧"]].map(([v, label]) => (
            <button key={v} data-view={v} onClick={() => setView(v)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${view === v ? "text-white" : "text-slate-500 bg-slate-100"}`}
              style={view === v ? { background: NAVY } : undefined}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 検索欄。依頼No・容器番号・GNo・位置ラベルのどれでも引ける */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <input
          type="search"
          inputMode="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="依頼No / 容器番号 / GNo / 位置"
          style={{ flex: 1, minWidth: 0, padding: "7px 10px", fontSize: 13, borderRadius: 6,
                   border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a" }}
        />
        {q !== "" && (
          <button onClick={() => setQuery("")}
            style={{ fontSize: 11, color: "#64748b", background: "none", border: "none", padding: "4px 2px" }}>
            クリア
          </button>
        )}
      </div>
      {q !== "" && (
        <div style={{ fontSize: 11, marginBottom: 8, color: hitCount > 0 ? "#1d4ed8" : "#b45309" }}>
          {hitCount > 0
            ? hitCount + "件ヒット（" + Object.keys(searchHits).map((p) => "<" + p + ">").join(" ") + "）"
            : "該当する区画がありません"}
        </div>
      )}

      {view === "map" && (
        <div>
          <div
            style={{ width: "100%", overflow: "hidden", touchAction: "none", borderRadius: 8 }}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchEnd}
            onClickCapture={onClickCapture}
          >
          <svg ref={svgRef} viewBox={curViewBox} className="w-full h-auto" style={{ width: "100%", maxHeight: 560, display: "block" }}>
          <rect x="6" y="6" width={data.viewBox.split(" ")[2] - 12} height={data.viewBox.split(" ")[3] - 12} rx="8" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          {data.landmarks.map((l, i) => (
            <g key={"lm" + i}>
              <rect x={l.x} y={l.y} width={l.w} height={l.h} rx="4"
                fill={l.kind === "shed" ? "#ece4d3" : "#e2e8f0"} stroke={l.kind === "shed" ? "#b9a77e" : "#94a3b8"} />
              <text x={l.x + l.w / 2} y={l.y + l.h / 2 + (l.sub ? -1 : 3)} textAnchor="middle" fontSize="9" fontWeight="700" fill={l.kind === "shed" ? "#6b5b34" : "#475569"}>{l.label}</text>
              {l.sub && <text x={l.x + l.w / 2} y={l.y + l.h / 2 + 9} textAnchor="middle" fontSize="7" fill="#8a7a4e">{l.sub}</text>}
            </g>
          ))}
          {data.blocks.map((b, i) => (
            <YardBlock key={i} b={b} size={size} selected={sel && sel.pos === b.pos && sel.x === b.x}
              matched={isHit(b)} dimmed={q !== "" && hitCount > 0 && !isHit(b)} onSelect={selectBlock} />
          ))}
        </svg>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
            <button onClick={() => zoomBy(1 / 1.6)} disabled={curScale <= 1}
              style={{ width: 30, height: 30, borderRadius: 6, border: "1px solid #cbd5e1",
                       background: "#fff", fontSize: 16, lineHeight: 1, color: curScale <= 1 ? "#cbd5e1" : "#334155" }}>−</button>
            <button onClick={() => zoomBy(1.6)} disabled={curScale >= 5}
              style={{ width: 30, height: 30, borderRadius: 6, border: "1px solid #cbd5e1",
                       background: "#fff", fontSize: 16, lineHeight: 1, color: curScale >= 5 ? "#cbd5e1" : "#334155" }}>＋</button>
            <span style={{ fontSize: 11, color: "#64748b", fontVariantNumeric: "tabular-nums", minWidth: 38 }}>
              {Math.round(curScale * 100) + "%"}
            </span>
            {zoom && (
              <button onClick={resetZoom}
                style={{ fontSize: 11, fontWeight: 600, color: NAVY, background: "none", border: "none",
                         padding: "4px 2px", whiteSpace: "nowrap" }}>
                全体に戻す
              </button>
            )}
            {/* ★ 端にある一帯（小容器ボビンなど）へ1タップで寄れるようにする。
                  マップのデータに focus があるサイズだけボタンが出る。 */}
            {(data.focus || []).map((r) => (
              <button key={r.label} onClick={() => zoomToRect(r)}
                style={{ fontSize: 11, fontWeight: 700, color: "#fff", background: NAVY,
                         border: "none", borderRadius: 6, padding: "5px 9px", whiteSpace: "nowrap" }}>
                {r.label}
              </button>
            ))}
            <span style={{ fontSize: 10, color: "#94a3b8", marginLeft: "auto", textAlign: "right" }}>
              {zoom ? "1本指で移動・2本指でズーム" : "2本指でズームできます"}
            </span>
          </div>

          {/* ★ 指図書PDFはタップすれば前から開けたが、どの区画にあるのかが
                 分からず気づけなかった。何を見ればよいかをここに書く。 */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[10px]"
            style={{ color: VIZ.muted }}>
            <span className="inline-flex items-center gap-1">
              <span style={{ width: 10, height: 10, borderRadius: 2, background: "#ffe4c7",
                             border: "1.5px solid #ea7a17", display: "inline-block" }} />
              指図書あり（丸数字は件数）
            </span>
            <span className="inline-flex items-center gap-1">
              <span style={{ width: 10, height: 10, borderRadius: 2, background: "#f8fafc",
                             border: "1.5px dashed #cbd5e1", display: "inline-block" }} />
              空き
            </span>
            <span>区画をタップで明細。指図書1件の区画はPDFがそのまま開きます</span>
            {ordersOnMap > 0 && (
              <span className="ml-auto font-semibold" style={{ color: "#9a4b06" }}>
                この図に指図書 {ordersOnMap} 区画
              </span>
            )}
          </div>
        </div>
      )}

      {view === "list" && (
        <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {(q !== "" && hitCount > 0 ? blocksSorted.filter(isHit) : blocksSorted).map((b, i) => (
            <button key={i} onClick={() => selectBlock(b)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left ${sel && sel.pos === b.pos && sel.x === b.x ? "bg-amber-50" : "active:bg-slate-50"}`}>
              <span className="text-xs font-mono w-9 shrink-0"
                style={{ color: isHit(b) ? "#1d4ed8" : "#94a3b8", fontWeight: isHit(b) ? 700 : 400 }}>{"<" + b.pos + ">"}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-slate-800">{b.grp ? "GNo " + b.grp : "（空き・予定）"}</div>
                <div className="text-[11px] text-slate-500 tabular-nums">{b.rng && b.rng !== "-99〜0" ? b.rng : "—"}{b.cnt != null ? " ・ " + b.cnt + "本" : ""}</div>
              </div>
              {b.check && b.check !== "チェック前" && (
                <span className="text-[10px] font-semibold shrink-0" style={{ color: "#047857" }}>
                  {b.check === "チェック済" ? "✓済" : "一部済"}
                </span>
              )}
              <Chip tone={toneOf(b)}>{statusOf(b)}</Chip>
            </button>
          ))}
        </div>
      )}

      {sel && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-bold text-slate-800">位置 &lt;{sel.pos}&gt;{sel.grp ? ` ・ GNo ${sel.grp}` : ""}</span>
            <div className="flex items-center gap-2">
              {!editing && <button onClick={startEdit} className="text-xs font-semibold" style={{ color: NAVY }}>編集</button>}
              <button onClick={() => { setSel(null); setEditing(false); }} className="text-xs text-slate-400">閉じる</button>
            </div>
          </div>

          {editing ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-slate-500">
                  群番号
                  <input type="text" value={editForm.grpNo}
                    onChange={(e) => {
                      const g = e.target.value;
                      if (size === "20k" && g && /^\d+$/.test(g)) {
                        // 20kgは「容器番号 = 50000 + (群番号-1) × 50 + 1」で規則的に決まる（番号早見表で確認済み）
                        const gn = Number(g);
                        const rs = 50000 + (gn - 1) * 50 + 1;
                        const re = 50000 + gn * 50;
                        setEditForm({ ...editForm, grpNo: g, rangeStart: String(rs), rangeEnd: String(re) });
                      } else if (size === "50k" && g && /^\d+$/.test(g)) {
                        // 50kgは「容器番号 = (群番号-1) × 100 + 1」〜「群番号 × 100」で規則的に決まる
                        // （実際の出荷作業指図書で確認済み。20kgと違い50000のオフセットは無い）
                        const gn = Number(g);
                        const rs = (gn - 1) * 100 + 1;
                        const re = gn * 100;
                        setEditForm({ ...editForm, grpNo: g, rangeStart: String(rs), rangeEnd: String(re) });
                      } else {
                        setEditForm({ ...editForm, grpNo: g });
                      }
                    }}
                    className="mt-0.5 w-full text-sm px-2 py-1 rounded border border-slate-300" />
                </label>
                <label className="text-[11px] text-slate-500">
                  本数
                  <input type="number" value={editForm.qty}
                    onChange={(e) => setEditForm({ ...editForm, qty: e.target.value })}
                    className="mt-0.5 w-full text-sm px-2 py-1 rounded border border-slate-300" />
                </label>
                <label className="text-[11px] text-slate-500">
                  容器番号（開始）
                  <input type="number" value={editForm.rangeStart} readOnly
                    onChange={(e) => setEditForm({ ...editForm, rangeStart: e.target.value })}
                    className={`mt-0.5 w-full text-sm px-2 py-1 rounded border border-slate-300 bg-slate-100 text-slate-500`} />
                </label>
                <label className="text-[11px] text-slate-500">
                  容器番号（終了）
                  <input type="number" value={editForm.rangeEnd} readOnly
                    onChange={(e) => setEditForm({ ...editForm, rangeEnd: e.target.value })}
                    className={`mt-0.5 w-full text-sm px-2 py-1 rounded border border-slate-300 bg-slate-100 text-slate-500`} />
                </label>
              </div>
              <p className="text-[10px] text-slate-400">
                {size === "20k"
                  ? "※ 20kgは群番号から容器番号を自動計算します（50000＋(群番号−1)×50＋1）"
                  : "※ 50kgは群番号から容器番号を自動計算します（(群番号−1)×100＋1 〜 群番号×100）"}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button onClick={saveEdit} disabled={saveStatus === "saving"}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-50"
                  style={{ background: NAVY }}>
                  {saveStatus === "saving" ? "保存中…" : "保存"}
                </button>
                <button onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-500 bg-slate-100">
                  キャンセル
                </button>
                {saveStatus === "error" && <span className="text-[11px] text-red-600">保存に失敗しました（GAS環境でのみ保存できます）</span>}
              </div>
            </div>
          ) : (
            <>
              {sel.shipDate && (
                <div className="text-center mb-2">
                  <div className="text-[10px] text-slate-400">出荷希望日</div>
                  <div className="text-xl font-bold text-slate-900">{yard_formatShipDateDisplay(sel.shipDate)}</div>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div><div className="text-[10px] text-slate-400">容器番号</div><div className="text-xs font-medium text-slate-700 tabular-nums">{sel.rng && sel.rng !== "-99〜0" ? sel.rng : "—"}</div></div>
                <div><div className="text-[10px] text-slate-400">本数</div><div className="text-base font-bold text-slate-900 tabular-nums">{sel.cnt != null ? sel.cnt + " 本" : "—"}</div></div>
                <div><div className="text-[10px] text-slate-400">状態</div><div className="text-xs font-medium">{sel.orders && sel.orders.length > 0 ? "引当済" : sel.kind === "empty" ? "空き・予定" : "在庫"}</div>
                  {sel.check && (
                    <div className="text-[10px] font-semibold mt-0.5"
                      style={{ color: sel.check === "チェック前" ? "#64748b" : "#047857" }}>{sel.check}</div>
                  )}
                </div>
              </div>
              {saveStatus === "done" && <p className="text-[11px] text-emerald-600 mt-1.5">保存しました（スプレッドシートに反映済み）</p>}
            </>
          )}

          {!editing && orderLookupStatus === "loading" && (!sel.orders || sel.orders.length === 0) && (
            <p className="text-[11px] text-slate-400 mt-2">指図書PDFを検索中…</p>
          )}
          {!editing && orderLookupStatus && orderLookupStatus.indexOf("error") === 0 && (
            <p className="text-[11px] text-red-500 mt-2">検索エラー: {orderLookupStatus}</p>
          )}
          {/* ★ 12/16 落合さん（<38> GNo409 に 26-11245 と 26-70523）：同じ容器番号に別の注文の指図書が重なっている */}
          {!editing && sel.conflicts && sel.conflicts.length > 0 && (
            <div className="mt-2.5 rounded-md px-3 py-2 text-[12px]" style={{ background: "#fef2f2", color: "#b91c1c" }} data-yard-conflict="1">
              <div className="font-bold">⚠ 同じ容器番号に指図書が2つあります</div>
              {sel.conflicts.map((c, i) => (
                <div key={i} className="text-[11px] tabular-nums" style={{ marginTop: 2 }}>
                  {c.prefix}{c.a}{c.b > c.a ? "〜" + c.b : ""}（{c.本数}本）：{c.orders.map((o) => o.no + "（" + (/^\d{4}-\d{2}-\d{2}/.test(String(o.date || "")) ? Number(o.date.slice(5, 7)) + "/" + Number(o.date.slice(8, 10)) : (o.date || "?")) + (o.name ? "・" + o.name : "") + "）").join(" と ")}
                </div>
              ))}
              <div className="text-[10px]" style={{ color: "#7f1d1d", marginTop: 2 }}>二重の引当か、どちらかの指図書の番号ちがいです。神鋼機器に確かめてください</div>
            </div>
          )}
          {!editing && sel.orders && sel.orders.length > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200">
              <div className="text-[10px] text-slate-400 mb-1.5">
                出荷作業指図書
              </div>
              {/* ★ 指図書1枚を1行に（10/25 落合さん「みにくい」）。ボタンを横に並べて折り返すと、
                     どの「書き込む」がどの指図書のものか分からなくなっていた。
                     左に依頼No・日付・状態、右に「開く」「✎ 書き込む」。 */}
              <div className="rounded-md border border-slate-200 divide-y divide-slate-100 bg-white">
                {sel.orders.map((o, i) => (
                  <div key={i} data-order-row="1" className="flex items-center gap-2 px-2.5 py-1.5">
                    <span className="flex items-baseline flex-wrap min-w-0" style={{ columnGap: 6, rowGap: 2 }}>
                      {/* ★ 一律「26-」を付けていたが、マスタには 24- の区画もある。
                             年度は依頼Noに含めて返すようにしたのでそのまま出す。
                             日付も出す（古い月のPDFが出ているのか判断できるように）。 */}
                      <span className="text-sm font-semibold tabular-nums" style={{ color: NAVY }}>{o.no}{o.ban || ""}</span>
                      {o.date && <span className="text-[11px] text-slate-400 tabular-nums">{o.date}</span>}
                      {/* ★ 容器Noの重なりで当てたもの（src＝"番号"）にも以前は「番号」の印を付けていたが、
                             意味が伝わらないので出さない（10/25 落合さん）。区別はデータ（src）には残してある。 */}
                      {/* チェックの状態（◆容器種類別＝前／◆チェック完了＝済） */}
                      {o.check && (
                        <span className="px-1 rounded text-[10px] font-semibold"
                          style={o.check === "チェック前" ? { background: "#fef3c7", color: "#b45309" } : { background: "#dcfce7", color: "#047857" }}>
                          {o.check === "チェック前" ? "チェック前" : o.check === "チェック済" ? "✓済" : "一部済"}
                        </span>
                      )}
                    </span>
                    <span className="ml-auto flex items-center gap-1.5 shrink-0">
                      {o.url ? (
                        <a href={o.url} target="_blank" rel="noopener noreferrer"
                          onClick={(e) => openPdfQuick_(e, o.url, "指図書 " + o.no + (o.ban || "") + (o.check ? "　" + o.check : ""))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-white"
                          style={{ background: "#2563eb" }}>
                          <FileText size={12} />開く
                        </a>
                      ) : (
                        <span className="px-2 py-1 rounded-md text-xs text-slate-400 bg-slate-100">PDF未検出</span>
                      )}
                      {/* ★ チェック前は、書き込みアプリでその指図書をすぐ開けるようにする */}
                      {o.check === "チェック前" && o.fileId && (
                        <a href={penAppUrl_(o.fileId)} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-white"
                          style={{ background: "#c2410c" }}>
                          ✎ 書き込む
                        </a>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: "#dbe6f2", border: "1px solid #173a5e" }} />50k 在庫</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: "#d9ebe6", border: "1px solid #2f7d6b" }} />20k 在庫</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm border border-slate-300" style={{ background: "#f8fafc" }} />空き・予定</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: "#ffe4c7", border: "1px solid #ea7a17" }} />引当済</span>
        {size === "50k" && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full inline-flex items-center justify-center text-white"
              style={{ background: "#059669", fontSize: 8, lineHeight: 1 }}>✓</span>チェック済（白抜きは一部）
          </span>
        )}
        <span className="text-slate-400">ブロックをタップで明細</span>
      </div>
    
    </Card>
  );
}

/* ★ 12/2 基幹との突き合わせ（容器番号ごと）。毎朝の在庫照会CSV と アプリのロット（残りの番号）を比べる */
const RECON_CATS = [
  { key: "基幹だけ", label: "基幹だけ", note: "基幹は在庫。アプリはロット無し・出荷済など", color: "#b45309" },
  { key: "保留解除", label: "保留が解けた？", note: "基幹では引き当てできる。アプリは保留のまま", color: "#b91c1c" },
  { key: "アプリだけ", label: "アプリだけ", note: "アプリは在庫。基幹では在庫に無い", color: "#1d4ed8" },
  { key: "底黒", label: "底黒", note: "両方にあるが基幹では底黒（アプリのロットがちがうかも）", color: "#334155" },
  { key: "新しい", label: "新しい", note: "CSVの日以降に生産。まだ基幹に無くて当たり前", color: "#64748b" },
  { key: "あとで引当", label: "あとで引当", note: "CSVのあとに指図書が出た。次のCSVで消える", color: "#64748b" },
  { key: "入込場", label: "入込場", note: "入込場で出荷の準備中。基幹では引当済", color: "#0f766e" },
  { key: "保留", label: "保留", note: "品質不良などで保留。基幹でも引き当てできない", color: "#7c3aed" },
];
function StockRecon() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(() => memoData_("stockRecon"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [show, setShow] = useState({});
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("stockRecon", r); })
      .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); }).getStockRecon(!!force);
  };
  useEffect(() => { if (open && !busy && memoStale_("stockRecon", data)) load(false); }, [open]);
  const range = (x) => x.pre + x.a + (x.a === x.b ? "" : "〜" + x.b);
  const fmt = (n) => (n || 0).toLocaleString();
  return (
    <div data-stock-recon="1">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left flex items-baseline gap-2 mb-3" style={{ background: "none", border: "none", padding: 0 }}>
        <span className="text-sm font-bold shrink-0 tracking-wide" style={{ color: "#1e293b" }}>基幹との突き合わせ</span>
        <span className="text-xs text-slate-400 truncate">容器番号ごと（在庫照会CSV と アプリのロット）</span>
        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>{open ? "たたむ ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <Card className="p-3 space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] text-slate-500 truncate">{data ? (data.file || "") + "　" + (data.at || "") : busy ? "読み込み中…" : ""}</span>
            <button type="button" disabled={busy} onClick={() => load(true)} data-recon-reload="1"
              className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white shrink-0" style={{ marginLeft: "auto", color: NAVY }}>{busy ? "読み込み中…" : "読み直す"}</button>
          </div>
          {err && <p className="text-[11px] text-amber-700">{err}</p>}
          {data && data.error && <p className="text-[11px] text-amber-700">{errMsg_(data.error)}</p>}
          {data && (data.sizes || []).map((S) => (
            <div key={S.size} data-recon-size={S.size} className="rounded-md border border-slate-200 p-2">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-[13px] font-bold" style={{ color: NAVY }}>{S.size}</span>
                <span className="text-[11px] text-slate-500 tabular-nums">基幹 {fmt(S.基幹)}本・アプリ {fmt(S.アプリ)}本{S.引当 ? "（ほか引当 " + fmt(S.引当) + "本）" : ""}</span>
                <span className="text-[11px] font-semibold tabular-nums" style={{ color: "#15803d", marginLeft: "auto" }}>一致 {fmt(S.一致)}本</span>
              </div>
              {RECON_CATS.map((c) => {
                const n = S[c.key] || 0, list = (S.lists && S.lists[c.key]) || [], more = (S.lists && S.lists[c.key + "_more"]) || 0;
                const k = S.size + "|" + c.key, on = !!show[k];
                if (!n) return null;
                return (
                  <div key={c.key} className="border-t border-slate-100 mt-1.5" style={{ paddingTop: 4 }}>
                    <button type="button" onClick={() => setShow(Object.assign({}, show, { [k]: !on }))} data-recon-cat={k}
                      className="w-full text-left flex items-baseline gap-2" style={{ background: "none", border: "none", padding: 0 }}>
                      <span className="text-[12px] font-bold tabular-nums shrink-0" style={{ color: c.color }}>{c.label} {fmt(n)}本</span>
                      <span className="text-[10px] text-slate-500 truncate">{c.note}</span>
                      <span className="text-[11px] shrink-0" style={{ color: NAVY, marginLeft: "auto" }}>{on ? "▲" : "▼"}</span>
                    </button>
                    {on && (
                      <div className="mt-1" data-recon-list={k}>
                        {list.map((x, i) => (
                          <div key={i} className="text-[11px] tabular-nums flex gap-2" style={{ color: VIZ.ink }}>
                            <span className="font-semibold" style={{ minWidth: 128 }}>{range(x)}</span>
                            <span className="shrink-0" style={{ minWidth: 34 }}>{x.本数}本</span>
                            <span className="text-slate-500" style={{ overflowWrap: "anywhere" }}>
                              {c.key === "基幹だけ" ? [x.仕様, x.刻印月 && "刻印" + x.刻印月, "アプリ：" + x.アプリ].filter(Boolean).join("・")
                                : [x.保留, x.状態, x.置場, x.ロットID].filter(Boolean).join("・")}
                            </span>
                          </div>
                        ))}
                        {more > 0 && <p className="text-[10px] text-slate-400">ほか {more} か所</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          <Help label="この画面の見方">基幹は読むだけです。基幹の在庫は引当可能数（指図書が出た分は入らない）なので、アプリも生産ロットの「残りの番号」から引当（指図書が出て出荷日前）を除いて比べます。</Help>
        </Card>
      )}
    </div>
  );
}

/* ---------- 棚卸（12/4 落合さん：置場ごとに本数を数える・月末） ----------
   数えた本数を入れる → 差を見る → 「合わせる」で置場の本数を数えた本数に直す。
   ★ 数えたあとに置場の本数が動いた所（入庫・移動）は合わせない。数え直してもらう。 */
const stkMonths_ = () => {
  const d = new Date(), out = [];
  for (let i = 0; i < 3; i++) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0"));
  }
  return out;
};
const STK_FILTERS = [["all", "すべて"], ["todo", "まだ数えていない"], ["diff", "差がある"]];
function StockTake({ onRefresh }) {
  const months = stkMonths_();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(months[0]);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [who, setWho] = useState(workerLoad_());
  const [inp, setInp] = useState({});
  const [filter, setFilter] = useState("all");
  const run = (call, after) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    call(google.script.run
      .withSuccessHandler((r) => { setBusy(false); setData(r); if (after) after(r); })
      .withFailureHandler((e) => { setBusy(false); setErr(errMsg_(e)); }));
  };
  useEffect(() => { if (open) run((g) => g.getStocktake(month)); }, [open, month]);
  const staff = (data && data.staff) || [];
  const known = staff.indexOf(who) >= 0;
  const needWho = () => { if (known) return false; window.alert("「記録する人」で名前を選んでください"); return true; };
  const save = (no, size) => {
    const k = no + "|" + size, v = String(inp[k] || "").trim();
    if (!v || needWho()) return;
    run((g) => g.saveStocktakeCount({ month, no, size, qty: v, name: who }), () => setInp((o) => Object.assign({}, o, { [k]: "" })));
  };
  const apply = (p, x) => {
    if (needWho()) return;
    if (!window.confirm(p.no + " " + p.name + " の " + x.size + " を、アプリ " + x.app + "本 → 数えた " + x.counted + "本 に直しますか？")) return;
    run((g) => g.applyStocktake({ month, no: p.no, size: x.size, name: who }), () => onRefresh && onRefresh());
  };
  const applyAll = () => {
    if (needWho()) return;
    if (!window.confirm("差のある " + data.open + " か所を、全部 数えた本数に直しますか？")) return;
    run((g) => g.applyStocktake({ month, all: true, name: who }), (r) => {
      if (onRefresh) onRefresh();
      if (r && r.skipped && r.skipped.length) window.alert("合わせられなかった所：\n" + r.skipped.join("\n"));
    });
  };
  const fmt = (n) => (n || 0).toLocaleString();
  const sign = vizSigned_;   // ★ 12/16 増減は ＋／−／±0 にそろえる
  const shown = (x) => filter === "all" || (filter === "todo" ? x.counted == null : x.counted != null && x.diff !== 0);
  const places = ((data && data.places) || []).map((p) => Object.assign({}, p, { sizes: p.sizes.filter(shown) })).filter((p) => p.sizes.length);
  return (
    <div data-stocktake="1">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left flex items-baseline gap-2 mb-3" style={{ background: "none", border: "none", padding: 0 }}>
        <span className="text-sm font-bold shrink-0 tracking-wide" style={{ color: "#1e293b" }}>棚卸</span>
        <span className="text-xs text-slate-400 truncate">月末に置場ごとの本数を数える</span>
        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>{open ? "たたむ ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <Card className="p-3 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <select value={month} onChange={(e) => setMonth(e.target.value)} data-stk-month="1"
              className="text-sm px-2 py-1 rounded-md border border-slate-300 bg-white">
              {months.map((m) => <option key={m} value={m}>{m.replace("-", "年") + "月"}</option>)}
            </select>
            <span className="text-xs font-semibold" style={{ color: NAVY }}>記録する人</span>
            <select value={known ? who : ""} onChange={(e) => { setWho(e.target.value); workerSave_(e.target.value); }} data-stk-who="1"
              className="text-sm px-2 py-1 rounded-md border bg-white"
              style={{ minWidth: 120, borderColor: known ? "#cbd5e1" : "#f59e0b", borderWidth: known ? 1 : 2 }}>
              <option value="">— 名前を選ぶ —</option>
              {staff.map((nm) => <option key={nm} value={nm}>{nm}</option>)}
            </select>
          </div>
          {err && <p className="text-[11px] text-amber-700" data-stk-err="1">{err}</p>}
          {data && data.error && <p className="text-[11px] text-amber-700">{errMsg_(data.error)}</p>}
          {busy && !data && <p className="text-[11px] text-slate-500">読み込み中…</p>}
          {data && !data.error && (
            <div className="flex items-center gap-2 flex-wrap" data-stk-summary="1">
              <span className="text-[12px] tabular-nums" style={{ color: VIZ.ink }}>数えた {data.done}/{data.total} か所・差あり {data.diff}</span>
              {data.open > 0 && (
                <button type="button" disabled={busy} onClick={applyAll} data-stk-applyall="1"
                  className="text-[11px] px-2 py-1 rounded-md font-semibold text-white" style={{ background: NAVY, marginLeft: "auto", opacity: busy ? 0.5 : 1 }}>差を全部合わせる（{data.open}）</button>
              )}
            </div>
          )}
          {data && !data.error && (
            <div className="flex items-center gap-1 flex-wrap">
              {STK_FILTERS.map(([k, lab]) => (
                <button key={k} type="button" onClick={() => setFilter(k)} data-stk-filter={k}
                  className="text-[11px] px-2 py-0.5 rounded-md border"
                  style={{ borderColor: filter === k ? NAVY : "#cbd5e1", background: filter === k ? NAVY : "#fff", color: filter === k ? "#fff" : "#475569" }}>{lab}</button>
              ))}
            </div>
          )}
          {places.map((p) => (
            <div key={p.no} data-stk-place={p.no} className="rounded-md border border-slate-200 p-2">
              <div className="text-[13px] font-bold" style={{ color: NAVY }}>{p.no} {p.name}</div>
              {p.sizes.map((x) => {
                const k = p.no + "|" + x.size, has = x.counted != null;
                return (
                  <div key={x.size} data-stk-row={k} className="flex items-center gap-2 flex-wrap" style={{ marginTop: 6 }}>
                    <span className="text-[12px] font-semibold" style={{ minWidth: 34, color: VIZ.ink }}>{x.size}</span>
                    <span className="text-[11px] text-slate-500 tabular-nums" style={{ minWidth: 72 }}>アプリ {fmt(x.app)}本</span>
                    {has && <span className="text-[11px] tabular-nums" style={{ color: VIZ.ink }}>数えた {fmt(x.counted)}本</span>}
                    {has && (x.applied
                      ? <span className="text-[10px] px-1 rounded" style={{ background: "#dcfce7", color: "#15803d" }} data-stk-applied="1">合わせた{x.diff ? "（" + sign(x.diff) + "）" : ""}</span>
                      : x.diff === 0
                        ? <span className="text-[10px] px-1 rounded" style={{ background: "#dcfce7", color: "#15803d" }}>合っている</span>
                        : <span className="text-[10px] px-1 rounded font-semibold" style={{ background: "#fef3c7", color: "#b45309" }} data-stk-diff="1">差 {sign(x.diff)}</span>)}
                    <span style={{ marginLeft: "auto" }} className="flex items-center gap-1">
                      <input value={inp[k] || ""} onChange={(e) => setInp(Object.assign({}, inp, { [k]: e.target.value }))} data-stk-input={k}
                        inputMode="numeric" placeholder={has ? "数え直す" : "数えた本数"}
                        className="text-sm px-2 py-1 rounded-md border border-slate-300 tabular-nums" style={{ width: 84 }} />
                      <button type="button" disabled={busy || !String(inp[k] || "").trim()} onClick={() => save(p.no, x.size)} data-stk-save={k}
                        className="text-[11px] px-2 py-1 rounded-md font-semibold text-white" style={{ background: NAVY, opacity: busy || !String(inp[k] || "").trim() ? 0.5 : 1 }}>入れる</button>
                      {has && !x.applied && x.diff !== 0 && !x.moved && (
                        <button type="button" disabled={busy} onClick={() => apply(p, x)} data-stk-apply={k}
                          className="text-[11px] px-2 py-1 rounded-md border font-semibold bg-white" style={{ borderColor: "#b45309", color: "#b45309" }}>合わせる</button>
                      )}
                    </span>
                    {has && x.moved && <p className="text-[10px] text-amber-700 w-full" data-stk-moved="1">数えたあとに本数が動きました（{fmt(x.appAt)} → {fmt(x.app)}本）。数え直してください</p>}
                    {has && <p className="text-[10px] text-slate-400 w-full">{x.by} {x.at}</p>}
                  </div>
                );
              })}
            </div>
          ))}
          {data && !data.error && places.length === 0 && <p className="text-[11px] text-slate-500">ここに出す置場はありません</p>}
          <Help label="この画面の見方">「合わせる」と、置場の本数（置場容量シート）を数えた本数に直して、作業記録に「棚卸」として残します。ロットの「残りの番号」は変わりません。</Help>
        </Card>
      )}
    </div>
  );
}

function YardTab({ inventory, invTotal, byYear, oldest, yardLive, onRefresh, bySize }) {
  /* ★ byYearが空配列だったり count が未定義だったりすると Math.max が
       -Infinity / NaN になり、下の棒グラフの width が NaN% になる。 */
  const maxYear = Math.max(1, ...byYear.map((y) => y.count || 0));
  return (
    <div className="space-y-6">
      <Collapsible title="構内レイアウト" note="入込場マップ（実配置）"
        closedNote={"50k・20k 入込場"}>
        <YardMap yardLive={yardLive} onRefresh={onRefresh} />
      </Collapsible>
      <Collapsible title="サイズ別 在庫本数" note="在庫照会"
        closedNote={"合計 " + (invTotal == null ? "—" : invTotal.toLocaleString()) + " 本"}>
        {/* ★ 在庫照会CSVの「分類」列から出した9分類の内訳。
               2K/5K/8K/10K/20K(三部軽量)/20K(直付)/30K/50K(軽量型)/50K(S)。
               取れないときだけ 50kg/20kg の2つに落とす。 */}
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {(bySize && bySize.length > 0 ? bySize : inventory).map((s, i) => (
            <Card key={s.size || s.label || i} className="p-3">
              <div className="text-[11px] text-slate-500 mb-0.5 truncate">{s.label}</div>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold tabular-nums text-slate-900">
                  {(() => { const v = s.count != null ? s.count : s.total; return v == null ? "—" : v.toLocaleString(); })()}
                </span>
                <span className="text-[10px] text-slate-400">本{s.approx ? "※" : ""}</span>
              </div>
            </Card>
          ))}
          <Card className="p-3" style={{ background: NAVY }}>
            <div className="text-[11px] text-slate-300 mb-0.5">合計</div>
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-bold tabular-nums text-white">{invTotal == null ? "—" : invTotal.toLocaleString()}</span>
              <span className="text-[10px] text-slate-400">本</span>
            </div>
          </Card>
        </div>
      </Collapsible>

      <StockRecon />

      <StockTake onRefresh={onRefresh} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <Collapsible title="製造年の内訳" note="全在庫"
          closedNote={byYear.length + " 年分"}>
          <Card className="p-4 space-y-3">
            {byYear.map((y, i) => (
              <div key={i}>
                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-sm text-slate-700">{y.year}</span>
                  <span className="text-sm font-bold tabular-nums text-slate-900">{y.count.toLocaleString()} 本</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(y.count / maxYear) * 100}%`, background: NAVY_SOFT }} />
                </div>
              </div>
            ))}
            {oldest && <p className="text-[11px] text-slate-400 pt-1">最古の刻印月：{oldest}（古いロットの滞留チェック用）</p>}
          </Card>
        </Collapsible>
      </div>

    </div>
  );
}

/* ---------- ルート ---------- */
/* ------------------------------------------------------------------ */
/*  実績・推移タブ                                                     */
/*  グラフは外部ライブラリが使えない（GASは外部CDN不可）ので            */
/*  インラインSVGを手書きしている。                                     */
/*  配色は検証済みのカテゴリ配色スロット1・2（青・橙）。                */
/*  CVD（色覚特性）分離 ΔE 24.7 で、色が見分けにくい人でも区別できる。  */
/* ------------------------------------------------------------------ */

const VIZ = {
  s1: "#2a78d6",      // 系列1：50kg
  s2: "#eb6834",      // 系列2：20kg / 出荷
  s3: "#7c3aed",      // 系列3：受注
  /* ★ 3色は scripts/validate_palette.js で検証済み。
       色覚特性がある場合でも隣り合う色の差はΔE 24.7以上、
       通常の見え方では33.6。色だけに頼らず凡例と直接ラベルも併用する。 */
  grid: "#e2e8f0",    // 目盛り線（面色から1段だけ違う色。実線のヘアライン）
  ink: "#0f172a",     // 本文
  ink2: "#475569",    // 補助
  muted: "#94a3b8",   // 目盛りラベル
  divider: "#cbd5e1", // 月の区切り線（目盛り線より1段はっきりさせる）
  surface: "#ffffff", // 面色（マーカーのリングに使う）
};

// 目盛りを切りのいい数字にする（0 / 500 / 1,000 のように）
function vizNiceTicks(maxValue, wantCount) {
  if (!maxValue || maxValue <= 0) return { max: 1, ticks: [0, 1] };
  const raw = maxValue / wantCount;
  const mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const max = Math.ceil(maxValue / step) * step;
  const ticks = [];
  for (let v = 0; v <= max + step / 2; v += step) ticks.push(Math.round(v));
  return { max, ticks };
}

const vizComma = (n) => (n == null ? "—" : Number(n).toLocaleString("ja-JP"));

/* 日付・年月の表示。
   ★ サーバ側で 'yyyy-MM-dd' / 'yyyy-MM' の文字列に整えて渡しているが、
     スプレッドシートが日付として保存してしまう性質があるので、万一
     "Sun Aug 17 2026 00:00:00 GMT+0900 (日本標準時)" のような値が来ても
     画面にそのまま出さないよう、ここでも受け止める。 */
const VIZ_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function vizDateParts(v) {
  const s = String(v == null ? "" : v);
  const m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
  if (m) return { y: Number(m[1]), m: Number(m[2]), d: m[3] ? Number(m[3]) : null };
  // "Mon Aug 17 2026 00:00:00 GMT+0900 (日本標準時)" 形式。
  // ★ ここで new Date() を通さないこと。文字列は日本時間の0時なので、
  //   端末のタイムゾーンがずれていると前日になってしまう。文字から直接読む。
  const m2 = s.match(/^\w{3}\s+(\w{3})\s+(\d{1,2})\s+(\d{4})/);
  if (m2) {
    const mi = VIZ_MON.indexOf(m2[1]);
    if (mi >= 0) return { y: Number(m2[3]), m: mi + 1, d: Number(m2[2]) };
  }
  return null;
}
const vizShortDate = (v) => { const p = vizDateParts(v); return p && p.d ? p.m + "/" + p.d : String(v == null ? "" : v); };
const vizMonthLabel = (v) => { const p = vizDateParts(v); return p ? p.m + "月" : String(v == null ? "" : v); };
// 'yyyy-MM-dd' → '9/13'
const vizArmDayLabel = (v) => {
  const m = String(v == null ? "" : v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Number(m[2]) + "/" + Number(m[3]) : String(v == null ? "" : v);
};
const vizYearMonth = (v) => { const p = vizDateParts(v); return p ? p.y + "-" + (p.m < 10 ? "0" + p.m : p.m) : String(v == null ? "" : v); };

/* 日の並びから「月が変わる位置」を拾う。
   在庫推移は日ごとの点を全期間ぶん並べるので、どこで月が替わったのかが
   わからないと読めない。区切り線と月の見出しを入れるための下ごしらえ。
   返す i は「新しい月の最初の点」の位置。区切り線はその1つ前との中間に引く。 */
function vizMonthBounds(days, dateKey) {
  const out = [];
  let prev = null;
  days.forEach((d, i) => {
    const p = vizDateParts(d[dateKey]);
    if (!p) return;
    const ym = p.y + "-" + p.m;
    if (prev !== null && ym !== prev) out.push({ i: i, label: p.m + "月" });
    prev = ym;
  });
  return out;
}

/* SVGの文字幅のおおよその見積り。ラベルが重なるかどうかの判定に使う。
   （SVGには折り返しも自動回避も無いので、重なりは自分で防ぐしかない） */
function vizTextW(str, fontSize) {
  let w = 0;
  for (const ch of String(str)) w += (ch.charCodeAt(0) > 0x2e80 ? 1.0 : 0.56) * fontSize;
  return w;
}

/* x軸に置くラベルを決める（純関数）。
   「最初の日付 → 月の見出し → 最後の日付」の順に置いていき、
   SVGは文字が重なっても勝手に避けてくれないので、置く前に幅を見て
   ぶつかるものは落とす。優先順位は 最初の日付 > 月の見出し > 最後の日付。
   （最後の日付はカードの見出しにも出ているので、落ちても情報は失われない）
   ★ グラフ本体から切り出してあるのは、日数が増えたときに
     ラベルが重ならないかを、描画せずに数だけで検証できるようにするため。 */
function vizXAxisItems(days, bounds, dateKey, xAt, padL, plotW, fontSize) {
  const FS = fontSize, GAP = 4;
  const items = [];
  if (!days || days.length === 0) return items;

  const startTxt = vizShortDate(days[0][dateKey]);
  items.push({ x: padL, anchor: "start", text: startTxt,
               l: padL, r: padL + vizTextW(startTxt, FS) });

  bounds.forEach((b) => {
    const bx = xAt(b.i - 0.5) + 2;
    const w = vizTextW(b.label, FS);
    if (bx + w > padL + plotW) return;                       // 右端からはみ出す
    if (items.some((it) => bx < it.r + GAP && bx + w + GAP > it.l)) return;
    items.push({ x: bx, anchor: "start", text: b.label,
                 l: bx, r: bx + w, month: true });
  });

  if (days.length > 1) {
    const endTxt = vizShortDate(days[days.length - 1][dateKey]);
    const w = vizTextW(endTxt, FS);
    const r = padL + plotW, l = r - w;
    if (!items.some((it) => l < it.r + GAP && r + GAP > it.l)) {
      items.push({ x: r, anchor: "end", text: endTxt, l: l, r: r });
    }
  }
  return items;
}


// 上だけ角を丸めた棒（下端は台に接するので角張らせる）
function vizTopRoundedPath(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h);
  return "M" + x + "," + (y + h) +
    " L" + x + "," + (y + rr) +
    " Q" + x + "," + y + " " + (x + rr) + "," + y +
    " L" + (x + w - rr) + "," + y +
    " Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + rr) +
    " L" + (x + w) + "," + (y + h) + " Z";
}

/* ---------- 在庫推移：小グラフを2段に並べる ---------- */
/* ★ 最初は50kgと20kgを1つのグラフに重ねて、縦軸を0から描いていた。
     しかし実データに近い値（50kg 約7,000・20kg 約4,000で日々の変動は±200程度）で
     描いてみたら、線がほぼ平らになって「増えているのか減っているのか」が
     まったく読めなかった。
     水準が大きく違う2つの指標を1つの縦軸に載せると、どちらの変動も潰れる。
     （第2軸を足すのは禁じ手。読み手が誤解する）
     → サイズごとに小さなグラフを分け、それぞれの値の範囲に合わせて縦軸を取る。
       縦軸が0から始まらないので、その旨を明記する。 */
function InventoryTrendMini({ label, color, dataKey, days: real, bounds, pick, setPick, showX, fromZero, fc }) {
  const W = 340, H = 96;
  const padL = 40, padR = 48, padT = 8, padB = showX ? 18 : 6;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  /* ★ 12/18 落合さん「在庫推移のグラフに月末にまでの予測線入れて」：fc（予測の日）を実績のうしろに並べ、点線で描く */
  const fcs = fc || [];
  const days = fcs.length ? real.concat(fcs) : real;
  const nReal = real.length;

  const vals = days.map((d) => d[dataKey]);
  const lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  // 変動が読めるように、データの範囲に少し余白を足した範囲を使う
  const span = Math.max(hi - lo, 1);
  const pad = span * 0.35;
  // fromZero：0から（受注残のように「どれだけ積み上がったか」を見せたいとき）
  const yMin = fromZero ? 0 : Math.max(0, lo - pad), yMax = fromZero ? vizNiceTicks(Math.max(hi, 1), 3).max : hi + pad;
  const mid = Math.round((yMin + yMax) / 2);
  const axisVals = [yMax, mid, yMin];

  // i は小数でもよい（月の区切り線を点と点の中間に置くため）
  const xAt = (i) => padL + (days.length <= 1 ? plotW / 2 : (plotW * i) / (days.length - 1));
  const yAt = (v) => padT + plotH - (plotH * (v - yMin)) / (yMax - yMin);
  const lastI = nReal - 1, endI = days.length - 1;
  const sel = pick != null && days[pick] ? days[pick] : null;

  return (
    <svg viewBox={"0 0 " + W + " " + H} style={{ width: "100%", height: "auto", display: "block" }}>
      {axisVals.map((v, i) => (
        <g key={"t" + i}>
          <line x1={padL} y1={yAt(v)} x2={padL + plotW} y2={yAt(v)} stroke={VIZ.grid} strokeWidth="1" />
          <text x={padL - 6} y={yAt(v) + 3} textAnchor="end" fontSize="7.5" fill={VIZ.muted}
            style={{ fontVariantNumeric: "tabular-nums" }}>{vizComma(Math.round(v))}</text>
        </g>
      ))}
      {/* 月の区切り線。値の目盛り線より1段はっきりした色にして、
          「これは目盛りではなく月の境目」だとわかるようにする。
          位置は月末の点と月初の点のちょうど中間（境目は観測点の間にある）。 */}
      {bounds.map((b) => (
        <line key={"mb" + b.i} x1={xAt(b.i - 0.5)} y1={padT} x2={xAt(b.i - 0.5)} y2={padT + plotH}
          stroke={VIZ.divider} strokeWidth="1" />
      ))}

      {/* サイズ名はグラフの中に置く。1系列なので凡例の箱は不要 */}
      <text x={padL + 3} y={padT + 8} fontSize="9" fontWeight="700" fill={VIZ.ink2}>{label}</text>

      {sel && <line x1={xAt(pick)} y1={padT} x2={xAt(pick)} y2={padT + plotH} stroke={VIZ.muted} strokeWidth="1" />}

      <polyline points={real.map((dd, i) => xAt(i) + "," + yAt(dd[dataKey])).join(" ")}
        fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {fcs.length > 0 && (
        <g data-trend-fc={dataKey}>
          <polyline points={days.slice(lastI).map((dd, k) => xAt(lastI + k) + "," + yAt(dd[dataKey])).join(" ")}
            fill="none" stroke={color} strokeWidth="2" strokeDasharray="4 3" strokeLinejoin="round" strokeLinecap="round" opacity="0.75" />
          <circle cx={xAt(endI)} cy={yAt(days[endI][dataKey])} r="3" fill={VIZ.surface} stroke={color} strokeWidth="2" />
          <VizNum x={xAt(endI) + 6} y={yAt(days[endI][dataKey]) + 3} anchor="start"
            text={vizComma(days[endI][dataKey])} fill={VIZ.muted} size={9} />
        </g>
      )}
      <circle cx={xAt(lastI)} cy={yAt(days[lastI][dataKey])} r="4"
        fill={color} stroke={VIZ.surface} strokeWidth="2" />
      {fcs.length === 0 && <VizNum x={xAt(lastI) + 8} y={yAt(days[lastI][dataKey]) + 3} anchor="start"
        text={vizComma(days[lastI][dataKey])} fill={VIZ.ink2} size={10} />}
      {sel && <circle cx={xAt(pick)} cy={yAt(sel[dataKey])} r="3.5"
        fill={color} stroke={VIZ.surface} strokeWidth="2" />}

      {showX && (
        <g>
          {vizXAxisItems(days, bounds, "日付", xAt, padL, plotW, 7.5).map((it, k) => (
            <text key={"x" + k} x={it.x} y={H - 4} textAnchor={it.anchor} fontSize="7.5"
              fontWeight={it.month ? "700" : "400"}
              fill={it.month ? VIZ.ink2 : VIZ.muted}>{it.text}</text>
          ))}
        </g>
      )}

      {/* ★ 当たり判定は最後（＝一番手前）に置く。理由は月次グラフ側のコメント参照。
            縦はグラフの高さいっぱいに取り、指で押しやすくしてある。 */}
      {days.map((dd, i) => {
        const half = days.length <= 1 ? plotW / 2 : plotW / (days.length - 1) / 2;
        return (
          <rect key={"hit" + i} x={xAt(i) - half} y={0} width={half * 2} height={H}
            fill="transparent" onClick={() => setPick(pick === i ? null : i)} style={{ cursor: "pointer" }} />
        );
      })}
    </svg>
  );
}

/* 増減を ＋120／−50／±0 で（12/16 落合さん「在庫推移の表示プラスマイナスにして」「基本増減はプラスマイナス表示に固定して」）。
   ★ 増減を出すところは全部これを使う（▲▼・「-120」・「0」は使わない） */
function vizSigned_(n) {
  const v = Math.round(Number(n) || 0);
  return v > 0 ? "+" + vizComma(v) : v < 0 ? "−" + vizComma(-v) : "±0";
}

/* ★ 12/18 落合さん「在庫推移のグラフに月末にまでの予測線入れて」：在庫の見通し（getInventoryForecast）を1回だけ取る（30分覚える） */
function useInvForecast_() {
  const [fc, setFc] = useState(() => memoData_("invForecast"));
  useEffect(() => {
    const m = memoGet_("invForecast");
    if (fc && m && Date.now() - m.t < 30 * 60 * 1000) return;
    if (typeof google === "undefined" || !google.script || !google.script.run) return;
    const run = google.script.run.withSuccessHandler((r) => { if (r && !r.error) { setFc(r); memoSet_("invForecast", r); } }).withFailureHandler(() => {});
    if (run && typeof run.getInventoryForecast === "function") run.getInventoryForecast(false);
  }, []);
  return fc;
}
/* 予測の日（純関数）。days：実績（古い順）、fc：getInventoryForecast の答え、valKey：見通しのどの数を使うか（基幹は「出荷可能」、置場は「在庫」）、
   keys：出す列（「合計」は 50kg＋20kg）。見通しの増え減りを最後の実績に足す。最後の実績の次の日から月末まで */
function vizFcDays_(days, fc, valKey, keys) {
  if (!days || !days.length || !fc || !fc.sizes || !fc.sizes.length) return [];
  const last = days[days.length - 1];
  const by = {};
  fc.sizes.forEach((s) => { const m = {}; (s.rows || []).forEach((r) => { m[r.日付] = r[valKey]; }); by[s.size] = m; });
  if (!by["50kg"] || !by["20kg"]) return [];
  const val = (d, k) => (k === "合計" ? (by["50kg"][d] != null && by["20kg"][d] != null ? by["50kg"][d] + by["20kg"][d] : null) : by[k] ? by[k][d] : null);
  const ds = Object.keys(by["50kg"]).sort();
  const refDay = val(last.日付, "50kg") != null ? last.日付 : ds[0];
  const out = [];
  ds.forEach((d) => {
    if (d <= last.日付 || (fc.until && d > fc.until)) return;
    const row = { 日付: d };
    let ok = true;
    keys.forEach((k) => { const v = val(d, k), r = val(refDay, k); if (v == null || r == null || last[k] == null) ok = false; else row[k] = Math.round(last[k] + v - r); });
    if (ok) out.push(row);
  });
  return out;
}

function InventoryTrendChart({ days, forecast }) {
  const [pick, setPick] = useState(null);
  // ★ 12/18 月末までの予測（在庫の見通しから）。実績のうしろに点線で
  const fetched = useInvForecast_();
  const fc = forecast && forecast.days && forecast.days.length ? forecast.days : vizFcDays_(days, fetched, "出荷可能", ["50kg", "20kg"]);
  const all = fc.length ? days.concat(fc) : days;
  const sel = pick != null && all[pick] ? all[pick] : null;
  const isFc = pick != null && pick >= days.length;
  const prev = pick != null && pick > 0 ? all[pick - 1] : null;
  const diff = (k) => (prev ? "（" + vizSigned_(sel[k] - prev[k]) + "）" : "");
  // 区切り位置は親で1回だけ求めて両方のグラフに渡す（上下でずれないように）
  const bounds = vizMonthBounds(all, "日付");
  const end = fc.length ? fc[fc.length - 1] : null;
  return (
    <div>
      <div style={{ fontSize: 10, color: VIZ.muted, marginBottom: 2, textAlign: "right" }} data-trend-readout="1">
        {sel
          ? vizShortDate(sel.日付) + (isFc ? "（予測）" : "") + "：50kg " + vizComma(sel["50kg"]) + diff("50kg") + " / 20kg " + vizComma(sel["20kg"]) + diff("20kg")
          : end ? "月末（" + vizShortDate(end.日付) + "）の予測：50kg " + vizComma(end["50kg"]) + " / 20kg " + vizComma(end["20kg"]) : "グラフをタップすると値が出ます"}
      </div>
      <InventoryTrendMini label="50kg" color={VIZ.s1} dataKey="50kg" days={days} fc={fc} bounds={bounds}
        pick={pick} setPick={setPick} showX={false} />
      <InventoryTrendMini label="20kg" color={VIZ.s2} dataKey="20kg" days={days} fc={fc} bounds={bounds}
        pick={pick} setPick={setPick} showX={true} />
      <div style={{ fontSize: 9, color: VIZ.muted, marginTop: 2 }}>
        ※ 縦の線は月の区切り。日々の変動が読めるように、縦軸は0から始めていません
        {fc.length > 0 && "。点線は月末までの予測（在庫の見通しの「出荷可能」の増え減りを、最後の実績に足したもの。配車表の出荷・日程計画の生産・引当済から）"}
      </div>
    </div>
  );
}

/* ---------- 月次出荷実績：棒グラフ（1系列なので凡例は不要） ---------- */
function MonthlyShipChart({ months }) {
  // ★ 数字の大きさは「在庫・出荷・受注」に合わせてある（同じ画面に並ぶため）
  const W = 340, H = 176;
  const padL = 44, padR = 8, padT = 20, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const asc = [...months].reverse();     // 古い順に左から並べる
  const maxVal = Math.max(1, ...asc.map((m) => m.本数));
  const { max, ticks } = vizNiceTicks(maxVal, 4);
  const band = plotW / asc.length;
  const barW = Math.min(24, band - 8);   // 24px上限。枠いっぱいにはしない
  const yAt = (v) => padT + plotH - (plotH * v) / max;

  return (
    <svg viewBox={"0 0 " + W + " " + H} style={{ width: "100%", height: "auto", display: "block" }}>
      {ticks.map((t, i) => (
        <g key={"t" + i}>
          <line x1={padL} y1={yAt(t)} x2={padL + plotW} y2={yAt(t)} stroke={VIZ.grid} strokeWidth="1" />
          <text x={padL - 6} y={yAt(t) + 3} textAnchor="end" fontSize="9" fill={VIZ.muted}
            style={{ fontVariantNumeric: "tabular-nums" }}>{vizComma(t)}</text>
        </g>
      ))}
      {asc.map((m, i) => {
        const cx = padL + band * i + band / 2;
        const y = yAt(m.本数);
        const h = padT + plotH - y;
        return (
          <g key={m.年月}>
            <path d={vizTopRoundedPath(cx - barW / 2, y, barW, Math.max(h, 1), 4)} fill={VIZ.s1} />
            {/* 月数が少ないので上端に値を出せる。入らない場合は表で読む */}
            <VizNum x={cx} y={y - 5} text={vizComma(m.本数)} fill={VIZ.ink2} anchor="middle" size={10} />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill={VIZ.muted}>{vizMonthLabel(m.年月)}</text>
          </g>
        );
      })}
    </svg>
  );
}


/* グラフの上に置く数字。
   ★ 縁取り（paint-order:stroke）だけでは線を隠しきれない。縁取りは字の形に
     沿うので、字と字のすき間を通った線がそのまま見えてしまう。実際、
     在庫の折れ線が「7,435」の真ん中を横切って読めなくなっていた。
     面色の下敷きを1枚敷いてから字を置く。 */
function VizNum({ x, y, text, fill, anchor, size }) {
  const fs = size || 10;
  const w = vizTextW(text, fs) + 5;
  const rx = anchor === "end" ? x - w + 2 : anchor === "start" ? x - 2 : x - w / 2;
  return (
    <g>
      <rect x={rx} y={y - fs + 1} width={w} height={fs + 3} rx="2"
        fill={VIZ.surface} opacity="0.9" />
      <text x={x} y={y} textAnchor={anchor || "middle"} fontSize={fs} fontWeight="700"
        fill={fill} style={{ fontVariantNumeric: "tabular-nums" }}>{text}</text>
    </g>
  );
}

/* ---------- 在庫・出荷・受注を1つのグラフに（月次） ---------- */
/* ★ なぜ「月」なのか、なぜ1つの縦軸でよいのか
     出荷は約15,000本/月、在庫は総本数で1万本弱。月単位なら同じ桁なので
     1つの縦軸に3つとも載せて素直に読める。
     （日単位にすると出荷は1営業日あたり数百本になり、在庫の1万本と
       10倍以上離れて、出荷の棒が軸の底に貼りついてしまう。）
     第2縦軸は使わない。線が交差した位置に意味があるように見えてしまうが、
     実際は軸の取り方でどこでも交差させられるので、読み手が必ず誤解する。

   ★ 描き分け
     出荷・受注 … その月に積み上がった量（フロー）なので棒
     在庫       … その時点の残高（ストック）なので折れ線と点
     単位はどれも「本」なので同じ縦軸でよい。 */
function MonthlyCombinedChart({ months, hasOrders, hasPlan, partialMonth }) {
  const [pick, setPick] = useState(null);
  const W = 340, H = 196;
  // ★ 数字を大きくしたぶん、上下と左の余白も広げる（文字が切れないように）
  const padL = 44, padR = 10, padT = 28, padB = 36;   // padT は棒の上の数字ぶん広げてある
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const vals = [];
  months.forEach((m) => {
    // 予定は実績の上に積むので、軸の最大値は積んだ高さで決める
    if (m.出荷 != null) vals.push(m.出荷 + (m.出荷予定 || 0));
    if (m.在庫 != null) vals.push(m.在庫);
    if (m.受注 != null) vals.push(m.受注);
  });
  const { max, ticks } = vizNiceTicks(Math.max(1, ...vals), 4);
  const band = plotW / Math.max(months.length, 1);
  const yAt = (v) => padT + plotH - (plotH * v) / max;
  const cxAt = (i) => padL + band * i + band / 2;

  // 棒は2本（出荷・受注）を並べる。受注がまだ無い月は出荷だけ中央に置く。
  const nBars = hasOrders ? 2 : 1;
  const barW = Math.min(16, Math.max(4, (band - 10) / nBars - 2));
  const barX = (i, k) => cxAt(i) - (nBars * barW + (nBars - 1) * 2) / 2 + k * (barW + 2);

  const invPts = months.map((m, i) => (m.在庫 == null ? null : [cxAt(i), yAt(m.在庫)]))
    .filter((p) => p !== null);
  const sel = pick != null && months[pick] ? months[pick] : null;

  return (
    <div>
      {/* 凡例。3系列あるので必ず出す（色だけに頼らない） */}
      <div className="flex items-center gap-3 mb-1 text-[10px]" style={{ color: VIZ.ink2 }}>
        <span className="flex items-center gap-1">
          <span style={{ width: 9, height: 9, borderRadius: 2, background: VIZ.s2, display: "inline-block" }} />出荷
        </span>
        {hasPlan && (
          <span className="flex items-center gap-1">
            <span style={{ width: 9, height: 9, borderRadius: 2, background: VIZ.s2,
              opacity: 0.35, display: "inline-block" }} />出荷予定
          </span>
        )}
        {hasOrders && (
          <span className="flex items-center gap-1">
            <span style={{ width: 9, height: 9, borderRadius: 2, background: VIZ.s3, display: "inline-block" }} />受注
          </span>
        )}
        <span className="flex items-center gap-1">
          <span style={{ width: 12, height: 2, background: VIZ.s1, display: "inline-block" }} />月末在庫
        </span>
      </div>

      <div className="text-[10px] mb-1 text-right" style={{ color: VIZ.muted }}>
        {sel
          ? vizYearMonth(sel.年月) + "：出荷 " + vizComma(sel.出荷) +
            (sel.出荷予定 ? "（予定 +" + vizComma(sel.出荷予定) + "）" : "") +
            (hasOrders ? " / 受注 " + vizComma(sel.受注) : "") +
            " / 在庫 " + vizComma(sel.在庫)
          : "月をタップすると数字が出ます"}
      </div>

      <svg viewBox={"0 0 " + W + " " + H} style={{ width: "100%", height: "auto", display: "block" }}>
        {ticks.map((t, i) => (
          <g key={"t" + i}>
            <line x1={padL} y1={yAt(t)} x2={padL + plotW} y2={yAt(t)} stroke={VIZ.grid} strokeWidth="1" />
            <text x={padL - 6} y={yAt(t) + 3} textAnchor="end" fontSize="9" fill={VIZ.muted}
              style={{ fontVariantNumeric: "tabular-nums" }}>{vizComma(t)}</text>
          </g>
        ))}

        {sel && <rect x={padL + band * pick} y={padT} width={band} height={plotH}
          fill={VIZ.grid} opacity="0.45" />}

        {months.map((m, i) => (
          <g key={"b" + m.年月}>
            {m.出荷 != null && (
              <path d={vizTopRoundedPath(barX(i, 0), yAt(m.出荷), barW,
                Math.max(padT + plotH - yAt(m.出荷), 1), 3)} fill={VIZ.s2} />
            )}
            {/* 予定は実績の上に薄く積む。別の系列ではなく同じ「出荷」の
                まだ来ていないぶんなので、色は変えずに薄さで区別する。
                実績との境目は面色の2pxの隙間であけて、積み上げだと分かるようにする。 */}
            {m.出荷 != null && m.出荷予定 > 0 && (() => {
              const topY = yAt(m.出荷 + m.出荷予定);
              const h = Math.max(yAt(m.出荷) - topY - 2, 1);
              return <path d={vizTopRoundedPath(barX(i, 0), topY, barW, h, 3)}
                fill={VIZ.s2} opacity="0.35" />;
            })()}
            {hasOrders && m.受注 != null && (
              <path d={vizTopRoundedPath(barX(i, 1), yAt(m.受注), barW,
                Math.max(padT + plotH - yAt(m.受注), 1), 3)} fill={VIZ.s3} />
            )}
          </g>
        ))}

        {/* 出荷の本数を棒の上に出す。
            ★ 狭い幅に6か月ぶん並ぶので、隣とぶつかるものは出さない。
              SVGは文字が重なっても避けてくれないので、置く前に幅を見て判定する。
              優先は左から順（古い月から）。
            ★ 予定が積んである月は、数字が指しているのは実績ぶんなので、
              実績の棒の上端に置く（積んだ一番上に置くと、予定込みの値だと
              誤読される）。予定は薄い色なので上に文字が乗っても読める。 */}
        {(() => {
          const FS = 10, GAP = 3;
          const placed = [];
          return months.map((m, i) => {
            if (m.出荷 == null) return null;
            const txt = vizComma(m.出荷);
            const w = vizTextW(txt, FS);
            const cx = barX(i, 0) + barW / 2;
            const l = cx - w / 2, r = cx + w / 2;
            if (l < padL - 2 || r > padL + plotW + 2) return null;          // 端からはみ出す
            if (placed.some((p) => l < p.r + GAP && r + GAP > p.l)) return null;  // 隣とぶつかる
            placed.push({ l: l, r: r });
            // ★ 文字の幅は棒より広いので、隣の受注の棒の上にはみ出す。
            //   受注のほうが高い月（7月・8月など）は数字が棒に重なって読めなく
            //   なるので、その月の「濃い棒」のうち高いほうより上に置く。
            //   予定（薄い棒）は高さの判定に入れない。入れると当月の数字が
            //   予定の一番上まで飛んで、予定込みの値だと誤読されるため。
            const top = Math.min(yAt(m.出荷), m.受注 != null ? yAt(m.受注) : Infinity);
            return (
              <VizNum key={"bl" + m.年月} x={cx} y={top - 5} text={txt}
                fill={VIZ.ink2} anchor="middle" size={FS} />
            );
          });
        })()}

        {/* 在庫は残高なので線。棒より前面に、面色のリングを付けた点で置く */}
        {invPts.length > 1 && (
          <polyline points={invPts.map((p) => p[0] + "," + p[1]).join(" ")} fill="none"
            stroke={VIZ.s1} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {invPts.map((p, i) => (
          <circle key={"ip" + i} cx={p[0]} cy={p[1]} r="3.5" fill={VIZ.s1}
            stroke={VIZ.surface} strokeWidth="2" />
        ))}
        {/* 在庫は最新の1点だけ値を直接書く。
            ★ 在庫推移を貯め始めたのが8/17なので、当面この線は右端の
              2〜3点しかない。棒に埋もれて気づかれないので、直接ラベルで
              「これが在庫」とわかるようにしておく。
              点が増えても値を書くのは最新の1つだけ（全点に数字を振らない）。 */}
        {invPts.length > 0 && (() => {
          const last = invPts[invPts.length - 1];
          const v = vizComma(months[months.length - 1].在庫 != null
            ? months[months.length - 1].在庫
            : months.filter((m) => m.在庫 != null).slice(-1)[0].在庫);
          const w = vizTextW(v, 10);
          // 右端で切れるなら点の左側に出す
          const right = last[0] + 7 + w <= padL + plotW;
          /* ★ 点の真横ではなく斜め上に置く。真横だと在庫の折れ線が
                そのまま数字の上を通る（実際に読めなくなっていた）。 */
          return (
            <VizNum x={last[0] + (right ? 7 : -7)} y={last[1] - 9}
              text={v} fill={VIZ.s1} anchor={right ? "start" : "end"} size={10} />
          );
        })()}

        {months.map((m, i) => (
          <text key={"x" + m.年月} x={cxAt(i)} y={H - 15} textAnchor="middle" fontSize="10"
            fontWeight={pick === i ? "700" : "400"}
            fill={pick === i ? VIZ.ink2 : VIZ.muted}>{vizMonthLabel(m.年月)}</text>
        ))}
        {partialMonth && months.length > 0 &&
          months[months.length - 1].年月 === partialMonth && (
          <text x={cxAt(months.length - 1)} y={H - 3} textAnchor="middle" fontSize="8"
            fill={VIZ.muted}>集計中</text>
        )}

        {/* ★ 当たり判定は必ず最後に置く（＝一番手前）。
              以前は目盛りの直後に置いていたので、棒・折れ線・月名の文字が
              上に重なり、それらの上を押すとタップが吸われて反応しなかった。
              jsdomのテストは要素へ直接クリックを送るので、この不具合を
              すり抜けていた。実機の座標で押すテスト（tools/tap_test.js）で発覚。
              透明なので見た目には影響しない。縦は目盛りの外まで広げて、
              月名のあたりを押しても反応するようにしてある。 */}
        {months.map((m, i) => (
          <rect key={"hit" + i} x={padL + band * i} y={0} width={band} height={H}
            fill="transparent" onClick={() => setPick(pick === i ? null : i)}
            style={{ cursor: "pointer" }} />
        ))}
      </svg>
    </div>
  );
}


/* ---------- 配車表：トラック×日付のグリッド（編集できる） ---------- */
/* ★ 元の配車表は21列で1週間、行3〜33がトラック。その形をそのまま画面に出す。
     セルは4種類：行き先 / ←依頼No（引取） / ×（運休） / お休み。
     色だけで区別すると分からないので、運休は「×」の字をそのまま出し、
     引取は「←」を残す。文字が種類を表している。 */
/* 種別の見せ方。色だけで区別させず、必ず短い文字を添える。 */
const DGRID_KIND_BADGE = {
  "出荷": { label: "出荷", dot: "#0f2942", fg: "#0f172a" },
  "引取": { label: "引取", dot: "#7c3aed", fg: "#475569" },
  /* ★ 配車表には、行き先が空のまま本数の列にだけ数字が入っている行がある
       （実データで「10ｔ平 ② 浅津運送 庸車便 20k 220」を確認）。
       行き先の行が空っぽで描かれてしまうので、種類として分けて扱う。 */
  "": { label: "本数のみ", dot: "#94a3b8", fg: "#94a3b8" },
  "運休": { label: "運休", dot: "#cbd5e1", fg: "#94a3b8" },
  "休み": { label: "お休み", dot: "#cbd5e1", fg: "#94a3b8" },
};
const DGRID_KIND_ORDER = { "出荷": 0, "引取": 1, "": 2, "運休": 3, "休み": 4 };

/* 行き先の欄に地名ではなく依頼ナンバーが書かれていることがある。
   例: 「↓60688」「10428→」「30412,30458→ 30413」「←70253, 70255,70256」
   矢印は向き（←＝引取・→＝出荷）で、数字が依頼No。
   ★ 地名と見分けが付かないので、画面では「依頼No」と添える。
     種類の判定（引取／出荷）は今までどおり矢印で決めるので台数は変わらない。 */
/* ★ 12/17 配車表の行き先のマスを1行に（「茨城県筑西市\n栃木県佐野市」→「茨城県筑西市・栃木県佐野市」） */
function dgridDest_(text) {
  return String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean).join("・").slice(0, 30);
}
/* 便の本数（20k 200・50k 100） */
function dgridQty_(c) {
  return [c && c.q20 ? "20k " + vizComma(c.q20) : "", c && c.q50 ? "50k " + vizComma(c.q50) : ""].filter(Boolean).join("・");
}
function dgridIsOrderNoOnly(text) {
  const t = String(text || "").trim();
  if (t === "" || !/\d{4,5}/.test(t)) return false;
  return /^[\s0-9,，、.()（）\-ー–—→←↓↑↖↗↙↘]+$/.test(t);
}

/* 傭車（スポットで頼む外部の車）。予定が入っていなくても「空いている自社の車」
   ではないので、空き台数には数えない。
   ★ 配車表では表記が揺れる可能性があるので、傭車・庸車・用車・スポットの
     どれでも拾う。会社名の実際の書かれ方は
     noda_dispatch_grid.gs の 配車表のファイルを確認する() のログで見られる。 */
const DGRID_SPOT_RE = /傭車|庸車|用車|スポット/;
function dgridIsSpot(truck) {
  return DGRID_SPOT_RE.test(String((truck && truck.company) || ""));
}
/* 空き台数として数えるのは、運送会社が書かれている自社便だけ。
   ★ 傭車はスポットなので数えない。会社名が入っていない行も数えない
     （配車表の枠だけ用意してあるもの）。
   ★ 数えないだけで、行き先などが入っていれば今までどおり表示して
     「予定あり」にも数える。 */
function dgridCountsAsOwn(truck) {
  return !dgridIsSpot(truck) && String((truck && truck.company) || "").trim() !== "";
}

/* その便の本数。0本は書かない（20kだけの便が「20k 50・50k 0」になると
   読みづらい）。両方無ければ空の配列を返す。 */
function dgridQtyParts(c) {
  if (!c) return [];
  var out = [];
  if (c.q20) out.push("20k " + c.q20);
  if (c.q50) out.push("50k " + c.q50);
  return out;
}

// 「日」表示用。横に余裕があるので1行にする。
function dgridQtyText(c) { return dgridQtyParts(c).join("・"); }

/* 週の表用。★1行にすると入らない。実測で「20k 50・50k 30」が72px必要で
   マスの中身は71pxしか無く「20k 50 ·…」に切れていた。本数は3桁にも
   なるので、幅を足すのではなく2行に分けて行の高さを固定する。 */
function dgridQtyLines(c) { return dgridQtyParts(c).join("\n"); }

/* トラックに載っていない指図書（コンテナ・小口の中身）。最初はたたんで、件数と本数だけ */
function DgridLoose({ loose, totals, hasData }) {
  const [open, setOpen] = useState(false);
  if (!hasData) return null;
  const n = loose ? loose.n : 0;
  const fmtN = (x) => Number(x || 0).toLocaleString();
  return (
    <div className="rounded-md border border-slate-200 mb-3" data-dgrid-loose="1">
      <button type="button" onClick={() => setOpen(!open)} disabled={!n} className="w-full text-left px-3 py-2"
        style={{ background: "none", border: "none" }}>
        <span className="flex items-baseline gap-2 flex-wrap">
          <span className="text-[12px] font-bold" style={{ color: NAVY }}>コンテナ・小口の中身</span>
          <span className="text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>
            {n ? "トラックに載っていない指図書 " + n + "件（20k " + fmtN(loose.q20) + "・50k " + fmtN(loose.q50) + "本）" : "トラックに載っていない指図書はありません"}
          </span>
          {n > 0 && <span className="text-[11px] ml-auto" style={{ color: NAVY }}>{open ? "▲" : "▼"}</span>}
        </span>
        <span className="block text-[10px]" style={{ color: VIZ.muted }}>
          配車表はコンテナ {totals["コンテナ"] == null ? "—" : fmtN(totals["コンテナ"])}本・小口 {totals["小口"] == null ? "—" : fmtN(totals["小口"])}本。指図書がまだ出ていない分や、依頼Noも住所も書いていない便の分は数が合いません
        </span>
      </button>
      {open && loose && loose.items.map((o, i) => (
        <a key={i} href={o.url || undefined} target="_blank" rel="noopener noreferrer" data-dgrid-loose-row={o.no}
          className="flex items-start gap-2 px-3 py-1.5 border-t border-slate-100" style={{ textDecoration: "none" }}>
          <span className="text-[12px] font-semibold shrink-0 tabular-nums" style={{ color: VIZ.ink, minWidth: 40 }}>{o.size || "—"}</span>
          <span className="min-w-0" style={{ flex: 1 }}>
            <span className="block text-[12px] truncate" style={{ color: VIZ.ink }}>{o.dest || o.addr || "（出荷先不明）"}</span>
            <span className="block text-[10px] text-slate-500 truncate">{o.no}{o.eda && o.eda !== "0" ? "-" + o.eda : ""}{o.addr && o.dest ? "・" + o.addr : ""}</span>
          </span>
          <span className="text-[13px] font-bold tabular-nums shrink-0" style={{ color: VIZ.ink }}>{fmtN(o.qty)}</span>
        </a>
      ))}
    </div>
  );
}

/* その日の本数を1行にまとめる。合計20k/合計50k/小口/コンテナを別々の行に
   すると4行ぶん縦に伸びるので、1つの欄に入れる。 */
function dgridTotalsRows(t) {
  var n = function (v) { return (t && v != null) ? Number(v).toLocaleString("ja-JP") : "—"; };
  return [
    ["20k", n(t && t["合計20k"])],
    ["50k", n(t && t["合計50k"])],
    ["小口", n(t && t["小口"])],
    ["筒", n(t && t["コンテナ"])],
  ];
}

const DGRID_KIND_STYLE = {
  "出荷": { bg: "#ffffff", fg: VIZ.ink },
  "引取": { bg: "#f1f5f9", fg: VIZ.ink2 },
  "運休": { bg: "#f8fafc", fg: VIZ.muted },
  "休み": { bg: "#f8fafc", fg: VIZ.muted },
  "":     { bg: "#ffffff", fg: VIZ.muted },
};

function DispatchGrid({ grid, onSave, onWeek, saving }) {
  const [edit, setEdit] = useState(null);      // { row, col, value, truck, day }
  /* ★ 6日×31台の表をiPhoneの390pxに詰めるのは無理がある（実測で中身600px・
       見えるのは332px）。既定は「日」表示にして、1日ぶんを縦のリストで
       行き先を省略なしに出す。週の表も残して切り替えられるようにする。 */
  // ★ パソコンの幅（1024px以上）なら、最初から週の表を出す（横に広く見渡せるので）
  const [view, setView] = useState(() =>
    (typeof window !== "undefined" && window.innerWidth >= 1024) ? "week" : "day");     // "day" | "week"
  const [dayIdx, setDayIdx] = useState(null);  // null のうちは今日を自動で選ぶ
  const [showIdle, setShowIdle] = useState(false);
  const g = grid;

  if (!g) return <div className="text-xs text-slate-400 py-4 text-center">読み込み中…</div>;
  if (g.error) return <div className="text-xs text-amber-700 py-2">{errMsg_(g.error)}</div>;
  if (!g.days || g.days.length === 0) {
    return <div className="text-xs text-slate-500 py-2">配車表の週が読み取れませんでした。</div>;
  }

  const cellW = 84;   // 1日ぶんの幅。横スクロールで見る
  const nameW = 96;
  /* ★ 週表示は31台ぶん並ぶので縦に1500px以上あった。行を詰めたうえで、
       その週にひとつも予定が無いトラックは畳む。行き先が長いときは1行で
       打ち切る（全文は「日」表示で省略なしに読める）。 */
  const rowH = 44;    // 行の高さをそろえる（行き先1行＋本数2行が入る高さ）

  /* ★ 実測（iPhone 390px）: 表の中身は600px、見えているのは332pxで268px隠れる。
       横に送るとトラック名が x=-240 まで出て行ってしまい、どの行がどのトラック
       なのか分からなくなっていた。1列目を貼り付けて、日付だけが動くようにする。 */
  const stickyName = {
    width: nameW, flex: "0 0 auto",
    position: "sticky", left: 0, zIndex: 2,
    boxShadow: "1px 0 0 " + VIZ.divider + ", 3px 0 6px -3px rgba(15,41,66,.18)",
  };
  const todayKey = (() => {
    const n = new Date();
    return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
  })();

  /* ★ 金曜は「9/11(金)出 9/12(土)着」と「9/11(金)出 9/14(月)着」の2列に
       分かれている（土着・土積）。出発日は同じなので、日ごとに見るときは
       1つにまとめる（チップも本数も1つ）。
       週の表は列のまま残す。マスに書き込むときは列を指定する必要があるため。 */
  const dayGroups = [];
  g.days.forEach((d) => {
    const last = dayGroups[dayGroups.length - 1];
    if (last && last.date === d.date) last.cols.push(d);
    else dayGroups.push({ date: d.date, label: d.label, cols: [d] });
  });

  // 見ている日。指定が無ければ、その週に今日があれば今日、無ければ先頭。
  const todayPos = dayGroups.findIndex((d) => d.date === todayKey);
  const curIdx = dayIdx != null ? Math.min(dayIdx, dayGroups.length - 1)
    : (todayPos >= 0 ? todayPos : 0);
  const curGroup = dayGroups[curIdx];
  const curDay = curGroup.cols[0];

  // その日に何か入っているトラックだけを、出荷→引取→運休の順に並べる。
  // 分かれている列はまとめて出し、どちらの便かは着日で分かるようにする。
  const dayRows = [];
  const hasSomething = (c) =>
    !!c && (String(c.text).trim() !== "" || c.q20 || c.q50);
  curGroup.cols.forEach((d) => {
    g.trucks.forEach((t) => {
      const c = t.cells[d.col];
      if (hasSomething(c)) dayRows.push({ t: t, c: c, d: d });
    });
  });
  dayRows.sort((a, b) => {
    const oa = DGRID_KIND_ORDER[a.c.kind] != null ? DGRID_KIND_ORDER[a.c.kind] : 9;
    const ob = DGRID_KIND_ORDER[b.c.kind] != null ? DGRID_KIND_ORDER[b.c.kind] : 9;
    return oa - ob || a.t.row - b.t.row;
  });
  // その日のどの列にも何も入っていないトラック
  const idleTrucks = g.trucks.filter((t) =>
    !curGroup.cols.some((d) => hasSomething(t.cells[d.col])));
  const shipCount = dayRows.filter((r) => r.c.kind === "出荷").length;
  // ★ 12/16 指図書との突き合わせ（設計書 作る順番4「確認」）。依頼Noがある便のうち、合う・合わない
  const checked = dayRows.filter((r) => r.c.check);
  const ngRows = checked.filter((r) => r.c.check.issues.length > 0);
  // ★ 12/16 作業指示一覧表（チェック済）とも比べた便（今日までで、その日の一覧表が読めているとき）
  const listed = checked.filter((r) => r.c.check.list);
  // ★ 12/16 先の日で指図書がまだの便（合わない便には数えない）
  const waiting = checked.filter((r) => !r.c.check.issues.length && r.c.check.pending && r.c.check.pending.length);
  // 分かれている列の本数を足して、その日ぶんを1つにする
  const dayTotals = (() => {
    const keys = ["合計20k", "合計50k", "小口", "コンテナ"];
    const out = {};
    keys.forEach((k) => {
      let sum = null;
      curGroup.cols.forEach((d) => {
        const t = g.totals[d.col];
        const v = t ? t[k] : null;
        if (v != null) sum = (sum || 0) + Number(v);
      });
      out[k] = sum;
    });
    return out;
  })();

  /* その週にひとつも予定が無いトラック。31台ぜんぶ並べると縦に長すぎるので分ける。 */
  // 行き先が空でも本数だけ入っている行があるので、同じ判定（hasSomething）を使う
  const hasAnyPlan = (t) => g.days.some((d) => hasSomething(t.cells[d.col]));
  const weekBusy = g.trucks.filter(hasAnyPlan);
  const weekIdle = g.trucks.filter((t) => !hasAnyPlan(t));
  /* ★ 空き台数として数えるのは自社便だけ。表に出す行は今までどおり
       傭車も会社名なしも含める（配車表にある行なので）。 */
  const weekIdleOwn = weekIdle.filter(dgridCountsAsOwn);
  const weekIdleSpot = weekIdle.filter(dgridIsSpot).length;
  const weekIdleNoCompany = weekIdle.length - weekIdleOwn.length - weekIdleSpot;
  // 文言が長いと欄が2行に折り返して縦に伸びるので、短く詰める
  const weekIdleSkipped = [
    weekIdleSpot > 0 ? "傭車" + weekIdleSpot : null,
    weekIdleNoCompany > 0 ? "社名なし" + weekIdleNoCompany : null,
  ].filter(Boolean).join("・");
  const weekRows = showIdle ? g.trucks : weekBusy;

  const openEdit = (t, col, header) => {
    if (!g.editable) return;
    const c = t.cells[col];
    setEdit({ row: t.row, col: col, value: c ? c.text : "", truck: t.truck, day: header });
  };
  /* ★ 行き先が長いとマスが縦に伸びて行の高さがバラバラになる
       （「東京都西多摩郡瑞穂町 東京都羽村市」で3行になっていた）。
       週表示は1行で打ち切って高さをそろえる。全文は「日」表示で読める。 */
  const clamp1 = {
    display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical",
    overflow: "hidden", lineHeight: 1.3,
  };

  return (
    <div>
      {/* 日／週の切り替え */}
      <div className="flex gap-1 mb-2">
        {[["day", "日"], ["week", "週"]].map(([v, label]) => (
          <button key={v} onClick={() => setView(v)}
            className="px-3 py-1.5 rounded-md text-xs font-semibold"
            style={view === v ? { background: NAVY, color: "#fff" }
              : { background: "#f1f5f9", color: "#64748b" }}>
            {label}
          </button>
        ))}
        <span className="text-[10px] ml-auto self-center" style={{ color: VIZ.muted }}>
          {view === "day" ? "1日ぶんを縦に並べます" : "週ぜんぶを表で見ます"}
        </span>
      </div>

      {/* 週の移動 */}
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => onWeek(g.weekOffset - 1)} disabled={!g.hasPrev || saving}
          className="text-[13px] font-semibold px-3 py-2 rounded border border-slate-200 disabled:opacity-50"
          style={{ color: NAVY }}>◀ 前の週</button>
        <div className="text-[13px] font-bold" style={{ color: NAVY }}>{g.weekLabel}</div>
        <button onClick={() => onWeek(g.weekOffset + 1)} disabled={!g.hasNext || saving}
          className="text-[13px] font-semibold px-3 py-2 rounded border border-slate-200 disabled:opacity-50"
          style={{ color: NAVY }}>次の週 ▶</button>
      </div>

      {/* ★ その週にひとつも予定が入っていないトラックの台数。
             日・週どちらの表示でも同じ数字を出す（週ぜんぶで見た空き）。 */}
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mb-2 px-2 py-1.5 rounded-md bg-slate-50">
        <span className="text-[11px]" style={{ color: VIZ.muted }}>この週の空きトラック</span>
        <span className="text-[17px] font-bold tabular-nums" style={{ color: weekIdleOwn.length > 0 ? NAVY : VIZ.muted }}>
          {weekIdleOwn.length}
        </span>
        <span className="text-[10px]" style={{ color: VIZ.muted }}>台</span>
        <span className="text-[10px]" style={{ color: VIZ.muted }}>
          自社便のみ（予定あり{weekBusy.length}／全{g.trucks.length}
          {weekIdleSkipped ? "／" + weekIdleSkipped + "台は除く" : ""}）
        </span>
        {/* 週の表では、この欄から空きトラックの行を出し入れする
            （同じことを別のボタンでも言わない） */}
        {view === "week" && weekIdle.length > 0 && (
          <button onClick={() => setShowIdle(!showIdle)}
            className="text-[11px] font-semibold px-2 py-1 rounded-md ml-auto"
            style={{ background: showIdle ? NAVY : "#e2e8f0", color: showIdle ? "#fff" : "#475569" }}>
            {showIdle ? "空きを隠す ▲" : "空きも表に出す ▼"}
          </button>
        )}
      </div>

      {!g.editable && (
        <div className="text-[11px] mb-2 px-2 py-2 rounded bg-amber-50 text-amber-800">
          まだExcelを読んでいるので編集できません。GASエディタで
          「配車表をスプレッドシートに移す」を実行してください。
        </div>
      )}

      {/* ---- 「日」表示：1日ぶんを縦のリストで。行き先は省略しない ---- */}
      {view === "day" && (
        <div>
          {/* 日を選ぶ */}
          <div className="flex gap-1 mb-3 overflow-x-auto -mx-1 px-1">
            {dayGroups.map((gr, i) => {
              const active = i === curIdx;
              const isToday = gr.date === todayKey;
              // 分かれている列ぶんを足す（金曜の土着・土積）
              const n = gr.cols.reduce((sum, d) => sum + g.trucks.filter((t) => {
                const c = t.cells[d.col];
                return c && c.kind === "出荷";
              }).length, 0);
              return (
                <button key={gr.date} onClick={() => { setDayIdx(i); setShowIdle(false); }}
                  className="flex flex-col items-center px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                  style={active ? { background: NAVY, color: "#fff" }
                    : { background: isToday ? "#e8eef5" : "#f1f5f9", color: isToday ? NAVY : "#64748b" }}>
                  {/* ★「（本日）」を横に足すと、そのチップだけ幅が広くなって
                         並びがガタガタになる。下の行に小さく出す。 */}
                  <span>{gr.label}</span>
                  <span className="text-[10px] mt-0.5" style={{ color: active ? "#cbd5e1" : VIZ.muted }}>
                    {isToday ? "本日" : n + "台"}
                  </span>
                </button>
              );
            })}
          </div>

          {/* その日の本数。★4つのタイルに分けず1つの欄にまとめる。 */}
          <div className="rounded-md bg-slate-50 px-3 py-2 mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            {[["20k", "合計20k"], ["50k", "合計50k"], ["小口", "小口"], ["コンテナ", "コンテナ"]].map(([label, k]) => (
              <span key={k} className="inline-flex items-baseline gap-1">
                <span className="text-[10px]" style={{ color: VIZ.muted }}>{label}</span>
                <span className="text-[15px] font-bold tabular-nums" style={{ color: NAVY }}>
                  {dayTotals[k] == null ? "—" : vizComma(dayTotals[k])}
                </span>
              </span>
            ))}
          </div>

          {/* ★ 12/14 落合さん「コンテナ構成がわからない」：配車表のコンテナ・小口は本数だけ。
                 その日の指図書で、どのトラックにも載っていないものを中身として出す */}
          {/* ★ 12/16 指図書との突き合わせのまとめ（依頼Noが書いてある便だけ。住所だけの便は比べられない） */}
          {checked.length > 0 && (
            <div className="rounded-md px-3 py-2 mb-3 text-[12px] tabular-nums" data-dgrid-checksum="1"
              style={{ background: ngRows.length ? "#fffbeb" : "#f0fdf4", color: ngRows.length ? "#b45309" : "#15803d" }}>
              <span className="font-semibold">{ngRows.length ? "⚠ " + (listed.length ? "指図書・作業指示一覧表" : "指図書") + "と合わない便 " + ngRows.length + "台"
                : waiting.length === checked.length ? "… 依頼Noのある便は、指図書がまだ来ていません" : "✓ 依頼Noのある便は指図書" + (listed.length ? "・作業指示一覧表" : "") + "と合っています"}</span>
              <span className="text-[11px]" style={{ color: VIZ.ink2 }}>　（依頼Noのある便 {checked.length}台を本数・出荷日で比べた{listed.length ? "。うち " + listed.length + "台はチェック済の作業指示一覧表とも" : ""}{waiting.length ? "。" + waiting.length + "台は指図書がまだ" : ""}）</span>
              {/* ★ 12/17 落合さん「何がないか分かりにくい」：便ごとに 行き先 と、合わないこと・無いものを1行ずつ */}
              {ngRows.length > 0 && ngRows.map((r) => (
                <div key={r.t.row + "-" + r.d.col} className="text-[11px]" style={{ color: "#92400e", marginTop: 6 }} data-dgrid-ng="1">
                  <div className="font-semibold">{r.t.truck}　{dgridDest_(r.c.text)}</div>
                  {r.c.check.issues.map((x, i) => <div key={i}>・{x}</div>)}
                </div>
              ))}
              {waiting.length > 0 && (
                <div className="text-[11px]" style={{ color: VIZ.ink2, marginTop: 6 }}>
                  <div className="font-semibold">指図書がまだ来ていない便 {waiting.length}台</div>
                  {waiting.map((r) => (
                    <div key={"w" + r.t.row + "-" + r.d.col} style={{ marginTop: 3 }} data-dgrid-waiting="1">
                      <div>{r.t.truck}　{dgridDest_(r.c.text)}{dgridQty_(r.c) ? "（配車表 " + dgridQty_(r.c) + "）" : ""}</div>
                      {(r.c.check.pendingInfo || r.c.check.pending.map((no) => ({ no, plan: null }))).map((pi) => (
                        <div key={pi.no}>・{pi.no}：{pi.plan && pi.plan.length
                          ? "受注 " + pi.plan.map((p) => (p.出荷先 ? p.出荷先 + " " : "") + (p.サイズ || "") + " " + vizComma(p.本数) + "本" + (p.希望日 ? "・希望日 " + vizShortDate(p.希望日) : "")).join("、")
                          : pi.plan ? "受注出荷計画表にも見当たりません" : "指図書まだ"}</div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <DgridLoose loose={g.loose && g.loose[curGroup.date]} totals={dayTotals} hasData={!!g.loose} />

          {/* トラックごと */}
          {dayRows.length === 0 ? (
            <div className="text-xs text-slate-500 py-4 text-center rounded-md bg-slate-50">
              {curDay.label} は配車表に何も入っていません。
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
              {/* ★ 出荷→引取→運休の順に並べてある。種別は行ごとに書くと
                     「出荷」が全行に出て邪魔なので、変わり目に見出しを入れる。
                     色だけに頼らず必ず文字で分かるようにする。 */}
              {dayRows.map((r, i) => {
                const b = DGRID_KIND_BADGE[r.c.kind] || { label: r.c.kind || "その他", dot: VIZ.muted, fg: VIZ.ink2 };
                const isNewKind = i === 0 || dayRows[i - 1].c.kind !== r.c.kind;
                const sameKind = dayRows.filter((x) => x.c.kind === r.c.kind).length;
                return (
                  <React.Fragment key={r.t.row}>
                    {isNewKind && (
                      <div className="px-3 py-1.5 flex items-center gap-2"
                        style={{ background: "#f8fafc" }}>
                        <span className="rounded-full shrink-0"
                          style={{ width: 8, height: 8, background: b.dot }} />
                        <span className="text-[11px] font-bold" style={{ color: VIZ.ink2 }}>
                          {b.label}
                        </span>
                        <span className="text-[10px]" style={{ color: VIZ.muted }}>{sameKind}台</span>
                      </div>
                    )}
                    {/* ★ トラック名と行き先を横に並べると、行き先が狭い幅に押し込まれて
                           折り返す（「東京都西多摩郡瑞穂町 東京都羽村市」が2行になっていた）。
                           上下に分けて、行き先に幅をぜんぶ使わせる。 */}
                    <button onClick={() => openEdit(r.t, r.d.col, r.d.header + (r.d.arrive ? " " + r.d.arrive : ""))}
                      className="w-full text-left px-3 py-2.5"
                      style={{ cursor: g.editable ? "pointer" : "default", background: "#fff" }}>
                      <span className="flex items-baseline gap-1.5">
                        <span className="text-[12px] font-bold shrink-0" style={{ color: NAVY }}>
                          {r.t.truck}
                        </span>
                        {r.t.company && (
                          <span className="text-[10px] text-slate-400 truncate">{r.t.company}</span>
                        )}
                        {/* 金曜のように1日が2列に分かれている日だけ、どちらの便かを出す */}
                        {curGroup.cols.length > 1 && r.d.arrive && (
                          <span className="text-[10px] px-1.5 rounded shrink-0"
                            style={{ background: "#eef2f7", color: VIZ.ink2 }}>
                            {r.d.arrive}
                          </span>
                        )}
                        {dgridQtyText(r.c) && (
                          <span className="text-[11px] tabular-nums ml-auto shrink-0 whitespace-nowrap"
                            style={{ color: VIZ.ink2 }}>
                            {dgridQtyText(r.c)}
                          </span>
                        )}
                      </span>
                      {/* 行き先。折り返さずに読めるよう1行目より大きく、幅いっぱいに出す */}
                      <span className="block text-[15px] mt-0.5" style={{ lineHeight: 1.35,
                        color: String(r.c.text).trim() === "" ? VIZ.muted : b.fg }}>
                        {dgridIsOrderNoOnly(r.c.text) && (
                          <span className="text-[11px] mr-1" style={{ color: VIZ.muted }}>依頼No</span>
                        )}
                        {String(r.c.text).trim() === "" ? "（行き先の記入なし）" : r.c.text}
                      </span>
                      {/* ★ どのトラックがどの指図書のものかを出す。
                             ・マスに依頼ナンバーが書いてある → 確実（青ベタ）
                             ・行き先の住所と出荷希望日から拾った → 推定（青枠）
                             どちらもタップでPDFが開く。 */}
                      {/* ★ 12/16 指図書と突き合わせた結果（依頼Noがある便だけ） */}
                      {r.c.check && (
                        <span className="block mt-1 text-[11px] tabular-nums" data-dgrid-check={r.c.check.issues.length ? "ng" : (r.c.check.pending && r.c.check.pending.length) ? "wait" : "ok"}
                          style={{ whiteSpace: "pre-line", color: r.c.check.issues.length ? "#b45309" : (r.c.check.pending && r.c.check.pending.length) ? VIZ.muted : "#15803d" }}>
                          {r.c.check.issues.length
                            ? "⚠ " + r.c.check.issues.join("\n⚠ ")
                            : (r.c.check.pending && r.c.check.pending.length)
                              // ★ 12/16 「指示書と合わないが出まくってる」：先の日の便は指図書がまだ来ていないだけ
                              ? "… 指図書まだ（" + r.c.check.pending.join("・") + "）"

                            : r.c.check.noQty
                              // ★ 12/16 配車表に本数が書いていない便（福安「↑61120,…」）は本数を比べていない
                              ? "✓ 指図書あり" + (r.c.check.list ? "・作業指示一覧表と合う" : "") + "（配車表に本数なし。指図書 " + [r.c.check.s20 ? "20k " + r.c.check.s20 : "", r.c.check.s50 ? "50k " + r.c.check.s50 : ""].filter(Boolean).join("・") + "）"
                              : r.c.check.partial
                              // ★ 12/16 「(1)」付きは分納。配車表の本数が指図書の合計以下なら合う
                              ? "✓ 分納" + (r.c.check.list ? "・作業指示一覧表と合う" : "") + "（配車表 " + [r.c.q20 ? "20k " + r.c.q20 : "", r.c.q50 ? "50k " + r.c.q50 : ""].filter(Boolean).join("・") + "／指図書 " + [r.c.check.s20 ? "20k " + r.c.check.s20 : "", r.c.check.s50 ? "50k " + r.c.check.s50 : ""].filter(Boolean).join("・") + "）"
                              : "✓ 指図書" + (r.c.check.list ? "・作業指示一覧表" : "") + "と合う（" + [r.c.check.s20 ? "20k " + r.c.check.s20 : "", r.c.check.s50 ? "50k " + r.c.check.s50 : ""].filter(Boolean).join("・") + "）"}
                        </span>
                      )}
                      {r.c.orders && r.c.orders.length > 0 && (
                        <span className="block mt-1">
                          {r.c.orders.some((o) => o.guess) && (
                            <span className="block text-[10px]" style={{ color: VIZ.muted }}>
                              行き先と出荷日から推定
                            </span>
                          )}
                          <span className="flex flex-wrap gap-1.5 mt-0.5">
                            {r.c.orders.map((o, oi) => (
                              o.url ? (
                                <a key={oi} href={o.url} target="_blank" rel="noopener noreferrer"
                                  onClick={(e) => { e.stopPropagation(); openPdfQuick_(e, o.url, "指図書 " + o.no + (o.ban || "") + (o.check ? "　" + o.check : "")); }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold"
                                  style={o.guess
                                    ? { background: "#fff", color: "#2563eb", border: "1px solid #93c5fd", textDecoration: "none" }
                                    : { background: "#2563eb", color: "#fff", textDecoration: "none" }}>
                                  <FileText size={11} />指図書 {o.no}{o.ban || ""}{o.date ? "（" + o.date + "）" : ""}
                                  {/* 50kはヤードと同じく、チェックの状態（◆チェック完了＝済） */}
                                  {o.check && (
                                    <span className="px-1 rounded text-[9px]"
                                      style={o.check === "チェック前"
                                        ? { background: o.guess ? "#e2e8f0" : "rgba(255,255,255,.3)", color: o.guess ? "#475569" : "#fff" }
                                        : { background: "#059669", color: "#fff" }}>
                                      {o.check === "チェック前" ? "チェック前" : "✓済"}
                                    </span>
                                  )}
                                </a>
                              ) : (
                                <span key={oi} className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-slate-100"
                                  style={{ color: VIZ.muted }}>
                                  指図書 {o.no}（未検出）
                                </span>
                              )
                            ))}
                          </span>
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* 予定が入っていないトラック */}
          {idleTrucks.length > 0 && (
            <div className="mt-2">
              <button onClick={() => setShowIdle(!showIdle)}
                className="text-[11px] font-semibold px-2 py-1.5 rounded-md bg-slate-100 text-slate-600">
                予定なし {idleTrucks.length}台 {showIdle ? "▲" : "▼"}
              </button>
              {showIdle && (
                <div className="mt-2 rounded-md border border-slate-200 divide-y divide-slate-100">
                  {idleTrucks.map((t) => (
                    <button key={t.row} onClick={() => openEdit(t, curDay.col, curDay.header)}   /* 分かれている日は最初の列（着日が早い方）に入れる */
                      className="w-full text-left px-3 py-2 flex items-baseline gap-2"
                      style={{ cursor: g.editable ? "pointer" : "default", background: "#fcfdfe" }}>
                      <span className="text-[12px] font-semibold" style={{ color: NAVY }}>{t.truck}</span>
                      {t.company && <span className="text-[10px] text-slate-400">{t.company}</span>}
                      <span className="text-[11px] ml-auto" style={{ color: VIZ.muted }}>
                        {g.editable ? "入れる" : "—"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="text-[10px] mt-2" style={{ color: VIZ.muted }}>
            {curDay.label} の出荷 {shipCount}台。
            {g.editable ? "行をタップすると直せます。" : ""}
          </div>
        </div>
      )}

      {/* ---- 「週」表示：横に長いのでこの中だけ横スクロールさせる ---- */}
      {view === "week" && (
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <div style={{ minWidth: nameW + cellW * g.days.length }}>
          {/* 見出し */}
          <div className="flex border-b border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 px-2 py-2 bg-slate-50"
              style={stickyName}>トラック</div>
            {g.days.map((d) => {
              const isToday = d.date === todayKey;
              return (
                <div key={d.col}
                  className="text-[11px] font-semibold px-2 py-2 border-l border-slate-200"
                  style={{ width: cellW, flex: "0 0 auto",
                    /* ★ 今日の列に色を付けて、横に送ったとき今どこを見ているか
                          分かるようにする */
                    background: isToday ? "#e8eef5" : "#f8fafc",
                    color: isToday ? NAVY : "#475569",
                    boxShadow: isToday ? "inset 0 2px 0 " + NAVY : "none" }}>
                  <div>{d.header}</div>
                  {/* ★ 金曜は「9/11(金)出」の列が2つある。着日を出さないと見分けられない */}
                  {d.arrive && (
                    <div className="text-[9px] font-normal" style={{ color: VIZ.muted }}>{d.arrive}</div>
                  )}
                </div>
              );
            })}
          </div>

          {/* その日の本数。★4行（合計20k/合計50k/小口/コンテナ）に分けると
                 縦に4行ぶん伸びるので1つの欄にまとめた。配車表では一番下に
                 あるが、iPhoneだとスクロールしないと見えないので日付の
                 見出しのすぐ下に置いている。 */}
          <div className="flex bg-slate-50 border-b-2 border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 px-2 py-2 bg-slate-50"
              style={{ ...stickyName, display: "flex", alignItems: "center" }}>その日の本数</div>
            {g.days.map((d) => (
              <div key={d.col} className="px-2 py-2 border-l border-slate-200 text-[11px]"
                style={{ width: cellW, flex: "0 0 auto", color: VIZ.ink2,
                  background: d.date === todayKey ? "#eef2f7" : "transparent" }}>
                {/* ★ 右に寄せただけだと数字の桁がそろわず、日どうしを見比べられない。
                       ラベルを左・数字を右に置いて、縦に桁をそろえる。 */}
                {dgridTotalsRows(g.totals[d.col]).map(([label, val]) => (
                  <div key={label} className="flex items-baseline justify-between" style={{ lineHeight: 1.35 }}>
                    <span className="text-[9px]" style={{ color: VIZ.muted }}>{label}</span>
                    <span className="tabular-nums">{val}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {/* トラックごとの行（その週に予定があるトラックだけ。畳みは下のボタン） */}
          {weekRows.map((t, i) => (
            <div key={t.row} className="flex border-b border-slate-100"
              style={{ background: i % 2 ? "#fcfdfe" : "#ffffff" }}>
              <div className="px-2" style={{ ...stickyName, background: i % 2 ? "#fcfdfe" : "#ffffff",
                height: rowH, display: "flex", flexDirection: "column", justifyContent: "center" }}>
                {/* ★ 1行で切ると「4ｔ平標準 福安」「浅津運送 自社便」が
                      「4ｔ平標準…」になってしまう。行の高さは固定したまま
                      2行まで折り返す。 */}
                <div className="text-[11px] font-semibold" style={{ color: NAVY, lineHeight: 1.15,
                  display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                  overflow: "hidden", wordBreak: "break-all" }}>{t.truck}</div>
                {t.company && <div className="text-[9px] text-slate-400" style={{ lineHeight: 1.15,
                  display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical",
                  overflow: "hidden", wordBreak: "break-all" }}>{t.company}</div>}
              </div>
              {g.days.map((d) => {
                const c = t.cells[d.col];
                const kind = c ? c.kind : "";
                const st = DGRID_KIND_STYLE[kind] || DGRID_KIND_STYLE[""];
                const qty = dgridQtyLines(c);
                return (
                  <button key={d.col}
                    onClick={() => g.editable && setEdit({ row: t.row, col: d.col,
                      value: c ? c.text : "", truck: t.truck, day: d.header })}
                    className="px-2 border-l border-slate-200 text-left"
                    style={{ width: cellW, flex: "0 0 auto",
                      /* 予定なしのマスは、今日の列だけほんのり色を残す */
                      background: st.bg !== "transparent" ? st.bg
                        : (d.date === todayKey ? "#f4f7fb" : "transparent"),
                      height: rowH,    // 行の高さをそろえる（指で押せる大きさは確保）
                      display: "flex", alignItems: "flex-start", paddingTop: 4,
                      overflow: "hidden",
                      cursor: g.editable ? "pointer" : "default" }}>
                    <span className="min-w-0">
                      <span className="block text-[11px]" style={{ color: st.fg,
                        wordBreak: "break-all", ...clamp1 }}>
                        {c && c.text ? c.text : "—"}
                      </span>
                      {/* ★ その便の本数を同じマスに入れる（配車表の20k/50kの列）。
                             1行だと3桁で入らないので20kと50kを別の行にする。 */}
                      {qty && (
                        <span className="block text-[10px] tabular-nums" style={{ color: VIZ.ink2,
                          lineHeight: 1.25, whiteSpace: "pre-line" }}>
                          {qty}
                        </span>
                      )}
                      {/* 指図書が引けるマスに印。開くのは「日」表示から。
                          推定で拾ったものは「?」を付けて見分けられるようにする。 */}
                      {c && c.orders && c.orders.some((o) => o.url) && (
                        <span className="block text-[9px]" style={{ color: "#2563eb", lineHeight: 1.2 }}>
                          {c.orders.every((o) => o.guess) ? "指図書?" : "指図書あり"}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}

        </div>
      </div>

      )}

      {view === "week" && (
        <div className="text-[10px] mt-2" style={{ color: VIZ.muted }}>
          横に指で送ると先の日が見えます（トラック名は残ります）。
          {g.editable ? "マスをタップすると直せます。" : ""}
          ← は引取、× は運休。行き先が長いときは1行で切っています（全文は「日」で読めます）。
        </div>
      )}

      {/* 編集の入力。1マスずつ確認して保存する（まとめて保存はしない） */}
      {edit && (
        <div className="mt-3 rounded-md border p-3" style={{ borderColor: NAVY }}>
          <div className="text-[12px] font-bold mb-1" style={{ color: NAVY }}>
            {edit.truck} ／ {edit.day}
          </div>
          <input value={edit.value} autoFocus
            onChange={(e) => setEdit({ ...edit, value: e.target.value })}
            placeholder="行き先（空にすると予定なし）"
            className="w-full text-[15px] px-2 py-2 rounded border border-slate-300 mb-2" />
          <div className="flex items-center gap-2 mb-2">
            {["×", "お休み", ""].map((v) => (
              <button key={v || "clear"} onClick={() => setEdit({ ...edit, value: v })}
                className="text-[11px] px-2 py-1.5 rounded border border-slate-200 text-slate-600">
                {v === "×" ? "運休(×)" : v === "お休み" ? "お休み" : "空にする"}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { onSave(edit); setEdit(null); }} disabled={saving}
              className="text-[13px] font-bold px-3 py-2 rounded text-white disabled:opacity-50"
              style={{ background: NAVY }}>{saving ? "保存中…" : "保存"}</button>
            <button onClick={() => setEdit(null)}
              className="text-[13px] px-3 py-2 rounded border border-slate-200 text-slate-600">やめる</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 実績・推移タブ本体 ---------- */
/* ★ 12/15 落合さん「このグラフいらない」：生産の推移の日ごとの棒グラフ（ProductionChart）は外した。月ごとの表だけ残す */

/* ---------- 月ごとの出荷を基幹と合わせる（12/5 落合さん：B「在庫照会CSVの日ごとの差から見積もる」） ----------
   毎晩、在庫照会CSVを前の日と比べて「基幹の在庫から消えた番号」を貯め、指図書の番号と照らす。開いたときに読む。 */
function KikanShipCheck() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(() => memoData_("kikanShip"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [show, setShow] = useState({});
  const load = (force) => {
    if (typeof google === "undefined" || !google.script || !google.script.run) { setErr("サーバにつながっていません"); return; }
    setBusy(true); setErr("");
    google.script.run.withSuccessHandler((r) => { setBusy(false); setData(r); memoSet_("kikanShip", r); })
      .withFailureHandler((e) => { setBusy(false); setErr("読めませんでした：" + errMsg_(e)); }).getKikanShipCheck(!!force);
  };
  useEffect(() => { if (open && !busy && memoStale_("kikanShip", data)) load(false); }, [open]);
  const fmt = (n) => Number(n || 0).toLocaleString();
  const md = (d) => String(d || "").slice(5).replace("-", "/");
  const months = data ? Array.from(new Set((data.rows || []).map((r) => r.月))) : [];
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 mb-3" data-kikan-ship="1">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left flex items-baseline gap-2" style={{ background: "none", border: "none", padding: 0 }}>
        <span className="text-sm font-bold shrink-0" style={{ color: NAVY }}>月ごとの出荷（基幹と突き合わせ）</span>
        <span className="text-[10px] text-slate-400 truncate">在庫照会CSVの日ごとの差から</span>
        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>{open ? "たたむ ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <div style={{ marginTop: 8 }}>
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] text-slate-500 truncate">{data ? (data.from ? "基幹の記録 " + md(data.from) + "〜" + md(data.to) : "") : busy ? "読み込み中…" : ""}</span>
            <button type="button" disabled={busy} onClick={() => load(true)} data-kship-reload="1"
              className="text-[11px] px-2 py-0.5 rounded-md border border-slate-300 bg-white shrink-0" style={{ marginLeft: "auto", color: NAVY }}>{busy ? "読み込み中…" : "読み直す"}</button>
          </div>
          {err && <p className="text-[11px] text-amber-700">{err}</p>}
          {data && data.error && <p className="text-[11px] text-amber-700">{errMsg_(data.error)}</p>}
          {data && (data.notes || []).map((n, i) => <p key={i} className="text-[11px] text-slate-500">{n}</p>)}
          {months.map((m) => (
            <div key={m} data-kship-month={m} style={{ marginTop: 8 }}>
              <div className="text-[12px] font-bold" style={{ color: NAVY }}>{Number(m.slice(5))}月</div>
              {data.rows.filter((r) => r.月 === m).map((r) => {
                const k = m + "|" + r.サイズ, ok = r.アプリの出荷 > 0 && r.基幹で見ていない === 0 && r.指図書なし === 0;
                return (
                  <div key={k} data-kship-row={k} className="rounded-md border border-slate-200 p-2" style={{ marginTop: 4 }}>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[12px] font-bold" style={{ color: VIZ.ink }}>{r.サイズ}</span>
                      <span className="text-[11px] tabular-nums" style={{ color: VIZ.ink }}>アプリの出荷 {fmt(r.アプリの出荷)}本・基幹でも出た {fmt(r.基幹でも出た)}本</span>
                      {ok && <span className="text-[10px] px-1 rounded" style={{ background: "#dcfce7", color: "#15803d" }}>合っている</span>}
                    </div>
                    {r.これから出荷 > 0 && <div className="text-[11px] text-slate-500 tabular-nums">ほかに 引当済でこれから出荷 {fmt(r.これから出荷)}本</div>}
                    {r.基幹で見ていない > 0 && <div className="text-[11px] tabular-nums" style={{ color: "#b45309" }}>基幹で消えたのを見ていない {fmt(r.基幹で見ていない)}本（記録を始める前に引当されたものなど）</div>}
                    {(r.指図書なし > 0 || r.保留 > 0) && (
                      <div className="text-[11px] tabular-nums" style={{ color: r.指図書なし ? "#b91c1c" : "#7e22ce" }}>
                        指図書が無いのに基幹の在庫から消えた {fmt(r.指図書なし + r.保留)}本{r.保留 ? "（うち保留 " + fmt(r.保留) + "本）" : ""}
                        {r.指図書なし > 0 && (
                          <button type="button" onClick={() => setShow(Object.assign({}, show, { [k]: !show[k] }))} data-kship-toggle={k}
                            className="text-[11px]" style={{ background: "none", border: "none", padding: 0, marginLeft: 6, color: NAVY }}>{show[k] ? "番号をたたむ" : "番号を見る"}</button>
                        )}
                      </div>
                    )}
                    {show[k] && <div className="text-[11px] tabular-nums text-slate-600" data-kship-nos={k} style={{ overflowWrap: "anywhere" }}>{String(r.指図書なしの番号 || "").split(",").join("、")}</div>}
                  </div>
                );
              })}
            </div>
          ))}
          <div style={{ marginTop: 8 }}><Help label="この画面の見方">基幹の出荷のデータは無いので、在庫照会CSV（引当可能）から毎晩「前の日にあって今日無い番号」を貯めて見積もっています。基幹は指図書が出た日に在庫から消えるので、指図書の出荷月で数えています。アプリの出荷は出荷希望日が今日までの指図書の本数です。</Help></div>
        </div>
      )}
    </div>
  );
}

function ActualsTab({ invTrend, monthly, armMonthly, onRefresh, prodActual }) {
  const inv = invTrend, mc = monthly;

  /* ★ グラフは縦に長いので、見出しをタップして畳めるようにする。
       中身は外さずに隠す（外すと開き直したときタップした月などが消える）。 */
  const Card = ({ title, note, children, extra, closedNote }) => {
    const [open, setOpen] = useState(true);
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-3 mb-3">
        <div className="flex items-center justify-between mb-2">
          <button onClick={() => setOpen(!open)}
            className="text-left flex items-baseline gap-2 min-w-0 flex-1"
            style={{ background: "none", border: "none", padding: 0 }}>
            <span className="text-sm font-bold shrink-0" style={{ color: NAVY }}>{title}</span>
            <span className="text-[10px] text-slate-400 truncate">
              {open ? note : (closedNote || note)}
            </span>
            <span className="text-[11px] ml-auto shrink-0 mr-2" style={{ color: NAVY }}>
              {open ? "たたむ ▲" : "ひらく ▼"}
            </span>
          </button>
          {open ? extra : null}
        </div>
        <div style={{ display: open ? undefined : "none" }}>{children}</div>
      </div>
    );
  };

  const mcMonths = mc && mc.months ? mc.months : null;

  const pa = prodActual;
  const paMonths = pa && pa.months ? pa.months.slice(-6) : [];

  return (
    <div className="nd-tab">
      {/* ---- 生産の実績（重量転記アプリで量った本数。2026/11/01）。12/15 日ごとのグラフは外した ---- */}
      <Card title="生産の実績" note="重量転記アプリで量った本数（月ごと）"
        closedNote={pa && pa.today ? "今日 " + vizComma(pa.today.合計) + "本" : ""}>
        {!pa ? (
          <div className="text-xs text-slate-400 py-4 text-center">読み込み中…</div>
        ) : pa.error ? (
          <div className="text-xs text-amber-700 py-2" style={{ wordBreak: "break-all" }}>{errMsg_(pa.error)}</div>
        ) : (pa.days || []).length === 0 ? (
          <div className="text-xs text-slate-500 py-2">まだ取り込んでいません。1時間おきに重量転記アプリから取り込みます。</div>
        ) : (
          <div>
            <div className="rounded-md border border-slate-200 overflow-hidden" data-prod-months="1">
              <div className="flex text-[11px] font-semibold text-slate-500 bg-slate-50 px-2.5 py-2">
                <span className="w-16">月</span>
                <span className="flex-1 text-right">50kg</span>
                <span className="flex-1 text-right">20kg</span>
                <span className="flex-1 text-right">合計</span>
              </div>
              {paMonths.slice().reverse().map((m) => (
                <div key={m.月} className="flex text-[13px] tabular-nums px-2.5 py-2 border-t border-slate-100">
                  <span className="w-16 text-slate-600">{Number(m.月.slice(5, 7))}月<span className="text-[10px] text-slate-400"> {m.日数}日</span></span>
                  <span className="flex-1 text-right">{vizComma(m["50kg"] || 0)}</span>
                  <span className="flex-1 text-right">{vizComma(m["20kg"] || 0)}</span>
                  <span className="flex-1 text-right font-bold" style={{ color: NAVY }}>{vizComma(m.合計)}</span>
                </div>
              ))}
            </div>
            <p className="text-[10px] mt-1" style={{ color: VIZ.muted }}>
              欠番・訂正・ダブり・底黒（再搬入）は数えません。同じ容器を量り直したときは最初の日に1本。
              {pa.days[0] ? " 記録は " + pa.days[0].日付 + " から。" : ""}
            </p>
          </div>
        )}
      </Card>

      {/* ★ 12/17 落合さん「50キロ2型廃却数」：廃却・欠番（本社の書類） */}
      <Card title="廃却・欠番" note="容器課のメールと本社の書類から月ごと">
        <ScrapBody />
      </Card>

      {/* ---- 在庫・出荷・受注をまとめて（月次） ----
           ★「元データ」のリンクは落合さんの指示で外した（別タブが開くのが邪魔）。
             スプレッドシートのURLはサーバ側が今も返しているので、必要になれば
             Card に extra を戻すだけで復活する。月次出荷実績のカードも同様。 */}
      <Card title="在庫・出荷・受注"
        note={mc && mc.startMonth
          ? vizDateParts(mc.startMonth).y + "年" + vizMonthLabel(mc.startMonth) + "〜（年度）"
          : "月ごと"}
        >
        {!mc ? (
          <div className="text-xs text-slate-400 py-4 text-center">読み込み中…</div>
        ) : mc.error ? (
          <div className="text-xs text-amber-700 py-2">{errMsg_(mc.error)}</div>
        ) : !mcMonths || mcMonths.length === 0 ? (
          <div className="text-xs text-slate-500 py-2">
            まだデータが貯まっていません。1時間ごとに取り込んで集計します。
          </div>
        ) : (
          <div>
            <MonthlyCombinedChart months={mcMonths} hasOrders={mc.hasOrders}
              hasPlan={mc.hasPlan} partialMonth={mc.partialMonth} />

            {/* グラフだけに数字を閉じ込めない。表でも読めるようにする */}
            <div className="mt-3 rounded-md border border-slate-200 overflow-hidden">
              {/* ★ 列は4つまでにする。iPhoneの幅で5列にすると数字が窮屈になるので、
                     「予定」は独立した列にせず、出荷の下に小さく添える。 */}
              <div className="flex text-[11px] font-semibold text-slate-500 bg-slate-50 px-2.5 py-2">
                <span className="w-16">月</span>
                <span className="flex-1 text-right">出荷</span>
                {mc.hasOrders && <span className="flex-1 text-right">受注</span>}
                <span className="flex-1 text-right">月末在庫</span>
              </div>
              {/* 年度の累計。★ 在庫は「残高」なので足さないこと。
                  4月〜9月の月末在庫を合計しても意味のない数字になる。
                  足せるのは出荷・予定・受注（その月に積み上がった量）だけ。 */}
              {(() => {
                const sum = (k) => mcMonths.reduce((a, m) => a + (m[k] || 0), 0);
                const range = mcMonths.length > 1
                  ? vizMonthLabel(mcMonths[0].年月) + "〜" + vizMonthLabel(mcMonths[mcMonths.length - 1].年月)
                  : vizMonthLabel(mcMonths[0].年月);
                return (
                  <div className="flex items-start text-[15px] px-2.5 py-2.5 border-t-2 border-slate-300 bg-slate-50 font-bold">
                    <span className="w-16 text-[13px] text-slate-600 pt-0.5">{range}</span>
                    <span className="flex-1 text-right tabular-nums" style={{ color: NAVY }}>
                      {vizComma(sum("出荷"))}
                      {mc.hasPlan && sum("出荷予定") > 0 && (
                        <span className="block text-[11px] font-semibold text-slate-400">
                          予定 +{vizComma(sum("出荷予定"))}
                        </span>
                      )}
                    </span>
                    {mc.hasOrders && (
                      <span className="flex-1 text-right tabular-nums text-slate-700">
                        {vizComma(sum("受注"))}
                      </span>
                    )}
                    {/* 在庫は残高なので累計を出さない */}
                    <span className="flex-1 text-right text-slate-300">—</span>
                  </div>
                );
              })()}

              {mcMonths.slice().reverse().map((m) => (
                <div key={m.年月} className="flex items-start text-[15px] px-2.5 py-2.5 border-t border-slate-100">
                  <span className="w-16 text-[13px] text-slate-600 pt-0.5">{vizMonthLabel(m.年月)}</span>
                  <span className="flex-1 text-right tabular-nums font-semibold" style={{ color: NAVY }}>
                    {m.出荷 == null ? "—" : vizComma(m.出荷)}
                    {m.出荷予定 > 0 && (
                      <span className="block text-[11px] font-semibold text-slate-400">
                        予定 +{vizComma(m.出荷予定)}
                      </span>
                    )}
                  </span>
                  {mc.hasOrders && (
                    <span className="flex-1 text-right tabular-nums text-slate-700">
                      {m.受注 == null ? "—" : vizComma(m.受注)}
                    </span>
                  )}
                  <span className="flex-1 text-right tabular-nums text-slate-700">
                    {m.在庫 == null ? "—" : vizComma(m.在庫)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* ---- 在庫推移 ---- */}
      <Card title="在庫推移"
        note={inv && inv.days && inv.days.length > 0
          ? inv.days.length + "日分（" + inv.days[0].日付 + " 〜 " + inv.days[inv.days.length - 1].日付 + "）"
          : null}>
        {!inv ? (
          <div className="text-xs text-slate-400 py-4 text-center">読み込み中…</div>
        ) : inv.error ? (
          <div className="text-xs text-amber-700 py-2">{errMsg_(inv.error)}</div>
        ) : !inv.days || inv.days.length === 0 ? (
          <div className="text-xs text-slate-500 py-2">
            まだ在庫の履歴が貯まっていません。1時間ごとの自動収集で溜まっていきます。
          </div>
        ) : (
          <div>
            {/* 見出しの数字。大きい数字に等幅は使わない（間延びして見える） */}
            <div className="flex items-end gap-4 mb-3">
              <div>
                <div className="text-[10px] text-slate-500">総本数（{inv.latest.日付}）</div>
                <div className="text-2xl font-bold" style={{ color: NAVY }}>{vizComma(inv.latest.総本数)}</div>
              </div>
              {inv.change && (
                <div className="pb-1">
                  <div className="text-[10px] text-slate-500">前回（{inv.change.前回日付}）比</div>
                  {/* ★ 12/16 落合さん「在庫推移の表示プラスマイナスにして」：▲▼ でなく ＋／− で */}
                  <div className="text-sm font-semibold tabular-nums" style={{ color: VIZ.ink2 }} data-inv-change="1">
                    {vizSigned_(inv.change.総本数)}
                  </div>
                </div>
              )}
            </div>
            {inv.days.length >= 2
              ? <InventoryTrendChart days={inv.days} forecast={inv.forecast} />
              : <div className="text-xs text-slate-500 py-2">推移グラフは2日分以上貯まると出ます。</div>}
          </div>
        )}
      </Card>

      {/* ★ ここにあった「月次出荷実績」のカードは落合さんの指示で削除した
             （2026/09/13）。上の「在庫・出荷・受注」に同じ月別出荷が出ていて
             二重だったため。集計そのもの（getShippingActualsSummary）は
             「在庫・出荷・受注」が使っているので残してある。 */}

      {/* ---- アームの月別出荷実績（年度はじめから） ----
             ★ 容器は「本」、アームは「台」で単位が違うので同じグラフに混ぜない。
               別のカードにして、縦軸も別にする。 */}
      <Card title="アーム 月別出荷"
        note={armMonthly && armMonthly.sourceName ? "元：" + armMonthly.sourceName : "月ごと（台）"}
        closedNote={armMonthly && armMonthly.total ? "合計 " + armMonthly.total + "台" : ""}>
        {!armMonthly ? (
          <div className="text-xs text-slate-400 py-4 text-center">読み込み中…</div>
        ) : armMonthly.error ? (
          <div className="text-xs text-amber-700 py-2">{errMsg_(armMonthly.error)}</div>
        ) : !armMonthly.months || armMonthly.months.length === 0 ? (
          <div className="text-xs text-slate-500 py-2">今年度の出荷はまだありません。</div>
        ) : (
          <div>
            {/* MonthlyShipChart は { 年月, 本数 } を新しい順で受ける。
                アームは台数なので詰め替えて渡す（単位は見出しと表で示す）。 */}
            <MonthlyShipChart months={armMonthly.months
              .map((m) => ({ 年月: m.年月, 本数: m.台数 })).reverse()} />

            <div className="mt-3 rounded-md border border-slate-200 overflow-hidden">
              <div className="flex text-[10px] font-semibold text-slate-500 bg-slate-50 px-2 py-1.5">
                <span className="w-14">月</span>
                <span className="w-12 text-right">台数</span>
                <span className="flex-1 text-right">内訳</span>
              </div>
              {armMonthly.months.slice().reverse().map((m) => (
                <div key={m.年月} className="flex text-[11px] px-2 py-1.5 border-t border-slate-100">
                  {/* 年度の中だけを出すので月だけでよい（グラフの目盛りと同じ表記） */}
                  <span className="w-14 text-slate-600">{vizMonthLabel(m.年月)}</span>
                  <span className="w-12 text-right font-semibold tabular-nums" style={{ color: NAVY }}>{m.台数}</span>
                  <span className="flex-1 text-right text-slate-500 text-[10px]">
                    {Object.keys(m.区分別).sort().map((k) => k + " " + m.区分別[k]).join(" / ")}
                  </span>
                </div>
              ))}
            </div>

            <p className="mt-2 text-[10px] text-slate-400 leading-relaxed">
              {armMonthly.startMonth ? vizDateParts(armMonthly.startMonth).y + "年4月〜（年度）" : ""}
              {armMonthly.harvestedAt ? "　" + armMonthly.harvestedAt + " 集計" : ""}
              {/* ★ これは実績の表。先の予定は出していない（今月は途中まで）。 */}
              <span className="block">
                実績のみ{armMonthly.today ? "（" + vizArmDayLabel(armMonthly.today) + "まで）" : ""}
                ・ブームブラケットは除く
              </span>
            </p>
          </div>
        )}
      </Card>

      <KikanShipCheck />
      <button onClick={onRefresh}
        className="nd-full w-full py-2 rounded-lg text-xs font-semibold text-white" style={{ background: NAVY }}>
        最新に更新
      </button>
    </div>
  );
}

/* ---------- 野外置場タブ ---------- */
/*  もとは別プロジェクトのGASアプリ（LPG容器 屋外置場 在庫管理）。同じスクリプト
    プロジェクトに取り込んで、?page=yard で開けるようにした（gas/配信用.js）。
    中身は47KBの独自UI（敷地レイアウト図・建物編集・変更履歴）なので、Reactに
    書き直さずそのまま iframe で読み込む。旧アプリ側も setXFrameOptionsMode(ALLOWALL)
    が入っていて、もともと埋め込む前提で書かれていた。 */
/* ===== 野外置場の敷地図（元の屋外在庫管理アプリから移したもの） =====
   神鋼機器工業様の敷地配置図から実寸換算した座標（EMU/1000）。変えるときは元アプリの
   yard_capacity_script.html と合わせる。
   markers（地図X/Yが空のときのピンの初期位置）のうち 1・5・6・13・16・17・18・20・21・24・28・30・31 は、
   紙の「容器置場可能数」表（2021/02/19、Excel）の配置図にある番号の位置を写したもの。同じ図の建屋名の
   位置とこの図の建屋の中心を合わせて変換した（ずれは中央値で約100）。表の番号は⑦が2つに分かれて
   いるので、表の⑧以降は1つずつ大きい番号になる（表の⑫＝13 コイル跡地、表の㉙＝31 ゴミ置き場）。
   ★ 2026/11/01 落合さん「32・33・19は消して番号振りなおして」：19 塗料倉庫・32/33 臨時を消し、番号を詰めた
     （20→19 … 31→30、34→31 … 38→35）。続けて「14・25消して振りなおして」：14 資材倉庫・25 集会場（北）を消し
     （15→14 … 24→23、26→24 … 35→33）。さらに「26消して」：26 臨時（20K北）を消し（27→26 … 33→32）。
     11/2「枠がついてないところは削除して番号振りなおして」：エリアの無い13か所を消し、19か所に（16→13、17→14、
     19→15、20→16、21→17、22→18、25→19）。ここのピンの番号も詰めてある。 */
const SITE_MAP = {"boundary":[[879.4,2086.4],[1078.6,1857.8],[1344.5,1734.5],[1827.7,1676.4],[2218.6,1676.4],[2367.2,1752.6],[2542.3,1810.7],[3058.3,1828.8],[3141.2,1828.8],[3300.1,1476.9],[3305.7,1485.6],[2797.2,1485.6],[2797.2,1313.6],[3295.4,1313.6],[3451.8,893.5],[4132.3,893.5],[4132.3,1570.5],[3518.7,1570.5],[3529,1561.8],[3516.8,1590.1],[3438,1811],[3963.4,1811],[4197,1738.1],[6612.1,1738.1],[6593.3,1733.8],[7086.8,1542.2],[7814,1074.2],[8698.7,530],[9524.4,101.2],[10469.2,81.6],[11303.3,81.6],[11295.8,81.6],[14250.3,22.8],[14642,37.9],[17518.5,5299],[15497.5,10309.4],[14498.6,12439.5],[13716.4,12173.6],[9500,11492.2],[3393.9,9759.5],[2827.2,9494],[2097.3,8923.7],[1494.9,8048.6],[1215.3,7138.7],[943.2,4389.4],[1191.1,4381.2],[943.5,4219.3],[1191.1,3876.4],[905.4,3676.4],[848.2,2514.4],[886.3,2523.9],[857.7,2076.2]],"pond":[[9600,7185.7],[10485.2,7680.8],[11189.1,8191.4],[11930.6,8851.7],[11443.7,9675],[10998,10474.3],[10678.1,10375.2],[10633.2,10409.9],[9335.1,10141.3],[9356.5,9447],[9314.6,8926.3],[9272.5,8329.7],[9483.6,8218.7],[9492.7,8019.1],[9507.2,7693.5],[9600,7185.7]],"unlabeled":[[11262.7,9896.5,419.1,247.6],[8586.2,8343.9,28.6,114.3],[5090.5,8772.5,361.9,266.7],[4490.4,5600.7,381,361.9],[2452.1,4924.4,381,323.8],[4442.8,5695.9,866.8,457.2],[12248.8,4141.1,214.8,183]],"buildings":[{"name":"大型仕上工場","x":12266.5,"y":6868.8,"w":2281.8,"h":585.6},{"name":"焼却炉","x":2198.9,"y":4874.6,"w":745.9,"h":250.6}],"shapes":[{"name":"大型製缶工場","points":[[7543.5,4640.1],[11154.5,4649.6],[11198.6,6177.4],[7584.9,6148]]},{"name":"保全工場","points":[[6398.2,6570],[7466.6,6584.3],[7460.9,7168.9],[6392.4,7154.7]]},{"name":"製品第三倉庫","points":[[6470.6,7562.5],[7420.9,7585.3],[7416.1,7854],[6465.8,7831.1]]},{"name":"製品第二倉庫","points":[[6415.1,7093.3],[7488.4,7222.3],[7454.8,7594.3],[6381.5,7465.3]]},{"name":"北作業場","points":[[2036.5,4512.6],[2968.5,4543],[2960.3,4882.1],[2028.2,4851.7]]},{"name":"水処理","points":[[1988.9,5194.1],[2944.6,5196.7],[2942.9,6003.6],[1987.3,6000.9]]},{"name":"塗装工場","points":[[15180.7,5509],[15732.9,5464.2],[15844.3,7333.4],[15292.1,7378.2]]},{"name":"小型検査工場","points":[[14080.8,5409.5],[14495.9,5415.7],[14484.5,6434.2],[14069.4,6427.9]]},{"name":"工作工場","points":[[12935.2,5293.8],[13249.7,5279.5],[13272.1,5947],[12957.5,5961.3]]},{"name":"班長室","points":[[9747.8,3829.3],[10291.8,3869.1],[10280.9,4068.1],[9736.9,4028.3]]},{"name":"西製品倉庫","points":[[8084.3,10584.4],[14636.1,12082.8],[14518.6,12376.6],[10045.4,11473.2],[7981.5,11039.8]]},{"name":"特殊製缶工場","points":[[3561.6,3749.8],[8978.2,3815.2],[8980.1,3601.6],[9038.5,3602.3],[9052.7,2014.5],[8593.9,2008.9],[8593.5,2056.9],[5055.1,2014.1],[5055.9,1927],[4896,1925.1],[4895.3,2012.2],[4662.1,2009.4],[4663.8,1815.5],[4496.5,1813.5],[4494.6,2027],[3577.1,2015.9]]},{"name":"20ｋｇ容器工場","points":[[7277,8386.5],[4740.1,8317.8],[4741.4,8251],[4534.8,8245.4],[4533.5,8312.2],[4030.9,8298.5],[4032.4,8221],[3840.7,8215.8],[3837,8398.8],[3953.6,8440.7],[4028,8442.7],[4011.2,9276],[3845.5,9271.5],[3840.3,9529.9],[4906.8,9558.8],[4905.2,9636.3],[5301.7,9647],[5302.7,9597.5],[5641.4,9606.7],[5642.2,9570],[7252.2,9613.6]]},{"name":"20ｋｇ容器工場","points":[[5302.8,10405.2],[7180.3,10893],[7389,9813.1],[6874.6,9679.9],[6837.7,9866.4],[6372.7,9745.6],[6335.5,9945.4],[5437.6,9711.6]]},{"name":"北製品倉庫Ａ・Ｂ","points":[[1550.7,2023.2],[2470.9,2011.1],[2472.4,2165],[2961.5,2158.6],[2977.1,3761],[1707.8,3777.7],[1700.3,3005.7],[1560.2,3007.5]]},{"name":"特殊容器工場","points":[[4415.3,4490.5],[5657.6,4543.4],[5632.5,5335.8],[5492.4,5329.9],[5484.4,5582.7],[5624.5,5588.7],[5617.1,5820.9],[5469.1,5814.6],[5467.5,5867],[5615.4,5873.3],[5602.9,6267.2],[5009.3,6242],[5011.9,6162.3],[4215.2,6128.4],[4229.1,5691.2],[4290.2,5693.8],[4306,5197.4],[4392.8,5201.1]]},{"name":"50ｋｇ容器工場","points":[[2263.6,6279.4],[2605.2,6288],[2602.9,6407.5],[5127.3,6471.2],[5123.8,6662.3],[5322.7,6667.3],[5324,6597.9],[6082.3,6617],[6058.5,7885.1],[5850.1,7879.8],[5851.3,7819],[5102.4,7800.1],[5101.5,7850.1],[3551.1,7810.9],[3548.9,7930.3],[3398.8,7926.6],[3400.8,7818],[2477.4,7794.7],[2482.1,7545],[2298.2,7540.4],[2251.4,6928.7],[2493.6,6934.8],[2500.1,6585.2],[2366.8,6581.8],[2368.1,6512.4],[2259.3,6509.6]]},{"name":"電気","points":[[8748.1,917.6],[8743.1,1488.2],[9364.7,1495.5],[9364.2,1552.3],[9817.7,1535.3],[9800.4,517],[9363.3,604.6],[9360.5,924.7]]},{"name":"アーム工場","points":[[9670.8,2049.5],[11129.8,2085.8],[11131.9,2000.8],[11367.2,2008.5],[11374.9,3885.7],[9694.1,3742.4]]},{"name":"酸洗工場","points":[[3310.1,6133.3],[3324.7,5707.3],[3310.1,5619.2],[3295.4,4576.2],[4031.9,4568.7],[4073.9,6089.3]]},{"name":"大型検査工場","points":[[12815.5,2881],[13117.6,2882.9],[13116.3,3149.7],[13418.3,3151.6],[13415.4,3760],[14126.2,3764.5],[14122.7,4535.1],[12807.9,4526.9]]},{"name":"材料・容器置場","points":[[15397,1542.4],[17232.6,5589.6],[16695.9,5915.9],[14803.6,1697.8],[15239.9,1526]]},{"name":"第５倉庫","points":[[13961.1,10377.6],[13555.9,11259.3],[13815.1,11422.7],[13792.2,11474.4],[13935.3,11563.6],[14363.5,10631.9]]},{"name":"新事務所","points":[[8304.7,8263.4],[8936.3,8307.4],[8965.8,9664.9],[9147.6,9673.9],[9134.4,10030.5],[8963.5,10022],[8947.9,10443.5],[8370,10414.7]]},{"name":"第二原料倉庫","points":[[12476.6,9277],[12888,9497.3],[12212.2,10878.2],[11786.2,10657.9]]},{"name":"コンテナ倉庫","points":[[13196.7,9907.3],[13547.8,10169.1],[12991.9,11165.4],[12642.7,10903.6]]},{"name":"守衛室","points":[[16287.5,7682.1],[16516.4,7845.4],[16289.3,8274.2],[16060.4,8110.9]]},{"name":"検収倉庫","points":[[14497.6,8927.9],[14717.2,8505.6],[15829.9,9282.7],[15610.4,9707.2]]},{"name":"北プラットホーム","points":[[1067.1,4500.1],[1277.4,4485],[1382.2,6319.3],[1173.7,6334.7]]}],"markers":{"1":{"x":2772.4,"y":3020.6},"2":{"x":2373.1,"y":5512.4},"3":{"x":3879.9,"y":6999.1},"4":{"x":5182.2,"y":8776.4},"5":{"x":5693.7,"y":5161.0},"6":{"x":4934.4,"y":6253.4},"7":{"x":7743.6,"y":5265.3},"8":{"x":8668.7,"y":5265.3},"9":{"x":9522.5,"y":5265.3},"10":{"x":10447.6,"y":5265.3},"11":{"x":12906.8,"y":10514.6},"12":{"x":8286.9,"y":9274.9},"13":{"x":11674.2,"y":10703.9},"14":{"x":12491.2,"y":10613.9},"15":{"x":13471.6,"y":9811.4},"16":{"x":14355.4,"y":8824.3},"17":{"x":6502.9,"y":7510.5},"18":{"x":13189.0,"y":8342.4},"19":{"x":9284.4,"y":7176.6}}};

/* 置場の混み具合の色。元アプリと同じ4段（色だけにせず、凡例と明細で文字でも出す） */
const SITE_LEVEL = {
  over:  { fill: "#e0392c", label: "満杯（100%〜）" },
  warn:  { fill: "#f2a30f", label: "満杯に近い（80%〜）" },
  ok:    { fill: "#2f9e58", label: "余裕あり" },
  empty: { fill: "#9aa2af", label: "収容数なし・空" },
};
function siteLevel_(r) {
  const hasMax = (r.sizes || []).some((s) => s.max > 0);
  if (!hasMax) return "empty";
  return r.率 >= 1 ? "over" : r.率 >= 0.8 ? "warn" : "ok";
}
function siteBldgKind_(name) {
  if (name.indexOf("倉庫") !== -1 || name.indexOf("置場") !== -1) return "warehouse";
  if (name.indexOf("事務所") !== -1 || name.indexOf("室") !== -1) return "office";
  return "factory";
}
const SITE_BLDG_STYLE = {
  factory:   { fill: "#ffffff", stroke: "#45566e", roof: "#c7ccd6" },
  warehouse: { fill: "#e7eff9", stroke: "#3d5a80", roof: "#b7cbe8" },
  office:    { fill: "#fdf5e4", stroke: "#9c7a3c", roof: "#e8cf9e" },
};
function siteLabelSize_(w, h, name, tall) {
  const fit = ((tall ? h : w) / name.length) * 0.85;
  return Math.max(40, Math.min(145, fit));
}
function siteTransform_(cx, cy, o) {
  if (!o) return undefined;
  return "translate(" + (o.dx || 0) + "," + (o.dy || 0) + ") translate(" + cx + "," + cy + ") " +
    "rotate(" + (o.rotation || 0) + ") scale(" + (o.sx != null ? o.sx + "," + (o.sy != null ? o.sy : o.sx) : (o.scale || 1)) + ") translate(" + (-cx) + "," + (-cy) + ")";
}

/* ===== 野外置場の敷地図 =====
   ★ 今までは「敷地レイアウト図を開く」で元の屋外在庫管理アプリを別に開いていた。
     同じ図（建屋・池・敷地の線）をダッシュボードの中に描き、置場ごとのピンを
     混み具合の色で出す。ピンを押すとその置場の本数が下に出る。
     建屋の位置の手直しは今までどおり元アプリで。
   ★ 2026/11/01 落合さん「野外置場の所をもっとちゃんと」：
     ・ピンを押すと置場の中身（ロットの容器番号・番号なしの本数・この1週間の動き）が出て、
       そこから「ここから移動」「入込場へ持ち出し」「本数を直す」ができる。
     ・ピンの位置もここで直せる（「ピンの位置を直す」→地図を押す）。地図X/Yに保存する。
       位置の保存は変更履歴に残さない（元アプリのドラッグと同じ）。
     ・拡大すると、ピンの下に今ある本数を出す。 */
function SiteMap({ locations, site, onOpen, inYard, moves, onMoveFrom, onPlace }) {
  const VB = { x: -300, y: -300, w: 18400, h: 12700 };
  const [sel, setSel] = useState(null);
  const [placing, setPlacing] = useState(null);   // ピンを置き直している置場の番号
  const [zoom, setZoom] = useState({ x: VB.x, y: VB.y, s: 1 });
  const [pxW, setPxW] = useState(360);
  const svgRef = React.useRef(null);
  const gest = React.useRef({ mode: null, moved: 0, px: 0, py: 0, d0: 0, z0: null, live: null, raf: 0 });
  const MAX = 8;

  useEffect(() => {
    const measure = () => { const el = svgRef.current; if (el) setPxW(el.getBoundingClientRect().width || 360); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const overrides = (site && site.overrides) || {};
  const zones = (site && site.zones) || [];
  const extra = (site && site.extra) || [];
  /* ★ 2026/11/01 落合さん「エリア囲んでわかりやすくしたい」：置場容量シートの「エリア」（角の座標）が
       あれば、ピンの代わりに置場を囲んで混み具合の色で塗り、真ん中に番号を出す。無ければ今までどおりピン。 */
  const placed = [], unplaced = [], areas = [];
  (locations || []).forEach((r) => {
    if (r.area && r.area.length >= 3) {
      const cx = r.area.reduce((a, p) => a + p[0], 0) / r.area.length, cy = r.area.reduce((a, p) => a + p[1], 0) / r.area.length;
      areas.push({ r, c: { x: cx, y: cy } });
      return;
    }
    const pos = (r.mapX != null && r.mapY != null) ? { x: r.mapX, y: r.mapY } : SITE_MAP.markers[r.no];
    if (pos) placed.push({ r, pos }); else unplaced.push(r);
  });

  const clamp = (x, y, s) => {
    s = Math.min(Math.max(s, 1), MAX);
    const w = VB.w / s, h = VB.h / s;
    return { x: Math.min(Math.max(x, VB.x), VB.x + VB.w - w), y: Math.min(Math.max(y, VB.y), VB.y + VB.h - h), s };
  };
  const vbOf = (z) => z.x + " " + z.y + " " + (VB.w / z.s) + " " + (VB.h / z.s);
  // ピンは画面の上でいつも同じくらいの大きさ（指で押せる大きさ）にする
  const unitPerPx = (VB.w / zoom.s) / (pxW || 360);
  const pinR = Math.max(150, 11 * unitPerPx);

  const write = (z) => {
    const g = gest.current;
    g.live = z;
    if (g.raf) return;
    g.raf = requestAnimationFrame(() => {
      g.raf = 0;
      if (svgRef.current && g.live) svgRef.current.setAttribute("viewBox", vbOf(g.live));
    });
  };
  const toVb = (cx, cy, z) => {
    const rect = svgRef.current.getBoundingClientRect();
    return { x: z.x + (cx - rect.left) * (VB.w / z.s) / rect.width, y: z.y + (cy - rect.top) * (VB.h / z.s) / rect.height };
  };
  const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const onTouchStart = (e) => {
    const g = gest.current, t = e.touches;
    g.moved = 0; g.z0 = g.live || zoom; g.live = g.z0;
    if (t.length === 2) { g.mode = "pinch"; g.d0 = dist(t[0], t[1]);
      g.anchor = toVb((t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2, g.z0); }
    else if (t.length === 1) { g.mode = "pan"; g.px = t[0].clientX; g.py = t[0].clientY; }
  };
  const onTouchMove = (e) => {
    const g = gest.current, t = e.touches;
    if (g.mode === "pinch" && t.length === 2 && g.d0 > 0) {
      g.moved = 999;
      const s = Math.min(Math.max(g.z0.s * dist(t[0], t[1]) / g.d0, 1), MAX);
      const rect = svgRef.current.getBoundingClientRect();
      const mx = (t[0].clientX + t[1].clientX) / 2, my = (t[0].clientY + t[1].clientY) / 2;
      write(clamp(g.anchor.x - (mx - rect.left) * (VB.w / s) / rect.width, g.anchor.y - (my - rect.top) * (VB.h / s) / rect.height, s));
    } else if (g.mode === "pan" && t.length === 1) {
      const dx = t[0].clientX - g.px, dy = t[0].clientY - g.py;
      g.moved += Math.abs(dx) + Math.abs(dy); g.px = t[0].clientX; g.py = t[0].clientY;
      const z = g.live || zoom;
      if (z.s > 1) { const u = (VB.w / z.s) / svgRef.current.getBoundingClientRect().width; write(clamp(z.x - dx * u, z.y - dy * u, z.s)); }
    }
  };
  const onTouchEnd = (e) => {
    const g = gest.current;
    if (e.touches.length > 0) return;
    if (g.live && (g.live.x !== zoom.x || g.live.y !== zoom.y || g.live.s !== zoom.s)) setZoom(g.live);
    g.mode = null; g.live = null;
  };
  // 動かしたあとの指離れをピンのタップにしない
  const onClickCapture = (e) => { if (gest.current.moved > 8) { e.stopPropagation(); e.preventDefault(); gest.current.moved = 0; } };
  const zoomBy = (k) => setZoom((z) => { const c = { x: z.x + VB.w / z.s / 2, y: z.y + VB.h / z.s / 2 }; const s = z.s * k;
    return clamp(c.x - VB.w / s / 2, c.y - VB.h / s / 2, s); });
  const zoomTo = (p) => { const s = Math.max(zoom.s, 3); setZoom(clamp(p.x - VB.w / s / 2, p.y - VB.h / s / 2, s)); };
  // ピンの置き直し中に地図を押したら、そこを新しい位置にする
  const onMapClick = (e) => {
    if (placing == null || !onPlace || !svgRef.current) return;
    const p = toVb(e.clientX, e.clientY, zoom);
    onPlace(placing, Math.round(p.x), Math.round(p.y));
    setSel(placing); setPlacing(null);
  };
  const placingRec = placing != null ? (locations || []).find((r) => String(r.no) === String(placing)) : null;

  const selRec = sel != null ? (locations || []).find((r) => String(r.no) === String(sel)) : null;
  const counts = { over: 0, warn: 0, ok: 0, empty: 0 };
  (locations || []).forEach((r) => { counts[siteLevel_(r)]++; });

  return (
    <div>
      {placingRec && (
        <div data-placing="1" className="flex items-center gap-2 mb-2 px-3 py-2 rounded-md text-[12px] font-semibold" style={{ background: "#fef3c7", color: "#b45309" }}>
          「{placingRec.no} {placingRec.name}」の場所を地図で押してください（拡大してから押すと正確です）
          <button onClick={() => setPlacing(null)} className="ml-auto px-2 py-0.5 rounded bg-white text-slate-600 text-[11px]">やめる</button>
        </div>
      )}
      <div style={{ borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0", touchAction: zoom.s > 1 ? "none" : "pan-y" }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}
        onClickCapture={onClickCapture}>
        <svg ref={svgRef} viewBox={vbOf(zoom)} preserveAspectRatio="xMidYMid meet" onClick={onMapClick}
          style={{ width: "100%", height: "auto", display: "block", background: "#dbead2", cursor: placing != null ? "crosshair" : undefined }}>
          <rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill="#dbead2" />
          <polygon points={SITE_MAP.boundary.map((p) => p.join(",")).join(" ")} fill="#eee6c8" stroke="#b1552a" strokeWidth="30" strokeLinejoin="round" />
          <polygon points={SITE_MAP.pond.map((p) => p.join(",")).join(" ")} fill="#a9cbe8" stroke="#6f9dc4" strokeWidth="18" />
          {SITE_MAP.unlabeled.map((u, i) => (
            <rect key={"u" + i} x={u[0]} y={u[1]} width={u[2]} height={u[3]} fill="#c9d6e8" stroke="#7c8ea8" strokeWidth="10" />
          ))}
          {SITE_MAP.buildings.map((b, i) => {
            const st = SITE_BLDG_STYLE[siteBldgKind_(b.name)], cx = b.x + b.w / 2, cy = b.y + b.h / 2, tall = b.h > b.w * 1.3;
            return (
              <g key={"b" + i} transform={siteTransform_(cx, cy, overrides["rect:" + i])}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={st.fill} stroke={st.stroke} strokeWidth="22" />
                <rect x={b.x} y={b.y} width={b.w} height={Math.min(b.h * 0.24, 130)} fill={st.roof} />
                <text x={cx} y={cy} dominantBaseline="central" textAnchor="middle" fill="#4b5563" fontWeight="600"
                  fontSize={siteLabelSize_(b.w, b.h, b.name, tall)} transform={tall ? "rotate(-90 " + cx + " " + cy + ")" : undefined}>{b.name}</text>
              </g>
            );
          })}
          {SITE_MAP.shapes.map((b, i) => {
            const xs = b.points.map((p) => p[0]), ys = b.points.map((p) => p[1]);
            const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tall = (y1 - y0) > (x1 - x0) * 1.3;
            const st = SITE_BLDG_STYLE[siteBldgKind_(b.name)];
            return (
              <g key={"s" + i} transform={siteTransform_(cx, cy, overrides["shape:" + i])}>
                <polygon points={b.points.map((p) => p.join(",")).join(" ")} fill={st.fill} stroke={st.stroke} strokeWidth="22" />
                <text x={cx} y={cy} dominantBaseline="central" textAnchor="middle" fill="#4b5563" fontWeight="600"
                  fontSize={siteLabelSize_(x1 - x0, y1 - y0, b.name, tall)} transform={tall ? "rotate(-90 " + cx + " " + cy + ")" : undefined}>{b.name}</text>
              </g>
            );
          })}
          {/* 後から足した建物（シート「敷地図の建物」。集会場など） */}
          {extra.map((b, i) => {
            const xs = b.points.map((p) => p[0]), ys = b.points.map((p) => p[1]);
            const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
            const cx = b.points.reduce((a, p) => a + p[0], 0) / b.points.length, cy = b.points.reduce((a, p) => a + p[1], 0) / b.points.length;
            const tall = (y1 - y0) > (x1 - x0) * 1.3, st = SITE_BLDG_STYLE[siteBldgKind_(b.name)];
            return (
              <g key={"x" + i} data-extra={b.name}>
                <polygon points={b.points.map((p) => p.join(",")).join(" ")} fill={st.fill} stroke={st.stroke} strokeWidth="22" />
                <text x={cx} y={cy} dominantBaseline="central" textAnchor="middle" fill="#4b5563" fontWeight="600"
                  fontSize={siteLabelSize_(x1 - x0, y1 - y0, b.name, tall)} transform={tall ? "rotate(-90 " + cx + " " + cy + ")" : undefined}>{b.name}</text>
              </g>
            );
          })}
          {zones.map((z) => {
            const cx = z.x + z.w / 2, cy = z.y + z.h / 2, tall = z.h > z.w * 1.3;
            return (
              <g key={"z" + z.id} transform={siteTransform_(cx, cy, overrides["zone:" + z.id])}>
                <rect x={z.x} y={z.y} width={z.w} height={z.h} fill="rgba(99,102,241,0.1)" stroke="#6366f1" strokeWidth="26" strokeDasharray="60 40" />
                <text x={cx} y={cy} dominantBaseline="central" textAnchor="middle" fill="#4338ca" fontWeight="700"
                  fontSize={siteLabelSize_(z.w, z.h, z.name || "", tall)} transform={tall ? "rotate(-90 " + cx + " " + cy + ")" : undefined}>{z.name}</text>
              </g>
            );
          })}
          {/* 置場の囲み（エリア）。混み具合の色で薄く塗る。真ん中の丸に番号 */}
          {areas.map(({ r }) => {
            const lv = SITE_LEVEL[siteLevel_(r)], on = String(sel) === String(r.no);
            return (
              <polygon key={"a" + r.no} data-area={r.no} points={r.area.map((p) => p.join(",")).join(" ")}
                fill={lv.fill} fillOpacity={on ? 0.42 : 0.26} stroke={on ? "#0f172a" : lv.fill}
                strokeWidth={Math.max(18, (on ? 3 : 2) * unitPerPx)} strokeLinejoin="round"
                onClick={() => { if (placing == null) setSel(on ? null : r.no); }} style={{ cursor: "pointer" }} />
            );
          })}
          {areas.map(({ r, c }) => {
            const lv = SITE_LEVEL[siteLevel_(r)], on = String(sel) === String(r.no);
            const total = (r.a20 || 0) + (r.a30 || 0) + (r.a50 || 0), R = pinR * 0.9;
            return (
              /* ★ 11/2 落合さん「ピン消して」：囲みの真ん中は丸（ピン）にせず、番号の文字だけ */
              <g key={"ab" + r.no} data-pin={r.no} onClick={() => { if (placing == null) setSel(on ? null : r.no); }} style={{ cursor: "pointer" }}>
                <text x={c.x} y={c.y} dominantBaseline="central" textAnchor="middle" fill="#0f172a" fontWeight="800"
                  stroke="#fff" strokeWidth={R * 0.22} paintOrder="stroke" fontSize={R * 1.25}>{r.no}</text>
                {zoom.s >= 2.5 && (
                  <text x={c.x} y={c.y + R * 1.9} textAnchor="middle" fill="#0f172a" fontWeight="700"
                    stroke="#fff" strokeWidth={R * 0.2} paintOrder="stroke" fontSize={R * 0.85}>{r.name} {vizComma(total)}本</text>
                )}
              </g>
            );
          })}
          {/* 押したピンは最後に描く（重なっていても一番上に出す） */}
          {placed.slice().sort((a, b) => (String(a.r.no) === String(sel) ? 1 : 0) - (String(b.r.no) === String(sel) ? 1 : 0)).map(({ r, pos }) => {
            const lv = SITE_LEVEL[siteLevel_(r)], on = String(sel) === String(r.no);
            const cy = pos.y - pinR * 1.5;
            const total = (r.a20 || 0) + (r.a30 || 0) + (r.a50 || 0);
            return (
              <g key={"m" + r.no} data-pin={r.no} onClick={() => { if (placing == null) setSel(on ? null : r.no); }} style={{ cursor: "pointer" }}>
                <ellipse cx={pos.x} cy={pos.y + 14} rx={pinR * 0.5} ry={pinR * 0.2} fill="rgba(16,24,40,0.28)" />
                <polygon points={(pos.x - pinR * 0.55) + "," + (cy + pinR * 0.7) + " " + (pos.x + pinR * 0.55) + "," + (cy + pinR * 0.7) + " " + pos.x + "," + pos.y} fill={lv.fill} />
                <circle cx={pos.x} cy={cy} r={pinR} fill={lv.fill} stroke={on ? "#0f172a" : "#fff"} strokeWidth={on ? pinR * 0.22 : pinR * 0.09} />
                <text x={pos.x} y={cy} dominantBaseline="central" textAnchor="middle" fill="#fff" fontWeight="700"
                  fontSize={pinR * (String(r.no).length > 1 ? 0.95 : 1.15)}>{r.no}</text>
                {zoom.s >= 2.5 && (
                  <text x={pos.x} y={pos.y + pinR * 0.9} textAnchor="middle" fill="#0f172a" fontWeight="700"
                    stroke="#fff" strokeWidth={pinR * 0.18} paintOrder="stroke" fontSize={pinR * 0.8}>{vizComma(total)}本</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center gap-2 mt-2">
        <button onClick={() => zoomBy(1 / 1.6)} disabled={zoom.s <= 1}
          className="px-3 py-1 rounded-md text-sm font-bold bg-slate-100 text-slate-700">－</button>
        <button onClick={() => zoomBy(1.6)} disabled={zoom.s >= MAX}
          className="px-3 py-1 rounded-md text-sm font-bold bg-slate-100 text-slate-700">＋</button>
        {zoom.s > 1 && (
          <button onClick={() => setZoom({ x: VB.x, y: VB.y, s: 1 })}
            className="px-2 py-1 rounded-md text-xs font-semibold text-slate-600 bg-slate-100">全体に戻す</button>
        )}
        <span className="text-[10px] text-slate-400 ml-auto">置場を押すと中身。2本指で拡大</span>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-600">
        {Object.keys(SITE_LEVEL).map((k) => (
          <span key={k} className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full inline-block" style={{ background: SITE_LEVEL[k].fill }} />
            {SITE_LEVEL[k].label} {counts[k]}
          </span>
        ))}
      </div>

      {selRec && (
        <div className="mt-2">
          <YardPlaceDetail loc={selRec} inYard={inYard} moves={moves} onMoveFrom={onMoveFrom}
            onEdit={onOpen} onPlacePin={onPlace ? (r) => { setPlacing(r.no); } : null}
            onClose={() => setSel(null)} />
        </div>
      )}

      {unplaced.length > 0 && (
        <div className="mt-2 text-[11px] text-slate-500">
          地図に位置が無い置場：
          {unplaced.map((r) => (
            <button key={"n" + r.no} data-unplaced={r.no} onClick={() => { setSel(r.no); if (onPlace) setPlacing(r.no); }}
              className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{r.no} {r.name}</button>
          ))}
          <span className="block text-[10px] text-slate-400 mt-0.5">押してから地図の上の場所を押すと、ピンを置けます</span>
        </div>
      )}
    </div>
  );
}

/* ---------- 在庫の動き（移動・入込場への持ち出し・廃棄） ----------
   ★ 2026/10/26 落合さん。置場の本数は置場容量シートが正のまま、動かした記録を作業記録に足していく。
     生産からの入庫は「生産の流れ」で置いたときに自動で記録される（ここでは入れない。二重になるため）。 */
/* ★ 廃棄は入れない（10/27 落合さん「廃棄はログあるよ」）。廃却・欠番は本社の書類が
     Drive の「永久欠番・廃却」フォルダにあるので、ここで二重に記録しない。 */
const MOVE_KINDS = [["移動", "置場の移動"], ["持ち出し", "入込場へ持ち出し"]];
const MOVE_SIZES = ["20kg", "30kg", "50kg"];
const MOVE_TONE = { 入庫: ["#dbeafe", "#1d4ed8"], 移動: ["#ede9fe", "#6d28d9"], 持ち出し: ["#fef3c7", "#b45309"], 廃棄: ["#fee2e2", "#b91c1c"], 棚卸: ["#dcfce7", "#15803d"] };

/* ---------- 置場の中身（2026/11/01 落合さん「野外置場の所をもっとちゃんと作りたい」） ----------
   ★ 置場を押したら「何が何本あるか」を出す。ロットで置いたもの（容器番号が分かる）と、
     ロットに無いもの（前からある在庫など。番号は分からない）を分けて出す。
     番号なし＝置場の本数−その置場に残っているロットの残り。マイナスになったら、
     置場の本数かロットのどちらかがずれているので、数え直しを促す。 */
const PLACE_SIZES = [["20kg", "a20", "m20"], ["30kg", "a30", "m30"], ["50kg", "a50", "m50"]];
function yardPlaceContents_(loc, inYard) {
  const lots = (inYard || []).filter((x) => String(x.no) === String(loc.no));
  const sizes = PLACE_SIZES.map(([sz, ak, mk]) => {
    const inLots = lots.filter((x) => x.size === sz).reduce((s, x) => s + (x.left || 0), 0);
    const have = loc[ak] || 0;
    return { size: sz, have, max: loc[mk] || 0, inLots, other: have - inLots };
  }).filter((s) => s.have > 0 || s.inLots > 0 || s.max > 0);
  return { lots, sizes };
}
/* 作業記録の「元・先」は「7 大型製缶」の形。頭の番号で置場を当てる */
/* ロットの番号の出し方。出荷・入込場で出た番号を除いた「まだ置場にある番号」があればそれを出す（11/2）。
   例 HEP82101〜82230・82300〜82500 */
function lotNosLabel_(x) {
  const w = String(x.from || "").length;
  const pad = (n) => { let t = String(n); while (t.length < w) t = "0" + t; return t; };
  if (x.rest && x.rest !== "-") {
    return x.pre + x.rest.split(",").map((p) => { const [a, b] = p.split("-"); return a === b ? pad(a) : pad(a) + "〜" + pad(b); }).join("・");
  }
  return x.pre + x.from + "〜" + x.to;
}
function placeNoOf_(text) { return String(text || "").trim().split(/\s+/)[0]; }
function yardPlaceMoves_(no, moves) {
  return ((moves && moves.rows) || []).filter((r) =>
    placeNoOf_(r.from) === String(no) || placeNoOf_(r.to) === String(no));
}
const LOT_STATE_TONE = { 未受検: ["#fef3c7", "#b45309"], 受検済: ["#e0f2fe", "#0369a1"], 入庫済: ["#dcfce7", "#15803d"], 出荷済: ["#e2e8f0", "#475569"] };

/* 11/3 落合さん「これ細かくいらない」：直近7日の動きで、同じ日・同じサイズ・同じ置場への入庫（ロットごと）を1行にまとめる。
   取消のある動き（移動・持ち出し・廃棄）と取り消した行はまとめない（純関数） */
function moveGroups_(rows) {
  const out = [], idx = {};
  (rows || []).forEach((r) => {
    if (r.kind !== "入庫" || r.canceled) { out.push({ key: "r" + r.id, rows: [r] }); return; }
    const k = String(r.at || "").slice(0, 10) + "|" + r.size + "|" + (r.from || "") + "|" + (r.to || "");
    if (idx[k] != null) { out[idx[k]].rows.push(r); return; }
    idx[k] = out.length;
    out.push({ key: "g" + k, rows: [r] });
  });
  return out;
}

function YardPlaceDetail({ loc, inYard, moves, onMoveFrom, onEdit, onPlacePin, onClose }) {
  const c = yardPlaceContents_(loc, inYard);
  // 同じ日・同じ置場への入庫（ロットごと）は1行にまとめる（moveGroups_）
  const recent = moveGroups_(yardPlaceMoves_(loc.no, moves)).slice(0, 5).map((g) =>
    Object.assign({}, g.rows[0], { id: g.key, qty: g.rows.reduce((a, x) => a + (Number(x.qty) || 0), 0),
      name: g.rows.length > 1 ? "ロット" + g.rows.length + "件" : g.rows[0].name }));
  const lv = SITE_LEVEL[siteLevel_(loc)];
  const canOut = (loc.a20 || 0) > 0 || (loc.a50 || 0) > 0;
  const canMove = (loc.a20 || 0) + (loc.a30 || 0) + (loc.a50 || 0) > 0;
  const md = (s) => { s = String(s || ""); return s.length >= 10 ? Number(s.slice(5, 7)) + "/" + Number(s.slice(8, 10)) : s; };
  const btn = "px-3 py-1.5 rounded-md text-xs font-semibold";
  return (
    <div data-place-detail={loc.no} className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="text-sm font-bold" style={{ color: VIZ.ink }}>{loc.no} {loc.name}</span>
        <span className="text-[11px] text-slate-500">{loc.position}</span>
        <span className="text-[11px] font-semibold ml-auto" style={{ color: lv.fill }}>{loc.状態 || lv.label}</span>
      </div>
      {loc.屋内 && <div className="text-[11px] mt-1" style={{ color: "#6d28d9" }}>屋内・本数はヤードマップ（入込場）の区画から自動（野外の合計には入れません）</div>}

      {c.sizes.length === 0 && <p className="text-xs text-slate-500 mt-1">本数も収容数も入っていません。</p>}
      {c.sizes.map((s) => {
        const rate = s.max > 0 ? s.have / s.max : null;
        return (
          <div key={s.size} className="mt-1.5">
            <div className="flex items-center gap-2 text-xs tabular-nums">
              <span className="w-10 text-slate-500">{s.size}</span>
              <span className="font-bold" style={{ color: VIZ.ink }}>{vizComma(s.have)}本</span>
              <span className="text-slate-400">/ {s.max > 0 ? vizComma(s.max) : "—"}</span>
              <span className="flex-1 h-1.5 rounded-full" style={{ background: "#e2e8f0" }}>
                <span className="block h-1.5 rounded-full" style={{ width: Math.min(100, Math.round((rate || 0) * 100)) + "%",
                  background: (rate || 0) >= 1 ? "#dc2626" : (rate || 0) >= 0.8 ? "#f59e0b" : VIZ.s1 }} />
              </span>
              <span className="w-9 text-right text-slate-500">{rate == null ? "—" : Math.round(rate * 100) + "%"}</span>
            </div>
            <div className="text-[11px]" style={{ color: VIZ.ink2, paddingLeft: 48 }}>
              ロット {vizComma(s.inLots)}本
              {s.other >= 0
                ? "・番号なし（前からの在庫など） " + vizComma(s.other) + "本"
                : <span style={{ color: "#b45309" }}>　※ロットの残りが置場の本数より {vizComma(-s.other)}本 多い（どちらかがずれています）</span>}
            </div>
          </div>
        );
      })}

      <div className="mt-2 pt-2 border-t border-slate-100">
        <div className="text-[11px] font-semibold mb-1" style={{ color: NAVY }}>ここにあるロット（古い順）</div>
        {c.lots.length === 0 && <p className="text-[11px] text-slate-500">生産の流れで置いたロットはありません。</p>}
        {c.lots.map((x) => (
          <div key={x.id} data-place-lot="1" className="flex items-baseline flex-wrap py-0.5" style={{ columnGap: 8 }}>
            <span className="text-[12px] tabular-nums font-semibold" style={{ color: VIZ.ink }}>{lotNosLabel_(x)}</span>
            <span className="text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>{x.size} 残り{vizComma(x.left)}{x.left !== x.n ? "/" + vizComma(x.n) : ""}本</span>
            <span className="text-[10px] px-1 rounded" style={{ background: (LOT_STATE_TONE[x.state] || LOT_STATE_TONE.出荷済)[0], color: (LOT_STATE_TONE[x.state] || LOT_STATE_TONE.出荷済)[1] }}>{x.state}</span>
            <span className="text-[10px] text-slate-500">{md(x.day)} {x.name}{x.counted ? "" : "（置場の本数には入らないサイズ）"}</span>
          </div>
        ))}
      </div>

      {recent.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-100">
          <div className="text-[11px] font-semibold mb-1" style={{ color: NAVY }}>この1週間の動き</div>
          {recent.map((r) => (
            <div key={r.id} className="text-[11px] tabular-nums" style={{ color: VIZ.ink2, opacity: r.canceled ? 0.5 : 1 }}>
              {md(r.at)} {r.kind} {r.size} {r.qty}本　{r.from || "生産"} → {r.to}　{r.name}{r.canceled ? "（取消）" : ""}
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2 mt-3 flex-wrap">
        {onMoveFrom && canMove && <button data-place-act="move" onClick={() => onMoveFrom("移動", loc)} className={btn + " text-white"} style={{ background: NAVY }}>ここから移動</button>}
        {onMoveFrom && canOut && <button data-place-act="out" onClick={() => onMoveFrom("持ち出し", loc)} className={btn + " text-white"} style={{ background: "#b45309" }}>入込場へ持ち出し</button>}
        {onEdit && <button data-place-act="edit" onClick={() => onEdit(loc)} className={btn + " text-slate-700 bg-slate-100"}>本数を直す</button>}
        {onPlacePin && !(loc.area && loc.area.length >= 3) && <button data-place-act="pin" onClick={() => onPlacePin(loc)} className={btn + " text-slate-700 bg-slate-100"}>ピンの位置を直す</button>}
        {onClose && <button onClick={onClose} className={btn + " text-slate-500 bg-slate-100"}>閉じる</button>}
      </div>
    </div>
  );
}

function StockMoveCard({ locations, staff, worker, onWorker, moves, onMove, onCancel, saving, msg, preset }) {
  const [kind, setKind] = useState("移動");
  const [size, setSize] = useState("50kg");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [qty, setQty] = useState("");
  const [memo, setMemo] = useState("");
  const [openGroup, setOpenGroup] = useState(null);   // まとめた入庫を開いているか
  // 敷地図・置場の中身の「ここから移動」「入込場へ持ち出し」から、種類・サイズ・元を入れた状態で開く
  useEffect(() => {
    if (!preset || !preset.n) return;
    setKind(preset.kind); setSize(preset.size); setFrom(String(preset.from)); setTo(""); setQty(""); setMemo("");
  }, [preset && preset.n]);
  const names = ((staff && staff.staff) || []).map((x) => x.名前);
  const knownWorker = worker && names.indexOf(worker) >= 0;
  const key = { "20kg": "a20", "30kg": "a30", "50kg": "a50" }[size];
  const mkey = { "20kg": "m20", "30kg": "m30", "50kg": "m50" }[size];
  const locs = locations || [];
  const fromOpts = locs.filter((r) => (r[key] || 0) > 0);
  const toOpts = locs.filter((r) => String(r.no) !== String(from) && ((r[mkey] || 0) > 0 || (r[key] || 0) > 0));
  const src = locs.find((r) => String(r.no) === String(from));
  const dst = locs.find((r) => String(r.no) === String(to));
  const n = Number(String(qty).replace(/[^\d]/g, "")) || 0;
  const yardTo = size === "50kg" ? "50k入込場" : size === "20kg" ? "20k入込場" : "";
  const sizes = kind === "持ち出し" ? ["20kg", "50kg"] : MOVE_SIZES;
  const problem = !knownWorker ? "上の「記録する人」で名前を選んでください"
    : !from ? "どの置場からかを選んでください"
    : src && n > (src[key] || 0) ? "「" + src.no + " " + src.name + "」の" + size + "は " + (src[key] || 0) + "本しかありません"
    : kind === "移動" && !to ? "どの置場へかを選んでください"
    : !n ? "本数を入れてください"
    : kind === "廃棄" && !memo.trim() ? "廃棄の理由を書いてください" : "";
  const summary = src ? src.no + " " + src.name + " → " + (kind === "移動" ? (dst ? dst.no + " " + dst.name : "？") : kind === "持ち出し" ? yardTo : "廃棄") + "　" + size + " " + (n || "？") + "本" : "";
  const submit = () => {
    if (problem || saving) return;
    onMove({ kind, size, qty: n, from, to: kind === "移動" ? to : "", memo: memo.trim(), name: worker }, () => { setQty(""); setMemo(""); });
  };
  const chip = (on) => ({ background: on ? NAVY : "#f1f5f9", color: on ? "#fff" : VIZ.ink2, border: "none" });
  const rows = (moves && moves.rows) || [];
  const totals = (moves && moves.totals) || {};
  const md = (at) => { const s = String(at || ""); return s.length >= 16 ? Number(s.slice(5, 7)) + "/" + Number(s.slice(8, 10)) + " " + s.slice(11, 16) : s; };
  const MSG = { ok: ["#dcfce7", "#15803d"], info: ["#e0f2fe", "#0369a1"], warn: ["#fef3c7", "#b45309"], error: ["#fee2e2", "#b91c1c"] };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-semibold" style={{ color: NAVY }}>記録する人</span>
        <select value={knownWorker ? worker : ""} onChange={(e) => onWorker(e.target.value)}
          className="text-sm px-2 py-1 rounded-md border bg-white" style={{ minWidth: 140, borderColor: knownWorker ? "#cbd5e1" : "#f59e0b", borderWidth: knownWorker ? 1 : 2 }}>
          <option value="">— 名前を選ぶ —</option>
          {names.map((nm) => <option key={nm} value={nm}>{nm}</option>)}
        </select>
        {names.length === 0 && <span className="text-[11px] text-slate-500">名前は「出荷」タブの「名前を足す」で入れられます</span>}
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {MOVE_KINDS.map(([k, lab]) => (
          <button key={k} onClick={() => { setKind(k); if (k === "持ち出し" && size === "30kg") setSize("50kg"); }}
            className="px-2.5 py-1 rounded-md text-xs font-semibold" style={chip(kind === k)}>{lab}</button>
        ))}
      </div>
      <div className="flex gap-1.5 flex-wrap items-center">
        <span className="text-[11px] text-slate-500 w-10">サイズ</span>
        {sizes.map((sz) => (
          <button key={sz} onClick={() => { setSize(sz); setFrom(""); setTo(""); }}
            className="px-2.5 py-1 rounded-md text-xs font-semibold" style={chip(size === sz)}>{sz}</button>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap items-center">
        <span className="text-[11px] text-slate-500 w-10">元</span>
        <select value={from} onChange={(e) => setFrom(e.target.value)} data-move="from"
          className="text-sm px-2 py-1 rounded-md border border-slate-300 bg-white" style={{ maxWidth: 260 }}>
          <option value="">— どの置場から —</option>
          {fromOpts.map((r) => <option key={r.no} value={r.no}>{r.no} {r.name}{r.position ? "（" + r.position + "）" : ""}　{size} {r[key]}本</option>)}
        </select>
      </div>
      {kind === "移動" && (
        <div className="flex gap-2 flex-wrap items-center">
          <span className="text-[11px] text-slate-500 w-10">先</span>
          <select value={to} onChange={(e) => setTo(e.target.value)} data-move="to"
            className="text-sm px-2 py-1 rounded-md border border-slate-300 bg-white" style={{ maxWidth: 260 }}>
            <option value="">— どの置場へ —</option>
            {toOpts.map((r) => <option key={r.no} value={r.no}>{r.no} {r.name}{r.position ? "（" + r.position + "）" : ""}　{size} {r[key] || 0}/{r[mkey] || "—"}本</option>)}
          </select>
        </div>
      )}
      {kind === "持ち出し" && <div className="text-[11px] text-slate-500">先：{yardTo}　<span className="text-amber-700">※ロットで置いた容器はマップから自動で引くので、ここでは入れないでください（二重になります）</span></div>}
      <div className="flex gap-2 flex-wrap items-center">
        <span className="text-[11px] text-slate-500 w-10">本数</span>
        <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" placeholder="例 80" data-move="qty"
          className="text-sm px-2 py-1 rounded-md border border-slate-300 tabular-nums" style={{ width: 90 }} />
        <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder={kind === "廃棄" ? "理由（必ず）" : "メモ（なくてよい）"} data-move="memo"
          className="text-sm px-2 py-1 rounded-md border border-slate-300" style={{ width: 170 }} />
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={submit} data-move="submit"
          className="text-sm px-4 py-1.5 rounded-md font-bold text-white"
          style={{ background: problem ? "#94a3b8" : NAVY }}>{saving ? "記録中…" : "記録する"}</button>
        <span className="text-[12px] tabular-nums" style={{ color: problem ? "#b45309" : VIZ.ink }}>{problem || summary}</span>
      </div>
      {msg && (
        <div data-move-msg="1" className="text-[12px] font-semibold px-3 py-2 rounded-md" style={{ background: MSG[msg.tone][0], color: MSG[msg.tone][1] }}>{msg.text}</div>
      )}

      <div className="pt-2 border-t border-slate-100">
        <div className="text-[11px] text-slate-500 mb-1">
          直近7日の動き（取り消したものも残します）
          {Object.keys(totals).length > 0 && "：" + Object.keys(totals).map((k) => k + " " + Object.keys(totals[k]).map((sz) => sz + " " + totals[k][sz] + "本").join("・")).join("／")}
        </div>
        {!moves && <p className="text-xs text-slate-500">読み込み中…</p>}
        {moves && moves.error && <p className="text-xs text-amber-700">{errMsg_(moves.error)}</p>}
        {moves && rows.length === 0 && <p className="text-xs text-slate-500">この1週間の記録はありません。</p>}
        <div className="divide-y divide-slate-100">
          {moveGroups_(rows).map((g) => {
            if (g.rows.length > 1 && openGroup !== g.key) {
              const r = g.rows[0], sum = g.rows.reduce((a, x) => a + (Number(x.qty) || 0), 0);
              const names = g.rows.map((x) => x.name).filter((x, i, a) => x && a.indexOf(x) === i);
              return (
                <button key={g.key} type="button" data-move-row="1" data-move-group={g.rows.length} onClick={() => setOpenGroup(g.key)}
                  className="w-full text-left flex items-baseline flex-wrap py-1.5" style={{ columnGap: 8, rowGap: 2, background: "transparent", border: "none" }}>
                  <span className="text-[11px] tabular-nums text-slate-500">{md(r.at)}</span>
                  <span className="text-[11px] px-1 rounded font-semibold" style={{ background: MOVE_TONE.入庫[0], color: MOVE_TONE.入庫[1] }}>入庫</span>
                  <span className="text-[12px] tabular-nums font-semibold" style={{ color: NAVY }}>{r.size} {sum}本</span>
                  <span className="text-[12px]" style={{ color: VIZ.ink }}>{r.from || "生産"} → {r.to}</span>
                  <span className="text-[11px] text-slate-500">ロット{g.rows.length}件{names.length ? "　" + names.join("・") : ""}</span>
                  <span className="ml-auto text-[10px] text-slate-400">くわしく ▾</span>
                </button>
              );
            }
            return (
            <React.Fragment key={g.key}>
            {g.rows.length > 1 && (
              <button type="button" onClick={() => setOpenGroup(null)} className="w-full text-left text-[10px] text-slate-400 py-1" style={{ background: "transparent", border: "none" }}>
                ▴ たたむ（{g.rows[0].size} {g.rows[0].to} への入庫 {g.rows.length}件）
              </button>
            )}
            {g.rows.map((r) => (
            <div key={r.id} data-move-row="1" className="flex items-baseline flex-wrap py-1.5" style={{ columnGap: 8, rowGap: 2, opacity: r.canceled ? 0.55 : 1 }}>
              <span className="text-[11px] tabular-nums text-slate-500">{md(r.at)}</span>
              <span className="text-[11px] px-1 rounded font-semibold" style={{ background: (MOVE_TONE[r.kind] || MOVE_TONE.移動)[0], color: (MOVE_TONE[r.kind] || MOVE_TONE.移動)[1] }}>{r.kind}</span>
              <span className="text-[12px] tabular-nums font-semibold" style={{ color: NAVY }}>{r.size} {r.qty}本</span>
              <span className="text-[12px]" style={{ color: VIZ.ink }}>{r.kind === "棚卸" ? (r.to ? r.to + " に足す" : r.from + " から引く") : (r.from || "生産") + " → " + (r.to || (r.kind === "廃棄" ? "廃棄" : ""))}</span>
              <span className="text-[11px] text-slate-500">{r.name}{r.memo ? "　" + r.memo : ""}</span>
              {r.canceled
                ? <span className="text-[10px] px-1 rounded" style={{ background: "#fee2e2", color: "#b91c1c" }}>取消{r.canceledBy ? "（" + r.canceledBy + "）" : ""}</span>
                : r.kind !== "入庫" && r.kind !== "棚卸" && (
                  <button onClick={() => { if (!knownWorker) { window.alert("上の「記録する人」で名前を選んでください"); return; }
                    if (window.confirm(r.kind + " " + r.size + " " + r.qty + "本（" + (r.from || "") + " → " + (r.to || r.kind) + "）を取り消して、置場の本数を元に戻しますか？")) onCancel(r.id); }}
                    className="ml-auto text-[10px] px-1.5 py-0.5 rounded text-slate-500 bg-slate-100">取消</button>
                )}
            </div>
            ))}
            </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ★ 12/8 タブ整理：野外置場タブにあった「生産計画」「在庫の推移（日ごと）」を部品にして、生産・実績タブで使う */
function ProdPlanSection({ plan, prodActual }) {
  return (
    <>
      {/* ---- 今日と今月どれだけ作るか ---- */}
      <Card className="p-3">
        {/* ★ 12/16 落合さん「生産計画がたたんだ状態で出てくるけ広げた状態デフォルトにして」：いつも開いて出す（前にたたんだことも覚えない） */}
        <Collapsible tone="card" title="生産計画" defaultOpen={true} remember={false}
          note="当日は処理（最終工程）の本数。置場に入ってくるぶん"
          closedNote={plan && plan.daily && plan.daily.合計
            ? "当日 " + vizComma(plan.daily.合計) + " 本" : ""}>
          <ProdPlanCard plan={plan} actual={prodActual} />
        </Collapsible>
      </Card>

    </>
  );
}

function YardDailyTrendCard({ daily }) {
  const [pick, setPick] = useState(null);
  const days = (daily && daily.days) || [];
  // ★ 12/18 落合さん「在庫推移のグラフに月末にまでの予測線入れて」：置場の本数なので、見通しの「在庫」（引当を引く前）の増え減りを足す
  const fetched = useInvForecast_();
  const fc = days.length >= 2 ? vizFcDays_(days, fetched, "在庫", ["合計", "50kg", "20kg"]) : [];
  const all = fc.length ? days.concat(fc) : days;
  const bounds = all.length > 0 ? vizMonthBounds(all, "日付") : [];
  return (
    <>
      {/* ---- 在庫の推移（日次） ---- */}
      <Card className="p-3">
        <Collapsible tone="card" title="在庫の推移（置場・日ごと）" defaultOpen={false}
          note={days.length > 0 ? days[0].日付 + "〜" : "1日1回ぶんを貯めています"}
          closedNote={days.length > 0 ? days.length + "日ぶん" : ""}>
          {days.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              まだ推移が貯まっていません。毎晩1日ぶんずつ貯まります。
            </p>
          ) : days.length === 1 ? (
            <p className="text-xs text-slate-500 py-2">
              {days[0].日付} の1日ぶんだけです（合計 {vizComma(days[0].合計)} 本）。
              2日目からグラフになります。
            </p>
          ) : (
            <div>
              {/* ★ 12/16 落合さん「在庫推移の表示プラスマイナスにして」：選んだ日（最初は一番新しい日）の本数と、前の日からの ＋／− */}
              {(() => {
                const i = pick != null && all[pick] ? pick : days.length - 1, d = all[i], p = i > 0 ? all[i - 1] : null, isFc = i >= days.length;
                const one = (k) => (
                  <span key={k} className="inline-flex items-baseline gap-1" style={{ marginRight: 12 }}>
                    <span className="text-[10px]" style={{ color: VIZ.muted }}>{k}</span>
                    <span className="text-[13px] font-bold tabular-nums" style={{ color: NAVY }}>{vizComma(d[k])}</span>
                    {p && <span className="text-[12px] font-semibold tabular-nums" style={{ color: d[k] - p[k] > 0 ? "#15803d" : d[k] - p[k] < 0 ? "#b91c1c" : VIZ.ink2 }}>{vizSigned_(d[k] - p[k])}</span>}
                  </span>
                );
                return (
                  <div className="mb-2" data-yard-trend-diff="1">
                    <div className="text-[10px]" style={{ color: VIZ.muted }}>{vizShortDate(d.日付)}{isFc ? "（予測）" : ""}{p ? "（" + vizShortDate(p.日付) + " から）" : ""}{pick == null ? "　グラフを押すとその日" : ""}{pick == null && fc.length ? "。月末（" + vizShortDate(fc[fc.length - 1].日付) + "）の予測 合計 " + vizComma(fc[fc.length - 1].合計) : ""}</div>
                    <div className="flex flex-wrap">{["合計", "50kg", "20kg"].map(one)}</div>
                  </div>
                );
              })()}
              <InventoryTrendMini label="合計" color={VIZ.s1} dataKey="合計" days={days} fc={fc}
                bounds={bounds} pick={pick} setPick={setPick} />
              <InventoryTrendMini label="50kg" color={VIZ.s1} dataKey="50kg" days={days} fc={fc}
                bounds={bounds} pick={pick} setPick={setPick} />
              <InventoryTrendMini label="20kg" color={VIZ.s2} dataKey="20kg" days={days} fc={fc}
                bounds={bounds} pick={pick} setPick={setPick} showX />
              <p className="text-[10px] mt-1" style={{ color: VIZ.muted }}>
                ★ 縦軸は0から始めていません（0からだと線が平らになって増減が読めないため）。
                {fc.length > 0 && "点線は月末までの予測（在庫の見通しの「在庫」の増え減りを、最後の実績に足したもの。配車表の出荷・日程計画の生産から）。"}
              </p>
            </div>
          )}
        </Collapsible>
      </Card>

    </>
  );
}

function YardCapacityTab({ hideProd, summary, data, daily, log, lotData, types, url, onSave, onRefresh,
                          onAddLot, onInspectLot, onStockInLot, onCancelLot, onPlaceLot, onPlaceBaraLots, onHoldLot, plan, prodActual, saving,
                          staff, worker, onWorker, moves, onMove, onCancelMove, moveSaving, moveMsg }) {
  const [keyword, setKeyword] = useState("");
  const [onlyNearFull, setOnlyNearFull] = useState(false);
  const [sortBy, setSortBy] = useState("no");     // "no" | "rate"
  const [openNo, setOpenNo] = useState(null);
  const [draft, setDraft] = useState(null);
  const [editMax, setEditMax] = useState(false);   // 収容数（MAX）も直すかどうか
  const [pick, setPick] = useState(null);
  const [movePreset, setMovePreset] = useState(null);
  /* ★ 12/8 落合さん「ケータイで見たら長くなって見にくい」「売れるような完成度に」：
       スマホでは 地図・動かす・ロット登録・本数を直す を1つずつ出す（広い画面は全部並べる）。選んだものは覚えておく */
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1024);
  useEffect(() => {
    const f = () => setWide(window.innerWidth >= 1024);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const [view, setViewState] = useState(() => {
    try { const v = localStorage.getItem("nodaYardView"); if (["map", "move", "lots", "list"].indexOf(v) >= 0) return v; } catch (e) { /* 既定で */ }
    return "map";
  });
  const setView = (v) => { setViewState(v); try { localStorage.setItem("nodaYardView", v); } catch (e) { /* 覚えなくても動く */ } };
  const show = (k) => wide || view === k;

  // カードへ飛ぶ。たたんであってもその見出しまで出す
  const jump = (k) => setTimeout(() => {
    const el = document.querySelector('[data-card="' + k + '"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 60);
  /* 敷地図・置場の中身から「ここから移動」「入込場へ持ち出し」。
     サイズはその置場に一番多くあるもの（持ち出しは入込場がある50kg・20kgだけ） */
  const moveFrom = (kind, loc) => {
    const cands = kind === "持ち出し" ? [["50kg", "a50"], ["20kg", "a20"]] : [["50kg", "a50"], ["20kg", "a20"], ["30kg", "a30"]];
    const best = cands.slice().sort((a, b) => (loc[b[1]] || 0) - (loc[a[1]] || 0))[0];
    setMovePreset({ kind, size: best[0], from: loc.no, n: Date.now() });
    setView("move");
    jump("move");
  };

  const err = (data && data.error) || (summary && summary.error) || null;
  const list = (data && data.locations) || [];
  const totals = (data && data.totals) || null;

  const shown = (() => {
    const kw = keyword.trim().toLowerCase();
    let out = list.filter((r) => {
      if (onlyNearFull && !r.状態) return false;
      if (!kw) return true;
      return [r.no, r.name, r.position, r.note].join(" ").toLowerCase().indexOf(kw) !== -1;
    });
    if (sortBy === "rate") out = out.slice().sort((a, b) => b.率 - a.率);
    return out;
  })();

  const openEdit = (r) => {
    if (openNo === r.no) { setOpenNo(null); setDraft(null); setEditMax(false); return; }
    setOpenNo(r.no);
    setEditMax(false);
    setDraft({ a20: String(r.a20), a30: String(r.a30), a50: String(r.a50),
               m20: String(r.m20), m30: String(r.m30), m50: String(r.m50), note: r.note });
  };

  const save = (r) => {
    const num = (v) => { const n = Number(String(v).replace(/[^\d.-]/g, "")); return isNaN(n) ? 0 : n; };
    const updates = { a20: num(draft.a20), a30: num(draft.a30), a50: num(draft.a50), note: draft.note };
    /* ★ 収容数は普段いじらせない（毎日直すのは今ある本数のほう）。
         ただし置場の使い方が変わったとき——20kg用だった所を50kg用にしたときなど——
         ここで直せないと、スプレッドシートを開くしかなくなる。 */
    if (editMax) {
      updates.m20 = num(draft.m20); updates.m30 = num(draft.m30); updates.m50 = num(draft.m50);
    }
    onSave(r.no, updates, () => { setOpenNo(null); setDraft(null); setEditMax(false); });
  };

  /* ★ 本数は入っているのに収容数が0の置場。率が出せず「—」と出るだけなので、
         見た目には何の問題も無いように見えてしまう。実際は「あと何本置けるか」が
         分からない置場なので、一覧の上で名指しする。 */
  const 収容数なし = list.filter((r) => r.収容数なし);

  const days = (daily && daily.days) || [];
  const bounds = days.length > 0 ? vizMonthBounds(days, "日付") : [];
  const logRows = (log && log.rows) || [];

  return (
    <div className="nd-tab">
      {err && (
        <Card className="nd-full p-3">
          <p className="text-xs text-red-700 bg-red-50 rounded-md px-3 py-2">読み込めませんでした：{err}</p>
        </Card>
      )}

      {/* ---- 現場ですぐ使うものへ飛ぶ（2026/11/01 落合さん「現場で使いやすく」）。
             よく使う順：地図で見る → 動かす → ロットを置く → 一覧で直す ---- */}
      <Card className="nd-full p-2">
        <div className="flex gap-1.5 flex-wrap" data-quick="1">
          {[["map", "地図"], ["move", "動かす"], ["lots", "ロット登録"], ["list", "本数を直す"]].map(([k, lab]) => {
            const on = !wide && view === k;
            return (
              <button key={k} data-jump={k} aria-pressed={on} onClick={() => { if (wide) jump(k); else setView(k); }}
                className="flex-1 px-1 py-2 rounded-md text-xs font-bold"
                style={{ background: on ? NAVY : "#f1f5f9", color: on ? "#fff" : NAVY, minWidth: 64, whiteSpace: "nowrap" }}>{lab}</button>
            );
          })}
        </div>
      </Card>

      {/* ---- 敷地図。置場ごとのピンを混み具合の色で ---- */}
      {show("map") && !data && !err && (
        <Card className="nd-full p-3"><p className="text-xs text-slate-500">置場を読み込み中…</p></Card>
      )}
      {show("map") && list.length > 0 && (
        <Card className="nd-full p-3" data-card="map">
          <Collapsible tone="card" title="敷地図" note="置場を押すと中身（ロット・本数）と、移動・持ち出し"
            closedNote={list.length + "か所"}>
            <SiteMap locations={list} site={data && data.site} inYard={lotData && lotData.inYard} moves={moves}
              onMoveFrom={moveFrom} onPlace={(no, x, y) => onSave(no, { mapX: x, mapY: y })}
              onOpen={(r) => { setKeyword(String(r.no)); if (openNo !== r.no) openEdit(r); setView("list"); jump("list"); }} />
          </Collapsible>
        </Card>
      )}

      {/* ---- 在庫の動き。移動・入込場への持ち出し・廃棄（作業記録に残す） ---- */}
      {show("move") && <Card className="p-3" data-card="move">
        <Collapsible tone="card" title="在庫の動き" openSignal={movePreset && movePreset.n}
          note="置場の移動・入込場への持ち出し"
          closedNote={moves && moves.rows ? "直近7日 " + moves.rows.filter((r) => !r.canceled).length + "件" : ""}>
          <Help>置場の本数が動き、誰がいつ何本動かしたかが残ります。生産の流れで置いたロットは、入込場のマップに入ると自動で持ち出しになります（1時間おき）。手で入れるのはロットに無い容器だけです。</Help>
          <StockMoveCard locations={list} staff={staff} worker={worker} onWorker={onWorker}
            moves={moves} onMove={onMove} onCancel={onCancelMove} saving={moveSaving} msg={moveMsg} preset={movePreset} />
        </Collapsible>
      </Card>}

      {show("lots") && <Card className="p-3" data-card="lots">
        <Collapsible tone="card" title="生産の流れ"
          note="作った → 受検 → 入庫 → 指図書で自動的に出荷。置場の本数は置いた時点で増えます"
          closedNote={lotData && lotData.totals
            ? "未受検 " + vizComma(lotData.totals.未受検) + " / 入庫済 " + vizComma(lotData.totals.入庫済)
            : ""}>
          <ProdLotCard data={lotData} types={types} locations={list} onAdd={onAddLot}
            onInspect={onInspectLot} onStockIn={onStockInLot} onCancel={onCancelLot} onPlace={onPlaceLot} onPlaceBara={onPlaceBaraLots} onHold={onHoldLot}
            saving={saving} />
        </Collapsible>
      </Card>}

      {/* ---- 置場の一覧。ここで本数を直す ---- */}
      {show("list") && <Card className="p-3" data-card="list">
        <Collapsible tone="card" title="置場の一覧"
          note={totals ? totals.置場数 + "か所・合計 " + vizComma(totals.合計) + " / 収容 " + vizComma(totals.max) +
            (totals.屋内置場数 ? "　屋内 " + totals.屋内置場数 + "か所 " + vizComma(totals.屋内合計) + "本" +
              (totals.屋内その他 ? "＋その他の区画 " + vizComma(totals.屋内その他) + "本" : "") + "（ヤードマップ・合計には入れない）" : "") : "読み込み中…"}
          closedNote={totals ? totals.置場数 + "か所" : ""}>
          <div className="flex items-center gap-2 mb-2">
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)}
              placeholder="番号・置場名・位置・備考"
              className="flex-1 min-w-0 px-2 py-1.5 rounded-md border border-slate-200 text-xs" />
            <button onClick={() => setOnlyNearFull(!onlyNearFull)}
              className="px-2 py-1.5 rounded-md text-[11px] font-semibold shrink-0"
              style={onlyNearFull ? { background: NAVY, color: "#fff" } : { background: "#f1f5f9", color: VIZ.ink2 }}>
              満杯ちかく
            </button>
            <button onClick={() => setSortBy(sortBy === "no" ? "rate" : "no")}
              className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-slate-100 shrink-0"
              style={{ color: VIZ.ink2 }}>
              {sortBy === "no" ? "番号順" : "詰まり順"}
            </button>
          </div>

          {/* ★ 本数は入っているのに収容数が0の置場。率が「—」になるだけで
                 満杯の数にも入らないので、放っておくと気づけない。名指しする。 */}
          {収容数なし.length > 0 && (
            <div className="rounded-md p-2 mb-2" style={{ background: "#f1f5f9" }}>
              <span className="block text-[11px] font-semibold" style={{ color: "#b45309" }}>
                収容数が入っていない置場が {収容数なし.length} か所あります
              </span>
              <span className="block text-[10px]" style={{ color: VIZ.ink2 }}>
                {収容数なし.map((r) => r.no + " " + r.name).join("・")}
              </span>
              <span className="block text-[10px] mt-0.5" style={{ color: VIZ.muted }}>
                本数は入っていますが「あと何本置けるか」が分かりません。
                行をひらいて「収容数も直す」から入れてください。
              </span>
            </div>
          )}

          {list.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 text-center">読み込み中…</p>
          ) : shown.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center">あてはまる置場がありません。</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {shown.map((r) => {
                const open = openNo === r.no;
                return (
                  <div key={r.no}>
                    <button onClick={() => openEdit(r)}
                      className="w-full text-left px-3 py-2"
                      style={{ background: "none", border: "none" }}>
                      <span className="flex items-baseline gap-2">
                        <span className="text-[11px] tabular-nums shrink-0" style={{ color: VIZ.muted }}>{r.no}</span>
                        <span className="text-[13px] font-semibold" style={{ color: VIZ.ink }}>{r.name}</span>
                        <span className="text-[11px] shrink-0" style={{ color: VIZ.muted }}>{r.position}</span>
                        {r.屋内 && (
                          <span data-indoor="1" className="text-[10px] px-1 rounded shrink-0" style={{ background: "#ede9fe", color: "#6d28d9" }}>屋内・ヤードマップ連動</span>
                        )}
                        {r.状態 && (
                          <span className="text-[10px] px-1 rounded shrink-0"
                            style={r.状態 === "超過"
                              ? { background: "#fee2e2", color: "#b91c1c" }
                              : r.状態 === "満杯"
                              ? { background: "#ffedd5", color: "#c2410c" }
                              : r.状態 === "収容数なし"
                                ? { background: "#e2e8f0", color: "#475569" }
                                : { background: "#fef3c7", color: "#b45309" }}>{r.状態}</span>
                        )}
                        <span className="text-[11px] ml-auto shrink-0" style={{ color: NAVY }}>{open ? "▲" : "▼"}</span>
                      </span>
                      {/* サイズごとの実績／MAXと詰まり具合。合計で割ると実態と合わない */}
                      <span className="block mt-1">
                        {r.sizes.length === 0 ? (
                          <span className="text-[11px]" style={{ color: VIZ.muted }}>収容の設定なし</span>
                        ) : r.sizes.map((sz) => (
                          <span key={sz.key} className="flex items-center gap-2 mt-0.5">
                            <span className="text-[11px] w-10 shrink-0" style={{ color: VIZ.ink2 }}>{sz.label}</span>
                            <span className="text-[12px] tabular-nums shrink-0" style={{ color: VIZ.ink }}>
                              {vizComma(sz.実績)}
                            </span>
                            <span className="text-[10px] tabular-nums shrink-0" style={{ color: VIZ.muted }}>
                              / {vizComma(sz.max)}
                            </span>
                            <span className="flex-1 h-1.5 rounded-full" style={{ background: "#e2e8f0" }}>
                              <span className="block h-1.5 rounded-full" style={{
                                width: Math.min(100, Math.round((sz.率 || 0) * 100)) + "%",
                                background: (sz.率 || 0) > 1 ? "#dc2626" : (sz.率 || 0) >= 1 ? "#ea580c" : (sz.率 || 0) >= 0.8 ? "#f59e0b" : VIZ.s1,
                              }} />
                            </span>
                            <span className="text-[10px] tabular-nums w-9 text-right shrink-0" style={{ color: VIZ.muted }}>
                              {sz.率 == null ? "—" : Math.round(sz.率 * 100) + "%"}
                            </span>
                          </span>
                        ))}
                        {r.note && (
                          <span className="block text-[11px] mt-0.5" style={{ color: VIZ.muted }}>{r.note}</span>
                        )}
                      </span>
                    </button>

                    {open && draft && (
                      <div className="px-3 pb-3 bg-slate-50">
                        {/* ★ 屋内の置場はヤードマップの区画から1日1回（朝）本数と収容数が入る（11/2・11/6）。手で直しても上書きされる */}
                        {r.屋内 && (
                          <span className="block text-[11px] mb-1.5 px-2 py-1 rounded" style={{ background: "#ede9fe", color: "#6d28d9" }}>
                            屋内の置場です。本数と収容数はヤードマップ（入込場）の区画から1日1回（朝）自動で入ります。ここで直しても次の取込で上書きされます。
                          </span>
                        )}
                        <span className="flex items-baseline gap-2 mb-1">
                          <span className="text-[11px]" style={{ color: VIZ.ink2 }}>
                            {editMax ? "今ある本数と収容数を直す" : "今ある本数を直す"}
                          </span>
                          <button onClick={() => setEditMax(!editMax)}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 ml-auto"
                            style={{ color: VIZ.ink2 }}>
                            {editMax ? "本数だけにする" : "収容数も直す"}
                          </button>
                        </span>
                        {/* ★ 収容数を直すときは3サイズとも出す。今0のサイズを隠すと、
                               20kg用だった置場を50kg用にする、という直し方ができない。 */}
                        {[["20kg", "a20", "m20"], ["30kg", "a30", "m30"], ["50kg", "a50", "m50"]]
                          .filter(([, ak, mk]) => editMax || r[mk] > 0 || r[ak] > 0)
                          .map(([label, ak, mk]) => (
                            <span key={ak} className="flex items-center gap-2 mb-1.5">
                              <span className="text-[11px] w-10 shrink-0" style={{ color: VIZ.ink2 }}>{label}</span>
                              <input value={draft[ak]} inputMode="numeric"
                                onChange={(e) => setDraft({ ...draft, [ak]: e.target.value })}
                                className="w-20 px-2 py-1 rounded-md border border-slate-200 text-sm tabular-nums" />
                              <span className="text-[10px] tabular-nums shrink-0" style={{ color: VIZ.muted }}>/</span>
                              {editMax ? (
                                <input value={draft[mk]} inputMode="numeric"
                                  onChange={(e) => setDraft({ ...draft, [mk]: e.target.value })}
                                  className="w-20 px-2 py-1 rounded-md border border-slate-200 text-sm tabular-nums"
                                  style={{ background: "#fffbeb" }} />
                              ) : (
                                <span className="text-[10px] tabular-nums" style={{ color: VIZ.muted }}>
                                  {vizComma(r[mk])}
                                </span>
                              )}
                            </span>
                          ))}
                        {editMax && (
                          <span className="block text-[10px] mb-1.5" style={{ color: "#b45309" }}>
                            右の色が付いた欄が収容数です。置場の使い方が変わったときだけ直してください。
                          </span>
                        )}
                        <span className="flex items-center gap-2 mb-2">
                          <span className="text-[11px] w-10 shrink-0" style={{ color: VIZ.ink2 }}>備考</span>
                          <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                            className="flex-1 min-w-0 px-2 py-1 rounded-md border border-slate-200 text-xs" />
                        </span>
                        <span className="flex items-center gap-2">
                          <button onClick={() => save(r)} disabled={saving}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold text-white"
                            style={{ background: NAVY, opacity: saving ? 0.5 : 1 }}>
                            {saving ? "保存中…" : "保存"}
                          </button>
                          <button onClick={() => { setOpenNo(null); setDraft(null); }}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-200"
                            style={{ color: VIZ.ink2 }}>やめる</button>
                          {r.updatedAt && (
                            <span className="text-[10px] ml-auto" style={{ color: VIZ.muted }}>
                              {r.updatedAt} 更新
                            </span>
                          )}
                        </span>
                        {/* この置場だけの履歴。直した記録がその場で見える */}
                        {logRows.filter((x) => x.no === String(r.no)).slice(0, 5).map((x, i) => (
                          <span key={i} className="block text-[10px] mt-1" style={{ color: VIZ.muted }}>
                            {x.日時}　{x.内容}
                          </span>
                        ))}
                        {/* この置場の中身（ロットの容器番号）。番号なしのぶんも分けて出す */}
                        {(() => {
                          const c = yardPlaceContents_(r, lotData && lotData.inYard);
                          return (
                            <span className="block mt-2 pt-2 border-t border-slate-200" data-list-contents={r.no}>
                              <span className="block text-[11px] font-semibold" style={{ color: NAVY }}>
                                中身：{c.sizes.filter((x) => x.have > 0 || x.inLots > 0).map((x) => x.size + " ロット" + vizComma(x.inLots) + "・番号なし" + vizComma(Math.max(0, x.other))).join("／") || "なし"}
                              </span>
                              {c.lots.map((x) => (
                                <span key={x.id} className="block text-[11px] tabular-nums" style={{ color: VIZ.ink2 }}>
                                  {lotNosLabel_(x)}　{x.size} 残り{vizComma(x.left)}本　{x.state}
                                </span>
                              ))}
                              <span className="flex gap-2 mt-1.5">
                                {(r.a20 + r.a30 + r.a50) > 0 && <button onClick={() => moveFrom("移動", r)} className="px-2 py-1 rounded-md text-[11px] font-semibold text-white" style={{ background: NAVY }}>ここから移動</button>}
                                {(r.a20 + r.a50) > 0 && <button onClick={() => moveFrom("持ち出し", r)} className="px-2 py-1 rounded-md text-[11px] font-semibold text-white" style={{ background: "#b45309" }}>入込場へ持ち出し</button>}
                              </span>
                            </span>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Collapsible>
      </Card>}

      {!hideProd && <ProdPlanSection plan={plan} prodActual={prodActual} />}
      {!hideProd && <YardDailyTrendCard daily={daily} />}

      {/* ---- 変更履歴（全体）。スマホでは「本数を直す」のときだけ ---- */}
      {show("list") && <Card className="p-3">
        <Collapsible tone="card" title="変更履歴" note="誰がいつ直したか"
          closedNote={logRows.length > 0 ? logRows.length + "件" : ""} defaultOpen={false}>
          {logRows.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">まだ記録がありません。</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {logRows.slice(0, 30).map((x, i) => (
                <div key={i} className="px-3 py-1.5">
                  <span className="flex items-baseline gap-2">
                    <span className="text-[10px] tabular-nums shrink-0" style={{ color: VIZ.muted }}>{x.日時}</span>
                    <span className="text-[12px] font-semibold" style={{ color: VIZ.ink }}>{x.置場名}</span>
                    <span className="text-[10px] ml-auto truncate shrink-0" style={{ color: VIZ.muted, maxWidth: 110 }}>
                      {x.操作者}
                    </span>
                  </span>
                  <span className="block text-[11px]" style={{ color: VIZ.ink2 }}>{x.内容}</span>
                </div>
              ))}
            </div>
          )}
        </Collapsible>
      </Card>}

      {/* ---- 敷地レイアウト図だけは元のアプリに任せる ---- */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          {url && url.url && (
            <a href={url.url} target="_blank" rel="noopener"
              className="px-3 py-1.5 rounded-md text-xs font-semibold text-white"
              style={{ background: NAVY, textDecoration: "none" }}>
              敷地レイアウト図を開く
            </a>
          )}
          {data && data.sheetUrl && (
            <a href={data.sheetUrl} target="_blank" rel="noopener"
              className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 bg-slate-100"
              style={{ textDecoration: "none" }}>
              元のシートを開く
            </a>
          )}
          <button onClick={onRefresh}
            className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 bg-slate-100">
            取り直す
          </button>
          {data && data.updated && (
            <span className="text-[10px] ml-auto" style={{ color: VIZ.muted }}>{data.updated} 時点</span>
          )}
        </div>
      </Card>
    </div>
  );
}

/* ---------- 安全網 ---------- */
/* ★ undefined.toLocaleString() のような想定外のエラーが起きたとき、Reactは
     画面をまるごと空にしてしまう。落合さんの手元では真っ白になるだけで、
     何が起きたのか分からない。ここで捕まえて、そのまま画面に出す。 */
/* ===== 指図書をアプリの中でさっと開く =====
   ★ 今まではリンクで Drive の通常の画面を新しいタブに開いていた。Drive の画面は重く、
     iPhone では Drive アプリに切り替わることもあって、出てくるまで待たされた。
     Drive の軽い表示（/preview）を、アプリの上にかぶせて開く。閉じればそのまま元の画面。
     開けないとき用に「別のタブで開く」も置く。 */
const PDF_VIEW = { open: null };

/* 指図書 書き込みアプリ（Apple Pencil でチェックするアプリ。別のApps Script「指図書 書き込み」）。
   ?file=<コピーのファイルID> を付けて開くと、その指図書をすぐ開く（アプリ側 7.16）。
   入込場のチェック前の指図書から、一覧を探し直さずに書き込めるようにする（落合さん 10/25）。 */
const PEN_APP_URL = "https://script.google.com/a/macros/nodagumi40.com/s/AKfycbx1nHyWtxs8J1wm7J06Bem_I8cxyYyHxKEJFSybrDYBG6ZYCUSK70UJH3w2j94xtklOWg/exec";
const penAppUrl_ = (fileId) => PEN_APP_URL + "?file=" + encodeURIComponent(fileId);

function drivePreviewUrl_(url) {
  const t = String(url || "");
  const m = t.match(/\/d\/([A-Za-z0-9_-]{10,})/) || t.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return m ? "https://drive.google.com/file/d/" + m[1] + "/preview" : null;
}

/* リンクのタップで呼ぶ。開けるならアプリの中で開き、だめなら普通のリンクのまま */
function openPdfQuick_(e, url, title) {
  if (!drivePreviewUrl_(url)) return false;
  if (!PDF_VIEW.open) return false;
  if (e) { e.preventDefault(); e.stopPropagation(); }
  PDF_VIEW.open(url, title);
  return true;
}

/* ★ 11/5 落合さん「指図書をアプリの中で開く仕様が良い」：Drive の表示を埋め込むと iPhone の Safari で 401 になるので、
     PDF の中身をサーバ（getShipPdf）から受け取り、PDF.js（getPdfViewerLib。最初に開いたときだけ読む）でページを描く。 */
const PDFJS_LOAD = { p: null };
/* ★ 11/6 落合さん「開けたけど待ちが長い」：PDF.js（約1.5MB）を毎回サーバから受け取っていた。
     一度受け取ったら iPhone の中（IndexedDB）にしまって次からはそれを使い、アプリを開いて少ししたら裏で先に読んでおく。 */
const PDFJS_CACHE = { db: "noda-pdfjs", store: "lib", key: "3.11.174" };
function pdfjsIdb_(mode, fn) {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      const rq = indexedDB.open(PDFJS_CACHE.db, 1);
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore(PDFJS_CACHE.store); } catch (e) { /* そのまま */ } };
      rq.onerror = () => resolve(null);
      rq.onsuccess = () => {
        try {
          const tx = rq.result.transaction(PDFJS_CACHE.store, mode);
          const r = fn(tx.objectStore(PDFJS_CACHE.store));
          tx.oncomplete = () => { resolve(r && "result" in r ? r.result : true); rq.result.close(); };
          tx.onerror = tx.onabort = () => { resolve(null); rq.result.close(); };
        } catch (e) { resolve(null); }
      };
    } catch (e) { resolve(null); }
  });
}
function runPdfJs_(code) {
  // ワーカーは別スレッドにせず、この画面の中で動かす（pdfjsWorker があると PDF.js はそれを使う）
  (0, eval)(code.worker);
  (0, eval)(code.lib);
  if (!window.pdfjsLib) throw new Error("PDF.js を読めませんでした");
  return window.pdfjsLib;
}
function loadPdfJs_() {
  if (typeof window !== "undefined" && window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (PDFJS_LOAD.p) return PDFJS_LOAD.p;
  PDFJS_LOAD.p = pdfjsIdb_("readonly", (st) => st.get(PDFJS_CACHE.key))
    .then((saved) => {
      if (saved && saved.lib && saved.worker) {
        try { return runPdfJs_(saved); } catch (e) { /* しまってあったものが壊れていたら受け取り直す */ }
      }
      return new Promise((resolve, reject) => {
        if (typeof google === "undefined" || !google.script || !google.script.run) { reject(new Error("サーバにつながっていません")); return; }
        google.script.run
          .withSuccessHandler((r) => {
            try {
              // サーバからは base64（GAS の HTML に JS をそのまま置けないため）。UTF-8 に戻してから動かす
              const dec = (b64) => new TextDecoder("utf-8").decode(b64Bytes_(b64));
              const code = { lib: dec(r.lib64), worker: dec(r.worker64) };
              const lib = runPdfJs_(code);
              pdfjsIdb_("readwrite", (st) => { st.put(code, PDFJS_CACHE.key); return null; });
              resolve(lib);
            } catch (err) { reject(err); }
          })
          .withFailureHandler(reject)
          .getPdfViewerLib();
      });
    })
    .catch((err) => { PDFJS_LOAD.p = null; throw err; });
  return PDFJS_LOAD.p;
}
/* アプリを開いて少ししたら、裏で PDF.js を用意しておく（指図書をタップしたときに待たないように） */
function preloadPdfJs_() {
  try { loadPdfJs_().catch(() => { /* 開くときにもう一度やる */ }); } catch (e) { /* そのまま */ }
}
function pdfFileId_(url) {
  const t = String(url || "");
  const m = t.match(/\/d\/([A-Za-z0-9_-]{10,})/) || t.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}
function fetchShipPdf_(id) {
  return new Promise((resolve, reject) => {
    google.script.run
      .withSuccessHandler((r) => (r && r.ok ? resolve(r) : reject(new Error((r && r.error) || "指図書を読めませんでした"))))
      .withFailureHandler(reject)
      .getShipPdf(id);
  });
}
function b64Bytes_(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function PdfViewer({ doc, onClose }) {
  const [status, setStatus] = useState("指図書を開いています…");
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const pdfRef = React.useRef(null);
  const boxRef = React.useRef(null);
  useEffect(() => {
    // 後ろの画面がスクロールしないように
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  // 読む
  useEffect(() => {
    let dead = false;
    const id = pdfFileId_(doc.url);
    if (!id) { setStatus("指図書の場所が分かりません"); return undefined; }
    Promise.all([loadPdfJs_(), fetchShipPdf_(id)])
      .then(([lib, r]) => lib.getDocument({ data: b64Bytes_(r.b64), isEvalSupported: false }).promise)
      .then((pdf) => { if (dead) return; pdfRef.current = pdf; setPages(pdf.numPages); setStatus(""); })
      .catch((err) => { if (!dead) setStatus("開けませんでした：" + errMsg_(err)); });
    return () => { dead = true; if (pdfRef.current) { try { pdfRef.current.destroy(); } catch (e) { /* そのまま */ } } };
  }, [doc.url]);
  // 描く（画面の幅に合わせる。拡大したら細かく描き直す）
  useEffect(() => {
    const pdf = pdfRef.current, box = boxRef.current;
    if (!pdf || !box || !pages) return undefined;
    let dead = false;
    const width = Math.max(200, box.clientWidth - 16) * zoom;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    (async () => {
      for (let n = 1; n <= pages && !dead; n++) {
        const page = await pdf.getPage(n);
        const v1 = page.getViewport({ scale: 1 });
        const scale = width / v1.width;
        // iPhone は大きすぎる canvas を描けないので、1枚 1,600万画素までに抑える
        const px = Math.min(dpr, Math.sqrt(16000000 / (v1.width * scale * v1.height * scale)));
        const vp = page.getViewport({ scale: scale * px });
        const c = box.querySelector('canvas[data-pdf-page="' + n + '"]');
        if (!c || dead) return;
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        c.style.width = Math.floor(vp.width / px) + "px"; c.style.height = Math.floor(vp.height / px) + "px";
        await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
        c.setAttribute("data-drawn", String(zoom));
      }
    })().catch((err) => { if (!dead) setStatus("描けませんでした：" + errMsg_(err)); });
    return () => { dead = true; };
  }, [pages, zoom]);
  const zbtn = { fontSize: 13, fontWeight: 700, color: "#fff", background: "rgba(255,255,255,.18)", border: "none", borderRadius: 6, padding: "6px 10px" };
  return (
    <div data-pdf-viewer="1" style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#e2e8f0", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", background: NAVY, color: "#fff", flexShrink: 0 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {doc.title || "指図書"}
        </span>
        {pages > 0 && <button data-pdf-zoom="out" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} style={Object.assign({}, zbtn, { opacity: zoom > 1 ? 1 : 0.4 })}>－</button>}
        {pages > 0 && <button data-pdf-zoom="in" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} style={Object.assign({}, zbtn, { opacity: zoom < 3 ? 1 : 0.4 })}>＋</button>}
        <button onClick={onClose}
          style={{ fontSize: 13, fontWeight: 700, color: "#0f172a", background: "#fff", border: "none", borderRadius: 6, padding: "6px 12px" }}>
          閉じる
        </button>
      </div>
      <div ref={boxRef} data-pdf-box="1" style={{ flex: 1, overflow: "auto", WebkitOverflowScrolling: "touch", padding: 8 }}>
        {status && (
          <div data-pdf-status="1" style={{ padding: 24, textAlign: "center", fontSize: 12, color: "#475569", wordBreak: "break-all" }}>
            {status}
            {/^(開けません|描けません|指図書の場所)/.test(status) && (
              <div style={{ marginTop: 12 }}>
                <a href={doc.url} target="_blank" rel="noopener noreferrer" style={{ color: "#1d4ed8", textDecoration: "underline" }}>Drive で開く</a>
              </div>
            )}
          </div>
        )}
        {Array.from({ length: pages }, (_, i) => (
          <canvas key={i} data-pdf-page={i + 1} style={{ display: "block", margin: "0 auto 8px", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.15)" }} />
        ))}
        {pages > 1 && <div style={{ textAlign: "center", fontSize: 11, color: "#64748b", paddingBottom: 12 }}>全{pages}ページ</div>}
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("ダッシュボードでエラーが発生しました:", error, info);
  }
  render() {
    if (this.state.error) {
      // ★ 12/8 利用者向けの言葉に。くわしい中身は「くわしく」の中（管理者に送る用）
      const e = this.state.error;
      return (
        <div data-error-boundary="1" style={{ padding: 20, margin: 12, borderRadius: 12, background: "#fff", border: "1px solid #fecaca", color: "#1e293b" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#b91c1c" }}>表示中にエラーが発生しました</div>
          <p style={{ fontSize: 13, color: "#475569", marginTop: 6 }}>データは消えていません。「もう一度試す」か、だめなら「読み込み直す」を押してください。続くときは下の「くわしく」を管理者に送ってください。</p>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button onClick={() => this.setState({ error: null })}
              style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: "none", background: NAVY, color: "#fff", fontWeight: 700 }}>
              もう一度試す
            </button>
            <button onClick={() => { try { window.location.reload(); } catch (x) { /* 何もしない */ } }}
              style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", color: "#334155", fontWeight: 700 }}>
              読み込み直す
            </button>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary style={{ fontSize: 12, color: "#64748b" }}>くわしく</summary>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 11, background: "#f8fafc", padding: 10, borderRadius: 6, marginTop: 6 }}>
              {String(e && e.message)}
              {"\n\n"}
              {String(e && e.stack).slice(0, 1500)}
            </pre>
          </details>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ===== 前回のデータを端末に残す =====
   ★ なぜ要るのか
     GASのWebアプリは開くたびに11本の集計をサーバに頼み、全部そろうまで
     「読み込んでいます」のままだった。前回そろったデータを端末に残しておき、
     開いた瞬間はそれを出す（上に「前回のデータ」と書く）。最新が全部そろったら
     黙って差し替える。
   ★ 画面のプログラムが変わったら前回のデータは使わない（データの形が違うかも
     しれない）。画面のスクリプトの長さを版の代わりにする。
   ★ 端末の保存は使えないことがある（プライベートブラウズ等）。使えなければ
     今までどおり読み込みを待つだけ。 */
const SNAP_KEY = "nodaDashSnap";
/* ★ 4日。24時間だと、土日を挟んだ月曜の朝に前回のデータが使えず待たされた。
     祝日が続いても月曜の朝に出るように。古さは帯に曜日つきで出す。 */
const SNAP_MAX_AGE_MS = 4 * 24 * 3600 * 1000;
const SNAP_KEYS = ["inventory", "shipping", "orderPlan", "dispatch", "invTrend", "monthly",
                   "dispGrid", "yardCap", "yardCapUrl", "armPlan", "armMonthly",
                   // 野外置場タブのぶん（開いた瞬間に出す。裏で取り直す）
                   "yardTab", "yardDaily", "yardLog", "lots", "cTypes", "plan",
                   // ★ 12/15 落合さん「読み込み毎回なるのなんとかして」：出荷の進捗・記録する人・今日も前回のぶんをすぐ出す（裏で取り直す）
                   "shipProg", "workStaff", "home"];

/* このスクリプト自身の長さ。読み込まれた瞬間に測る（GASがページに足す別の
   スクリプトは毎回中身が変わるので数えない）。測れなければ前回のデータは使わない。 */
const SNAP_APP_LEN = (() => {
  try { return document.currentScript ? document.currentScript.textContent.length : 0; }
  catch (e) { return 0; }
})();

/* ★ 12/9 落合さん「最初の読み込みも速くして」：前は画面のスクリプトの長さを版にしていたので、
     アプリを出し直すたび（ほぼ毎日）前回のデータが捨てられ、次に開いたときは全部そろうまで待たされていた。
     データの形の版（SNAP_SCHEMA）にして、出し直しても前回のデータをすぐ出す。
     ★ サーバから返すデータの形を変えて、前の形だと画面が壊れるときだけ、この日付を上げること */
const SNAP_SCHEMA = "2026-12-09";
function snapVersion_() { return SNAP_APP_LEN ? SNAP_SCHEMA : null; }

function snapLoad_() {
  try {
    const raw = window.localStorage.getItem(SNAP_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !snapVersion_() || s.v !== snapVersion_() || !(Date.now() - s.t < SNAP_MAX_AGE_MS) || !s.live) return null;
    return s;
  } catch (e) { return null; }
}

function snapSave_(live, yardLive) {
  if (!snapVersion_()) return;
  try {
    const o = {};
    SNAP_KEYS.forEach((k) => {
      const v = live[k];
      if (!v || v.error) return;
      // 配車表は今週のぶんだけ残す（開いたときは今週を出すので）
      if (k === "dispGrid" && Number(v.weekOffset || 0) !== 0) return;
      o[k] = v;
    });
    window.localStorage.setItem(SNAP_KEY,
      JSON.stringify({ v: snapVersion_(), t: Date.now(), live: o, yardLive }));
  } catch (e) { /* 保存できなくても困らない */ }
}

/* ★ 12/8 タブ整理：出荷タブの中の小さな数字の並び（配車の週・アーム。前はタブの上の大きなタイル） */
function MiniKpis({ kind, title, items }) {
  return (
    <div data-mini-kpi={kind} style={{ marginBottom: -12 }}>
      <div className="text-[11px] font-semibold text-slate-500 mb-1">{title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(" + Math.min(4, (items || []).length) + ", minmax(0, 1fr))", gap: 6 }}>
        {(items || []).map((k, i) => (
          /* ★ 12/16 落合さん「段違い直して」：見出しが2行になるタイルがあっても、数字は下にそろえる */
          <div key={i} data-mini-tile={i} className="rounded-md border border-slate-200 bg-white px-2 py-1.5" style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
            <div className="text-[10px] text-slate-500 leading-tight" style={{ overflowWrap: "anywhere" }}>{k.label}</div>
            <div className="flex items-baseline" style={{ gap: 2, marginTop: "auto" }}>
              <span className="text-base font-bold tabular-nums text-slate-900">{k.value}</span>
              <span className="text-[10px] text-slate-400">{k.unit}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ★ 12/8 タブ整理。前のタブ → 新しいタブ（アドレスの #… や「今日」からの飛び先）
const TAB_ALIAS = { home: "home", ship: "ship", stock: "stock", orders: "orders", prod: "prod",
  dispatch: "ship", arm: "ship", yard: "stock", yardcap: "stock", actuals: "prod" };
// ★ 12/8 落合さん「ケータイで見たら長くなって見にくい」。タブの中を小さな切り替えで分けて、1つずつ出す
const SUB_TABS = {
  // 12/15 落合さん「コンテナ予定表を出荷の所で見れるよぉにして」。12/28「名前を委託品出荷計画に変えて」
  ship: [{ id: "prog", label: "出荷の進捗" }, { id: "dispatch", label: "配車表" }, { id: "container", label: "委託品" }, { id: "arm", label: "アーム" }],
  // 12/9 落合さん「在庫のとこは構内→野外→在庫の順にして」
  stock: [{ id: "kikan", label: "構内・基幹" }, { id: "yard", label: "野外置場" }, { id: "forecast", label: "在庫の見通し" }],
  prod: [{ id: "plan", label: "生産計画" }, { id: "actuals", label: "推移・月別" }, { id: "trend", label: "在庫の推移" }],
};
// 前のタブ名・「今日」からの飛び先 → 中の切り替え
const SUB_ALIAS = { dispatch: "dispatch", arm: "arm", yardcap: "yard", yard: "kikan", actuals: "actuals" };
const SUB_DEFAULT = { ship: "prog", stock: "kikan", prod: "plan" };
function subLoad_() {
  try { const v = JSON.parse(localStorage.getItem("nodaSubTab") || "{}"); return { ...SUB_DEFAULT, ...(v || {}) }; }
  catch (e) { return { ...SUB_DEFAULT }; }
}
function SubTabs({ tab, value, onChange }) {
  const list = SUB_TABS[tab] || [];
  return (
    <div data-subtabs={tab} style={{ display: "flex", gap: 4, padding: 3, borderRadius: 10, background: "#e2e8f0", marginBottom: 12 }}>
      {list.map((t) => {
        const on = t.id === value;
        return (
          <button key={t.id} type="button" data-sub={t.id} aria-pressed={on} onClick={() => onChange(t.id)}
            style={{ flex: 1, minWidth: 0, padding: "7px 4px", borderRadius: 8, border: "none", fontSize: 13,
              fontWeight: on ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              background: on ? "#ffffff" : "transparent", color: on ? "#0f172a" : "#64748b",
              boxShadow: on ? "0 1px 2px rgba(15,23,42,.15)" : "none" }}>
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export default function App() {
  // ★ 12/5 開いたら「今日」から。アドレスの末尾に「#orders」などを付けると、そのタブから開く
  const [tab, setTab] = useState(() => {
    try {
      const h = String(window.location.hash || "").replace(/^#/, "");
      if (TAB_ALIAS[h]) return TAB_ALIAS[h];
    } catch (e) { /* 読めなくても「今日」から */ }
    return "home";
  });
  // タブの中の切り替え（前に見ていたものを覚えておく）
  const [sub, setSubState] = useState(() => {
    const v = subLoad_();
    try {
      const h = String(window.location.hash || "").replace(/^#/, "");
      if (SUB_ALIAS[h] && TAB_ALIAS[h]) v[TAB_ALIAS[h]] = SUB_ALIAS[h];
    } catch (e) { /* そのまま */ }
    return v;
  });
  const setSub = (t, id) => setSubState((m) => {
    const n = { ...m, [t]: id };
    try { localStorage.setItem("nodaSubTab", JSON.stringify(n)); } catch (e) { /* 覚えられなくても動く */ }
    return n;
  });
  // 「今日」の「希望日を過ぎて、まだ出ていない注文」から来たときは、その赤い枠がある「未出荷」で開く
  const [ordFirst, setOrdFirst] = useState("");
  const goTab = (t) => {
    const main = TAB_ALIAS[t] || t;
    setOrdFirst(t === "orders" ? "open" : "");
    if (SUB_ALIAS[t]) setSub(main, SUB_ALIAS[t]);
    setTab(main);
  };
  const [now, setNow] = useState(new Date());
  const LIVE_EMPTY = { inventory: null, shipping: null, orderPlan: null, dispatch: null, invTrend: null, monthly: null, dispGrid: null, yardCap: null, yardCapUrl: null, loading: true, error: null };
  // 前回のデータ（あれば開いた瞬間に出す）。GAS環境のときだけ
  // アプリの中で開いている指図書（無ければ null）
  const [pdfDoc, setPdfDoc] = useState(null);
  useEffect(() => {
    PDF_VIEW.open = (url, title) => setPdfDoc({ url, title });
    const pre = setTimeout(preloadPdfJs_, 5000);
    return () => { PDF_VIEW.open = null; clearTimeout(pre); };
  }, []);
  const [snap0] = useState(() =>
    (typeof google !== "undefined" && google.script && google.script.run) ? snapLoad_() : null);
  const [live, setLive] = useState(() => (snap0 ? { ...LIVE_EMPTY, ...snap0.live } : LIVE_EMPTY));
  // 配車グリッドは週を切り替えるので、ほかの集計とは別に持つ
  const [gridWeek, setGridWeek] = useState(0);
  const [gridSaving, setGridSaving] = useState(false);
  const [yardSaving, setYardSaving] = useState(false);
  const [yardLive, setYardLive] = useState(() =>
    (snap0 && snap0.yardLive && snap0.yardLive["50k"]) ? snap0.yardLive : { "50k": {}, "20k": {} });
  /* ★ 読み込み完了の判定。以前は「9件そろったら」と件数で見ていたが、
       あとから取得を足したとき（野外置場で10件になった）に数を直し忘れ、
       9件そろった時点で画面を出してしまい、最後の1件が間に合わず
       古い値（起動時の仮データ）が一瞬見えていた。
       名前で管理して、足し忘れが起きないようにする。 */
  const LOAD_KEYS = ["inventory", "shipping", "orderPlan", "dispatch",
                     "invTrend", "monthly", "dispGrid", "yardMap", "yardCap", "armPlan", "armMonthly"];
  const [loadedKeys, setLoadedKeys] = useState({});
  // 前回のデータがあれば、それで画面を出してしまう（最新は裏で読み込む）
  const [initialLoadDone, setInitialLoadDone] = useState(!!snap0);
  // 最新が全部そろったか（前回のデータを出しているあいだは false）
  const [freshDone, setFreshDone] = useState(false);
  // 野外置場タブのデータをいつ取ったか（このページを開いてから）と、取り中の本数
  const [yardTabAt, setYardTabAt] = useState(null);
  const [yardTabPending, setYardTabPending] = useState(0);

  const isGasEnv = typeof google !== "undefined" && google.script && google.script.run;

  const markLoaded = (key) => {
    setLoadedKeys((prev) => {
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };
      if (LOAD_KEYS.every((k) => next[k])) { setInitialLoadDone(true); setFreshDone(true); }
      return next;
    });
  };

  /* ★ 12/8 落合さん「全体的タブだったり中身だったり整理出来る？」→ 8つを5つに。
       前のタブの名前（#yardcap など）は新しいタブへ読み替える */
  // ★ 12/8 落合さん「今日、受注、出荷、在庫、生産にして」→ 並びと名前を短く
  const tabs = [
    { id: "home", label: "今日" },
    { id: "orders", label: "受注" },
    { id: "ship", label: "出荷" },
    { id: "stock", label: "在庫" },
    { id: "prod", label: "生産" },
  ];

  // force が true のときはキャッシュを無視して取り直す（更新ボタン・編集直後用）。
  // 配車グリッドの取得。週を切り替えたときはこれだけ呼ぶ（ほかを取り直さない）
  /* ★ 12/5 落合さん「次の週毎回読み込みダルい」：読んだ週を画面で覚えておき、前後の週も先に読んでおく。
       週を変えたら覚えている週をすぐ出し、裏で取り直して新しければ差し替える。
       force（更新ボタン・マスを保存した後）は覚えている週を全部捨てる（配車表が変わったため）。
       silent は先読み（画面には出さない）。返ってきた週が今見ている週でなければ画面には置かない（速く押したときに前の週が出ないように）。 */
  const gridCache = React.useRef({});
  const gridWeekRef = React.useRef(0);
  const prefetchGridAround = (week, g) => {
    [[week + 1, g && g.hasNext !== false], [week - 1, g && g.hasPrev !== false]].forEach(([w, ok]) => {
      if (ok && !gridCache.current[w]) fetchDispatchGrid(w, false, null, true);
    });
  };
  const fetchDispatchGrid = (week, force, done, silent) => {
    if (!isGasEnv) { if (done) done(); return; }
    if (force === true) gridCache.current = {};
    google.script.run
      .withSuccessHandler((g) => {
        if (g && !g.error) gridCache.current[week] = g;
        if (!silent && week === gridWeekRef.current) setLive((prev) => ({ ...prev, dispGrid: g }));
        if (done) done();
        if (!silent && g && !g.error) prefetchGridAround(week, g);
      })
      .withFailureHandler((err) => {
        if (!silent && week === gridWeekRef.current) setLive((prev) => ({ ...prev, dispGrid: { error: errMsg_(err) } }));
        if (done) done();
      })
      .getDispatchGridData(force === true, week);
  };

  // マスを1つ保存する。
  // ★ 保存できたらサーバから取り直す。画面だけ書き換えると、本当は保存できて
  //   いないのに直ったように見える状態を作ってしまう（配車表は本番のデータ）。
  const saveDispatchCell = (e) => {
    if (!isGasEnv) return;
    setGridSaving(true);
    google.script.run
      .withSuccessHandler((r) => {
        setGridSaving(false);
        if (r && r.error) { window.alert("保存できませんでした：" + r.error); return; }
        fetchDispatchGrid(gridWeek, true);
      })
      .withFailureHandler((err) => {
        setGridSaving(false);
        window.alert("保存できませんでした：" + errMsg_(err));
      })
      .setDispatchCell({ row: e.row, col: e.col, value: e.value });
  };

  /* ★ ここで force を立ててはいけない。週を変えるたびにキャッシュを無視して
       取り直すことになり、そのたびにシート全体の読み取りと出荷実績の索引作りが
       走って、切り替えが毎回重かった。鮮度は5分の期限と、セルを書き換えたときの
       消し込みで足りている（すぐ取り直したいときは更新ボタンが force を立てる）。 */
  const changeGridWeek = (week) => {
    gridWeekRef.current = week;
    setGridWeek(week);
    const hit = gridCache.current[week];
    // 覚えている週はすぐ出す（裏で取り直す）。無ければ読み込み中にする
    setLive((prev) => ({ ...prev, dispGrid: hit || null }));
    fetchDispatchGrid(week, false);
  };

  /* ★ 起動時に取るもの。1つずつ「取りに行く」と「受け取ったら置く」を持つ。
       まずサーバの作り置きを1回でまとめて受け取り（getDashboardBundle）、
       作り置きに無かったものだけをここから1本ずつ取りに行く。 */
  const parseYardMap = (json) => {
    try {
      const parsed = typeof json === "string" ? JSON.parse(json) : json;
      const toMap = (arr) => {
        const m = {};
        (arr || []).forEach((r) => { if (r && r.found && r.pos != null) m[String(r.pos)] = r; });
        return m;
      };
      setYardLive({ "50k": toMap(parsed["50k"]), "20k": toMap(parsed["20k"]) });
    } catch (e) {
      // パース失敗時は静的データのまま（何もしない）
    }
  };
  // ★ markLoaded は名前を直書きで渡す（build.js が LOAD_KEYS との食い違いを文字で確かめるため）
  const put = (liveKey, mark, extra) => (d) => {
    setLive((prev) => ({ ...prev, [liveKey]: d, ...(extra || {}) }));
    mark();
  };
  const putErr = (liveKey, mark, asField) => (err) => {
    setLive((prev) => asField
      ? { ...prev, [liveKey]: { error: errMsg_(err) } }
      : { ...prev, error: errMsg_(err), ...(liveKey === "inventory" ? { loading: false } : {}) });
    mark();
  };
  const LIVE_SPEC = {
    inventory:  { ok: put("inventory", () => markLoaded("inventory"), { loading: false }), ng: putErr("inventory", () => markLoaded("inventory")),
                  call: (r, f) => r.getInventoryDashboardData(f) },
    shipping:   { ok: put("shipping", () => markLoaded("shipping")), ng: putErr("shipping", () => markLoaded("shipping")),
                  call: (r, f) => r.getShippingDashboardData(f) },
    orderPlan:  { ok: put("orderPlan", () => markLoaded("orderPlan")), ng: putErr("orderPlan", () => markLoaded("orderPlan")),
                  call: (r, f) => r.getOrderPlanDashboardData(f) },
    dispatch:   { ok: put("dispatch", () => markLoaded("dispatch")), ng: putErr("dispatch", () => markLoaded("dispatch")),
                  call: (r, f) => r.getDispatchTodayData(f) },
    // 蓄積シートから在庫推移を取得
    invTrend:   { ok: put("invTrend", () => markLoaded("invTrend")), ng: putErr("invTrend", () => markLoaded("invTrend"), true),
                  call: (r, f) => r.getInventoryTrendData(f) },
    // 在庫・出荷・受注を月でそろえたまとめ
    monthly:    { ok: put("monthly", () => markLoaded("monthly")), ng: putErr("monthly", () => markLoaded("monthly"), true),
                  call: (r, f) => r.getMonthlyCombinedData(f) },
    // アーム（建機）の出荷予定。アームタブに出す
    armPlan:    { ok: put("armPlan", () => markLoaded("armPlan")), ng: putErr("armPlan", () => markLoaded("armPlan"), true),
                  call: (r, f) => r.getArmShipPlan(f) },
    // アームの月別出荷実績（年度はじめから）。実績・推移タブに出す
    armMonthly: { ok: put("armMonthly", () => markLoaded("armMonthly")), ng: putErr("armMonthly", () => markLoaded("armMonthly"), true),
                  call: (r, f) => r.getArmMonthlyData(f) },
    // ヤードマップ（50k/20k）を、実際のスプレッドシートの最新状態に合わせて取得
    yardMap:    { ok: (json) => { markLoaded("yardMap"); parseYardMap(json); }, ng: () => markLoaded("yardMap"),
                  call: (r, f) => r.getYardMapUpdatesBothWithOrderText(
                    MAP_50K.blocks.map((b) => ({ pos: String(b.pos) })),
                    MAP_20K.blocks.map((b) => ({ pos: String(b.pos) })), f) },
  };
  const fetchOne = (key, force) => {
    const sp = LIVE_SPEC[key];
    sp.call(google.script.run.withSuccessHandler(sp.ok).withFailureHandler(sp.ng), force === true);
  };

  /* ★ 12/23 落合さん（在庫の上のカードが「—」「undefined か所」）：問い合わせが1回失敗しただけで、前の数字を消していた。
       失敗したら前の数字を残したまま、3秒後・10秒後に取り直す。3回とも駄目なときだけ、数字が無ければエラーにする */
  const fetchYardCap = (tries) => {
    const miss = (msg) => {
      markLoaded("yardCap");
      if (tries < 2) { setTimeout(() => fetchYardCap(tries + 1), tries ? 10000 : 3000); return; }
      setLive((prev) => prev.yardCap && !prev.yardCap.error ? prev : { ...prev, yardCap: { error: msg } });
    };
    google.script.run
      .withSuccessHandler((yc) => {
        if (!yc || yc.error) { miss(errMsg_(yc && yc.error)); return; }
        setLive((prev) => ({ ...prev, yardCap: yc })); markLoaded("yardCap");
      })
      .withFailureHandler((err) => miss(errMsg_(err)))
      .getYardCapacitySummary();
  };

  const fetchLiveData = (force) => {
    setNow(new Date());
    // GAS環境(google.script.run が使える)でだけ実データを取りに行く。
    // それ以外（このプレビューなど）ではダミー/前回確認済みの値のままにする。
    if (!isGasEnv) {
      setLive((prev) => ({ ...prev, loading: false }));
      setInitialLoadDone(true);
      return;
    }
    // 「今日」も一緒に取り直す（5分ごとの自動更新・更新ボタン）。サーバで5分キャッシュしているので軽い
    fetchHome(force === true);
    setLive((prev) => ({ ...prev, loading: true, error: null }));

    /* ★ getShippingActualsSummary の取得はやめた（2026/09/13）。
         使っていたのは「月次出荷実績」カードだけで、そのカードを消したため。
         集計そのものはサーバ側で getMonthlyCombinedData が使っているので、
         「在庫・出荷・受注」の数字は今までどおり出る。 */

    // 野外置場の合計（KPI用）。シートを読むだけで軽いので、いつも1本で取る
    fetchYardCap(0);
    google.script.run
      .withSuccessHandler((u) => { setLive((prev) => ({ ...prev, yardCapUrl: u })); })
      .withFailureHandler((err) => { setLive((prev) => ({ ...prev, yardCapUrl: { error: errMsg_(err) } })); })
      .getYardCapacityUrl();

    const all = Object.keys(LIVE_SPEC);
    // 更新ボタン（force）は作り置きを使わず、全部を作り直す
    if (force === true) {
      all.forEach((k) => fetchOne(k, true));
      fetchDispatchGrid(gridWeek, true, () => markLoaded("dispGrid"));
      return;
    }
    /* ★ 作り置きを1回でまとめて受け取る。1本ずつ呼ぶとGASの起動待ちが本数ぶん
         重なって遅かった。作り置きに無いものだけ1本ずつ取りに行く。
         まとめて受け取れなかったとき（古いサーバなど）は全部を1本ずつ。 */
    const fallback = () => {
      all.forEach((k) => fetchOne(k, false));
      fetchDispatchGrid(gridWeek, false, () => markLoaded("dispGrid"));
    };
    const runB = google.script.run;
    if (typeof runB.getDashboardBundle !== "function") { fallback(); return; }
    runB
      .withSuccessHandler((b) => {
        if (!b || !b.data) { fallback(); return; }
        const data = b.data;
        all.forEach((k) => { if (k in data) LIVE_SPEC[k].ok(data[k]); else fetchOne(k, false); });
        // 配車表は今週のぶんだけ作り置きにある。別の週を見ているときはその週を取る
        if (gridWeek === 0 && data.dispGrid) {
          setLive((prev) => ({ ...prev, dispGrid: data.dispGrid })); markLoaded("dispGrid");
          if (!data.dispGrid.error) { gridCache.current[0] = data.dispGrid; prefetchGridAround(0, data.dispGrid); }
        } else {
          fetchDispatchGrid(gridWeek, false, () => markLoaded("dispGrid"));
        }
        // 生産計画（野外置場タブ）も作り置きにあれば先に置いておく
        if (data.plan) setLive((prev) => ({ ...prev, plan: data.plan }));
      })
      .withFailureHandler(() => fallback())
      .getDashboardBundle();
  };

  /* 野外置場タブの中身。
     ★ 起動時には取らない。置場の一覧・履歴・推移で3回呼ぶことになり、
       最初の表示がそのぶん遅くなる。このタブを開いたときに取る。
     ★ キャッシュも付けない。直した直後に古い数字が出ると、
       直したつもりが直っていないように見えて一番困る。 */
  /* ---- 出荷の進捗（作業記録）。タブを開いたときに取る。押したら返ってきた最新で差し替える ---- */
  const [worker, setWorker] = useState(workerLoad_);
  const [shipBusy, setShipBusy] = useState(false);     // 読み込み中（ボタンは止めない）
  const [shipSaving, setShipSaving] = useState(null);   // 記録中の指図書のキー（そのボタンだけ「記録中…」）
  const [shipMsg, setShipMsg] = useState(null);         // { text, tone }。押したら必ず何か出す
  const [shipAt, setShipAt] = useState(0);
  const flashShip = (text, tone) => {
    setShipMsg({ text, tone, t: Date.now() });
    if (tone === "ok") setTimeout(() => setShipMsg((m) => (m && m.text === text ? null : m)), 4000);
  };
  const chooseWorker = (v) => { setWorker(v); workerSave_(v); };
  /* 「今日」の画面。サーバで集めたもの（getHomeSummary）。関数が無いサーバでは呼ばない（最初のタブなので落とさない） */
  const [homeAt, setHomeAt] = useState(0);
  const fetchHome = (force) => {
    if (!isGasEnv) return;
    setHomeAt(Date.now());
    const run = google.script.run
      .withSuccessHandler((d) => setLive((prev) => ({ ...prev, home: d })))
      .withFailureHandler((err) => setLive((prev) => ({ ...prev, home: { error: errMsg_(err), alerts: [] } })));
    if (run && typeof run.getHomeSummary === "function") run.getHomeSummary(force === true);
  };
  const fetchShip = (force) => {
    if (!isGasEnv) return;
    setShipAt(Date.now());
    setShipBusy(true);
    try {
      google.script.run
        .withSuccessHandler((d) => { setShipBusy(false); setLive((prev) => ({ ...prev, shipProg: d })); })
        .withFailureHandler((err) => { setShipBusy(false); setLive((prev) => ({ ...prev, shipProg: { error: errMsg_(err) } })); })
        .getShipProgress(force === true);
      google.script.run
        .withSuccessHandler((d) => setLive((prev) => ({ ...prev, workStaff: d })))
        .withFailureHandler(() => {})
        .getWorkStaff();
      /* ★ マークの写真照合は今は止めている（gas_paused/。落合さん 10/27「今は手でチェック」）。
           サーバに関数が無いと呼んだ時点で投げるので、別に囲む（出荷の進捗まで止めない）。
           無ければ📷は出さず、手で押すだけになる。 */
      try {
        const run = google.script.run.withSuccessHandler((d) => setMarkAi(d)).withFailureHandler(() => setMarkAi(null));
        if (typeof run.getMarkAiStatus === "function") run.getMarkAiStatus(); else setMarkAi(null);
      } catch (e2) { setMarkAi(null); }
    } catch (e) { setShipBusy(false); setLive((prev) => ({ ...prev, shipProg: { error: errMsg_(e) } })); }
  };
  /* ★ ハンドラを付けてから呼ぶ（google.script.run は呼ぶたびに別の入れものを返す）。
     ★ 押したら必ず目に見える反応を出す（10/26 落合さん「ボタン押してもなんもならん」）。
       押した行のボタンは「記録中…」、終わったら上に「記録しました」、だめなら赤で理由。 */
  const runShip = (invoke, key, what) => {
    if (!isGasEnv) return;
    setShipSaving(key);
    flashShip(what + " を記録しています…", "info");
    try {
      invoke(google.script.run
        .withSuccessHandler((d) => {
          setShipSaving(null);
          if (d && d.days) setLive((prev) => ({ ...prev, shipProg: d }));
          flashShip(d && d.dupSkipped ? what + " は、もう済んでいました（ほかの端末で押されています）" : "✓ " + what + " を記録しました", d && d.dupSkipped ? "warn" : "ok");
        })
        .withFailureHandler((err) => {
          setShipSaving(null);
          flashShip("記録できませんでした：" + errMsg_(err), "error");
        }));
    } catch (e) { setShipSaving(null); flashShip("記録できませんでした：" + errMsg_(e), "error"); }
  };
  const stepUi = (o, step, memo) => runShip((r) => r.recordShipStep({ key: o.key, step, name: worker, qty: o.qty, memo: memo || "" }), o.key, shipLabel_(o) + " の" + step);
  /* マークの写真照合。AIの判定は10〜20秒かかるので、その行は「照合中…」にしておく */
  const [markAi, setMarkAi] = useState(null);
  const [markResults, setMarkResults] = useState({});
  const photoUi = (o, dataUrl) => {
    if (!isGasEnv) return;
    setShipSaving(o.key);
    flashShip(shipLabel_(o) + " のマークを写真で照合しています…（10〜20秒）", "info");
    try {
      google.script.run
        .withSuccessHandler((r) => {
          setShipSaving(null);
          if (r && r.progress && r.progress.days) setLive((prev) => ({ ...prev, shipProg: r.progress }));
          setMarkResults((m) => ({ ...m, [o.key]: r }));
          const v = (r && r.verdict) || {};
          flashShip(v.result === "一致" ? "✓ " + shipLabel_(o) + " のマークは一致。記録しました" : shipLabel_(o) + " のマークは「" + v.result + "」。下の理由を見てください", v.result === "一致" ? "ok" : v.result === "違う" ? "error" : "warn");
        })
        .withFailureHandler((err) => { setShipSaving(null); flashShip("照合できませんでした：" + errMsg_(err), "error"); })
        .checkMarkPhoto({ key: o.key, name: worker, image: dataUrl, mime: "image/jpeg" });
    } catch (e) { setShipSaving(null); flashShip("照合できませんでした：" + errMsg_(e), "error"); }
  };
  const setKeyUi = (key, done) => {
    if (!isGasEnv) return;
    google.script.run
      .withSuccessHandler((st) => { setMarkAi(st); if (done) done(); flashShip(st && st.hasKey ? "✓ AIのキーを入れました" : "キーを消しました", "ok"); })
      .withFailureHandler((err) => flashShip("キーを入れられませんでした：" + errMsg_(err), "error"))
      .setMarkAiKey(key);
  };
  const cancelShipUi = (id, o, step) => runShip((r) => r.cancelWorkRecord({ id, name: worker }), o ? o.key : id, (o ? shipLabel_(o) + " の" : "") + (step || "") + "の取消");
  const fetchWorkLog = () => {
    if (!isGasEnv) return;
    setLive((prev) => ({ ...prev, workLog: null }));
    try {
      google.script.run
        .withSuccessHandler((d) => setLive((prev) => ({ ...prev, workLog: d })))
        .withFailureHandler((err) => setLive((prev) => ({ ...prev, workLog: { error: errMsg_(err) } })))
        .getWorkLog({});
    } catch (e) { setLive((prev) => ({ ...prev, workLog: { error: errMsg_(e) } })); }
  };
  const addStaffUi = (name, role, done) => {
    if (!isGasEnv) return;
    setShipBusy(true);
    google.script.run
      .withSuccessHandler((d) => { setShipBusy(false); setLive((prev) => ({ ...prev, workStaff: d })); if (done) done(); })
      .withFailureHandler((err) => { setShipBusy(false); window.alert("足せませんでした: " + errMsg_(err)); })
      .addWorkStaff(name, role);
  };

  /* ---- 在庫の動き（移動・持ち出し・廃棄）。記録したら置場の一覧も取り直す ---- */
  const [moveSaving, setMoveSaving] = useState(false);
  const [moveMsg, setMoveMsg] = useState(null);
  const flashMove = (text, tone) => {
    setMoveMsg({ text, tone });
    if (tone === "ok") setTimeout(() => setMoveMsg((m) => (m && m.text === text ? null : m)), 5000);
  };
  const runMove = (invoke, what, done, okText) => {
    if (!isGasEnv) return;
    setMoveSaving(true);
    flashMove(what + " を記録しています…", "info");
    try {
      invoke(google.script.run
        .withSuccessHandler((d) => {
          setMoveSaving(false);
          if (d && d.rows) setLive((prev) => ({ ...prev, stockMoves: d }));
          flashMove(okText || ("✓ " + what + " を記録しました（置場の本数も動かしました）"), "ok");
          if (done) done();
          fetchYardTab();
        })
        .withFailureHandler((err) => { setMoveSaving(false); flashMove("記録できませんでした：" + errMsg_(err), "error"); }));
    } catch (e) { setMoveSaving(false); flashMove("記録できませんでした：" + errMsg_(e), "error"); }
  };
  const moveUi = (req, done) => runMove((r) => r.recordStockMove(req), req.kind + " " + req.size + " " + req.qty + "本", done);
  const cancelMoveUi = (id) => runMove((r) => r.cancelStockMove({ id, name: worker }), "取消", null, "✓ 取り消しました（置場の本数を元に戻しました）");

  const fetchYardTab = () => {
    if (!isGasEnv) return;
    // ★ いつ取ったかと、まだ返ってきていない本数（前回のデータを出したまま裏で取り直すため）
    setYardTabAt(Date.now());
    setYardTabPending(9);
    const done1 = () => setYardTabPending((n) => Math.max(0, n - 1));
    /* ★ 1本でも呼べなかったら（関数が無いなど）、その1本だけエラーにする。
         裏で先に取っておく読み込みが、画面全体を止めてはいけない。 */
    const one = (key, call) => {
      const ng = (err) => { done1(); setLive((prev) => ({ ...prev, [key]: { error: errMsg_(err) } })); };
      try {
        call(google.script.run
          .withSuccessHandler((d) => { done1(); setLive((prev) => ({ ...prev, [key]: d })); })
          .withFailureHandler(ng));
      } catch (e) { ng(e); }
    };
    one("yardTab", (r) => r.getYardTabData());
    one("yardDaily", (r) => r.getYardDailyTotals());
    one("yardLog", (r) => r.getYardChangeLog("", 60));
    one("lots", (r) => r.getProdLots("", 60));
    one("cTypes", (r) => r.getContainerTypes());
    one("plan", (r) => r.getProdPlanData(false));
    // 生産の実績（重量転記アプリで量った本数。計画と並べる）
    one("prodActual", (r) => r.getProdActuals(62));
    // 在庫の動き（作業記録）と、記録する人の名前
    one("stockMoves", (r) => r.getStockMoves({}));
    one("workStaff", (r) => r.getWorkStaff());
  };

  /* 生産の流れ（登録・受検・入庫）。
     ★ どれも保存できたらサーバから取り直す。入庫は置場の実績数も動かすので、
       置場の一覧とKPIも一緒に取り直す（画面だけ書き換えると食い違う）。 */
  const runLotAction = (invoke, done) => {
    if (!isGasEnv) return;
    setYardSaving(true);
    /* ★ ハンドラを付けてから呼ぶ。google.script.run は呼ぶたびに別の
         入れものを返すので、先にメソッドを呼ぶと結果を受け取れない。 */
    invoke(google.script.run
      .withSuccessHandler((r) => {
        setYardSaving(false);
        if (r && r.ok === false) { window.alert(r.error || "できませんでした"); return; }
        if (done) done();
        fetchYardTab();
        fetchYardCap(0);
      })
      .withFailureHandler((err) => { setYardSaving(false); window.alert(errMsg_(err)); }));
  };
  const addLot = (form, done) => runLotAction((run) => run.addProdLot({
    生産日: form.生産日, 機種コード: form.機種コード, 接頭辞: form.接頭辞,
    開始: form.開始, 終了: form.終了, 備考: form.備考 }), done);
  const inspectLot = (id) => runLotAction((run) => run.markLotInspected(id));
  const stockInLot = (id, no, done) => runLotAction((run) => run.stockInLot(id, no), done);
  const placeLot = (id, no, done) => runLotAction((run) => run.placeProdLot(id, no), done);
  const placeBaraLots = (ids, no, done) => runLotAction((run) => run.placeBaraLots(ids, no), done);
  const cancelLot = (id, done) => runLotAction((run) => run.cancelProdLot(id, "画面から取消"), done);
  const holdLot = (id, reason, done) => runLotAction((run) => run.setLotHold(id, reason), done);

  /* 本数を直して保存する。
     ★ 保存できたらサーバから取り直す。画面だけ書き換えると、本当は保存
       できていないのに直ったように見える状態を作ってしまう（配車表と同じ考え）。 */
  // 実績・推移タブを開いたら、生産の実績（重量転記アプリ）を取る。野外置場タブで取っていればそれを使う
  useEffect(() => {
    if (tab !== "prod" || !isGasEnv || (live.prodActual && !live.prodActual.error)) return;
    // ★ 呼べなくても（関数が無い・古い版など）画面全体を止めない。このカードだけエラーにする
    try {
      google.script.run
        .withSuccessHandler((d) => setLive((prev) => ({ ...prev, prodActual: d })))
        .withFailureHandler((e) => setLive((prev) => ({ ...prev, prodActual: { error: errMsg_(e) } })))
        .getProdActuals(62);
    } catch (e) { setLive((prev) => ({ ...prev, prodActual: { error: errMsg_(e) } })); }
  }, [tab]);

  const saveYardCount = (no, updates, done) => {
    if (!isGasEnv) return;
    setYardSaving(true);
    google.script.run
      .withSuccessHandler((r) => {
        setYardSaving(false);
        if (r && r.error) { window.alert("保存できませんでした：" + r.error); return; }
        if (done) done();
        fetchYardTab();
        // 上のKPI（合計・満杯の置場）も取り直す
        fetchYardCap(0);
      })
      .withFailureHandler((err) => {
        setYardSaving(false);
        window.alert("保存できませんでした：" + errMsg_(err));
      })
      .saveYardLocation(no, updates);
  };

  useEffect(() => {
    fetchLiveData();
    const timer = setInterval(() => fetchLiveData(false), 5 * 60 * 1000); // 5分ごとに自動更新（キャッシュ利用）
    return () => clearInterval(timer);
  }, []);

  // 最新がそろったら端末に残す。何度も続けて変わるので、落ち着いてから1回だけ
  useEffect(() => {
    if (!freshDone) return;
    const t = setTimeout(() => snapSave_(live, yardLive), 1500);
    return () => clearTimeout(t);
  }, [freshDone, live, yardLive]);

  /* ★ 野外置場タブは、起動の読み込みが終わったら裏で先に取っておく。
       今まではタブを開いてから6本を取りに行っていて、開くたびに待たされた。 */
  useEffect(() => {
    if (freshDone && !yardTabAt) fetchYardTab();
    // ★ 12/16 落合さん「コンテナ予定表毎回読み込みダルい」：起動の読み込みが終わったら、コンテナ予定も裏で先に取っておく（30分より古いときだけ）
    if (freshDone && isGasEnv) {
      const m = memoGet_("containerPlan");
      if (!m || Date.now() - m.t > 30 * 60 * 1000) {
        try {
          const run = google.script.run.withSuccessHandler((r) => memoSet_("containerPlan", r)).withFailureHandler(() => {});
          if (run && typeof run.getContainerPlan === "function") run.getContainerPlan(false);
        } catch (e) { /* 先に取れなくても、開いたときに取る */ }
      }
    }
  }, [freshDone]);
  /* タブを開いたとき、取ってから1分以上たっていれば裏で取り直す。
     前回のデータは出したままにして、そろったら差し替える。 */
  useEffect(() => {
    if ((tab === "stock" || tab === "prod") && (!yardTabAt || Date.now() - yardTabAt > 3 * 60 * 1000)) fetchYardTab();   // 12/9 1分 → 3分
    // 出荷の進捗はほかの端末でも押されるので、開くたびに30秒以上たっていれば取り直す
    if (tab === "ship" && (!shipAt || Date.now() - shipAt > 2 * 60 * 1000)) fetchShip(false);   // 12/9 30秒 → 2分
    if (tab === "home" && (!homeAt || Date.now() - homeAt > 3 * 60 * 1000)) fetchHome(false);   // 12/9 1分 → 3分
  }, [tab]);

  const dateLabel = now.toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  const timeLabel = now.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });

  /* ★ 見本の数字（〜_FALLBACK）は、サーバの無いプレビューでだけ使う。
       本番（GAS）で読めなかったときや空のときに見本を出すと、8月の見本の数字や
       指図書・受注の一覧が本物のように出てしまっていた（新規受注が無い日に
       「26/08/07 …」が出る、月初に先月の見本の指図書が出る、など）。
       本番では、読めなければ「—」、空なら空と出す。 */
  const useDummy = !isGasEnv;
  const fmtN = (n) => (n == null ? "—" : Number(n).toLocaleString());
  const shippingTotal = live.shipping ? live.shipping.total : (useDummy ? SHIPPING_TOTAL_FALLBACK : null);
  const shippingToday = live.shipping ? live.shipping.todayCount : (useDummy ? SHIPPING_TODAY_FALLBACK : null);
  // 指図書フォルダは月ごとに自動判定される（GAS側で実施済み）。表示ラベルも
  // 実際に使われた月（live.shipping.folder、例:"9月"）に合わせる。
  // 未取得時は現在の日本時間の月をフォールバックとして使う。
  const shippingMonthLabel = (live.shipping && live.shipping.folder)
    ? live.shipping.folder
    : `${new Date().getMonth() + 1}月`;
  const shippingOrders = live.shipping
    ? (live.shipping.recent || []).map((o) => ({
        date: o.date.slice(5).replace("-", "/"),
        orderNo: o.orderNo,
        fileName: o.fileName,
        url: o.url,
      }))
    : (useDummy ? SHIPPING_ORDERS_FALLBACK : []);

  const planTotal = live.orderPlan ? live.orderPlan.totalOrders : (useDummy ? ORDERPLAN_TOTAL_FALLBACK : null);
  const planRecent = live.orderPlan
    ? (live.orderPlan.recent || [])
    : (useDummy ? ORDERPLAN_RECENT_FALLBACK : []);
  let planBySize = useDummy ? ORDERPLAN_BYSIZE_FALLBACK : [];
  if (live.orderPlan && live.orderPlan.bySize) {
    const by = live.orderPlan.bySize;
    const order = ["2K", "5K", "8K", "10K", "20K_三部軽量", "20K_直付", "30K", "50K_軽量型", "50K_S"];
    const picked = order
      .map((key) => (by[key] ? { label: by[key].label, count: by[key].count } : null))
      .filter(Boolean);
    if (picked.length > 0 || !useDummy) planBySize = picked;
  }
  // サイズ別が1つも無い（読めていない）なら合計は出さない（0本と見分けるため）
  const planLpTotalForKpi = planBySize.length ? planBySize.reduce((sum, s) => sum + s.count, 0) : null;
  const planStale = live.orderPlan && !live.orderPlan.error ? planStale_(live.orderPlan.file, now) : null;

  const dispatchDateLabel = live.dispatch && live.dispatch.dateLabel ? live.dispatch.dateLabel : (useDummy ? DISPATCH_DATE_FALLBACK : "—");
  const dispatchShipments = live.dispatch && live.dispatch.shipments ? live.dispatch.shipments : (useDummy ? DISPATCH_SHIPMENTS_FALLBACK : []);
  const dispatchWeek = live.dispatch && live.dispatch.week && live.dispatch.week.length > 0
    ? live.dispatch.week
    : (useDummy
      ? [{ dateLabel: dispatchDateLabel, shipments: dispatchShipments, qty20k: 6, qty50k: 282, koguchi20k: 6, koguchi50k: 32, kontena20k: 0, kontena50k: 0 }]
      : []);

  const inv50 = live.inventory && live.inventory.sizes && live.inventory.sizes["50k"] ? live.inventory.sizes["50k"].total : (useDummy ? INVENTORY_FALLBACK[0].total : null);
  const inv20 = live.inventory && live.inventory.sizes && live.inventory.sizes["20k"] ? live.inventory.sizes["20k"].total : (useDummy ? INVENTORY_FALLBACK[1].total : null);
  const invTotal = live.inventory && live.inventory.totals ? live.inventory.totals.total : (useDummy ? INV_TOTAL_FALLBACK : null);
  const inventory = [
    { size: "50k", label: "50kg 容器", total: inv50, tone: "ok" },
    { size: "20k", label: "20kg 容器", total: inv20, tone: "ok" },
  ];

  /* 容器種別（2K/5K/8K/10K/20K各種/30K/50K各種）ごとの在庫内訳。
     getInventoryDashboardData の bySize（在庫照会CSVの「分類」列から集計したもの）を、
     受注タブの「サイズ別受注本数」と同じ並び順・キーで配列にする。 */
  let invBySize = [];
  if (live.inventory && live.inventory.bySize) {
    const by = live.inventory.bySize;
    const order = ["2K", "5K", "8K", "10K", "20K_三部軽量", "20K_直付", "30K", "50K_軽量型", "50K_S"];
    invBySize = order.map((key) => (by[key] ? { size: key, label: by[key].label, count: by[key].count } : null))
      .filter(Boolean);
  }

  let invByYear = useDummy ? INV_BY_YEAR_FALLBACK : [];
  let invOldest = useDummy ? OLDEST_KOKUIN_FALLBACK : null;
  if (live.inventory && live.inventory.sizes) {
    const merged = {};
    let oldestKey = null;
    ["50k", "20k"].forEach((sz) => {
      const s = live.inventory.sizes[sz];
      if (!s || !s.byYear) return;
      Object.keys(s.byYear).forEach((yr) => { merged[yr] = (merged[yr] || 0) + s.byYear[yr]; });
      if (s.oldest && (oldestKey === null || s.oldest < oldestKey)) oldestKey = s.oldest;
    });
    const years = Object.keys(merged).sort();
    if (years.length > 0) {
      invByYear = years.map((y) => ({ year: y + "年 製造", count: merged[y] })).reverse();
      invOldest = "'" + oldestKey;
    }
  }

  /* ★ 上のKPIと下の表がずれていた。
       KPIは getDispatchTodayData（今日から平日8日ぶんのローリング）、
       表は getDispatchGridData（配車表の週ブロック。前の週／次の週で動く）と、
       別々の週を別々に取ってきていたため。
       下の表と同じ週・同じ数字を出すよう、表のデータから集計する。
       表がまだ来ていないときだけ、今までのローリング集計に落とす。 */
  const dg = live.dispGrid;
  const dgDays = (dg && dg.days) || [];
  const dgOk = dgDays.length > 0 && dg.totals;
  const dgSum = (key) => dgDays.reduce((sum, d) => {
    const t = dg.totals[d.col];
    const v = t ? t[key] : null;
    return sum + (v != null ? Number(v) : 0);
  }, 0);
  // その週に「出荷」が入っているマスの延べ台数（日のチップの台数の合計と同じ数え方）
  const dgTruckTotal = dgDays.reduce((sum, d) => sum + ((dg.trucks || []).filter((t) => {
    const c = t.cells[d.col];
    return c && c.kind === "出荷";
  }).length), 0);

  /* ★ 12/5 落合さん「次の週を読み込み中に違う数字が出る」：週を変えると表を取り直すあいだ dispGrid が空になり、
       今日から7日の別の集計（dispatchWeek）に落ちて違う数字が出ていた。表を読み込み中は「—」にする。
       別の集計に落とすのは、表が読めなかったとき（エラー）だけ。 */
  const dgLoading = !dg;
  const dispatchWeekTruckTotal = dgOk ? dgTruckTotal : dgLoading ? null
    : dispatchWeek.reduce((sum, d) => sum + (d.shipments ? d.shipments.length : 0), 0);
  const dispatchWeekQty20k = dgOk ? dgSum("合計20k") : dgLoading ? null
    : dispatchWeek.reduce((sum, d) => sum + (d.qty20k != null ? d.qty20k : 0), 0);
  const dispatchWeekQty50k = dgOk ? dgSum("合計50k") : dgLoading ? null
    : dispatchWeek.reduce((sum, d) => sum + (d.qty50k != null ? d.qty50k : 0), 0);
  // どの週の数字なのかが分かるようにする（前の週／次の週で動くため）
  const dispatchWeekLabel = dgOk && dg.weekLabel ? dg.weekLabel : null;

  /* アームの集計。KPIと見出しの両方で使う。
     ★ 「今週」ではなく「今日から7日」で数える。出荷予定は週の区切りと
        関係なく入ってくるので、週で切ると金曜に見たとき来週ぶんが見えない。 */
  const armDays = (live.armPlan && live.armPlan.days) || [];
  const armNext = armDays.length > 0 ? armDays[0] : null;
  /* 今月の実績（アームの月別出荷から）。予定ではなく、今日までに出た台数。
     ★ 月別出荷はサーバ側で今日までに切ってあるので、今月の行をそのまま使える。 */
  const armToday = (live.armMonthly && live.armMonthly.today) || null;
  const armCur = (() => {
    const ms = (live.armMonthly && live.armMonthly.months) || [];
    if (!armToday) return null;
    const ym = armToday.slice(0, 7);
    return ms.filter((m) => m.年月 === ym)[0] || { 年月: ym, 台数: 0, 区分別: {} };
  })();
  const armCurLabel = armCur ? vizMonthLabel(armCur.年月) : "今月";
  /* 今月まるごと（これから出る予定も入れた数）。実績との差が「あと何台」。 */
  /* ★ 12/5 落合さん「12月の合計が少ない」：元の .xlsm の出荷明細は数日先（次の出荷日）までしか日付が入っておらず、
       それだけで数えると 12月 予定こみ が 82台（12/7まで）になっていた。下の一覧（出荷予定のJSON）には月末までの予定がある。
       今日までの実績 ＋ 一覧の明日から月末までの台数 で数える（サーバの数のほうが多ければそちら）。 */
  const armCurAll = (() => {
    const srv = (live.armMonthly && live.armMonthly.currentAll) || null;
    const plan = live.armPlan && !live.armPlan.error ? (live.armPlan.days || []) : null;
    if (!armCur || !armToday || !plan) return srv;
    const ym = armToday.slice(0, 7);
    const ahead = plan.filter((g) => String(g.date) > armToday && String(g.date).slice(0, 7) === ym)
      .reduce((a, g) => a + (g.count || 0), 0);
    const n = (armCur.台数 || 0) + ahead;
    return srv && srv.台数 > n ? srv : { 年月: ym, 台数: n, 区分別: {} };
  })();
  /* ★ 12/30 落合さん「アームに翌月出荷数も出して」。日程表から貯めた月まるごとの予定（一覧は31日先までなので月の途中で切れる）。
       一覧のほうが多ければそちら。予定が20日より前までしか入っていないうちは「◯日まで」と添える（ふだんの最終日は23日以降） */
  const armNextMonth = (() => {
    const srv = (live.armMonthly && !live.armMonthly.error && live.armMonthly.nextAll) || null;
    if (!srv) return null;
    const gs = ((live.armPlan && !live.armPlan.error && live.armPlan.days) || []).filter((g) => String(g.date).slice(0, 7) === srv.年月);
    const n = gs.reduce((a, g) => a + (g.count || 0), 0);
    const r = n > srv.台数 ? { 台数: n, 最終日: String(gs[gs.length - 1].date) } : srv;
    const last = r.最終日 ? Number(r.最終日.slice(8, 10)) : 0;
    return { 台数: r.台数, label: vizMonthLabel(srv.年月) + " 出荷予定" + (last && last < 20 ? "（" + last + "日まで）" : "") };
  })();
  /* 「（13日まで）」。実績の数字にはこれを必ず付ける（月まるごとと読み違えるため）。 */
  const armCurUntil = armToday ? "（" + vizArmDayLabel(armToday).split("/")[1] + "日まで）" : "";
  /* 年度はじめからの範囲（「4月〜9月」）。実績・推移のKPIの見出しに使う。 */
  const armRange = (() => {
    const ms = (live.armMonthly && live.armMonthly.months) || [];
    if (ms.length === 0) return "";
    return vizMonthLabel(ms[0].年月) + "〜" + vizMonthLabel(ms[ms.length - 1].年月);
  })();

  // タブごとのヘッダー見出し・KPIカードを組み立てる
  const tabHeaders = {
    home: { title: "今日", subtitle: dateLabel },
    ship: { title: "出荷", subtitle: dateLabel },
    stock: { title: "在庫", subtitle: dateLabel },
    orders: { title: "受注", subtitle: dateLabel },
    prod: { title: "生産", subtitle: dateLabel },
  };
  const currentHeader = tabHeaders[tab] || tabHeaders.home;


  /* あと何本入れられるか。空き区画の数 × 1区画の容量で数える。
     ★ 区画ごとの cnt は「今入っている本数」なので容量には使えない。
       50kgは1区画100本、20kgは1区画50本の固定。
     ★ 静的データのままだと最新の空き状況を反映しないので、マップと同じ
       マージ処理を通してから数える。 */
  const yard_emptyCountFor_ = (sz) => {
    const capacityPerBlock = sz === "50k" ? 100 : 50;
    const rawData = sz === "50k" ? MAP_50K : MAP_20K;
    const merged = yard_mergeLiveBlocks_(rawData, (yardLive && yardLive[sz]) || {});
    const emptyBlockCount = merged.blocks.reduce((sum, b) => sum + (b.kind === "empty" ? 1 : 0), 0);
    return emptyBlockCount * capacityPerBlock;
  };
  const yardEmpty50k = yard_emptyCountFor_("50k");
  const yardEmpty20k = yard_emptyCountFor_("20k");

  const tabKpis = {
    home: (() => {
      const h = live.home || {}, sh = h.ship || {}, al = h.alerts || [];
      const n = (d, k) => (d && d[k] != null ? Number(d[k]).toLocaleString() : "—");
      return [
        { label: "今日の出荷", value: n(sh.today, "本数"), unit: "本", icon: Truck, tone: "ok" },
        { label: "今日でまだのもの", value: n(sh.today, "まだ"), unit: "本", icon: Package, tone: sh.today && sh.today.まだ ? "warn" : "ok" },
        { label: "次の出荷日" + (sh.next ? " " + sh.next.label : ""), value: n(sh.next, "本数"), unit: "本", icon: Truck, tone: "neutral" },
        { label: "気をつけること", value: live.home && !live.home.error ? String(al.length) : "—", unit: "件", icon: Package,
          tone: al.some((a) => a.level === "red") ? "alert" : al.length ? "warn" : "ok" },
      ];
    })(),
    orders: [
      { label: `指図書 保存済(${shippingMonthLabel})`, value: shippingTotal == null ? "—" : String(shippingTotal), unit: "件", icon: FileText, tone: "ok" },
      {
        // ★ 12/11 どの日の表の前日比かを書く。新しい表が届いていなければ「新しい表なし」と黄色に
        label: "受注計画 前日比" + (planStale && planStale.date ? "（" + vizShortDate(planStale.date) + (planStale.missing.length ? "・新しい表なし" : "") + "）" : ""),
        value: (() => {
          const d = live.orderPlan && live.orderPlan.yesterdayDiff != null ? live.orderPlan.yesterdayDiff : null;
          if (d == null) return "—";
          return vizSigned_(d);
        })(),
        unit: "本", icon: Package, tone: planStale && planStale.missing.length ? "warn" : "ok"
      },
      // ★ 受注出荷計画表のサイズ別受注本数の合計。「LP容器 合計本数」だと在庫と見分けが付かなかった
      { label: "受注 合計本数（LP容器）", value: fmtN(planLpTotalForKpi), unit: "本", icon: Boxes, tone: "neutral" },
    ],
    /* ★ 12/16 落合さん「ここの順番を20kg在庫→20キロ搬入可能数」：サイズごとに 在庫 → 搬入可能数 を並べる（20kg が先）。
         呼び方は kg にそろえる。全サイズの合計は最後 */
    yard: [
      { label: "20kg 在庫", value: fmtN(inv20), unit: "本", icon: Boxes, tone: "ok" },
      { label: "20kg 搬入可能数", value: yardEmpty20k.toLocaleString(), unit: "本", icon: Boxes, tone: "neutral" },
      { label: "50kg 在庫", value: fmtN(inv50), unit: "本", icon: Boxes, tone: "ok" },
      { label: "50kg 搬入可能数", value: yardEmpty50k.toLocaleString(), unit: "本", icon: Boxes, tone: "neutral" },
      // ★ 全サイズ（10K・30Kなども）の合計。50kg＋20kgと合わないので、そうと書く
      { label: "在庫合計（全サイズ）", value: fmtN(invTotal), unit: "本", icon: Boxes, tone: "neutral" },
    ],
    // 実績・推移タブ。ほかのタブと同じ大きな数字のタイルを出す。
    // ★ 在庫は残高なので累計を出さない（4月〜9月の月末在庫を足しても意味が無い）。
    //   代わりに「最新の残高」と「年度はじめから何本増えたか」を出す。
    prod: (() => {
      const mc = live.monthly;
      const ms = mc && mc.months ? mc.months : [];
      const cur = ms.length > 0 ? ms[ms.length - 1] : null;
      const sum = (k) => ms.reduce((a, m) => a + (m[k] || 0), 0);
      // ★ 在庫の履歴は2026年8月17日から貯め始めたので、年度はじめ（4月）の
      //   在庫は存在しない。比較相手は「在庫データがある最初の月」であって
      //   年度はじめではない。ラベルにその月名を出して、何と比べているかを
      //   はっきりさせる（「年度はじめ比」と書くと嘘になる）。
      const invMonths = ms.filter((m) => m.在庫 != null);
      const invNow = invMonths.length > 0 ? invMonths[invMonths.length - 1].在庫 : null;
      const invFirst = invMonths.length > 1 ? invMonths[0].在庫 : null;
      const invDiff = invNow != null && invFirst != null ? invNow - invFirst : null;
      const invBase = invMonths.length > 1 ? vizMonthLabel(invMonths[0].年月) + "末比" : "";
      const range = ms.length > 0 ? vizMonthLabel(ms[0].年月) + "〜" + vizMonthLabel(ms[ms.length - 1].年月) : "";
      return [
        { label: "出荷 累計" + (range ? "（" + range + "）" : ""),
          value: ms.length ? vizComma(sum("出荷")) : "—",
          unit: "本", icon: Boxes, tone: "ok" },
        { label: cur ? vizMonthLabel(cur.年月) + " 出荷" : "今月 出荷",
          value: cur && cur.出荷 != null ? vizComma(cur.出荷) : "—", unit: "本",
          icon: Package, tone: "ok",
          sub: cur && cur.出荷予定 > 0 ? "予定 +" + vizComma(cur.出荷予定) + " 本" : undefined },
        { label: "LP容器 在庫", value: invNow != null ? vizComma(invNow) : "—",
          unit: "本", icon: Boxes, tone: "neutral",
          sub: invDiff != null ? vizSigned_(invDiff) + " 本（" + invBase + "）" : undefined },
        /* ★ アームは容器と単位が違う（台）。同じ並びに置くが、単位を「台」に
               しておけば取り違えない。中身は実績だけ（先の予定は入っていない）。 */
        { label: "アーム 累計" + (armRange ? "（" + armRange + "）" : ""),
          value: live.armMonthly && live.armMonthly.total != null
            ? vizComma(live.armMonthly.total) : "—",
          unit: "台", icon: Truck, tone: "neutral" },
      ];
    })(),
    dispatch: [
      { label: (dispatchWeekLabel || "週") + " 出荷台数", value: dispatchWeekTruckTotal == null ? "—" : String(dispatchWeekTruckTotal), unit: "台", icon: Truck, tone: "ok" },
      { label: (dispatchWeekLabel || "週") + " 20k", value: dispatchWeekQty20k == null ? "—" : dispatchWeekQty20k.toLocaleString(), unit: "本", icon: Boxes, tone: "ok" },
      { label: (dispatchWeekLabel || "週") + " 50k", value: dispatchWeekQty50k == null ? "—" : dispatchWeekQty50k.toLocaleString(), unit: "本", icon: Boxes, tone: "ok" },
      { label: (dispatchWeekLabel || "週") + " 総計", value: dispatchWeekQty20k == null || dispatchWeekQty50k == null ? "—" : (dispatchWeekQty20k + dispatchWeekQty50k).toLocaleString(), unit: "本", icon: Boxes, tone: "neutral" },
    ],
    arm: [
      /* ★ KPIカードは label/value/unit しか描いていない（sub は描かれない）ので、
             出荷先の内訳はここに入れず、下の日の見出しに出している。 */
      { label: armNext ? "次の出荷 " + armNext.label + "(" + armNext.weekday + ")" : "次の出荷",
        value: armNext ? String(armNext.count) : "—", unit: "台", icon: Truck, tone: "ok" },
      /* ★ 月の途中なので「◯日まで」と添える。添えないと月まるごとの数と
             読み間違える（9月の合計だと思われる）。 */
      { label: armCurLabel + " 出荷" + armCurUntil,
        value: armCur ? String(armCur.台数) : "—", unit: "台", icon: Package, tone: "ok" },
      /* ★ 13tonのKPIは外した（2列に並ぶので何の内訳か分からなかった）。
             機種別はカードの中に出している。 */
      { label: armCurLabel + " 予定こみ 合計", value: armCurAll ? String(armCurAll.台数) : "—",
        unit: "台", icon: Package, tone: "neutral" },
      { label: armNextMonth ? armNextMonth.label : "翌月 出荷予定", value: armNextMonth && armNextMonth.台数 ? String(armNextMonth.台数) : "—",
        unit: "台", icon: Package, tone: "neutral" },
    ],
    ship: (() => {
      const days = (live.shipProg && live.shipProg.days) || [];
      const today = days.find((d) => d.today);
      const next = days.find((d) => !d.past && !d.today);
      // ★ 全部本数で出す（10/26 落合さん：枚数ではなく本数）。当日は出荷済とみなすので
      //   「今日の出荷済」は出さない。今日と次の出荷日の本数と、そのうちまだ済んでいない本数
      //   （マーク・ダブルチェック・チェック完了のどれかがまだ）
      const n = (v) => Number(v || 0).toLocaleString();
      const pend = (d) => d ? (d.pendingQty != null ? d.pendingQty
        : d.items.reduce((a, o) => a + ((!o.mark || !o.dcheck || o.check === "チェック前") ? o.qty : 0), 0)) : 0;
      const tp = pend(today), np = pend(next);
      return [
        { label: "今日の出荷", value: today ? n(today.qty) : "—", unit: "本", icon: Truck, tone: "neutral" },
        { label: "今日でまだのもの", value: today ? n(tp) : "—", unit: "本", icon: AlertTriangle, tone: tp > 0 ? "warn" : "ok" },
        { label: next ? "次の出荷日 " + next.label + "(" + next.weekday + ")" : "次の出荷日", value: next ? n(next.qty) : "—", unit: "本", icon: FileText, tone: "neutral" },
        { label: "次の出荷日でまだのもの", value: next ? n(np) : "—", unit: "本", icon: AlertTriangle, tone: np > 0 ? "warn" : "ok" },
      ];
    })(),
    stock: (() => {
      const y = live.yardCap && !live.yardCap.error ? live.yardCap : null;   // 読めなかったときは「—」（undefined や 0 を出さない）
      const n = (v) => (v == null ? "—" : Number(v).toLocaleString());
      // 満杯(100%以上)が1つでもあれば赤、80%以上だけなら黄。
      const fullTone = y && y.over > 0 ? "alert" : (y && y.nearFull > 0 ? "warn" : "ok");
      return [
        { label: "野外置場 合計本数", value: n(y && y.total), unit: "本", icon: Boxes, tone: "neutral" },
        { label: "20kg 実績", value: n(y && y.a20), unit: "本", icon: Boxes, tone: "ok" },
        { label: "50kg 実績", value: n(y && y.a50), unit: "本", icon: Boxes, tone: "ok" },
        {
          label: y && y.over > 0 ? "満杯の置場" : "満杯に近い置場(80%以上)",
          value: y ? String(y.over > 0 ? y.over : y.nearFull) : "—",
          unit: "か所", icon: AlertTriangle, tone: fullTone
        },
      ];
    })(),
  };
  const currentKpis = tabKpis[tab] || tabKpis.home;

  // GAS環境で、まだ実データが揃っていない間は、古い数字を見せずに読み込み中の画面を出す
  if (isGasEnv && !initialLoadDone) {
    return (
      <div className="bg-slate-100 text-slate-900 flex items-center justify-center" style={{ position: "fixed", inset: 0, fontFamily: '"Noto Sans JP", system-ui, -apple-system, "Hiragino Kaku Gothic ProN", sans-serif' }}>
        {/* ★ 文字の下にリフトを置く。横に並べると、文字（約170px）と走る道（320px）で
               スマホの幅（390px）を超え、リフトが画面の右にはみ出していた */}
        <div className="flex items-center gap-3" style={{ flexDirection: "column" }}>
          <p className="text-sm text-slate-500">データを読み込んでいます…</p>
          <ForkliftLoader />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900" style={{ fontFamily: '"Noto Sans JP", system-ui, -apple-system, "Hiragino Kaku Gothic ProN", sans-serif' }}>
      {pdfDoc && <PdfViewer doc={pdfDoc} onClose={() => setPdfDoc(null)} />}
      {/* ヘッダー（タブごとに内容が変わる） */}
      <header style={{ background: NAVY }} className="text-white">
        <div className="nd-wrap px-4 py-4 flex items-center gap-3">
          <div className="w-1.5 h-9 rounded-full" style={{ background: SAFETY }} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-wide">{currentHeader.title}</h1>
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />稼働中
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">{currentHeader.subtitle}</p>
          </div>
          <button onClick={() => fetchLiveData(true)} className="flex items-center gap-1.5 text-[11px] text-slate-300 hover:text-white transition-colors">
            <RefreshCw size={13} className={live.loading ? "animate-spin" : ""} />
            <span className="tabular-nums">{timeLabel} 更新</span>
          </button>
        </div>
      </header>

      {/* ★ 前回のデータを出しているあいだは、そうと分かるように書く */}
      {snap0 && !freshDone && (
        <div className="text-[11px] text-center py-1" style={{ background: "#f1f5f9", color: "#64748b" }}>
          前回（{new Date(snap0.t).toLocaleString("ja-JP", { month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" })}）のデータを表示中・最新を読み込んでいます…
        </div>
      )}

      <main className="nd-wrap px-4 py-5 space-y-6">
        {/* KPI（タブごとに内容が変わる） */}
        <div className="nd-kpis">
          {currentKpis.map((k, i) => {
            const Icon = k.icon;
            const t = TONE[k.tone];
            return (
              <Card key={i} className={`nd-kpi p-3.5 ${k.tone === "alert" ? "ring-2 ring-red-200" : ""}`} style={{ display: "flex", flexDirection: "column" }}>
                <div className="nd-kpi-head flex items-center gap-1.5 mb-2">
                  <Icon size={15} className={t.text} />
                  <span className="text-[11px] text-slate-500 leading-tight">{k.label}</span>
                </div>
                {/* ★ 12/16 「段違い直して」：見出しが2行でも数字は下にそろえる */}
                <div className="flex items-baseline gap-1" style={{ marginTop: "auto" }}>
                  <span className="nd-kpi-val text-2xl font-bold tabular-nums text-slate-900">{k.value}</span>
                  <span className="text-[11px] text-slate-400">{k.unit}</span>
                </div>
              </Card>
            );
          })}
        </div>


        {/* タブ */}
        <div>
          {/* ★ 12/8 タブの並びは下に動かしても画面の上に残す（どこからでも切り替えられる） */}
          <div className="nd-tabbar flex gap-1 mb-4 overflow-x-auto -mx-1 px-1" data-tabbar="1">
            {tabs.map((tb) => {
              const active = tab === tb.id;
              return (
                <button
                  key={tb.id}
                  data-tab={tb.id}
                  onClick={(ev) => {
                    setOrdFirst(""); setTab(tb.id);
                    // 下まで見ていたら、新しいタブは頭から（タブの並びが上に来る所まで戻す）
                    try {
                      const box = ev.currentTarget.parentElement.parentElement.getBoundingClientRect();
                      if (box.top < 0) window.scrollTo(0, window.scrollY + box.top);
                    } catch (e) { /* 戻せなくてよい */ }
                  }}
                  className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? "text-white" : "text-slate-500 hover:text-slate-800 bg-white border border-slate-200"
                  }`}
                  style={active ? { background: NAVY } : undefined}
                >
                  {tb.label}
                </button>
              );
            })}
          </div>

          {tab === "home" && <HomeTab data={live.home} onGo={(t) => { goTab(t); window.scrollTo(0, 0); }} onRefresh={() => fetchHome(true)} />}
          {/* ★ 出荷：出荷の進捗（今日の作業）→ 配車表 → アーム */}
          {tab === "ship" && (
            <div data-tab-ship="1">
              <SubTabs tab="ship" value={sub.ship} onChange={(v) => setSub("ship", v)} />
              {sub.ship === "prog" && <ShipProgressTab data={live.shipProg} staff={live.workStaff} worker={worker}
                onWorker={chooseWorker} onStep={stepUi} onCancel={cancelShipUi} onAddStaff={addStaffUi}
                saving={shipSaving} msg={shipMsg} onMsg={flashShip}
                markAi={markAi} onPhoto={photoUi} markResults={markResults} onSetKey={setKeyUi}
                onCloseResult={(k) => setMarkResults((m) => { const n = { ...m }; delete n[k]; return n; })}
                busy={shipBusy} onRefresh={() => fetchShip(true)} log={live.workLog} onLoadLog={fetchWorkLog} />}
              {sub.ship === "dispatch" && <div className="space-y-4"><MiniKpis kind="dispatch" title={dgLoading ? "配車表：週を読み込み中…" : "配車表 " + (dispatchWeekLabel ? dispatchWeekLabel + " の週" : "")} items={tabKpis.dispatch} />
              <div data-dispatch-root="1"><DispatchTab grid={live.dispGrid} onSaveCell={saveDispatchCell} onWeek={changeGridWeek} saving={gridSaving} /></div></div>}
              {sub.ship === "container" && <ContainerTab />}
              {sub.ship === "arm" && <div className="space-y-4"><MiniKpis kind="arm" title="アーム" items={tabKpis.arm} />
              <ArmTab plan={live.armPlan} /></div>}
            </div>
          )}
          {/* ★ 在庫・置場：在庫の見通し → 野外置場 → 構内（ヤード） */}
          {tab === "stock" && (
            <div data-tab-stock="1">
              <SubTabs tab="stock" value={sub.stock} onChange={(v) => setSub("stock", v)} />
              {sub.stock === "forecast" && <StockForecast defaultOpen />}
              {sub.stock === "yard" && <div className="space-y-4">
              {/* 12/9 「毎回読み込み」：黄色い帯をやめ、小さく右に出すだけ（数字は前のものを出したまま） */}
              {yardTabPending > 0 && live.yardTab && (
                <p className="text-[11px] text-right" style={{ color: "#94a3b8", margin: 0 }}>更新中…</p>
              )}
              <YardCapacityTab hideProd summary={live.yardCap} data={live.yardTab}
                daily={live.yardDaily} log={live.yardLog} lotData={live.lots} types={live.cTypes}
                url={live.yardCapUrl}
                onSave={saveYardCount} onRefresh={fetchYardTab}
                onAddLot={addLot} onInspectLot={inspectLot} onStockInLot={stockInLot}
                onCancelLot={cancelLot} onHoldLot={holdLot} onPlaceLot={placeLot} onPlaceBaraLots={placeBaraLots} plan={live.plan} prodActual={live.prodActual}
                saving={yardSaving}
                staff={live.workStaff} worker={worker} onWorker={chooseWorker}
                moves={live.stockMoves} onMove={moveUi} onCancelMove={cancelMoveUi} moveSaving={moveSaving} moveMsg={moveMsg} /></div>}
              {sub.stock === "kikan" && <div className="space-y-4"><MiniKpis kind="yard" title="構内（ヤード）・基幹の在庫" items={tabKpis.yard} />
              <YardTab inventory={inventory} invTotal={invTotal} byYear={invByYear} oldest={invOldest} yardLive={yardLive} onRefresh={() => fetchLiveData(true)} bySize={invBySize} /></div>}
            </div>
          )}
          {tab === "orders" && <OrdersTab orders={shippingOrders} total={shippingTotal} today={shippingToday} planBySize={planBySize} planRecent={planRecent} monthLabel={shippingMonthLabel}  planStale={planStale} first={ordFirst} />}
          {/* ★ 生産・実績：生産計画 → 生産の推移・月別 → 在庫の推移（置場・日ごと） */}
          {tab === "prod" && (
            <div data-tab-prod="1">
              <SubTabs tab="prod" value={sub.prod} onChange={(v) => setSub("prod", v)} />
              {sub.prod === "plan" && <ProdPlanSection plan={live.plan} prodActual={live.prodActual} />}
              {sub.prod === "actuals" && <ActualsTab invTrend={live.invTrend} monthly={live.monthly} armMonthly={live.armMonthly} prodActual={live.prodActual} onRefresh={() => fetchLiveData(true)} />}
              {sub.prod === "trend" && <YardDailyTrendCard daily={live.yardDaily} />}
            </div>
          )}
        </div>

      </main>
    </div>
  );
}
