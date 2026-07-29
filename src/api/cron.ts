export function startCronJobs() {
  console.log("Starting background cron dispatcher...");
  
  // Dispatcher runs every 1 minute
  setInterval(async () => {
    try {
      // TODO (AGY-101): Trigger memory extraction job here
      // console.log("[Cron] Sweeping memory events...");
    } catch (error) {
      console.error("[Cron] Error in memory extraction dispatcher:", error);
    }
  }, 60 * 1000);
}
