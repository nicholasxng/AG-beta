# GCP Cloud Run Deployment & Teardown Runbook

This document details the infrastructure architecture, step-by-step setup procedures, free-tier guardrails, post-deployment configuration, and complete teardown/unwind instructions for deploying **AG-beta** to Google Cloud Platform (GCP).

> [!IMPORTANT]
> **Security Notice**: This document contains only architectural references, public project identifiers, and command templates. **No private keys, API tokens, or credentials are stored here.** Sensitive values are managed exclusively via Google Cloud Secret Manager.

---

## 🏗️ Architecture Overview

```
┌────────────────────────────────────────────────────────┐
│                   GitHub Repository                    │
│                 (nicholasxng/AG-beta)                  │
└───────────────────────────┬────────────────────────────┘
                            │ Git Push (or manual CLI submit)
                            ▼
┌────────────────────────────────────────────────────────┐
│                      Cloud Build                       │
│    (Runs CI tests, Docker multi-stage build & cache)   │
└───────┬────────────────────────────────────────┬───────┘
        │                                        │
        │ 1. Push Image                          │ 2. Deploy Revision
        ▼                                        ▼
┌───────────────────────────┐            ┌───────────────────────────┐
│     Artifact Registry     │            │         Cloud Run         │
│ (Max 2 images kept: <500MB)│            │(Scale-to-zero, max-inst=3)│
└───────────────────────────┘            └───────┬─────────────┬─────┘
                                                 │ Mounts      │ Accesses
                                                 ▼             ▼
                                   ┌────────────────┐   ┌───────────────┐
                                   │ Secret Manager │   │ Firestore &   │
                                   │ (Gemini/Mem0)  │   │ Cloud Storage │
                                   └────────────────┘   └───────────────┘
```

---

## 💰 Free-Tier Cost Guardrails

To ensure this deployment remains within Google Cloud's **Always Free** tier limits:
1. **Cloud Run**:
   - `--min-instances 0` (scales to zero when idle = $0 compute cost).
   - `--max-instances 3` (prevents unexpected traffic spikes from runaway scaling).
   - `--memory 512Mi` / `--cpu 1` (well within the monthly 360,000 vCPU-seconds and 180,000 GiB-seconds free quota).
   - `--timeout 900` (15-minute ceiling accommodating LangGraph human-in-the-loop and LLM retry backoffs).
2. **Artifact Registry**:
   - Free tier limit: **500 MB/month**.
   - Cleanup policy configured to retain only the **2 most recent image versions**.
   - *Note*: Cleanup policy evaluation runs asynchronously (~24–48h cycle in GCP), so image deletions are not instantaneous.
3. **Cloud Build**:
   - **2,500 build-minutes/month** free per billing account.
   - Layer caching (`--cache-from`) enabled in `cloudbuild.yaml` to minimize build duration and consume minimal build minutes.
4. **Secret Manager**:
   - 6 active secret versions free per month.
5. **Passive Container Boot & Autonomous Spend Decoupling**:
   - In-process schedulers and on-boot sweeps are completely disabled by default (`ENABLE_IN_PROCESS_SCHEDULER=false`).
   - Any cold-boot triggered by incoming web traffic or search crawlers requesting `/robots.txt` operates strictly as a passive web server without invoking background agents.
   - **Google Cloud Scheduler is the sole trigger** for automated discovery via authenticated `POST /api/jobs/discover`. Pausing Cloud Scheduler guarantees $0.00 automated background LLM spend.

---

## 🚀 Step-by-Step Setup & Deployment

### Prerequisites & Variables

Set your target Project ID in your terminal session:

```bash
export PROJECT_ID="ai-career-agency-dev-2026"
export REGION="us-central1"
gcloud config set project $PROJECT_ID
```

---

### Step 1: Enable Required GCP APIs

```bash
gcloud services enable \
    cloudbuild.googleapis.com \
    run.googleapis.com \
    artifactregistry.googleapis.com \
    secretmanager.googleapis.com
```

---

### Step 2: Configure Secret Manager

Store private API keys securely in Secret Manager so they are never exposed in code, image layers, or build logs:

