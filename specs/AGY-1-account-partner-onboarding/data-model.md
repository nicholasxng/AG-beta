# Phase 1: Data Model

## UserProfile
Maintained in LangGraph state during session, then saved to Firestore document upon conclusion.
- `id` (string): Unique user identifier.
- `experience` (string): Extracted professional history.
- `skills` (string[]): List of hard/soft skills.
- `intangibles` (string): Behavioral/working style characteristics.
- `motivations` (string): Driving factors.
- `nextRole` (string): Desired future position.
- `status` (enum: 'PENDING', 'VERIFYING', 'COMPLETE')

## ChatMessage
- `id` (string)
- `role` ('human' | 'ai')
- `content` (string)
