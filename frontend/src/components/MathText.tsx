"use client";

import katex from "katex";
import "katex/dist/katex.min.css";

interface MathTextProps {
  text: string;
  className?: string;
}

const TABULAR_RE =
  /((?:\\begin\{center\}\s*)?\\begin\{tabular\}\{[^}]*\}[\s\S]*?\\end\{tabular\}(?:\s*\\end\{center\})?)/g;

function renderTabular(block: string, key: number) {
  const innerMatch = block.match(/\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/);
  const body = innerMatch?.[1] ?? "";
  const rows = body
    .split(/\\\\/)
    .map((r) => r.replace(/\\hline/g, "").trim())
    .filter(Boolean);

  return (
    <span key={key} className="my-2.5 block overflow-x-auto">
      <table className="mx-auto border-collapse border border-slate-300 bg-white text-center text-sm">
        <tbody>
          {rows.map((row, rIdx) => {
            const cells = row.split("&").map((c) => c.trim());
            return (
              <tr key={rIdx} className="border-b border-slate-300">
                {cells.map((cell, cIdx) => (
                  <td key={cIdx} className="border-r border-slate-200 px-2.5 py-1.5">
                    <MathText text={cell} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </span>
  );
}

function renderInlineMath(segment: string, keyPrefix: number) {
  // Chuẩn hóa \[...\] và \(...\) sang $$...$$ và $...$
  const normalized = segment
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, m) => `$${m}$`);

  const parts = normalized.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("$$") && part.endsWith("$$")) {
      const math = part.slice(2, -2);
      const html = katex.renderToString(math, {
        displayMode: true,
        throwOnError: false,
      });
      return (
        <span
          key={key}
          className="my-2 block overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    if (part.startsWith("$") && part.endsWith("$")) {
      const math = part.slice(1, -1);
      const html = katex.renderToString(math, {
        displayMode: false,
        throwOnError: false,
      });
      return <span key={key} dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return <span key={key}>{part}</span>;
  });
}

/**
 * Render văn bản có chứa công thức LaTeX ($...$, $$...$$, \(...\), \[...\]) và bảng \begin{tabular}.
 */
export function MathText({ text, className = "" }: MathTextProps) {
  const blocks = text.split(TABULAR_RE);

  return (
    <span className={className}>
      {blocks.map((block, idx) =>
        /\\begin\{tabular\}/.test(block) ? renderTabular(block, idx) : renderInlineMath(block, idx)
      )}
    </span>
  );
}
