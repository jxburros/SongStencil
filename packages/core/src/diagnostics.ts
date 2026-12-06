// Diagnostic objects (§18.6).

export interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
  index?: number;
  cause?: { code: string; path: string };
  hint?: string;
  stage?: number;
}

export function diag(code: string, path: string, message: string, extra: Partial<Diagnostic> = {}): Diagnostic {
  return { severity: code.startsWith("W-") ? "warning" : "error", code, path, message, ...extra };
}

/** Completeness codes a draft relaxes to warning severity (§18.5). */
export const DRAFT_RELAXED = new Set(["E-PART-MISSING", "E-BAR-COUNT", "E-BAR-SUM", "E-TIE-DANGLING", "E-LYRIC-COUNT", "E-HAIRPIN-OPEN", "E-PICKUP-MISSING-STRING"]);

export function hasErrors(ds: Diagnostic[]): boolean {
  return ds.some((d) => d.severity === "error");
}

export function formatDiagnostic(d: Diagnostic): string {
  const idx = d.index !== undefined ? ` [${d.index}]` : "";
  const cause = d.cause ? ` (cause ${d.cause.code} ${d.cause.path})` : "";
  return `${d.severity} ${d.code} ${d.path}${idx}: ${d.message}${cause}`;
}
