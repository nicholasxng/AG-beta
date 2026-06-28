import React, { useState, useEffect, useRef } from 'react';
import { 
  Inbox, User, Briefcase, FileText, GraduationCap, Star, 
  ChevronDown, Search, Plus, Mic, Phone, Info, MoreHorizontal, 
  Layout, ChevronRight, CheckCircle2, ChevronLeft
} from 'lucide-react';

type ViewState = 'inbox' | 'profile' | 'jobs' | 'documents' | 'coaching';

export default function JackAndJillLayout() {
  const [activeView, setActiveView] = useState<ViewState>('inbox');
  const [rightPanelWidth, setRightPanelWidth] = useState(550);
  const isDragging = useRef(false);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const newWidth = document.body.clientWidth - e.clientX;
      if (newWidth >= 400 && newWidth <= 900) {
        setRightPanelWidth(newWidth);
      }
    };
    const handleMouseUp = () => {
      if (isDragging.current) {
        isDragging.current = false;
        document.body.style.cursor = 'default';
        document.body.style.userSelect = 'auto';
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <div className="flex h-screen w-full bg-white text-[#111111] font-sans antialiased">
      
      {/* 1. LEFT COLUMN: Sidebar (Width ~260px) */}
      <div className="w-[260px] flex flex-col justify-between py-4 border-r border-gray-200 bg-[#F9F9F9] shrink-0 h-full overflow-y-auto">
        
        <div className="px-4 mb-6 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-black flex items-center justify-center">
              <span className="text-white text-[10px] font-bold">J</span>
            </div>
            <span className="font-semibold text-[15px]">Jack</span>
          </div>
          <Layout size={18} className="text-gray-400" />
        </div>

        <nav className="space-y-[2px] px-2 flex-1">
          <NavItem 
            icon={<Inbox size={18} />} 
            label="Inbox" 
            badge="3"
            active={activeView === 'inbox'} 
            onClick={() => setActiveView('inbox')} 
          />
          <NavItem 
            icon={<User size={18} />} 
            label="Profile" 
            active={activeView === 'profile'} 
            onClick={() => setActiveView('profile')} 
          />
          <NavItem 
            icon={<Briefcase size={18} />} 
            label="Jobs" 
            active={activeView === 'jobs'} 
            onClick={() => setActiveView('jobs')} 
          />
          <NavItem 
            icon={<FileText size={18} />} 
            label="Documents" 
            active={activeView === 'documents'} 
            onClick={() => setActiveView('documents')} 
          />
          <NavItem 
            icon={<GraduationCap size={18} />} 
            label="Coaching" 
            active={activeView === 'coaching'} 
            onClick={() => setActiveView('coaching')} 
          />

          <div className="pt-6 pb-2 px-3 text-[11px] font-medium text-gray-500 uppercase tracking-wider">
            Recent jobs
          </div>
          <RecentJobItem company="Headway" title="Staff Technical ..." />
          <RecentJobItem company="LinkedIn" title="Sr. Staff Technica..." />
          <RecentJobItem company="ASAPP" title="Staff Technical Pro..." />
          <RecentJobItem company="Sentry" title="Staff Technical Pro..." />
          <RecentJobItem company="Roblox" title="Principal Technical ..." />
        </nav>

        {/* User Profile Area */}
        <div className="mt-4 px-4 pt-4 border-t border-gray-200">
          <div className="flex items-center gap-3 cursor-pointer">
            <div className="w-8 h-8 rounded-full bg-gray-300 overflow-hidden shrink-0">
              {/* Fake avatar */}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-gray-900 truncate">Nicholas Ng</div>
              <div className="text-[12px] text-gray-500 truncate">nicholas@nicholasng.me</div>
            </div>
            <ChevronDown size={14} className="text-gray-400" />
          </div>
        </div>
      </div>

      {/* 2. CENTER COLUMN: Chat Interface (Width ~min 500px, flex) */}
      <div className="flex-1 flex flex-col bg-white border-r border-gray-200 min-w-[300px] h-full">
        
        {/* Chat Feed */}
        <div className="flex-1 overflow-y-auto p-8 lg:p-12 pb-32">
          <div className="max-w-[600px] mx-auto space-y-6 text-[15px] leading-[1.6] text-gray-800">
            <p>Once I have those, we can jump right in.</p>
            <p>Sorry to hear you're coming off a tough one. Getting that debrief in while it's fresh is the best way to move from the sting to the insight.</p>
            <p>How long do you have for this?</p>
            
            <ul className="list-disc pl-5 space-y-3 mt-4">
              <li><strong>5 minutes:</strong> A quick decompression and one clear takeaway.</li>
              <li><strong>10 minutes:</strong> A deeper look at the "gap" between your experience and their feedback.</li>
              <li><strong>20 minutes:</strong> A full debrief and a specific adjustment for your next interview.</li>
            </ul>

            <p className="mt-6">And to help me tailor the session, which company and role are we looking at? Knowing the "flavor" of the role helps set the right context for the voice agent.</p>
            
            {/* Embedded Action Card */}
            <div className="mt-6 p-5 rounded-xl border border-gray-200 shadow-sm bg-white hover:shadow-md transition-shadow">
              <p className="text-[15px] mb-3">
                I'd like to do a mock interview for{' '}
                <span className="bg-blue-50 text-blue-600 font-medium px-1.5 py-0.5 rounded">
                  @Sr. Staff Technical Program Manager, Core Infrastructure at LinkedIn
                </span>
              </p>
              <div className="inline-flex bg-gray-100 text-gray-500 text-[11px] px-2 py-1 rounded">
                Sr. Staff Technical Program Manager, Core Infrastructure · LinkedIn
              </div>
            </div>
            
            <div className="text-[12px] text-gray-400 flex items-center gap-1 mt-2">
              Performed 3 actions <ChevronRight size={12} />
            </div>

            <p className="mt-6">That's a great choice to prep for. This LinkedIn role is a heavy-hitter—owning the <strong>Compute and CI/CD platforms</strong> for Core Infrastructure at that scale is exactly the "level up" we talked about.</p>
            <p>I recommend the <strong>"Practise the hiring manager screen"</strong> session. It goes deeper than a recruiter call, focusing on seniority signal, specific technical scope (like your infra work at Box), and how you handle ambiguity—which will be key for a Sr. Staff role.</p>
            <p>How long would you like to go for?</p>
            
            <ul className="list-disc pl-5 space-y-3 mt-4">
              <li><strong>5 minutes:</strong> A high-speed drill on your strongest infra example.</li>
              <li><strong>10 minutes:</strong> A standard screen covering technical fit and leadership.</li>
              <li><strong>20 minutes:</strong> A deep dive including pressure-testing on a specific infra blocker.</li>
            </ul>
            <p className="mt-6">Let me know your preference, and if there's a specific area (like the CI/CD transition or scaling distributed systems) you want to hammer on.</p>
          </div>
        </div>

        {/* Input Area (Pinned to bottom) */}
        <div className="p-6 bg-gradient-to-t from-white via-white to-transparent sticky bottom-0">
          <div className="max-w-[600px] mx-auto">
            {/* Suggestion Chips */}
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
              <SuggestionChip label="Search for roles" />
              <SuggestionChip label="Featured roles" />
              <SuggestionChip label="Update preferences" />
              <SuggestionChip label="Salary help" />
              <SuggestionChip label="CV help" />
              <SuggestionChip label="Coaching" />
            </div>

            {/* Input Box */}
            <div className="flex items-center gap-3 bg-white border border-gray-200 rounded-full px-2 py-2 shadow-sm focus-within:border-gray-300 focus-within:shadow-md transition-all">
              <button className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors shrink-0">
                <Plus size={20} />
              </button>
              <input 
                type="text" 
                placeholder="Ask Jack anything..." 
                className="flex-1 bg-transparent border-none focus:outline-none text-[15px] placeholder-gray-400 min-w-0"
              />
              <button className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 transition-colors shrink-0">
                <Mic size={18} />
              </button>
              <button className="w-10 h-10 rounded-full bg-black hover:bg-gray-800 flex items-center justify-center text-white transition-colors shrink-0 shadow-sm">
                <Phone size={16} fill="white" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* DRAG HANDLE */}
      <div 
        className="w-1.5 cursor-col-resize hover:bg-blue-400 active:bg-blue-500 transition-colors z-10 shrink-0"
        onMouseDown={(e) => {
          e.preventDefault();
          isDragging.current = true;
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
        }}
      />

      {/* 3. RIGHT COLUMN: Context Panel */}
      <div 
        className="bg-[#F9F9F9] h-full overflow-y-auto shrink-0"
        style={{ width: rightPanelWidth }}
      >
        <div className="h-full">
          {activeView === 'inbox' && <InboxView />}
          {activeView === 'profile' && <ProfileView />}
          {activeView === 'jobs' && <JobsView />}
          {activeView === 'documents' && <DocumentsView />}
          {activeView === 'coaching' && <CoachingView />}
        </div>
      </div>

    </div>
  );
}


