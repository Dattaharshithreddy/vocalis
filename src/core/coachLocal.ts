/**
 * Built-in coach: a structured, rule-based workflow that answers common questions from the learner's
 * own stored measurements. Used when no AI provider is configured or reachable, and always for safety.
 */
import { noteName } from '../audio/notes';
import { recommend } from './engine';
import { skillTrends, streak } from './stats';
import { SKILLS, type AppState, type SkillId } from './types';

export interface CoachReply { answer: string; suggestedSkill: SkillId | null; safety: boolean; source: string }

const SAFETY_RE = /\b(pain|painful|hurts?|hurting|sore|hoarse|hoarseness|strain(ed|ing)?|lost my voice|losing my voice|bleed|blood|burning|swollen|can'?t speak|cannot speak|nodules?|polyps?)\b/i;

export const SAFETY_MESSAGE =
  'Please stop singing for now. Pain, strain or hoarseness is a signal to rest, not something to practise through. ' +
  'Rest your voice, sip water, and avoid whispering or shouting. If the pain is sharp, or if hoarseness or voice changes last more than about two weeks, ' +
  'please see a doctor (an ENT / laryngologist) or a qualified voice specialist. I am a practice tool and cannot assess or diagnose a medical condition.';

export const mentionsHealthConcern = (q: string) => SAFETY_RE.test(q);

function pitchTendency(s: AppState): { n: number; avg: number } | null {
  const xs = s.attempts.filter((a) => a.analysis.reliable && (a.kind === 'pitch' || a.kind === 'sustain' || a.kind === 'melody'))
    .slice(-12).map((a) => a.analysis.summary.medianCents).filter((x): x is number => x != null && Number.isFinite(x));
  return xs.length >= 3 ? { n: xs.length, avg: xs.reduce((a, b) => a + b, 0) / xs.length } : null;
}

export function localCoach(question: string, s: AppState, useHistory: boolean): CoachReply {
  const q = question.toLowerCase();
  const reply = (answer: string, suggestedSkill: SkillId | null = null): CoachReply => ({ answer, suggestedSkill, safety: false, source: 'Built-in coach' });
  if (mentionsHealthConcern(question)) return { answer: SAFETY_MESSAGE, suggestedSkill: null, safety: true, source: 'Built-in coach' };

  const has = useHistory && s.attempts.length > 0;
  const tend = has ? pitchTendency(s) : null;
  const sk = (id: SkillId) => s.skills[id];
  const noData = useHistory
    ? 'I do not have any measured takes from you yet, so this is general guidance. '
    : 'You have not shared your practice history with me (see Settings → Privacy), so this is general guidance. ';

  if (/last (take|attempt|try|recording)|explain my/.test(q)) {
    const last = has ? s.attempts[s.attempts.length - 1] : undefined;
    if (!last) return reply(noData + 'Record a take in Practice Studio and I will walk you through what was measured.');
    const lines = last.feedback.points.map((p) => `• ${p.type === 'tip' ? 'Tip: ' : ''}${p.text}`);
    return reply(`Your last take was “${last.title}” (target ${last.targetLabel})${last.analysis.reliable ? `, score ${last.analysis.scores.overall}` : ', which could not be measured reliably'}. ${last.feedback.headline}.\n${lines.join('\n')}`, last.feedback.focus);
  }
  if (/score|scor(ed|ing)|calculat|how.*measur|cents?\b/.test(q)) {
    return reply('Scores come only from measurements. Pitch: for each note, 60% is the share of the take inside the tolerance band and 40% is how close your median pitch was (5 cents off = full marks, 100 cents = none). Stability: how much your pitch spreads once the note settles (±8 cents = full marks, ±60 = none). Timing: how evenly your sounds follow the beat after removing any constant delay, because device latency cannot be separated from your reaction time. A take passes at 70. If the recording was too noisy or too quiet to trust, it is marked unreliable and does not affect your mastery.');
  }
  if (/off[- ]?key|out of tune|flat|sharp|pitchy|wrong note|in tune/.test(q)) {
    let a = has && tend
      ? `Across your last ${tend.n} measured takes your median pitch was ${Math.abs(Math.round(tend.avg))} cents ${tend.avg < 0 ? 'flat (below the target)' : 'sharp (above the target)'} on average, and your pitch-matching mastery is ${Math.round(sk('pitch').mastery)}%. `
      : noData;
    a += 'Singing off-key almost always comes from the ear–voice loop, not from a “bad voice”: the note was not clearly imagined before singing, or you are not yet used to comparing your sound with the target. ';
    a += tend && tend.avg < -15 ? 'Because you tend to land under the note, listen to the reference, hum it quietly, and aim a little above where it feels natural. ' : tend && tend.avg > 15 ? 'Because you tend to land above the note, start softer and let the pitch settle down into the reference. ' : '';
    a += 'Practise single-note matching daily: listen, pause one second, sing softly, watch the line, and glide until it sits in the band.';
    return reply(a, 'pitch');
  }
  if (/match|same note|find the note|hit the note/.test(q)) {
    return reply((has ? `Your pitch-matching mastery is ${Math.round(sk('pitch').mastery)}% at level ${sk('pitch').level}. ` : noData) +
      'To match a note: (1) play the reference and listen to all of it; (2) stay silent for a second and hear it in your head; (3) hum softly and slide slowly up or down until your hum blends with the memory of the note; (4) open to “ahh” without changing pitch; (5) check the line against the band and adjust. Start with your home note in Practice Studio — it is placed in the most comfortable part of your measured range.', 'pitch');
  }
  if (/crack|break|flip|yodel/.test(q)) {
    return reply('Voice cracks are sudden jumps in pitch, and they are normal while learning. They typically happen when moving between lower and higher parts of the voice, when pushing volume to reach a note, or when the breath flow changes suddenly. I cannot tell from pitch data why your particular voice cracks. What usually helps: sing more quietly through the area where it happens, slide through it slowly on “oo” or a lip trill (the Gentle siren exercise), and keep exercises inside your comfortable range. If cracking comes with pain or lasting hoarseness, stop and see a doctor or voice specialist.', 'transitions');
  }
  if (/warm[- ]?up|before (i )?sing|start (a |my )?(session|practice)/.test(q)) {
    return reply('A gentle 3-minute warm-up: (1) a few relaxed low breaths with shoulders down; (2) hum “mmm” on your home note for 5 seconds, three times; (3) lip trills or a soft “oo” sliding slowly up and down like a siren, four or five times; (4) one easy five-note pattern. Keep everything quiet and easy — nothing in a warm-up should feel like effort. In Practice Studio, “Gentle siren” is the warm-up exercise.', 'transitions');
  }
  if (/smooth|legato|connect|transition|jump|between notes/.test(q)) {
    return reply((has ? `Your note-transition mastery is ${Math.round(sk('transitions').mastery)}% at level ${sk('transitions').level}. ` : noData) +
      'Smooth singing keeps the air moving through every note change. Practise slides first (siren), then two-note patterns sung on one vowel with no gap, then add notes one at a time. Hear the next note in your head before you move to it, and change exactly when the line reaches the next bar.', 'transitions');
  }
  if (/rhythm|timing|beat|tempo|rush|drag|late|early/.test(q)) {
    const last = has ? [...s.attempts].reverse().find((a) => a.analysis.rhythm && a.analysis.reliable) : undefined;
    return reply((last?.analysis.rhythm ? `In your most recent rhythm take your sounds landed within about ±${Math.round(last.analysis.rhythm.jitterMs)} ms of an even pulse. ` : noData) +
      'Timing improves fastest with slow, even repetition: keep a physical pulse (tap or nod), say a crisp “ta” on each beat, and only raise the tempo when the slower one is steady. Vocalis scores evenness, not the constant delay your device adds.', 'rhythm');
  }
  if (/breath|air|long note|sustain|hold/.test(q)) {
    const holds = has ? s.attempts.filter((a) => a.kind === 'sustain' && a.analysis.reliable).map((a) => a.analysis.summary.heldSec ?? 0) : [];
    return reply((holds.length ? `Your longest steady hold so far is ${Math.max(...holds).toFixed(1)} seconds. ` : noData) +
      'Breathe in low and quietly with relaxed shoulders, then let the air out evenly at a medium-soft volume. Practise a silent “sss” for 8 counts, then the hold exercises. I can only measure how long and how steadily you hold a pitch — not your breathing itself — so use the number as a rough guide.', 'breath');
  }
  if (/range|high notes?|low notes?|voice type|tenor|bass|soprano|alto|baritone/.test(q)) {
    const r = s.profile.range;
    return reply((useHistory && r ? `Your measured comfortable span is ${noteName(r.lowMidi)} to ${noteName(r.highMidi)}. ` : 'I have not measured your comfortable range yet — run “Find your comfortable notes” first. ') +
      'That is a snapshot of what felt easy, not a voice type, and I will not label your voice from it. Range grows slowly through relaxed, regular practice inside your comfortable zone; reaching for isolated high or low notes is not evidence of a wider range and can strain the voice.');
  }
  if (/today|what should i|practice next|what next|plan|recommend/.test(q)) {
    const recs = recommend(s, 3);
    const st = streak(s.attempts);
    return reply(`${st.current > 0 ? `You are on a ${st.current}-day streak. ` : ''}Here is what the adaptive engine suggests, with its reasons:\n` +
      recs.map((r, i) => `${i + 1}. ${r.spec.title} — ${r.reason}`).join('\n') + '\nStart with the gentle siren as a warm-up, then open Practice Studio.', recs[0]?.spec.skill ?? null);
  }
  if (/progress|improv|getting better|how am i doing/.test(q)) {
    if (!has) return reply(noData + 'Record a few takes in Practice Studio and I can tell you what the numbers show.');
    const tr = skillTrends(s.attempts).filter((t) => t.takes > 0);
    const lines = tr.map((t) => `${t.name}: recent average ${t.after != null ? Math.round(t.after) : '—'}${t.delta != null ? ` (${t.delta >= 0 ? '+' : ''}${Math.round(t.delta)} vs the takes before)` : ' (not enough takes yet to compare)'}`);
    return reply('From your stored takes:\n' + lines.join('\n') + '\nOnly differences larger than a few points across several takes are meaningful; single takes vary.');
  }
  const weakest = [...SKILLS].sort((a, b) => sk(a.id).mastery - sk(b.id).mastery)[0];
  return reply((has ? `Right now your least-developed measured skill is ${weakest.name.toLowerCase()} (${Math.round(sk(weakest.id).mastery)}%). ` : '') +
    'I can answer questions about pitch (“why am I off-key?”), matching notes, voice cracks, warm-ups, smooth singing, rhythm, breath, range, how scores are calculated, your progress, or what to practise today. Connect an AI provider on the server for free-form answers.');
}
