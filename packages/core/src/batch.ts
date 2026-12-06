// Atomic operation batches (§15.3, §15.4) and partial selections (§18.5).
import { parsePath, printPath } from "./path.js";
import { carriedStarts, clone, sectionById, type Song } from "./song.js";
import { applyOp, SectionEditor } from "./ops.js";
import { lockOverlaps } from "./locks.js";
import { validate } from "./validate.js";
import type { Batch, Operation } from "./model.js";
import { operationProblem, validBatchEnvelope } from "./schema.js";
import { type Diagnostic, diag, hasErrors } from "./diagnostics.js";

export interface BatchResult {
  applied: boolean;
  song: Song;
  diagnostics: Diagnostic[];
}

export interface BatchOptions {
  /** Provenance entry and timestamp to add when an authored batch (a proposal) is accepted. */
  modified?: string;
}

/** Applies a batch atomically: all operations or none (§15.3). */
export function applyBatch(song: Song, batch: Batch | Operation[], options: BatchOptions = {}): BatchResult {
  const envelope = Array.isArray(batch) ? { batch } : batch;
  if (!validBatchEnvelope(envelope)) {
    return { applied: false, song, diagnostics: [diag("E-SCHEMA", "song", "Expected a batch object with an operation array and valid proposal metadata.")] };
  }
  const ops = envelope.batch;
  const work = clone(song);
  const diagnostics: Diagnostic[] = [];
  const starts = carriedStarts(work);

  ops.forEach((op, index) => {
    const target = typeof op?.target === "string" ? op.target : "";
    const shape = operationProblem(op);
    if (shape) {
      diagnostics.push(diag("E-SCHEMA", target || "song", shape, { index }));
      return;
    }
    const p = parsePath(target);
    if (!p) {
      diagnostics.push(diag("E-SYNTAX", target || "song", `"${target}" is not a path.`, { index }));
      return;
    }
    for (const lk of work.locks ?? []) {
      if (lockOverlaps(work, lk.target, target, op.op)) {
        diagnostics.push(diag("E-LOCKED", target, `The target is locked by "${lk.target}"${lk.reason ? ` (${lk.reason})` : ""}.`, { index }));
        return;
      }
    }
    let instances: any[] = [];
    let sectionId: string | null = null;
    if (p.scopeKind === "section") sectionId = p.scope!;
    else if (p.scopeKind === "instance") instances = (work.arrangement ?? []).filter((i: any) => i.id === p.scope);
    else if (p.scopeKind === "selector")
      instances = (work.arrangement ?? []).filter((i: any) => p.scope === "*" || i.section === p.scope!.replace(/\.\*$/, ""));
    else {
      diagnostics.push(diag("E-REF", target, "Edits go through a section or instance path (song paths are read-only in v0.1).", { index }));
      return;
    }
    const rel = printPath({ ...p, scope: undefined, scopeKind: undefined });
    if (sectionId) {
      const sec = sectionById(work, sectionId);
      if (!sec) {
        diagnostics.push(diag("E-REF", target, `No section ${sectionId}.`, { index }));
        return;
      }
      if (!rel) {
        diagnostics.push(diag("E-REF", target, "The operation needs a part, chords or lyrics target.", { index }));
        return;
      }
      const first = (work.arrangement ?? []).find((i: any) => i.section === sectionId);
      const st = first ? starts.get(first.id) : undefined;
      const ed = new SectionEditor(work, sec, sec.meter ?? st?.meter ?? work.global.meter, sec.key ?? st?.key ?? work.global.key);
      let problems;
      try {
        problems = applyOp(work, ed, op, rel);
      } catch (e) {
        problems = [{ code: "E-SCHEMA", path: rel, message: `The operation could not be applied: ${(e as Error).message}` }];
      }
      for (const pr of problems) diagnostics.push(diag(pr.code, `${sectionId}/${pr.path}`, pr.message, { index }));
      return;
    }
    if (instances.length === 0) {
      diagnostics.push(diag("E-REF", target, "The target matches no instance.", { index }));
      return;
    }
    // an instance path appends an override (§13.4)
    for (const inst of instances) {
      inst.overrides = inst.overrides ?? [];
      inst.overrides.push({ ...clone(op), target: rel });
    }
  });

  if (!diagnostics.length) {
    const before = new Set(validate(song).filter((d) => d.severity === "error").map((d) => `${d.code}|${d.path}|${d.index ?? ""}`));
    const after = validate(work).filter((d) => d.severity === "error" && !before.has(`${d.code}|${d.path}|${d.index ?? ""}`));
    diagnostics.push(...after);
  }
  if (hasErrors(diagnostics)) return { applied: false, song, diagnostics };
  if (envelope.author) {
    work.provenance = work.provenance ?? [];
    for (const op of ops) work.provenance.push({ target: op.target, author: envelope.author, ...(envelope.reason ? { note: envelope.reason } : {}) });
    if (options.modified !== undefined) work.meta.modified = options.modified;
  }
  return { applied: true, song: work, diagnostics };
}
