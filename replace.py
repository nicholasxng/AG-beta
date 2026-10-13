with open("src/server/agents/market-pulse/marketPulseRunner.ts", "r") as f:
    content = f.read()

search = """
    // 7. Enforce Active Capping (≤5 signals total) (CR-MED-4)
    const currentlyActiveCount = existingSignals.filter((s) => s.status === 'active').length;
    const availableSlots = Math.max(0, MAX_ACTIVE_SIGNALS - currentlyActiveCount);
    const toPersist = availableSlots > 0 ? processedSignals.slice(0, availableSlots) : [];
"""
replace = """
    // 7. Enforce Active Capping (≤5 signals total) (CR-MED-4)
    // ⚡ Bolt: Tally signal statuses in a single pass to eliminate O(3N) redundant array filtering
    // Impact: Avoids multiple iterations over existing signals
    let currentlyActiveCount = 0;
    let totalDismissed = 0;
    let totalSavedToPrep = 0;

    for (const s of existingSignals) {
      if (s.status === 'active') currentlyActiveCount++;
      else if (s.status === 'dismissed') totalDismissed++;
      else if (s.status === 'saved_to_prep') totalSavedToPrep++;
    }

    const availableSlots = Math.max(0, MAX_ACTIVE_SIGNALS - currentlyActiveCount);
    const toPersist = availableSlots > 0 ? processedSignals.slice(0, availableSlots) : [];
"""

if search in content:
    content = content.replace(search, replace)

search2 = """
    // 8. Update Telemetry (SC-007 / CR-HIGH-3 / T024B)
    const telemetryRef = adminDb.doc(`user_profiles/${candidateId}/market_telemetry/curation`);
    const totalDismissed = existingSignals.filter((s) => s.status === 'dismissed').length;
    const totalSavedToPrep = existingSignals.filter((s) => s.status === 'saved_to_prep').length;
    const totalRetained = validatedToPersist.length;
"""
replace2 = """
    // 8. Update Telemetry (SC-007 / CR-HIGH-3 / T024B)
    const telemetryRef = adminDb.doc(`user_profiles/${candidateId}/market_telemetry/curation`);
    const totalRetained = validatedToPersist.length;
"""

if search2 in content:
    content = content.replace(search2, replace2)

with open("src/server/agents/market-pulse/marketPulseRunner.ts", "w") as f:
    f.write(content)

print("Done")
