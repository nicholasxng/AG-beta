import 'dotenv/config';

// Provide mock environment defaults if running with --mock
if (process.argv.includes('--mock') || !process.env.GEMINI_API_KEY) {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'mock-api-key';
  process.env.GEMINI_PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash';
  process.env.GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash';
  process.env.NODE_ENV = process.env.NODE_ENV || 'test';
}

async function runJobFinderSmoke(): Promise<void> {
  const { runJobDiscovery } = await import('../src/server/agents/job-finder/jobFinderRunner.js');
  const { adminDb } = await import('../src/server/api/lib/firestore-admin.js');
  const { getExecutionRecord, getTodayDateStringUTC } = await import('../src/server/agents/_agent-kit/executionRecordWriter.js');

  const args = process.argv.slice(2);
  let candidateId = 'smoke-test-candidate';
  let isMock = false;
  let forceRun = true;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--candidateId' && args[i + 1]) {
      candidateId = args[i + 1];
      i++;
    } else if (args[i] === '--mock') {
      isMock = true;
    } else if (args[i] === '--no-force') {
      forceRun = false;
    }
  }

  console.log(`🚀 Starting Job Finder Agent UAT / Smoke Runner...`);
  console.log(`   Candidate ID: ${candidateId}`);
  console.log(`   Mock Mode:    ${isMock}`);
  console.log(`   Force Run:    ${forceRun}`);
  console.log('----------------------------------------------------');

  // If candidate profile does not exist in Firestore, create a provisional snapshot
  const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
  const profileSnap = await profileRef.get();

  if (!profileSnap.exists) {
    console.log('📝 Creating candidate profile snapshot in Firestore:');
    console.log(`   Path: user_profiles/${candidateId}`);
    await profileRef.set({
      uid: candidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: {
          exampleRoleTitles: [
            { text: 'Staff Platform Engineer', provenance: 'user' },
            { text: 'Senior Fullstack Engineer', provenance: 'user' },
          ],
          exclusions: [],
        },
        skillsAndTools: {
          wantsToWorkWith: [
            { text: 'TypeScript', provenance: 'user' },
            { text: 'Node.js', provenance: 'user' },
            { text: 'React', provenance: 'user' },
          ],
          exclusions: [],
        },
        location: {
          mustHave: [{ text: 'Remote', provenance: 'user' }],
          exclusions: [],
        },
        compensation: {
          minimum: { value: '$180,000', provenance: 'user' },
          expected: [],
        },
        targetSectors: { ideal: ['Developer Tools', 'SaaS'], openTo: [], exclusions: [] },
        targetCompanies: {
          wouldLike: [
            { text: 'Stripe', provenance: 'user' },
            { text: 'Linear', provenance: 'user' },
          ],
          similarTo: [],
          exclusions: [],
        },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      },
      careerMemories: [
        {
          id: 'mem-smoke-1',
          memory: 'Values distributed high-autonomy teams building developer tooling.',
          sentiment: 'positive',
          confidence: 0.9,
        },
      ],
      resume: {
        role: 'Senior Staff Engineer',
        company: 'CloudWorks',
        period: '2021-2026',
        bullets: ['Architected cloud developer platforms in TypeScript and Go'],
      },
    });
    console.log('✅ Provisional candidate profile created.');
  }

  try {
    const startTime = Date.now();
    const result = await runJobDiscovery(candidateId, { forceRun });
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log('\n================ 1. Discovery Execution Summary ================');
    console.log(`Status:              ${result.status}`);
    console.log(`Discovered Count:    ${result.jobsDiscoveredCount}`);
    console.log(`Qualifying Count:    ${result.jobsQualifyingCount}`);
    console.log(`Persisted Count:     ${result.jobsPersistedCount}`);
    console.log(`Execution Duration:  ${duration}s`);
    console.log(`Sources Queried:     ${result.sourcesQueried.join(', ') || 'Direct ATS / Stubs'}`);

    if (result.diagnostics?.loopTrace) {
      console.log('\n================ 2. Multi-Step Agentic Loop Trace (FR-021) ================');
      const trace = result.diagnostics.loopTrace as any[];
      trace.forEach((step, idx) => {
        console.log(`[Iteration ${step.iteration}]`);
        console.log(`   Query Target:         ${step.queryTarget}`);
        console.log(`   Type:                 ${step.queryType}`);
        console.log(`   Fetched / Fresh:      ${step.candidatesFetchedCount} fetched -> ${step.freshCandidatesCount} fresh`);
        console.log(`   Unreturned / Qualified: ${step.unreturnedCandidatesCount} unreturned -> ${step.qualifyingCandidatesCount} qualifying`);
        console.log(`   Accumulated Yield:    ${step.accumulatedYield}/5`);
        if (step.terminationReason) {
          console.log(`   Termination Reason:   🏁 ${step.terminationReason}`);
        }
      });
    }

    if (result.persistedListings && result.persistedListings.length > 0) {
      console.log('\n================ 3. Persisted Job Listings in Firestore ================');
      console.log(`Firestore Collection: user_profiles/${candidateId}/job_listings/\n`);
      result.persistedListings.forEach((job, idx) => {
        console.log(`[${idx + 1}] ${job.title} @ ${job.company}`);
        console.log(`    Firestore Doc:   user_profiles/${candidateId}/job_listings/${job.identityHash}`);
        console.log(`    Location:        ${job.location.city || ''} ${job.location.state || ''} (${job.location.arrangement})`);
        console.log(`    Composite Score: ${job.scoringDetails.compositeScore}/100 (Threshold: >=70)`);
        console.log(`    Status:          ${job.presentationStatus} (Ready for Atlas presentation)`);
        console.log(`    Apply URL:       ${job.applicationUrl}`);
        console.log(`    Identity Hash:   ${job.identityHash}`);
        console.log(`    Link Verified:   ${job.verifiedAt}`);
        console.log(`    Scored Dimensions:`);
        console.log(`      - Role Alignment:     ${job.scoringDetails.dimensions.roleAlignment.score}/20 (Evidence: ${job.scoringDetails.dimensions.roleAlignment.evidenceFieldRefs.join(', ') || 'N/A'})`);
        console.log(`      - Tech Competencies:  ${job.scoringDetails.dimensions.technicalCompetencies.score}/20 (Evidence: ${job.scoringDetails.dimensions.technicalCompetencies.evidenceFieldRefs.join(', ') || 'N/A'})`);
        console.log(`      - Location/Arrang.:   ${job.scoringDetails.dimensions.locationArrangement.score}/20 (Evidence: ${job.scoringDetails.dimensions.locationArrangement.evidenceFieldRefs.join(', ') || 'N/A'})`);
        console.log(`      - Compensation:       ${job.scoringDetails.dimensions.compensationFit.score}/${job.scoringDetails.dimensions.compensationFit.weightUsed}`);
        console.log(`      - Cultural Fit:       ${job.scoringDetails.dimensions.culturalFit.score}/${job.scoringDetails.dimensions.culturalFit.weightUsed}`);
        console.log(`    Dealbreaker Vector:   [${job.scoringDetails.dealbreakerVectorApplied?.join(', ') || 'none'}]`);
      });
    }

    const today = getTodayDateStringUTC();
    const execRecord = await getExecutionRecord(candidateId, today);
    if (execRecord) {
      console.log('\n================ 4. Additive Execution Record Telemetry ================');
      console.log(`Firestore Doc:   user_profiles/${candidateId}/executions/${today}`);
      console.log(`Agent ID:        ${execRecord.agentId} (v${execRecord.agentVersion})`);
      console.log(`Total Attempts:  ${execRecord.attempts.length}`);
      console.log(`PII Passed:      ${execRecord.piiAssertionPassed}`);
      console.log(`Context Flags:   ${JSON.stringify(execRecord.contextSourceFlags)}`);
    }

    console.log('\n🎉 UAT / Smoke Verification Run Completed Successfully!');
    process.exit(0);
  } catch (error: any) {
    console.error('\n❌ Job Finder UAT test failed:', error.message);
    process.exit(1);
  }
}

runJobFinderSmoke();
