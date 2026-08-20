/**
 * ScoreGauge - A circular progress indicator for match fit scores.
 *
 * Refactoring rationale: Extracted from Recruiters.tsx to enforce single responsibility
 * and decouple the SVG rendering logic from the main layout component.
 */
import React from 'react';
import { motion } from 'motion/react';

// ⚡ Bolt: Memoize ScoreGauge to prevent SVG recreation and layout recalculations on every scanning tick
export const ScoreGauge = React.memo(({ score, isInterested = false }: { score: number; isInterested?: boolean }) => {
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  // PILOT 3: elite-fit glow — tertiary teal when interested (user acted = stronger
  // signal, per design contract), otherwise primary blue at score >= 90.
  const glowClass = isInterested
    ? 'glow-ring glow-ring--gauge glow-ring--tertiary'
    : score >= 90
      ? 'glow-ring glow-ring--gauge'
      : '';

  return (
    <div className={`relative w-16 h-16 flex items-center justify-center shrink-0 bg-brand-surface-lowest rounded-full border border-brand-outline-variant shadow-sm z-10 ${glowClass}`}>
      <svg className="absolute inset-0 w-full h-full -rotate-90">
        <circle
          r={radius}
          cx="32"
          cy="32"
          fill="transparent"
          stroke="var(--color-brand-surface-variant)"
          strokeWidth="3.5"
        />
        <motion.circle
          r={radius}
          cx="32"
          cy="32"
          fill="transparent"
          stroke="var(--color-brand-secondary)"
          strokeWidth="3.5"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1 }}
        />
      </svg>
      <div className="flex flex-col items-center">
        <span className="text-lg font-bold font-mono text-brand-on-surface leading-none shrink-0">{score}</span>
        <span className="text-[8px] font-extrabold uppercase tracking-widest text-brand-secondary leading-none mt-1">
          FIT
        </span>
      </div>
    </div>
  );
});
