import { TrackedJobApplication, ApplicationSimulation } from '../types/jobs';

export const ATS_TRUTH_GUARDRAIL_GUIDANCE =
  'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.';

export const MOCK_TRACKED_JOBS: TrackedJobApplication[] = [
  {
    identityHash: 'headway-staff-tpm-101',
    candidateId: 'test-candidate-uid',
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
    scoringDetails: {
      compositeScore: 94,
      rawSumScore: 94,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 19,
          weightUsed: 20,
          rationale: 'Perfect alignment with senior engineering leadership and healthcare/fintech program execution.',
          evidenceFieldRefs: ['experience.roles', 'searchBrief.targetTitles'],
        },
        technicalCompetencies: {
          score: 20,
          weightUsed: 20,
          rationale: 'Matches distributed systems, event-driven pipelines, and HIPAA/SOC2 compliance experience.',
          evidenceFieldRefs: ['skills', 'searchBrief.technicalSkills'],
        },
        locationArrangement: {
          score: 19,
          weightUsed: 20,
          rationale: 'Fully remote US position, matching candidate preference.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 18,
          weightUsed: 20,
          rationale: '$210k-$250k base meets candidate target range ($200k+).',
          evidenceFieldRefs: ['searchBrief.compensation'],
        },
        culturalFit: {
          score: 18,
          weightUsed: 20,
          rationale: 'Mission-driven healthtech with autonomous execution values.',
          evidenceFieldRefs: ['searchBrief.culturePillars'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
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
        guidance: ATS_TRUTH_GUARDRAIL_GUIDANCE,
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
      cvVersionHash: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: ['hw-p1'],
      updatedAt: '2026-08-25T09:00:00Z',
    },
    presentationStatus: 'PRESENTED',
    stage: 'saved',
    targetSalary: '$235,000',
    userNotes:
      'Reached out to former colleague Sarah on the Headway infra team for referral intro. Tailoring resume to highlight data platform governance.',
    checklist: [
      { id: 'c1', task: 'Review job requirements against clinical data experience', completed: true },
      { id: 'c2', task: 'Generate tailored resume with Atlas', completed: true },
      { id: 'c3', task: 'Submit application via referral link', completed: false },
    ],
    contactName: 'Sarah Jenkins',
    contactRole: 'Sr. Director of Engineering',
    backgroundFit: {
      strengths: [
        '8+ years leading cross-functional TPM initiatives across engineering and product',
        'Direct experience with HIPAA and SOC2 compliance programs in healthcare and fintech',
        'Proven track record with distributed event-driven pipelines and clinical data platforms',
      ],
      gaps: [
        'No direct prior experience with Headway proprietary insurance billing APIs (easily onboarded)',
      ],
    },
  },
  {
    identityHash: 'figma-tpm-infra-102',
    candidateId: 'test-candidate-uid',
    title: 'Technical Program Manager, Core Infra',
    normalizedTitle: 'Technical Program Manager, Core Infrastructure',
    company: 'Figma',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      isRemote: false,
      arrangement: 'hybrid',
    },
    level: 'senior',
    applicationUrl: 'https://jobs.lever.co/figma/654321',
    canonicalUrl: 'https://www.figma.com/careers/core-infra-tpm',
    reqId: 'FIG-8821',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'lever',
      sourcePlatform: 'Lever API',
    },
    publishedAt: '2026-08-20T10:00:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText:
      'Figma is looking for a Senior Technical Program Manager to scale our multiplayer engine and multi-region database replication infrastructure. You will partner with principal engineers and infrastructure leads.',
    publishedSalary: {
      raw: '$195,000 - $235,000 + Equity',
      min: 195000,
      max: 235000,
      currency: 'USD',
      period: 'year',
    },
    scoringDetails: {
      compositeScore: 89,
      rawSumScore: 89,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 18,
          weightUsed: 20,
          rationale: 'Direct alignment with large-scale distributed real-time systems programs.',
          evidenceFieldRefs: ['experience.roles'],
        },
        technicalCompetencies: {
          score: 19,
          weightUsed: 20,
          rationale: 'Deep real-time and WebAssembly/Rust backend infra requirements match background.',
          evidenceFieldRefs: ['skills'],
        },
        locationArrangement: {
          score: 16,
          weightUsed: 20,
          rationale: 'Hybrid (2 days/week in SF office), acceptable per candidate brief.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 18,
          weightUsed: 20,
          rationale: 'Top of band touches $235k plus strong equity upside.',
          evidenceFieldRefs: ['searchBrief.compensation'],
        },
        culturalFit: {
          score: 18,
          weightUsed: 20,
          rationale: 'High craft and collaborative tool-building environment.',
          evidenceFieldRefs: ['searchBrief.culturePillars'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
    simulation: {
      jobId: 'figma-tpm-infra-102',
      verdict: 'direct_match',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 88,
      functionalDepthLevel: 3,
      verdictRationale:
        'Direct match on multi-region replication and low-latency distributed infrastructure program leadership.',
      boardPlacementReason:
        'Put on your board because your multi-region failover and real-time systems track record align directly with Figma Core Infra.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 50,
        functionalDepthPoints: 38,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: false,
        missingKeywords: ['CRDT'],
        analogousBridges: ['Stateful WebSocket Sync -> Multiplayer CRDT State Engine'],
        guidance: ATS_TRUTH_GUARDRAIL_GUIDANCE,
      },
      tailoringPunchlist: [
        {
          id: 'fig-p1',
          stepNumber: 1,
          title: 'Highlight Multi-Region Database Failover Drills',
          description: 'Detail active-active database replication milestones and RPO/RTO metrics.',
          suggestedContent:
            'Directed multi-region database replication and automated failover across 3 cloud regions, cutting recovery time below 30 seconds.',
        },
        {
          id: 'fig-p2',
          stepNumber: 2,
          title: 'Name Stateful Sync & Low-Latency Telemetry Keywords',
          description: 'Surface exact real-time state synchronization terminology on relevant bullets.',
        },
      ],
      cvVersionHash: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-25T08:00:00Z',
    },
    presentationStatus: 'APPLIED',
    stage: 'interviewing',
    appliedDate: '2026-08-21',
    userNotes: 'Recruiter screen went great. Technical Program Design loop scheduled for Friday at 11 AM PT.',
    interviews: [
      { id: 'i1', name: 'Recruiter Screen', date: '2026-08-23', status: 'completed', notes: 'Discussed scale and compensation.' },
      { id: 'i2', name: 'Technical Program Design', date: '2026-08-29', status: 'scheduled', notes: 'Focus on multi-region failover TPM case study.' },
      { id: 'i3', name: 'Hiring Manager Deep Dive', date: '2026-09-03', status: 'pending' },
    ],
    checklist: [
      { id: 'fc1', task: 'Review Figma multiplayer architecture blog posts', completed: true },
      { id: 'fc2', task: 'Practice STAR stories for high-stakes outages', completed: false },
    ],
    contactName: 'Marcus Vance',
    contactRole: 'Technical Recruiter',
  },
  {
    identityHash: 'roblox-principal-tpm-103',
    candidateId: 'test-candidate-uid',
    title: 'Principal Technical Program Manager',
    normalizedTitle: 'Principal Technical Program Manager',
    company: 'Roblox',
    location: {
      city: 'San Mateo',
      state: 'CA',
      country: 'USA',
      isRemote: false,
      arrangement: 'onsite',
    },
    level: 'principal',
    applicationUrl: 'https://jobs.ashbyhq.com/roblox/776655',
    canonicalUrl: 'https://careers.roblox.com/jobs/principal-tpm',
    reqId: 'RBLX-9941',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'ashby',
      sourcePlatform: 'Ashby API',
    },
    publishedAt: '2026-08-18T16:00:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText:
      'Roblox is seeking a Principal TPM to own ecosystem reliability and creator platform scaling. You will coordinate company-wide technical strategy for edge compute and global traffic management.',
    publishedSalary: {
      raw: '$245,000 - $315,000 + Equity',
      min: 245000,
      max: 315000,
      currency: 'USD',
      period: 'year',
    },
    scoringDetails: {
      compositeScore: 91,
      rawSumScore: 91,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 19,
          weightUsed: 20,
          rationale: 'Principal-level scope aligns with cross-org architecture leadership.',
          evidenceFieldRefs: ['experience.roles'],
        },
        technicalCompetencies: {
          score: 19,
          weightUsed: 20,
          rationale: 'Large edge compute and creator economy systems.',
          evidenceFieldRefs: ['skills'],
        },
        locationArrangement: {
          score: 15,
          weightUsed: 20,
          rationale: 'San Mateo campus 3-4 days/week. Slightly outside top preference but within commutable distance.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 20,
          weightUsed: 20,
          rationale: 'Extremely competitive base ($245k-$315k) and RSU grant.',
          evidenceFieldRefs: ['searchBrief.compensation'],
        },
        culturalFit: {
          score: 18,
          weightUsed: 20,
          rationale: 'Values systems thinking, velocity, and self-directed leadership.',
          evidenceFieldRefs: ['searchBrief.culturePillars'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
    simulation: {
      jobId: 'roblox-principal-tpm-103',
      verdict: 'adjacent_match',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 73,
      functionalDepthLevel: 3,
      verdictRationale:
        'Defensible adjacent hire: cloud edge traffic management transfers cleanly to gaming creator infrastructure.',
      boardPlacementReason:
        'Put on your board because your global traffic routing and edge compute programs transfer directly to Roblox creator infrastructure.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 35,
        functionalDepthPoints: 38,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: true,
        missingKeywords: ['Game Server Orchestration', 'Anycast Edge POP'],
        analogousBridges: ['Global Cloud API Gateway Routing -> Anycast Game Server Traffic Management'],
        guidance: ATS_TRUTH_GUARDRAIL_GUIDANCE,
      },
      tailoringPunchlist: [
        {
          id: 'rblx-p1',
          stepNumber: 1,
          title: 'Reframe Global API Gateway Scaling as Edge Compute Traffic Management',
          description: 'Emphasize edge POP latency targets and concurrent session scaling.',
          suggestedContent:
            'Owned global edge routing and capacity planning across 25+ POPs, sustaining 99.99% availability under peak traffic spikes.',
        },
        {
          id: 'rblx-p2',
          stepNumber: 2,
          title: 'Highlight Developer Ecosystem & Creator Tooling Adoption',
          description: 'Connect internal platform SDK rollouts to external creator platform reliability.',
        },
      ],
      cvVersionHash: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-25T08:00:00Z',
    },
    presentationStatus: 'APPLIED',
    stage: 'applied',
    appliedDate: '2026-08-22',
    userNotes: 'Application submitted through direct portal with tailored resume highlighting 100M+ DAU scale programs.',
    checklist: [
      { id: 'rc1', task: 'Follow up on LinkedIn with Engineering VP', completed: false },
      { id: 'rc2', task: 'Track status via candidate dashboard', completed: true },
    ],
  },
  {
    identityHash: 'stripe-lead-infra-tpm-104',
    candidateId: 'test-candidate-uid',
    title: 'Lead Infrastructure Program Manager',
    normalizedTitle: 'Lead Infrastructure Program Manager',
    company: 'Stripe',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'lead',
    applicationUrl: 'https://boards.greenhouse.io/stripe/jobs/443322',
    canonicalUrl: 'https://stripe.com/jobs/listings/lead-infra-tpm',
    reqId: 'ST-99120',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
      sourcePlatform: 'Greenhouse API',
    },
    publishedAt: '2026-08-10T12:00:00Z',
    retrievedAt: '2026-08-25T08:00:00Z',
    verifiedAt: '2026-08-25T08:00:00Z',
    descriptionText:
      'Stripe powers internet commerce. As a Lead Infrastructure Program Manager, you will drive zero-downtime reliability programs and global clearing network expansions.',
    publishedSalary: {
      raw: '$225,000 - $275,000 + Equity',
      min: 225000,
      max: 275000,
      currency: 'USD',
      period: 'year',
    },
    scoringDetails: {
      compositeScore: 93,
      rawSumScore: 93,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 19,
          weightUsed: 20,
          rationale: 'Mission-critical infrastructure governance matches payments experience.',
          evidenceFieldRefs: ['experience.roles'],
        },
        technicalCompetencies: {
          score: 20,
          weightUsed: 20,
          rationale: 'Five-nines availability, automated chaos engineering, and distributed ledgers.',
          evidenceFieldRefs: ['skills'],
        },
        locationArrangement: {
          score: 20,
          weightUsed: 20,
          rationale: 'US Remote option with flexible hub access.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 18,
          weightUsed: 20,
          rationale: 'High base and top tier liquid stock grants.',
          evidenceFieldRefs: ['searchBrief.compensation'],
        },
        culturalFit: {
          score: 16,
          weightUsed: 20,
          rationale: 'Intense written culture and high rigor.',
          evidenceFieldRefs: ['searchBrief.culturePillars'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
    simulation: {
      jobId: 'stripe-lead-infra-tpm-104',
      verdict: 'direct_match',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 100,
      functionalDepthLevel: 4,
      verdictRationale:
        'Exceptional direct match on five-nines payment clearing reliability and chaos engineering governance.',
      boardPlacementReason:
        'Put on your board because your five-nines payment ledger and reliability governance background is an exact match for Stripe.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 50,
        functionalDepthPoints: 50,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: false,
        missingKeywords: [],
        analogousBridges: [],
        guidance: ATS_TRUTH_GUARDRAIL_GUIDANCE,
      },
      tailoringPunchlist: [
        {
          id: 'st-p1',
          stepNumber: 1,
          title: 'Quantify Five-Nines Uptime & Chaos Engineering Cadence',
          description: 'Lead with automated fault-injection coverage across payment ledger services.',
          suggestedContent:
            'Established automated chaos engineering game days across 18 tier-0 ledger services, sustaining 99.999% settlement uptime.',
        },
        {
          id: 'st-p2',
          stepNumber: 2,
          title: 'Highlight Written RFC Governance at Org Scale',
          description: 'Emphasize architecture RFC review cadences and cross-team dependency resolution.',
        },
      ],
      cvVersionHash: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123',
      simulatedAt: '2026-08-25T08:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: ['st-p1', 'st-p2'],
      updatedAt: '2026-08-25T10:00:00Z',
    },
    presentationStatus: 'APPLIED',
    stage: 'offer',
    appliedDate: '2026-07-28',
    targetSalary: '$260,000',
    userNotes: 'Verbal offer extended on Tuesday! Finalizing equity acceleration clause and sign-on bonus negotiation with recruiter.',
    interviews: [
      { id: 'si1', name: 'Recruiter Chat', date: '2026-08-01', status: 'completed' },
      { id: 'si2', name: 'Technical Depth', date: '2026-08-07', status: 'completed' },
      { id: 'si3', name: 'System Architecture Loop (4 rounds)', date: '2026-08-14', status: 'completed' },
      { id: 'si4', name: 'Executive & Culture Round', date: '2026-08-19', status: 'completed' },
    ],
    checklist: [
      { id: 'sc1', task: 'Review formal offer letter PDF', completed: true },
      { id: 'sc2', task: 'Consult with Atlas on equity negotiation leverage', completed: false },
    ],
    contactName: 'Elena Rostova',
    contactRole: 'Director of Talent Acquisition',
  },
  {
    identityHash: 'anthropic-systems-lead-105',
    candidateId: 'test-candidate-uid',
    title: 'Technical Program Lead, Frontier AI Systems',
    normalizedTitle: 'Technical Program Lead, Frontier AI Systems',
    company: 'Anthropic',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      isRemote: false,
      arrangement: 'hybrid',
    },
    level: 'staff',
    applicationUrl: 'https://jobs.lever.co/anthropic/881122',
    canonicalUrl: 'https://anthropic.com/careers/frontier-systems-tpm',
    reqId: 'ANTH-042',
    source: {
      type: 'SEARCH_GROUNDED',
      sourcePlatform: 'Google Grounded Search',
    },
    publishedAt: '2026-08-26T11:00:00Z',
    retrievedAt: '2026-08-27T06:00:00Z',
    verifiedAt: '2026-08-27T06:00:00Z',
    descriptionText:
      'Anthropic is seeking an experienced Technical Program Lead to manage supercluster compute provisioning, safety evaluation deployments, and next-generation foundation model release gates.',
    publishedSalary: {
      raw: '$280,000 - $360,000 + Equity',
      min: 280000,
      max: 360000,
      currency: 'USD',
      period: 'year',
    },
    scoringDetails: {
      compositeScore: 96,
      rawSumScore: 96,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 20,
          weightUsed: 20,
          rationale: 'Exceptional fit for high-stakes technical program management and autonomous agent safety.',
          evidenceFieldRefs: ['experience.roles', 'searchBrief.targetTitles'],
        },
        technicalCompetencies: {
          score: 20,
          weightUsed: 20,
          rationale: 'GPU cluster scheduling, LLM post-training pipelines, and release governance.',
          evidenceFieldRefs: ['skills'],
        },
        locationArrangement: {
          score: 17,
          weightUsed: 20,
          rationale: 'SF office presence 2 days/week, matching location flexibility.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 20,
          weightUsed: 20,
          rationale: 'Top of market compensation band ($280k-$360k) exceeds targets.',
          evidenceFieldRefs: ['searchBrief.compensation'],
        },
        culturalFit: {
          score: 19,
          weightUsed: 20,
          rationale: 'AI safety-first mission and high-agency engineering culture.',
          evidenceFieldRefs: ['searchBrief.culturePillars'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
    simulation: {
      jobId: 'anthropic-systems-lead-105',
      verdict: 'direct_match',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 100,
      functionalDepthLevel: 4,
      verdictRationale:
        'Exceptional direct match: GPU supercluster provisioning and release gate governance directly align with Frontier AI Systems.',
      boardPlacementReason:
        'Put on your board because your GPU cluster scheduling and release governance experience directly match this Frontier AI Systems lead role.',
      dimensionalBreakdown: {
        roleAlignmentPoints: 50,
        functionalDepthPoints: 50,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: false,
        missingKeywords: ['RLHF Release Gate'],
        analogousBridges: ['Model Safety Evaluation Checkpoints -> RLHF Release Gate Governance'],
        guidance: ATS_TRUTH_GUARDRAIL_GUIDANCE,
      },
      tailoringPunchlist: [
        {
          id: 'anth-p1',
          stepNumber: 1,
          title: 'Elevate Supercluster Compute Provisioning Metrics',
          description: 'Place GPU cluster bring-up timelines and utilization wins in the top bullet.',
          suggestedContent:
            'Orchestrated 16,000-GPU training cluster provisioning and safety evaluation release gates across research and infrastructure teams.',
        },
        {
          id: 'anth-p2',
          stepNumber: 2,
          title: 'Explicitly Name Post-Training & Safety Release Checkpoints',
          description: 'Include exact safety evaluation gate terminology where supported by your launch history.',
        },
      ],
      cvVersionHash: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123',
      simulatedAt: '2026-08-27T06:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-27T06:00:00Z',
    },
    presentationStatus: 'PENDING_PRESENTATION',
    stage: 'inbox',
    userNotes: 'Freshly discovered by Artemis this morning! 96% match. Highest scoring role in 30 days.',
    checklist: [
      { id: 'ac1', task: 'Review Artemis scoring rationale', completed: true },
      { id: 'ac2', task: 'Discuss role fit with Atlas', completed: false },
    ],
  },
  {
    identityHash: 'sentry-staff-tpm-106',
    candidateId: 'test-candidate-uid',
    title: 'Staff Technical Program Manager, DevEx',
    normalizedTitle: 'Staff Technical Program Manager, Developer Experience',
    company: 'Sentry',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'staff',
    applicationUrl: 'https://boards.greenhouse.io/sentry/jobs/332211',
    canonicalUrl: 'https://sentry.io/careers/staff-tpm-devex',
    reqId: 'SNT-771',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
      sourcePlatform: 'Greenhouse API',
    },
    publishedAt: '2026-08-25T09:15:00Z',
    retrievedAt: '2026-08-27T06:00:00Z',
    verifiedAt: '2026-08-27T06:00:00Z',
    descriptionText:
      'Sentry is looking for a Staff TPM to streamline CI/CD speed, internal developer productivity, and SDK release orchestration across 30+ language ecosystems.',
    publishedSalary: {
      raw: '$190,000 - $230,000 + Equity',
      min: 190000,
      max: 230000,
      currency: 'USD',
      period: 'year',
    },
    scoringDetails: {
      compositeScore: 88,
      rawSumScore: 88,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: {
          score: 18,
          weightUsed: 20,
          rationale: 'Strong developer tooling and CI/CD workflow program management fit.',
          evidenceFieldRefs: ['experience.roles'],
        },
        technicalCompetencies: {
          score: 18,
          weightUsed: 20,
          rationale: 'Open source ecosystem and telemetry monitoring.',
          evidenceFieldRefs: ['skills'],
        },
        locationArrangement: {
          score: 19,
          weightUsed: 20,
          rationale: 'Remote US with optional SF hub.',
          evidenceFieldRefs: ['searchBrief.locations'],
        },
        compensationFit: {
          score: 16,
          weightUsed: 20,
          rationale: 'Solid base but slightly lower ceiling compared to frontier labs.',
          evidenceFieldRefs: ['searchBrief.compensation'],
        },
        culturalFit: {
          score: 17,
          weightUsed: 20,
          rationale: 'Open-source ethos, developer-centric pragmatism.',
          evidenceFieldRefs: ['searchBrief.culturePillars'],
        },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
    },
    simulation: {
      jobId: 'sentry-staff-tpm-106',
      verdict: 'stretch',
      evaluationMode: 'full_jev',
      needsResimulation: false,
      substantiveScore: 58,
      functionalDepthLevel: 3,
      verdictRationale:
        'Moderate stretch: strong core infrastructure TPM depth, but multi-language open-source SDK release management is under-emphasized on current CV.',
      boardPlacementReason:
        'Put on your board because your profile fits, but your current CV does not make a strong case for this role',
      dimensionalBreakdown: {
        roleAlignmentPoints: 20,
        functionalDepthPoints: 38,
        locationStatus: 'pass',
        compensationStatus: 'pass',
      },
      atsScreenDiagnosis: {
        isVulnerable: true,
        missingKeywords: ['Multi-Language SDK Release', 'Developer Productivity (DORA)'],
        analogousBridges: ['Internal Platform CI/CD Standardization -> Multi-Language SDK Release Orchestration'],
        guidance: ATS_TRUTH_GUARDRAIL_GUIDANCE,
      },
      tailoringPunchlist: [
        {
          id: 'snt-p1',
          stepNumber: 1,
          title: 'Reframe CI/CD Standardization Around Developer Velocity & DORA Metrics',
          description: 'Highlight build-time reductions and release train automation from prior platform work.',
          suggestedContent:
            'Led developer experience and CI/CD release automation across 12 engineering teams, reducing median build-to-deploy lead time by 42%.',
        },
        {
          id: 'snt-p2',
          stepNumber: 2,
          title: 'Surface Client Library & API Versioning Governance',
          description: 'Call out cross-language API contract governance and backward-compatibility release gates.',
        },
      ],
      cvVersionHash: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123',
      simulatedAt: '2026-08-27T06:00:00Z',
      simulationVersion: '1.0.0',
    },
    simulationProgress: {
      completedPunchlistIds: [],
      updatedAt: '2026-08-27T06:00:00Z',
    },
    presentationStatus: 'PENDING_PRESENTATION',
    stage: 'inbox',
    userNotes: 'Artemis match from today. Good fallback role with high work-life balance.',
    checklist: [
      { id: 'sn1', task: 'Review SDK release engineering requirements', completed: false },
    ],
  },
];

