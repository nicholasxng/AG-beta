import React from 'react';
import { UserProfile } from '../agents/onboardingWorkflow';

interface ProfileCanvasProps {
  profile: UserProfile;
}

export function ProfileCanvas({ profile }: ProfileCanvasProps) {
  if (profile.status === 'PENDING') {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px] text-[#4b4644] font-['Epilogue',sans-serif]">
        Waiting for resume upload...
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto p-6 font-['Epilogue',sans-serif] bg-[#fcf9f8] text-[#1d1b1a]">
      <h1 className="text-4xl font-semibold mb-8 text-[#1d1b1a]">Your Profile Canvas</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Next Role (Hero) */}
        <div className="col-span-1 md:col-span-3 bg-[#ffe0ab] rounded-2xl p-6 shadow-sm border border-[#e5e1e1]">
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#6c5d3f] mb-2">Desired Next Role</h2>
          <p className="text-2xl font-medium text-[#261a00] leading-snug">
            {profile.nextRole || 'Analyzing...'}
          </p>
        </div>

        {/* Experience */}
        <div className="col-span-1 md:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-[#e5e1e1]">
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#7c7673] mb-4">Professional Experience</h2>
          <div className="text-[#4b4644] whitespace-pre-wrap leading-relaxed">
            {profile.experience || 'Analyzing...'}
          </div>
        </div>

        {/* Skills */}
        <div className="col-span-1 bg-white rounded-2xl p-6 shadow-sm border border-[#e5e1e1]">
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#7c7673] mb-4">Core Skills</h2>
          <div className="flex flex-wrap gap-2">
            {profile.skills && profile.skills.length > 0 ? (
              profile.skills.map((skill, idx) => (
                <span
                  key={idx}
                  className="px-3 py-1 bg-[#f1eded] text-[#1d1b1a] text-sm font-medium rounded-full"
                >
                  {skill}
                </span>
              ))
            ) : (
              <span className="text-[#4b4644]">Analyzing...</span>
            )}
          </div>
        </div>

        {/* Intangibles */}
        <div className="col-span-1 md:col-span-1 bg-white rounded-2xl p-6 shadow-sm border border-[#e5e1e1]">
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#7c7673] mb-4">Intangibles</h2>
          <p className="text-[#4b4644] leading-relaxed">
            {profile.intangibles || 'Analyzing...'}
          </p>
        </div>

        {/* Motivations */}
        <div className="col-span-1 md:col-span-2 bg-[#f6e1bb] rounded-2xl p-6 shadow-sm border border-[#e5e1e1]">
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#6c5d3f] mb-4">Motivations</h2>
          <p className="text-[#251a04] leading-relaxed">
            {profile.motivations || 'Analyzing...'}
          </p>
        </div>
      </div>
    </div>
  );
}
