import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, 
  Mic, 
  Sparkles, 
  FolderSync, 
  Code2, 
  Edit, 
  Check, 
  Plus, 
  Save, 
  Bot, 
  User, 
  Award,
  BookOpenCheck,
  Upload,
  FileText
} from 'lucide-react';
import { Profile, Message } from '../types';
import { useWorkflowState } from '../hooks/useAgentWorkflow';

interface CoachProps {
  profile: Profile;
  onUpdateProfile: (updater: Partial<Profile> | ((prev: Profile) => Profile)) => void;
  messages: Message[];
  onUpdateMessages: (updater: Message[] | ((prev: Message[]) => Message[])) => void;
}

export default function Coach({ profile, onUpdateProfile, messages, onUpdateMessages }: CoachProps) {
  const { background, assessedJobs, generatedResume } = useWorkflowState();
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryInput, setSummaryInput] = useState(profile.extractedSummary);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [showSkillInput, setShowSkillInput] = useState(false);
  const [isSavingCanvas, setIsSavingCanvas] = useState(false);

  // Resume Ingestion States
  const [ingestFile, setIngestFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [showUploader, setShowUploader] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Resume Ingest Handler
  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIngestFile(file);
    setIsAnalyzing(true);
    setAnalysisStep(1);

    // Dynamic cinematic progression
    await new Promise(r => setTimeout(r, 800));
    setAnalysisStep(2);
    await new Promise(r => setTimeout(r, 800));
    setAnalysisStep(3);
    await new Promise(r => setTimeout(r, 800));
    setAnalysisStep(4);
    await new Promise(r => setTimeout(r, 800));

    // Finish simulation and apply changes to Profile Canvas!
    setIsAnalyzing(false);
    setIngestFile(null);
    setShowUploader(false);

    onUpdateProfile(prev => ({
      ...prev,
      name: "Nicholas",
      extractedSummary: "Senior Distributed Architect with 4+ years of industry experience leading high-throughput Kafka event pipeline decoupling and distributed microservices scaling at DataSys. Expert in database clustering and async-first design patterns.",
      skills: ["Go", "Python", "PostgreSQL", "Kafka", "Distributed Systems", "gRPC", "Docker", "Event-Driven Architecture"],
      readinessScore: 95
    }));

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    onUpdateMessages(prev => [
      ...prev,
      {
        id: `user-up-${Date.now()}`,
        sender: 'user',
        text: `Successfully uploaded resume: ${file.name}`,
        timestamp: timeStr
      },
      {
        id: `coach-up-${Date.now()}`,
        sender: 'coach',
        text: `Excellent! I have ingested "${file.name}" and loaded your profile parameters into our agency system.\n\nYour Profile Canvas has been fully updated with your strategic accomplishments, including **Kafka systems decoulping**, **gRPC contracts**, and **distributed Go microservices**. Your profile readiness index has increased to **95%**.\n\nI want to ask you a couple of quick questions to get to know you: what kind of architectural environments or system limits drive your best work? Or would you like to review why you're a high-percentage candidate for our curated target leads?`,
        timestamp: timeStr
      }
    ]);
  };

  // Scroll chat to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Sync summaryInput when profile changes
  useEffect(() => {
    setSummaryInput(profile.extractedSummary);
  }, [profile.extractedSummary]);

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    // Clear input
    if (!textToSend) setInputText("");

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newUserMessage: Message = {
      id: `m-${Date.now()}`,
      sender: 'user',
      text: text,
      timestamp: timeStr
    };

    // Update message state locally
    onUpdateMessages(prev => [...prev, newUserMessage]);
    setIsTyping(true);

    try {
      const response = await fetch('/api/chat/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, newUserMessage],
          currentProfile: profile,
          workflowContext: { background, assessedJobs, generatedResume }
        })
      });

      const data = await response.json();
      setIsTyping(false);

      if (!response.ok || data.error) {
        throw new Error(data.error || "Failed to fetch response");
      }

      if (data.reply) {
        onUpdateMessages(prev => [...prev, {
          id: `m-${Date.now() + 1}`,
          sender: 'coach',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      }

      // If updates came back, apply them to profile
      if (data.updates) {
        onUpdateProfile(prev => {
          let updatedSkills = [...prev.skills];
          if (data.updates.newSkills && Array.length > 0) {
            // merge new skills avoidance of duplicates
            data.updates.newSkills.forEach((s: string) => {
              if (!updatedSkills.includes(s)) updatedSkills.push(s);
            });
          }

          let updatedExperience = [...prev.experience];
          if (data.updates.aiNote && updatedExperience[0]) {
            updatedExperience[0] = {
              ...updatedExperience[0],
              aiNote: data.updates.aiNote
            };
          }

          const scoreIncrease = data.updates.readinessIncrease || 0;
          const newScore = Math.min(100, prev.readinessScore + scoreIncrease);

          return {
            ...prev,
            extractedSummary: data.updates.summary || prev.extractedSummary,
            skills: updatedSkills,
            experience: updatedExperience,
            readinessScore: newScore
          };
        });
      }

    } catch (err) {
      console.error(err);
      setIsTyping(false);
      onUpdateMessages(prev => [...prev, {
        id: `m-${Date.now() + 2}`,
        sender: 'coach',
        text: "I was unable to complete the sync, but I'm ready for our next step. Tell me more about your design choices or technical bottlenecks.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    }
  };

  const handleSaveSummary = () => {
    onUpdateProfile(prev => ({
      ...prev,
      extractedSummary: summaryInput
    }));
    setIsEditingSummary(false);
  };

  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (newSkillInput.trim()) {
      if (!profile.skills.includes(newSkillInput.trim())) {
        onUpdateProfile(prev => ({
          ...prev,
          skills: [...prev.skills, newSkillInput.trim()],
          readinessScore: Math.min(100, prev.readinessScore + 2)
        }));
      }
      setNewSkillInput("");
      setShowSkillInput(false);
    }
  };

  const handleSaveCanvas = async () => {
    setIsSavingCanvas(true);
    await new Promise(resolve => setTimeout(resolve, 800));
    setIsSavingCanvas(false);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex-1 flex flex-col lg:flex-row h-full overflow-hidden bg-brand-surface"
    >
      {/* LEFT PANE: Collaborative Chat Interface */}
      <section className="flex-1 flex flex-col h-full border-r border-brand-outline-variant bg-brand-surface-lowest">
        
        {/* Chat header */}
        <header className="h-16 border-b border-brand-outline-variant flex items-center px-6 justify-between shrink-0 bg-brand-surface/75 backdrop-blur-md z-10">
          <div>
            <h1 className="text-xl font-bold text-brand-on-surface">Account Partner Setup</h1>
            <p className="text-xs text-brand-on-surface-variant font-medium">Building your strategic narrative</p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowUploader(!showUploader)}
              className="text-xs font-bold uppercase tracking-wider text-brand-primary px-3.5 py-1.5 bg-brand-primary-container/10 border border-brand-primary/50 hover:bg-brand-primary-container/20 hover:border-brand-primary transition-all rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Upload size={13} className="stroke-[2.5]" />
              {showUploader ? 'Close Ingest' : 'Ingest Resume'}
            </button>
            <span className="hidden sm:inline-block text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant px-3 py-1.5 bg-brand-surface border border-brand-outline-variant rounded-md shadow-sm">
              Secure Session
            </span>
          </div>
        </header>

        {/* Collapsible Resume Ingest Drawer */}
        <AnimatePresence>
          {showUploader && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-brand-surface-low border-b border-brand-outline-variant p-5 overflow-hidden shadow-inner flex flex-col gap-4"
            >
              {!isAnalyzing ? (
                <div className="border-2 border-dashed border-brand-outline-variant/80 hover:border-brand-primary/50 rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3 bg-brand-surface-lowest/40 cursor-pointer relative group transition-all">
                  <input 
                    aria-label="Upload resume file"
                    type="file" 
                    accept=".pdf,.docx,.txt"
                    onChange={handleResumeUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <div className="p-3 bg-brand-surface rounded-full border border-brand-outline-variant/65 text-brand-on-surface-variant group-hover:text-brand-primary group-hover:border-brand-primary/50 transition-all shadow-sm">
                    <Upload size={20} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-brand-on-surface block">Drag & Drop or Click to Upload Resume</span>
                    <span className="text-[10px] font-semibold text-brand-on-surface-variant uppercase tracking-wider mt-1 block">Supports PDF, DOCX, TXT up to 10MB</span>
                  </div>
                </div>
              ) : (
                <div className="bg-brand-surface-lowest border border-brand-outline-variant/60 rounded-xl p-5 flex flex-col gap-4 shadow-sm animate-pulse">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <FileText size={16} className="text-brand-primary animate-bounce" />
                      <span className="text-xs font-bold text-brand-on-surface">Ingesting Profile Data: {ingestFile?.name}</span>
                    </div>
                    <span className="text-[10px] uppercase font-mono tracking-wider font-extrabold text-brand-primary">Processing</span>
                  </div>

                  <div className="space-y-2.5">
                    <div className={`flex items-center gap-2.5 text-xs font-semibold transition-colors duration-150 ${analysisStep >= 1 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}>
                      <div className="w-4 h-4 rounded-full border border-brand-outline-variant flex items-center justify-center text-[10px] shrink-0 font-mono">
                        {analysisStep > 1 ? '✓' : '1'}
                      </div>
                      Scanning layout structural blocks and parsing fonts...
                    </div>
                    <div className={`flex items-center gap-2.5 text-xs font-semibold transition-colors duration-150 ${analysisStep >= 2 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}>
                      <div className="w-4 h-4 rounded-full border border-brand-outline-variant flex items-center justify-center text-[10px] shrink-0 font-mono">
                        {analysisStep > 2 ? '✓' : '2'}
                      </div>
                      Extracting historical timeline nodes & verified metrics...
                    </div>
                    <div className={`flex items-center gap-2.5 text-xs font-semibold transition-colors duration-150 ${analysisStep >= 3 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}>
                      <div className="w-4 h-4 rounded-full border border-brand-outline-variant flex items-center justify-center text-[10px] shrink-0 font-mono">
                        {analysisStep > 3 ? '✓' : '3'}
                      </div>
                      Mapping key technology clusters and competencies...
                    </div>
                    <div className={`flex items-center gap-2.5 text-xs font-semibold transition-colors duration-150 ${analysisStep >= 4 ? 'text-brand-on-surface font-bold' : 'text-brand-on-surface-variant/40'}`}>
                      <div className="w-4 h-4 rounded-full border border-brand-outline-variant flex items-center justify-center text-[10px] shrink-0 font-mono">
                        {analysisStep > 4 ? '✓' : '4'}
                      </div>
                      Syncing profile indexes to real-time Dynamic Canvas...
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Messaging Logs Area */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6 custom-scrollbar pb-32">
          
          {/* Welcome/Initialization notice bar */}
          <div className="text-center my-1">
            <span className="text-xs font-bold text-brand-on-surface-variant px-3 py-1.5 bg-brand-surface-high border border-brand-outline-variant rounded-md shadow-sm">
              Resume ingestion & interview channel initialized.
            </span>
          </div>

          <AnimatePresence initial={false}>
            {messages.map((msg, i) => {
              const isCoach = msg.sender === 'coach';
              const previousMsg = i > 0 ? messages[i-1] : null;
              // Suppress avatar duplication if consecutive coach messages
              const showAvatar = isCoach && (!previousMsg || previousMsg.sender !== 'coach');

              return (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={msg.id} 
                  className={`flex items-start gap-4 max-w-[85%] ${isCoach ? 'self-start' : 'self-end flex-row-reverse'}`}
                >
                  {isCoach ? (
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-brand-outline-variant ${showAvatar ? 'bg-brand-primary-container text-brand-on-primary-container shadow-sm' : 'bg-transparent border-transparent'}`}>
                      {showAvatar && <Bot size={18} className="stroke-[2.5]" />}
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-brand-surface-variant flex items-center justify-center shrink-0 border border-brand-outline-variant overflow-hidden shadow-sm">
                      <User size={18} className="text-brand-on-surface" />
                    </div>
                  )}

                  <div className={`flex flex-col gap-1 ${isCoach ? 'items-start' : 'items-end'}`}>
                    <div className={`border p-4 rounded-xl shadow-sm leading-relaxed whitespace-pre-wrap text-sm text-brand-on-surface ${
                      isCoach 
                        ? 'bg-brand-surface-low border-brand-outline-variant rounded-tl-none' 
                        : 'bg-brand-primary-container/20 border-brand-primary/20 rounded-tr-none'
                    }`}>
                      {msg.text}
                    </div>
                    {msg.timestamp && (
                      <span className="text-[10px] font-bold tracking-wider uppercase text-brand-on-surface-variant px-1 opacity-70">
                        {isCoach ? 'Account Partner' : 'You'} • {msg.timestamp}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {isTyping && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-start gap-4 max-w-[85%] self-start"
              >
                <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-brand-outline-variant bg-brand-primary-container text-brand-on-primary-container shadow-sm">
                  <Bot size={18} />
                </div>
                <div className="bg-brand-surface-low border border-brand-outline-variant py-3.5 px-5 rounded-xl rounded-tl-none flex items-center min-h-[44px]">
                  <div className="flex gap-1.5 items-center">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={chatEndRef} />
        </div>

        {/* Fixed Input prompt area */}
        <div className="p-4 border-t border-brand-outline-variant bg-brand-surface shrink-0">
          <div className="max-w-4xl mx-auto relative">
            
            {/* Overlay contextual suggestions/hints */}
            <div className="absolute top-[-38px] left-0 right-0 flex gap-2 overflow-x-auto no-scrollbar scroll-smooth px-1 py-0.5">
              <button 
                onClick={() => handleSend("Discuss team dynamics and engineering leadership achievements")}
                className="text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 border border-brand-outline-variant rounded-full bg-brand-surface-lowest text-brand-on-surface-variant hover:border-brand-primary hover:text-brand-primary whitespace-nowrap transition-colors"
              >
                Discuss team dynamics
              </button>
              <button 
                onClick={() => handleSend("Elaborate on Kafka implementation metrics and resolving synchronizations")}
                className="text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 border border-brand-outline-variant rounded-full bg-brand-surface-lowest text-brand-on-surface-variant hover:border-brand-primary hover:text-brand-primary whitespace-nowrap transition-colors"
              >
                Elaborate on Kafka implementation
              </button>
            </div>

            {/* Prompt Form */}
            <div className="relative border border-brand-outline-variant rounded-xl bg-brand-surface-lowest focus-within:border-brand-primary focus-within:ring-1 focus-within:ring-brand-primary shadow-sm overflow-hidden">
              <textarea 
                aria-label="Message input"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                className="w-full bg-transparent border-none py-4 pl-4 pr-[110px] text-sm text-brand-on-surface placeholder:text-brand-on-surface-variant/70 focus:ring-0 outline-none resize-none h-[110px] custom-scrollbar" 
                placeholder="Describe your technical challenges or request resume revisions..."
              />
              
              <div className="absolute bottom-3 right-3 flex items-center gap-1">
                <button 
                  type="button"
                  aria-label="Use Microphone" 
                  className="p-2.5 text-brand-on-surface-variant hover:text-brand-primary transition-colors rounded-lg hover:bg-brand-surface-high focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                >
                  <Mic size={16} />
                </button>
                <button 
                  type="button"
                  onClick={() => handleSend()}
                  disabled={!inputText.trim()}
                  className="px-4 py-2 bg-brand-primary text-brand-on-primary font-bold text-xs uppercase tracking-wider rounded-lg flex items-center gap-1.5 hover:bg-brand-primary/95 transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  <span>Send</span>
                  <Send size={12} className="stroke-[2.5]" />
                </button>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* RIGHT PANE: Syncing Profile Canvas */}
      <aside className="w-full lg:w-96 border-t lg:border-t-0 bg-brand-surface flex flex-col shrink-0 overflow-y-auto">
        
        {/* Sub-header */}
        <div className="h-16 px-6 border-b border-brand-outline-variant bg-brand-surface sticky top-0 z-10 flex justify-between items-center bg-brand-surface/90 backdrop-blur-md shrink-0">
          <h2 className="text-sm font-bold uppercase tracking-wider text-brand-on-surface flex items-center gap-2">
            <Sparkles size={16} className="text-brand-primary" />
            Profile Canvas
          </h2>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-primary animate-pulse" />
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-brand-secondary">Syncing</span>
          </div>
        </div>

        {/* Canvas blocks container */}
        <div className="p-6 flex flex-col gap-8 flex-1">
          
          {/* Data Block 1: Extracted Summary */}
          <div>
            <h3 className="text-[11px] font-bold text-brand-on-surface-variant uppercase tracking-wider mb-2 flex items-center justify-between">
              Extracted Summary
              <button 
                onClick={() => setIsEditingSummary(!isEditingSummary)}
                aria-label={isEditingSummary ? "Cancel editing summary" : "Edit summary"}
                className="text-brand-on-surface-variant hover:text-brand-primary transition-colors p-1 rounded-md focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
              >
                <Edit size={14} />
              </button>
            </h3>

            {isEditingSummary ? (
              <div className="flex flex-col gap-2 bg-brand-surface-lowest border border-brand-primary/40 rounded-xl p-3 shadow-inner">
                <textarea 
                  aria-label="Edit extracted summary"
                  value={summaryInput}
                  onChange={(e) => setSummaryInput(e.target.value)}
                  className="w-full text-xs font-medium text-brand-on-surface leading-relaxed border-none p-0 focus:ring-0 outline-none resize-none h-[110px]"
                />
                <div className="flex justify-end gap-1 border-t border-brand-outline-variant/30 pt-2 shrink-0">
                  <button 
                    onClick={() => {
                      setSummaryInput(profile.extractedSummary);
                      setIsEditingSummary(false);
                    }}
                    className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-on-surface-variant hover:bg-brand-surface-high rounded"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleSaveSummary}
                    className="px-2.5 py-1 bg-brand-primary text-brand-on-primary text-[10px] font-bold uppercase tracking-wider rounded-md flex items-center gap-1.5 shadow-sm"
                  >
                    <Check size={10} className="stroke-[3]" /> Save Summary
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-brand-surface-low border border-brand-outline-variant p-4 rounded-xl relative overflow-hidden shadow-sm group">
                <div className="absolute top-0 left-0 w-1 h-full bg-brand-secondary" />
                <p className="text-xs font-semibold leading-relaxed text-brand-on-surface-variant italic">
                  "{profile.extractedSummary}"
                </p>
              </div>
            )}
          </div>

          {/* Data Block 2: Key Technical Stack */}
          <div>
            <h3 className="text-[11px] font-bold text-brand-on-surface-variant uppercase tracking-wider mb-2">Technical Stack</h3>
            
            <div className="flex flex-wrap gap-1.5 items-center">
              {profile.skills.map(skill => (
                <span 
                  key={skill} 
                  className="text-[11px] font-bold px-3 py-1 bg-brand-primary-container/15 border border-brand-primary/30 text-brand-secondary rounded-md shadow-sm flex items-center gap-1"
                >
                  <Code2 size={10} className="text-brand-primary" />
                  {skill}
                </span>
              ))}

              {showSkillInput ? (
                <form onSubmit={handleAddSkill} className="inline-flex items-center gap-1 border border-brand-primary/50 bg-brand-surface-lowest rounded-md px-1.5 py-0.5">
                  <input 
                    aria-label="New skill input"
                    autoFocus
                    type="text"
                    value={newSkillInput}
                    onChange={(e) => setNewSkillInput(e.target.value)}
                    className="w-16 border-none p-0 text-[10px] text-brand-on-surface focus:ring-0 outline-none"
                    placeholder="Skill"
                  />
                  <button type="submit" className="text-brand-primary hover:text-brand-secondary">
                    <Plus size={12} className="stroke-[3.5]" />
                  </button>
                </form>
              ) : (
                <button 
                  onClick={() => setShowSkillInput(true)}
                  className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 bg-brand-surface-low border border-dashed border-brand-outline-variant text-brand-on-surface-variant hover:border-brand-primary hover:text-brand-primary transition-all rounded-md"
                >
                  + Add Skill
                </button>
              )}
            </div>
          </div>

          {/* Data Block 3: Verification Chronicles */}
          <div>
            <h3 className="text-[11px] font-bold text-brand-on-surface-variant uppercase tracking-wider mb-3">Verified Experience</h3>
            <div className="relative pl-6 border-l border-brand-outline-variant space-y-4 ml-1">
              {profile.experience.map(exp => (
                <div key={exp.id} className={`relative ${exp.active ? '' : 'opacity-60'}`}>
                  <div className={`absolute -left-[30px] top-1 w-2.5 h-2.5 rounded-full border ring-4 ring-brand-surface ${
                    exp.active ? 'bg-brand-primary border-brand-primary' : 'bg-brand-outline-variant border-brand-outline-variant'
                  }`} />
                  <h4 className="text-xs font-bold text-brand-on-surface">{exp.role}</h4>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-brand-on-surface-variant mt-0.5">{exp.company} • {exp.period}</p>
                  
                  {/* Highlight notes extracted by AI */}
                  {exp.aiNote && (
                    <div className="mt-2.5 p-2 bg-brand-surface-low border border-brand-outline-variant border-l-2 border-l-brand-primary rounded-md shadow-sm">
                      <p className="text-[10px] font-bold text-brand-on-surface-variant flex items-center gap-1">
                        <Sparkles size={11} className="text-brand-primary shrink-0" />
                        {exp.aiNote}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Save Draft Action */}
          <div className="mt-auto pt-6 border-t border-brand-outline-variant/30">
            <button 
              onClick={handleSaveCanvas}
              disabled={isSavingCanvas}
              className="w-full py-3 border border-brand-outline-variant bg-brand-surface-low hover:bg-brand-surface-high font-bold text-xs uppercase tracking-wider text-brand-on-surface transition-all rounded-lg flex justify-center items-center gap-2 shadow-sm"
            >
              {isSavingCanvas ? (
                <>
                  <Check className="animate-bounce" size={14} />
                  Saving Canvas...
                </>
              ) : (
                <>
                  <Save size={14} className="stroke-[2.5]" />
                  Save Draft Canvas
                </>
              )}
            </button>
          </div>

        </div>
      </aside>
    </motion.div>
  );
}
