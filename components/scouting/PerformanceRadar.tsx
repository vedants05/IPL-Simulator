"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildPerformanceRadar, figures, resultFigure, type Prospect } from "./performanceRadarData";
import styles from "./PerformanceRadar.module.css";

type Props = Parameters<typeof buildPerformanceRadar>[0] & {
  shortlist: string[];
  onShortlist: (id: string) => void;
  onOpenPlayer: (id: string) => void;
  onOpenAssignments: () => void;
};

function usePager(total: number, size = 1) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages - 1);
  return { current, pages, start: current * size, move: (step: number) => setPage(Math.max(0, Math.min(current + step, pages - 1))) };
}

function Panel({ title, className, pager, aside, children }: {
  title: string; className: string; pager?: ReturnType<typeof usePager>; aside?: ReactNode; children: ReactNode;
}) {
  return <section className={`${styles.panel} ${className} rounded-lg border border-border bg-surface`}>
    <header className={styles.header}>
      <h2 className="font-anton uppercase">{title}</h2>
      {aside}
      {pager && pager.pages > 1 && <div className={styles.arrows}>
        <button type="button" aria-label={`Previous ${title}`} disabled={pager.current === 0} onClick={() => pager.move(-1)}>←</button>
        <span aria-live="polite">{pager.current + 1}/{pager.pages}</span>
        <button type="button" aria-label={`Next ${title}`} disabled={pager.current + 1 >= pager.pages} onClick={() => pager.move(1)}>→</button>
      </div>}
    </header>
    {children}
  </section>;
}

