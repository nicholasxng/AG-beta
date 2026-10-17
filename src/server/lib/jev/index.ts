/**
 * TypeSafe AI Jev System 1 Screening Library
 *
 * Provides fast screening (<150ms p50 / <300ms p95, <1500ms hard timeout)
 * using TypeSafe AI Jev decision rubrics for autonomous job discovery and
 * shift-left application simulation.
 */

export {
  DEFAULT_JEV_MODEL,
  DEFAULT_JEV_TIMEOUT_MS,
  getJevConfig,
} from '../../config/env';

// Core rubrics and client implementations are exported in Phase 2 (T007, T009):
// export * from './rubrics';
// export * from './typesafeClient';
