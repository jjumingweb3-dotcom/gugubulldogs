'use client';

import React, { useState, useMemo } from 'react';
import {
  BarChart2,
  Trophy,
  Calendar,
  Flame,
  Target,
  Users,
  Award,
  ChevronRight,
  Shield,
  Sparkles,
  Play,
  Activity,
  VideoOff,
  TrendingUp,
  Scale,
  Gauge,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import {
  formatDate,
  getBulldogsResult,
  getBulldogsScores,
  getDisplayTitle,
  getKstComponents
} from '@/lib/utils';

const DIVISION_META = {
  새싹부: { icon: '🌱', badge: 'bg-lime-50 text-lime-700 border-lime-200', bar: 'bg-lime-500' },
  꿈나무부: { icon: '🌳', badge: 'bg-amber-50 text-amber-700 border-amber-200', bar: 'bg-amber-500' },
  꿈나무A: { icon: '🌳', badge: 'bg-amber-50 text-amber-700 border-amber-200', bar: 'bg-amber-500' },
  꿈나무B: { icon: '🌿', badge: 'bg-orange-50 text-orange-700 border-orange-200', bar: 'bg-orange-500' },
  유소년부: { icon: '⚡', badge: 'bg-blue-50 text-blue-700 border-blue-200', bar: 'bg-blue-600' },
  구구불독스: { icon: '🐾', badge: 'bg-purple-50 text-purple-700 border-purple-200', bar: 'bg-purple-600' }
};

function getDivisionMeta(div) {
  if (DIVISION_META[div]) return DIVISION_META[div];
  if (div?.includes('새싹')) return DIVISION_META.새싹부;
  if (div?.includes('꿈나무')) return DIVISION_META.꿈나무부;
  if (div?.includes('유소년')) return DIVISION_META.유소년부;
  return { icon: '⚾', badge: 'bg-slate-100 text-slate-700 border-slate-200', bar: 'bg-slate-500' };
}

function calcWinRate(wins, losses) {
  const decided = wins + losses;
  if (decided === 0) return null;
  return (wins / decided) * 100;
}

function formatWinRate(wins, losses) {
  const rate = calcWinRate(wins, losses);
  if (rate === null) return '-';
  return `${rate.toFixed(1)}%`;
}

// MLB Pythagorean Expected Winning Percentage (exponent 1.83)
function calcPythagoreanWinPct(rs, ra) {
  if (rs <= 0 && ra <= 0) return null;
  if (ra <= 0) return 100;
  if (rs <= 0) return 0;
  const rsExp = Math.pow(rs, 1.83);
  const raExp = Math.pow(ra, 1.83);
  return (rsExp / (rsExp + raExp)) * 100;
}

// Standard deviation helper for scoring/pitching consistency
function calcStdDev(values) {
  if (!values || values.length < 2) return null;
  const mean = values.reduce((acc, n) => acc + n, 0) / values.length;
  const variance = values.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0) / values.length;
  return Math.sqrt(variance);
}

// Reusable subset aggregator for splits (1st/2nd half, home/away, score thresholds, margins)
function summarizeSubset(list) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let unknown = 0;
  let scoredGames = 0;
  let runsFor = 0;
  let runsAgainst = 0;

  list.forEach((v) => {
    const o = v._result.outcome;
    if (o === 'win') wins++;
    else if (o === 'loss') losses++;
    else if (o === 'draw') draws++;
    else unknown++;

    if (v._scores.hasScores) {
      scoredGames++;
      runsFor += v._scores.runsFor;
      runsAgainst += v._scores.runsAgainst;
    }
  });

  const winRate = calcWinRate(wins, losses);
  const avgFor = scoredGames > 0 ? runsFor / scoredGames : null;
  const avgAgainst = scoredGames > 0 ? runsAgainst / scoredGames : null;
  const rDiffPerGame = scoredGames > 0 ? (runsFor - runsAgainst) / scoredGames : null;

  return {
    total: list.length,
    wins,
    losses,
    draws,
    unknown,
    winRate,
    scoredGames,
    runsFor,
    runsAgainst,
    avgFor,
    avgAgainst,
    rDiffPerGame,
    firstDate: list[0]?.published_at || '',
    lastDate: list[list.length - 1]?.published_at || ''
  };
}

function formatSigned(num, digits = 1) {
  if (num === null || num === undefined || isNaN(num)) return '-';
  const fixed = num.toFixed(digits);
  return num > 0 ? `+${fixed}` : fixed;
}

