import React, { useState } from 'react';
import { ResumeData, ResumeEdit, Profile } from '../types';
import { ORIGINAL_RESUME_DATA } from '../mockData';

export function useResumeEdits(setProfile: React.Dispatch<React.SetStateAction<Profile>>) {
  const [originalResume, setOriginalResume] = useState<ResumeData>(ORIGINAL_RESUME_DATA);

  // default tailored resume state loaded initially
  const [tailoredResume, setTailoredResume] = useState<ResumeData>({
    role: "Senior Frontend Engineer",
    company: "TechCorp Industries",
    period: "2020 - Present",
    bullets: [
      "Engineered scalable Single Page Applications (SPAs) utilizing React and Redux architecture for enterprise clients.",
      "Optimized core web vitals through code splitting and lazy loading, reducing Largest Contentful Paint (LCP) by 40% and improving time-to-interactive.",
      "Collaborated seamlessly with cross-functional backend engineering teams to design RESTful APIs.",
      "Mentored a pod of 3 junior developers, establishing CI/CD best practices and conducting rigorous code reviews."
    ]
  });

  // edits track state
  const [edits, setEdits] = useState<ResumeEdit[]>([
    {
      id: "c1",
      heading: "High Impact",
      text: 'Replaced passive "Developed web apps" with industry-standard terminology "Engineered SPAs".',
      originalText: "Developed web applications using React.",
      suggestedText: "Engineered scalable Single Page Applications (SPAs)",
      atsLogic: "Target JD heavily indexes for 'Single Page Applications' and 'Architecture'.",
      accepted: false
    },
    {
      id: "c2",
      heading: "Metrics Added",
      text: "Quantified performance improvements.",
      originalText: "Improved system performance and load times.",
      suggestedText: "reducing Largest Contentful Paint (LCP) by 40%",
      atsLogic: "Parsers prioritize numerical values associated with action verbs (reduced by 40%).",
      accepted: false
    },
    {
      id: "c3",
      heading: "Leadership",
      text: "Elevated management language to reflect modern agile team structures.",
      originalText: "Managed a team of 3 junior developers.",
      suggestedText: "Mentored a pod of 3 junior developers",
      atsLogic: "Senior roles require explicit demonstration of mentorship and procedural oversight (CI/CD).",
      accepted: false
    }
  ]);

  // Handle single edit acceptance
  const handleAcceptEdit = (id: string) => {
    setEdits(prev => prev.map(e => {
      if (e.id === id) return { ...e, accepted: true };
      return e;
    }));
    
    // Increment score briefly
    setProfile(prev => ({
      ...prev,
      readinessScore: Math.min(100, prev.readinessScore + 3)
    }));
  };

  // Handle single edit rejection
  const handleRejectEdit = (id: string, bulletIndex: number) => {
    // Revert that specific bullet to original
    const edit = edits.find(e => e.id === id);
    if (edit) {
      setTailoredResume(prev => {
        const updatedBullets = [...prev.bullets];
        if (updatedBullets[bulletIndex]) {
          updatedBullets[bulletIndex] = updatedBullets[bulletIndex].replace(edit.suggestedText, edit.originalText);
        }
        return { ...prev, bullets: updatedBullets };
      });
    }

    setEdits(prev => prev.filter(e => e.id !== id));
  };

  // Accept all drafts
  const handleAcceptAll = () => {
    setEdits(prev => prev.map(e => ({ ...e, accepted: true })));
    setProfile(prev => ({
      ...prev,
      readinessScore: Math.min(100, prev.readinessScore + 10)
    }));
  };

  // Reject all drafts
  const handleRejectAll = () => {
    // Revert all bullets to original values where edit was not accepted yet
    setTailoredResume(prev => {
      let updatedBullets = [...prev.bullets];
      edits.forEach((edit, idx) => {
        if (!edit.accepted && updatedBullets[idx]) {
          updatedBullets[idx] = updatedBullets[idx].replace(edit.suggestedText, edit.originalText);
        }
      });
      return { ...prev, bullets: updatedBullets };
    });

    setEdits([]);
  };

  // Real-time AI rewrite leveraging the server endpoint!
  const handleRetailor = async (jobTitle: string) => {
    try {
      const response = await fetch('/api/tailor/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalResume: originalResume,
          jobTitle: jobTitle
        })
      });

      const data = await response.json();
      if (data.bullets) {
        setTailoredResume({
          role: data.role || jobTitle,
          company: data.company || originalResume.company,
          period: data.period || originalResume.period,
          bullets: data.bullets
        });
      }
      if (data.edits) {
        setEdits(data.edits.map((e: any) => ({ ...e, accepted: false })));
      }
    } catch (err) {
      console.error(err);
    }
  };

  return {
    originalResume,
    setOriginalResume,
    tailoredResume,
    edits,
    handleAcceptEdit,
    handleRejectEdit,
    handleAcceptAll,
    handleRejectAll,
    handleRetailor
  };
}
