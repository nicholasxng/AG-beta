import { SearchBrief } from '../types';

export function deriveSectionNarrative(sectionKey: string, brief?: SearchBrief): string | null {
  if (!brief) return null;

  switch (sectionKey) {
    case 'targetSectors': {
      const ideal = brief.targetSectors?.ideal?.map(s => s.text) || [];
      const openTo = brief.targetSectors?.openTo?.map(s => s.text) || [];
      const exclusions = brief.targetSectors?.exclusions?.map(s => s.text) || [];
      
      if (!ideal.length && !openTo.length && !exclusions.length) return null;

      let narrative = '';
      if (ideal.length) {
        narrative += `Ideally targeting roles in ${ideal.join(', ')}`;
        if (openTo.length) narrative += `, while remaining open to opportunities in ${openTo.join(', ')}.`;
        else narrative += `.`;
      } else if (openTo.length) {
        narrative += `Open to opportunities in ${openTo.join(', ')}.`;
      }

      if (exclusions.length) {
        narrative += ` Strictly excluding roles in ${exclusions.join(', ')}.`;
      }

      return narrative.trim() || null;
    }
    
    case 'targetCompanies': {
      const similarTo = brief.targetCompanies?.similarTo?.map(s => s.text) || [];
      const wouldLike = brief.targetCompanies?.wouldLike?.map(s => s.text) || [];
      const exclusions = brief.targetCompanies?.exclusions?.map(s => s.text) || [];
      
      if (!similarTo.length && !wouldLike.length && !exclusions.length) return null;

      let narrative = '';
      if (wouldLike.length) {
        narrative += `Looking for opportunities at companies like ${wouldLike.join(', ')}`;
        if (similarTo.length) narrative += ` or similar to ${similarTo.join(', ')}.`;
        else narrative += `.`;
      } else if (similarTo.length) {
        narrative += `Looking for opportunities at companies similar to ${similarTo.join(', ')}.`;
      }

      if (exclusions.length) {
        narrative += ` Will not consider ${exclusions.join(', ')}.`;
      }

      return narrative.trim() || null;
    }

    case 'targetJobs': {
      const titles = brief.targetJobs?.exampleRoleTitles?.map(s => s.text) || [];
      const levelFloor = brief.targetJobs?.levelFloor?.value;
      const exclusions = brief.targetJobs?.exclusions?.map(s => s.text) || [];
      
      if (!titles.length && !levelFloor && !exclusions.length) return null;

      let narrative = '';
      if (titles.length) {
        narrative += `Targeting roles such as ${titles.join(', ')}.`;
      }
      
      if (levelFloor) {
        narrative += ` The strict level floor is ${levelFloor}, with no exceptions for down-leveling.`;
      }

      if (exclusions.length) {
        narrative += ` Roles including ${exclusions.join(', ')} are not a fit.`;
      }

      return narrative.trim() || null;
    }

    case 'location': {
      const mustHave = brief.location?.mustHave?.map(s => s.text) || [];
      const wouldLike = brief.location?.wouldLike?.map(s => s.text) || [];
      const exclusions = brief.location?.exclusions?.map(s => s.text) || [];
      
      if (!mustHave.length && !wouldLike.length && !exclusions.length) return null;

      let narrative = '';
      if (mustHave.length) {
        narrative += `Must be located in or support ${mustHave.join(', ')}.`;
      } else if (wouldLike.length) {
        narrative += `Prefers locations including ${wouldLike.join(', ')}.`;
      }

      if (exclusions.length) {
        narrative += ` Cannot accommodate roles in ${exclusions.join(', ')}.`;
      }

      return narrative.trim() || null;
    }

    case 'compensation': {
      const minimum = brief.compensation?.minimum?.value;
      const expected = brief.compensation?.expected?.map(s => s.text) || [];
      
      if (!minimum && !expected.length) return null;

      let narrative = '';
      if (expected.length) {
        narrative += `Expected compensation is around ${expected.join(' or ')}.`;
      }
      
      if (minimum) {
        narrative += ` The absolute minimum baseline is ${minimum}.`;
      }

      return narrative.trim() || null;
    }

    case 'skillsAndTools': {
      const wantsToWorkWith = brief.skillsAndTools?.wantsToWorkWith?.map(s => s.text) || [];
      const exclusions = brief.skillsAndTools?.exclusions?.map(s => s.text) || [];
      
      if (!wantsToWorkWith.length && !exclusions.length) return null;

      let narrative = '';
      if (wantsToWorkWith.length) {
        narrative += `Strongly prefers working with ${wantsToWorkWith.join(', ')}.`;
      }

      if (exclusions.length) {
        narrative += ` Wants to avoid roles centered around ${exclusions.join(', ')}.`;
      }

      return narrative.trim() || null;
    }

    case 'fitCalibration': {
      // Fit calibration is strictly a graded bullet list with no prose narrative (1:1 spec parity)
      return null;
    }

    default:
      return null;
  }
}
