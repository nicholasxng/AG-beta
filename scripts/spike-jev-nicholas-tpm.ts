import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { evaluateListingCandidatesBatched } from '../src/server/agents/job-finder/scoringEngine';
import { CandidateContextSnapshot, ListingCandidate } from '../src/server/agents/job-finder/types';
import { SearchBrief } from '../src/shared/types';

interface JevResponse {
  model: string;
  answers: {
    ats_keyword_vulnerability?: {
      type: 'noul';
      noul: number;
    };
    hiring_manager_defensibility?: {
      type: 'choice';
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    };
    transferable_competency_depth?: {
      type: 'score';
      score: number;
      confidence: number;
      legend: Record<string, string>;
      probabilities: Record<string, number>;
    };
    bridgeable_gap_type?: {
      type: 'choice';
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    };
  };
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

const NICHOLAS_RESUME_PROSE = `
Candidate Profile: Nicholas Ng
Email: nicholas@nicholasng.me | Location: San Francisco Bay Area | Target: Senior / Staff / Lead Technical Program Manager (TPM)
NOTE ON CANDIDATE TRAJECTORY: Candidate is seeking a dedicated Staff / Lead / Senior TPM role. Do NOT index on the recent stealth startup founder project (it was an interim exploratory project). Evaluate candidate primarily on their proven enterprise and scale TPM track record at Apple, King Games, Rally Health, Box, and Machine Zone.

EXPERIENCE:
1. Senior Program Manager | Apple | Cupertino, CA | Sep 2022 – May 2024
   - Master Data Management – Worldwide Sales
   - Reduced sales motion cycles by 15% via standardized data flows and data governance.
   - Reduced backlog by 33% and increased delivery velocity by 25% by centralizing feature intakes and leading Scrum of Scrums across 10+ engineering units.

2. Staff Technical Program Manager | King Games | Foster City, CA | Sep 2021 – Aug 2022
   - Candy Crush Loyalty Program: Launched 0-to-1 cross-platform loyalty platform across mobile, web, and tablet. Increased retention by 10%.
   - Doubled release frequency (100% improvement) through Agile reform, PI planning, and sprint-based release strategy.

3. Lead Technical Program Manager | Rally Health | San Francisco, CA | Jan 2019 – Sep 2021
   - Medicare Fitness Program: Generated $215M first-year revenue by directing GTM launch of UHC's largest fitness platform, managing 15+ engineering teams.
   - DevOps Enablement: Saved $1M and reduced engineering backlog by 15% across 100+ developer activities. Transitioned teams to Kubernetes, Helm charts, and GitHub Actions CI/CD pipelines, slashing deployment cycle times from 2 weeks to 1.5 days.
   - PMO Leadership: Led 6-member TPM team driving Scaled Agile, SDLC, Jira/Confluence, and CI/CD governance for 1,000+ engineers.

4. Senior Technical Program Manager | Box | Redwood City, CA | Apr 2018 – Dec 2018
   - Hardware Engineering Program: Unified hardware asset lifecycle across 50+ services, raising resource utilization by 20%.
   - Saved $2M and doubled storage performance by deploying a 3x dense, 2x performant storage solution (reduced TCO by 25%).
   - Tripled hardware evaluation throughput with specialized implementation partners.

5. Senior Technical Program Manager | Machine Zone | Palo Alto, CA | Jun 2016 – Mar 2018
   - Application Resilience: Raised production availability from 97% to 99% ($750K/mo savings). Led failure injection testing, refactored 15 services and 40 data stores for fault tolerance, and built automated monitoring/recovery.
   - Data Analytics Pod: Deployed 160-cabinet hardware infrastructure with database, streaming, and analytics solutions, increasing data capacity by 15% and analysis speed by 20%.

SKILLS & CERTIFICATIONS:
- Technical Program Management, Scaled Agile (PMP, CSM expired)
- Cloud Infrastructure (AWS, Kubernetes, Helm, Docker, CI/CD, GitHub Actions)
- Hardware, Datacenter & Storage Systems (160-cabinet pods, dense storage architectures)
- Distributed Systems Resilience, High Availability, Failure Injection Testing
- Master Data Management, Enterprise Governance, Cross-Functional Leadership across 10-15+ teams
EDUCATION:
- University of California, Berkeley | B.A. Economics
`;

const CANDIDATE_CONTEXT: CandidateContextSnapshot = {
  candidateId: 'nicholas-ng',
  snapshotTimestamp: new Date().toISOString(),
  statusFlags: { searchBrief: 'present', memories: 'present', resume: 'present' },
  careerMemories: [
    {
      id: 'mem-1',
      memory: 'Proven track record as Senior/Staff/Lead Technical Program Manager across Apple, King Games, Rally Health, Box, and Machine Zone.',
      category: 'technical',
      sentiment: 'positive',
    },
    {
      id: 'mem-2',
      memory: 'Expert in infrastructure delivery, distributed systems application resilience (97% to 99% availability at Machine Zone), and hardware/storage systems ($2M saved at Box).',
      category: 'technical',
      sentiment: 'positive',
    },
    {
      id: 'mem-3',
      memory: 'Led DevOps and Kubernetes transformation at Rally Health, slashing deployment times from 2 weeks to 1.5 days across 15+ teams.',
      category: 'technical',
      sentiment: 'positive',
    },
    {
      id: 'mem-4',
      memory: 'Candidate is seeking another Staff / Lead / Senior TPM role. Do NOT index on the recent startup founder project.',
      category: 'culture',
      sentiment: 'positive',
    },
  ],
  resume: {
    role: 'Staff Technical Program Manager',
    company: 'Apple / King / Rally Health / Box / Machine Zone',
    period: '2016 - Present',
    bullets: [
      'Led 10-15+ engineering teams in delivering large-scale distributed systems, master data management, and cloud platform infrastructure.',
      'Slashing deployment cycle times from 2 weeks to 1.5 days using Kubernetes, Helm, and GitHub Actions.',
      'Saved $2M at Box re-architecting hardware storage and $750K/mo at Machine Zone driving application resilience from 97% to 99%.',
    ],
  },
  searchBrief: {
    schemaVersion: 2,
    targetJobs: {
      exampleRoleTitles: [
        { text: 'Staff Technical Program Manager' },
        { text: 'Lead Technical Program Manager' },
        { text: 'Senior Technical Program Manager' },
      ],
      levelFloor: { value: 'Staff' },
      exclusions: [{ text: 'Sales' }, { text: 'Recruiter' }, { text: 'Account Executive' }],
    },
    skillsAndTools: {
      wantsToWorkWith: [
        { text: 'Technical Program Management' },
        { text: 'Cloud Infrastructure' },
        { text: 'Kubernetes' },
        { text: 'Distributed Systems' },
        { text: 'Hardware & Storage' },
        { text: 'DevOps' },
      ],
      exclusions: [{ text: 'Outbound Sales' }],
    },
    location: {
      mustHave: [{ text: 'San Francisco Bay Area' }, { text: 'Remote' }],
      wouldLike: [],
      exclusions: [],
    },
    compensation: {
      minimum: { value: '$190,000' },
      expected: [{ text: '$230,000' }],
    },
    targetSectors: { ideal: [], openTo: [], exclusions: [] },
    targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
    fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
  } as unknown as SearchBrief,
};

const TPM_QUESTIONS = {
  ats_keyword_vulnerability: {
    type: 'noul',
    instructions:
      'Will standard keyword ATS filters likely reject or downrank this candidate due to missing exact keywords or specialized domain terms mentioned in the job posting?',
  },
  hiring_manager_defensibility: {
    type: 'choice',
    instructions:
      'Evaluate the candidate fit for this specific job posting. How defensible is hiring this candidate for THIS specific role?',
    criteria: {
      exceptional_direct_hire:
        'Direct match: The candidate background directly satisfies the functional responsibilities, seniority level, and technical domain of this specific role',
      defensible_adjacent_hire:
        'Defensible adjacent hire: The candidate brings proven systems delivery and engineering execution depth, but requires an adjacent domain pivot (e.g. AI platform, specialized storage, security)',
      moderate_stretch_hire:
        'Moderate stretch: The candidate has general capabilities but possesses significant seniority or functional gaps for this role',
      indefensible_mismatch:
        'Indefensible mismatch: The candidate background fundamentally does not match the functional discipline or profession of this role (e.g. sales, marketing, recruiting, non-technical)',
    },
  },
  transferable_competency_depth: {
    type: 'score',
    instructions:
      'Assess the candidate depth of transferable technical program management, distributed systems infrastructure delivery, cross-functional engineering leadership, and operational scale.',
    criteria: [
      'Level 0: No technical program management or engineering delivery experience',
      'Level 1: Basic project coordination or scrum master experience; lacks deep technical systems or architecture fluency',
      'Level 2: Mid-level TPM; manages sprints and Jira boards for feature teams with moderate technical dependency management',
      'Level 3: Senior/Staff TPM; proven track record driving complex cross-functional infrastructure, resilience, or platform programs across 10+ teams',
      'Level 4: Principal-grade TPM executive; mastery of organizational governance, large-scale systems reliability, cloud/hardware infrastructure, and executive stakeholder alignment',
    ],
  },
  bridgeable_gap_type: {
    type: 'choice',
    instructions:
      'What is the primary nature of the gap between the candidate background and the job requirements?',
    criteria: {
      syntax_or_tooling_only:
        'Program management methodologies and technical rigor directly align; gap is purely specific internal tools or vendor platforms',
      architectural_or_paradigm_shift:
        'Requires fundamentally different technical mental models or operating paradigms',
      domain_knowledge_gap:
        'Core TPM and systems delivery transfer cleanly; gap is domain-specific vertical knowledge (e.g. ML model pipelines, specialized security compliance)',
      unbridgeable_deficit:
        'Fundamental mismatch in discipline, seniority, or functional capability',
    },
  },
};

const TEST_LISTINGS: ListingCandidate[] = [
  // Fixture A: Known-Strong Direct (Staff TPM, Cloud Infrastructure & Platform)
  {
    company: 'CloudCore Systems',
    title: 'Staff Technical Program Manager - Cloud Platform & Infrastructure',
    normalizedTitle: 'staff technical program manager',
    url: 'https://jobs.cloudcore.internal/staff-tpm-cloud',
    level: 'staff',
    location: { isRemote: true, arrangement: 'remote' },
    publishedSalary: {
      raw: '$200,000 - $240,000 / year',
      min: 200000,
      max: 240000,
      currency: 'USD',
      period: 'year',
    },
    descriptionText:
      'Seeking a Staff Technical Program Manager to lead cross-functional delivery across our Cloud Platform and Infrastructure teams. Must have demonstrated experience driving multi-region Kubernetes deployments, CI/CD pipeline automation, infrastructure resilience, and coordinating across 10+ distributed engineering units. Heavy focus on operational scalability and executive alignment.',
    source: { type: 'DIRECT_ATS', atsProvider: 'ashby', sourcePlatform: 'ashby' },
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
  },

  // Fixture B: Known-Adjacent Transferable (Staff TPM, AI Platform & Model Serving Infrastructure)
  {
    company: 'NeuralMatrix AI',
    title: 'Staff Technical Program Manager - AI Platform & GPU Infrastructure',
    normalizedTitle: 'staff technical program manager',
    url: 'https://jobs.neuralmatrix.internal/staff-tpm-ai-infra',
    level: 'staff',
    location: { isRemote: true, arrangement: 'remote' },
    publishedSalary: {
      raw: '$210,000 - $250,000 / year',
      min: 210000,
      max: 250000,
      currency: 'USD',
      period: 'year',
    },
    descriptionText:
      'Looking for a Staff Technical Program Manager to lead execution for our AI Model Infrastructure and Distributed GPU Compute Platform. You will manage cross-team dependencies across machine learning engineering, PyTorch model deployment pipelines, Triton inference clusters, and high-performance interconnects. Prior experience driving complex distributed systems and compute infrastructure required; AI/ML platform delivery experience preferred.',
    source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
  },

  // Fixture C: Known-Weak Mismatch (Enterprise Account Executive, SaaS Cloud Sales)
  {
    company: 'RevenueOps Inc',
    title: 'Enterprise Account Executive - Cloud SaaS Sales',
    normalizedTitle: 'enterprise account executive',
    url: 'https://jobs.revenueops.internal/enterprise-ae',
    level: 'senior',
    location: { isRemote: true, arrangement: 'remote' },
    publishedSalary: {
      raw: '$120,000 base / $240,000 OTE',
      min: 120000,
      max: 120000,
      currency: 'USD',
      period: 'year',
    },
    descriptionText:
      'Drive new enterprise sales logo acquisition, manage complex sales cycles with Fortune 500 CIOs, negotiate master service agreements, and consistently exceed annual sales quotas.',
    source: { type: 'DIRECT_ATS', atsProvider: 'lever', sourcePlatform: 'lever' },
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
  },

  // Real Listing 1: Crusoe (Ashby: Staff Technical Program Manager, Storage)
  {
    company: 'Crusoe',
    title: 'Staff Technical Program Manager, Storage',
    normalizedTitle: 'staff technical program manager',
    url: 'https://jobs.ashbyhq.com/crusoe/staff-tpm-storage',
    level: 'staff',
    location: { isRemote: true, arrangement: 'hybrid' },
    publishedSalary: {
      raw: '$190,000 - $240,000 / year',
      min: 190000,
      max: 240000,
      currency: 'USD',
      period: 'year',
    },
    descriptionText:
      'Lead end-to-end program delivery for Crusoe AI Cloud Storage Engineering, including multi-quarter release planning, dependency governance, and platform resiliency. Engage credibly with engineering on storage hardware, block volumes, file systems, and technical tradeoffs. Drive alignment across IaaS, Cloud Foundations, Data Center Operations, and storage hardware vendors in an AI infrastructure scale-up.',
    source: { type: 'DIRECT_ATS', atsProvider: 'ashby', sourcePlatform: 'ashby' },
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
  },

  // Real Listing 2: Pinterest (Greenhouse: Staff Technical Program Manager, Security & Compliance)
  {
    company: 'Pinterest',
    title: 'Staff Technical Program Manager, Security',
    normalizedTitle: 'staff technical program manager',
    url: 'https://boards.greenhouse.io/pinterest/jobs/staff-tpm-security',
    level: 'staff',
    location: { isRemote: true, arrangement: 'hybrid' },
    publishedSalary: {
      raw: '$145,747 - $300,067 / year',
      min: 145747,
      max: 300067,
      currency: 'USD',
      period: 'year',
    },
    descriptionText:
      'Lead strategic, complex, and cross-functional security programs across platform health, trust, abuse prevention, and engineering compliance. Influence senior leadership and manage governance initiatives across organizational boundaries, leveraging AI-first execution mindset and robust SDLC frameworks.',
    source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
  },
];

async function callJev(state: string, apiKey: string): Promise<{ data: JevResponse; latencyMs: number }> {
  const payload = {
    model: 'jev-latest',
    state,
    questions: TPM_QUESTIONS,
  };

  const start = Date.now();
  const res = await fetch('https://api.typesafe.ai/v1/systemone', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const latencyMs = Date.now() - start;

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Jev API HTTP ${res.status} (${res.statusText}): ${errorText}`);
  }

  const data = (await res.json()) as JevResponse;
  return { data, latencyMs };
}

async function main() {
  console.log('🎯 =========================================================================');
  console.log('🎯 SPIKE FOR NICHOLAS NG: Staff Technical Program Manager (TPM) Underwriter');
  console.log('🎯 =========================================================================\n');

  const apiKey = process.env.JEV_API_KEY;
  if (!apiKey) {
    console.error('❌ FATAL: JEV_API_KEY not found in .env');
    process.exit(1);
  }

  // 1. Run Production Gemini Baseline
  console.log('📡 [Step A] Running production Gemini scoring on Nicholas resume across listings...');
  const geminiEvaluated = await evaluateListingCandidatesBatched(CANDIDATE_CONTEXT, TEST_LISTINGS);

  const geminiScores: Record<string, number> = {};
  for (const item of geminiEvaluated) {
    const url = item.applicationUrl || item.canonicalUrl;
    geminiScores[url] = item.scoringDetails.compositeScore;
  }

  console.log('\n📊 Gemini Baseline Scores:');
  console.log(`- Fixture A (Staff TPM Cloud Platform):  ${geminiScores[TEST_LISTINGS[0].url]}%`);
  console.log(`- Fixture B (Staff TPM AI Platform):     ${geminiScores[TEST_LISTINGS[1].url]}%`);
  console.log(`- Fixture C (Enterprise Account Exec):    ${geminiScores[TEST_LISTINGS[2].url]}%`);
  console.log(`- Crusoe (Staff TPM Storage):            ${geminiScores[TEST_LISTINGS[3].url]}%`);
  console.log(`- Pinterest (Staff TPM Security):        ${geminiScores[TEST_LISTINGS[4].url]}%\n`);

  // 2. Run Live Jev Underwriter
  console.log('⚡ [Step B] Running TypeSafe AI Jev System 1 Underwriter...');
  const jevResults: any[] = [];
  const latencies: number[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  // Evaluate Fixture A
  const stateA = `${NICHOLAS_RESUME_PROSE}\n\nJob Posting Evaluated:\nCompany: ${TEST_LISTINGS[0].company}\nTitle: ${TEST_LISTINGS[0].title}\nDescription: ${TEST_LISTINGS[0].descriptionText}`;
  const resA = await callJev(stateA, apiKey);
  latencies.push(resA.latencyMs);
  totalInputTokens += resA.data.usage?.input_tokens ?? 0;
  totalOutputTokens += resA.data.usage?.output_tokens ?? 0;
  jevResults.push({ id: 'fixture-a', name: TEST_LISTINGS[0].title, company: TEST_LISTINGS[0].company, response: resA.data, latencyMs: resA.latencyMs });
  console.log(`[1/7] Fixture A (${TEST_LISTINGS[0].company}) -> Defensibility: ${resA.data.answers.hiring_manager_defensibility?.choice} (Conf: ${resA.data.answers.hiring_manager_defensibility?.confidence}) | Latency: ${resA.latencyMs}ms`);

  // Evaluate Fixture B (3 REPEATED DRAWS)
  console.log('\n📡 [2..4/7] Evaluating Fixture B (AI Platform TPM) across 3 repeated draws (n=3)...');
  const bDraws: JevResponse[] = [];
  const stateB = `${NICHOLAS_RESUME_PROSE}\n\nJob Posting Evaluated:\nCompany: ${TEST_LISTINGS[1].company}\nTitle: ${TEST_LISTINGS[1].title}\nDescription: ${TEST_LISTINGS[1].descriptionText}`;
  for (let i = 1; i <= 3; i++) {
    const resB = await callJev(stateB, apiKey);
    latencies.push(resB.latencyMs);
    totalInputTokens += resB.data.usage?.input_tokens ?? 0;
    totalOutputTokens += resB.data.usage?.output_tokens ?? 0;
    bDraws.push(resB.data);
    jevResults.push({ id: `fixture-b-draw-${i}`, name: `${TEST_LISTINGS[1].title} (Draw ${i})`, company: TEST_LISTINGS[1].company, response: resB.data, latencyMs: resB.latencyMs });
    console.log(`   -> Draw ${i}: Defensibility: ${resB.data.answers.hiring_manager_defensibility?.choice} | ATS Vuln: ${resB.data.answers.ats_keyword_vulnerability?.noul} | Gap: ${resB.data.answers.bridgeable_gap_type?.choice} | Latency: ${resB.latencyMs}ms`);
  }

  // Evaluate Fixture C
  const stateC = `${NICHOLAS_RESUME_PROSE}\n\nJob Posting Evaluated:\nCompany: ${TEST_LISTINGS[2].company}\nTitle: ${TEST_LISTINGS[2].title}\nDescription: ${TEST_LISTINGS[2].descriptionText}`;
  const resC = await callJev(stateC, apiKey);
  latencies.push(resC.latencyMs);
  totalInputTokens += resC.data.usage?.input_tokens ?? 0;
  totalOutputTokens += resC.data.usage?.output_tokens ?? 0;
  jevResults.push({ id: 'fixture-c', name: TEST_LISTINGS[2].title, company: TEST_LISTINGS[2].company, response: resC.data, latencyMs: resC.latencyMs });
  console.log(`\n[5/7] Fixture C (${TEST_LISTINGS[2].company}) -> Defensibility: ${resC.data.answers.hiring_manager_defensibility?.choice} | Latency: ${resC.latencyMs}ms`);

  // Evaluate Crusoe (Real Ashby)
  const stateR1 = `${NICHOLAS_RESUME_PROSE}\n\nJob Posting Evaluated:\nCompany: ${TEST_LISTINGS[3].company}\nTitle: ${TEST_LISTINGS[3].title}\nDescription: ${TEST_LISTINGS[3].descriptionText}`;
  const resR1 = await callJev(stateR1, apiKey);
  latencies.push(resR1.latencyMs);
  totalInputTokens += resR1.data.usage?.input_tokens ?? 0;
  totalOutputTokens += resR1.data.usage?.output_tokens ?? 0;
  jevResults.push({ id: 'crusoe-storage', name: TEST_LISTINGS[3].title, company: TEST_LISTINGS[3].company, response: resR1.data, latencyMs: resR1.latencyMs });
  console.log(`[6/7] Crusoe (${TEST_LISTINGS[3].title}) -> Defensibility: ${resR1.data.answers.hiring_manager_defensibility?.choice} | ATS Vuln: ${resR1.data.answers.ats_keyword_vulnerability?.noul} | Latency: ${resR1.latencyMs}ms`);

  // Evaluate Pinterest (Real Greenhouse)
  const stateR2 = `${NICHOLAS_RESUME_PROSE}\n\nJob Posting Evaluated:\nCompany: ${TEST_LISTINGS[4].company}\nTitle: ${TEST_LISTINGS[4].title}\nDescription: ${TEST_LISTINGS[4].descriptionText}`;
  const resR2 = await callJev(stateR2, apiKey);
  latencies.push(resR2.latencyMs);
  totalInputTokens += resR2.data.usage?.input_tokens ?? 0;
  totalOutputTokens += resR2.data.usage?.output_tokens ?? 0;
  jevResults.push({ id: 'pinterest-security', name: TEST_LISTINGS[4].title, company: TEST_LISTINGS[4].company, response: resR2.data, latencyMs: resR2.latencyMs });
  console.log(`[7/7] Pinterest (${TEST_LISTINGS[4].title}) -> Defensibility: ${resR2.data.answers.hiring_manager_defensibility?.choice} | ATS Vuln: ${resR2.data.answers.ats_keyword_vulnerability?.noul} | Latency: ${resR2.latencyMs}ms`);

  // Latency & Economics Summary
  latencies.sort((a, b) => a - b);
  const minL = latencies[0];
  const maxL = latencies[latencies.length - 1];
  const p50 = latencies[Math.floor(latencies.length * 0.5)];
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  const avgL = Math.round(latencies.reduce((sum, l) => sum + l, 0) / latencies.length);

  const totalCost = (totalInputTokens / 1_000_000) * 0.042;
  const costPerJob = totalCost / jevResults.length;

  console.log('\n📊 =========================================================================');
  console.log('📊 NICHOLAS NG TPM SPIKE: COMPREHENSIVE BENCHMARK RESULTS');
  console.log('-------------------------------------------------------------------------');
  console.log(`Total Requests: ${jevResults.length}`);
  console.log(`Latency -> Min: ${minL}ms | Avg: ${avgL}ms | p50: ${p50}ms | p95: ${p95}ms | Max: ${maxL}ms`);
  console.log(`Cost    -> Total: $${totalCost.toFixed(6)} | Per Candidate Job: $${costPerJob.toFixed(6)}`);
  console.log('-------------------------------------------------------------------------\n');

  console.log('⚖️ HEAD-TO-HEAD COMPARISON MATRIX FOR NICHOLAS NG:');
  console.log('---------------------------------------------------------------------------------------------------------------------------');
  console.log('Role Evaluated                                 | Gemini | Gem Qual? | Jev Defensibility           | ATS Risk | Gap Type');
  console.log('---------------------------------------------------------------------------------------------------------------------------');
  for (let idx = 0; idx < TEST_LISTINGS.length; idx++) {
    const listing = TEST_LISTINGS[idx];
    const score = geminiScores[listing.url];
    const qual = score >= 70 ? 'YES' : 'NO';
    const jevMatch = jevResults.find((r) => r.company === listing.company);
    const def = jevMatch?.response?.answers?.hiring_manager_defensibility?.choice ?? 'N/A';
    const ats = jevMatch?.response?.answers?.ats_keyword_vulnerability?.noul ?? 0;
    const gap = jevMatch?.response?.answers?.bridgeable_gap_type?.choice ?? 'N/A';

    console.log(
      `${(listing.company + ': ' + listing.title).slice(0, 46).padEnd(46)} | ` +
      `${(score + '%').padEnd(6)} | ` +
      `${qual.padEnd(9)} | ` +
      `${def.padEnd(27)} | ` +
      `${String(ats).padEnd(8)} | ` +
      `${gap}`
    );
  }
  console.log('---------------------------------------------------------------------------------------------------------------------------\n');

  // Durable artifact
  const artifactDir = path.resolve(process.cwd(), 'evals/artifacts');
  fs.mkdirSync(artifactDir, { recursive: true });
  const artifactPath = path.join(artifactDir, 'step1-nicholas-tpm-spike.json');

  const artifactData = {
    timestamp: new Date().toISOString(),
    candidate: 'Nicholas Ng',
    targetDiscipline: 'Technical Program Manager (TPM)',
    note: 'Evaluated primarily on enterprise & scale TPM track record (Apple, King, Rally Health, Box, Machine Zone). Founder role ignored.',
    metrics: {
      requests: jevResults.length,
      latency: { minMs: minL, maxMs: maxL, avgMs: avgL, p50Ms: p50, p95Ms: p95 },
      economics: { totalInputTokens, totalOutputTokens, costDollars: totalCost, costPerCandidateDollars: costPerJob },
    },
    fixtureBStability: {
      draws: bDraws.map((d) => d.answers.hiring_manager_defensibility?.choice),
      consistent: bDraws.every((d) => d.answers.hiring_manager_defensibility?.choice === bDraws[0].answers.hiring_manager_defensibility?.choice),
      verdict: bDraws[0].answers.hiring_manager_defensibility?.choice,
    },
    results: TEST_LISTINGS.map((listing) => {
      const jevMatch = jevResults.find((r) => r.company === listing.company);
      const score = geminiScores[listing.url];
      return {
        company: listing.company,
        title: listing.title,
        geminiScore: score,
        geminiQualified: score >= 70,
        jevDefensibility: jevMatch?.response?.answers?.hiring_manager_defensibility?.choice,
        jevConfidence: jevMatch?.response?.answers?.hiring_manager_defensibility?.confidence,
        atsKeywordVulnerability: jevMatch?.response?.answers?.ats_keyword_vulnerability?.noul,
        transferableCompetencyDepth: jevMatch?.response?.answers?.transferable_competency_depth?.score,
        bridgeableGapType: jevMatch?.response?.answers?.bridgeable_gap_type?.choice,
        orGateQualified: score >= 70 || jevMatch?.response?.answers?.hiring_manager_defensibility?.choice === 'defensible_adjacent_hire' || jevMatch?.response?.answers?.hiring_manager_defensibility?.choice === 'exceptional_direct_hire',
      };
    }),
  };

  fs.writeFileSync(artifactPath, JSON.stringify(artifactData, null, 2), 'utf-8');
  console.log(`💾 Durable artifact saved to: ${artifactPath}`);
}

main().catch((err) => {
  console.error('Fatal execution error in spike-jev-nicholas-tpm:', err);
  process.exit(1);
});
