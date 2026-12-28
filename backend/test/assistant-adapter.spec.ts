import { OpenAiCompatibleAdapter } from '../src/assistant/assistant-adapter';
import { loadEnv } from '../src/config/env';

describe('Adapter AI — tùy chọn planner không đổi summary/ask', () => {
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  it('mặc định không ép JSON/max_tokens, planner có thể yêu cầu riêng', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] })));
    const adapter = new OpenAiCompatibleAdapter({ ...loadEnv(), AI_BASE_URL: 'https://example.test/v1/', AI_MODEL: 'fake' });
    await adapter.complete([{ role: 'user', content: 'summary' }]);
    const plain = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(plain.response_format).toBeUndefined();
    expect(plain.max_tokens).toBeUndefined();
    expect(plain).not.toHaveProperty('reasoning_effort');
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] })));
    await adapter.complete([{ role: 'user', content: 'planner' }], { json: true, timeoutMs: 45000, maxTokens: 3500, reasoningEffort: 'low' });
    expect(fetchMock.mock.calls[1]![0]).toBe('https://example.test/v1/chat/completions');
    expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toMatchObject({ response_format: { type: 'json_object' }, max_tokens: 3500, reasoning_effort: 'low' });
  });
  it('không truyền timeout riêng thì theo AI_TIMEOUT_MS', async () => {
    jest.useFakeTimers();
    let aborted = false;
    jest.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => { aborted = true; reject(new DOMException('x', 'AbortError')); });
    }));
    const adapter = new OpenAiCompatibleAdapter({ ...loadEnv(), AI_BASE_URL: 'https://example.test/v1', AI_TIMEOUT_MS: 25_000 });
    const assertion = expect(adapter.complete([{ role: 'user', content: 'ask' }])).rejects.toMatchObject({ kind: 'timeout' });
    await jest.advanceTimersByTimeAsync(24_000);
    expect(aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1_000);
    await assertion;
  });
  it('hết timeout riêng sẽ abort và trả lỗi đã lọc', async () => {
    jest.useFakeTimers();
    jest.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(new DOMException('secret', 'AbortError')));
    }));
    const adapter = new OpenAiCompatibleAdapter({ ...loadEnv(), AI_BASE_URL: 'https://example.test/v1' });
    const completion = adapter.complete([{ role: 'user', content: 'planner' }], { timeoutMs: 1500 });
    const assertion = expect(completion).rejects.toMatchObject({ kind: 'timeout', message: 'Hết thời gian chờ AI provider.' });
    await jest.advanceTimersByTimeAsync(1500);
    await assertion;
  });
});
