import React from 'react';
import { UserProfile, Profile } from '../types';
import { Briefcase, Sparkles, Heart, Compass, Award } from 'lucide-react';

interface ProfileCanvasProps {
  profile: Profile | UserProfile;
}

export function ProfileCanvas({ profile }: ProfileCanvasProps) {
  const hasExtractedData = Boolean(
    profile.extractedSummary ||
    (profile.skills && profile.skills.length > 0) ||
    (profile.experience && (typeof profile.experience === 'string' ? profile.experience.trim().length > 0 : profile.experience.length > 0)) ||
    profile.nextRole ||
    profile.intangibles ||
    profile.motivations
  );

  if (!hasExtractedData || profile.status === 'PENDING') {
    if (!hasExtractedData) {
      return (
        <div className="flex flex-col items-center justify-center p-12 bg-brand-surface-lowest border border-dashed border-brand-outline-variant rounded-2xl text-center">
          <div className="w-12 h-12 rounded-full bg-brand-primary-container flex items-center justify-center text-brand-primary mb-3">
            <Briefcase size={22} />
          </div>
          <h3 className="text-base font-semibold text-brand-on-surface mb-1">No Profile Extracted Yet</h3>
          <p className="text-sm text-brand-on-surface-variant max-w-md">
            Upload your resume or chat with your Account Partner to automatically extract your skills, experience, and career motivations.
          </p>
        </div>
      );
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero Card: Desired Next Role & Summary */}
      <div className="bg-brand-primary-container rounded-2xl p-6 border border-brand-outline-variant">
        <div className="flex items-center gap-2 text-brand-primary font-bold text-xs tracking-wider uppercase mb-2">
          <Compass size={16} />
          <span>Target Direction</span>
        </div>
        <h2 className="text-xl font-bold text-brand-on-primary-container mb-2">
          {profile.nextRole || (profile.experience?.[0] as any)?.role || 'Target Role Pending'}
        </h2>
        {profile.extractedSummary && (
          <p className="text-sm text-brand-on-primary-container/90 leading-relaxed mt-2 whitespace-pre-wrap">
            {profile.extractedSummary}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Experience Timeline */}
        <div className="col-span-1 md:col-span-2 bg-brand-surface-lowest rounded-2xl p-6 border border-brand-outline-variant shadow-sm">
          <div className="flex items-center gap-2 text-brand-on-surface-variant font-bold text-xs tracking-wider uppercase mb-4">
            <Briefcase size={16} />
            <span>Professional Experience</span>
          </div>
          <div className="space-y-4">
            {typeof profile.experience === 'string' ? (
              <p className="text-sm text-brand-on-surface-variant leading-relaxed whitespace-pre-wrap">
                {profile.experience}
              </p>
            ) : Array.isArray(profile.experience) && profile.experience.length > 0 ? (
              profile.experience.map((exp: any, idx: number) => (
                <div key={exp.id || idx} className="border-l-2 border-brand-primary/30 pl-4 py-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-sm font-semibold text-brand-on-surface">{exp.role || 'Role'}</h4>
                    <span className="text-xs text-brand-on-surface-variant shrink-0">{exp.period || ''}</span>
                  </div>
                  <div className="text-xs font-medium text-brand-primary mb-1">{exp.company || ''}</div>
                  {exp.aiNote && (
                    <p className="text-xs text-brand-on-surface-variant leading-relaxed">{exp.aiNote}</p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-sm text-brand-on-surface-variant italic">No experience history extracted yet.</p>
            )}
          </div>
        </div>

        {/* Skills Column */}
        <div className="col-span-1 bg-brand-surface-lowest rounded-2xl p-6 border border-brand-outline-variant shadow-sm flex flex-col">
          <div className="flex items-center gap-2 text-brand-on-surface-variant font-bold text-xs tracking-wider uppercase mb-4">
            <Award size={16} />
            <span>Core Skills</span>
          </div>
          <div className="flex flex-wrap gap-1.5 flex-1 content-start">
            {profile.skills && profile.skills.length > 0 ? (
              profile.skills.map((skill, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 bg-brand-surface-container text-brand-on-surface text-xs font-medium rounded-lg border border-brand-outline-variant"
                >
                  {skill}
                </span>
              ))
            ) : (
              <span className="text-xs text-brand-on-surface-variant italic">Skills will appear after resume parsing.</span>
            )}
          </div>
        </div>

        {/* Intangibles */}
        {profile.intangibles && (
          <div className="col-span-1 md:col-span-1 bg-brand-surface-lowest rounded-2xl p-6 border border-brand-outline-variant shadow-sm">
            <div className="flex items-center gap-2 text-brand-on-surface-variant font-bold text-xs tracking-wider uppercase mb-3">
              <Sparkles size={16} className="text-brand-tertiary" />
              <span>Working Style</span>
            </div>
            <p className="text-xs text-brand-on-surface-variant leading-relaxed">{profile.intangibles}</p>
          </div>
        )}

        {/* Motivations */}
        {profile.motivations && (
          <div className={`col-span-1 ${profile.intangibles ? 'md:col-span-2' : 'md:col-span-3'} bg-brand-secondary-container rounded-2xl p-6 border border-brand-outline-variant shadow-sm`}>
            <div className="flex items-center gap-2 text-brand-secondary font-bold text-xs tracking-wider uppercase mb-3">
              <Heart size={16} />
              <span>Motivations & Drivers</span>
            </div>
            <p className="text-xs text-brand-on-secondary-container leading-relaxed">{profile.motivations}</p>
          </div>
        )}
      </div>
    </div>
  );
}