/* --- LEFT NAV SUBCOMPONENTS --- */
function NavItem({ icon, label, badge, active, onClick }: { icon: React.ReactNode, label: string, badge?: string, active?: boolean, onClick: () => void }) {
  return (
    <div 
      onClick={onClick}
      className={`flex items-center justify-between px-3 py-[7px] rounded-md cursor-pointer transition-colors ${active ? 'bg-[#EAEAEA] text-gray-900 font-medium' : 'text-gray-600 hover:bg-gray-100'}`}
    >
      <div className="flex items-center gap-3">
        <span className={`${active ? 'text-gray-900' : 'text-gray-500'}`}>{icon}</span>
        <span className="text-[14px]">{label}</span>
      </div>
      {badge && (
        <div className="bg-blue-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
          {badge}
        </div>
      )}
    </div>
  );
}

function RecentJobItem({ company, title }: { company: string, title: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-gray-100 rounded-md group text-[13px]">
      <Star size={12} className="text-gray-400 group-hover:text-gray-600 shrink-0" />
      <span className="text-gray-700 font-medium truncate">{company}</span>
      <span className="text-gray-400 truncate">· {title}</span>
    </div>
  );
}

function SuggestionChip({ label }: { label: string }) {
  return (
    <button className="whitespace-nowrap px-4 py-2 rounded-full border border-gray-200 text-[13px] text-gray-500 hover:bg-gray-50 hover:text-gray-800 transition-colors">
      {label}
    </button>
  );
}


