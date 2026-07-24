import type { Job } from "../types";

export const getJobId = (job: Job): string => {
  return `${job.company || "unknown"}-${job.title || "untitled"}`
    .replace(/[^a-zA-Z0-9]/g, "-")
    .toLowerCase()
    .slice(0, 100);
};
