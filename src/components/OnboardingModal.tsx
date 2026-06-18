import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowRight, ArrowLeft, FileText, Briefcase, BarChart, Edit3, Send } from 'lucide-react';

const steps = [
  {
    id: 1,
    title: 'Ingest your job lead',
    description: 'We connect to your Google Sheet to pull in the latest roles you are interested in.',
    icon: <Briefcase className="w-12 h-12 text-[#dfa129]" />
  },
  {
    id: 2,
    title: 'Download your resume',
    description: 'We read your background from a Google Doc to understand your entire professional history.',
    icon: <FileText className="w-12 h-12 text-[#dfa129]" />
  },
  {
    id: 3,
    title: 'Feedback pros and cons',
    description: 'Our AI agents evaluate your fit for the role, identifying exact matches and potential gaps.',
    icon: <BarChart className="w-12 h-12 text-[#dfa129]" />
  },
  {
    id: 4,
    title: 'Edit your resume',
    description: 'A tailored version of your resume is generated, highlighting the specific skills the job demands.',
    icon: <Edit3 className="w-12 h-12 text-[#dfa129]" />
  },
  {
    id: 5,
    title: 'Apply for you',
    description: 'We map your newly tailored resume to the application fields so you are ready to submit immediately.',
    icon: <Send className="w-12 h-12 text-[#dfa129]" />
  }
];

interface OnboardingModalProps {
  onClose: () => void;
}

export function OnboardingModal({ onClose }: OnboardingModalProps) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const step = steps[currentStepIndex];
  const isLastStep = currentStepIndex === steps.length - 1;
  const isFirstStep = currentStepIndex === 0;

  const handleNext = () => {
    if (isLastStep) {
      onClose();
    } else {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (!isFirstStep) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl bg-[#fcf9f8] text-[#1d1b1a] font-['Epilogue',sans-serif]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#e5e1e1]">
          <span className="text-xs font-bold tracking-wider uppercase text-[#7c7673]">
            Getting Started ({currentStepIndex + 1}/{steps.length})
          </span>
          <button
            onClick={onClose}
            className="p-2 text-[#4b4644] hover:text-[#1d1b1a] hover:bg-[#ebe7e7] rounded-full transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-8 min-h-[300px] flex flex-col items-center justify-center text-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={step.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center space-y-6"
            >
              <div className="flex items-center justify-center w-24 h-24 bg-[#ffe0ab] rounded-full">
                {step.icon}
              </div>
              <div className="space-y-3">
                <h2 id="onboarding-title" className="text-2xl font-semibold text-[#1d1b1a]">
                  {step.title}
                </h2>
                <p className="text-base text-[#4b4644] leading-relaxed max-w-md">
                  {step.description}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between p-6 bg-[#f6f3f2] border-t border-[#e5e1e1]">
          <button
            onClick={handleBack}
            disabled={isFirstStep}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors ${
              isFirstStep
                ? 'opacity-0 cursor-default'
                : 'text-[#4b4644] hover:text-[#1d1b1a]'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          
          <div className="flex gap-1">
            {steps.map((_, idx) => (
              <div
                key={idx}
                className={`w-2 h-2 rounded-full transition-colors ${
                  idx === currentStepIndex ? 'bg-[#dfa129]' : 'bg-[#dcd9d9]'
                }`}
              />
            ))}
          </div>

          <button
            onClick={handleNext}
            className="flex items-center gap-2 px-6 py-2.5 bg-[#dfa129] hover:bg-[#6c5d3f] text-white text-sm font-semibold rounded-lg transition-colors shadow-sm"
          >
            {isLastStep ? 'Get Started' : 'Next'}
            {!isLastStep && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
