/**
 * How long a build really ran: the time of its sessions (build, check and fix rounds) added up,
 * without the time it sat paused, stopped or waiting between them.
 *
 * The old figure was "first start → last change", so a build paused for days (an AI plan limit, a
 * stop, a Resume much later) showed "99 h 26 min run" (owner 2026-12-09: "99 hours?!").
 *
 * Counts only the current build: sessions since its start time (a Rebuild resets that time).
 * A session that a server restart cut off has no end time: it ends where the next session starts,
 * or, if it was the last one, at the build's end (finished, else its last change).
 * No session saved at all (an old build): no figure, so the card keeps its old start → end time.
 */

type Instant = string | Date | null | undefined;

/** Postgres gives Date objects, the memory store gives ISO text: both become ms (NaN when missing). */
const toMs = (value: Instant) => (value == null ? Number.NaN : value instanceof Date ? value.getTime() : Date.parse(String(value)));

export interface RunTimeJob { started_at: Instant; finished_at: Instant; updated_at: Instant }
export interface RunTimeSession { started_at: Instant; finished_at: Instant }

export function activeRunMs(job: RunTimeJob, sessions: RunTimeSession[], { running, now = Date.now() }: { running: boolean; now?: number }): number | null {
  const start = toMs(job.started_at);
  if (!Number.isFinite(start)) return null;
  const list = sessions
    .map((session) => ({ from: toMs(session.started_at), to: toMs(session.finished_at) }))
    .filter((session) => Number.isFinite(session.from))
    .sort((a, b) => a.from - b.from);
  if (!list.length) return null;
  const jobEnd = Number.isFinite(toMs(job.finished_at)) ? toMs(job.finished_at) : toMs(job.updated_at);
  const spans: Array<[number, number]> = [];
  list.forEach((session, index) => {
    const next = list[index + 1];
    let to = session.to;
    if (!Number.isFinite(to)) to = next ? next.from : running ? now : jobEnd;
    if (!Number.isFinite(to)) return;
    const from = Math.max(session.from, start);
    if (to > from) spans.push([from, to]);
  });
  // Add up, counting overlapping sessions once.
  spans.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let reach = Number.NEGATIVE_INFINITY;
  for (const [from, to] of spans) {
    if (to <= reach) continue;
    total += to - Math.max(from, reach);
    reach = to;
  }
  return Math.round(total);
}
