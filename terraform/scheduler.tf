# Cloud Scheduler Cron Job for Autonomous Daily Artemis Job Discovery
resource "google_cloud_scheduler_job" "daily_job_discovery" {
  name        = var.scheduler_job_name
  description = "Daily trigger for Artemis"
  schedule    = var.scheduler_cron
  time_zone   = var.scheduler_timezone
  region      = var.region

  http_target {
    http_method = "POST"
    uri         = "https://${var.custom_domain}/api/jobs/discover"
    body        = base64encode("{\"forceRun\": false}")

    headers = {
      "Content-Type"       = "application/json"
      "User-Agent"         = "Google-Cloud-Scheduler"
      # Note: For automated tf deployment, replace with your secret token or secret reference
      "x-scheduler-secret" = "granddad-ice-etching-boundless-contents-rug"
    }
  }

  retry_config {
    retry_count          = 1
    max_retry_duration   = "0s"
    min_backoff_duration = "5s"
    max_backoff_duration = "3600s"
    max_doublings        = 5
  }

  depends_on = [
    google_cloud_run_v2_service.app
  ]
}
