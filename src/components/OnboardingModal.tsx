import React, { useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, ArrowLeft, Phone, 
  FileText, Compass, Search, Briefcase, GraduationCap, 
  BarChart, HelpCircle, Play, Square, Upload
} from 'lucide-react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth } from '../lib/auth';
import { storage } from '../lib/firebase';
import { uploadResumeApi, initOnboardingThreadApi } from '../lib/apiClient';
import { LoadingAnimation } from './LoadingAnimation';

interface OnboardingModalProps {
  onClose: () => void;
  onComplete?: (threadId: string, profile?: any) => void;
}

type Step = 'welcome' | 'intent' | 'upload' | 'loading' | 'voicemail';

export function OnboardingModal({ onClose, onComplete }: OnboardingModalProps) {
  const [step, setStep] = useState<Step>('welcome');
  const [intent, setIntent] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadResult, setUploadResult] = useState<{ thread_id: string; profile?: any } | null>(null);

  const [error, setError] = useState<string | null>(null);

  // Intent Options
  const intentOptions = [
    { id: 'find_role', label: 'Find a new role', icon: <Search size={16} /> },
    { id: 'discuss_job', label: 'Discuss a job I saw', icon: <Briefcase size={16} /> },
    { id: 'improve_cv', label: 'Improve my CV', icon: <FileText size={16} /> },
    { id: 'coaching', label: 'Career coaching', icon: <GraduationCap size={16} /> },
    { id: 'market_value', label: 'Know my market value', icon: <BarChart size={16} /> },
    { id: 'not_sure', label: 'Not sure yet', icon: <HelpCircle size={16} /> },
  ];


  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('File is too large. Please upload a file smaller than 10MB.');
      return;
    }

    const validTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!validTypes.includes(file.type) && !file.name.endsWith('.docx') && !file.name.endsWith('.pdf')) {
      setError('Invalid file type. Please upload a PDF or DOCX file.');
      return;
    }

    setStep('loading');
    setError(null);

    try {
      // 1. Upload to Firebase Storage (AGY-67 Option A)
      const userId = auth.currentUser?.uid || 'anonymous';
      const storageRef = ref(storage, `resumes/${userId}/latest_resume`);
      await uploadBytes(storageRef, file);
      const resumeStorageUrl = await getDownloadURL(storageRef);

      // 2. Pass the URL to the backend
      const intentLabel = intentOptions.find(o => o.id === intent)?.label;
      const threadId = auth.currentUser?.uid || 'anonymous';
      const data = await uploadResumeApi(resumeStorageUrl, file.type, intentLabel, threadId);
      // Wait an extra second for smooth UX
      await new Promise(r => setTimeout(r, 1000));
      
      setUploadResult(data);
      setStep('voicemail');
    } catch (err: any) {
      setError(err.message || 'Failed to upload resume');
      setStep('upload'); // Go back to upload step on error
    }
  };

  const handleFinish = async () => {
    if (onComplete && uploadResult?.thread_id) {
      onComplete(uploadResult.thread_id, uploadResult.profile);
    } else if (onComplete) {
      // Fallback: user skipped upload. Initialize an empty LangGraph thread.
      try {
        setStep('loading');
        const intentLabel = intentOptions.find(o => o.id === intent)?.label;
        const threadId = auth.currentUser?.uid || 'anonymous';
        const data = await initOnboardingThreadApi(intentLabel, threadId);
        onComplete(data.thread_id, data.profile);
      } catch (err) {
        console.error("Failed to init thread", err);
        onComplete('test-thread', {});
      }
    }
  };

  // Stable waveform heights — generated once, not on every render
  const waveformHeights = useMemo(
    () => Array.from({ length: 20 }, () => Math.random() * 24 + 4),
    []
  );

  const renderLeftContent = () => {
    switch (step) {
      case 'welcome':
        return (
          <div className="flex flex-col items-center text-center max-w-md mx-auto mt-20">
            <div className="w-32 h-32 bg-gray-100 flex items-center justify-center mb-8 relative">
               <span className="text-4xl font-bold font-mono">A</span>
            </div>
            <p className="text-[17px] text-gray-800 leading-relaxed mb-8">
              Hey I'm Atlas. Here to help you find and land a job you'll love. Let's get the admin out of the way first, it'll only take a minute.
            </p>
            <button 
              onClick={() => setStep('intent')}
              className="bg-gray-100 hover:bg-gray-200 text-gray-900 px-6 py-3 rounded-md font-medium flex items-center gap-2 transition-colors"
            >
              Get started <ArrowRight size={16} />
            </button>
          </div>
        );

      case 'intent':
        return (
          <div className="max-w-md mx-auto w-full">
            <h2 className="text-2xl font-semibold mb-8 text-gray-900">What would you like help with?</h2>
            <div className="grid grid-cols-2 gap-3 mb-8">
              {intentOptions.map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setIntent(opt.id)}
                  className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${
                    intent === opt.id ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-sm' : 'border-gray-200 hover:border-gray-300 text-gray-700'
                  }`}
                >
                  <span className={intent === opt.id ? 'text-blue-600' : 'text-gray-400'}>{opt.icon}</span>
                  <span className="text-[14px] font-medium leading-tight">{opt.label}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-center">
              <button 
                onClick={() => setStep('upload')}
                disabled={!intent}
                className="bg-gray-100 hover:bg-gray-200 text-gray-900 px-10 py-3 rounded-md font-medium disabled:opacity-50 transition-colors w-full sm:w-auto"
              >
                Next
              </button>
            </div>
          </div>
        );


      case 'upload':
        return (
          <div className="max-w-md mx-auto w-full">
            <h2 className="text-2xl font-semibold mb-4 text-gray-900">Got a resume to hand?</h2>
            <p className="text-[14px] text-gray-500 mb-6">
              This step is optional, you can always upload one later. So that you know, your resume helps me match you with better opportunities.
            </p>

            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 hover:border-blue-500 hover:bg-blue-50 rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors mb-6"
            >
              <Upload className="w-8 h-8 text-gray-400 mb-3" />
              <span className="text-[15px] font-medium text-gray-700">Choose or drag PDF / DOCX file</span>
            </div>

            {error && (
              <p className="text-sm text-red-600 mb-4 text-center">
                {error === 'EXTRACTION_FAILED' ? 'Failed to extract resume details.' : error}
              </p>
            )}

            <div className="flex flex-col gap-3">
              {error === 'EXTRACTION_FAILED' ? (
                <>
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-900 px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Try Again
                  </button>
                  <button 
                    onClick={() => handleFinish()}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Enter Manually
                  </button>
                </>
              ) : (
                <>
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-900 px-6 py-3 rounded-md font-medium transition-colors w-full"
                  >
                    Upload CV
                  </button>
                  <button 
                    onClick={() => handleFinish()}
                    className="bg-transparent text-gray-500 hover:text-gray-900 px-6 py-3 rounded-md font-medium transition-colors w-full"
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
            <div className="inline-flex items-center gap-2 bg-gray-100 px-4 py-2 rounded-full mb-8">
              <div className="w-6 h-6 rounded bg-black flex items-center justify-center shrink-0">
                 <span className="text-white text-[10px] font-bold">A</span>
              </div>
              <span className="text-[13px] font-medium">You have a new voicemail from Atlas!</span>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm mb-8 relative">
               {/* Mock Audio Player */}
               <div className="flex items-center gap-4 mb-4">
                  <button className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm hover:bg-blue-700 transition-colors">
                    <Play fill="white" size={18} className="ml-1" />
                  </button>
                  <div className="flex-1 flex items-center gap-1 opacity-50">
                    {/* Fake waveform */}
                    {waveformHeights.map((h, i) => (
                      <div key={i} className="w-1.5 bg-gray-400 rounded-full" style={{ height: `${h}px` }} />
                    ))}
                  </div>
               </div>
               <div className="text-[14px] text-gray-600 font-medium text-left">
                 Hi There, I'm Atlas, your career agent from Atlas...
               </div>
            </div>

            <div className="flex flex-col gap-3 items-center">
              <button className="flex items-center justify-center gap-2 w-full max-w-[250px] bg-white border border-gray-300 hover:bg-gray-50 text-gray-900 px-6 py-3 rounded-full font-medium transition-colors shadow-sm">
                <Phone size={16} /> Jump on a call with Atlas
              </button>
              <button 
                onClick={() => handleFinish()}
                className="text-[13px] text-gray-500 hover:text-gray-900 transition-colors underline decoration-transparent hover:decoration-gray-400 underline-offset-4 mt-2"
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
        return <div className="text-[#c1b5a5]"><Square size={120} strokeWidth={1} /></div>; // Placeholder
      case 'intent':
        return <Compass size={160} strokeWidth={0.5} className="text-[#a59f98]" />;
      case 'upload':
      case 'loading':
        return <FileText size={160} strokeWidth={0.5} className="text-[#a59f98]" />;
      case 'voicemail':
        return <div className="text-[#c1b5a5]"><Play size={120} strokeWidth={1} /></div>;
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex bg-white font-['Epilogue',sans-serif]">
      {/* Hidden File Input */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" 
        className="hidden" 
      />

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
              className="flex items-center gap-2 text-[14px] text-gray-500 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          {(step === 'intent' || step === 'upload') && (
            <div className="w-8 h-8 rounded bg-gray-100 flex items-center justify-center mt-6">
              <span className="text-gray-500 text-[10px] font-bold">A</span>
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
      <div className="hidden lg:flex flex-1 bg-[#f4f2ec] items-center justify-center border-l border-gray-200 transition-colors duration-500">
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
