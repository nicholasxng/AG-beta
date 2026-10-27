# Secret Manager Containers
# Note: Secret payload values should be populated via 'gcloud secrets versions add' or the GCP Console
# to prevent committing plaintext keys to version control.

locals {
  secrets = [
    "GEMINI_API_KEY",
    "OPENCODE_API_KEY",
    "MEM0_ATLAS_API_KEY",
    "GEMINI_GROUNDING_API_KEY",
    "SCHEDULER_SECRET",
    "EXA_API_KEY",
    "JEV_API_KEY"
  ]
}

resource "google_secret_manager_secret" "app_secrets" {
  for_each  = toset(locals.secrets)
  secret_id = each.value

  replication {
    auto {}
  }
}

# Grant Cloud Run compute service account permission to access server secrets
resource "google_secret_manager_secret_iam_member" "cloud_run_access" {
  for_each  = google_secret_manager_secret.app_secrets
  secret_id = each.value.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${data.google_project.current.number}-compute@developer.gserviceaccount.com"
}

