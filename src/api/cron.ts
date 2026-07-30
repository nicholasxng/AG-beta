export async function runBackgroundJobs() {
  console.log("[Cron] Running background jobs trigger...");
  try {
    // TODO (AGY-101): Trigger memory extraction job here
    // console.log("[Cron] Sweeping memory events...");
  } catch (error) {
    console.error("[Cron] Error in background dispatcher:", error);
  }
}
