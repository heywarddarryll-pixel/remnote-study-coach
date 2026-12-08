import React, { useEffect, useRef, useState } from 'react';
import { renderWidget, usePlugin, useTrackerPlugin, useSessionStorageState } from '@remnote/plugin-sdk';
import { askClaude, type ChatMessage } from '../lib/api';
import { buildSystemPrompt, SUBJECT_OPTIONS } from '../lib/prompt';
import '../style.css';
import '../study_coach.css';
import { addCardsToRemNote, getStudyRem, parseCards, remTitle, remToOutline } from '../lib/remnote';

type Session = {
  remId: string;
  title: string;
  system: string;
  messages: ChatMessage[];
  ended: boolean;
};

/** Tiny markdown: fenced code blocks, inline code and **bold**. */
function Markdown({ text }: { text: string }) {
  const parts = text.split(/```[a-zA-Z]*\n?/);
  return (
    <div>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="sc-code">
            {part.replace(/\n$/, '')}
          </pre>
        ) : (
          <div key={i} style={{ whiteSpace: 'pre-wrap' }}>
            {part.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, j) =>
              seg.startsWith('**') && seg.endsWith('**') ? (
                <strong key={j}>{seg.slice(2, -2)}</strong>
              ) : seg.startsWith('`') && seg.endsWith('`') && seg.length > 1 ? (
                <code key={j} className="sc-inline">
                  {seg.slice(1, -1)}
                </code>
              ) : (
                <React.Fragment key={j}>{seg}</React.Fragment>
              )
            )}
          </div>
        )
      )}
    </div>
  );
}

export const StudyCoach = () => {
  const plugin = usePlugin();
  const apiKey = useTrackerPlugin((p) => p.settings.getSetting<string>('api-key')) || '';
  const model = useTrackerPlugin((p) => p.settings.getSetting<string>('model')) || 'claude-sonnet-5-5';
  const defaultSubject = useTrackerPlugin((p) => p.settings.getSetting<string>('subject')) || 'auto';

  const [session, setSession] = useSessionStorageState<Session | null>('sc-session', null);
  const [subject, setSubject] = useState<string>('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cardStatus, setCardStatus] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeSubject = subject || defaultSubject;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages.length, busy]);

  async function send(next: Session, userText: string) {
    const messages: ChatMessage[] = [...next.messages, { role: 'user', content: userText }];
    const pending = { ...next, messages };
    setSession(pending);
    setBusy(true);
    setError('');
    try {
      const reply = await askClaude({ apiKey: apiKey.trim(), model, system: next.system, messages });
      setSession({
        ...pending,
        messages: [...messages, { role: 'assistant', content: reply }],
        ended: pending.ended || userText.startsWith('[END]'),
      });
    } catch (e: any) {
      setError(e?.message || String(e));
      setSession(next); // roll back so he can retry
      if (!userText.startsWith('[')) setInput(userText);
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setError('');
    setCardStatus('');
    if (!apiKey.trim()) {
      setError('Add your Anthropic API key first: Settings → Plugins → Study Coach.');
      return;
    }
    const rem = await getStudyRem(plugin);
    if (!rem) {
      setError('Open a document (or click into a Rem) that you want to study, then press Start.');
      return;
    }
    setBusy(true);
    const title = await remTitle(plugin, rem);
    const { text, count } = await remToOutline(plugin, rem);
    setBusy(false);
    if (count < 2) {
      setError(`"${title}" has almost no content under it. Open a document with notes in it.`);
      return;
    }
    const fresh: Session = {
      remId: rem._id,
      title,
      system: buildSystemPrompt(activeSubject, title, text),
      messages: [],
      ended: false,
    };
    await send(fresh, 'Start the session.');
  }

  function submit() {
    const text = input.trim();
    if (!text || !session || busy) return;
    setInput('');
    send(session, text);
  }

  function command(cmd: string) {
    if (!session || busy) return;
    send(session, cmd);
  }

  const lastAssistant = [...(session?.messages || [])].reverse().find((m) => m.role === 'assistant');
  const cards = session?.ended && lastAssistant ? parseCards(lastAssistant.content) : [];

  async function addCards() {
    if (!session) return;
    const parent = await plugin.rem.findOne(session.remId);
    if (!parent) {
      setCardStatus('Could not find the original document.');
      return;
    }
    try {
      const n = await addCardsToRemNote(plugin, parent, cards);
      setCardStatus(`Added ${n} flashcard${n === 1 ? '' : 's'} under "Study Coach review" in ${session.title}.`);
      await plugin.app.toast(`Study Coach: added ${n} flashcards`);
    } catch (e: any) {
      setCardStatus('Could not add cards: ' + (e?.message || e));
    }
  }

  // ---------- render ----------
  if (!session) {
    return (
      <div className="sc-root">
        <h1 className="sc-title">🎓 Study Coach</h1>
        <p className="sc-muted">
          Open the notes you want to learn, then press Start. I'll ask one question at a time, grade your answers and
          turn what you miss into flashcards.
        </p>
        <label className="sc-label">Question style</label>
        <select className="sc-select" value={activeSubject} onChange={(e) => setSubject(e.target.value)}>
          {SUBJECT_OPTIONS.map((o) => (
            <option key={o.key} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button className="sc-btn sc-primary" onClick={start} disabled={busy}>
          {busy ? 'Reading your notes…' : 'Start on this document'}
        </button>
        {!apiKey && <p className="sc-warn">Needs your Anthropic API key in Settings → Plugins → Study Coach.</p>}
        {error && <p className="sc-error">{error}</p>}
      </div>
    );
  }

  const visible = session.messages.filter((m, i) => !(i === 0 && m.role === 'user'));

  return (
    <div className="sc-root">
      <div className="sc-header">
        <div className="sc-title" title={session.title}>
          🎓 {session.title}
        </div>
        <button
          className="sc-link"
          onClick={() => {
            setSession(null);
            setError('');
            setCardStatus('');
          }}
        >
          New session
        </button>
      </div>

      <div className="sc-chat">
        {visible.map((m, i) => (
          <div key={i} className={m.role === 'assistant' ? 'sc-msg sc-coach' : 'sc-msg sc-me'}>
            <Markdown text={m.content} />
          </div>
        ))}
        {busy && <div className="sc-msg sc-coach sc-muted">Thinking…</div>}
        <div ref={bottomRef} />
      </div>

      {error && <p className="sc-error">{error}</p>}

      {session.ended ? (
        <div className="sc-endbox">
          {cards.length > 0 ? (
            <button className="sc-btn sc-primary" onClick={addCards} disabled={!!cardStatus}>
              Add {cards.length} flashcard{cards.length === 1 ? '' : 's'} to RemNote
            </button>
          ) : (
            <p className="sc-muted">No flashcards to add from this session.</p>
          )}
          {cardStatus && <p className="sc-muted">{cardStatus}</p>}
        </div>
      ) : (
        <>
          <div className="sc-commands">
            {[
              ['Hint', '[HINT]'],
              ['Skip', '[SKIP]'],
              ['Harder', '[HARDER]'],
              ['Easier', '[EASIER]'],
              ['Speed round', '[SPEED ROUND]'],
              ['Exam mode', '[EXAM MODE]'],
              ['End + cards', '[END]'],
            ].map(([label, cmd]) => (
              <button key={cmd} className="sc-chip" disabled={busy} onClick={() => command(cmd)}>
                {label}
              </button>
            ))}
          </div>
          <textarea
            className="sc-input"
            rows={3}
            placeholder="Type your answer… (Enter to send, Shift+Enter for a new line)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <button className="sc-btn sc-primary" onClick={submit} disabled={busy || !input.trim()}>
            Send
          </button>
        </>
      )}
    </div>
  );
};

renderWidget(StudyCoach);
