/**
 * @deprecated — This file has been decomposed per AGY-59/AGY-60.
 *
 * The layout shell has been renamed to AppShell.tsx.
 * All subcomponents and views have been extracted into feature-grouped directories.
 *
 * This re-export exists solely for backward compatibility. New code should
 * import from './AppShell' directly.
 *
 * @see ./AppShell.tsx
 * @see ./sidebar/   — NavItem, RecentJobItem
 * @see ./chat/       — SuggestionChip
 * @see ./jobs/       — JobListItem, KanbanColumn, KanbanCard
 * @see ./documents/  — DocCard, TabButton
 * @see ./partner/    — PartnerTab, PartnerCard
 * @see ./views/      — InboxView, ProfileView, JobsView, DocumentsView, PartnerView
 */
export { default } from './AppShell';
