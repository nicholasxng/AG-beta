import { Profile, JobMatch, ResumeData, Message } from './types';

export const INITIAL_PROFILE: Profile = {
  name: "",
  extractedSummary: "Awaiting resume ingestion to build your strategic narrative.",
  skills: [],
  experience: [],
  readinessScore: 0
};

export const INITIAL_MESSAGES: Message[] = [
  {
    id: "msg1",
    sender: "coach",
    text: "Welcome to Amber Agency. Please upload your resume so I can begin analyzing your professional history and build your strategic narrative.",
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
];

export const INITIAL_MATCHES: JobMatch[] = [
  {
    id: "match1",
    title: "Senior Frontend Engineer",
    company: "Vercel",
    salary: "$180k - $220k Base + Equity",
    location: "Remote (US)",
    tags: ["Next.js", "React", "Rust", "Turbopack"],
    matchScore: 88,
    whyItFits: [
      "Your 4 years of React/Next.js experience perfectly aligns with their core stack migration needs.",
      "Demonstrated leadership in performance optimization on recent e-commerce project matches their immediate Q3 goals."
    ],
    missingInfoQuestion: "Can you detail your experience with WebGL or Three.js?"
  },
  {
    id: "match2",
    title: "Senior Tech Lead",
    company: "FinTech Innovators Inc.",
    salary: "$160k - $190k",
    location: "Remote",
    tags: ["React", "Typescript", "Node.js", "GraphQL"],
    matchScore: 92,
    whyItFits: [
      "Mentored a pod of 3 developers, directly aligning with their agile team leadership requirements.",
      "Extensive background in scalable, transaction-safe API and system design fits their core service development."
    ],
    missingInfoQuestion: "How do you direct security compliance standard frameworks on your cloud assets?"
  },
  {
    id: "match3",
    title: "Principal Engineer",
    company: "Stark Industries",
    salary: "$230k - $280k",
    location: "Hybrid",
    tags: ["C++", "Go", "Docker", "Kubernetes"],
    matchScore: 78,
    whyItFits: [
      "Deep expertise in low-latency concurrent processing channels written in Go matches their automation pipeline designs."
    ],
    missingInfoQuestion: "Have you led or configured automated rollbacks on critical production Kubernetes clusters?"
  }
];

export const ORIGINAL_RESUME_DATA: ResumeData = {
  role: "Software Engineer",
  company: "TechCorp Industries",
  period: "2020 - Present",
  bullets: [
    "Developed web applications using React.",
    "Improved system performance and load times.",
    "Worked with backend team to build APIs.",
    "Managed a team of 3 junior developers."
  ]
};
