/** Telugu / Kannada explanations under English text, controlled by Settings.explainLangs. */
import { store, useAppState } from '../core/store';
import { EXPLAIN_LANGS, explainFor, type ExplainLang } from '../i18n/explain';

const NATIVE: Record<ExplainLang, string> = { te: 'తెలుగు', kn: 'ಕನ್ನಡ' };

/** Shows the explanation for `k` (a key in TX) or for an exact English feedback string. Renders nothing when off or missing. */
export function Explain({ k, text, className = '' }: { k?: string; text?: string; className?: string }) {
  const langs = useAppState().settings.explainLangs;
  const items = explainFor(langs, k, text);
  if (!items.length) return null;
  return (
    <div className={`explain ${className}`} data-testid="explain">
      {items.map((it) => (
        <p key={it.lang} lang={it.lang} className="explain-line"><span className="explain-tag">{NATIVE[it.lang]}</span>{it.text}</p>
      ))}
    </div>
  );
}

export function toggleExplainLang(l: ExplainLang) {
  const cur = store.get().settings.explainLangs;
  store.updateSettings({ explainLangs: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l] });
}

/** Compact on/off buttons for each explanation language. */
export function LangToggle() {
  const langs = useAppState().settings.explainLangs;
  return (
    <div className="lang-toggle" role="group" aria-label="Explanation languages">
      {EXPLAIN_LANGS.map((l) => (
        <button key={l.id} type="button" className={`chip selectable ${langs.includes(l.id) ? 'on' : ''}`} aria-pressed={langs.includes(l.id)}
          onClick={() => toggleExplainLang(l.id)} title={`${l.name} explanations`} data-testid={`xlang-${l.id}`}>{l.native}</button>
      ))}
    </div>
  );
}
