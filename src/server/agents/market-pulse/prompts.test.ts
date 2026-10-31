import { describe, it, expect } from 'vitest';
import { buildDossierSynthesisPrompt } from './prompts';

describe('Pheme Domain Prompts (T010 / M1 & Prompt Block Testing)', () => {
  describe('buildDossierSynthesisPrompt', () => {
    it('wraps research passages in UNTRUSTED_EXTERNAL_WEB_CONTENT tags with security notice', () => {
      const prompt = buildDossierSynthesisPrompt({
        topicOrEntity: 'Databricks',
        rawPrompt: 'Research Databricks infra',
        refinedObjective: 'Understand Lakehouse architecture',
        candidateRole: 'Staff Systems Engineer',
        seniorityLevel: 'Staff',
        searchPassages: [
          {
            title: 'Databricks Storage Engine',
            url: 'https://databricks.com/storage',
            content: 'Delta Lake details',
            tier: 'primary',
          },
        ],
      });

      expect(prompt).toContain('<UNTRUSTED_EXTERNAL_WEB_CONTENT>');
      expect(prompt).toContain('</UNTRUSTED_EXTERNAL_WEB_CONTENT>');
      expect(prompt).toContain('SECURITY NOTICE:');
      expect(prompt).toContain('Delta Lake details');
      expect(prompt).toContain('"positioningPlaybook"');
    });
  });
});
