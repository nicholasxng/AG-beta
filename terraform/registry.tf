# Artifact Registry Repository for Docker container images
resource "google_artifact_registry_repository" "app_repo" {
  location      = var.region
  repository_id = "ag-beta-repo"
  description   = "Docker container repository for AG-beta (Atlas)"
  format        = "DOCKER"

  cleanup_policy_dry_run = false

  # Policy 1: Keep only the 2 most recent tagged images to guarantee staying within 500 MB free tier
  cleanup_policies {
    id     = "keep-latest-two"
    action = "KEEP"
    most_recent_versions {
      keep_count = 2
    }
  }

  # Policy 2: Automatically delete untagged/dangling images older than 1 day
  cleanup_policies {
    id     = "delete-untagged"
    action = "DELETE"
    condition {
      tag_state = "UNTAGGED"
      older_than = "86400s" # 1 day
    }
  }
}
