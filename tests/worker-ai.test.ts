import { describe, it, expect } from 'vitest';
import { classifyBlockerWithAI } from '../apps/worker/src/services/ai.js';
import { withExponentialRetry } from '../packages/shared/src/index.js';

describe('@socialvert/worker AI classifier & retry utilities', () => {
  it('classifies missing client assets cleanly in offline fallback mode', async () => {
    delete process.env.OPENAI_API_KEY;
    const result = await classifyBlockerWithAI({
      logId: 'log-1',
      userName: 'Ananya Roy',
      role: 'VIDEO_EDITOR',
      blockersRaw: 'Missing 4K B-roll raw footage link from brand Google Drive',
    });

    expect(result.category).toBe('MISSING_CLIENT_ASSETS');
    expect(result.attribution).toBe('CLIENT_DEPENDENCY');
    expect(result.severity).toBeGreaterThanOrEqual(3);
  });

  it('classifies Premiere render crashes as TOOLING', async () => {
    delete process.env.OPENAI_API_KEY;
    const result = await classifyBlockerWithAI({
      logId: 'log-2',
      userName: 'Kabir Verma',
      role: 'VIDEO_EDITOR',
      blockersRaw: 'Premiere Pro dynamic link crash during 4K export render',
    });

    expect(result.category).toBe('RENDER_TECH_ISSUE');
    expect(result.attribution).toBe('TOOLING');
  });

  it('retries transient failures via withExponentialRetry', async () => {
    let attempts = 0;
    const val = await withExponentialRetry(
      async () => {
        attempts++;
        if (attempts < 3) throw new Error('Transient 429');
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 10 }
    );
    expect(val).toBe('ok');
    expect(attempts).toBe(3);
  });
});
