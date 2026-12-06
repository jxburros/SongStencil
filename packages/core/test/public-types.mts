import { applyBatch, isSong, parseSong, validate, type Batch, type Operation, type Song } from "songstencil";

const parsed = parseSong("{}");
validate(parsed.song);
if (isSong(parsed.song)) {
  const song: Song = parsed.song;
  const op: Operation = { op: "transpose", target: "verse/keys/bar 1", by: 2 };
  const batch: Batch = { batch: [op], author: "human" };
  applyBatch(song, batch).song.meta.title.toUpperCase();
  // @ts-expect-error a lone operation is not a batch
  applyBatch(song, op);
  // @ts-expect-error transpose requires a numeric interval
  applyBatch(song, [{ op: "transpose", target: op.target, by: "2" }]);
  // @ts-expect-error sections are structured records
  song.sections[0].bars = "one";
}
