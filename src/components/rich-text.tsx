import { Fragment, type ReactNode } from "react";

// Plain text with blank-line paragraphs, single line breaks and **bold**.
// Never renders HTML from the text.
function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, n) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={n}>{part.slice(2, -2)}</strong> : <Fragment key={n}>{part}</Fragment>,
  );
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const paras = text.replace(/\r/g, "").split(/\n{2,}/).filter((p) => p.trim());
  return (
    <div className={className}>
      {paras.map((p, n) => (
        <p key={n} className={n ? "mt-2.5" : undefined}>
          {p.split("\n").map((line, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {inline(line)}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