export default function SeasonAnalysisView({
  videos = [],
  onSelectVideo,
  onJumpToTournament
}) {
  // Available years present in videos (default target: 2026)
  const availableYears = useMemo(() => {
    const set = new Set();
    videos.forEach((v) => {
      const { year } = getKstComponents(v.published_at);
      if (year) set.add(year);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [videos]);

  const [selectedYear, setSelectedYear] = useState(() => (availableYears.includes('2026') ? '2026' : (availableYears[0] || '2026')));
  const [selectedDivision, setSelectedDivision] = useState('전체');
  const [opponentFilter, setOpponentFilter] = useState('all'); // 'all' | 'multi' | 'strong' | 'rival'

  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : (availableYears.includes('2026') ? '2026' : (availableYears[0] || '2026'));

  // All videos belonging to activeYear
  const yearVideos = useMemo(() => {
    return videos
      .filter((v) => getKstComponents(v.published_at).year === activeYear)
      .map((v) => {
        const result = getBulldogsResult(v);
        const scores = getBulldogsScores(v);
        const kst = getKstComponents(v.published_at);
        const timestamp = v.published_at ? new Date(v.published_at).getTime() : 0;
        return {
          ...v,
          _result: result,
          _scores: scores,
          _kst: kst,
          _ts: isNaN(timestamp) ? 0 : timestamp
        };
      });
  }, [videos, activeYear]);

  // Available division filter options for this year
  const divisionOptions = useMemo(() => {
    const counts = { 전체: yearVideos.length };
    const rawDivs = new Set();

    yearVideos.forEach((v) => {
      const div = v.team_division || '미분류';
      rawDivs.add(div);
      if (div === '꿈나무부' || div === '꿈나무A' || div === '꿈나무B') {
        counts['꿈나무부'] = (counts['꿈나무부'] || 0) + 1;
      }
      if (div !== '꿈나무부') {
        counts[div] = (counts[div] || 0) + 1;
      }
    });

    const ordered = ['전체', '새싹부', '꿈나무부', '꿈나무A', '꿈나무B', '유소년부', '구구불독스'];
    const result = [];
    ordered.forEach((d) => {
      if (d === '전체') {
        result.push({ key: '전체', label: '전체 부서', count: counts.전체 });
      } else if (counts[d] > 0) {
        // Show 꿈나무A/꿈나무B only if they actually exist as sub-divisions
        if ((d === '꿈나무A' || d === '꿈나무B') && !rawDivs.has(d)) return;
        result.push({ key: d, label: d, count: counts[d] });
      }
    });
    return result;
  }, [yearVideos]);

  const effectiveDivision = divisionOptions.some((o) => o.key === selectedDivision) ? selectedDivision : '전체';

  // Filtered videos by active division
  const scopedVideos = useMemo(() => {
    if (effectiveDivision === '전체') return yearVideos;
    if (effectiveDivision === '꿈나무부') {
      return yearVideos.filter(
        (v) => v.team_division === '꿈나무부' || v.team_division === '꿈나무A' || v.team_division === '꿈나무B'
      );
    }
    return yearVideos.filter((v) => v.team_division === effectiveDivision);
  }, [yearVideos, effectiveDivision]);

  // Core season analytics computed over scopedVideos
  const analytics = useMemo(() => {
    const sortedAsc = [...scopedVideos].sort((a, b) => a._ts - b._ts);
    const totalGames = sortedAsc.length;

    let wins = 0;
    let losses = 0;
    let draws = 0;
    let unknown = 0;

    let scoredGames = 0;
    let totalRunsFor = 0;
    let totalRunsAgainst = 0;

    let shutoutWins = 0;
    let blowoutWins = 0; // >= 5 run margin
    let closeWins = 0; // 1-2 run margin
    let closeLosses = 0;

    // Streak tracking (chronological)
    let curWinStreak = 0;
    let maxWinStreak = 0;
    let maxStreakStart = '';
    let maxStreakEnd = '';
    let curStreakStart = '';

    // Highlight candidates
    let highestScoringGame = null;
    let biggestWinGame = null;
    let closestWinGame = null;
    let shutoutWinGame = null;

    const tournamentsSet = new Set();
    const decidedSequence = [];

    sortedAsc.forEach((v) => {
      if (v.tournament) tournamentsSet.add(v.tournament);

      const outcome = v._result.outcome;
      if (outcome === 'win') {
        wins++;
        decidedSequence.push({ outcome: 'W', video: v });
        if (curWinStreak === 0) curStreakStart = v.published_at;
        curWinStreak++;
        if (curWinStreak > maxWinStreak) {
          maxWinStreak = curWinStreak;
          maxStreakStart = curStreakStart;
          maxStreakEnd = v.published_at;
        }
      } else if (outcome === 'loss') {
        losses++;
        decidedSequence.push({ outcome: 'L', video: v });
        curWinStreak = 0;
      } else if (outcome === 'draw') {
        draws++;
        decidedSequence.push({ outcome: 'D', video: v });
        curWinStreak = 0;
      } else {
        unknown++;
      }

      if (v._scores.hasScores) {
        scoredGames++;
        const { runsFor, runsAgainst, diff } = v._scores;
        totalRunsFor += runsFor;
        totalRunsAgainst += runsAgainst;

        if (!highestScoringGame || runsFor > highestScoringGame._scores.runsFor) {
          highestScoringGame = v;
        }

        if (outcome === 'win') {
          if (runsAgainst === 0) {
            shutoutWins++;
            if (!shutoutWinGame || runsFor > shutoutWinGame._scores.runsFor) {
              shutoutWinGame = v;
            }
          }
          if (diff >= 5) blowoutWins++;
          if (diff >= 1 && diff <= 2) {
            closeWins++;
            if (
              !closestWinGame ||
              diff < closestWinGame._scores.diff ||
              (diff === closestWinGame._scores.diff && runsFor + runsAgainst > closestWinGame._scores.runsFor + closestWinGame._scores.runsAgainst)
            ) {
              closestWinGame = v;
            }
          }
          if (!biggestWinGame || diff > biggestWinGame._scores.diff) {
            biggestWinGame = v;
          }
        } else if (outcome === 'loss') {
          if (diff <= -1 && diff >= -2) closeLosses++;
        }
      }
    });

    const firstGame = sortedAsc[0] || null;
    const lastGame = sortedAsc[sortedAsc.length - 1] || null;
    const recentForm = decidedSequence.slice(-5);

    const avgRunsFor = scoredGames > 0 ? totalRunsFor / scoredGames : null;
    const avgRunsAgainst = scoredGames > 0 ? totalRunsAgainst / scoredGames : null;
    const runDiff = totalRunsFor - totalRunsAgainst;

    // Monthly breakdown
    const monthMap = new Map();
    sortedAsc.forEach((v) => {
      const m = v._kst.month;
      if (!m) return;
      if (!monthMap.has(m)) {
        monthMap.set(m, {
          month: m,
          label: `${Number(m)}월`,
          total: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          unknown: 0,
          scoredGames: 0,
          runsFor: 0,
          runsAgainst: 0
        });
      }
      const row = monthMap.get(m);
      row.total++;
      if (v._result.outcome === 'win') row.wins++;
      else if (v._result.outcome === 'loss') row.losses++;
      else if (v._result.outcome === 'draw') row.draws++;
      else row.unknown++;

      if (v._scores.hasScores) {
        row.scoredGames++;
        row.runsFor += v._scores.runsFor;
        row.runsAgainst += v._scores.runsAgainst;
      }
    });
    const monthlyStats = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
    const maxMonthlyGames = Math.max(1, ...monthlyStats.map((m) => m.total));

    // Tournament breakdown
    const tourMap = new Map();
    sortedAsc.forEach((v) => {
      const tName = v.tournament?.trim() || '일반/친선경기';
      if (!tourMap.has(tName)) {
        tourMap.set(tName, {
          name: tName,
          isNamedTournament: Boolean(v.tournament?.trim()),
          total: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          unknown: 0,
          scoredGames: 0,
          runsFor: 0,
          runsAgainst: 0,
          divisions: new Set(),
          firstDate: v.published_at,
          lastDate: v.published_at,
          latestTs: v._ts
        });
      }
      const row = tourMap.get(tName);
      row.total++;
      if (v.team_division) row.divisions.add(v.team_division);
      if (v._ts >= row.latestTs) {
        row.latestTs = v._ts;
        row.lastDate = v.published_at;
      }
      if (v._result.outcome === 'win') row.wins++;
      else if (v._result.outcome === 'loss') row.losses++;
      else if (v._result.outcome === 'draw') row.draws++;
      else row.unknown++;

      if (v._scores.hasScores) {
        row.scoredGames++;
        row.runsFor += v._scores.runsFor;
        row.runsAgainst += v._scores.runsAgainst;
      }
    });
    const tournamentStats = Array.from(tourMap.values())
      .map((t) => ({
        ...t,
        divisions: Array.from(t.divisions),
        dateRange: formatDate(t.firstDate) === formatDate(t.lastDate)
          ? formatDate(t.firstDate)
          : `${formatDate(t.firstDate)} ~ ${formatDate(t.lastDate)}`
      }))
      .sort((a, b) => b.latestTs - a.latestTs);

    // Opponent head-to-head breakdown
    const oppMap = new Map();
    sortedAsc.forEach((v) => {
      const opp = v.opponent?.trim();
      if (!opp) return;
      if (!oppMap.has(opp)) {
        oppMap.set(opp, {
          opponent: opp,
          total: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          unknown: 0,
          scoredGames: 0,
          runsFor: 0,
          runsAgainst: 0,
          lastDate: v.published_at
        });
      }
      const row = oppMap.get(opp);
      row.total++;
      row.lastDate = v.published_at;
      if (v._result.outcome === 'win') row.wins++;
      else if (v._result.outcome === 'loss') row.losses++;
      else if (v._result.outcome === 'draw') row.draws++;
      else row.unknown++;

      if (v._scores.hasScores) {
        row.scoredGames++;
        row.runsFor += v._scores.runsFor;
        row.runsAgainst += v._scores.runsAgainst;
      }
    });
    const opponentStats = Array.from(oppMap.values()).sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.opponent.localeCompare(b.opponent, 'ko');
    });

    // Best month (by wins, then win rate with >= 2 games)
    const bestMonth = monthlyStats
      .filter((m) => m.wins > 0)
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return (calcWinRate(b.wins, b.losses) || 0) - (calcWinRate(a.wins, a.losses) || 0);
      })[0] || null;

    const mostFrequentOpponent = opponentStats[0] || null;
    const mostBeatenOpponent = [...opponentStats]
      .filter((o) => o.wins > 0)
      .sort((a, b) => b.wins - a.wins || a.losses - b.losses)[0] || null;

    // --- MLB-style Team Power Analytics (computed directly from existing DB fields) ---
    const actualWinRate = calcWinRate(wins, losses);
    const avgRunDiffPerGame = scoredGames > 0 ? runDiff / scoredGames : null;
    const pythWinPct = scoredGames > 0 ? calcPythagoreanWinPct(totalRunsFor, totalRunsAgainst) : null;
    const decidedWL = wins + losses;
    const expectedWins = pythWinPct !== null && decidedWL > 0 ? Math.round((pythWinPct / 100) * decidedWL) : null;
    const expectedLosses = expectedWins !== null ? decidedWL - expectedWins : null;
    const luckDiff = pythWinPct !== null && actualWinRate !== null ? actualWinRate - pythWinPct : null;

    // 1st Half vs 2nd Half chronological growth split
    const halfSplitAvailable = sortedAsc.length >= 2;
    const midIdx = Math.ceil(sortedAsc.length / 2);
    const firstHalf = halfSplitAvailable ? summarizeSubset(sortedAsc.slice(0, midIdx)) : null;
    const secondHalf = halfSplitAvailable ? summarizeSubset(sortedAsc.slice(midIdx)) : null;

    // Batting First (초공격/원정) vs Batting Second (말공격/홈) splits
    const awaySplit = summarizeSubset(sortedAsc.filter((v) => v._scores.side === 'away'));
    const homeSplit = summarizeSubset(sortedAsc.filter((v) => v._scores.side === 'home'));

    // Scoring & Pitching Thresholds (Winning Formula)
    const scoredList = sortedAsc.filter((v) => v._scores.hasScores);
    const thresholds = {
      score5Plus: summarizeSubset(scoredList.filter((v) => v._scores.runsFor >= 5)),
      scoreUnder5: summarizeSubset(scoredList.filter((v) => v._scores.runsFor <= 4)),
      score10Plus: summarizeSubset(scoredList.filter((v) => v._scores.runsFor >= 10)),
      allow3OrLess: summarizeSubset(scoredList.filter((v) => v._scores.runsAgainst <= 3)),
      allow4Plus: summarizeSubset(scoredList.filter((v) => v._scores.runsAgainst >= 4)),
      shutoutLosses: scoredList.filter((v) => v._result.outcome === 'loss' && v._scores.runsFor === 0).length
    };

    // Margin Distribution (1-run / 2~4-run / 5+ blowout)
    const margins = {
      oneRun: summarizeSubset(scoredList.filter((v) => Math.abs(v._scores.diff) === 1)),
      midMargin: summarizeSubset(scoredList.filter((v) => Math.abs(v._scores.diff) >= 2 && Math.abs(v._scores.diff) <= 4)),
      blowout: summarizeSubset(scoredList.filter((v) => Math.abs(v._scores.diff) >= 5))
    };

    // Scoring & Pitching Consistency (Standard Deviation & Range)
    const runsForArr = scoredList.map((v) => v._scores.runsFor);
    const runsAgainstArr = scoredList.map((v) => v._scores.runsAgainst);
    const consistency = {
      runsForStdDev: calcStdDev(runsForArr),
      runsAgainstStdDev: calcStdDev(runsAgainstArr),
      minRunsFor: runsForArr.length > 0 ? Math.min(...runsForArr) : null,
      maxRunsFor: runsForArr.length > 0 ? Math.max(...runsForArr) : null,
      minRunsAgainst: runsAgainstArr.length > 0 ? Math.min(...runsAgainstArr) : null,
      maxRunsAgainst: runsAgainstArr.length > 0 ? Math.max(...runsAgainstArr) : null
    };

    // Determine Team Identity / Winning Formula Badge
    let teamStyle = null;
    if (scoredGames >= 3) {
      if (avgRunsFor >= 7 && avgRunsAgainst >= 5) {
        teamStyle = { label: '🔥 화력 중심 타격형', desc: '다득점 공격력으로 승부를 주도하는 스타일' };
      } else if (avgRunsAgainst <= 3.5 && avgRunsFor < 7) {
        teamStyle = { label: '🛡️ 탄탄한 투수·수비형', desc: '적은 실점으로 상대를 묶어 이기는 스타일' };
      } else if (avgRunsFor >= 6 && avgRunsAgainst <= 4.5) {
        teamStyle = { label: '👑 공수 완벽 밸런스형', desc: '높은 득점력과 안정적인 실점 억제를 겸비' };
      } else {
        teamStyle = { label: '⚾ 끈질긴 승부형', desc: '경기 후반까지 팽팽한 승부를 펼치는 스타일' };
      }
    }

    return {
      totalGames,
      wins,
      losses,
      draws,
      unknown,
      scoredGames,
      totalRunsFor,
      totalRunsAgainst,
      avgRunsFor,
      avgRunsAgainst,
      runDiff,
      avgRunDiffPerGame,
      pythWinPct,
      expectedWins,
      expectedLosses,
      luckDiff,
      firstHalf,
      secondHalf,
      awaySplit,
      homeSplit,
      thresholds,
      margins,
      consistency,
      teamStyle,
      shutoutWins,
      blowoutWins,
      closeWins,
      closeLosses,
      maxWinStreak,
      maxStreakStart,
      maxStreakEnd,
      recentForm,
      tournamentCount: tournamentsSet.size,
      firstGame,
      lastGame,
      highestScoringGame,
      biggestWinGame,
      closestWinGame,
      shutoutWinGame,
      monthlyStats,
      maxMonthlyGames,
      tournamentStats,
      opponentStats,
      bestMonth,
      mostFrequentOpponent,
      mostBeatenOpponent
    };
  }, [scopedVideos]);

  // Division comparison across the entire activeYear (always computed on full yearVideos)
  const divisionBreakdown = useMemo(() => {
    const standardOrder = ['새싹부', '꿈나무A', '꿈나무B', '꿈나무부', '유소년부', '구구불독스'];
    const map = new Map();

    yearVideos.forEach((v) => {
      const div = v.team_division || '미분류';
      if (!map.has(div)) {
        map.set(div, {
          division: div,
          total: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          unknown: 0,
          scoredGames: 0,
          runsFor: 0,
          runsAgainst: 0
        });
      }
      const row = map.get(div);
      row.total++;
      if (v._result.outcome === 'win') row.wins++;
      else if (v._result.outcome === 'loss') row.losses++;
      else if (v._result.outcome === 'draw') row.draws++;
      else row.unknown++;

      if (v._scores.hasScores) {
        row.scoredGames++;
        row.runsFor += v._scores.runsFor;
        row.runsAgainst += v._scores.runsAgainst;
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      const ia = standardOrder.indexOf(a.division);
      const ib = standardOrder.indexOf(b.division);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.total - a.total;
    });
  }, [yearVideos]);

  // Filtered opponents list
  const displayedOpponents = useMemo(() => {
    return analytics.opponentStats.filter((o) => {
      if (opponentFilter === 'multi') return o.total >= 2;
      if (opponentFilter === 'strong') return o.wins > o.losses;
      if (opponentFilter === 'rival') return o.losses > o.wins || (o.wins > 0 && o.wins === o.losses);
      return true;
    });
  }, [analytics.opponentStats, opponentFilter]);

  const winRateNum = calcWinRate(analytics.wins, analytics.losses);
  const decidedTotal = analytics.wins + analytics.losses + analytics.draws;

  // Build highlight cards list (deduplicated by role)
  const highlightCards = useMemo(() => {
    const cards = [];
    if (analytics.highestScoringGame) {
      cards.push({
        key: 'highest-scoring',
        badge: '🔥 최다 득점 경기',
        badgeStyle: 'bg-orange-50 text-orange-700 border-orange-200',
        metric: `${analytics.highestScoringGame._scores.runsFor}득점`,
        video: analytics.highestScoringGame
      });
    }
    if (analytics.biggestWinGame) {
      cards.push({
        key: 'biggest-win',
        badge: '💥 최대 점수차 승리',
        badgeStyle: 'bg-blue-50 text-blue-700 border-blue-200',
        metric: `+${analytics.biggestWinGame._scores.diff}점차 승`,
        video: analytics.biggestWinGame
      });
    }
    if (analytics.closestWinGame) {
      cards.push({
        key: 'closest-win',
        badge: '⚡ 짜릿한 접전 승부',
        badgeStyle: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        metric: `${analytics.closestWinGame._scores.diff}점차 신승`,
        video: analytics.closestWinGame
      });
    }
    if (analytics.shutoutWinGame) {
      cards.push({
        key: 'shutout-win',
        badge: '🛡️ 무실점 완봉승',
        badgeStyle: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        metric: `${analytics.shutoutWinGame._scores.runsFor} : 0`,
        video: analytics.shutoutWinGame
      });
    }
    if (analytics.lastGame) {
      cards.push({
        key: 'season-finale',
        badge: `🏁 ${activeYear} 시즌 마지막 경기`,
        badgeStyle: 'bg-slate-100 text-slate-700 border-slate-300',
        metric: formatDate(analytics.lastGame.published_at),
        video: analytics.lastGame
      });
    }
    if (analytics.firstGame && analytics.firstGame.id !== analytics.lastGame?.id) {
      cards.push({
        key: 'season-opener',
        badge: `🎬 ${activeYear} 시즌 첫 경기`,
        badgeStyle: 'bg-slate-100 text-slate-700 border-slate-300',
        metric: formatDate(analytics.firstGame.published_at),
        video: analytics.firstGame
      });
    }
    return cards;
  }, [analytics, activeYear]);

  // Empty state if no videos in this year
  if (yearVideos.length === 0) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-3xl p-10 text-center space-y-3 shadow-xs">
        <BarChart2 className="w-10 h-10 text-slate-400 mx-auto" />
        <h2 className="text-base font-extrabold text-slate-800">{activeYear}년 등록된 경기 데이터가 없습니다</h2>
        <p className="text-xs text-slate-500">경기 영상 및 점수가 등록되면 자동으로 시즌 분석 리포트가 생성됩니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* 1. Season Header & Filters */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white text-[10px] font-extrabold tracking-wide">
                  SEASON REPORT
                </span>
                {analytics.firstGame && analytics.lastGame && (
                  <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {formatDate(analytics.firstGame.published_at)} ~ {formatDate(analytics.lastGame.published_at)}
                  </span>
                )}
              </div>
              <h2 className="text-lg md:text-2xl font-extrabold text-slate-900 tracking-tight">
                {activeYear}년 구구불독스 시즌 분석
              </h2>
              <p className="text-xs text-slate-500">
                {activeYear}년 한 해 동안 치른 모든 경기의 승률·득실점·월별 추이·대회 및 상대팀 전적을 한눈에 정리했습니다.
              </p>
            </div>
          </div>

          {/* Year Selector (if multiple years exist in DB) */}
          {availableYears.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  onClick={() => setSelectedYear(yr)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    activeYear === yr
                      ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {yr}년
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Division Filter Bar */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              부서별 분석 필터
            </span>
            <span className="text-[11px] text-slate-400 font-medium">
              분석 대상 {analytics.totalGames}경기
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {divisionOptions.map((opt) => {
              const isSelected = effectiveDivision === opt.key;
              return (
                <button
                  key={opt.key}
                  onClick={() => setSelectedDivision(opt.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-primary text-white border-primary shadow-xs'
                      : 'bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {opt.key !== '전체' && <span>{getDivisionMeta(opt.key).icon}</span>}
                  <span>{opt.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-md font-semibold ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Core KPI Summary Cards (4 Columns) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Record & Win Rate */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">시즌 종합 성적</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                {winRateNum !== null ? `${winRateNum.toFixed(1)}%` : '-'}
              </span>
              <span className="text-xs font-bold text-slate-400">승률</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="text-blue-600">{analytics.wins}승</span>
              <span className="text-slate-500">{analytics.losses}패</span>
              {analytics.draws > 0 && <span className="text-amber-600">{analytics.draws}무</span>}
              {analytics.unknown > 0 && (
                <span className="text-slate-400 font-normal">(미기록 {analytics.unknown})</span>
              )}
            </div>
          </div>
          {/* Win/Draw/Loss Ratio Bar */}
          {decidedTotal > 0 && (
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="bg-blue-600 h-full transition-all duration-500"
                style={{ width: `${(analytics.wins / decidedTotal) * 100}%` }}
                title={`승 ${analytics.wins}`}
              />
              {analytics.draws > 0 && (
                <div
                  className="bg-amber-400 h-full transition-all duration-500"
                  style={{ width: `${(analytics.draws / decidedTotal) * 100}%` }}
                  title={`무 ${analytics.draws}`}
                />
              )}
              <div
                className="bg-slate-300 h-full transition-all duration-500"
                style={{ width: `${(analytics.losses / decidedTotal) * 100}%` }}
                title={`패 ${analytics.losses}`}
              />
            </div>
          )}
        </div>

        {/* KPI 2: Runs For / Against */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">경기당 평균 득 / 실점</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="space-y-1">
            {analytics.scoredGames > 0 ? (
              <>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl md:text-3xl font-black text-blue-600 font-mono">
                    {analytics.avgRunsFor.toFixed(1)}
                  </span>
                  <span className="text-slate-300 font-bold text-lg">/</span>
                  <span className="text-2xl md:text-3xl font-black text-slate-600 font-mono">
                    {analytics.avgRunsAgainst.toFixed(1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    총 <strong className="text-slate-700">{analytics.totalRunsFor}</strong>득 ·{' '}
                    <strong className="text-slate-700">{analytics.totalRunsAgainst}</strong>실
                  </span>
                  <span
                    className={`font-extrabold font-mono ${
                      analytics.runDiff > 0
                        ? 'text-blue-600'
                        : analytics.runDiff < 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                    }`}
                  >
                    {analytics.runDiff > 0 ? `+${analytics.runDiff}` : analytics.runDiff}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-400 pt-2">점수 기록된 경기가 없습니다.</p>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            점수 기록 {analytics.scoredGames}/{analytics.totalGames}경기 기준
          </p>
        </div>

        {/* KPI 3: Tournaments & Streak */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">참가 대회 & 최다 연승</span>
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-3">
              <div>
                <span className="text-2xl md:text-3xl font-black text-slate-900">
                  {analytics.tournamentCount}
                </span>
                <span className="text-xs font-bold text-slate-400 ml-1">개 대회</span>
              </div>
              <span className="text-slate-200">|</span>
              <div>
                <span className="text-2xl md:text-3xl font-black text-orange-600">
                  {analytics.maxWinStreak}
                </span>
                <span className="text-xs font-bold text-slate-400 ml-1">연승</span>
              </div>
            </div>
            {analytics.maxWinStreak >= 2 && analytics.maxStreakStart ? (
              <p className="text-[11px] text-slate-500 font-mono">
                연승 구간: {formatDate(analytics.maxStreakStart)} ~ {formatDate(analytics.maxStreakEnd)}
              </p>
            ) : (
              <p className="text-[11px] text-slate-400">총 {analytics.totalGames}경기 출전</p>
            )}
          </div>
          {analytics.recentForm.length > 0 && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="text-[10px] font-bold text-slate-400">최근 흐름</span>
              <div className="flex items-center gap-1">
                {analytics.recentForm.map((item, idx) => (
                  <span
                    key={item.video.id || idx}
                    title={`${formatDate(item.video.published_at)} ${getDisplayTitle(item.video)}`}
                    className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center ${
                      item.outcome === 'W'
                        ? 'bg-blue-600 text-white'
                        : item.outcome === 'D'
                          ? 'bg-amber-400 text-white'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {item.outcome === 'W' ? '승' : item.outcome === 'D' ? '무' : '패'}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* KPI 4: Clutch & Pitching/Hitting Dominance */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">경기 내용 지표</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-50 border border-slate-200/70 rounded-xl py-2 px-1">
              <div className="text-lg font-black text-emerald-600">{analytics.shutoutWins}</div>
              <div className="text-[10px] font-bold text-slate-500">완봉승</div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-xl py-2 px-1">
              <div className="text-lg font-black text-blue-600">{analytics.blowoutWins}</div>
              <div className="text-[10px] font-bold text-slate-500">5점차+ 대승</div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-xl py-2 px-1">
              <div className="text-lg font-black text-indigo-600">
                {analytics.closeWins}
                <span className="text-xs text-slate-400 font-semibold">/{analytics.closeWins + analytics.closeLosses}</span>
              </div>
              <div className="text-[10px] font-bold text-slate-500">접전 승</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            접전은 1~2점차 승부 기준 ({analytics.closeWins}승 {analytics.closeLosses}패)
          </p>
        </div>
      </div>

      {/* 3. Auto Season Summary Narrative */}
      <div className="bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/70 border border-blue-200/70 rounded-3xl p-5 md:p-6 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm md:text-base font-extrabold text-slate-800">
            {activeYear}년 {effectiveDivision === '전체' ? '구구불독스' : effectiveDivision} 시즌 한눈에 요약
          </h3>
        </div>
        <ul className="space-y-1.5 text-xs md:text-sm text-slate-700 leading-relaxed">
          <li>
            • {activeYear}년 한 해 동안 총 <strong className="text-slate-900">{analytics.tournamentCount}개 대회</strong>에서{' '}
            <strong className="text-slate-900">{analytics.totalGames}경기</strong>를 치렀으며, 결과 기록 경기 기준{' '}
            <strong className="text-blue-700">
              {analytics.wins}승 {analytics.losses}패{analytics.draws > 0 ? ` ${analytics.draws}무` : ''}
            </strong>
            {winRateNum !== null && (
              <>
                {' '}(승률 <strong className="text-blue-700">{winRateNum.toFixed(1)}%</strong>)
              </>
            )}
            을 기록했습니다.
          </li>
          {analytics.scoredGames > 0 && (
            <li>
              • 점수 기록 {analytics.scoredGames}경기 평균 <strong className="text-blue-700">{analytics.avgRunsFor.toFixed(1)}득점</strong> /{' '}
              <strong className="text-slate-800">{analytics.avgRunsAgainst.toFixed(1)}실점</strong>으로, 경기당 득실차는{' '}
              <strong className={analytics.runDiff >= 0 ? 'text-blue-700' : 'text-rose-600'}>
                {formatSigned(analytics.avgRunDiffPerGame)}점
              </strong>
              (총 {analytics.runDiff > 0 ? `+${analytics.runDiff}` : analytics.runDiff}점)이며 MLB 피타고리안 기대승률은{' '}
              <strong className="text-indigo-700">
                {analytics.pythWinPct !== null ? `${analytics.pythWinPct.toFixed(1)}%` : '-'}
              </strong>
              입니다.
            </li>
          )}
          {analytics.firstHalf && analytics.secondHalf && analytics.firstHalf.winRate !== null && analytics.secondHalf.winRate !== null && (
            <li>
              • 시즌 흐름을 보면 전반기 승률 <strong className="text-slate-800">{analytics.firstHalf.winRate.toFixed(1)}%</strong>에서
              후반기 <strong className="text-blue-700">{analytics.secondHalf.winRate.toFixed(1)}%</strong>로{' '}
              <strong className={analytics.secondHalf.winRate - analytics.firstHalf.winRate >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                {formatSigned(analytics.secondHalf.winRate - analytics.firstHalf.winRate)}%p{' '}
                {analytics.secondHalf.winRate >= analytics.firstHalf.winRate ? '상승' : '변동'}
              </strong>
              했습니다.
            </li>
          )}
          {analytics.bestMonth && (
            <li>
              • 가장 기세가 좋았던 달은 <strong className="text-slate-900">{analytics.bestMonth.label}</strong>로,{' '}
              {analytics.bestMonth.total}경기에서{' '}
              <strong className="text-blue-700">
                {analytics.bestMonth.wins}승 {analytics.bestMonth.losses}패
                {analytics.bestMonth.draws > 0 ? ` ${analytics.bestMonth.draws}무` : ''}
              </strong>
              를 거두었습니다.
            </li>
          )}
          {analytics.mostFrequentOpponent && (
            <li>
              • 가장 자주 맞붙은 팀은 <strong className="text-slate-900">{analytics.mostFrequentOpponent.opponent}</strong>
              ({analytics.mostFrequentOpponent.total}경기 · {analytics.mostFrequentOpponent.wins}승 {analytics.mostFrequentOpponent.losses}패
              {analytics.mostFrequentOpponent.draws > 0 ? ` ${analytics.mostFrequentOpponent.draws}무` : ''})
              {analytics.mostBeatenOpponent && analytics.mostBeatenOpponent.opponent !== analytics.mostFrequentOpponent.opponent
                ? `, 최다 승 상대는 ${analytics.mostBeatenOpponent.opponent}(${analytics.mostBeatenOpponent.wins}승)`
                : ''}
              입니다.
            </li>
          )}
        </ul>
      </div>

      {/* 3.5 MLB-Style Advanced Team Power Analytics */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-extrabold tracking-wide">
                MLB TEAM METRICS
              </span>
              {analytics.teamStyle && (
                <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-extrabold">
                  {analytics.teamStyle.label}
                </span>
              )}
            </div>
            <h3 className="text-sm md:text-base font-extrabold text-slate-900 mt-1 flex items-center gap-1.5">
              <Gauge className="w-4 h-4 text-indigo-600" />
              <span>MLB 방식 팀 전력 심화 분석</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              득실점·홈/원정·시기 데이터를 바탕으로 피타고리안 기대승률, 전·후반기 성장, 선공/후공 스플릿, 승리 공식을 산출했습니다.
            </p>
          </div>
        </div>

        {/* Row A: Pythagorean Expected W% + 1st/2nd Half Growth */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card A1: Pythagorean Expected Win% & Run Diff/Game */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-indigo-600" />
                <span className="text-xs md:text-sm font-extrabold text-slate-800">피타고리안 기대승률 & 경기당 득실차</span>
              </div>
              {analytics.luckDiff !== null && (
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                    analytics.luckDiff >= 3
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : analytics.luckDiff <= -3
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {analytics.luckDiff >= 3
                    ? `클러치 강세 (${formatSigned(analytics.luckDiff)}%p)`
                    : analytics.luckDiff <= -3
                      ? `반등 잠재력 (${formatSigned(analytics.luckDiff)}%p)`
                      : `전력 일치 (${formatSigned(analytics.luckDiff)}%p)`}
                </span>
              )}
            </div>

            {analytics.pythWinPct !== null ? (
              <>
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold text-slate-400">실제 승률</div>
                    <div className="text-lg md:text-xl font-black text-slate-900 font-mono mt-0.5">
                      {winRateNum !== null ? `${winRateNum.toFixed(1)}%` : '-'}
                    </div>
                    <div className="text-[10px] text-slate-500 font-semibold">
                      {analytics.wins}승 {analytics.losses}패
                    </div>
                  </div>
                  <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold text-indigo-600">기대 승률 (Pyth)</div>
                    <div className="text-lg md:text-xl font-black text-indigo-700 font-mono mt-0.5">
                      {analytics.pythWinPct.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-indigo-500 font-semibold">
                      {analytics.expectedWins !== null ? `기대 ${analytics.expectedWins}승 ${analytics.expectedLosses}패` : '득실 기반'}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold text-slate-400">경기당 득실차</div>
                    <div
                      className={`text-lg md:text-xl font-black font-mono mt-0.5 ${
                        analytics.avgRunDiffPerGame > 0
                          ? 'text-blue-600'
                          : analytics.avgRunDiffPerGame < 0
                            ? 'text-rose-600'
                            : 'text-slate-700'
                      }`}
                    >
                      {formatSigned(analytics.avgRunDiffPerGame)}
                    </div>
                    <div className="text-[10px] text-slate-500 font-semibold">RDiff / 경기</div>
                  </div>
                </div>

                {/* Comparison Bars */}
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="w-16 text-slate-500 font-bold shrink-0">실제 승률</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${winRateNum || 0}%` }} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-16 text-indigo-600 font-bold shrink-0">기대 승률</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${analytics.pythWinPct}%` }} />
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {analytics.luckDiff !== null && analytics.luckDiff >= 3
                    ? '득실차로 계산한 기대승률보다 실제 승률이 높습니다. 승부처 집중력과 위기 관리 능력이 뛰어났습니다.'
                    : analytics.luckDiff !== null && analytics.luckDiff <= -3
                      ? '실제 승률보다 득실차 기반 기대승률이 더 높습니다. 경기 내용과 기본 전력은 성적표보다 더 탄탄합니다.'
                      : '득실차(RS/RA)로 산출한 기대승률과 실제 승률이 거의 일치하는 정직한 시즌 성적입니다.'}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">점수 기록된 경기가 부족해 기대승률을 산출할 수 없습니다.</p>
            )}
          </div>

          {/* Card A2: 1st Half vs 2nd Half Season Growth */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span className="text-xs md:text-sm font-extrabold text-slate-800">전반기 vs 후반기 성장 추이</span>
              </div>
              {analytics.firstHalf && analytics.secondHalf && analytics.firstHalf.winRate !== null && analytics.secondHalf.winRate !== null && (() => {
                const delta = analytics.secondHalf.winRate - analytics.firstHalf.winRate;
                return (
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border flex items-center gap-0.5 ${
                      delta > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : delta < 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {delta > 0 ? <ArrowUpRight className="w-3 h-3" /> : delta < 0 ? <ArrowDownRight className="w-3 h-3" /> : null}
                    후반기 {formatSigned(delta)}%p
                  </span>
                );
              })()}
            </div>

            {analytics.firstHalf && analytics.secondHalf ? (
              <div className="grid grid-cols-2 gap-3">
                {[
                  { title: '전반기', data: analytics.firstHalf, accent: 'text-slate-700', bg: 'bg-white border-slate-200/80' },
                  { title: '후반기', data: analytics.secondHalf, accent: 'text-blue-700', bg: 'bg-blue-50/50 border-blue-200/80' }
                ].map(({ title, data, accent, bg }) => (
                  <div key={title} className={`rounded-xl border p-3 space-y-2 ${bg}`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-extrabold ${accent}`}>{title}</span>
                      <span className="text-[10px] text-slate-400 font-semibold">{data.total}경기</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {formatDate(data.firstDate)} ~ {formatDate(data.lastDate)}
                    </div>
                    <div className="flex items-baseline justify-between pt-1">
                      <span className="text-xl font-black text-slate-900 font-mono">
                        {data.winRate !== null ? `${data.winRate.toFixed(1)}%` : '-'}
                      </span>
                      <span className="text-[11px] font-bold text-slate-600">
                        <span className="text-blue-600">{data.wins}승</span> {data.losses}패
                        {data.draws > 0 ? ` ${data.draws}무` : ''}
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        평균 <strong className="text-slate-700 font-mono">{data.avgFor !== null ? data.avgFor.toFixed(1) : '-'}</strong> /{' '}
                        <strong className="text-slate-700 font-mono">{data.avgAgainst !== null ? data.avgAgainst.toFixed(1) : '-'}</strong>
                      </span>
                      {data.rDiffPerGame !== null && (
                        <span className={`font-mono font-bold ${data.rDiffPerGame >= 0 ? 'text-blue-600' : 'text-rose-500'}`}>
                          {formatSigned(data.rDiffPerGame)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">2경기 이상일 때 전·후반기 비교가 표시됩니다.</p>
            )}
          </div>
        </div>

        {/* Row B: Batting First/Second Splits + Winning Formula Thresholds + Margin & Stability */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Card B1: Away (초공격/선공) vs Home (말공격/후공) Splits */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs md:text-sm font-extrabold text-slate-800">선공(초) vs 후공(말) 성적</span>
              <span className="text-[10px] font-bold text-slate-400">HOME / AWAY</span>
            </div>

            {analytics.awaySplit.total + analytics.homeSplit.total > 0 ? (
              <div className="space-y-2.5">
                {[
                  { label: '초공격 (원정·선공)', data: analytics.awaySplit, barColor: 'bg-sky-500' },
                  { label: '말공격 (홈·후공)', data: analytics.homeSplit, barColor: 'bg-blue-600' }
                ].map(({ label, data, barColor }) => (
                  <div key={label} className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">{label}</span>
                      <span className="font-mono font-extrabold text-slate-900">
                        {data.winRate !== null ? `${data.winRate.toFixed(1)}%` : '-'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${data.winRate !== null ? data.winRate : 0}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {data.total}경기 · <strong className="text-blue-600">{data.wins}승</strong> {data.losses}패
                        {data.draws > 0 ? ` ${data.draws}무` : ''}
                      </span>
                      {data.avgFor !== null && (
                        <span className="font-mono">
                          {data.avgFor.toFixed(1)} : {data.avgAgainst.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">
                홈/원정 팀 정보가 기록된 경기가 아직 없습니다.
              </p>
            )}
          </div>

          {/* Card B2: Winning Formula (Scoring & Pitching Thresholds) */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs md:text-sm font-extrabold text-slate-800">승리 공식 (득·실점 기준선)</span>
              <span className="text-[10px] font-bold text-slate-400">THRESHOLDS</span>
            </div>

            {analytics.scoredGames > 0 ? (
              <div className="space-y-2">
                {[
                  { label: '5득점 이상 기록 시', data: analytics.thresholds.score5Plus, tone: 'bg-blue-600' },
                  { label: '4득점 이하 기록 시', data: analytics.thresholds.scoreUnder5, tone: 'bg-slate-400' },
                  { label: '3실점 이하 억제 시', data: analytics.thresholds.allow3OrLess, tone: 'bg-emerald-500' },
                  { label: '4실점 이상 허용 시', data: analytics.thresholds.allow4Plus, tone: 'bg-rose-400' }
                ].map(({ label, data, tone }) => (
                  <div key={label} className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-700">{label}</span>
                      <span className="font-mono font-extrabold text-slate-900">
                        {data.total > 0 ? `${data.wins}승 ${data.losses}패 (${formatWinRate(data.wins, data.losses)})` : '0경기'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${tone}`}
                        style={{ width: `${data.winRate !== null ? data.winRate : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5 px-1">
                  <span>10득점+ 폭발: <strong className="text-slate-700">{analytics.thresholds.score10Plus.total}경기</strong></span>
                  <span>완봉승 <strong className="text-emerald-600">{analytics.shutoutWins}</strong> · 영봉패 <strong className="text-slate-600">{analytics.thresholds.shutoutLosses}</strong></span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">점수 기록된 경기가 없습니다.</p>
            )}
          </div>

          {/* Card B3: Margin Distribution & Scoring Consistency */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs md:text-sm font-extrabold text-slate-800">점수차별 전적 & 안정성</span>
              <span className="text-[10px] font-bold text-slate-400">MARGIN & SD</span>
            </div>

            {analytics.scoredGames > 0 ? (
              <div className="space-y-2.5">
                <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-600">1점차 초접전</span>
                    <span className="font-mono font-extrabold text-slate-800">
                      {analytics.margins.oneRun.wins}승 {analytics.margins.oneRun.losses}패{' '}
                      <span className="text-indigo-600">({formatWinRate(analytics.margins.oneRun.wins, analytics.margins.oneRun.losses)})</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-600">2~4점차 승부</span>
                    <span className="font-mono font-extrabold text-slate-800">
                      {analytics.margins.midMargin.wins}승 {analytics.margins.midMargin.losses}패{' '}
                      <span className="text-blue-600">({formatWinRate(analytics.margins.midMargin.wins, analytics.margins.midMargin.losses)})</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-600">5점차+ 대승/대패</span>
                    <span className="font-mono font-extrabold text-slate-800">
                      <span className="text-blue-600">대승 {analytics.margins.blowout.wins}</span> ·{' '}
                      <span className="text-rose-500">대패 {analytics.margins.blowout.losses}</span>
                    </span>
                  </div>
                </div>

                {/* Consistency (StdDev & Range) */}
                <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-1.5 text-[11px]">
                  <div className="font-bold text-slate-700 mb-1">공격·수비 일관성 (편차 / 범위)</div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">득점 범위 · 편차</span>
                    <span className="font-mono font-bold text-slate-800">
                      {analytics.consistency.minRunsFor}~{analytics.consistency.maxRunsFor}점
                      {analytics.consistency.runsForStdDev !== null && (
                        <span className="text-slate-400 font-normal ml-1">
                          (SD {analytics.consistency.runsForStdDev.toFixed(1)})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">실점 범위 · 편차</span>
                    <span className="font-mono font-bold text-slate-800">
                      {analytics.consistency.minRunsAgainst}~{analytics.consistency.maxRunsAgainst}점
                      {analytics.consistency.runsAgainstStdDev !== null && (
                        <span className="text-slate-400 font-normal ml-1">
                          (SD {analytics.consistency.runsAgainstStdDev.toFixed(1)})
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">점수 기록된 경기가 없습니다.</p>
            )}
          </div>
        </div>
      </div>

      {/* 4. Division Comparison + Monthly Trend (2-column on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Division Breakdown */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm md:text-base font-extrabold text-slate-800 flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <span>부서별 시즌 성적 비교</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">부서를 클릭하면 해당 부서만 상세 분석합니다.</p>
            </div>
          </div>

          <div className="space-y-3">
            {divisionBreakdown.map((div) => {
              const meta = getDivisionMeta(div.division);
              const rate = calcWinRate(div.wins, div.losses);
              const isSelected = effectiveDivision === div.division;
              const avgFor = div.scoredGames > 0 ? (div.runsFor / div.scoredGames).toFixed(1) : '-';
              const avgAgainst = div.scoredGames > 0 ? (div.runsAgainst / div.scoredGames).toFixed(1) : '-';

              return (
                <button
                  key={div.division}
                  onClick={() => setSelectedDivision(isSelected ? '전체' : div.division)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-blue-50/70 border-primary shadow-xs'
                      : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{meta.icon}</span>
                      <span className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${meta.badge}`}>
                        {div.division}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">{div.total}경기</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="text-blue-600">{div.wins}승</span>
                      <span className="text-slate-500">{div.losses}패</span>
                      {div.draws > 0 && <span className="text-amber-600">{div.draws}무</span>}
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800 font-mono text-[11px]">
                        {formatWinRate(div.wins, div.losses)}
                      </span>
                    </div>
                  </div>

                  {/* Win rate bar */}
                  <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${meta.bar}`}
                      style={{ width: `${rate !== null ? rate : 0}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>평균 득점 <strong className="text-slate-700 font-mono">{avgFor}</strong> · 평균 실점 <strong className="text-slate-700 font-mono">{avgAgainst}</strong></span>
                    {div.scoredGames > 0 && (
                      <span className={`font-mono font-bold ${div.runsFor - div.runsAgainst >= 0 ? 'text-blue-600' : 'text-rose-500'}`}>
                        경기당 {formatSigned((div.runsFor - div.runsAgainst) / div.scoredGames)} (총 {div.runsFor - div.runsAgainst > 0 ? `+${div.runsFor - div.runsAgainst}` : div.runsFor - div.runsAgainst})
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Monthly Activity & Win-Rate Chart */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm md:text-base font-extrabold text-slate-800 flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                <span>월별 경기 추이 및 성적</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{activeYear}년 월별 경기 수 및 승·무·패 분포</p>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-600" />승</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />무</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-300" />패</span>
            </div>
          </div>

          {analytics.monthlyStats.length > 0 ? (
            <div className="space-y-3">
              {analytics.monthlyStats.map((m) => {
                const widthPct = Math.max(8, (m.total / analytics.maxMonthlyGames) * 100);
                const winPct = m.total > 0 ? (m.wins / m.total) * 100 : 0;
                const drawPct = m.total > 0 ? (m.draws / m.total) * 100 : 0;
                const lossPct = m.total > 0 ? (m.losses / m.total) * 100 : 0;
                const unkPct = m.total > 0 ? (m.unknown / m.total) * 100 : 0;

                return (
                  <div key={m.month} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-9 font-extrabold text-slate-800">{m.label}</span>
                        <span className="text-[11px] text-slate-400 font-medium">{m.total}경기</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <span className="text-blue-600">{m.wins}승</span>
                        <span className="text-slate-500">{m.losses}패</span>
                        {m.draws > 0 && <span className="text-amber-600">{m.draws}무</span>}
                        <span className="w-12 text-right font-mono text-slate-700">
                          {formatWinRate(m.wins, m.losses)}
                        </span>
                      </div>
                    </div>
                    <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full flex rounded-full overflow-hidden transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      >
                        {winPct > 0 && <div className="bg-blue-600 h-full" style={{ width: `${winPct}%` }} />}
                        {drawPct > 0 && <div className="bg-amber-400 h-full" style={{ width: `${drawPct}%` }} />}
                        {lossPct > 0 && <div className="bg-slate-300 h-full" style={{ width: `${lossPct}%` }} />}
                        {unkPct > 0 && <div className="bg-slate-200 h-full" style={{ width: `${unkPct}%` }} />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">월별 데이터가 없습니다.</p>
          )}
        </div>
      </div>

      {/* 5. Tournament Performance Table */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm md:text-base font-extrabold text-slate-800 flex items-center gap-2">
              <Award className="w-4 h-4 text-primary" />
              <span>{activeYear}년 대회별 성적표</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              대회 행을 클릭하면 ‘대회별 모아보기’에서 해당 대회의 상세 경기를 바로 확인할 수 있습니다.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500">
            총 {analytics.tournamentStats.length}개 대회/구분
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
          <table className="w-full text-left border-collapse text-xs md:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-extrabold uppercase">
                <th className="py-3 px-4">대회명 / 기간</th>
                <th className="py-3 px-3 hidden sm:table-cell">출전 부서</th>
                <th className="py-3 px-3 text-center">경기</th>
                <th className="py-3 px-3 text-center">전적</th>
                <th className="py-3 px-3 text-center">승률</th>
                <th className="py-3 px-3 text-right hidden md:table-cell">득/실점</th>
                <th className="py-3 px-3 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.tournamentStats.map((t) => {
                const diff = t.runsFor - t.runsAgainst;
                const clickable = t.isNamedTournament && typeof onJumpToTournament === 'function';
                return (
                  <tr
                    key={t.name}
                    onClick={() => clickable && onJumpToTournament(t.name)}
                    className={`transition-colors ${clickable ? 'hover:bg-blue-50/50 cursor-pointer group' : ''}`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800 group-hover:text-primary transition-colors">
                        {t.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">{t.dateRange}</div>
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {t.divisions.map((div) => (
                          <span
                            key={div}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getDivisionMeta(div).badge}`}
                          >
                            {div}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-700">{t.total}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span className="font-bold text-blue-600">{t.wins}승</span>{' '}
                      <span className="font-semibold text-slate-500">{t.losses}패</span>
                      {t.draws > 0 && <span className="font-semibold text-amber-600"> {t.draws}무</span>}
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-extrabold text-slate-800">
                      {formatWinRate(t.wins, t.losses)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono hidden md:table-cell whitespace-nowrap">
                      {t.scoredGames > 0 ? (
                        <span>
                          <span className="text-slate-700 font-bold">{t.runsFor}:{t.runsAgainst}</span>{' '}
                          <span className={`text-[11px] font-bold ${diff >= 0 ? 'text-blue-600' : 'text-rose-500'}`}>
                            ({diff > 0 ? `+${diff}` : diff})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-400 group-hover:text-primary">
                      {clickable && <ChevronRight className="w-4 h-4 inline" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Opponent Head-to-Head Analysis */}
      {analytics.opponentStats.length > 0 && (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm md:text-base font-extrabold text-slate-800 flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <span>상대팀별 맞대결 전적 ({analytics.opponentStats.length}팀)</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {activeYear}년 맞붙은 상대팀별 승패 및 득실점 분석입니다.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: '전체' },
                { key: 'multi', label: '2경기 이상' },
                { key: 'strong', label: '우세 상대' },
                { key: 'rival', label: '라이벌·열세' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setOpponentFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    opponentFilter === tab.key
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {displayedOpponents.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {displayedOpponents.map((opp) => {
                const rate = calcWinRate(opp.wins, opp.losses);
                const diff = opp.runsFor - opp.runsAgainst;
                const badgeStyle =
                  opp.wins > opp.losses
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : opp.losses > opp.wins
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200';
                const statusLabel =
                  opp.wins > opp.losses ? '우세' : opp.losses > opp.wins ? '열세' : opp.wins + opp.losses + opp.draws > 0 ? '호각' : '미기록';

                return (
                  <div
                    key={opp.opponent}
                    className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-slate-800 truncate" title={opp.opponent}>
                        vs {opp.opponent}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border shrink-0 ${badgeStyle}`}>
                        {statusLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">
                        <span className="text-slate-500">{opp.total}전</span>{' '}
                        <span className="text-blue-600">{opp.wins}승</span>{' '}
                        <span className="text-slate-600">{opp.losses}패</span>
                        {opp.draws > 0 && <span className="text-amber-600"> {opp.draws}무</span>}
                      </span>
                      <span className="font-mono font-extrabold text-slate-700">
                        {formatWinRate(opp.wins, opp.losses)}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${opp.wins >= opp.losses ? 'bg-blue-600' : 'bg-rose-400'}`}
                        style={{ width: `${rate !== null ? rate : 0}%` }}
                      />
                    </div>

                    {opp.scoredGames > 0 && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                        <span>총 득실 {opp.runsFor}:{opp.runsAgainst}</span>
                        <span className={diff >= 0 ? 'text-blue-600 font-bold' : 'text-rose-500 font-bold'}>
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-slate-200/70">
              선택한 조건에 해당하는 상대팀 전적이 없습니다.
            </div>
          )}
        </div>
      )}

      {/* 7. Season Highlight Matches */}
      {highlightCards.length > 0 && (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm md:text-base font-extrabold text-slate-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>{activeYear} 시즌 주요 경기 하이라이트</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">카드를 클릭하면 해당 경기 상세 및 영상을 바로 볼 수 있습니다.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {highlightCards.map((card) => {
              const v = card.video;
              return (
                <div
                  key={card.key}
                  onClick={() => onSelectVideo && onSelectVideo(v)}
                  className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-primary/40 hover:bg-white transition-all duration-200 cursor-pointer group flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border ${card.badgeStyle}`}>
                        {card.badge}
                      </span>
                      <span className="text-xs font-black font-mono text-slate-800">
                        {card.metric}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="relative w-16 h-10 rounded-lg overflow-hidden shrink-0 bg-slate-200 border border-slate-200">
                        <img
                          src={v.thumbnail_url}
                          alt={v.title}
                          className={`w-full h-full object-cover group-hover:scale-105 transition-transform ${v.is_video_deleted ? 'grayscale-[35%] opacity-85' : ''}`}
                        />
                        <div className="absolute inset-0 bg-black/15 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          {v.is_video_deleted ? (
                            <VideoOff className="w-3.5 h-3.5 text-red-400" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-white fill-current" />
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs md:text-sm font-bold text-slate-800 truncate group-hover:text-primary transition-colors">
                          {getDisplayTitle(v)}
                        </h4>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {formatDate(v.published_at)} · {v.tournament || '일반경기'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 text-[11px]">
                    <span className={`px-2 py-0.5 rounded-md font-bold border ${getDivisionMeta(v.team_division).badge}`}>
                      {v.team_division}
                    </span>
                    <span className="text-slate-400 group-hover:text-primary font-semibold flex items-center gap-0.5">
                      상세 보기 <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
