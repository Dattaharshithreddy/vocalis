import { describe, expect, it } from 'vitest';
import { analyze } from '../src/audio/analysis';
import { midiToHz } from '../src/audio/notes';
import { applyAttempt, initialSkills } from '../src/core/engine';
import { resolveExercise, targetLabel } from '../src/core/exercises';
import { buildFeedback } from '../src/core/feedback';
import {
  classifySongQuestion, midiReference, nextRecommendation, notesReference, referenceNotes, sectionSpec, songCoachContext, songTeacher,
  swaraReference, transliterateTelugu,
} from '../src/core/songStudio';
import { hydrate, initialState, Store, type KV } from '../src/core/store';
import type { AppState, AttemptRecord, YtSection, YtSong } from '../src/core/types';
import { explainPlayerError, formatTime, loopAction, noteToMidi, parseNoteNames, parseTimestamp, parseYouTubeUrl, validateSection } from '../src/core/youtube';
import { capture, concat, profileWithHome, settings, silence, tone } from './helpers';

const ID = 'dQw4w9WgXcQ';
const memoryKV = (): KV => { const d = new Map<string, string>(); return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v), removeItem: (k) => void d.delete(k) }; };
const song = (sections: YtSection[] = []): YtSong => ({ id: 's1', videoId: ID, title: 'Test song', author: null, titleFromYouTube: false, language: 'te', embeddable: 'unknown', sections, addedAt: 1, lastPracticedAt: null });
const section = (p: Partial<YtSection> = {}): YtSection => ({ id: 'c1', label: 'Pallavi line 1', start: 42, end: 50, reference: null, lyrics: '', notes: '', createdAt: 1, ...p });

describe('YouTube URL parsing', () => {
  const ok: [string, number | null][] = [
    [`https://www.youtube.com/watch?v=${ID}`, null],
    [`https://youtube.com/watch?v=${ID}&t=90s`, 90],
    [`https://m.youtube.com/watch?v=${ID}&t=1m30s`, 90],
    [`https://music.youtube.com/watch?v=${ID}&list=RDAMVM`, null],
    [`https://youtu.be/${ID}?si=AbCdEfGh123`, null],
    [`https://youtu.be/${ID}?t=42`, 42],
    [`https://www.youtube.com/shorts/${ID}`, null],
    [`https://www.youtube.com/embed/${ID}?start=15`, 15],
    [`https://www.youtube-nocookie.com/embed/${ID}`, null],
    [`https://www.youtube.com/live/${ID}`, null],
    [`www.youtube.com/watch?v=${ID}`, null],
    [`youtu.be/${ID}`, null],
    [`www.youtube.com:443/watch?v=${ID}`, null],
    [`  https://www.youtube.com/watch?feature=share&v=${ID}  `, null],
    [`https://www.youtube.com/playlist?list=PL1&v=${ID}`, null],
    [ID, null],
  ];
  for (const [u, t] of ok) {
    it(`accepts ${u.trim()}`, () => {
      const r = parseYouTubeUrl(u);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      if (r.ok) { expect(r.videoId).toBe(ID); expect(r.startSec).toBe(t); }
    });
  }
  const bad: [string, RegExp][] = [
    ['', /Paste a YouTube link/],
    ['not a link at all', /not look like a web link|not a YouTube link/],
    ['https://vimeo.com/12345', /not a YouTube link/],
    ['https://www.youtube.com.evil.com/watch?v=dQw4w9WgXcQ', /not a YouTube link/],
    ['https://www.youtube.com/@SomeChannel', /channel link/],
    ['https://www.youtube.com/playlist?list=PL123', /playlist link/],
    ['https://www.youtube.com/watch?v=tooshort', /not valid/],
    ['https://www.youtube.com/watch?x=1', /could not find a video/],
    ['javascript:alert(1)', /not look like a web link|not a YouTube link|Only YouTube/],
    ['ftp://youtube.com/watch?v=dQw4w9WgXcQ', /Only YouTube web links/],
  ];
  for (const [u, re] of bad) {
    it(`rejects ${u || '(empty)'}`, () => {
      const r = parseYouTubeUrl(u);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(re);
    });
  }
});

