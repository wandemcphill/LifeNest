import Link from 'next/link';
import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { askAssistant, type AssistantReply } from '../../console/console-api';
import {
  ConsoleLayout,
  consoleCardStyle,
  consoleInputStyle,
  consolePrimaryButtonStyle,
} from '../../console/console-shell';

interface Turn {
  readonly id: string;
  readonly role: 'you' | 'copilot';
  readonly text: string;
  readonly reply?: AssistantReply;
}

const PROMPTS = [
  'How do I set up my clinic?',
  'Add a service',
  'Invite my staff',
  'How do I get verified?',
];

// "Set up my clinic" copilot. Surfaces the grounded assistant backend
// (POST /assistant/message) under the institution_console context, which routes
// to the org-onboarding tool and returns console deep-links.
const ConsoleAssistantPage: ConsolePage = () => {
  const { authorizedRequest } = useConsoleAuth();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const seq = useRef(0);

  const send = useCallback(
    async (message: string) => {
      const text = message.trim();
      if (!text || busy) {
        return;
      }
      seq.current += 1;
      const youId = `you-${seq.current}`;
      setTurns((prev) => [...prev, { id: youId, role: 'you', text }]);
      setInput('');
      setBusy(true);
      setError(undefined);
      try {
        const reply = await authorizedRequest((token) => askAssistant(token, text));
        seq.current += 1;
        setTurns((prev) => [
          ...prev,
          { id: `copilot-${seq.current}`, role: 'copilot', text: reply.reply, reply },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The copilot could not respond.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, busy],
  );

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  return (
    <ConsoleLayout
      title="Setup copilot"
      eyebrow="Ask LifeNest"
      description="Tell the copilot what you want to do and it will guide you to the right place. It never sees patient data — it just helps you run your organization."
    >
      <section style={{ ...consoleCardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {turns.length === 0 ? (
          <div style={emptyStyle}>
            <p style={{ margin: 0, fontWeight: 700 }}>What would you like to do first?</p>
            <div style={promptRowStyle}>
              {PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void send(prompt)}
                  style={promptChipStyle}
                  disabled={busy}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div style={threadStyle}>
            {turns.map((turn) =>
              turn.role === 'you' ? (
                <div key={turn.id} style={youBubbleStyle}>
                  {turn.text}
                </div>
              ) : (
                <div key={turn.id} style={copilotBubbleStyle}>
                  <p style={{ margin: 0 }}>{turn.text}</p>
                  {turn.reply && turn.reply.suggestedActions.length > 0 && (
                    <div style={actionRowStyle}>
                      {turn.reply.suggestedActions.map((action) =>
                        action.route && action.route.startsWith('/console') ? (
                          <Link key={action.label} href={action.route} style={actionLinkStyle}>
                            {action.label}
                          </Link>
                        ) : (
                          <span key={action.label} style={actionChipStyle}>
                            {action.label}
                          </span>
                        ),
                      )}
                    </div>
                  )}
                  {turn.reply && turn.reply.disclaimers.length > 0 && (
                    <p style={disclaimerStyle}>{turn.reply.disclaimers.join(' ')}</p>
                  )}
                </div>
              ),
            )}
            {busy && <div style={copilotBubbleStyle}>Thinking…</div>}
          </div>
        )}

        {error && <p style={errorStyle}>{error}</p>}

        <form onSubmit={onSubmit} style={formStyle}>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask the copilot…"
            style={{ ...consoleInputStyle, flex: 1 }}
            disabled={busy}
          />
          <button type="submit" style={consolePrimaryButtonStyle} disabled={busy || !input.trim()}>
            Send
          </button>
        </form>
      </section>
    </ConsoleLayout>
  );
};

export default ConsoleAssistantPage;

const emptyStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 12 };
const promptRowStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const promptChipStyle: CSSProperties = {
  padding: '8px 12px',
  border: '1px solid #C7D0C5',
  borderRadius: 999,
  background: '#F6F9F5',
  color: '#1F6E43',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
};
const threadStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10 };
const youBubbleStyle: CSSProperties = {
  alignSelf: 'flex-end',
  maxWidth: '80%',
  padding: '9px 13px',
  borderRadius: '12px 12px 2px 12px',
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 14,
};
const copilotBubbleStyle: CSSProperties = {
  alignSelf: 'flex-start',
  maxWidth: '85%',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '11px 14px',
  borderRadius: '12px 12px 12px 2px',
  background: '#EEF3EC',
  color: '#1F2923',
  fontSize: 14,
  lineHeight: 1.5,
};
const actionRowStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const actionLinkStyle: CSSProperties = {
  padding: '6px 12px',
  borderRadius: 7,
  border: '1px solid #1F6E43',
  background: '#FFFFFF',
  color: '#1F6E43',
  fontSize: 13,
  fontWeight: 800,
  textDecoration: 'none',
};
const actionChipStyle: CSSProperties = {
  padding: '6px 12px',
  borderRadius: 7,
  background: '#DCE6DC',
  color: '#465049',
  fontSize: 13,
  fontWeight: 700,
};
const disclaimerStyle: CSSProperties = { margin: 0, fontSize: 12, color: '#6B746C' };
const errorStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#B4231F', fontWeight: 700 };
const formStyle: CSSProperties = { display: 'flex', gap: 8 };
