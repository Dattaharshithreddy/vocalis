import { JourneyMap, kindLabel, Ring } from '../components/Bits';
import { todayPlan } from '../core/engine';
import { journey, nextStep } from '../core/journey';
import { dailyStats, dayKey, streak } from '../core/stats';
import { useAppState } from '../core/store';
import { weekPlan } from '../core/planner';
import { SKILLS } from '../core/types';

const SKILL_ICON: Record<string, string> = { pitch: '◎', stability: '━', transitions: '⤴', rhythm: '♩', breath: '☁', melody: '♫' };

export function Home() {
  const s = useAppState();
  const st = streak(s.attempts);
  const today = s.attempts.filter((a) => dayKey(a.ts) === dayKey(Date.now()));
  const minutesToday = today.reduce((m, a) => m + a.practiceSec, 0) / 60;
  const goal = s.profile.dailyMinutes ?? 10;
  const stages = journey(s);
  const next = nextStep(s);
  const plan = todayPlan(s);
  const week = dailyStats(s.attempts, 7);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const maxMin = Math.max(goal, ...week.map((d) => d.minutes));
  const stageIdx = stages.findIndex((x) => !x.complete);

  return (
    <div className="page">
      <section className="hero-banner">
        <div className="hero-text">
          <p className="eyebrow light">{hello}{s.profile.name ? `, ${s.profile.name}` : ''}</p>
          <h1>{stageIdx < 0 ? 'You have completed the journey.' : `You are in stage ${stageIdx + 1}: ${stages[stageIdx].name}`}</h1>
          <p className="hero-sub">{stageIdx < 0 ? 'Keep every skill above 80% with daily practice.' : stages[stageIdx].tagline + '.'}</p>
          <div className="row wrap">
            <a className="btn white big" href="#/studio" data-testid="start-practice">● Start Practice</a>
            {next && <a className="btn glass" href={next.item.href} data-testid="home-next">{kindLabel(next.item.kind)}: {next.item.title} →</a>}
          </div>
        </div>
        <div className="hero-art" aria-hidden>
          <svg viewBox="0 0 200 120"><path className="wave w1" d="M0 60 C 25 20, 50 20, 75 60 S 125 100, 150 60 S 190 25, 200 40" /><path className="wave w2" d="M0 70 C 30 40, 55 95, 85 70 S 140 30, 165 65 S 195 90, 200 80" /><path className="wave w3" d="M0 50 C 20 75, 45 80, 70 50 S 120 20, 150 50 S 185 85, 200 60" /></svg>
        </div>
      </section>

      <div className="grid three">
        <div className="card stat"><span className="stat-icon">🔥</span><span className="stat-num">{st.current}</span><span className="stat-label">day streak · best {st.best}</span></div>
        <div className="card stat row-stat">
          <Ring pct={Math.min(1, minutesToday / goal)} size={64} stroke={7}>{Math.round(minutesToday)}</Ring>
          <span><span className="stat-label">of {goal} minutes today</span><br /><span className="small muted">{today.length} takes</span></span>
        </div>
        <div className="card stat"><span className="stat-icon">🎙</span><span className="stat-num">{s.attempts.length}</span><span className="stat-label">takes measured</span></div>
      </div>

      <WeekPlanCard />

      <section className="card">
        <div className="row between"><h2>Your journey</h2><a className="link" href="#/learn">Open →</a></div>
        <JourneyMap stages={stages} compact />
      </section>

      <div className="grid two">
        <section className="card">
          <h2>Skills</h2>
          <div className="skill-tiles">
            {SKILLS.map((k) => (
              <div key={k.id} className="skill-tile">
                <Ring pct={s.skills[k.id].mastery / 100} size={52} stroke={5}><span aria-hidden>{SKILL_ICON[k.id]}</span></Ring>
                <span className="small"><strong>{k.name}</strong><br /><span className="muted">{s.skills[k.id].attempts ? `${Math.round(s.skills[k.id].mastery)}% · L${s.skills[k.id].level}` : 'not measured'}</span></span>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>This week</h2>
          <div className="mini-bars" role="img" aria-label="Minutes practised on each of the last seven days">
            {week.map((d) => (
              <div key={d.day} className="mini-bar-col" title={`${d.label}: ${Math.round(d.minutes)} min`}>
                <div className="mini-bar" style={{ height: `${Math.max(4, (d.minutes / maxMin) * 100)}%`, opacity: d.minutes ? 1 : 0.2 }} />
                <span className="small muted">{new Date(d.day + 'T12:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
              </div>
            ))}
          </div>
          <p className="eyebrow">Planned practice</p>
          <ol className="plan">{plan.slice(0, 4).map((r, i) => <li key={i}><strong>{r.spec.title}</strong><span className="small muted"> — {r.reason}</span></li>)}</ol>
        </section>
      </div>
    </div>
  );
}

function WeekPlanCard() {
  const s = useAppState();
  const days = weekPlan(s);
  const today = days.find((d) => d.today) ?? days[0];
  return (
    <section className="card" data-testid="week-plan">
      <div className="row between"><h2>This week’s plan</h2><a className="link" href="#/settings">Reminder ⚙</a></div>
      <div className="week-strip">
        {days.map((d) => (
          <div key={d.date} className={`week-day ${d.today ? 'today' : ''} ${d.practisedMin > 0 ? 'done' : ''}`} title={`Focus: ${d.focus}`}>
            <strong>{d.weekday}</strong><span className="small">{d.focus}</span><span className="small muted">{d.practisedMin > 0 ? `✓ ${d.practisedMin} min` : d.rest ? 'light' : '—'}</span>
          </div>
        ))}
      </div>
      <p className="eyebrow">Today · {today.focus}</p>
      <ol className="plan">{today.blocks.map((b, i) => <li key={i}><a href={b.href}><strong>{b.title}</strong></a><span className="small muted"> — about {b.minutes} min</span></li>)}</ol>
    </section>
  );
}