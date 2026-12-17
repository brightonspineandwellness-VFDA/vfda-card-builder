"use client";

import { useRouter } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

// DOWNLOAD FIELD MANUAL: the browser downloads the PDF (which seals the operation on the server), then the
// dashboard refreshes so the card flips to OPERATION COMPLETE without a manual reload.
export function SealDownload({ href, className, style, children }: { href: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const router = useRouter();
  return (
    <a
      href={href}
      className={className}
      style={style}
      onClick={() => {
        setTimeout(() => router.refresh(), 2500);
        setTimeout(() => router.refresh(), 6000);
      }}
    >
      {children}
    </a>
  );
}
