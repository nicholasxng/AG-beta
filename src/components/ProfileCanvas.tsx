import React from 'react';
import { UserProfile } from '../agents/onboardingWorkflow';

interface ProfileCanvasProps {
  profile: UserProfile;
}

export function ProfileCanvas({ profile }: ProfileCanvasProps) {
  if (profile.status === 'PENDING') {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px] text-brand-on-surface-variant font-['Epilogue',sans-serif]">
        Waiting for resume upload...
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto p-6 font-['Epilogue',sans-serif] bg-brand-background text-brand-on-background">
      <h1 className="text-4xl font-semibold mb-8 text-brand-on-background">Your Profile Canvas</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Next Role (Hero) */}
        <div className="col-span-1 md:col-span-3 bg-brand-primary-container rounded-2xl p-6 shadow-sm border border-brand-outline-variant">
          <h2 className="text-sm font-bold tracking-wider uppercase text-brand-primary mb-2">Desired Next Role</h2>
          <p className="text-2xl font-medium text-brand-on-primary-container leading-snug">
            {profile.nextRole || 'Analyzing...'}
          </p>
        </div>

        {/* Experience */}
        <div className="col-span-1 md:col-span-2 bg-brand-surface rounded-2xl p-6 shadow-sm border border-brand-outline-variant">
          <h2 className="text-sm font-bold tracking-wider uppercase text-brand-on-surface-variant mb-4">
            Professional Experience
          </h2>
          <div className="text-brand-on-surface-variant whitespace-pre-wrap leading-relaxed">
            {typeof profile.experience === 'string'
              ? profile.experience
              : Array.isArray(profile.experience)
                ? profile.experience.map((e) => `${e.role} at ${e.company} (${e.period})`).join('\n')
                : 'Analyzing...'}
          </div>
        </div>

        {/* Skills */}
        <div className="col-span-1 bg-brand-surface rounded-2xl p-6 shadow-sm border border-brand-outline-variant">
          <h2 className="text-sm font-bold tracking-wider uppercase text-brand-on-surface-variant mb-4">Core Skills</h2>
          <div className="flex flex-wrap gap-2">
            {profile.skills && profile.skills.length > 0 ? (
              profile.skills.map((skill, idx) => (
                <span
                  key={idx}
                  className="px-3 py-1 bg-brand-surface-dim text-brand-on-surface text-sm font-medium rounded-full"
                >
                  {skill}
                </span>
              ))
            ) : (
              <span className="text-brand-on-surface-variant">Analyzing...</span>
            )}
          </div>
        </div>

        {/* Intangibles */}
        <div className="col-span-1 md:col-span-1 bg-brand-surface rounded-2xl p-6 shadow-sm border border-brand-outline-variant">
          <h2 className="text-sm font-bold tracking-wider uppercase text-brand-on-surface-variant mb-4">Intangibles</h2>
          <p className="text-brand-on-surface-variant leading-relaxed">{profile.intangibles || 'Analyzing...'}</p>
        </div>

        {/* Motivations */}
        <div className="col-span-1 md:col-span-2 bg-brand-secondary-container rounded-2xl p-6 shadow-sm border border-brand-outline-variant">
          <h2 className="text-sm font-bold tracking-wider uppercase text-brand-secondary mb-4">Motivations</h2>
          <p className="text-brand-on-secondary-container leading-relaxed">{profile.motivations || 'Analyzing...'}</p>
        </div>
      </div>
    </div>
  );
}
