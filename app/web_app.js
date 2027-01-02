import { parseMarkdownToBlocks } from "./parsers.js";
import { buildDocxBytes } from "./docx_builder.js";
import { buildMarkdownExport, buildPrintablePdfHtml } from "./exporters.js";
import {
  STORE_CONFIG,
  FREE_DAILY_DOCX_LIMIT,
  canExportDocx,
  recordDocxUsage,
  activateLicenseKey,
} from "./license.js";

const STORAGE_KEY = "chat2office_web_state_v1";

const SAMPLE_MD = `# Gaussian Integral & Neural Attention Summary

Below is a compact technical derivation ready for **Microsoft Word** or **WPS Office** with **double-click editable OMML equations**.

## 1. Key Equations
The Gaussian integral evaluates cleanly in polar coordinates:

$$\\int_0^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$$

And scaled dot-product attention is defined as $A(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$, alongside mass-energy equivalence $E = mc^2$.

## 2. Model Comparison Table
| Architecture | Complexity | Native Word Export |
| --- | --- | --- |
| Standard Copy-Paste | Manual Fix | Broken LaTeX text |
| Chat2Office (OMML) | 1-Click Local | Editable Word Equations |

## 3. Verification Snippet
\`\`\`python
import math
def gaussian_half_integral():
    return math.sqrt(math.pi) / 2.0
print(f"Value = {gaussian_half_integral():.6f}")
\`\`\``;

let state = loadState();
let selectedTemplate = "academic";

const $ = (id) => document.getElementById(id);

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { isPro: false, lastDocxDate: "", docxUsedToday: 0, licenseKey: "", ...JSON.parse(raw) } : { isPro: false, lastDocxDate: "", docxUsedToday: 0, licenseKey: "" };
  } catch {
    return { isPro: false, lastDocxDate: "", docxUsedToday: 0, licenseKey: "" };
  }
}

function saveState(next) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  renderQuota();
}

function toast(msg, isErr = false) {
  const el = $("appToast");
  if (!el) return;
  el.textContent = msg;
  el.className = `toast${isErr ? " err" : ""}`;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 4500);
}

function renderQuota() {
  const q = canExportDocx(state);
  const badge = $("quotaBadge");
  if (q.isPro) {
    badge.textContent = "PRO ACTIVE · Unlimited Word (.docx) & All 3 Templates";
    badge.className = "quota-pill pro";
  } else {
    badge.textContent = `Free today: ${q.remaining}/${FREE_DAILY_DOCX_LIMIT} Word (.docx) exports left`;
    badge.className = "quota-pill";
  }
  const st = $("licenseStatus");
  if (st && state.isPro && state.licenseKey) st.textContent = `Pro License Active: ${state.licenseKey.slice(0, 8)}…`;
}

function buildConversation() {
  const raw = ($("mdInput").value || "").trim();
  const blocks = parseMarkdownToBlocks(raw);
  const title = blocks.find((b) => b.type === "heading")?.text || "Chat2Office_Document";
  return {
    title,
    platform: "Chat2Office Web",
    blocks,
    messages: [{ id: "w1", role: "assistant", blocks }],
  };
}

function renderSummary() {
  const conv = buildConversation();
  const list = $("blockSummary");
  list.replaceChildren();
  const counts = { heading: 0, math_block: 0, math_inline: 0, table: 0, code_block: 0 };
  for (const b of conv.blocks) {
    if (b.type in counts) counts[b.type] += 1;
    if (Array.isArray(b.inlines)) {
      b.inlines.forEach((n) => { if (n.type === "math_inline") counts.math_inline += 1; });
    }
    if (b.type === "list") {
      (b.items || []).forEach((it) => it.forEach((n) => { if (n.type === "math_inline") counts.math_inline += 1; }));
    }
  }
  const stats = [
    ["Headings", counts.heading],
    ["Display Equations (OMML)", counts.math_block],
    ["Inline Math", counts.math_inline],
    ["Word Tables", counts.table],
    ["Code Blocks", counts.code_block],
  ];
  for (const [k, v] of stats) {
    const row = document.createElement("div");
    row.className = "stat-row";
    const lbl = document.createElement("span");
    lbl.textContent = k;
    const val = document.createElement("strong");
    val.textContent = String(v);
    row.append(lbl, val);
    list.appendChild(row);
  }
  $("docTitleHint").textContent = `Document Title: ${conv.title}`;
}

function safeName(raw) {
  return String(raw || "chat2office_export").replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_").slice(0, 60) || "chat2office_export";
}

