/**
 * Chat2Office — Clean Obsidian/Notion Markdown (.md) & Print-Ready Academic/Business PDF HTML Exporters
 */

function escapeHtml(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlinesToMarkdown(inlines = []) {
  return inlines
    .map((n) => {
      if (n.type === "math_inline") return `$${n.latex}$`;
      if (n.type === "code_inline") return `\`${n.text}\``;
      let t = n.text || "";
      if (n.bold) t = `**${t}**`;
      if (n.italic) t = `*${t}*`;
      if (n.href) t = `[${t}](${n.href})`;
      return t;
    })
    .join("");
}

export function buildMarkdownExport(conversation, options = {}) {
  const includePrompts = options.includePrompts !== false;
  const lines = [
    `---`,
    `title: "${(conversation.title || "AI Conversation").replace(/"/g, "'")}"`,
    `source: ${conversation.platform || "AI Assistant"}`,
    `exported_at: ${new Date().toISOString()}`,
    `generator: Chat2Office`,
    `---`,
    "",
    `# ${conversation.title || "AI Conversation"}`,
    "",
  ];

  for (const msg of conversation.messages || []) {
    if (msg.role === "user" && !includePrompts) continue;
    lines.push(msg.role === "user" ? `> **Prompt**` : `## ${conversation.platform || "AI"} Response`);
    lines.push("");
    for (const b of msg.blocks || []) {
      if (b.type === "heading") {
        lines.push(`${"#".repeat(Math.min(6, (b.level || 2) + 1))} ${b.text}`);
      } else if (b.type === "math_block") {
        lines.push("$$");
        lines.push(b.latex);
        lines.push("$$");
      } else if (b.type === "code_block") {
        lines.push(`\`\`\`${b.lang || ""}`);
        lines.push(b.code || "");
        lines.push("```");
      } else if (b.type === "table") {
        const rows = b.rows || [];
        if (rows.length) {
          const fmt = (r) => "| " + r.map((c) => (Array.isArray(c) ? inlinesToMarkdown(c) : String(c))).join(" | ") + " |";
          lines.push(fmt(rows[0]));
          lines.push("| " + rows[0].map(() => "---").join(" | ") + " |");
          for (let r = 1; r < rows.length; r++) lines.push(fmt(rows[r]));
        }
      } else if (b.type === "list") {
        (b.items || []).forEach((it, idx) => {
          lines.push(`${b.ordered ? `${idx + 1}.` : "-"} ${inlinesToMarkdown(it)}`);
        });
      } else if (b.type === "blockquote") {
        lines.push(`> ${inlinesToMarkdown(b.inlines)}`);
      } else {
        const p = inlinesToMarkdown(b.inlines);
        lines.push(msg.role === "user" ? `> ${p}` : p);
      }
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}

function inlinesToHtml(inlines = []) {
  return inlines
    .map((n) => {
      if (n.type === "math_inline") return `<span class="math-inline">${escapeHtml(n.latex)}</span>`;
      if (n.type === "code_inline") return `<code>${escapeHtml(n.text)}</code>`;
      let h = escapeHtml(n.text || "").replace(/\n/g, "<br/>");
      if (n.bold) h = `<strong>${h}</strong>`;
      if (n.italic) h = `<em>${h}</em>`;
      if (n.href) h = `<a href="${escapeHtml(n.href)}">${h}</a>`;
      return h;
    })
    .join("");
}

export function buildPrintablePdfHtml(conversation, options = {}) {
  const includePrompts = options.includePrompts !== false;
  const tpl = options.template || "academic";
  const accent = tpl === "executive" ? "#1d3557" : tpl === "compact" ? "#047857" : "#0f4c5c";
  const bodyChunks = [];

  for (const msg of conversation.messages || []) {
    if (msg.role === "user" && !includePrompts) continue;
    if (msg.role === "user") {
      const txt = (msg.blocks || []).map((b) => inlinesToHtml(b.inlines || [{ type: "text", text: b.text || "" }])).join("<br/>");
      bodyChunks.push(`<div class="prompt-box"><div class="role-tag">Prompt</div><div>${txt}</div></div>`);
    } else {
      const inner = (msg.blocks || [])
        .map((b) => {
          if (b.type === "heading") return `<h${Math.min(4, Math.max(2, b.level || 2))}>${escapeHtml(b.text)}</h${Math.min(4, Math.max(2, b.level || 2))}>`;
          if (b.type === "math_block") return `<div class="math-block">${escapeHtml(b.latex)}</div>`;
          if (b.type === "code_block") return `<div class="code-wrap"><div class="code-lang">${escapeHtml(b.lang || "code")}</div><pre><code>${escapeHtml(b.code)}</code></pre></div>`;
          if (b.type === "table") {
            const trs = (b.rows || []).map((row, idx) => {
              const tag = idx === 0 && b.hasHeader !== false ? "th" : "td";
              return `<tr>${row.map((c) => `<${tag}>${Array.isArray(c) ? inlinesToHtml(c) : escapeHtml(c)}</${tag}>`).join("")}</tr>`;
            }).join("");
            return `<table>${trs}</table>`;
          }
          if (b.type === "list") {
            const tag = b.ordered ? "ol" : "ul";
            return `<${tag}>${(b.items || []).map((it) => `<li>${inlinesToHtml(it)}</li>`).join("")}</${tag}>`;
          }
          if (b.type === "blockquote") return `<blockquote>${inlinesToHtml(b.inlines)}</blockquote>`;
          return `<p>${inlinesToHtml(b.inlines)}</p>`;
        })
        .join("\n");
      bodyChunks.push(`<section class="response-sec">${inner}</section>`);
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>${escapeHtml(conversation.title || "AI Conversation")}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "Segoe UI", "Microsoft YaHei", -apple-system, sans-serif; color: #1f2937; line-height: 1.65; max-width: 820px; margin: 0 auto; padding: 24px; font-size: 14px; }
  header { border-bottom: 2px solid ${accent}; padding-bottom: 12px; margin-bottom: 22px; }
  header h1 { margin: 0 0 6px; font-size: 24px; color: ${accent}; }
  header .meta { font-size: 12px; color: #64748b; }
  .prompt-box { background: #f1f7f9; border-left: 4px solid ${accent}; padding: 12px 16px; border-radius: 6px; margin: 18px 0 12px; break-inside: avoid; }
  .role-tag { font-size: 11px; font-weight: 700; text-transform: uppercase; color: ${accent}; margin-bottom: 4px; }
  h2, h3, h4 { color: ${accent}; margin-top: 18px; break-after: avoid; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; break-inside: avoid; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
  th { background: #e6f2f5; font-weight: 600; }
  .code-wrap { margin: 12px 0; border-radius: 6px; overflow: hidden; border: 1px solid #e2e8f0; break-inside: avoid; }
  .code-lang { background: #e2e8f0; color: #334155; font-size: 11px; font-family: Consolas, monospace; padding: 4px 10px; font-weight: 600; }
  pre { margin: 0; background: #f8fafc; padding: 12px; overflow-x: auto; font-size: 12.5px; font-family: Consolas, monospace; }
  code { font-family: Consolas, monospace; background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 0.92em; color: #b91c1c; }
  pre code { background: none; padding: 0; color: #1e293b; }
  .math-inline { font-family: "Cambria Math", Georgia, serif; font-style: italic; background: #f8fafc; padding: 1px 5px; border-radius: 4px; }
  .math-block { font-family: "Cambria Math", Georgia, serif; font-size: 16px; text-align: center; background: #f8fafc; padding: 12px; margin: 12px 0; border-radius: 6px; break-inside: avoid; }
  blockquote { border-left: 3px solid ${accent}; margin: 10px 0; padding: 6px 14px; background: #f8fafc; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;padding:10px 14px;background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;display:flex;justify-content:space-between;align-items:center">
    <span><strong>Chat2Office Print-Ready PDF View</strong> — Save as PDF in the print dialog.</span>
    <button onclick="window.print()" style="background:${accent};color:#fff;border:none;padding:7px 14px;border-radius:6px;cursor:pointer;font-weight:600">Save as PDF / Print</button>
  </div>
  <header>
    <h1>${escapeHtml(conversation.title || "AI Conversation")}</h1>
    <div class="meta">Source: ${escapeHtml(conversation.platform || "AI Assistant")} · Exported via Chat2Office</div>
  </header>
  ${bodyChunks.join("\n")}
</body>
</html>`;
}
