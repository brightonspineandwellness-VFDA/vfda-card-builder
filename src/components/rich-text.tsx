import { Fragment, type ReactNode } from "react";

// Plain text with blank-line paragraphs, single line breaks, **bold** and
// Markdown pipe tables (the planners' calendars). Never renders HTML from the text.
function inline(raw: string): ReactNode[] {
  // `code` marks (e.g. channel names) read as bold, never as literal backticks.
  const line = raw.replace(/`([^`\n]+)`/g, "**$1**").replace(/`/g, "");
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, n) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={n}>{part.slice(2, -2)}</strong> : <Fragment key={n}>{part}</Fragment>,
  );
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
const isTable = (p: string) => {
  const lines = p.trim().split("\n");
  return lines.length >= 2 && lines.every((l) => l.trim().startsWith("|")) && /^\s*\|?\s*:?-{2,}/.test(lines[1]);
};

function Table({ block }: { block: string }) {
  const [head, , ...rows] = block.trim().split("\n");
  return (
    <div className="my-1 overflow-x-auto">
      <table className="w-full border-collapse text-left text-[0.8125rem] leading-snug">
        <thead>
          <tr>
            {cells(head).map((c, i) => (
              <th key={i} className="border-b border-line px-2 py-1.5 font-semibold whitespace-nowrap">
                {inline(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n} className="align-top">
              {cells(r).map((c, i) => (
                <td key={i} className="border-b border-line/60 px-2 py-1.5">
                  {inline(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RichText({ text, className }: { text: string; className?: string }) {
  // A table glued to the paragraph above or below it still gets its own block.
  const paras = text
    .replace(/\r/g, "")
    .replace(/(^|\n)([^\n|][^\n]*)\n(?=\s*\|)/g, "$1$2\n\n")
    .replace(/(\|[^\n]*)\n(?=\s*[^\s|])/g, "$1\n\n")
    .split(/\n{2,}/)
    .filter((p) => p.trim());
  return (
    <div className={className}>
      {paras.map((p, n) =>
        isTable(p) ? (
          <Table key={n} block={p} />
        ) : (
        <p key={n} className={n ? "mt-2.5" : undefined}>
          {p.split("\n").map((line, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {inline(line)}
            </Fragment>
          ))}
        </p>
        ),
      )}
    </div>
  );
}
