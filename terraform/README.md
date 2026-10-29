# 🏗️ Atlas (AG-beta) — GCP Infrastructure as Code (Terraform)

This directory contains the **declarative Infrastructure as Code (IaC) blueprint** for the Atlas cloud architecture on Google Cloud Platform.

> **Portability blueprint, not live state.** This directory has **never been applied to the production project** and holds no Terraform state. It is a template for a fresh project or disaster-recovery rebuild. Running `terraform apply` against the existing project would attempt to create resources that already exist; import the existing resources first, or use a fresh project. Live secrets and runtime configuration are managed via Cloud Build and `gcloud`; the blueprint lists the six-secret target.

It serves as a **version-controlled insurance policy & disaster recovery blueprint**: if the GCP project is ever lost, corrupted, or needs to be replicated in another environment/staging account, this blueprint can recreate the cloud resources in a new project. For an existing project, import the resources first.

---

## 📦 Codified Resource Inventory

| Resource | Terraform File | Configuration & Guardrails |
|---|---|---|
| **Cloud Run Service (v2)** | `cloudrun.tf` | `ag-beta-service`, 512Mi RAM, 1 CPU, scale-to-zero (`min: 0`, `max: 3`), 900s timeout, env vars & secret mounts. |
| **Custom Domain Mapping** | `cloudrun.tf` | `atlas.nicholasng.me` -> `ag-beta-service` with Google-managed SSL certificate. |
| **Cloud Scheduler Job** | `scheduler.tf` | `Atlas-Artemis_job_fetch`, daily at 3:00 AM (`0 3 * * *` PDT), triggers `/api/jobs/discover` with `x-scheduler-secret`. |
| **Secret Manager** | `secrets.tf` | Containers for `OPENCODE_API_KEY`, `MEM0_ATLAS_API_KEY`, `GEMINI_GROUNDING_API_KEY`, `SCHEDULER_SECRET`, `EXA_API_KEY`, `JEV_API_KEY`. |
| **IAM Access Policy** | `secrets.tf` | Grants `roles/secretmanager.secretAccessor` to the Cloud Run compute service account. |
| **Artifact Registry** | `registry.tf` | `ag-beta-repo` Docker repository with automated 2-image retention policy (`keep-latest-two`) to guarantee $0.00 free tier storage. |

---

## 🚀 How to Use for Disaster Recovery

### 1. Prerequisites
* Install Terraform (`brew install terraform` on macOS).
* Authenticate `gcloud`:
  ```bash
  gcloud auth application-default login
  ```

### 2. Configure Variables
Copy the example variables file and adjust `project_id`:
```bash
cp terraform.tfvars.example terraform.tfvars
```

### 3. Initialize & Plan
```bash
terraform init
terraform plan
```

### 4. Apply Infrastructure (fresh project only)
```bash
terraform apply
```

> For an existing project, import the resources into state before applying. A first apply against the production project would conflict with the existing Cloud Run service, secrets, scheduler job, and registry.

---

## 🔒 Secret Values Management
The blueprint declares the **containers and IAM policies** for Secret Manager; it is not the live state. Secret payload values (API keys) are kept out of Git and are populated via `gcloud` or the Secret Manager UI:
```bash
echo -n "<KEY>" | gcloud secrets versions add OPENCODE_API_KEY --data-file=-
echo -n "<KEY>" | gcloud secrets versions add MEM0_ATLAS_API_KEY --data-file=-
echo -n "<KEY>" | gcloud secrets versions add GEMINI_GROUNDING_API_KEY --data-file=-
echo -n "<TOKEN>" | gcloud secrets versions add SCHEDULER_SECRET --data-file=-
echo -n "<KEY>" | gcloud secrets versions add EXA_API_KEY --data-file=-
echo -n "<KEY>" | gcloud secrets versions add JEV_API_KEY --data-file=-
```

> **Runtime env ownership**: Terraform owns the service shell and Secret Manager
> containers/IAM. Cloud Run runtime environment variables are owned by Cloud Build
> and operator `gcloud run services update` commands; the service's
> `lifecycle { ignore_changes = [template] }` prevents an apply from stripping
> `OPENCODE_*` configuration during a secret cutover. Note that this suppresses
> the entire template block, including secret bindings — Cloud Build is the sole
> runtime source of truth. The Terraform baseline still provisions
> `OPENCODE_PRIMARY_MODEL` / `OPENCODE_FALLBACK_MODEL` so a fresh
> disaster-recovery deployment can boot before the first Cloud Build deploy.
