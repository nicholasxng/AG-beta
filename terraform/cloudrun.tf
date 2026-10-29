# Cloud Run Service (v2)
resource "google_cloud_run_v2_service" "app" {
  name     = var.service_name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    timeout = "900s"

    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/ag-beta-repo/app:latest"

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      # Non-Secret Environment Variables
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "LLM_PROVIDER"
        value = "opencode"
      }
      env {
        name  = "OPENCODE_PRIMARY_MODEL"
        value = "deepseek-v4.1-flash"
      }
      env {
        name  = "OPENCODE_FALLBACK_MODEL"
        value = "glm-5.3-flash"
      }
      env {
        name  = "GEMINI_GROUNDING_MODEL"
        value = "gemini-3.8-flash"
      }
      env {
        name  = "RESUME_MIN_TEXT_CHARS"
        value = "150"
      }
      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }

      # Mounted Secrets from Secret Manager
      env {
        name = "OPENCODE_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app_secrets["OPENCODE_API_KEY"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "MEM0_ATLAS_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app_secrets["MEM0_ATLAS_API_KEY"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "GEMINI_GROUNDING_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app_secrets["GEMINI_GROUNDING_API_KEY"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "SCHEDULER_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app_secrets["SCHEDULER_SECRET"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "EXA_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app_secrets["EXA_API_KEY"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "JEV_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app_secrets["JEV_API_KEY"].secret_id
            version = "latest"
          }
        }
      }
    }
  }

  lifecycle {
    # Runtime env is owned by Cloud Build / operator `gcloud run services update`.
    # Terraform owns the service shell and secrets; ignoring the template prevents
    # an apply from stripping OPENCODE_* variables during the secret cutover.
    # NOTE: this suppresses the ENTIRE template block, including the secret_key_ref
    # bindings below. Cloud Build is the sole runtime source of truth; changes to
    # this template will not reconcile on an existing service.
    ignore_changes = [template]
  }

  depends_on = [
    google_secret_manager_secret_iam_member.cloud_run_access
  ]
}

# Allow Unauthenticated Public Web Access to Cloud Run
resource "google_cloud_run_v2_service_iam_member" "public_access" {
  name     = google_cloud_run_v2_service.app.name
  location = google_cloud_run_v2_service.app.location
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# Custom Subdomain Mapping (atlas.nicholasng.me)
resource "google_cloud_run_domain_mapping" "custom_domain" {
  location = var.region
  name     = var.custom_domain

  metadata {
    namespace = var.project_id
  }

  spec {
    route_name = google_cloud_run_v2_service.app.name
  }
}
