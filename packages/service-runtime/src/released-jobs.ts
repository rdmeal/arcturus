// The jobs this process has released at shutdown. Their code still runs, and
// whatever it does next is no longer the job's outcome.
const released = new Set<string>();

export const markReleased = (jobId: string): void => {
  released.add(jobId);
};

export const isReleased = (jobId: string): boolean => released.has(jobId);
