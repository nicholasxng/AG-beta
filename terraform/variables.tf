variable "project_id" {
  description = "The Google Cloud Project ID"
  type        = string
  default     = "ai-career-agency-dev-2026"
}

variable "region" {
  description = "The default GCP region for regional resources"
  type        = string
  default     = "us-central1"
}

variable "service_name" {
  description = "The Cloud Run service name"
  type        = string
  default     = "ag-beta-service"
}

variable "custom_domain" {
  description = "Custom subdomain mapped to the Cloud Run service"
  type        = string
  default     = "atlas.nicholasng.me"
}

variable "scheduler_job_name" {
  description = "The Cloud Scheduler daily trigger job name"
  type        = string
  default     = "Atlas-Artemis_job_fetch"
}

variable "scheduler_cron" {
  description = "Cron expression for the daily Artemis discovery run"
  type        = string
  default     = "0 3 * * *"
}

variable "scheduler_timezone" {
  description = "Timezone for Cloud Scheduler"
  type        = string
  default     = "America/Los_Angeles"
}

variable "market_intel_scheduler_job_name" {
  description = "The Cloud Scheduler weekly trigger job name for Pheme Market Intel"
  type        = string
  default     = "Atlas-Pheme_market_intel_sweep"
}

variable "market_intel_scheduler_cron" {
  description = "Cron expression for the weekly Pheme ambient market intelligence sweep (e.g. Mondays at 10 AM UTC / 3 AM PT)"
  type        = string
  default     = "0 3 * * 1"
}

variable "scheduler_secret" {
  description = "Shared secret token for Cloud Scheduler HTTP target authorization (passed in x-scheduler-secret header)"
  type        = string
  sensitive   = true
  default     = ""
}
