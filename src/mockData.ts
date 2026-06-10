import { Profile, JobMatch, ResumeData, Message } from './types';

export const INITIAL_PROFILE: Profile = {
  name: "Alex",
  extractedSummary: "Senior Backend Engineer with 4+ years specializing in distributed systems, API architecture, and database optimization. Transitioning focus toward Staff-level architectural design roles.",
  skills: ["Go", "Python", "PostgreSQL", "Kafka"],
  experience: [
    {
      id: "exp1",
      role: "Senior Backend Engineer",
      company: "DataSys Inc.",
      period: "2020 - Present",
      aiNote: "AI Note: Leadership in architectural migration identified in chat.",
      active: true,
      completed: true
    },
    {
      id: "exp2",
      role: "Software Engineer",
      company: "CloudMatrix",
      period: "2018 - 2020",
      active: false,
      completed: true
    }
  ],
  readinessScore: 85
};

export const INITIAL_MESSAGES: Message[] = [
  {
    id: "msg1",
    sender: "coach",
    text: "Hello. I've successfully extracted the raw data from your provided resume. I see you've spent the last 4 years at DataSys Inc. as a Senior Backend Engineer.",
    timestamp: "10:42 AM"
  },
  {
    id: "msg2",
    sender: "coach",
    text: "However, resumes only tell us *what* you did. To position you for the Staff Engineer roles you're targeting, I need to understand *how* you operate.\n\nTell me about the most complex technical bottleneck you resolved at DataSys. Don't worry about formatting; just explain it to me as you would to a colleague.",
    timestamp: "10:43 AM"
  },
  {
    id: "msg3",
    sender: "user",
    text: "Well, we had a major issue with our legacy microservices architecture. Data synchronization between the user service and the billing service was taking almost 45 seconds during peak loads, which was causing timeouts on the frontend.",
    timestamp: "10:44 AM"
  },
  {
    id: "msg4",
    sender: "user",
    text: "I ended up proposing and leading a migration to an event-driven architecture using Kafka. It took about 3 months, but we reduced the sync time to under 200ms.",
    timestamp: "10:45 AM"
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
