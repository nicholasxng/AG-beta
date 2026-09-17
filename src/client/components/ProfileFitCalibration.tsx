/**
 * ProfileFitCalibration
 * Extracted from ProfileView.tsx to enforce single responsibility and simplify the main layout component.
 */
import React from 'react';
import { Sparkles, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { SearchBrief } from '../types';

interface ProfileFitCalibrationProps {
  fitExcellent: SearchBrief['fitCalibration']['excellent'];
  fitGood: SearchBrief['fitCalibration']['good'];
  fitBorderline: SearchBrief['fitCalibration']['borderline'];
  fitNotAFit: SearchBrief['fitCalibration']['notAFit'];
}

// ⚡ Bolt: Wrapped ProfileFitCalibration in React.memo to isolate its renders from the heavy ProfileView parent.
export const ProfileFitCalibration: React.FC<ProfileFitCalibrationProps> = React.memo(({
  fitExcellent,
  fitGood,
  fitBorderline,
  fitNotAFit,
}) => {
  return (
    <section className="bg-brand-surface-lowest dark:bg-brand-surface border border-gray-200 dark:border-brand-outline-variant rounded-xl p-6 shadow-xs space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles size={16} className="text-brand-primary shrink-0" />
        <h3 className="text-[15px] font-semibold text-brand-on-surface">Fit & Culture Calibration</h3>
      </div>

      {/* Excellent */}
      {fitExcellent.length > 0 && (
        <div className="p-3.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60">
          <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold text-[13px] mb-2">
            <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
            <span>Excellent Match</span>
          </div>
          <ul className="space-y-1.5 text-[13px] text-emerald-900/90 dark:text-emerald-200 leading-relaxed">
            {fitExcellent.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-emerald-500 mt-1">•</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Good */}
      {fitGood.length > 0 && (
        <div className="p-3.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-800/60">
          <div className="flex items-center gap-1.5 text-blue-800 dark:text-blue-300 font-semibold text-[13px] mb-2">
            <CheckCircle2 size={14} className="text-blue-600 dark:text-blue-400" />
            <span>Good Match</span>
          </div>
          <ul className="space-y-1.5 text-[13px] text-blue-900/90 dark:text-blue-200 leading-relaxed">
            {fitGood.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-blue-500 mt-1">•</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Borderline */}
      {fitBorderline.length > 0 && (
        <div className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60">
          <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-semibold text-[13px] mb-2">
            <HelpCircle size={14} className="text-amber-600 dark:text-amber-400" />
            <span>Borderline / Trade-offs</span>
          </div>
          <ul className="space-y-1.5 text-[13px] text-amber-900/90 dark:text-amber-200 leading-relaxed">
            {fitBorderline.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-amber-500 mt-1">•</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Not a Fit */}
      {fitNotAFit.length > 0 && (
        <div className="p-3.5 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-800/60">
          <div className="flex items-center gap-1.5 text-rose-800 dark:text-rose-300 font-semibold text-[13px] mb-2">
            <XCircle size={14} className="text-rose-600 dark:text-rose-400" />
            <span>Not a Fit (Hard Stop)</span>
          </div>
          <ul className="space-y-1.5 text-[13px] text-rose-900/90 dark:text-rose-200 leading-relaxed">
            {fitNotAFit.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-rose-500 mt-1">•</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
});