```bash
# 1. Create secret containers (six-secret boundary)
gcloud secrets create OPENCODE_API_KEY --replication-policy="automatic"
gcloud secrets create MEM0_ATLAS_API_KEY --replication-policy="automatic"
gcloud secrets create GEMINI_GROUNDING_API_KEY --replication-policy="automatic"
gcloud secrets create SCHEDULER_SECRET --replication-policy="automatic"
gcloud secrets create EXA_API_KEY --replication-policy="automatic"
gcloud secrets create JEV_API_KEY --replication-policy="automatic"

# 2. Add secret values (replace placeholders with your real keys)
echo -n "<YOUR_OPENCODE_GO_API_KEY>" | gcloud secrets versions add OPENCODE_API_KEY --data-file=-
echo -n "<YOUR_MEM0_ATLAS_API_KEY>" | gcloud secrets versions add MEM0_ATLAS_API_KEY --data-file=-
echo -n "<YOUR_GEMINI_GROUNDING_API_KEY>" | gcloud secrets versions add GEMINI_GROUNDING_API_KEY --data-file=-
echo -n "<YOUR_SCHEDULER_SECRET>" | gcloud secrets versions add SCHEDULER_SECRET --data-file=-
echo -n "<YOUR_EXA_API_KEY>" | gcloud secrets versions add EXA_API_KEY --data-file=-
echo -n "<YOUR_JEV_API_KEY>" | gcloud secrets versions add JEV_API_KEY --data-file=-
```

> **Completion runtime note**: OpenCode Go is the sole completion provider. `GEMINI_GROUNDING_API_KEY` is the only Gemini credential in production and funds Google Search Grounding as the fallback behind Exa. There is no Gemini completion fallback and no scanned-PDF OCR; unreadable PDFs resolve to `PENDING` manual entry.

---

### Step 3: Configure IAM Permissions

Grant necessary least-privilege permissions to the Cloud Build and Cloud Run service accounts:

```bash
export PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')
export COMPUTE_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

# 1. Cloud Build SA permissions
gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com" \
    --role="roles/run.admin" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com" \
    --role="roles/iam.serviceAccountUser" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com" \
    --role="roles/artifactregistry.writer" --condition=None

# 2. Cloud Run & Developer Connect Runtime SA permissions
gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/secretmanager.secretAccessor" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/datastore.user" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/storage.objectAdmin" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/cloudbuild.builds.builder" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/logging.logWriter" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/developerconnect.user" --condition=None

gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${COMPUTE_SA}" \
    --role="roles/developerconnect.readTokenAccessor" --condition=None
```

---

### Step 4: Create Artifact Registry with Auto-Cleanup Policy

```bash
# 1. Create docker repository
gcloud artifacts repositories create ag-beta-repo \
    --repository-format=docker \
    --location=$REGION \
    --description="Docker repository for AG-beta"

# 2. Apply cleanup policy to keep only latest 2 images (<500MB free quota)
cat << 'EOF' > /tmp/cleanup-policy.json
[
  {
    "name": "keep-latest-two",
    "action": {"type": "Keep"},
    "mostRecentVersions": {
      "keepCount": 2
    }
  },
  {
    "name": "delete-untagged-and-old",
    "action": {"type": "Delete"},
    "condition": {
      "olderThan": "86400s"
    }
  }
]
EOF

gcloud artifacts repositories set-cleanup-policies ag-beta-repo \
    --location=$REGION \
    --policy=/tmp/cleanup-policy.json --no-dry-run

rm -f /tmp/cleanup-policy.json
```

---

### Step 5: Execute Deployment (Choose Option A or Option B)

#### Option A: Set Up Automated GitHub Push Trigger (Recommended)
Automatically builds and deploys every time you push to the `main` branch (tags images with real Git `$COMMIT_SHA`):

```bash
gcloud beta builds triggers create developer-connect \
    --name="ag-beta-push-trigger" \
    --git-repository-link="projects/$PROJECT_ID/locations/$REGION/connections/nicholasxng/gitRepositoryLinks/nicholasxng-AG-beta" \
    --branch-pattern="^main$" \
    --build-config="cloudbuild.yaml" \
    --region=$REGION \
    --service-account="projects/$PROJECT_ID/serviceAccounts/${COMPUTE_SA}"
```