describe('timestamps and sections', () => {
  it('parses and formats times', () => {
    expect(parseTimestamp('83')).toBe(83);
    expect(parseTimestamp('1:23')).toBe(83);
    expect(parseTimestamp('1:23.5')).toBe(83.5);
    expect(parseTimestamp('1:02:03')).toBe(3723);
    expect(parseTimestamp('1m30s')).toBe(90);
    expect(parseTimestamp('1:75')).toBeNull();
    expect(parseTimestamp('abc')).toBeNull();
    expect(formatTime(83)).toBe('1:23');
    expect(formatTime(83.44)).toBe('1:23.4');
    expect(formatTime(3723, false)).toBe('1:02:03');
    expect(parseTimestamp(formatTime(42.5))).toBe(42.5);
  });
  it('validates section bounds', () => {
    expect(validateSection(10, 18)).toBeNull();
    expect(validateSection(null, 18)).toMatch(/both/);
    expect(validateSection(18, 10)).toMatch(/after the start/);
    expect(validateSection(10, 10.5)).toMatch(/at least/);
    expect(validateSection(10, 100)).toMatch(/60 seconds/);
    expect(validateSection(300, 310, 200)).toMatch(/after the end of the video/);
  });
  it('loops a section: seeks back at the end, pauses when not looping, ignores when paused', () => {
    const sec = { start: 10, end: 14 };
    expect(loopAction(12, sec, { loop: true, playing: true })).toBe('none');
    expect(loopAction(14.05, sec, { loop: true, playing: true })).toBe('seek');
    expect(loopAction(14.05, sec, { loop: false, playing: true })).toBe('pause');
    expect(loopAction(3, sec, { loop: true, playing: true })).toBe('seek');
    expect(loopAction(9.8, sec, { loop: true, playing: true })).toBe('none'); // within tolerance of the start
    expect(loopAction(20, sec, { loop: true, playing: false })).toBe('none');
  });
  it('simulated player: three passes through a section produce exactly two wrap-around seeks', () => {
    const sec = { start: 10, end: 12 };
    let t = 10, seeks = 0;
    for (let tick = 0; tick < 55; tick++) { // 100 ms ticks ≈ 5.5 s of playback
      if (loopAction(t, sec, { loop: true, playing: true }) === 'seek') { seeks++; t = sec.start; }
      t += 0.1;
    }
    expect(seeks).toBe(2);
  });
  it('explains every YouTube player error honestly', () => {
    expect(explainPlayerError(150).title).toMatch(/does not allow/);
    expect(explainPlayerError(101).canOpenOnYouTube).toBe(true);
    expect(explainPlayerError(100).detail).toMatch(/private or deleted/);
    expect(explainPlayerError(2).title).toMatch(/Invalid/);
    expect(explainPlayerError(153).detail).toMatch(/YouTube/);
    expect(explainPlayerError(999).detail).toMatch(/age-restricted|region/);
  });
});

describe('reference melodies', () => {
  it('parses note names', () => {
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('F#3')).toBe(54);
    expect(noteToMidi('Bb4')).toBe(70);
    expect(noteToMidi('H4')).toBeNull();
    expect(parseNoteNames('E4 E4 G4 - , A4')).toEqual([{ midi: 64, beats: 1 }, { midi: 64, beats: 1 }, { midi: 67, beats: 2 }, { midi: null, beats: 1 }, { midi: 69, beats: 1 }]);
    expect(() => parseNoteNames('E4 X9')).toThrow(/not a note name/);
    expect(() => parseNoteNames('C9')).toThrow(/outside/);
    expect(() => parseNoteNames(', ,')).toThrow(/at least one note/);
  });
  it('builds swara, note and MIDI references with visible provenance', () => {
    const sw = swaraReference('G G P - | D P G -', 84);
    expect(sw.source).toBe('swara');
    expect(sw.provenance).toMatch(/Swara notation you entered/);
    expect(referenceNotes(sw, 57).map((n) => n.label)).toEqual(['G', 'G', 'P', 'D', 'P', 'G']);
    const nr = notesReference('E4 G4 A4 -', 90);
    expect(nr.absoluteMidi).toBe(64);
    expect(referenceNotes(nr, 57).map((n) => n.label)).toEqual(['E4', 'G4', 'A4']);
    const bytes = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0,
      0, 0x90, 62, 100, 96, 0x80, 62, 0, 0, 0x90, 66, 100, 96, 0x80, 66, 0, 0, 0xff, 0x2f, 0];
    bytes[21] = bytes.length - 22;
    const mr = midiReference(new Uint8Array(bytes).buffer, 'my-song.mid');
    expect(mr.absoluteMidi).toBe(62);
    expect(mr.provenance).toMatch(/MIDI file “my-song.mid”/);
    expect(referenceNotes(mr, 57).map((n) => n.label)).toEqual(['D4', 'F♯4']);
  });
});

