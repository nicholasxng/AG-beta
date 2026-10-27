import { test, expect } from '@playwright/test';

const ATS_GUARDRAIL_TEXT =
  'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.';

const MOCK_JOBS = [
  {
    identityHash: 'headway-staff-tpm-101',
    candidateId: 'e2e-candidate-1',
    title: 'Staff Technical Program Manager',
    normalizedTitle: 'Staff Technical Program Manager',
    company: 'Headway',
    location: {
      city: 'New York',
      state: 'NY',
      country: 'USA',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'staff',
    applicationUrl: 'https://boards.greenhouse.io/headway/jobs/543210',
    canonicalUrl: 'https://headway.co/careers/staff-tpm',
    reqId: 'HW-TPM-5432',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
      sourcePlatform: 'Greenhouse API',
    },
    publishedAt: '2026-08-24T14:30:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText:
      'Headway is building a new mental healthcare system that everyone can access. We are seeking a Staff Technical Program Manager to lead cross-functional architecture and infrastructure initiatives across our core clinical platform and data engineering teams.',
    publishedSalary: {
      raw: '$210,000 - $250,000 + Equity',
      min: 210000,
      max: 250000,
      currency: 'USD',
      period: 'year',
    },
    stage: 'inbox',
    presentationStatus: 'PRESENTED',
    simulation: {
      jobId: 'headway-staff-tpm-101',
      verdict: 'direct_match',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 100,
      functionalDepthLevel: 4,
      verdictRationale:
        'Exceptional direct match: 8+ years leading cross-functional infrastructure and HIPAA/SOC2 clinical data programs directly satisfy Staff TPM expectations.',
      boardPlacementReason:
        'Put on your board because your distributed infrastructure and regulated healthcare data experience directly match this Staff TPM scope.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 50,
        functionalDepthPoints: 50,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: false,
        missingKeywords: ['Payer EDI 835/837'],
        analogousBridges: ['Regulated Financial Clearing -> Healthcare Payer Claims Ingestion'],
        guidance: ATS_GUARDRAIL_TEXT,
      },
      tailoringPunchlist: [
        {
          id: 'hw-p1',
          stepNumber: 1,
          title: 'Foreground HIPAA & SOC2 Data Platform Governance in Summary',
          description:
            'Anchor your executive summary with clinical data pipeline reliability and compliance audit leadership.',
          suggestedContent:
            'Staff Technical Program Manager with 8+ years orchestrating HIPAA/SOC2-compliant distributed data platforms and multi-team architecture migrations.',
        },
        {
          id: 'hw-p2',
          stepNumber: 2,
          title: 'Bridge High-Throughput Clearing Pipelines to Clinical Claims',
          description:
            'Connect your Stripe clearing network rollout to Headway payer/provider network scaling.',
          suggestedContent:
            'Led zero-downtime event-driven settlement pipeline serving 40M+ transactions, enforcing strict schema contracts and auditability.',
        },
      ],
      cvVersionHash: 'hash-hw-1',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: ['hw-p1'],
      updatedAt: '2026-08-25T09:00:00Z',
    },
  },
  {
    identityHash: 'figma-senior-infra-102',
    candidateId: 'e2e-candidate-1',
    title: 'Senior Infrastructure Engineer',
    normalizedTitle: 'Senior Infrastructure Engineer',
    company: 'Figma',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'senior',
    applicationUrl: 'https://boards.greenhouse.io/figma/jobs/654321',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
    },
    publishedAt: '2026-08-24T12:00:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText: 'Figma is scaling collaborative canvas engines worldwide.',
    publishedSalary: {
      raw: '$190,000 - $225,000',
      min: 190000,
      max: 225000,
      currency: 'USD',
      period: 'year',
    },
    stage: 'saved',
    presentationStatus: 'PRESENTED',
    simulation: {
      jobId: 'figma-senior-infra-102',
      verdict: 'adjacent_match',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 78,
      functionalDepthLevel: 3,
      verdictRationale:
        'Defensible adjacent match: strong distributed systems competencies bridge smoothly to WebAssembly real-time multiplayer multiplayer backend.',
      boardPlacementReason:
        'Put on your board because your distributed consensus background translates to real-time multiplayer canvas synchronization.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 40,
        functionalDepthPoints: 38,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: true,
        missingKeywords: ['Rust', 'WebAssembly'],
        analogousBridges: ['Go Systems Programming -> Rust High-Performance Engine'],
        guidance: ATS_GUARDRAIL_TEXT,
      },
      tailoringPunchlist: [
        {
          id: 'fig-p1',
          stepNumber: 1,
          title: 'Emphasize Low-Latency Concurrency Primitives',
          description: 'Highlight real-time socket broadcasting and state synchronization.',
          suggestedContent:
            'Engineered sub-10ms event distribution layer servicing 250k concurrent collaborative sessions.',
        },
      ],
      cvVersionHash: 'hash-fig-1',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-25T09:00:00Z',
    },
  },
  {
    identityHash: 'roblox-principal-ai-103',
    candidateId: 'e2e-candidate-1',
    title: 'Principal AI Infrastructure Architect',
    normalizedTitle: 'Principal AI Infrastructure Architect',
    company: 'Roblox',
    location: {
      city: 'San Mateo',
      state: 'CA',
      country: 'USA',
      isRemote: false,
      arrangement: 'hybrid',
    },
    level: 'principal',
    applicationUrl: 'https://careers.roblox.com/jobs/789101',
    source: {
      type: 'DIRECT_ATS',
    },
    publishedAt: '2026-08-24T10:00:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText: 'Architect large scale GPU training and inference clusters.',
    publishedSalary: {
      raw: '$270,000 - $340,000',
      min: 270000,
      max: 340000,
      currency: 'USD',
      period: 'year',
    },
    stage: 'applied',
    presentationStatus: 'PRESENTED',
    simulation: {
      jobId: 'roblox-principal-ai-103',
      verdict: 'stretch',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 54,
      functionalDepthLevel: 2,
      verdictRationale:
        'Moderate stretch: role requires deep bare-metal InfiniBand cluster topology while candidate experience is predominantly cloud-native virtualization.',
      boardPlacementReason:
        'Put on your board as a stretch hire because your large-scale platform leadership provides a foundation to grow into GPU fabric management.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 20,
        functionalDepthPoints: 34,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: true,
        missingKeywords: ['InfiniBand', 'Slurm', 'NCCL'],
        analogousBridges: ['Kubernetes Cluster Autoscaling -> Slurm Job Scheduling'],
        guidance: ATS_GUARDRAIL_TEXT,
      },
      tailoringPunchlist: [
        {
          id: 'rbx-p1',
          stepNumber: 1,
          title: 'Frame Cluster Orchestration as Distributed Systems Foundation',
          description: 'Position K8s control plane experience as directly applicable to Slurm scheduler operations.',
          suggestedContent:
            'Architected 5,000-node multi-tenant compute clusters with deterministic scheduling and automated node recovery.',
        },
      ],
      cvVersionHash: 'hash-rbx-1',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-25T09:00:00Z',
    },
  },
  {
    identityHash: 'healthco-icu-nurse-104',
    candidateId: 'e2e-candidate-1',
    title: 'Clinical ICU Charge Nurse',
    normalizedTitle: 'Clinical ICU Charge Nurse',
    company: 'HealthCo Health System',
    location: {
      city: 'Austin',
      state: 'TX',
      country: 'USA',
      isRemote: false,
      arrangement: 'onsite',
    },
    level: 'senior',
    applicationUrl: 'https://healthco.org/careers/icu-charge',
    source: {
      type: 'DIRECT_ATS',
    },
    publishedAt: '2026-08-24T09:00:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText: 'Lead intensive care unit patient workflows and trauma response.',
    stage: 'inbox',
    presentationStatus: 'PRESENTED',
    simulation: {
      jobId: 'healthco-icu-nurse-104',
      verdict: 'mismatch',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 18,
      functionalDepthLevel: 0,
      verdictRationale:
        'Indefensible mismatch: medical bedside licensure and clinical triage require credentials absent from technical candidate background.',
      boardPlacementReason:
        'Excluded from active targets: clinical healthcare licensing requirements cannot be bridged by technology competencies.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 0,
        functionalDepthPoints: 18,
        locationStatus: 'neutral',
        compensationStatus: 'neutral',
      },
      atsScreenDiagnosis: {
        isVulnerable: true,
        missingKeywords: ['RN License', 'BLS/ACLS', 'Ventilator Protocol'],
        analogousBridges: [],
        guidance: ATS_GUARDRAIL_TEXT,
      },
      tailoringPunchlist: [],
      cvVersionHash: 'hash-nurse-1',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-25T09:00:00Z',
    },
  },
];

