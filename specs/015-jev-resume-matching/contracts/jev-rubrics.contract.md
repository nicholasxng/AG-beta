# Contract: TypeSafe AI Jev Underwriting Rubrics

**Target**: `api.typesafe.ai/systemone`  
**Client**: `@typesafe-ai/sdk` (`createTypeSafeClient()`)  
**Pinned Model**: `jev-latest` (or `jev-1.13.0`)  
**SLA**: < 300ms p50, 1500ms timeout per listing

---

## 1. Request Payload Schema

```json
{
  "state": {
    "candidate": {
      "targetDiscipline": "Senior Full-Stack Engineer",
      "location": {
        "city": "San Francisco",
        "state": "CA",
        "country": "USA",
        "isRemote": true
      },
      "compensationExpectations": {
        "target": 185000,
        "currency": "USD"
      },
      "resumeText": "SASHA BERNOULLI\n...\nSenior Product Engineer | CloudSync Systems\n- Led frontend architecture redesign for cloud orchestration dashboard...",
      "careerMemories": [
        {
          "id": "mem_1",
          "memory": "Prefers high-autonomy environments with modern TypeScript and distributed systems; avoids legacy monolith maintenance.",
          "confidence": 0.95
        }
      ]
    },
    "job": {
      "title": "Staff Platform Engineer",
      "company": "DataStream Networks",
      "level": "Staff",
      "location": {
        "city": "San Francisco",
        "isRemote": true
      },
      "publishedSalary": "$190,000 - $225,000",
      "descriptionText": "DataStream Networks is looking for a Staff Platform Engineer to architect and scale our real-time streaming data ingestion pipelines..."
    }
  },
  "questions": {
    "hiring_manager_defensibility": {
      "type": "choice",
      "instructions": "Evaluate candidate fit for this specific job posting. How defensible would hiring this candidate be to the hiring manager and committee for THIS specific role?",
      "criteria": {
        "exceptional_direct_hire": "Direct match: The candidate background, functional discipline, and seniority directly satisfy the primary responsibilities and core qualifications of this specific job posting.",
        "defensible_adjacent_hire": "Defensible adjacent hire: The candidate has strong transferable skills, relevant domain capabilities, or equivalent operational depth in an adjacent area, making them a viable, defensible candidate with manageable onboarding or domain adaptation.",
        "moderate_stretch_hire": "Moderate stretch: The candidate has some relevant foundational skills, but possesses significant gaps in seniority, core competencies, or required domain track record for this specific role.",
        "indefensible_mismatch": "Indefensible mismatch: The candidate background fundamentally does not match the functional discipline, profession, or core requirements of this role."
      }
    },
    "transferable_competency_depth": {
      "type": "score",
      "instructions": "Rate the candidate functional competency depth and mastery against the core responsibilities and professional requirements specified in this job posting. Score based on verified track record, ownership, and scope demonstrated in their experience bullets, ignoring self-proclaimed skill keyword lists. When torn between two levels, pick the lower.",
      "criteria": [
        "Level 0: None / Unrelated. The candidate shows no demonstrated track record or capability in the primary functional competencies required by this role.",
        "Level 1: Foundational / Task-Level. The candidate has basic exposure, junior experience, or task-oriented execution under close direction in the required competencies, but lacks independent end-to-end ownership.",
        "Level 2: Fully Independent Practitioner. The candidate demonstrates solid, independent competence executing core day-to-day responsibilities of this role with standard complexity and minimal supervision.",
        "Level 3: Senior / Advanced Lead. The candidate demonstrates advanced mastery, complex problem-solving, high-impact outcomes, and cross-functional leadership or mentorship in the competencies required by this role.",
        "Level 4: Expert / Strategic Leader. The candidate demonstrates top-tier mastery, organizational impact, strategic direction, or deep specialized authority in the domain of this role."
      ]
    },
    "ats_keyword_vulnerability": {
      "type": "noul",
      "instructions": "Will standard applicant tracking systems (ATS) or initial recruiter keyword screens likely downrank or filter out this candidate for this role due to missing explicit title matches, exact industry jargon, or specific credential/tool keywords mentioned in the job description?"
    },
    "bridgeable_gap_type": {
      "type": "choice",
      "instructions": "What is the primary nature of the gap between the candidate background and this specific job requirements?",
      "criteria": {
        "direct_fit_minimal_gap": "Background and terminology align directly; candidate meets or exceeds core expectations.",
        "terminology_or_tooling_only": "Core functional competence and execution depth transfer cleanly; gap is purely specific internal tools, software packages, or domain-specific terminology.",
        "domain_or_context_adaptation": "Core professional skills transfer directly, but candidate must adapt to a new industry vertical, business model, or operating environment.",
        "seniority_or_scope_stretch": "Relevant functional domain, but the role requires significantly larger scope, team size, budget, or strategic authority than candidate has previously owned.",
        "unbridgeable_deficit": "Fundamental mismatch in core discipline, required licenses/accreditations, or basic functional capability."
      }
    },
    "cultural_alignment": {
      "type": "score",
      "instructions": "Based on the candidate career memories, working style preferences, and values, rate their cultural and environmental alignment with this company and role. (If memories are empty, default to Level 2).",
      "criteria": [
        "Level 0: Active misalignment (contradicts candidate stated preferences or working style).",
        "Level 1: Minor friction or potential cultural mismatch.",
        "Level 2: Neutral / Standard alignment with typical professional expectations.",
        "Level 3: Strong positive alignment with candidate preferred operating style.",
        "Level 4: Exceptional alignment with candidate articulated career trajectory and values."
      ]
    }
  }
}
```

---

## 2. Response Payload Schema

```json
{
  "answers": {
    "hiring_manager_defensibility": {
      "type": "choice",
      "choice": "exceptional_direct_hire",
      "confidence": 0.94,
      "probabilities": {
        "exceptional_direct_hire": 0.94,
        "defensible_adjacent_hire": 0.05,
        "moderate_stretch_hire": 0.01,
        "indefensible_mismatch": 0.00
      }
    },
    "transferable_competency_depth": {
      "type": "score",
      "score": 3.85,
      "confidence": 0.98,
      "legend": {
        "0": "Level 0: None / Unrelated",
        "1": "Level 1: Foundational / Task-Level",
        "2": "Level 2: Fully Independent Practitioner",
        "3": "Level 3: Senior / Advanced Lead",
        "4": "Level 4: Expert / Strategic Leader"
      },
      "probabilities": {
        "0": 0.00,
        "1": 0.00,
        "2": 0.01,
        "3": 0.15,
        "4": 0.84
      }
    },
    "ats_keyword_vulnerability": {
      "type": "noul",
      "noul": 0.18
    },
    "bridgeable_gap_type": {
      "type": "choice",
      "choice": "direct_fit_minimal_gap",
      "confidence": 0.91,
      "probabilities": {
        "direct_fit_minimal_gap": 0.91,
        "terminology_or_tooling_only": 0.08,
        "domain_or_context_adaptation": 0.01,
        "seniority_or_scope_stretch": 0.00,
        "unbridgeable_deficit": 0.00
      }
    },
    "cultural_alignment": {
      "type": "score",
      "score": 3.0,
      "confidence": 0.88,
      "legend": {
        "0": "Level 0: Active misalignment",
        "1": "Level 1: Minor friction",
        "2": "Level 2: Neutral / Standard",
        "3": "Level 3: Strong positive alignment",
        "4": "Level 4: Exceptional alignment"
      },
      "probabilities": {
        "0": 0.00,
        "1": 0.02,
        "2": 0.10,
        "3": 0.82,
        "4": 0.06
      }
    }
  }
}
```
