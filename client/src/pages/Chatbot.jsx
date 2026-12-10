import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Button, ErrorBanner, Panel, inputCls } from '../components/ui.jsx';
import ArtBanner from '../components/ArtBanner.jsx';

const SUGGESTIONS = [
  'What is my win rate?',
  'What is my net profit?',
  'Which pair is my best?',
  'Which session is my worst?',
  'How did I do this week?',
  'What is my longest losing streak?',
  'What is my max drawdown?',
  'Do I do better when I follow my rules?'
];

export default function Chatbot() {
  const [messages, setMessages] = useState([
    { from: 'bot', text: 'Ask me about your results, for example your win rate, net profit or best pair.' }
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  // Keep the newest message in view
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const send = async (question) => {
    const message = question.trim();
    if (!message || busy) return;
    setError('');
    setBusy(true);
    setInput('');
    setMessages((m) => [...m, { from: 'user', text: message }]);
    try {
      const { reply } = await api.post('/chatbot', { message });
      setMessages((m) => [...m, { from: 'bot', text: reply }]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ArtBanner
        image="/images/sunrise-bull-bear.jpg"
        badge="Journal Assistant"
        title="Performance & Discipline Coach"
        subtitle="Ask instant questions about your win rate, streaks, drawdown, best pairs, and rule compliance."
      />
      <Panel>
        <div role="log" aria-live="polite" className="mb-4 h-96 space-y-3 overflow-y-auto pr-1">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
              <p
                className={`max-w-[85%] whitespace-pre-line rounded-xl px-3.5 py-2.5 text-sm ${
                  m.from === 'user' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs' : 'border border-rule/80 bg-paper/75 backdrop-blur-sm'
                }`}
              >
                {m.text}
              </p>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <ErrorBanner message={error} />

        <div className="mb-3 mt-2 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => send(s)}
              className="rounded border border-rule px-2.5 py-1 text-xs hover:bg-ink/5 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            className={inputCls}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={300}
            placeholder="Ask about your trades"
            aria-label="Your question"
          />
          <Button type="submit" disabled={busy || !input.trim()}>
            Ask
          </Button>
        </form>
      </Panel>
    </div>
  );
}
