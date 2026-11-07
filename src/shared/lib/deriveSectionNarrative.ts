import { SearchBrief } from '../types';

export function deriveSectionNarrative(sectionKey: string, brief?: SearchBrief): string | null {
  if (!brief) return null;

  switch (sectionKey) {
    case 'targetSectors': {
      const ideal = brief.targetSectors?.ideal?.map(s => s.text) || [];
      const openTo = brief.targetSectors?.openTo?.map(s => s.text) || [];
      
      if (!ideal.length && !openTo.length) return null;

      let narrative = '';
      if (ideal.length) {
        narrative += `Ideally targeting roles in ${ideal.join(', ')}`;
        if (openTo.length) narrative += `, while remaining open to opportunities in ${openTo.join(', ')}.`;
        else narrative += `.`;
      } else if (openTo.length) {
        narrative += `Open to opportunities in ${openTo.join(', ')}.`;
      }

      return narrative.trim() || null;
    }
    
    case 'targetCompanies': {
      const similarTo = brief.targetCompanies?.similarTo?.map(s => s.text) || [];
      const wouldLike = brief.targetCompanies?.wouldLike?.map(s => s.text) || [];
      const companyStage = brief.targetCompanies?.companyStage?.value;
      
      if (!similarTo.length && !wouldLike.length && !companyStage) return null;

      let narrative = '';
      if (wouldLike.length) {
        narrative += `Looking for opportunities at companies like ${wouldLike.join(', ')}`;
        if (similarTo.length) narrative += ` or similar to ${similarTo.join(', ')}.`;
        else narrative += `.`;
      } else if (similarTo.length) {
        narrative += `Looking for opportunities at companies similar to ${similarTo.join(', ')}.`;
      }
      if (companyStage) {
        narrative += `${narrative ? ' ' : ''}Company stage: ${companyStage}.`;
      }

      return narrative.trim() || null;
    }

    case 'targetJobs': {
      const titles = brief.targetJobs?.exampleRoleTitles?.map(s => s.text) || [];
      
      if (!titles.length) return null;

      return `Targeting roles such as ${titles.join(', ')}.`;
    }

    case 'location': {
      const mustHave = brief.location?.mustHave?.map(s => s.text) || [];
      const wouldLike = brief.location?.wouldLike?.map(s => s.text) || [];
      
      if (!mustHave.length && !wouldLike.length) return null;

      let narrative = '';
      if (mustHave.length) {
        narrative += `Must be located in or support ${mustHave.join(', ')}.`;
      } else if (wouldLike.length) {
        narrative += `Prefers locations including ${wouldLike.join(', ')}.`;
      }

      return narrative.trim() || null;
    }

    case 'compensation': {
      const expected = brief.compensation?.expected?.map(s => s.text) || [];
      
      if (!expected.length) return null;

      return `Expected compensation is around ${expected.join(' or ')}.`;
    }

    case 'skillsAndTools': {
      const wantsToWorkWith = brief.skillsAndTools?.wantsToWorkWith?.map(s => s.text) || [];
      
      if (!wantsToWorkWith.length) return null;

      return `Strongly prefers working with ${wantsToWorkWith.join(', ')}.`;
    }

    case 'fitCalibration': {
      // Fit calibration is strictly a graded bullet list with no prose narrative (1:1 spec parity)
      return null;
    }

    default:
      return null;
  }
}
