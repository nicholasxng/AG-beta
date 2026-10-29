import { useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  ArrowLeft,
  Phone,
  FileText,
  Compass,
  Search,
  Briefcase,
  GraduationCap,
  BarChart,
  HelpCircle,
  Play,
  Square,
  Upload,
} from 'lucide-react';
import { LoadingAnimation } from './LoadingAnimation';
import { useOnboardingUpload, Step } from '../hooks/useOnboardingUpload';

interface OnboardingModalProps {
  onComplete?: (threadId: string, profile?: any) => void;
}

export function OnboardingModal({ onComplete }: OnboardingModalProps) {
  const [intent, setIntent] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Intent Options
  const intentOptions = useMemo(
    () => [
      { id: 'find_role', label: 'Find a new role', icon: <Search size={16} /> },
      { id: 'discuss_job', label: 'Discuss a job I saw', icon: <Briefcase size={16} /> },
      { id: 'improve_cv', label: 'Improve my CV', icon: <FileText size={16} /> },
      { id: 'coaching', label: 'Career coaching', icon: <GraduationCap size={16} /> },
      { id: 'market_value', label: 'Know my market value', icon: <BarChart size={16} /> },
      { id: 'not_sure', label: 'Not sure yet', icon: <HelpCircle size={16} /> },
    ],
    [],
  );

  const { step, setStep, error, warning, handleFileChange, handleFinish } = useOnboardingUpload({
    intent,
    intentOptions,
    onComplete,
  });

  // Stable waveform heights — generated once, not on every render
  const waveformHeights = useMemo(() => Array.from({ length: 20 }, () => Math.random() * 24 + 4), []);

  const renderLeftContent = () => {
    switch (step) {
      case 'welcome':
        return (
          <div className="flex flex-col items-center text-center max-w-md mx-auto mt-20">
            <div className="w-32 h-32 bg-brand-surface-container flex items-center justify-center mb-8 relative">
              <span className="text-4xl font-bold font-mono">A</span>
            </div>
            <p className="text-[17px] text-gray-800 dark:text-brand-on-surface leading-relaxed mb-8">
              Hey I'm Atlas. Here to help you find and land a job you'll love. Let's get the admin out of the way first,
              it'll only take a minute.
            </p>
            <button
              onClick={() => setStep('intent')}
              className="bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface px-6 py-3 rounded-md font-medium flex items-center gap-2 transition-colors"
            >
              Get started <ArrowRight size={16} />
            </button>
          </div>
        );

      case 'intent':
        return (
          <div className="max-w-md mx-auto w-full">
            <h2 className="text-2xl font-semibold mb-8 text-brand-on-surface">What would you like help with?</h2>
            <div className="grid grid-cols-2 gap-3 mb-8">
              {intentOptions.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setIntent(opt.id)}
                  className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${
                    intent === opt.id
                      ? 'border-brand-primary bg-brand-primary-container text-brand-on-primary-container shadow-sm'
                      : 'border-brand-outline-variant hover:border-gray-300 dark:hover:border-brand-outline text-gray-700 dark:text-brand-on-surface'
                  }`}
                >
                  <span className={intent === opt.id ? 'text-brand-primary' : 'text-brand-outline'}>{opt.icon}</span>
                  <span className="text-[14px] font-medium leading-tight">{opt.label}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-center">
              <button
                onClick={() => setStep('upload')}
                disabled={!intent}
                className="bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface px-10 py-3 rounded-md font-medium disabled:opacity-50 transition-colors w-full sm:w-auto"
              >
                Next
              </button>
            </div>
          </div>
        );

      case 'upload':
        return (
          <div className="max-w-md mx-auto w-full">
            <h2 className="text-2xl font-semibold mb-4 text-brand-on-surface">Got a resume to hand?</h2>
            <p className="text-[14px] text-gray-500 dark:text-brand-on-surface-variant mb-6">
              This step is optional, you can always upload one later. So that you know, your resume helps me match you
              with better opportunities.
            </p>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 dark:border-brand-outline hover:border-blue-500 dark:hover:border-brand-primary hover:bg-brand-primary-container rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors mb-6"
            >
              <Upload className="w-8 h-8 text-brand-outline mb-3" />
              <span className="text-[15px] font-medium text-gray-700 dark:text-brand-on-surface">
                Choose or drag PDF file
              </span>
            </div>

            {error && (
              <p className="text-sm text-brand-error mb-4 text-center">
                {error === 'EXTRACTION_FAILED' ? 'Failed to extract resume details.' : error}
              </p>
            )}

            {warning && <p className="text-sm text-brand-error mb-4 text-center">{warning}</p>}

            <div className="flex flex-col gap-3">
              {error === 'EXTRACTION_FAILED' || warning ? (
                <>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Try Again
                  </button>
                  <button
                    onClick={() => handleFinish()}
                    className="bg-brand-primary hover:bg-blue-700 dark:hover:bg-brand-primary/90 text-white px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Enter Manually
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-brand-surface-container hover:bg-brand-surface-high text-brand-on-surface px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Upload CV
                  </button>
                  <button
                    onClick={() => handleFinish()}
                    className="bg-transparent text-gray-500 dark:text-brand-on-surface-variant hover:text-brand-on-surface px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Skip for now
                  </button>
                </>
              )}
            </div>
          </div>
        );

      case 'loading':
        return (
          <div className="flex flex-col items-center justify-center h-full">
            <LoadingAnimation size="lg" label="Getting everything ready..." />
          </div>
        );

      case 'voicemail':
        return (
          <div className="max-w-md mx-auto w-full mt-20 text-center">
            <div className="inline-flex items-center gap-2 bg-brand-surface-container px-4 py-2 rounded-full mb-8">
              <div className="w-6 h-6 rounded bg-black dark:bg-brand-surface-high flex items-center justify-center shrink-0">
                <span className="text-white text-[10px] font-bold">A</span>
              </div>
              <span className="text-[13px] font-medium">You have a new voicemail from Atlas!</span>
            </div>

            <div className="bg-white dark:bg-brand-surface-lowest border border-gray-200 dark:border-brand-outline-variant rounded-2xl p-6 shadow-sm mb-8 relative">
              {/* Mock Audio Player */}
              <div className="flex items-center gap-4 mb-4">
                <button
                  aria-label="Play voicemail"
                  className="w-10 h-10 rounded-full bg-brand-primary flex items-center justify-center text-white shrink-0 shadow-sm hover:bg-blue-700 dark:hover:bg-brand-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                  <Play fill="white" size={18} className="ml-1" />
                </button>
                <div className="flex-1 flex items-center gap-1 opacity-50">
                  {/* Fake waveform */}
                  {waveformHeights.map((h, i) => (
                    <div key={i} className="w-1.5 bg-brand-outline rounded-full" style={{ height: `${h}px` }} />
                  ))}
                </div>
              </div>
              <div className="text-[14px] text-brand-on-surface-variant font-medium text-left">
                Hi There, I'm Atlas, your career agent from Atlas...
              </div>
            </div>

            <div className="flex flex-col gap-3 items-center">
              <button className="flex items-center justify-center gap-2 w-full max-w-[250px] bg-white dark:bg-brand-surface-lowest border border-gray-300 dark:border-brand-outline hover:bg-gray-50 dark:hover:bg-brand-surface-container text-brand-on-surface px-6 py-3 rounded-full font-medium transition-colors shadow-sm">
                <Phone size={16} /> Jump on a call with Atlas
              </button>
              <button
                onClick={() => handleFinish()}
                className="text-[13px] text-gray-500 dark:text-brand-on-surface-variant hover:text-brand-on-surface transition-colors underline decoration-transparent hover:decoration-brand-outline underline-offset-4 mt-2"
              >
                or continue in chat
              </button>
            </div>
          </div>
        );
    }
  };

  const renderRightIcon = () => {
    switch (step) {
      case 'welcome':
        return (
          <div className="text-[#c1b5a5] dark:text-brand-on-surface-variant">
            <Square size={120} strokeWidth={1} />
          </div>
        ); // Placeholder
      case 'intent':
        return <Compass size={160} strokeWidth={0.5} className="text-[#a59f98] dark:text-brand-on-surface-variant" />;
      case 'upload':
      case 'loading':
        return <FileText size={160} strokeWidth={0.5} className="text-[#a59f98] dark:text-brand-on-surface-variant" />;
      case 'voicemail':
        return (
          <div className="text-[#c1b5a5] dark:text-brand-on-surface-variant">
            <Play size={120} strokeWidth={1} />
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex bg-white dark:bg-brand-surface font-['Epilogue',sans-serif]">
      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".pdf,application/pdf"
        className="hidden"
      />

      {/* Skip affordance — welcome and intent are the only steps with no other
          exit. Upload and voicemail already offer "Skip for now" / "continue in
          chat", so adding one there would duplicate it.
          Uses handleFinish so an empty thread is initialised before the modal
          closes; dismissing without a thread would leave chat unusable. */}
      {(step === 'welcome' || step === 'intent') && (
        <button
          onClick={() => void handleFinish()}
          className="absolute top-6 right-6 z-10 px-4 py-2 text-[13px] font-medium text-gray-500 dark:text-brand-on-surface-variant hover:text-brand-on-surface transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          Skip for now
        </button>
      )}

      {/* LEFT PANEL */}
      <div className="flex-1 flex flex-col relative h-full overflow-y-auto">
        {/* Back Button / Top bar */}
        <div className="p-8 absolute top-0 left-0">
          {step !== 'welcome' && step !== 'loading' && step !== 'voicemail' && (
            <button
              onClick={() => {
                const steps: Step[] = ['welcome', 'intent', 'upload'];
                const idx = steps.indexOf(step);
                if (idx > 0) setStep(steps[idx - 1]);
              }}
              className="flex items-center gap-2 text-[14px] text-gray-500 dark:text-brand-on-surface-variant hover:text-brand-on-surface transition-colors"
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          {(step === 'intent' || step === 'upload') && (
            <div className="w-8 h-8 rounded bg-brand-surface-container flex items-center justify-center mt-6">
              <span className="text-gray-500 dark:text-brand-on-surface-variant text-[10px] font-bold">A</span>
            </div>
          )}
        </div>

        {/* Dynamic Left Content */}
        <div className="flex-1 flex items-center justify-center p-8 mt-16 sm:mt-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="w-full flex justify-center"
            >
              {renderLeftContent()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* RIGHT PANEL */}
      <div className="hidden lg:flex flex-1 bg-brand-surface-variant items-center justify-center border-l border-gray-200 dark:border-brand-outline-variant transition-colors duration-500">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
          >
            {renderRightIcon()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
