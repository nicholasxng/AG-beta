import { SearchBrief } from '../types';
import { resolveSectionNarrative } from './searchBriefNarrative';

export function serializeBriefToMarkdown(brief?: SearchBrief): string {
  if (!brief) return '';

  const lines: string[] = [];

  // Description metadata banner
  lines.push('```text');
  lines.push('description: The durable truth about what this candidate wants from their next role. Paragraphs carry the nuance, lists grade the fit; only Exclusions lines, the compensation Minimum, and the Target jobs Level floor are hard stops. Every search starts from this doc, so keep it current.');
  lines.push('```\n');

  // Document Heading
  lines.push('# Search Brief\n');

  // Overview
  if (brief.overview?.text) {
    lines.push(`${brief.overview.text}\n`);
  }

  // Target sectors
  lines.push('## Target sectors');
  const targetSectorsNarrative = resolveSectionNarrative('targetSectors', brief);
  if (targetSectorsNarrative) lines.push(`${targetSectorsNarrative}\n`);
  if (brief.targetSectors) {
    const ideal = brief.targetSectors.ideal?.map((s) => s.text).join(', ');
    const openTo = brief.targetSectors.openTo?.map((s) => s.text).join(', ');
    const exclusions = brief.targetSectors.exclusions?.map((s) => s.text).join(', ');
    if (ideal) lines.push(`- **Ideal:** ${ideal}`);
    if (openTo) lines.push(`- **Open to:** ${openTo}`);
    if (exclusions) lines.push(`- **Exclusions (Hard stop):** ${exclusions}`);
  }
  lines.push('');

  // Target companies
  lines.push('## Target companies');
  const targetCompaniesNarrative = resolveSectionNarrative('targetCompanies', brief);
  if (targetCompaniesNarrative) lines.push(`${targetCompaniesNarrative}\n`);
  if (brief.targetCompanies) {
    const similarTo = brief.targetCompanies.similarTo?.map((s) => s.text).join(', ');
    const wouldLike = brief.targetCompanies.wouldLike?.map((s) => s.text).join(', ');
    const exclusions = brief.targetCompanies.exclusions?.map((s) => s.text).join(', ');
    if (similarTo) lines.push(`- **Similar to:** ${similarTo}`);
    if (wouldLike) lines.push(`- **Would like:** ${wouldLike}`);
    if (exclusions) lines.push(`- **Exclusions (Hard stop):** ${exclusions}`);
  }
  lines.push('');

  // Target jobs
  lines.push('## Target jobs');
  const targetJobsNarrative = resolveSectionNarrative('targetJobs', brief);
  if (targetJobsNarrative) lines.push(`${targetJobsNarrative}\n`);
  if (brief.targetJobs) {
    const exampleRoleTitles = brief.targetJobs.exampleRoleTitles?.map((s) => s.text).join(', ');
    const levelFloor = brief.targetJobs.levelFloor?.value;
    const exclusions = brief.targetJobs.exclusions?.map((s) => s.text).join(', ');
    if (exampleRoleTitles) lines.push(`- **Example role titles:** ${exampleRoleTitles}`);
    if (levelFloor) lines.push(`- **Level floor (Hard stop):** ${levelFloor}`);
    if (exclusions) lines.push(`- **Exclusions (Hard stop):** ${exclusions}`);
  }
  lines.push('');

  // Location
  lines.push('## Location');
  const locationNarrative = resolveSectionNarrative('location', brief);
  if (locationNarrative) lines.push(`${locationNarrative}\n`);
  if (brief.location) {
    const mustHave = brief.location.mustHave?.map((s) => s.text).join(', ');
    const wouldLike = brief.location.wouldLike?.map((s) => s.text).join(', ');
    const exclusions = brief.location.exclusions?.map((s) => s.text).join(', ');
    if (mustHave) lines.push(`- **Must have:** ${mustHave}`);
    if (wouldLike) lines.push(`- **Would like:** ${wouldLike}`);
    if (exclusions) lines.push(`- **Exclusions (Hard stop):** ${exclusions}`);
  }
  lines.push('');

  // Compensation
  lines.push('## Compensation');
  const compensationNarrative = resolveSectionNarrative('compensation', brief);
  if (compensationNarrative) lines.push(`${compensationNarrative}\n`);
  if (brief.compensation) {
    const minimum = brief.compensation.minimum?.value;
    const expected = brief.compensation.expected?.map((s) => s.text).join(', ');
    if (minimum) lines.push(`- **Minimum (Hard stop):** ${minimum}`);
    if (expected) lines.push(`- **Expected:** ${expected}`);
  }
  lines.push('');

  // Skills and tools
  lines.push('## Skills and tools');
  const skillsAndToolsNarrative = resolveSectionNarrative('skillsAndTools', brief);
  if (skillsAndToolsNarrative) lines.push(`${skillsAndToolsNarrative}\n`);
  if (brief.skillsAndTools) {
    const wantsToWorkWith = brief.skillsAndTools.wantsToWorkWith?.map((s) => s.text).join(', ');
    const exclusions = brief.skillsAndTools.exclusions?.map((s) => s.text).join(', ');
    if (wantsToWorkWith) lines.push(`- **Wants to work with:** ${wantsToWorkWith}`);
    if (exclusions) lines.push(`- **Exclusions (Hard stop):** ${exclusions}`);
  }
  lines.push('');

  // Fit calibration
  lines.push('## Fit calibration');
  const fitCalibrationNarrative = resolveSectionNarrative('fitCalibration', brief);
  if (fitCalibrationNarrative) lines.push(`${fitCalibrationNarrative}\n`);
  if (brief.fitCalibration) {
    const excellent = brief.fitCalibration.excellent?.map((s) => s.text).join('; ');
    const good = brief.fitCalibration.good?.map((s) => s.text).join('; ');
    const borderline = brief.fitCalibration.borderline?.map((s) => s.text).join('; ');
    const notAFit = brief.fitCalibration.notAFit?.map((s) => s.text).join('; ');
    if (excellent) lines.push(`- **Excellent:** ${excellent}`);
    if (good) lines.push(`- **Good:** ${good}`);
    if (borderline) lines.push(`- **Borderline:** ${borderline}`);
    if (notAFit) lines.push(`- **Not a fit (Hard stop):** ${notAFit}`);
  }
  lines.push('');

  return lines.join('\n');
}