export function createMockTrackedJob(
  overrides: Partial<TrackedJobApplication> = {},
): TrackedJobApplication {
  const base = MOCK_TRACKED_JOBS[0];
  const identityHash =
    overrides.identityHash ||
    `mock-job-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const baseSimulation = base.simulation!;
  const mergedSimulation: ApplicationSimulation = overrides.simulation
    ? {
        ...baseSimulation,
        ...overrides.simulation,
        jobId: overrides.simulation.jobId || identityHash,
      }
    : {
        ...baseSimulation,
        jobId: identityHash,
      };

  return {
    ...base,
    identityHash,
    ...overrides,
    location: {
      ...base.location,
      ...(overrides.location || {}),
    },
    scoringDetails: base.scoringDetails
      ? {
          ...base.scoringDetails,
          ...(overrides.scoringDetails || {}),
          dimensions: {
            ...base.scoringDetails.dimensions,
            ...(overrides.scoringDetails?.dimensions || {}),
          },
        }
      : overrides.scoringDetails,
    simulation: mergedSimulation,
    simulationProgress: overrides.simulationProgress ??
      base.simulationProgress ?? {
        completedPunchlistIds: [],
        updatedAt: new Date().toISOString(),
      },
  };
}

export const MOCK_JOB_CONTEXT_PAYLOAD = {
  identityHash: 'headway-staff-tpm-101',
  title: 'Staff Technical Program Manager',
  company: 'Headway',
  location: 'New York, NY (Remote)',
  salaryBand: '$210,000 - $250,000 + Equity',
  compositeScore: 94,
  keyRequirements: [
    'Cross-functional architecture across clinical platform',
    'HIPAA/SOC2 compliance experience',
    'Distributed systems & event-driven pipelines',
  ],
  keyRationales: [
    'Perfect alignment with senior engineering leadership and healthcare/fintech program execution.',
    'Matches distributed systems and HIPAA/SOC2 compliance experience.',
  ],
  backgroundFit: {
    strengths: [
      'Extensive distributed systems infrastructure leadership',
      'Clinical data platform experience matching Headway roadmap',
    ],
    gaps: ['Explicit Go microservices depth not highlighted in resume'],
  },
  descriptionSnippet:
    'Headway is building a new mental healthcare system that everyone can access. Seeking Staff TPM.',
  simulation: MOCK_TRACKED_JOBS[0].simulation,
};