test.describe('Shift-Left Application Simulator E2E Journeys (AGY-237)', () => {
  test.beforeEach(async ({ page, context }) => {
    // 1. Bypass authentication and set up mock profile session
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.addInitScript(() => {
      window.localStorage.setItem('E2E_MOCK_USER', 'true');
      window.localStorage.setItem('E2E_SKIP_ONBOARDING', 'true');
      window.localStorage.setItem('atlas_sidebar_collapsed', 'false');
    });

    // 2. Mock Core API endpoints to ensure deterministic execution
    await page.route('**/api/models', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          models: [
            { name: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash' },
            { name: 'gemini-3.7-flash', displayName: 'Gemini 3.7 Flash' },
          ],
          primaryModel: 'gemini-3.8-flash',
          fallbackModel: 'gemini-3.7-flash',
          provider: 'gemini',
          groundingModel: 'gemini-3.8-flash',
        }),
      });
    });

    await page.route('**/api/profile*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          name: 'Alex Rivera',
          email: 'alex.rivera@example.com',
          status: 'COMPLETE',
          headline: 'Staff Technical Program Manager & Infrastructure Leader',
          readinessScore: 92,
          searchBrief: {
            targetJobs: {
              exampleRoleTitles: [{ text: 'Staff Technical Program Manager', provenance: 'user' }],
              levelFloor: { value: 'staff', provenance: 'user' },
              exclusions: [],
            },
            targetCompanies: {
              ideal: [{ text: 'Headway', provenance: 'user' }],
              wouldLike: [{ text: 'Figma', provenance: 'user' }],
              exclusions: [],
            },
            location: {
              mustHave: [{ text: 'Remote', provenance: 'user' }],
              exclusions: [],
            },
            compensation: {
              expected: [{ text: '$200,000+', provenance: 'user' }],
              minimum: { value: '$190,000', provenance: 'user' },
            },
          },
        }),
      });
    });

    // Local mutable state for punchlist toggles
    let jobsState = JSON.parse(JSON.stringify(MOCK_JOBS));

    await page.route('**/api/jobs/*/punchlist', async (route) => {
      const request = route.request();
      const url = request.url();
      const matches = url.match(/\/api\/jobs\/([^/]+)\/punchlist/);
      const identityHash = matches ? matches[1] : '';
      const body = request.postDataJSON() || {};
      const { punchlistId, completed } = body;

      const job = jobsState.find((j: any) => j.identityHash === identityHash);
      if (job) {
        if (!job.simulationProgress) {
          job.simulationProgress = { completedPunchlistIds: [] };
        }
        let completedIds = [...job.simulationProgress.completedPunchlistIds];
        if (completed && !completedIds.includes(punchlistId)) {
          completedIds.push(punchlistId);
        } else if (!completed) {
          completedIds = completedIds.filter((id: string) => id !== punchlistId);
        }
        job.simulationProgress.completedPunchlistIds = completedIds;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          identityHash,
          simulationProgress: job?.simulationProgress || { completedPunchlistIds: [] },
          completedPunchlistIds: job?.simulationProgress?.completedPunchlistIds || [],
        }),
      });
    });

    await page.route('**/api/jobs/*/resimulate', async (route) => {
      const url = route.request().url();
      const matches = url.match(/\/api\/jobs\/([^/]+)\/resimulate/);
      const identityHash = matches ? matches[1] : '';

      // Controlled 800ms delay to exercise live in-flight stepper data-active state transitions
      await new Promise((resolve) => setTimeout(resolve, 800));

      const job = jobsState.find((j: any) => j.identityHash === identityHash);
      if (job) {
        job.simulation.simulatedAt = new Date().toISOString();
        job.simulationProgress = {
          completedPunchlistIds: [],
          updatedAt: new Date().toISOString(),
        };
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          identityHash,
          simulation: job?.simulation,
          simulationProgress: job?.simulationProgress,
        }),
      });
    });

    await page.route('**/api/jobs*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobs: jobsState,
          total: jobsState.length,
        }),
      });
    });

    await page.route('**/api/market-intel/briefing', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          signals: [],
          provenance: { lastSweepDate: new Date().toISOString(), evaluatedCount: 0, passedGateCount: 0 },
          isSparseProfile: false,
        }),
      });
    });

    await page.route('**/api/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          response:
            "I've pulled up your Headway Staff TPM simulation! Your distributed infrastructure and HIPAA background directly match the role. Let's work on tailoring your executive summary with the suggested EDI bridges.",
        }),
      });
    });
  });

  test('Journey 1: Kanban Board Scanning & Calibrated Verdict Filtering', async ({ page }) => {
    // 1. Load app and navigate to Jobs
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Click Jobs navigation tab if needed
    const jobsNav = page.locator('[role="button"][aria-label="Jobs"]');
    if (await jobsNav.isVisible()) {
      await jobsNav.click();
    }

    // 2. Verify Kanban board columns rendered
    await expect(page.locator('h2:has-text("Job Pipeline")')).toBeVisible();
    await expect(page.locator('span.font-bold:has-text("Inbox")')).toBeVisible();
    await expect(page.locator('span.font-bold:has-text("Saved")')).toBeVisible();
    await expect(page.locator('span.font-bold:has-text("Applied")')).toBeVisible();

    // 3. Verify Calibrated Cards & Azure Minimalist Styling
    const headwayCard = page.locator('[data-testid="kanban-card-headway-staff-tpm-101"]');
    await expect(headwayCard).toBeVisible();
    await expect(headwayCard.locator('[data-testid="verdict-pill"]')).toHaveText('Direct Match');
    await expect(headwayCard.locator('[data-testid="card-metadata-triad"]')).toContainText('Staff');
    await expect(headwayCard.locator('[data-testid="card-metadata-triad"]')).toContainText('Remote');

    const figmaCard = page.locator('[data-testid="kanban-card-figma-senior-infra-102"]');
    await expect(figmaCard).toBeVisible();
    await expect(figmaCard.locator('[data-testid="verdict-pill"]')).toHaveText('Adjacent');

    // 4. Test Calibrated Verdict Filters
    // Filter by Direct Match
    const directChip = page.locator('[data-testid="filter-chip-direct"]');
    await directChip.click();
    await expect(headwayCard).toBeVisible();
    await expect(figmaCard).not.toBeVisible();

    // Reset filter to All Roles
    await page.locator('[data-testid="filter-chip-all"]').click();
    await expect(headwayCard).toBeVisible();
    await expect(figmaCard).toBeVisible();

    // Filter by Mismatch
    const mismatchChip = page.locator('[data-testid="filter-chip-mismatch"]');
    await mismatchChip.click();
    const nurseCard = page.locator('[data-testid="kanban-card-healthco-icu-nurse-104"]');
    await expect(nurseCard).toBeVisible();
    await expect(nurseCard.locator('[data-testid="verdict-pill"]')).toHaveText('Mismatch');
    await expect(headwayCard).not.toBeVisible();
  });

  test('Journey 2: Instant-Open (<100ms) Application Simulator Drawer & Empathy Popover', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const jobsNav = page.locator('[role="button"][aria-label="Jobs"]');
    if (await jobsNav.isVisible()) {
      await jobsNav.click();
    }

    // Click Headway card to expand drawer
    const headwayCard = page.locator('[data-testid="kanban-card-headway-staff-tpm-101"]');
    await headwayCard.click();

    // Verify drawer appears immediately with zero loading spinners
    const drawer = page.locator('[data-testid="application-simulator-drawer"]');
    await expect(drawer).toBeVisible();

    // Verify 4-step progress stepper
    await expect(page.locator('[data-testid="stepper-step-1"]')).toContainText('1. Hygiene & Dealbreakers');
    await expect(page.locator('[data-testid="stepper-step-2"]')).toContainText('2. Role & Depth Scoring');
    await expect(page.locator('[data-testid="stepper-step-3"]')).toContainText('3. ATS Keyword Screen');
    await expect(page.locator('[data-testid="stepper-step-4"]')).toContainText('4. Tailoring Punchlist');

    // Verify Calibrated Verdict Badge and Substantive Score
    await expect(page.locator('[data-testid="drawer-verdict-pill"]')).toHaveText('Direct Match');
    await expect(page.locator('[data-testid="drawer-substantive-score"]')).toHaveText('100');

    // Click "Why this verdict?" empathy popover trigger
    const empathyBtn = page.locator('[data-testid="verdict-empathy-trigger"]');
    await empathyBtn.click();

    const empathyContent = page.locator('[data-testid="verdict-empathy-content"]');
    await expect(empathyContent).toBeVisible();
    await expect(empathyContent).toContainText('8+ years leading cross-functional infrastructure');

    // Close empathy popover
    await empathyBtn.click();
    await expect(empathyContent).not.toBeVisible();
  });

  test('Journey 3: ATS Keyword Vulnerability Diagnosis & Verbatim Truth Guardrail', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const jobsNav = page.locator('[role="button"][aria-label="Jobs"]');
    if (await jobsNav.isVisible()) {
      await jobsNav.click();
    }

    // Open Headway card
    await page.locator('[data-testid="kanban-card-headway-staff-tpm-101"]').click();

    const drawer = page.locator('[data-testid="application-simulator-drawer"]');
    await expect(drawer).toBeVisible();

    // Verify Step 3: ATS Keyword Screen Card
    await expect(drawer.locator('text=Stage 3: ATS Keyword Screen Reality Check')).toBeVisible();
    await expect(drawer.locator('text=Missing Screening Keywords in CV')).toBeVisible();
    await expect(drawer.locator('text=Payer EDI 835/837')).toBeVisible();

    // Verify Analogous Experience Bridge
    await expect(drawer.locator('text=Analogous Competency Bridges')).toBeVisible();
    await expect(drawer.locator('text=Regulated Financial Clearing')).toBeVisible();

    // Verify Mandatory Verbatim ATS Truth Guardrail Notice
    const guardrailNotice = drawer.locator('[data-testid="ats-truth-guardrail-notice"]');
    await expect(guardrailNotice).toBeVisible();
    await expect(guardrailNotice).toContainText(ATS_GUARDRAIL_TEXT);
  });

  test('Journey 4: Interactive Tailoring Punchlist & 1-Click Copy', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const jobsNav = page.locator('[role="button"][aria-label="Jobs"]');
    if (await jobsNav.isVisible()) {
      await jobsNav.click();
    }

    // Open Headway card
    await page.locator('[data-testid="kanban-card-headway-staff-tpm-101"]').click();

    const drawer = page.locator('[data-testid="application-simulator-drawer"]');
    await expect(drawer).toBeVisible();

    // Initial state: 1/2 marked done
    const progressBadge = drawer.locator('[data-testid="punchlist-progress-badge"]');
    await expect(progressBadge).toHaveText('1/2 marked done');

    // Toggle card 2 checkbox
    const checkbox2 = drawer.locator('[data-testid="punchlist-checkbox-hw-p2"]');
    await checkbox2.click();

    // Progress updates to 2/2 marked done
    await expect(progressBadge).toHaveText('2/2 marked done');

    // Verify punchlist persistence across browser reload (substantive E2E verification)
    await page.reload();
    await page.waitForLoadState('networkidle');
    const jobsNavAfterReload = page.locator('[role="button"][aria-label="Jobs"]');
    if (await jobsNavAfterReload.isVisible()) {
      await jobsNavAfterReload.click();
    }
    await page.locator('[data-testid="kanban-card-headway-staff-tpm-101"]').click();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('[data-testid="punchlist-progress-badge"]')).toHaveText('2/2 marked done');
    await expect(drawer.locator('[data-testid="punchlist-checkbox-hw-p2"]')).toBeChecked();

    // Test 1-click clipboard copy on punchlist item 1
    const copyBtn1 = drawer.locator('[data-testid="punchlist-copy-hw-p1"]');
    await copyBtn1.click();

    // Verify visual feedback on copy button
    await expect(copyBtn1.locator('svg.lucide-check')).toBeVisible();

    // Test tab switching to Application Tracker
    const trackerTab = drawer.locator('button:has-text("Application Tracker")');
    await trackerTab.click();

    await expect(drawer.locator('h4:has-text("Application Tasks")')).toBeVisible();
    await expect(drawer.locator('label:has-text("Target Compensation")')).toBeVisible();

    // Switch back to Simulation & Fit
    await drawer.locator('button:has-text("Simulation & Fit")').click();
    await expect(drawer.locator('[data-testid="punchlist-progress-badge"]')).toBeVisible();
  });

  test('Journey 5: On-Demand CV Re-simulation Animation & Atlas Chat Transition', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const jobsNav = page.locator('[role="button"][aria-label="Jobs"]');
    if (await jobsNav.isVisible()) {
      await jobsNav.click();
    }

    // Open Headway card
    await page.locator('[data-testid="kanban-card-headway-staff-tpm-101"]').click();

    const drawer = page.locator('[data-testid="application-simulator-drawer"]');
    await expect(drawer).toBeVisible();

    // Click "Re-simulate with updated CV"
    const resimulateBtn = drawer.locator('[data-testid="resimulate-cv-btn"]');
    await resimulateBtn.click();

    // Live stepper animation pulses through steps with data-resimulating and data-active transitions
    const stepper = page.locator('[data-testid="resimulate-stepper"]');
    await expect(stepper).toHaveAttribute('data-resimulating', 'true');
    await expect(page.locator('[data-testid="stepper-step-1"]')).toHaveAttribute('data-active', 'true');

    // Punchlist progress resets to 0/2 after re-simulation completes
    const progressBadge = drawer.locator('[data-testid="punchlist-progress-badge"]');
    await expect(progressBadge).toHaveText('0/2 marked done', { timeout: 10000 });
    await expect(stepper).toHaveAttribute('data-resimulating', 'false');
    await expect(page.locator('[data-testid="stepper-step-1"]')).toHaveAttribute('data-active', 'false');

    // Click "Discuss with Atlas in Chat" CTA
    const discussBtn = drawer.locator('[data-testid="discuss-with-atlas-btn"]');
    await discussBtn.click();

    // Drawer closes and transitions to chat
    await expect(drawer).not.toBeVisible();

    // Verify Active Job Context in Chat interface
    const handoffCard = page.locator('[data-testid="context-handoff-card"]');
    await expect(handoffCard).toBeVisible();
    await expect(handoffCard.locator('[data-testid="chat-verdict-pill"]')).toHaveText('Direct Match');
    await expect(handoffCard).toContainText('Staff Technical Program Manager');
    await expect(handoffCard).toContainText('Headway');
    await expect(handoffCard).toContainText('Put on your board because your distributed infrastructure');
  });
});
