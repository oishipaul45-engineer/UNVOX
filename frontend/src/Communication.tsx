import {Accessibility, ArrowUpRight, Fingerprint, Hand, MessageCircle, MoveUpRight, Navigation, Square, TriangleAlert, Volume2} from 'lucide-react';

const phrases = [[MoveUpRight, 'I need a lift'], [Navigation, 'Please guide me'], [Accessibility, 'I need step-free access'], [MessageCircle, 'I want to communicate'], [Hand, 'I need assistance'], [TriangleAlert, 'There is a barrier']] as const;

type Props = {
  message: string;
  method: string;
  busy: boolean;
  onChange: (message: string) => void;
  onSpeak: () => void;
  onRemember: () => void;
};

export default function Communication({message, method, busy, onChange, onSpeak, onRemember}: Props) {
  // DOM order follows the chosen input, so keyboard and visual order agree.
  const parts = {
    phrases: <div className="phrase-list" key="phrases">{phrases.map(([Icon, phrase]) => <button key={phrase} onClick={() => onChange(phrase)} aria-pressed={message === phrase}><Icon size={20}/><span>{phrase}</span><ArrowUpRight size={15}/></button>)}</div>,
    editor: <label key="editor">Your message<textarea rows={3} maxLength={2000} value={message} onChange={event => onChange(event.target.value)} placeholder="There is no wrong way to begin."/></label>,
    speech: <div className="actions" key="speech"><button className="primary" disabled={!message.trim()} onClick={onSpeak}><Volume2 size={18}/> Speak aloud</button><button className="secondary" onClick={() => window.speechSynthesis?.cancel()}><Square size={14}/> Stop speech</button></div>,
  };
  const order: (keyof typeof parts)[] = method === 'typed text' ? ['editor', 'speech', 'phrases'] : method === 'speech output' ? ['speech', 'editor', 'phrases'] : ['phrases', 'editor', 'speech'];
  return <div className="communication"><span className="eyebrow">YOUR WORDS, YOUR CHOICE</span>{order.map(part => parts[part])}<button className="remember-button" disabled={busy || message.trim().length < 2} onClick={onRemember}><Fingerprint size={18}/> Confirm & remember <ArrowUpRight size={16}/></button><p className="fine-print">Only “Confirm & remember” sends this message to your private memory.</p></div>;
}
