import { useState } from 'react';

export function RevealedRomanization({ text, initiallyVisible = false }: { text: string; initiallyVisible?: boolean }) {
  const [visible, setVisible] = useState(false);
  return initiallyVisible || visible
    ? <p className="romanization">{text}</p>
    : <button className="text-button" onClick={() => setVisible(true)}>查看羅馬拼音</button>;
}