function downloadBlob(data, filename, mime) {
  const blob = data instanceof Uint8Array ? new Blob([data], { type: mime }) : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function init() {
  const input = $("mdInput");
  if (!input) return;
  input.value = SAMPLE_MD;
  renderQuota();
  renderSummary();

  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(renderSummary, 180);
  });

  $("loadSampleBtn").addEventListener("click", () => {
    input.value = SAMPLE_MD;
    renderSummary();
    toast("Loaded STEM derivation sample.");
  });

  $("uploadMdInput").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    input.value = await f.text();
    renderSummary();
    toast(`Loaded ${f.name}.`);
  });

  $("templateSelect").addEventListener("change", (e) => {
    const val = e.target.value;
    if (val !== "academic" && !state.isPro) {
      $("unlockDetails").open = true;
      toast("Executive & Compact templates unlock with Chat2Office Pro ($4.90 one-time).", true);
      e.target.value = "academic";
      selectedTemplate = "academic";
      return;
    }
    selectedTemplate = val;
  });

  $("downloadDocxBtn").addEventListener("click", () => {
    const q = canExportDocx(state);
    if (!q.allowed) {
      $("unlockDetails").open = true;
      toast(`Daily free limit (${FREE_DAILY_DOCX_LIMIT} Word exports) reached. Upgrade to Pro ($4.90, $3.92 w/ NEWYEAR27) for unlimited exports!`, true);
      return;
    }
    const conv = buildConversation();
    if (!conv.blocks.length) { toast("Paste Markdown or LaTeX text first.", true); return; }
    const tpl = state.isPro ? selectedTemplate : "academic";
    const bytes = buildDocxBytes(conv, { template: tpl, includePrompts: false });
    downloadBlob(
      bytes,
      `${safeName(conv.title)}.docx`,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    if (!state.isPro) saveState(recordDocxUsage(state));
    toast(`Downloaded editable Word (.docx) with native OMML equations (${tpl})!`);
  });

  $("openPdfBtn").addEventListener("click", () => {
    const conv = buildConversation();
    const html = buildPrintablePdfHtml(conv, { template: state.isPro ? selectedTemplate : "academic", includePrompts: false });
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    window.open(url, "_blank", "noopener");
  });

  $("downloadMdBtn").addEventListener("click", () => {
    const conv = buildConversation();
    const md = buildMarkdownExport(conv, { includePrompts: false });
    downloadBlob(md, `${safeName(conv.title)}.md`, "text/markdown;charset=utf-8");
    toast("Downloaded clean Markdown (.md).");
  });

  $("activateBtn").addEventListener("click", async () => {
    const key = $("licenseInput").value.trim();
    const st = $("licenseStatus");
    st.textContent = "Verifying with Creem…";
    const res = await activateLicenseKey(key, fetch, "Chat2Office Web");
    if (res.ok) {
      saveState({ ...state, isPro: true, licenseKey: res.licenseKey, instanceId: res.instanceId });
      st.textContent = "Pro activated! Unlimited .docx & all 3 templates unlocked.";
      toast("Chat2Office Pro unlocked!");
    } else {
      st.textContent = res.error;
      toast(res.error, true);
    }
  });

  ["buyBtn", "buyBtnPlayground", "buyBtnPricing"].forEach((id) => {
    const el = $(id);
    if (el) el.href = STORE_CONFIG.checkoutUrl;
  });
}

init();

if (document.documentElement.lang === "zh-CN") {
  const m = {
    loadSampleBtn: "重置公式示例",
    downloadDocxBtn: "下载可编辑 Word (.docx)",
    openPdfBtn: "纯净论文 PDF",
    downloadMdBtn: "Markdown (.md)",
    buyBtnPlayground: "解锁 Pro ($4.90)",
    buyBtnPricing: "购买 Chat2Office Pro — $4.90",
    buyBundleBtn: "六合一套装 — $14.90",
    activateBtn: "激活密钥",
  };
  for (const [id, txt] of Object.entries(m)) { const el = document.getElementById(id); if (el) el.textContent = txt; }
  const li = document.getElementById("licenseInput"); if (li) li.placeholder = "粘贴 Creem.io 永久激活码…";
  const sm = document.querySelector("#unlockDetails summary"); if (sm) sm.textContent = "已有 Pro 激活码？点击此处直接激活（网页版 / VS Code / Edge / Firefox 通用）";
  const qb = document.getElementById("quotaBadge"); if (qb && !qb.classList.contains("pro")) qb.textContent = qb.textContent.replace("Free today:", "今日免费额度:").replace("Word (.docx) exports left", "次 Word 原生公式导出");
}
