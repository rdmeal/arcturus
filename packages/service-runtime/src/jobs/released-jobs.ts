import type { Job } from "graphile-worker";

// The jobs this process has released at shutdown. Their code still runs, and
// whatever it does next is no longer the job's outcome. Job IDs repeat across
// databases, so each is keyed with the worker pool that held its lock.
const released = new Set<string>();

type LockedJob = Pick<Job, "id" | "locked_by">;

const key = (job: LockedJob) => `${job.locked_by ?? ""}:${job.id}`;

export const markReleased = (job: LockedJob): void => {
  released.add(key(job));
};

export const isReleased = (job: LockedJob): boolean => released.has(key(job));
