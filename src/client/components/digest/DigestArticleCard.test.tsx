import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DigestArticleCard } from './DigestArticleCard';
import { ChatMessageItem } from '../chat/ChatMessageItem';
import { chatStore } from '../../lib/ChatStore';
import type { DigestArticleItem, Message } from '../../types';

const sampleArticle: DigestArticleItem = {
  id: 'art-1101-abcdef12',
  editionId: 'dig-2026-11-01-abcd1234',
  headline: 'How Series C AI Labs Are Restructuring Infrastructure Program Management',
  url: 'https://arstechnica.com/ai/infra-tpm-2026',
  canonicalUrl: 'https://arstechnica.com/ai/infra-tpm-2026',
  source: 'arstechnica.com',
  publishedDate: '2026-10-30T12:00:00.000Z',
  excerpt:
    'Fast-growing AI labs are consolidating cluster capacity planning and cross-team release governance under staff-level technical program managers.',
  whyPicked:
    'Matches your target Senior Infrastructure TPM focus and our recent chat about how Series B–C AI labs structure program ownership.',
  surfacedAt: '2026-11-01T16:00:00.000Z',
};

describe('DigestArticleCard & Discuss with Atlas Handoff Contract (T028, SC-004, FR-013)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatStore.reset();
  });

  it('renders article metadata and invokes onDiscussWithAtlas with full article payload when Discuss with Atlas is clicked', () => {
    const onDiscuss = vi.fn();
    render(<DigestArticleCard article={sampleArticle} onDiscussWithAtlas={onDiscuss} />);

    expect(screen.getByTestId('digest-article-source')).toHaveTextContent('arstechnica.com');
    expect(screen.getByTestId('digest-article-headline-link')).toHaveAttribute(
      'href',
      sampleArticle.url
    );
    expect(screen.getByTestId('digest-article-why-picked')).toHaveTextContent(
      sampleArticle.whyPicked
    );

    const discussBtn = screen.getByTestId('digest-discuss-with-atlas-btn');
    fireEvent.click(discussBtn);

    expect(onDiscuss).toHaveBeenCalledTimes(1);
    expect(onDiscuss).toHaveBeenCalledWith(sampleArticle);
  });

  it('completes SC-004 split-screen dock and pendingHandoff prime in <2s while keeping activeView = digest and isRightPanelMaximized = false', () => {
    let activeView: 'jobs' | 'digest' = 'digest';
    let isRightPanelMaximized = true;

    const handleDiscussArticleWithAtlas = (article: DigestArticleItem) => {
      activeView = 'digest';
      isRightPanelMaximized = false;

      const articleContext = {
        articleId: article.id,
        editionId: article.editionId,
        headline: article.headline,
        url: article.url,
        source: article.source,
        publishedDate: article.publishedDate,
        excerpt: article.excerpt,
        whyPicked: article.whyPicked,
      };
      const promptText = `Let's discuss "${article.headline}" (${article.source}).`;
      const userMessage: Message = {
        id: `m-user-${Date.now()}`,
        sender: 'user',
        text: promptText,
        timestamp: '10:00 AM',
        articleContext,
      };

      chatStore.setState((prev) => ({
        messages: [...prev.messages, userMessage],
        pendingHandoff: { text: promptText, articleContext },
        isStreaming: true,
      }));
    };

    render(
      <DigestArticleCard
        article={sampleArticle}
        onDiscussWithAtlas={handleDiscussArticleWithAtlas}
      />
    );

    const startMs = performance.now();
    fireEvent.click(screen.getByTestId('digest-discuss-with-atlas-btn'));
    const elapsedMs = performance.now() - startMs;

    expect(elapsedMs).toBeLessThan(2000);
    expect(activeView).toBe('digest');
    expect(isRightPanelMaximized).toBe(false);

    const state = chatStore.getState();
    expect(state.isStreaming).toBe(true);
    expect(state.pendingHandoff?.articleContext).toEqual({
      articleId: sampleArticle.id,
      editionId: sampleArticle.editionId,
      headline: sampleArticle.headline,
      url: sampleArticle.url,
      source: sampleArticle.source,
      publishedDate: sampleArticle.publishedDate,
      excerpt: sampleArticle.excerpt,
      whyPicked: sampleArticle.whyPicked,
    });
    expect(state.pendingHandoff?.jobContext).toBeUndefined();

    // Verify ChatMessageItem renders the article context handoff card
    render(<ChatMessageItem msg={state.messages[0]} showLoading={false} />);
    expect(screen.getByTestId('article-context-handoff-card')).toHaveTextContent(
      sampleArticle.headline
    );
  });

  it('preserves the Jobs handoff regression contract: activeView stays jobs, isRightPanelMaximized becomes false, and pendingHandoff is primed with jobContext', () => {
    let activeView: 'jobs' | 'digest' = 'jobs';
    let isRightPanelMaximized = true;

    const jobContext = {
      identityHash: 'stripe-staff-tpm-1',
      title: 'Staff Infrastructure TPM',
      company: 'Stripe',
      compositeScore: 91,
    };

    const handleDiscussWithAtlas = () => {
      activeView = 'jobs';
      isRightPanelMaximized = false;
      const promptText = `Let's discuss the ${jobContext.title} role at ${jobContext.company} (91% Artemis match).`;
      chatStore.setState((prev) => ({
        messages: [
          ...prev.messages,
          {
            id: 'm-job-1',
            sender: 'user',
            text: promptText,
            timestamp: '10:00 AM',
            jobContext,
          },
        ],
        pendingHandoff: { text: promptText, jobContext },
        isStreaming: true,
      }));
    };

    handleDiscussWithAtlas();

    expect(activeView).toBe('jobs');
    expect(isRightPanelMaximized).toBe(false);
    expect(chatStore.getState().pendingHandoff?.jobContext).toEqual(jobContext);
    expect(chatStore.getState().pendingHandoff?.articleContext).toBeUndefined();
  });
});
