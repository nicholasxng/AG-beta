# Feature Specification: account-partner-onboarding

**Feature Branch**: `[001-agy-1]`

**Created**: 2026-06-17

**Input**: User description: "first user journey for this app. user logs in via a full-page split-screen Login component, if it's their first time or there is no resume stored for their profile, present a full-page split-screen FTUE (First Time User Experience) sequence to upload their resume (.pdf or .docx). the account partner agent will ingest the resume and build a profile of the user in the backend, and present the summary in the front end in the "profile canvas" (refer to the mock data as reference of what to present). At the same time and meet-and-greet session will take place where the agent will start a chat by asking if the information is correct or not. The user will take this opportunity to clarify or make corrections. if no changes, then the user can set something in the affirmative to move on. the account partner then can ask clarifying questions to understand the user beyond the resume. there are no preset questions, and the goal is to work until the account partners is satisfied that it knows the user as well as a teammate of a few years. once the chat is concluded, the account partner can read back their profile/understanding of the users experience, skills, intangibles, motivations, and what they're looking for in their next role. re-use any backend or infrastructure components from /AG-temp that you find may help. I have a gemini key in .env, use that, and select the lowest cost model to start. rename career coach to account partner."

## Clarifications

### Session 2026-06-17

- Q: How should the working draft of the user profile be managed and persisted during the chat session? → A: Maintain working draft in LangGraph state, then persist to a single Firestore document at the end of the chat.
- Q: How should the LLM responses be delivered to the chat UI during this interaction? → A: Streamed token-by-token with explicit fallback, retry mechanisms, and user-facing error messages if the stream hangs or fails.
- Q: If the initial resume extraction fails completely, how should the system proceed? → A: Present an empty profile canvas for manual entry, then automatically resume the normal LLM extraction workflow on the manually provided text.
- Q: How should loading or processing states be presented to the user? → A: Show a status animation whenever loading or processing occurs within a component.
- Q: Do we want to do a deep dive into the Account Partner persona in this development cycle? → A: Defer to next release; stick to a baseline helpful/professional persona for AGY-1.
- Q: How should model fallbacks and loop detection be handled? → A: Use LangChain's native `.withFallbacks()` for routing. Implement repetition loop detection (`detectRepetition`) as a LangGraph node or output parser middleware to prevent hangs.
- Q: How should model selection be configured? → A: Model selection and fallbacks should be configured at the code level. Developers can reference [Google's Models Doc](https://ai.google.dev/gemini-api/docs/models.md.txt) to verify model availability.

### Session 2026-06-29

- Q: Which decomposed views (InboxView, ProfileView, JobsView, DocumentsView, CoachingView) should carry real functionality vs. be placeholder stubs in AGY-1? → A: Only ProfileView and CoachingView are functional; InboxView, JobsView, and DocumentsView are navigable stubs rendering a "Coming Soon" placeholder state.
- Q: What is the canonical mapping between spec terms ("profile canvas", "Profile Editor", "chat interface") and component names, and should CoachingView be renamed? → A: ProfileView contains both the read-only "profile canvas" summary and the "Profile Editor" tab. CoachingView is renamed to PartnerView (aligning with "Account Partner" branding) and serves as the "chat interface" / "meet and greet".
- Q: When extracting subcomponents (AGY-59/60), should they be restyled to DESIGN.md compliance in the same ticket or a follow-up? → A: Extract as-is first (mechanical refactor); minor DESIGN.md tweaks in a follow-up ticket. The branch already has most styling updated.
- Q: Should AGY-59 extract all four subcomponents (NavItem, JobListItem, KanbanCard, DocCard) or only those used by functional views? → A: Extract all four now; the mechanical lift is small and deferring would leave dead code in the monolith.
- Q: After AGY-59/60 decomposition, should JackAndJillLayout.tsx remain and what should it be called? → A: Keep as a thin layout shell (sidebar navigation, view routing, split-panel structure) and rename from JackAndJillLayout to AppShell, since "JackAndJill" was just a reference website name.
- Q: How should the resume document be processed prior to extraction? → A: Send the raw `.pdf` or `.docx` binary directly to the Gemini multimodal API for native spatial extraction, rather than parsing locally.

### Session 2026-07-03

- Q: How should the system support future job search keyword matching given the previous decision to discard the raw resume? → A: We must store the raw resume securely in Firebase Storage specifically for the job search agent.
- Q: Since we are now storing the raw resume securely in Firebase Storage, how should we link it to the user's profile? → A: Store the Firebase Storage path/URL in the User Profile Firestore document to easily reference it later.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Resume Upload & Initial Profile Generation (Priority: P1)

When a new user logs into the application for the first time, they need to provide their baseline professional background so the Account Partner can start assisting them.

**Why this priority**: Without a resume, the Account Partner agent has no context to begin a meaningful interaction. This is the required first step of the journey.

**Independent Test**: Can be fully tested by logging in with a new account, observing the FTUE split-screen sequence, uploading a sample PDF on the Upload step, and verifying that the "profile canvas" populates with the extracted data.

**Acceptance Scenarios**:

1. **Given** a new user with no stored resume logs in, **When** the dashboard logic runs, **Then** a 4-step split-screen FTUE (Welcome -> Intent -> Upload CV -> Voicemail) is presented, prompting them to upload a `.pdf` or `.docx` resume.
2. **Given** the FTUE Upload screen is visible, **When** the user uploads a valid resume document, **Then** the system ingests it and populates the "profile canvas" with an extracted summary of their background.

---

### User Story 2 - Account Partner Meet & Greet Verification (Priority: P1)

Once the resume is processed, the Account Partner initiates a chat to verify the extracted information with the user and gather deeper context.

**Why this priority**: Resumes only tell part of the story and OCR/LLM extraction isn't perfect. Verification ensures data accuracy and builds the human-agent relationship.

**Independent Test**: Can be fully tested by reviewing the initial chat message, providing corrections or confirmations via chat, and observing the agent's dynamic follow-up questions.

**Acceptance Scenarios**:

1. **Given** the profile canvas is populated, **When** the user looks at the chat interface, **Then** the Account Partner has sent an initial message asking the user to verify the extracted information.
2. **Given** the verification prompt, **When** the user provides corrections via chat, **Then** the Account Partner acknowledges the changes and updates its internal understanding of the user.
3. **Given** the verification is complete, **When** the user confirms the profile is accurate, **Then** the Account Partner dynamically generates follow-up questions to understand the user's intangibles and motivations.

---

### User Story 3 - Final Profile Synthesis (Priority: P2)

After the interactive interview concludes, the Account Partner reads back a comprehensive understanding of the user to confirm alignment.

**Why this priority**: It closes the onboarding loop, demonstrating to the user that the AI agent fully understands their professional background, goals, and working style.

**Independent Test**: Can be fully tested by concluding the chat interview and verifying that the agent provides a holistic summary covering all required dimensions.

**Acceptance Scenarios**:

1. **Given** an ongoing meet-and-greet chat, **When** the Account Partner determines it has gathered sufficient context (exit condition: all 5 profile dimensions are populated and explicitly confirmed by the user), **Then** the agent formally concludes the interview phase.
2. **Given** the interview has concluded, **When** the final message is sent, **Then** the Account Partner provides a read-back summary detailing the user's experience, skills, intangibles, motivations, and explicitly structures their "target next role" into a **Tiered Search Brief Matrix** (categorizing Location, Compensation, Company Culture, and Role across fit levels: Excellent Fit, Good Fit, Borderline, and Not a Fit).

---

### User Story 4 - GUI Profile Editor (Priority: P2)

Users need the ability to view and manually edit their profile at any time to save tokens and maintain direct control over their data.

**Why this priority**: Empowers users, reduces API token costs, and handles edge cases where the LLM fails to accurately capture nuances.

**Independent Test**: Can be fully tested by navigating to the Profile Editor tab, modifying the raw JSON, saving, and verifying the Firestore database updates correctly.

**Acceptance Scenarios**:

1. **Given** the user is logged in, **When** they navigate to the "Profile Editor" tab, **Then** they see their raw profile in an editable JSON format alongside a Job Aid explaining how to edit it.
2. **Given** the Profile Editor is open, **When** the user clicks Save, **Then** the system validates the JSON and persists it to the Firestore database.
3. **Given** an active (running) chat session exists, **When** the user navigates to the Profile Editor, **Then** the editor is locked (read-only) to prevent race conditions.
4. **Given** a paused chat session exists, **When** the user saves a profile edit, **Then** the LangGraph thread state is explicitly updated with the new profile.
5. **Given** the user is viewing the Search Brief section of their profile, **When** they want to refine their preferences, **Then** the UI provides a structured matrix categorized by (Location, Compensation, Company Culture, Role). Each category has rows for fit levels (Excellent Fit, Good Fit, Borderline, Not a Fit). Each row displays existing signals as text pills and includes a "+ Add signal" button.
6. **Given** the user clicks "+ Add signal" for a specific fit level, **When** the modal opens, **Then** they are presented with a text area to "Describe a signal that indicates this fit level..." and an example, allowing them to explicitly define criteria.

---

### User Story 5 - Resume Replacement & Profile Update (Priority: P2)

Users need the ability to update their baseline professional background by uploading a new resume, ensuring their profile reflects their most current experience.

**Why this priority**: Users frequently update their resumes; locking them into their initial upload would degrade the agent's usefulness over time.

**Independent Test**: Can be fully tested by uploading a new resume for an existing user, verifying the old file is overwritten in Firebase Storage, checking that the Profile Canvas updates, and confirming the Account Partner sends a chat message summarizing the changes.

**Acceptance Scenarios**:

1. **Given** the user has an existing profile, **When** they trigger the "Upload New Resume" action in the Profile Editor, **Then** they are prompted to upload a `.pdf` or `.docx` file.
2. **Given** a new resume is uploaded, **When** it is processed, **Then** the raw file replaces the existing one in Firebase Storage (no version control), and the Gemini API extracts the new data.
3. **Given** the new data is extracted, **When** the profile is updated, **Then** the Account Partner sends a new chat message in the existing thread acknowledging the upload and summarizing what has changed compared to the previous profile.

### User Story 6 - Returning User Continuity (Priority: P1)

Users who have previously completed onboarding or have an ongoing chat session need to resume their conversation exactly where they left off when they log back into the application.

**Why this priority**: Without continuity, users would lose their progress and be forced to restart the FTUE or meet-and-greet session upon every login, leading to a broken user experience.

**Independent Test**: Can be fully tested by logging in as an existing user with an ongoing or completed chat, verifying the FTUE is bypassed, and confirming the chat interface loads their entire conversation history.

**Acceptance Scenarios**:

1. **Given** a returning user with a stored resume logs in, **When** the dashboard logic runs, **Then** the FTUE (resume upload) is bypassed and they are taken directly to the main dashboard.
2. **Given** the user navigates to the PartnerView (chat interface), **When** the chat initializes, **Then** the system fetches the conversation history from the LangGraph checkpointer and displays the previous messages.
3. **Given** a returning user with no prior messages opens the chat, **When** the LLM generates a response, **Then** the system successfully initiates the conversation using a fallback human message to prevent API errors caused by empty histories.

### Edge Cases

- What happens when a user uploads an invalid file type or a corrupted document?
- If the initial LLM extraction fails (e.g. timeout or malformed PDF), the system gracefully falls back to an empty profile canvas. Once the user manually enters text, the normal extraction workflow resumes.
- If the chat stream hangs or fails midway, the system must detect the timeout, surface a user-friendly error message, and provide a retry mechanism to regenerate the response without losing session state.
- What happens if the user closes the browser midway through the meet-and-greet chat? The system relies on LangGraph checkpointing; when the user reconnects, they are placed exactly where they left off in the thread.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST detect users who do not have a stored resume upon login.
- **FR-002**: System MUST present a full-page split-screen FTUE sequence for resume upload (accepting only `.pdf` and `.docx` file formats) for users without a resume.
- **FR-002.1**: System MUST perform client-side file validation enforcing a 10MB file size limit and strict `.pdf` or `.docx` MIME type checks, displaying an error toast if validation fails before hitting the upload API.
- **FR-003**: System MUST extract structured professional information from the uploaded resume by sending the raw `.pdf` or `.docx` binary natively to the Gemini multimodal API, avoiding local parsing tools like `pdf-parse`.
- **FR-003.1**: If document ingestion fails, the system MUST present an empty profile canvas to allow manual text entry, and then resume the LLM extraction workflow on the manually entered text.
- **FR-003.2**: System MUST securely upload and store the raw `.pdf` or `.docx` resume in Firebase Storage to support future downstream job search and keyword matching agents. The storage path/URL MUST be saved in the User Profile Firestore document.
- **FR-004**: System MUST display the extracted profile summary in a dedicated "profile canvas" section on the frontend.
- **FR-005**: System MUST initiate an interactive chat session ("meet and greet") where the Account Partner agent asks the user to verify the extracted information. Responses MUST be streamed token-by-token to the UI for real-time responsiveness.
- **FR-005.1**: System MUST implement timeouts, retry mechanisms, and graceful error messages if the LLM generation hangs or fails during the chat session.
- **FR-006**: System MUST allow the user to make corrections to their profile data via natural language chat.
- **FR-007**: System MUST dynamically generate clarifying questions based on the user's specific profile to deepen understanding (no pre-scripted generic questions).
- **FR-008**: System MUST conclude the chat by providing a comprehensive summary of the user's experience, skills, intangibles, motivations, and target career goals.
- **FR-009**: The agent persona MUST be named "Account Partner" across all UI surfaces (renamed from "Career Coach").
- **FR-009.1**: Deep persona design is deferred; the agent MUST maintain a baseline helpful/professional tone for the MVP.
- **FR-009.2**: The main chat/interview view component MUST be named "PartnerView" (not "CoachingView") to maintain naming consistency with the Account Partner branding.
- **FR-010**: The backend MUST utilize a low-cost Gemini model for initial chat and extraction processing, authenticating via the `.env` key.
- **FR-011**: System MUST display a status animation whenever a component is actively loading or processing data.
- **FR-012**: System MUST implement model fallback routing using native LangChain fallback capabilities.
- **FR-013**: System MUST implement a repetition detection mechanism (`detectRepetition`) to prevent the LLM from entering infinite loops, particularly during structured generation.
- **FR-014**: System MUST allow configuring the primary and fallback LLM models at the code level, referencing the [official Gemini API models list](https://ai.google.dev/gemini-api/docs/models.md.txt) to verify model availability.
- **FR-015**: System MUST provide a dedicated "Profile Editor" tab in the main navigation.
- **FR-016**: System MUST expose the user's profile as editable raw JSON in the Profile Editor, accompanied by a "Job Aid" banner explaining safe editing practices.
- **FR-016.1**: System MUST provide a structured UI representation of the "Search Brief" matrix. This MUST be grouped by categories (Location, Compensation, Company Culture, Role) and sub-grouped by fit levels (Excellent Fit, Good Fit, Borderline, Not a Fit). Each fit level row MUST display existing signals as colored pills and an "+ Add signal" button.
- **FR-016.2**: System MUST present a modal when "+ Add signal" is clicked, containing a text area for free-text constraints and 'Cancel' / 'Add Signal' actions. Saving this modal MUST append the new signal to the corresponding fit level in the JSON and sync to Firestore.
- **FR-017**: System MUST validate the JSON schema on save and directly update the Firestore document.
- **FR-018**: System MUST push the updated JSON to the active LangGraph thread state (if a paused thread exists) upon saving.
- **FR-019**: System MUST strictly lock (disable) the Profile Editor whenever ANY chat session is actively running/streaming.
- **FR-020**: For AGY-1, only the ProfileView and PartnerView MUST carry real, tested functionality. InboxView, JobsView, and DocumentsView MUST be navigable from the main layout but MUST render a "Coming Soon" placeholder state with no backend integration.
- **FR-020.1**: ProfileView MUST contain both a read-only "profile canvas" summary display and the "Profile Editor" tab as distinct sub-views within the same top-level view.
- **FR-020.2**: After component decomposition, JackAndJillLayout.tsx MUST be renamed to AppShell.tsx and reduced to a thin layout shell responsible only for sidebar navigation, view routing, and the split-panel structure. All view content and reusable subcomponents MUST reside in their own files.
- **FR-021**: System MUST provide an "Upload New Resume" action within the Profile Editor interface.
- **FR-022**: System MUST allow the user to upload a `.pdf` or `.docx` file to replace their existing resume (enforcing the same 10MB limit and validation as FR-002.1).
- **FR-023**: System MUST overwrite the existing raw resume file in Firebase Storage (no versioning required).
- **FR-024**: System MUST process the new resume via the Gemini multimodal API to extract updated professional information.
- **FR-025**: System MUST update the existing User Profile with the newly extracted information using a smart merge that preserves manual edits or overrides previously made by the user in the Profile Editor.
- **FR-026**: System MUST trigger the Account Partner to send a chat message in the active session acknowledging the new resume and explicitly summarizing the detected changes (e.g., "I see you've added your recent role at Acme Corp...").

- **FR-027**: System MUST bypass the FTUE (First Time User Experience) for users who already have a stored resume in their profile upon login.
- **FR-028**: System MUST fetch and hydrate the chat interface with the user's historical conversation messages from the LangGraph checkpointer when a returning user loads the PartnerView.
- **FR-029**: System MUST handle cases where a returning user bypassed FTUE but has no existing chat history by safely injecting a fallback user message into the LLM context to prevent empty-content API errors.

### Key Entities

- **User Profile**: Represents the user's professional identity, containing extracted resume data, verified experience, skills, intangibles, motivations, and career goals. (Persisted as a single Firestore document at the end of the chat, maintained in LangGraph state during the session). Includes a reference (Storage path/URL) to the raw resume file stored in Firebase Storage. Displayed via the "profile canvas" (read-only summary) and editable via the "Profile Editor" tab, both housed within ProfileView.
- **Search Brief**: A structured subset of the User Profile that matrixes the user's career goals (Location, Compensation, Culture, Role) against fit levels (Excellent, Good, Borderline, Not a Fit), generated by the agent and manually editable via "Add signal" inputs.
- **Chat Session**: The active dialog thread between the user and the Account Partner, storing conversation history and agent state.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of users without a resume are successfully prompted with the split-screen FTUE sequence upon login.
- **SC-002**: Resume extraction correctly populates the profile canvas and is available for user review within 15 seconds of upload.
- **SC-003**: Users successfully modify incorrect profile data via natural language chat in at least 90% of correction attempts.
- **SC-004**: The system successfully generates a comprehensive final summary containing all 5 required dimensions (experience, skills, intangibles, motivations, next role) at the conclusion of the chat.
- **SC-005**: Users can successfully upload a replacement resume and receive an updated profile and chat acknowledgment within 20 seconds.
- **SC-006**: 100% of returning users bypass the FTUE and have their previous chat history successfully loaded without generating empty-state API errors.

## Assumptions

- Users have stable internet connectivity to maintain the chat session.
- Authentication functionality (login) is already in place or will be handled by existing standard mechanisms.
- The `gemini` API key is correctly configured and valid in the `.env` file.
- The UI components from `/AG-temp` can be adapted to fit the current application architecture.
- LangGraph orchestration will be used to manage the agent states and interrupts during the interview.