/* --- RIGHT COLUMN VIEWS --- */

// 1. INBOX VIEW
function InboxView() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-2 mb-8">
        <h2 className="text-xl font-semibold text-gray-900">Inbox</h2>
        <Info size={16} className="text-gray-400" />
      </div>
      
      <div className="mb-4 text-[13px] font-medium text-gray-900">
        Yesterday <span className="text-gray-400 font-normal ml-2">3 items</span>
      </div>
      
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <JobListItem 
          title="Senior Technical Program Manager" 
          company="Fundamental" 
          location="San Francisco, United States" 
          iconBg="bg-black" 
        />
        <JobListItem 
          title="Technical Program Manager, Engineering" 
          company="Scale AI" 
          location="San Francisco, CA" 
          iconBg="bg-black" 
          isNew 
        />
        <JobListItem 
          title="Technical Program Manager, Infrastructure" 
          company="Figma" 
          location="San Francisco, CA • New York, NY • United States" 
          iconBg="bg-[#F24E1E]" 
          isNew 
          isLast
        />
      </div>
    </div>
  );
}

function JobListItem({ title, company, location, iconBg, isNew, isLast }: { title: string, company: string, location: string, iconBg: string, isNew?: boolean, isLast?: boolean }) {
  return (
    <div className={`p-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer ${!isLast ? 'border-b border-gray-100' : ''}`}>
      <div className="flex items-center gap-4 min-w-0">
        <div className={`w-10 h-10 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>
          {/* Logo placeholder */}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[14px] font-semibold text-gray-900 truncate">{title}</h3>
            {isNew && <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
          </div>
          <div className="text-[13px] text-gray-500 truncate">
            {company} · {location}
          </div>
        </div>
      </div>
      <button className="ml-4 shrink-0 bg-gray-100 hover:bg-gray-200 text-gray-700 text-[12px] font-semibold px-4 py-2 rounded-md flex items-center gap-1 transition-colors">
        Review job <ChevronRight size={14} />
      </button>
    </div>
  );
}

// 2. PROFILE VIEW
function ProfileView() {
  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Profile</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="bg-blue-50 text-blue-700 text-[13px] font-medium px-3 py-1.5 rounded border border-blue-100">
          Profile strength: Strong
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-10 shadow-sm relative overflow-hidden">
        <div className="flex justify-between items-start mb-12">
          <div>
            <h1 className="text-[22px] font-semibold text-gray-900 mb-1">Nicholas Ng</h1>
            <p className="text-[16px] text-gray-500">Staff Technical Program Manager</p>
          </div>
          <div className="w-16 h-16 rounded-full bg-gray-300 overflow-hidden shadow-inner">
             {/* Avatar */}
          </div>
        </div>
        <div className="flex items-center gap-2 text-[13px] text-gray-500 mt-8">
          <span>the San Francisco Bay Area</span>
          <span className="inline-flex items-center gap-1.5 bg-orange-50 text-orange-700 border border-orange-100 px-2 py-0.5 rounded-full font-medium">
            <div className="w-1.5 h-1.5 rounded-full bg-orange-400"></div> Selective
          </span>
        </div>
      </div>

      <div className="space-y-10">
        <section>
          <h3 className="text-[15px] font-semibold text-gray-900 mb-4">Bio</h3>
          <p className="text-[14px] text-gray-600 leading-relaxed">
            A Staff Technical Program Manager with over 8 years of experience leading complex, high-impact initiatives at Apple, King, and Rally Health. They have a proven track record of scaling engineering operations, launching 0-to-1 products, and driving significant revenue and efficiency gains. Their expertise spans mobile applications, master data management, and infrastructure resilience, combined with a deep understanding of Agile methodologies and DevOps practices.
          </p>
        </section>

        <section>
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-[15px] font-semibold text-gray-900">Where Nicholas has worked</h3>
            <button className="text-[13px] text-gray-500 hover:text-gray-900 underline decoration-gray-300 underline-offset-4">See all experiences</button>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="w-16 h-16 rounded-xl border border-gray-200 bg-white flex items-center justify-center shrink-0">
                 {/* Mock company logos */}
                 {i === 3 && <div className="text-black font-bold text-xl">A</div>}
                 {i !== 3 && <FileText size={24} className="text-gray-300" />}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

// 3. JOBS VIEW (Kanban)
function JobsView() {
  return (
    <div className="h-full flex flex-col p-8 bg-white">
      <div className="flex items-center justify-between mb-8 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Jobs</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search jobs" 
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 rounded-md focus:outline-none focus:border-gray-300 w-64 bg-gray-50"
          />
        </div>
      </div>

      <div className="flex-1 flex gap-6 overflow-x-auto pb-4">
        <KanbanColumn title="Saved" count={6} icon="⭐" />
        <KanbanColumn title="Applied" count={0} icon="↗️" isEmpty />
        <KanbanColumn title="In Process" count={0} icon="🤝" />
      </div>
    </div>
  );
}

function KanbanColumn({ title, count, icon, isEmpty }: { title: string, count: number, icon: string, isEmpty?: boolean }) {
  return (
    <div className="w-[300px] shrink-0 flex flex-col bg-gray-50 rounded-xl p-3 border border-gray-100">
      <div className="flex justify-between items-center mb-4 px-2">
        <div className="flex items-center gap-2">
          <span>{icon}</span>
          <span className="font-semibold text-[14px] text-gray-900">{title}</span>
          <span className="bg-gray-200 text-gray-700 text-[11px] font-bold px-2 py-0.5 rounded-full">{count}</span>
        </div>
        <button><MoreHorizontal size={16} className="text-gray-400 hover:text-gray-600" /></button>
      </div>
      
      <div className="flex-1 overflow-y-auto space-y-3 pb-2">
        {isEmpty ? (
          <div className="h-full flex items-center justify-center text-[13px] text-gray-400 font-medium pb-20">
            Drop jobs here
          </div>
        ) : (
          <>
            <KanbanCard title="Technical Program Manager, Infrastructure" company="Figma" date="Yesterday" />
            <KanbanCard title="Principal Technical Program Manager" company="Roblox" date="Yesterday" />
            <KanbanCard title="Staff Technical Program Manager" company="Sentry" date="Yesterday" />
            <KanbanCard title="Staff Technical Product Manager" company="ASAPP" date="Today" />
            <KanbanCard title="Sr. Staff Technical Program Manager..." company="LinkedIn" date="Today" />
          </>
        )}
      </div>
    </div>
  );
}

function KanbanCard({ title, company, date }: { title: string, company: string, date: string }) {
  return (
    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm cursor-pointer hover:border-gray-300">
      <div className="flex gap-3 mb-4">
        <div className="w-8 h-8 rounded-lg bg-gray-100 shrink-0"></div>
        <div>
          <h4 className="text-[13px] font-semibold leading-snug text-gray-900 line-clamp-2">{title}</h4>
          <p className="text-[12px] text-gray-500 mt-1">{company}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
        <Briefcase size={12} /> {date}
      </div>
    </div>
  );
}

// 4. DOCUMENTS VIEW
function DocumentsView() {
  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Documents</h2>
          <Info size={16} className="text-gray-400" />
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search files" 
            className="pl-9 pr-4 py-2 text-[13px] border border-gray-200 rounded-md focus:outline-none focus:border-gray-300 w-64 bg-gray-50"
          />
        </div>
      </div>

      <div className="flex justify-between items-center mb-6">
        <div className="flex gap-2">
          <TabButton label="CVs" active />
          <TabButton label="Documents" />
          <TabButton label="Call notes" />
          <TabButton label="Jack internal" />
        </div>
        <div className="flex gap-3 items-center">
           <div className="flex bg-gray-100 rounded-md p-0.5">
             <button className="p-1.5 bg-white shadow-sm rounded-sm"><Layout size={14} /></button>
             <button className="p-1.5 text-gray-500"><Layout size={14} className="rotate-90" /></button>
           </div>
           <button className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-[13px] font-medium px-4 py-2 rounded-md transition-colors">
             <Plus size={16} /> Add file
           </button>
        </div>
      </div>

      <div className="flex gap-4 flex-wrap">
        <DocCard title="Search brief" tag="Jack internal" isSearch />
        <DocCard title="Nicholas Ng.pdf" tag="CV" subTag="Public" time="Updated 13h ago" />
      </div>
    </div>
  );
}

function TabButton({ label, active }: { label: string, active?: boolean }) {
  return (
    <button className={`px-4 py-1.5 text-[13px] font-medium rounded-full ${active ? 'bg-white border border-gray-200 shadow-sm text-gray-900' : 'text-gray-500 hover:bg-gray-100'}`}>
      {label}
    </button>
  );
}

function DocCard({ title, tag, subTag, time, isSearch }: { title: string, tag: string, subTag?: string, time?: string, isSearch?: boolean }) {
  return (
    <div className="bg-white border border-gray-200 p-5 rounded-xl w-[220px] flex flex-col hover:border-gray-300 cursor-pointer shadow-sm">
      <div className="flex justify-between items-start mb-4">
         <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400">
           {isSearch ? <Search size={20} /> : <FileText size={20} />}
         </div>
         {!isSearch && <button><MoreHorizontal size={16} className="text-gray-400" /></button>}
      </div>
      <div className="flex-1">
        <h4 className="text-[14px] font-semibold text-gray-900 mb-2 leading-snug line-clamp-2">{title}</h4>
        <div className="flex gap-2 items-center flex-wrap">
          <span className="text-[11px] font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded">{tag}</span>
          {subTag && <span className="text-[11px] font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded flex items-center gap-1"><CheckCircle2 size={10} /> {subTag}</span>}
        </div>
      </div>
      {time && (
        <div className="mt-6 text-[11px] text-gray-400 flex items-center gap-1.5">
          <Briefcase size={12} /> {time}
        </div>
      )}
    </div>
  );
}

// 5. COACHING VIEW
function CoachingView() {
  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Coaching</h2>
          <Info size={16} className="text-gray-400" />
        </div>
      </div>

      <div className="flex gap-6 border-b border-gray-200 mb-8 overflow-x-auto">
        <CoachingTab label="General" icon={<Briefcase size={14} />} active />
        <CoachingTab label="Product" icon={<User size={14} />} />
        <CoachingTab label="Salary" icon={<Briefcase size={14} />} />
        <CoachingTab label="Consulting" icon={<Briefcase size={14} />} />
        <CoachingTab label="Mock interview" icon={<Briefcase size={14} />} />
        <CoachingTab label="Custom" icon={<User size={14} />} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        <CoachingCard 
          title="Recover from a tough interview or rejection" 
          desc="Bad result? Turn it into one specific..."
        />
        <CoachingCard 
          title="Reflect on your job search progress" 
          desc="Mid-search check-in. What's working, what..."
        />
        <CoachingCard 
          title="Plan your next career move" 
          desc="Stuck deciding what's next? Map it out..."
        />
        <CoachingCard 
          title="Work through career anxiety" 
          desc="Feeling stuck, behind, or restless? Talk it..."
        />
        <CoachingCard 
          title="Get clarity on your career goals" 
          desc="What's your work personality? Find out..."
        />
      </div>
    </div>
  );
}

function CoachingTab({ label, icon, active }: { label: string, icon: React.ReactNode, active?: boolean }) {
  return (
    <div className={`flex items-center gap-2 pb-3 px-2 text-[13px] font-medium cursor-pointer border-b-2 transition-colors whitespace-nowrap ${active ? 'border-black text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
      {icon} {label}
    </div>
  );
}

function CoachingCard({ title, desc }: { title: string, desc: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 hover:border-gray-300 hover:shadow-sm transition-all cursor-pointer flex flex-col h-full">
      <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-400 mb-4 shrink-0">
         <Layout size={20} />
      </div>
      <h3 className="text-[14px] font-semibold text-gray-900 mb-2 leading-snug">{title}</h3>
      <p className="text-[13px] text-gray-500 leading-relaxed mb-6 flex-1">{desc}</p>
      
      <div className="flex justify-end mt-auto">
        <span className="text-[13px] font-medium text-gray-600 group flex items-center gap-1 hover:text-gray-900">
          Begin <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </div>
  );
}
