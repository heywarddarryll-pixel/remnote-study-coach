export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export async function askClaude(opts: {
  apiKey: string;
  model: string;
  system: string;
  messages: ChatMessage[];
}): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': opts.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: opts.model,
      max_tokens: 1500,
      system: opts.system,
      messages: opts.messages,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401) throw new Error('API key was rejected. Check it in Settings → Plugins → Study Coach.');
    throw new Error(msg);
  }
  return (data.content || [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('\n')
    .trim();
}
