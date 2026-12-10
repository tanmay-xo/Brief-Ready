import type { Brief, Question } from "../types/brief";
import { calculateReadiness } from "./readiness";

export function formatClientQuestions(questions: Question[]): string {
  const lines = [
    "Hi! Thanks for sharing the details. Before we lock scope and timelines, could you please confirm a few quick points?",
    "",
  ];
  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${q.text}`);
  });
  lines.push("", "Once these are confirmed, I'll share the final milestone plan and quote.");
  return lines.join("\n");
}

export function formatFullBriefText(brief: Brief, replies: string[] = []): string {
  const metrics = calculateReadiness(brief);
  const lines: string[] = [
    "BRIEFREADY — SCOPED PROJECT BRIEF",
    `Scope Readiness: ${metrics.percentage}% (${metrics.unresolvedTbcCount} TBC items remaining)`,
    "",
    "01. ORIGINAL REQUEST (EVIDENCE)",
    brief.original,
  ];

  if (replies.length > 0) {
    lines.push("", "CLIENT REPLIES:");
    replies.forEach((r, idx) => {
      lines.push(`Reply #${idx + 1}: ${r}`);
    });
  }

  lines.push("", "02. CONFIRMED REQUIREMENTS");
  if (brief.confirmed.length === 0) {
    lines.push("- None confirmed yet.");
  } else {
    brief.confirmed.forEach((c) => {
      const tag = c.verified ? "[VERIFIED]" : "[UNVERIFIED QUOTE]";
      lines.push(`- ${c.requirement} ${tag}\n  Source: "${c.quote}"`);
    });
  }

  lines.push("", "03. UNCLEAR WORDING");
  if (brief.unclear.length === 0) {
    lines.push("- None flagged.");
  } else {
    brief.unclear.forEach((u) => {
      const tag = u.verified ? "[VERIFIED]" : "[UNVERIFIED QUOTE]";
      lines.push(`- Quote: "${u.quote}" ${tag}`);
      lines.push(`  Why ambiguous: ${u.reason}`);
      lines.push(`  Risk: ${u.risk}`);
      lines.push(`  Clarification: ${u.clarification.trim() || "(Pending client answer)"}`);
    });
  }

  lines.push("", "04. MISSING DECISIONS (TBC)");
  if (brief.missing.length === 0) {
    lines.push("- No missing baseline categories.");
  } else {
    brief.missing.forEach((m) => {
      if (m.resolved) {
        lines.push(`- [RESOLVED] ${m.category}: ${m.answer}`);
      } else {
        lines.push(`- [TBC] ${m.category}: ${m.prompt}`);
      }
    });
  }

  lines.push("", "05. DELIVERABLES CHECKLIST");
  if (brief.deliverables.length === 0) {
    lines.push("- No deliverables listed.");
  } else {
    brief.deliverables.forEach((d) => {
      const check = d.done ? "[x]" : "[ ]";
      lines.push(`- ${check} ${d.label} (${d.status})`);
    });
  }

  lines.push("", "06. RANKED CLIENT QUESTIONS");
  if (brief.questions.length === 0) {
    lines.push("- No questions listed.");
  } else {
    brief.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q.text}`);
    });
  }

  return lines.join("\n");
}

export function formatBriefMarkdown(brief: Brief, replies: string[] = []): string {
  const metrics = calculateReadiness(brief);
  const lines: string[] = [
    "# BriefReady — Scoped Project Brief",
    "",
    `**Scope Readiness:** ${metrics.percentage}% (${metrics.unresolvedTbcCount} TBC items remaining)  `,
    `**Mode:** ${brief.mode === "manual" ? "Manual Scoping Mode" : "Rule-Based Brief Audit"}`,
    "",
    "## 01. Original Request (Evidence)",
    "",
    `> ${brief.original.replace(/\n/g, "\n> ")}`,
  ];

  if (replies.length > 0) {
    lines.push("", "### Client Follow-up Replies", "");
    replies.forEach((r, idx) => {
      lines.push(`**Reply #${idx + 1}:**`);
      lines.push(`> ${r.replace(/\n/g, "\n> ")}`, "");
    });
  }

  lines.push("", "## 02. Confirmed Requirements", "");
  if (brief.confirmed.length === 0) {
    lines.push("_No confirmed requirements yet._");
  } else {
    brief.confirmed.forEach((c) => {
      const badge = c.verified ? "Verified quote" : "Unverified quote — review manually";
      lines.push(`- **${c.requirement}**`);
      lines.push(`  - Source: \`"${c.quote}"\` _(${badge})_`);
    });
  }

  lines.push("", "## 03. Unclear Wording", "");
  if (brief.unclear.length === 0) {
    lines.push("_No unclear phrases flagged._");
  } else {
    brief.unclear.forEach((u) => {
      const badge = u.verified ? "Verified quote" : "Unverified quote — review manually";
      lines.push(`- **Quote:** \`"${u.quote}"\` _(${badge})_`);
      lines.push(`  - **Ambiguity:** ${u.reason}`);
      lines.push(`  - **Risk:** ${u.risk}`);
      lines.push(
        `  - **Clarification:** ${u.clarification.trim() ? u.clarification : "_Pending client clarification_"}`
      );
    });
  }

  lines.push("", "## 04. Missing Decisions (TBC)", "");
  if (brief.missing.length === 0) {
    lines.push("_All baseline categories accounted for._");
  } else {
    brief.missing.forEach((m) => {
      if (m.resolved) {
        lines.push(`- **[RESOLVED] ${m.category}:** ${m.answer}`);
      } else {
        lines.push(`- **[TBC] ${m.category}:** ${m.prompt}`);
      }
    });
  }

  lines.push("", "## 05. Deliverables Checklist", "");
  if (brief.deliverables.length === 0) {
    lines.push("_No deliverables defined yet._");
  } else {
    brief.deliverables.forEach((d) => {
      const box = d.done ? "[x]" : "[ ]";
      lines.push(`- ${box} ${d.label} — \`${d.status}\``);
    });
  }

  lines.push("", "## 06. Ranked Client Questions", "");
  if (brief.questions.length === 0) {
    lines.push("_No client questions._");
  } else {
    brief.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q.text}`);
    });
  }

  lines.push("", "---", "_Generated with BriefReady — Ask first. Build once._");
  return lines.join("\n");
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