#### Option B: On-Demand Manual Deployment via CLI
Deploys immediately from your local terminal with your local Git SHA substitution:

```bash
gcloud builds submit --config=cloudbuild.yaml --substitutions=COMMIT_SHA=$(git rev-parse HEAD) .
```

---

### Step 6: Verify Live Service URL

Fetch your live Cloud Run HTTPS URL:

```bash
gcloud run services describe ag-beta-service \
    --region=$REGION \
    --format='value(status.url)'
```

---

### Step 7: Post-Deployment Step — Authorize Firebase Auth Domains

> [!WARNING]
> **Required for User Sign-In**: Firebase Authentication will reject Google Sign-In popups (`signInWithPopup`) with `auth/unauthorized-domain` until all access domains are authorized.

1. Open the [Firebase Console](https://console.firebase.google.com/) $\rightarrow$ Select project **`ai-career-agency-dev-2026`**.
2. Navigate to **Authentication** $\rightarrow$ **Settings** $\rightarrow$ **Authorized domains**.
3. Click **Add domain** and add your domains:
   * Default Cloud Run URL: `ag-beta-service-5vkdjl2f2a-uc.a.run.app`
   * Custom Subdomain: `atlas.nicholasng.me`

---

### Step 8: Custom Subdomain Mapping (`atlas.nicholasng.me`) via Cloudflare

To point a custom domain/subdomain to your Cloud Run service using Google-Managed SSL certificates and Cloudflare DNS:

#### 1. Base Domain Verification (One-Time)
1. In GCP Console: Go to **Cloud Run $\rightarrow$ Manage Custom Domains $\rightarrow$ Add Mapping**.
2. Select `ag-beta-service (us-central1)` and enter base domain: `nicholasng.me`.
3. Click **Verify in Search Console**:
   * Google Search Console detects Cloudflare and prompts for 1-click DNS authorization.
   * Click **Start Verification** $\rightarrow$ Click **Authorize** in Cloudflare to automatically insert the verification `TXT` record (`google-site-verification=...`).
4. Return to GCP and click **Refresh** to confirm ownership.

#### 2. Create Subdomain Mapping in Cloud Run
1. In the GCP mapping modal, specify the subdomain: `atlas` (mapping to `atlas.nicholasng.me`).
2. Click **Continue** to register the route on Google's load balancer.
3. GCP provides the DNS target record: `ghs.googlehosted.com.`.

#### 3. Configure Cloudflare DNS
In your Cloudflare dashboard for `nicholasng.me`:
* **Type**: `CNAME`
* **Name**: `atlas`
* **Target**: `ghs.googlehosted.com`
* **Proxy status**: **DNS only (Grey Cloud ☁️)** *(Critical: Google's ACME certificate authority requires DNS-only mode during initial challenge validation)*

#### 4. Verify Certificate Issuance
Check the status of Google's managed SSL certificate provisioning via CLI:
```bash
gcloud beta run domain-mappings describe \
    --domain="atlas.nicholasng.me" \
    --region=$REGION
```
*(Once `status.conditions` displays `type: Ready, status: 'True'`, the certificate is active and serving traffic over HTTPS).*

---

### Step 9: Rollback Procedure

Because each build produces both a unique `$COMMIT_SHA` tag and a `latest` tag in Artifact Registry, you can immediately roll back to any previous working container revision without rebuilding:

```bash
export PREVIOUS_SHA="<PREVIOUS_GIT_COMMIT_SHA>"

gcloud run deploy ag-beta-service \
    --image="us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:$PREVIOUS_SHA" \
    --region=$REGION
```

---

## 🛠️ Operations & Monitoring Cheat Sheet

### 1. View Live Container Logs
Stream real-time server logs directly in your terminal:
```bash
gcloud logging read 'resource.type="cloud_run_revision" resource.labels.service_name="ag-beta-service"' \
    --limit=25 \
    --format="table(timestamp,textPayload)"
```

### 2. Updating / Rotating Secrets
When you add a new version of `OPENCODE_API_KEY`, `MEM0_ATLAS_API_KEY`, or `GEMINI_GROUNDING_API_KEY`, force Cloud Run to immediately bind to the latest version:
```bash
# Add new version
echo -n "<NEW_KEY>" | gcloud secrets versions add OPENCODE_API_KEY --data-file=-

# Reload on Cloud Run
gcloud run services update ag-beta-service \
    --region=$REGION \
    --update-secrets=OPENCODE_API_KEY=OPENCODE_API_KEY:latest,MEM0_ATLAS_API_KEY=MEM0_ATLAS_API_KEY:latest,GEMINI_GROUNDING_API_KEY=GEMINI_GROUNDING_API_KEY:latest
```

### 3. Write-Path Verification Checklist
When testing authenticated write operations on the live URL:
* **Resume PDF Upload**: Uses `adminStorage` $\rightarrow$ writes to `ai-career-agency-dev-2026.firebasestorage.app` via `roles/storage.objectAdmin`.
* **Chat & Onboarding Turns**: Uses `adminDb` $\rightarrow$ persists chat history and merges search briefs in Firestore via `roles/datastore.user`.
* **Semantic Long-Term Memory**: Communicates with Mem0 SaaS Atlas project via `MEM0_ATLAS_API_KEY`.

### 4. Changing AI Models (OpenCode Go)

#### A. Instant Production Update (Until the Next CI Deploy)
Update the active models on your live Cloud Run service in seconds via CLI:
```bash
# OpenCode Go completion models (environment-driven)
gcloud run services update ag-beta-service \
    --region=$REGION \
    --update-env-vars=LLM_PROVIDER="opencode",OPENCODE_PRIMARY_MODEL="<primary-model-id>",OPENCODE_FALLBACK_MODEL="<fallback-model-id>",RESUME_MIN_TEXT_CHARS="150"

# Google Search Grounding model (independent of completion)
gcloud run services update ag-beta-service \
    --region=$REGION \
    --update-env-vars=GEMINI_GROUNDING_MODEL="gemini-3.8-flash"
```
*(Or in GCP Console $\rightarrow$ Cloud Run $\rightarrow$ `ag-beta-service` $\rightarrow$ **Edit & Deploy New Revision** $\rightarrow$ **Variables & Secrets** tab $\rightarrow$ edit environment variables).*

> **Note**: deployments use `--update-env-vars` (merge), but Step 4 explicitly pins `LLM_PROVIDER` and the completion model IDs, so an ad-hoc `gcloud run services update` override lasts only until the next Cloud Build deploy. For a permanent change, edit `cloudbuild.yaml` and `terraform/cloudrun.tf`. Bind the `OPENCODE_API_KEY` secret with `--update-secrets=OPENCODE_API_KEY=OPENCODE_API_KEY:latest` (see Step 2).

#### B. Permanent CI/CD Default (Git)
To make model updates permanent for future automated builds, update `cloudbuild.yaml`:
* **Step 0 `env` block** (CI tests): legacy `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` for the test harness, plus `GEMINI_GROUNDING_MODEL`.
* **Step 4 `--update-env-vars`** (Cloud Run deploy): `LLM_PROVIDER`, `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL`, `GEMINI_GROUNDING_MODEL`, `RESUME_MIN_TEXT_CHARS`, `NODE_ENV`, and `GOOGLE_CLOUD_PROJECT`. The model values are the CI defaults; permanent changes require editing `cloudbuild.yaml` / `terraform/cloudrun.tf`, because the next deploy re-applies them.

#### C. Local Development
For local testing (`npm run dev`), update your local `.env` file:
```env
LLM_PROVIDER=opencode
OPENCODE_API_KEY=<your-opencode-go-api-key>
OPENCODE_PRIMARY_MODEL=<primary-model-id>
OPENCODE_FALLBACK_MODEL=<fallback-model-id>
RESUME_MIN_TEXT_CHARS=150

GEMINI_GROUNDING_API_KEY=<your-funded-grounding-key>
GEMINI_GROUNDING_MODEL=gemini-3.8-flash
```

### 5. One-Time Cutover: Retiring the Gemini Completion Credential

`GEMINI_API_KEY` is retired. **Unbind first; never delete while a Terraform state still manages the secret.** This repository's `terraform/` directory is a portability blueprint and was **never applied to production**, so the live project has no Terraform state.

1. **Merge and deploy the code** that no longer reads or requires `GEMINI_API_KEY`. Verify completion, grounding, and the `PENDING` path while the secret still exists.
2. **Unbind through Cloud Build.** The deploy step uses `--remove-secrets=GEMINI_API_KEY` and no longer lists it in `--update-secrets`. Deploy and confirm:
   ```bash
   gcloud run services describe ag-beta-service --region=$REGION \
     --format='value(spec.template.spec.containers[0].env)' | grep GEMINI_API_KEY
   # → no output
   ```
3. **Verify Terraform state.**
   ```bash
   cd terraform
   terraform state list 2>/dev/null || echo "no state"
   ```
   - **No state (this project):** delete the retired container directly:
     ```bash
     gcloud secrets delete GEMINI_API_KEY --project=$PROJECT_ID --quiet
     ```
     The blueprint already lists six secrets and cannot recreate the container because it has no state.
   - **State exists (future adoption):** remove `GEMINI_API_KEY` from `terraform/secrets.tf`, keep `lifecycle { ignore_changes = [template] }`, run `terraform plan` (expect one secret + one IAM destroy, no service update), then `terraform apply`.
4. **Verify.** `gcloud secrets list` shows exactly six; force a cold start (scale to zero), run a live grounding sweep on the funded key, and run a completion smoke on OpenCode.
5. **Revoke the old key at the provider.** Destroying the Secret Manager container does **not** revoke the underlying Google API key. Revoke/delete the retired key in Google AI Studio or the Google Cloud console so any residual copy — including legacy Firestore checkpoints created before this feature — is unusable. `WorkflowService.resumeWorkflow` sanitizes `provider`/`geminiApiKey` from checkpoint state on read, but revocation is the definitive control.
6. **Remove the now-redundant `--remove-secrets=GEMINI_API_KEY` flag.** Once the secret is destroyed and the binding is verified absent, delete the flag from `cloudbuild.yaml` (and this guide's mirrored CI reference) and redeploy once. This prevents a future deploy from referencing a destroyed secret and avoids depending on gcloud's tolerance for removing a non-attached binding. *(Already done in this repository after the 2026-10-29 cutover.)*

> **Revisit note**: Google Search Grounding remains the funded fallback behind Exa. Revisit retirement when Exa demonstrates equal or better live-web coverage and citation quality across repeated discovery sweeps. The grounding key is funded by a separate Google account with roughly $20 of credit and must be topped up as needed.

### 6. Automated Daily Job Discovery (Cloud Scheduler Multi-Account Sweep)

The Background Job Finder Agent (Artemis) runs on an automated daily schedule via Google Cloud Scheduler.

#### A. Architecture: Multi-Candidate Account Sweep
When Cloud Scheduler triggers the discovery endpoint without a specific `candidateId`, the service automatically executes a **Multi-Candidate Account Sweep**:
1. Queries Firestore for all candidate profiles in `user_profiles` possessing an active `searchBrief`.
2. Processes each candidate sequentially with dedicated 30-minute lease locks, context snapshot hydration, and 5D scoring.
3. Automatically curates up to 10 fresh, unreturned jobs into each candidate's `user_profiles/{uid}/job_listings` collection.
4. **No Hardcoded UIDs**: Eliminates the need to store or rotate personal `ADMIN_UID` in Cloud Run or Secret Manager.

#### B. Setup Procedures

1. **Create `SCHEDULER_SECRET` in Secret Manager**:
   ```bash
   gcloud secrets create SCHEDULER_SECRET --replication-policy="automatic"
   echo -n "<YOUR_CHOSEN_SECRET>" | gcloud secrets versions add SCHEDULER_SECRET --data-file=-
   ```

2. **Mount `SCHEDULER_SECRET` into Cloud Run**:
   ```bash
   gcloud run services update ag-beta-service \
       --region=$REGION \
       --update-secrets=SCHEDULER_SECRET=SCHEDULER_SECRET:latest
   ```

3. **Create the Recurring Cron Jobs in Cloud Scheduler**:

   Atlas employs two distinct autonomous cron triggers for ambient discovery:
   - **Artemis (Daily Candidate Job Discovery)**: `POST /api/jobs/discover`
   - **Pheme (Weekly Ambient Market Intel Sweep)**: `POST /api/market-intel/sweep`

   ```bash
   # 1. Artemis Daily Job Discovery (Every day at 10:00 AM UTC / 3:00 AM PT)
   gcloud scheduler jobs create http daily-job-discovery \
       --location=$REGION \
       --schedule="0 10 * * *" \
       --time-zone="Etc/UTC" \
       --uri="https://atlas.nicholasng.me/api/jobs/discover" \
       --http-method="POST" \
       --headers="Content-Type=application/json,User-Agent=Google-Cloud-Scheduler,X-Scheduler-Secret=<YOUR_CHOSEN_SECRET>" \
       --message-body='{"forceRun": false}'

   # 2. Pheme Weekly Market Intel Sweep (Mondays at 10:00 AM UTC / 3:00 AM PT)
   gcloud scheduler jobs create http weekly-market-intel-sweep \
       --location=$REGION \
       --schedule="0 10 * * 1" \
       --time-zone="Etc/UTC" \
       --uri="https://atlas.nicholasng.me/api/market-intel/sweep" \
       --http-method="POST" \
       --headers="Content-Type=application/json,User-Agent=Google-Cloud-Scheduler,X-Scheduler-Secret=<YOUR_CHOSEN_SECRET>" \
       --message-body='{"cadence": "weekly"}'
   ```
   *(Or in GCP Console $\rightarrow$ **Cloud Scheduler** $\rightarrow$ **+ Create Job**).*

   > [!TIP]
   > **GCP Console UI Gotcha — Frequency / Cron Syntax**:
   > In the GCP Cloud Scheduler console, the input label reads:
   > `Frequency (Day 0-6, SUN-SAT, or 7 for Sunday) *`
   > 
   > This label can look like it is asking for a weekly recurrence, but it is standard 5-part unix-cron where the parenthetical merely notes the allowed values for the **5th field**:
   > ```text
   >  0     10     *     *     * (daily: Artemis)
   >  0     10     *     *     1 (weekly on Monday: Pheme)
   >  │      │     │     │     │
   >  │      │     │     │     └─ Day of week: * (Every day) OR 1 (Monday)
   >  │      │     │     └─────── Month: * (Every month)
   >  │      │     └───────────── Day of month: * (Every day of the month)
   >  │      └─────────────────── Hour: 10 (10 AM)
   >  └────────────────────────── Minute: 0
   > ```

4. **Testing Scheduled Execution**:
   Click **Force a run** in the Cloud Scheduler console or test endpoints with manual `curl` requests:
   ```bash
   # Test Artemis Job Discovery
   curl -X POST https://atlas.nicholasng.me/api/jobs/discover \
        -H "Content-Type: application/json" \
        -H "X-Scheduler-Secret: <YOUR_CHOSEN_SECRET>" \
        -d '{"forceRun": true}'

   # Test Pheme Market Intel Ambient Sweep
   curl -X POST https://atlas.nicholasng.me/api/market-intel/sweep \
        -H "Content-Type: application/json" \
        -H "X-Scheduler-Secret: <YOUR_CHOSEN_SECRET>" \
        -d '{"cadence": "weekly"}'
   ```

---

## 🔒 Reliability & Security Posture (Follow-up Items)

1. **State Persistence vs. In-Process `MemorySaver`**:
   - The assessment workflow (`workflow.ts:278`) currently uses an in-process `MemorySaver`. With `--max-instances 3` and scale-to-zero, an interrupted assessment cannot resume across container restarts or if a request routes to a different instance.
   - *Mitigation*: Setting `--max-instances 1` is an immediate zero-cost fix for single-user scenarios; migrating the assessment graph checkpointing to `FirestoreSaver` will provide full multi-instance resilience.
2. **Dedicated Service Accounts (Least-Privilege Hardening)**:
   - The trigger and runtime currently run under the default Compute Service Account (`${PROJECT_NUMBER}-compute@developer.gserviceaccount.com`). For stricter production isolation, creating dedicated user-managed SAs (e.g. `ag-beta-cloudbuild-sa` and `ag-beta-runtime-sa`) strips unnecessary project-level `roles/editor` rights.
3. **Authentication Bypass Hardening**:
   - In development/testing, `src/api/onboarding.ts` permits mock tokens (`mock-*`). For production defense-in-depth, ensure `verifyThreadOwnership` only permits `mock-*` tokens when `process.env.NODE_ENV !== 'production'`.
4. **Cron Triggers (`CRON_SECRET`)**:
   - `/api/cron/trigger` returns `401 Unauthorized` by design when `CRON_SECRET` is unset. When scheduling recurring Cloud Scheduler jobs, add `CRON_SECRET` to Secret Manager and mount it into Cloud Run.
5. **Hermetic CI Execution**:
   - Step 0 runs `npm ci --legacy-peer-deps && npm run lint && npm test` fully hermetically (MSW + in-memory mocks), ensuring zero reliance on live cloud APIs during build gating.

---

## 📄 CI/CD Specification (`cloudbuild.yaml`) Reference

Below is the complete build definition stored at the root of the repository [`cloudbuild.yaml`](file:///Users/nicholasng/Documents/Aotearoa/AG-beta/cloudbuild.yaml):

```yaml
steps:
  # Step 0: Run Linting and Unit Tests before building container
  - name: 'node:22-alpine'
    entrypoint: 'sh'
    env:
      - 'GEMINI_PRIMARY_MODEL=gemini-3.8-flash'
      - 'GEMINI_FALLBACK_MODEL=gemini-3.7-flash'
      - 'GEMINI_GROUNDING_MODEL=gemini-3.8-flash'
      - 'GEMINI_GROUNDING_API_KEY=test-key'
      - 'LLM_PROVIDER=gemini'
      - 'NODE_ENV=test'
    args:
      - '-c'
      - |
        npm ci --legacy-peer-deps
        npm run lint
        npm test

  # Step 1: Pull previous image for Docker cache acceleration (saves build minutes)
  - name: 'gcr.io/cloud-builders/docker'
    entrypoint: 'bash'
    args:
      - '-c'
      - |
        docker pull us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:latest || exit 0

  # Step 2: Build container image with Docker cache
  - name: 'gcr.io/cloud-builders/docker'
    args:
      - 'build'
      - '--cache-from'
      - 'us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:latest'
      - '-t'
      - 'us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:$COMMIT_SHA'
      - '-t'
      - 'us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:latest'
      - '.'

  # Step 3: Push image to Artifact Registry
  - name: 'gcr.io/cloud-builders/docker'
    args:
      - 'push'
      - '--all-tags'
      - 'us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app'

  # Step 4: Deploy to Cloud Run with Secret Manager and Free Tier constraints
  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: 'gcloud'
    args:
      - 'run'
      - 'deploy'
      - 'ag-beta-service'
      - '--image=us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:$COMMIT_SHA'
      - '--region=us-central1'
      - '--allow-unauthenticated'
      - '--cpu=1'
      - '--memory=512Mi'
      - '--min-instances=0'
      - '--max-instances=3'
      - '--timeout=900'
      - '--update-env-vars=NODE_ENV=production,LLM_PROVIDER=opencode,OPENCODE_PRIMARY_MODEL=deepseek-v4.1-flash,OPENCODE_FALLBACK_MODEL=glm-5.3-flash,GEMINI_GROUNDING_MODEL=gemini-3.8-flash,RESUME_MIN_TEXT_CHARS=150,GOOGLE_CLOUD_PROJECT=ai-career-agency-dev-2026'
      - '--update-secrets=MEM0_ATLAS_API_KEY=MEM0_ATLAS_API_KEY:latest,GEMINI_GROUNDING_API_KEY=GEMINI_GROUNDING_API_KEY:latest,SCHEDULER_SECRET=SCHEDULER_SECRET:latest,EXA_API_KEY=EXA_API_KEY:latest,JEV_API_KEY=JEV_API_KEY:latest,OPENCODE_API_KEY=OPENCODE_API_KEY:latest'

  # Step 5: Post-deployment health verification probe
  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: 'bash'
    args:
      - '-c'
      - |
        echo "Waiting 5s for Cloud Run revision to route traffic..."
        sleep 5
        curl -f -s -S --max-time 10 --retry 3 --retry-delay 2 --retry-connrefused https://atlas.nicholasng.me/api/health || exit 1
        echo "✅ Production health probe passed (HTTP 200)"

images:
  - 'us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:$COMMIT_SHA'
  - 'us-central1-docker.pkg.dev/$PROJECT_ID/ag-beta-repo/app:latest'

options:
  logging: CLOUD_LOGGING_ONLY
```

---

## 🏗️ Infrastructure as Code (Terraform Blueprint)

The entire GCP cloud footprint is codified as an Infrastructure-as-Code (IaC) disaster recovery blueprint in the [`terraform/`](../../terraform/README.md) directory.

### Codified Resources:
* **Cloud Run (v2)**: `ag-beta-service` (CPU, RAM, 0–3 scaling, timeout, env vars, secret mounts, domain mapping).
* **Cloud Scheduler**: `Atlas-Artemis_job_fetch` (cron `0 3 * * *` PDT, HTTP target, headers, retry policy).
* **Secret Manager**: Containers & IAM bindings for all 6 secrets (`OPENCODE_API_KEY`, `MEM0_ATLAS_API_KEY`, `GEMINI_GROUNDING_API_KEY`, `SCHEDULER_SECRET`, `EXA_API_KEY`, `JEV_API_KEY`).
* **Artifact Registry**: `ag-beta-repo` with 2-image retention policy (`keep-latest-two`).

### Disaster Recovery:
If the GCP project or services ever need to be recreated from scratch:
```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform apply
```

> **Fresh project only.** This blueprint has never been applied to the current production project and holds no Terraform state. Applying it to the existing project would conflict with the resources already created by Cloud Build/`gcloud`; import those resources first, or use a new project.

---

## 🛑 Complete Teardown & Unwind Runbook

If you wish to decommission or completely remove all deployment resources, run these commands. 

> [!NOTE]
> This teardown will **NOT** delete or alter your Firestore database collections, search briefs, user data, or Git repository source code.

```bash
export PROJECT_ID="ai-career-agency-dev-2026"
export REGION="us-central1"

# 1. Delete the Cloud Scheduler job
gcloud scheduler jobs delete Atlas-Artemis_job_fetch --location=$REGION --quiet

# 2. Delete the Cloud Run service
gcloud run services delete ag-beta-service --region=$REGION --quiet

# 3. Delete the Artifact Registry Docker repository and all stored container images
gcloud artifacts repositories delete ag-beta-repo --location=$REGION --quiet

# 4. Delete the Secret Manager secrets (six-secret inventory)
gcloud secrets delete OPENCODE_API_KEY --quiet
gcloud secrets delete MEM0_ATLAS_API_KEY --quiet
gcloud secrets delete GEMINI_GROUNDING_API_KEY --quiet
gcloud secrets delete SCHEDULER_SECRET --quiet
gcloud secrets delete EXA_API_KEY --quiet
gcloud secrets delete JEV_API_KEY --quiet

# 5. Delete Cloud Build trigger (if one was registered)
gcloud builds triggers delete ag-beta-push-trigger --region=$REGION --quiet 2>/dev/null || true

# 6. Remove local cloudbuild.yaml (optional)
rm -f cloudbuild.yaml
```

*(Note: IAM policy bindings assigned at the project level in Step 3 remain on the service accounts unless explicitly removed via `gcloud projects remove-iam-policy-binding`)*