describe('practice: Mode A (no reference) and Mode B (reference comparison)', () => {
  const profile = profileWithHome(57);
  it('without a reference, the spec is free singing and never has targets', () => {
    const spec = sectionSpec(song(), section(), { singAlong: false, headphones: false, shift: 0 });
    expect(spec.kind).toBe('free');
    expect(spec.bleedRisk).toBe(false);
    expect(resolveExercise(spec, profile, settings).targets).toHaveLength(0);
    expect(sectionSpec(song(), section(), { singAlong: true, headphones: false, shift: 0 }).bleedRisk).toBe(true);
    expect(sectionSpec(song(), section(), { singAlong: true, headphones: true, shift: 0 }).bleedRisk).toBe(false);
  });

  it('free singing is measured (notes held, steadiness) but not scored or compared', () => {
    const spec = sectionSpec(song(), section(), { singAlong: false, headphones: false, shift: 0 });
    const exr = resolveExercise(spec, profile, settings);
    const sig = concat(silence(0.4), tone(midiToHz(57), 0.8), silence(0.15), tone(midiToHz(60), 0.8), silence(0.15), tone(midiToHz(64), 1.0), silence(0.4));
    const a = analyze(exr, capture(sig));
    expect(a.reliable).toBe(true);
    expect(a.segments!.map((x) => Math.round(x.midi))).toEqual([57, 60, 64]);
    expect(a.scores.overall).toBe(0);
    expect(a.pass).toBe(false);
    expect(a.notes).toHaveLength(0);
    const fb = buildFeedback(exr, a);
    expect(fb.points[0].text).toMatch(/no reference melody/i);
    expect(fb.points.some((p) => /A3 C4 E4/.test(p.text))).toBe(true);
    // No measured or praise statement may claim accuracy against the song.
    expect(fb.points.filter((p) => p.type === 'measured' || p.type === 'good').every((p) => !/in tune|cents (flat|sharp)|correct note/.test(p.text))).toBe(true);
    const rec: AttemptRecord = { id: 'x', ts: 1, exerciseId: spec.id, title: spec.title, skill: 'melody', kind: 'free', level: 3, source: 'song-yt:s1', targetLabel: targetLabel(exr), practiceSec: 5, analysis: a, feedback: fb };
    expect(applyAttempt(initialSkills(), rec).skills.melody.attempts).toBe(0); // never moves mastery
  });

  it('labels takes recorded while the video played through speakers (possible bleed)', () => {
    const spec = sectionSpec(song(), section(), { singAlong: true, headphones: false, shift: 0 });
    const a = analyze(resolveExercise(spec, profile, settings), capture(concat(silence(0.3), tone(220, 2), silence(0.3))));
    expect(a.quality.confidence).not.toBe('high');
    expect(a.quality.notes.join(' ')).toMatch(/video was playing through your speakers/);
  });

  it('with a note-name reference, targets are absolute and singing is compared note by note', () => {
    const ref = notesReference('E4 G4 A4 G4', 80);
    const spec = sectionSpec(song(), section({ reference: ref }), { singAlong: false, headphones: false, shift: 0 });
    expect(spec.kind).toBe('melody');
    expect(spec.referenceLabel).toMatch(/Note names you entered/);
    const exr = resolveExercise(spec, profileWithHome(50), settings); // independent of the singer's home note
    expect(exr.targets.map((t) => t.midi)).toEqual([64, 67, 69, 67]);
    const sing = (c: number[]) => capture(concat(silence(0.1), ...exr.targets.map((n, i) => tone(midiToHz(n.midi) * 2 ** (c[i] / 1200), n.dur)), silence(0.5)));
    const good = analyze(exr, sing([0, 0, 0, 0]));
    expect(good.pass).toBe(true);
    const bad = analyze(exr, sing([0, -150, 0, 0]));
    expect(bad.notes[1].medianCents).toBeLessThan(-120);
    expect(bad.scores.pitch!).toBeLessThan(good.scores.pitch!);
    // A singer an octave lower is folded, as in the rest of Vocalis.
    const low = analyze(exr, capture(concat(silence(0.1), ...exr.targets.map((n) => tone(midiToHz(n.midi - 12), n.dur)), silence(0.5))));
    expect(low.octaveShift).toBe(-1);
    expect(low.pass).toBe(true);
  });

  it('key shift moves only the reference', () => {
    const ref = notesReference('E4 G4', 80);
    const a = resolveExercise(sectionSpec(song(), section({ reference: ref }), { singAlong: false, headphones: false, shift: 0 }), profile, settings);
    const b = resolveExercise(sectionSpec(song(), section({ reference: ref }), { singAlong: false, headphones: false, shift: -3 }), profile, settings);
    expect(b.targets[0].midi).toBe(a.targets[0].midi - 3);
  });

  it('swara references are sung from the learner’s Sa', () => {
    const ref = swaraReference('S R G P', 80);
    const exr = resolveExercise(sectionSpec(song(), section({ reference: ref }), { singAlong: false, headphones: false, shift: 0 }), { ...profile, tonicMidi: 55 }, settings);
    expect(exr.targets.map((t) => t.midi)).toEqual([55, 57, 59, 62]);
  });
});