export default function PerformanceRadar({ players, teams, userTeamId, season, leagueHistory, date, auction, availability,
  smat, international, reports, shortlist, onShortlist, onOpenPlayer, onOpenAssignments }: Props) {
  const radar = useMemo(() => buildPerformanceRadar({
    players, teams, userTeamId, season, leagueHistory, date, auction, availability, smat, international, reports,
  }), [players, teams, userTeamId, season, leagueHistory, date, auction, availability, smat, international, reports]);
  const dashboardRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const dashboard = dashboardRef.current;
    if (!dashboard) return;
    const observer = new ResizeObserver(([entry]) => {
      setCompact(entry.contentRect.width < 660 || entry.contentRect.height < 475);
    });
    observer.observe(dashboard);
    return () => observer.disconnect();
  }, []);

  const leadPager = usePager(radar.articles.length);
  const auctionPager = usePager(radar.ledger.length, compact ? 1 : 3);
  const article = radar.articles[leadPager.current];
  const recent = article?.prospect.recent ?? [];
  const maxImpact = Math.max(1, ...recent.map(result => result.runs + result.wickets * 24));
  const observedRuns = recent.reduce((sum, result) => sum + result.runs, 0);
  const observedBalls = recent.reduce((sum, result) => sum + result.balls, 0);
  const observedWickets = recent.reduce((sum, result) => sum + result.wickets, 0);

  function playerName(name: string, id?: string) {
    return id ? (
      <button type="button" className={styles.playerName} onClick={() => onOpenPlayer(id)}>{name}</button>
    ) : <strong>{name}</strong>;
  }

  function shortlistButton(name: string, id?: string) {
    if (!id) return null;
    const added = shortlist.includes(id);
    return <button type="button" className={styles.action} aria-label={`Shortlist ${name}`} aria-pressed={added}
      onClick={() => onShortlist(id)}>{added ? "✓ Shortlisted" : "+ Shortlist"}</button>;
  }

  function performance(prospect: Prospect) {
    if (prospect.totals.matches) return figures(prospect.totals);
    return prospect.highPotential ? "Scouted talent" : "Squad watch";
  }

  return <section ref={dashboardRef} aria-label="Performance Radar" className={styles.dashboard}>
    <Panel title="Lead story" className={styles.lead} pager={leadPager}>
      {article ? <article className={styles.article} key={`${article.prospect.competition}/${article.prospect.id}`}>
        <div className={styles.masthead}>
          <p className={styles.kicker}>{article.prospect.competition} · {article.prospect.team}{article.date ? ` · ${article.date}` : ""}</p>
          <h3>{article.headline}</h3>
        </div>
        <div className={styles.byline}>
          <div>{playerName(article.prospect.name, article.prospect.profileId)} <span className={styles.note}>· {article.prospect.age} · {article.prospect.role}</span></div>
          {shortlistButton(article.prospect.name, article.prospect.profileId)}
        </div>
        <div className={styles.storyDetails}>
          <p className={styles.summary}>{article.summary}</p>
          {recent.length > 1 && <dl className={styles.statLine} aria-label={`Last ${recent.length} recorded appearances`}>
            <div><dt>Last {recent.length}</dt><dd>{observedRuns} runs</dd></div>
            {observedBalls > 0 && <div><dt>Strike rate</dt><dd>{(observedRuns * 100 / observedBalls).toFixed(0)}</dd></div>}
            {observedWickets > 0 && <div><dt>Wickets</dt><dd>{observedWickets}</dd></div>}
          </dl>}
        </div>
        {!!recent.length && <div className={styles.scorecards} aria-label="Recent scorecards">
          {recent.map((result, index) => (
            <div key={`${result.date}/${index}`} title={`${result.date} · vs ${result.opponent}`}>
              <span>{result.opponent}</span>
              <strong>{resultFigure(result)}</strong>
              <small>{result.date.slice(5)}{result.position ? ` · No. ${result.position}` : ""}</small>
              <i aria-hidden="true" style={{ width: `${Math.max(5, (result.runs + result.wickets * 24) / maxImpact * 100)}%` }} />
            </div>
          ))}
        </div>}
      </article> : <div className={styles.empty}>
        <p className={styles.kicker}>Scouting brief · {date}</p>
        <strong>Awaiting a breakthrough performance</strong>
        <p>Check the SMAT and international desks for the next players and fixtures to watch.</p>
      </div>}
    </Panel>

    <Panel title="Next auction watch" className={styles.ledger} pager={auctionPager}
      aside={<span className={styles.season}>{radar.nextSeason} {radar.auctionType}</span>}>
      {radar.ledger.length ? <ul className={styles.ledgerRows}>
        {radar.ledger.slice(auctionPager.start, auctionPager.start + (compact ? 1 : 3)).map(({ player, outlook, report, label, reason, form }) => (
          <li key={player.id}>
            <div className={styles.itemHeader}>
              <span className={styles.pickLabel}>{label}</span>
              <span className={styles.status} title={outlook.detail}>{outlook.label === "Unattached" ? "Unattached · entry pending" : outlook.label}</span>
            </div>
            <div className={styles.itemHeader}>
              <div>{playerName(player.name, player.id)} <span className={styles.note}>· {player.age} · {player.role}</span></div>
              {shortlistButton(player.name, player.id)}
            </div>
            <p className={styles.note}>{reason}</p>
            {report ? <p className={styles.figures}>Scout estimate · Ability {report.currentAbilityRange.join("–")} · Potential {report.potentialRange.join("–")}</p>
              : form?.totals.matches ? <p className={styles.figures}>{form.competition} · {performance(form)} in {form.totals.matches}</p> : null}
          </li>
        ))}
      </ul> : <div className={styles.empty}>
        <p>No suitable confirmed or likely entrants yet.</p>
        <button type="button" className={styles.action} onClick={onOpenAssignments}>Scouting assignments ↗</button>
      </div>}
    </Panel>

    {radar.dispatches.map((desk, index) => (
      <Panel key={desk.competition} title={index === 0 ? "SMAT prospects" : "International prospects"}
        className={index === 0 ? styles.domestic : styles.international}>
        {desk.prospects.length ? <ul className={styles.deskRows}>
          {desk.prospects.map(prospect => <li key={prospect.id}>
            <div>{playerName(prospect.name, prospect.profileId)}
              <p className={styles.note}>{prospect.team} · {prospect.age}</p>
            </div>
            <strong className={styles.figures}>{performance(prospect)}</strong>
          </li>)}
        </ul> : <p className={styles.note}>No emerging prospects with enough evidence yet.</p>}
      </Panel>
    ))}

    <Panel title="Fixtures to watch" className={styles.fixtures}>
      <div className={styles.fixtureStrip}>
        {radar.dispatches.map(desk => <div key={desk.competition}>
          <p className={styles.kicker}>{desk.competition}{desk.fixture ? ` · ${desk.fixture.date}` : ""}</p>
          {desk.fixture ? <><strong>{desk.fixture.matchup}</strong>
            {desk.fixture.players.length > 0 && <p className={styles.note}>{desk.fixture.players.join(" · ")}</p>}</> :
            <p className={styles.note}>Schedule pending</p>}
        </div>)}
      </div>
    </Panel>

    <Panel title="SMAT player watch" className={styles.domesticResults}
      aside={radar.domesticResults.edition && <span className={styles.season}>
        {radar.domesticResults.edition}{radar.domesticResults.archived ? " · Last edition" : ""}
      </span>}>
      {radar.domesticResults.highlights.length ? <div className={styles.resultsStrip}>
        {radar.domesticResults.highlights.map(({ id, label, value, name, profileId, detail, insight }) => (
          <div key={id} className={styles.smatCard}>
            <p className={styles.smatCategory} title={label}>{label}</p>
            <div className={styles.smatName} title={name}>{playerName(name, players[profileId ?? ""] ? profileId : undefined)}</div>
            <p className={styles.smatMeta} title={detail}>{detail}</p>
            <p className={styles.smatMetric} title={[value, insight].filter(Boolean).join(" · ")}>
              {value && <strong>{value}</strong>}{value && insight && " · "}{insight}
            </p>
          </div>
        ))}
      </div> : <p className={styles.note}>SMAT player profiles will appear when squads or results are available.</p>}
    </Panel>
  </section>;
}
