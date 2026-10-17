import 'dotenv/config';
import { executeExaDiscovery } from '../src/server/agents/job-finder/adapters/exaAdapter';
import { evaluateDealbreakers } from '../src/server/agents/job-finder/dealbreakerFilter';
import { evaluateListingCandidatesBatched } from '../src/server/agents/job-finder/scoringEngine';
import { checkLinkStatus } from '../src/server/lib/link_checker';
import { CandidateContextSnapshot } from '../src/server/agents/job-finder/types';

async function main() {
  console.log('====================================================');
  console.log('🏹 ARTEMIS POC: LIVE EXA NEURAL DISCOVERY & SCORING');
  console.log('====================================================\n');

  if (!process.env.EXA_API_KEY) {
    console.error('❌ EXA_API_KEY is not set in environment or .env file.');
    process.exit(1);
  }

  // 1. Build Candidate Context Snapshot for Nick (Senior/Staff TPM)
  const contextSnapshot: CandidateContextSnapshot = {
    candidateId: 'user-nicholas-ng',
    snapshotTimestamp: new Date().toISOString(),
    searchBrief: {
      schemaVersion: 2,
      targetJobs: {
        exampleRoleTitles: [
          { text: 'Senior Technical Program Manager', provenance: 'user' },
          { text: 'Staff Technical Program Manager', provenance: 'user' },
          { text: 'Technical Program Manager, Product Delivery', provenance: 'user' },
        ],
        levelFloor: { value: 'Senior', provenance: 'user' },
        exclusions: [{ text: 'Junior', provenance: 'user' }, { text: 'Entry Level', provenance: 'user' }],
      },
      location: {
        mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }, { text: 'Remote', provenance: 'user' }],
        wouldLike: [{ text: 'Bay Area', provenance: 'user' }],
        exclusions: [{ text: 'Relocation required outside USA', provenance: 'user' }],
      },
      skillsAndTools: {
        wantsToWorkWith: [
          { text: 'Product Delivery', provenance: 'user' },
          { text: 'SDLC', provenance: 'user' },
          { text: 'AI / LLM Integration', provenance: 'user' },
          { text: 'Cross-functional Execution', provenance: 'user' },
        ],
        exclusions: [{ text: 'Pure infrastructure with zero customer impact', provenance: 'user' }],
      },
      targetCompanies: {
        similarTo: [
          { text: 'Airbnb', provenance: 'user' },
          { text: 'Uber', provenance: 'user' },
          { text: 'Stripe', provenance: 'user' },
          { text: 'OpenAI', provenance: 'user' },
        ],
        wouldLike: [],
        exclusions: [],
      },
      targetSectors: {
        ideal: [{ text: 'Consumer Tech', provenance: 'user' }, { text: 'AI & Developer Platforms', provenance: 'user' }],
        openTo: [],
        exclusions: [],
      },
      compensation: {
        minimum: { value: '$190,000', provenance: 'user' },
        expected: [],
      },
      fitCalibration: {
        excellent: [],
        good: [],
        borderline: [],
        notAFit: [],
      },
    } as any,
    careerMemories: [
      {
        id: 'mem-1',
        memory: '20+ years of technical program management across Apple, King, Rally, and Machine Zone.',
        confidence: 0.95,
      },
      {
        id: 'mem-2',
        memory: 'Recently completed technical sabbatical focusing on modern AI agents and LLM application architectures.',
        confidence: 0.95,
      },
      {
        id: 'mem-3',
        memory: 'Prefers high-autonomy environments with clear product delivery and roadmap ownership.',
        confidence: 0.9,
      },
    ],
    resume: {
      role: 'Staff Technical Program Manager',
      company: 'Apple / King / Tech Startups',
      period: '2004 - Present',
      bullets: [
        'Led zero-to-one product launches across mobile, web, and platform ecosystems.',
        'Bridged engineering, product, UX, and executive leadership to ship high-impact features.',
      ],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
  };

  console.log('📋 Candidate Profile:');
  console.log(`   • Target Roles: Senior/Staff TPM (Product Delivery)`);
  console.log(`   • Target Locations: San Francisco, Bay Area, Remote`);
  console.log(`   • Target Focus: AI, Product Delivery, SDLC, High-growth Tech\n`);

  // 2. Step 1: Neural Discovery via Exa across ATS boards
  console.log('🔍 [1/4] Querying Exa Neural Search across Greenhouse, Lever, Ashby, Workable boards (Last 30 Days)...');
  const candidates = await executeExaDiscovery(
    ['Senior Technical Program Manager', 'Staff Technical Program Manager', 'TPM Product Delivery'],
    ['San Francisco, CA', 'Remote'],
    contextSnapshot,
    { numResults: 10, daysBack: 30 }
  );

  console.log(`✅ Ingested ${candidates.length} candidate postings from Exa.`);
  candidates.forEach((c, i) => {
    console.log(`   ${i + 1}. [${c.company}] ${c.title} (${c.level || 'unspecified'}) - ${c.url}`);
  });
  console.log('');

  if (candidates.length === 0) {
    console.log('⚠️ No listings returned. Exiting.');
    return;
  }

  // 3. Step 2: Link Liveness Pre-Check
  console.log('🌐 [2/4] Pre-checking link liveness (discarding dead links & 404s)...');
  const liveCandidates = [];
  for (const cand of candidates) {
    const status = await checkLinkStatus(cand.url);
    if (status.active) {
      liveCandidates.push(cand);
      console.log(`   ✓ LIVE: [${cand.company}] ${cand.title}`);
    } else {
      console.log(`   ✗ DEAD/INACTIVE: [${cand.company}] ${cand.title} (${status.error || status.status})`);
    }
  }
  console.log(`✅ ${liveCandidates.length}/${candidates.length} links active.\n`);

  // 4. Step 3: Deterministic Dealbreaker Filtering (Zero LLM cost)
  console.log('🛡️ [3/4] Applying Deterministic Dealbreaker Gate...');
  const survivors = liveCandidates.filter((cand) => {
    const result = evaluateDealbreakers(cand, contextSnapshot);
    if (result.isViolated) {
      console.log(`   ✗ REJECTED: [${cand.company}] ${cand.title} (${result.violations.join('; ')})`);
      return false;
    }
    return true;
  });
  console.log(`✅ ${survivors.length}/${liveCandidates.length} passed dealbreaker filter.\n`);

  if (survivors.length === 0) {
    console.log('⚠️ No candidates survived dealbreakers. Exiting.');
    return;
  }

  // 5. Step 4: Batched 5-Dimension AI Scoring (Gemini 3.7 Flash)
  console.log('🧠 [4/4] Evaluating survivors with Batched AI Scoring Engine across 5 Dimensions...');
  const scoredListings = await evaluateListingCandidatesBatched(contextSnapshot, survivors);

  console.log(`\n====================================================`);
  console.log(`🏆 ARTEMIS DISCOVERY RESULTS (${scoredListings.length} Curated Opportunities)`);
  console.log(`====================================================\n`);

  // Sort by composite match score desc
  const sorted = scoredListings.sort((a, b) => b.scoringDetails!.compositeScore - a.scoringDetails!.compositeScore);

  sorted.forEach((job, idx) => {
    const dims = job.scoringDetails!.dimensions;
    const locStr = `${job.location?.city || ''}${job.location?.state ? ', ' + job.location.state : ''}${job.location?.isRemote ? ' (Remote)' : ''}`;
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`#${idx + 1} | [${job.company}] ${job.title}`);
    console.log(`⭐ Composite Match Score: ${job.scoringDetails!.compositeScore}/100 | Qualified: ${job.scoringDetails!.isQualified ? 'YES' : 'NO'}`);
    console.log(`📍 Location: ${locStr || 'San Francisco/Remote'} | Level: ${job.level || 'unspecified'}`);
    console.log(`🔗 Link: ${job.applicationUrl}`);

    if (job.companyMarketContext) {
      console.log(`\n🏢 Company Market Intelligence:`);
      if (job.companyMarketContext.category) console.log(`   • Sector:   ${job.companyMarketContext.category}`);
      if (job.companyMarketContext.fundingContext) console.log(`   • Funding:  ${job.companyMarketContext.fundingContext}`);
      if (job.companyMarketContext.hiringSignal) console.log(`   • Signal:   ${job.companyMarketContext.hiringSignal}`);
    }

    if (job.advisorTake && job.advisorTake.length > 0) {
      console.log(`\n🎯 Executive Advisor Take:`);
      job.advisorTake.forEach((b, i) => {
        console.log(`   ${i + 1}. ${b}`);
      });
    }

    console.log(`\n📊 5-Dimension Fit Breakdown:`);
    console.log(`   • Role Alignment:         ${dims.roleAlignment.score}/20 (Weight: ${dims.roleAlignment.weightUsed}) — ${dims.roleAlignment.rationale}`);
    console.log(`   • Technical Competencies:  ${dims.technicalCompetencies.score}/20 (Weight: ${dims.technicalCompetencies.weightUsed}) — ${dims.technicalCompetencies.rationale}`);
    console.log(`   • Location & Arrangement:  ${dims.locationArrangement.score}/20 (Weight: ${dims.locationArrangement.weightUsed}) — ${dims.locationArrangement.rationale}`);
    console.log(`   • Compensation Fit:        ${dims.compensationFit.score}/20 (Weight: ${dims.compensationFit.weightUsed}) — ${dims.compensationFit.rationale}`);
    console.log(`   • Cultural & Trajectory:   ${dims.culturalFit.score}/20 (Weight: ${dims.culturalFit.weightUsed}) — ${dims.culturalFit.rationale}`);
    if (job.scoringDetails!.renormalizationLog?.length > 0) {
      console.log(`   ⚙️ Renormalization: ${job.scoringDetails!.renormalizationLog.map(r => `${r.dimension} (${r.reason})`).join(', ')}`);
    }
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
  });
}

main().catch((err) => {
  console.error('❌ Fatal error running Artemis Exa POC:', err);
  process.exit(1);
});