describe('persistence', () => {
  it('saves songs, sections and references across a restart, and never stores media', () => {
    const kv = memoryKV();
    const a = new Store(kv);
    a.upsertYtSong(song());
    a.upsertSection('s1', section({ id: 'c2', label: 'Charanam', start: 60, end: 66 }));
    a.upsertSection('s1', section({ reference: notesReference('E4 G4', 80), lyrics: 'వెన్నెల' }));
    const b = new Store(kv);
    const s = b.get().ytSongs[0];
    expect(s.videoId).toBe(ID);
    expect(s.sections.map((c) => c.label)).toEqual(['Pallavi line 1', 'Charanam']); // sorted by time
    expect(s.sections[0].reference?.absoluteMidi).toBe(64);
    expect(JSON.stringify(b.get())).not.toMatch(/blob:|data:audio|\.mp4|\.webm/);
    b.removeSection('s1', 'c2');
    expect(new Store(kv).get().ytSongs[0].sections).toHaveLength(1);
  });
  it('drops malformed imported YouTube records', () => {
    const h = hydrate({ version: 1, ytSongs: [song(), { id: 'bad', videoId: '<script>', sections: [] }, null, { ...song(), id: 's9', sections: [section({ start: 5, end: 2 })] }] });
    expect(h.ytSongs.map((x) => x.id)).toEqual(['s1', 's9']);
    expect(h.ytSongs[1].sections).toHaveLength(0);
    expect(hydrate({ version: 1 }).ytSongs).toEqual([]);
  });
});

describe('Telugu / English song teacher', () => {
  const state = (): AppState => ({ ...initialState(), profile: profileWithHome(57) });
  it('classifies the supported questions', () => {
    expect(classifySongQuestion('Teach me this song line by line')).toBe('line');
    expect(classifySongQuestion('How do I sing the pallavi?')).toBe('pallavi');
    expect(classifySongQuestion('పల్లవి ఎలా పాడాలి?')).toBe('pallavi');
    expect(classifySongQuestion('Can I sing this melody in a more comfortable key?')).toBe('key');
    expect(classifySongQuestion('my throat hurts on the high note')).toBe('safety');
    expect(classifySongQuestion('నాకు గొంతు నొప్పి')).toBe('safety');
  });
  it('never invents notes when there is no reference', () => {
    const r = songTeacher('Which notes rise and fall here?', state(), song([section()]), section(), 'en');
    expect(r.blocks.some((b) => b.kind === 'reference')).toBe(false);
    expect(r.blocks.find((b) => b.kind === 'estimate')!.text).toMatch(/will not guess/);
  });
  it('describes the melody shape from the reference, tagged as reference', () => {
    const sec = section({ reference: notesReference('C4 E4 G4 E4 C4', 80) });
    const r = songTeacher('Which notes rise and fall here?', state(), song([sec]), sec, 'en');
    const ref = r.blocks.find((b) => b.kind === 'reference')!;
    expect(ref.text).toMatch(/C4 E4 G4 E4 C4/);
    expect(ref.text).toMatch(/↑ ↑ ↓ ↓/);
    expect(ref.text).toMatch(/Highest: G4/);
  });
  it('suggests a key from the measured range and the reference', () => {
    const sec = section({ reference: notesReference('C5 E5 G5', 80) });
    const r = songTeacher('Can I sing this in a more comfortable key?', state(), song([sec]), sec, 'en');
    expect(r.blocks.some((b) => b.kind === 'measured' && /octave lower|down/.test(b.text))).toBe(true);
  });
  it('pronunciation uses only the words the learner typed, with transliteration', () => {
    const none = songTeacher('Help me pronounce this phrase', state(), song([section()]), section(), 'en');
    expect(none.blocks[0].kind).toBe('estimate');
    const sec = section({ lyrics: 'వెన్నెల పాట' });
    const r = songTeacher('Help me pronounce this phrase', state(), song([sec]), sec, 'en');
    expect(r.blocks.some((b) => b.kind === 'lyrics' && b.text.includes('vennela paaTa'))).toBe(true);
  });
  it('answers in Telugu when asked, and routes pain to the safety message', () => {
    const r = songTeacher('పల్లవి ఎలా పాడాలి?', state(), song([section()]), section(), 'te');
    expect(r.blocks.every((b) => /[ఀ-౿]/.test(b.text) || b.kind === 'lyrics')).toBe(true);
    const s = songTeacher('It hurts when I sing the high note', state(), song([section()]), section(), 'en');
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0].kind).toBe('safety');
  });
  it('transliterates Telugu', () => {
    expect(transliterateTelugu('పాట')).toBe('paaTa');
    expect(transliterateTelugu('వెన్నెల')).toBe('vennela');
    expect(transliterateTelugu('మనసు')).toBe('manasu');
  });
  it('recommends adding a reference after a no-reference take, and the AI context marks missing references', () => {
    const s = state();
    const sec = section();
    s.attempts = [{ id: 'a', ts: 1, exerciseId: `yt:s1:${sec.id}`, title: '', skill: 'melody', kind: 'free', level: 3, source: '', targetLabel: '', practiceSec: 5,
      analysis: analyze(resolveExercise(sectionSpec(song(), sec, { singAlong: false, headphones: false, shift: 0 }), s.profile, s.settings), capture(concat(silence(0.3), tone(220, 2), silence(0.3)))),
      feedback: { headline: '', points: [], focus: null } }];
    expect(nextRecommendation(s, song([sec]), sec).text).toMatch(/Add the swaras or note names/);
    const ctx = songCoachContext(s, song([sec]), sec, false);
    expect(ctx.section!.reference).toBeNull();
    expect(ctx.learner).toBeNull();
    // Sharing off: no practice results at all, including this section's takes.
    expect(ctx.section!.lastTakes).toEqual([]);
    const shared = songCoachContext(s, song([sec]), sec, true);
    expect(shared.section!.lastTakes[0].score).toMatch(/not scored/);
  });
  it('the teacher answers in Kannada, and Kannada lyrics get a transliteration', () => {
    const sec = { ...section(), lyrics: 'ಮನಸು' };
    const r = songTeacher('ಈ ಪದಗಳನ್ನು ಸರಿಯಾಗಿ ಉಚ್ಚರಿಸಲು ಸಹಾಯ ಮಾಡಿ', state(), song([sec]), sec, 'kn');
    expect(r.blocks.some((b) => b.text.includes('manasu'))).toBe(true);
    expect(r.blocks.filter((b) => b.kind === 'general').every((b) => /[ಀ-೿]/.test(b.text))).toBe(true);
    expect(classifySongQuestion('ಗಂಟಲು ನೋವು ಇದೆ')).toBe('safety');
  });
});
