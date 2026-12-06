'use client';

import React, { useState, useMemo } from 'react';
import { 
  Trophy, 
  Calendar, 
  Users, 
  Play, 
  Award, 
  ChevronRight, 
  Search, 
  Check, 
  ShieldAlert, 
  X,
  VideoOff 
} from 'lucide-react';
import { formatDate, getBulldogsResult, getDisplayTitle, getKstComponents } from '@/lib/utils';

export default function TournamentSummaryView({
  videos = [],
  tournaments = [],
  selectedTournament = '',
  onSelectTournament,
  onSelectVideo
}) {
  // Client state for year/month filter tabs, active year context, and search query
  const [selectedYear, setSelectedYear] = useState(null); // null = auto-pick latest year
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedTournamentYear, setSelectedTournamentYear] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // 1. Calculate detailed metadata for every tournament, separated by year
  // (Supports both single-year tournaments and multi-year recurring tournaments like 친선경기)
  const tournamentDetails = useMemo(() => {
    const entries = [];

    tournaments.forEach((tName) => {
      const tVideos = videos.filter((v) => v.tournament === tName);

      if (tVideos.length === 0) {
        // If no videos yet, try to infer year from tournament name (e.g. "2027년 ...")
        const nameYearMatch = String(tName).match(/(20\d{2})/);
        const inferredYear = nameYearMatch ? nameYearMatch[1] : 'unscheduled';

        entries.push({
          entryKey: `${inferredYear}::${tName}`,
          name: tName,
          matchCount: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          latestTimestamp: 0,
          latestDateStr: '',
          earliestDateStr: '',
          yearKey: inferredYear,
          yearLabel: inferredYear === 'unscheduled' ? '일정 미등록' : `${inferredYear}년`,
          monthKey: 'unscheduled',
          monthLabel: '일정 미등록',
          yearMonthKey: inferredYear === 'unscheduled' ? 'unscheduled' : `${inferredYear}-unscheduled`,
          yearMonthLabel: inferredYear === 'unscheduled' ? '일정 미등록' : `${inferredYear}년 일정 미등록`,
          dateRangeLabel: '경기 일정 없음'
        });
        return;
      }

      // Group this tournament's videos by KST year
      const videosByYear = new Map();
      tVideos.forEach((v) => {
        const { year } = getKstComponents(v.published_at);
        const yKey = year || 'unscheduled';
        if (!videosByYear.has(yKey)) {
          videosByYear.set(yKey, []);
        }
        videosByYear.get(yKey).push(v);
      });

      videosByYear.forEach((yVideos, yKey) => {
        const matchCount = yVideos.length;
        let wins = 0;
        let losses = 0;
        let draws = 0;
        let latestTimestamp = 0;
        let earliestTimestamp = Infinity;
        let latestDateStr = '';
        let earliestDateStr = '';

        yVideos.forEach((v) => {
          const res = getBulldogsResult(v);
          if (res.outcome === 'win') wins++;
          else if (res.outcome === 'loss') losses++;
          else if (res.outcome === 'draw') draws++;

          if (v.published_at) {
            const dt = new Date(v.published_at).getTime();
            if (!isNaN(dt)) {
              if (dt > latestTimestamp) {
                latestTimestamp = dt;
                latestDateStr = v.published_at;
              }
              if (dt < earliestTimestamp) {
                earliestTimestamp = dt;
                earliestDateStr = v.published_at;
              }
            }
          }
        });

        let monthKey = 'unscheduled';
        let monthLabel = '일정 미등록';
        let yearMonthKey = yKey === 'unscheduled' ? 'unscheduled' : `${yKey}-unscheduled`;
        let yearMonthLabel = yKey === 'unscheduled' ? '일정 미등록' : `${yKey}년 일정 미등록`;
        let dateRangeLabel = '경기 일정 없음';

        if (matchCount > 0 && latestTimestamp > 0) {
          const { year, month } = getKstComponents(latestDateStr);
          if (year && month) {
            monthKey = month;
            monthLabel = `${Number(month)}월`;
            yearMonthKey = `${year}-${month}`;
            yearMonthLabel = `${Number(year)}년 ${Number(month)}월`;
          }

          const startFmt = formatDate(earliestDateStr);
          const endFmt = formatDate(latestDateStr);
          dateRangeLabel = startFmt === endFmt ? startFmt : `${startFmt} ~ ${endFmt}`;
        }

        entries.push({
          entryKey: `${yKey}::${tName}`,
          name: tName,
          matchCount,
          wins,
          losses,
          draws,
          latestTimestamp,
          latestDateStr,
          earliestDateStr,
          yearKey: yKey,
          yearLabel: yKey === 'unscheduled' ? '일정 미등록' : `${yKey}년`,
          monthKey,
          monthLabel,
          yearMonthKey,
          yearMonthLabel,
          dateRangeLabel
        });
      });
    });

    // Sort newest first globally
    entries.sort((a, b) => {
      if (a.yearKey !== b.yearKey) {
        if (a.yearKey === 'unscheduled') return 1;
        if (b.yearKey === 'unscheduled') return -1;
        return b.yearKey.localeCompare(a.yearKey);
      }
      if (a.matchCount > 0 && b.matchCount > 0) {
        return b.latestTimestamp - a.latestTimestamp;
      }
      if (a.matchCount > 0) return -1;
      if (b.matchCount > 0) return 1;
      return a.name.localeCompare(b.name, 'ko');
    });

    return entries;
  }, [tournaments, videos]);

  // 2. Build available year summaries (sorted newest year first, unscheduled last)
  const yearSummaries = useMemo(() => {
    const map = new Map();
    tournamentDetails.forEach((item) => {
      if (!map.has(item.yearKey)) {
        map.set(item.yearKey, {
          key: item.yearKey,
          label: item.yearLabel,
          tournamentCount: 0,
          totalMatches: 0,
          totalWins: 0,
          totalLosses: 0,
          totalDraws: 0
        });
      }
      const grp = map.get(item.yearKey);
      grp.tournamentCount += 1;
      grp.totalMatches += item.matchCount;
      grp.totalWins += item.wins;
      grp.totalLosses += item.losses;
      grp.totalDraws += item.draws;
    });

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (a.key === 'unscheduled') return 1;
      if (b.key === 'unscheduled') return -1;
      return b.key.localeCompare(a.key);
    });
    return list;
  }, [tournamentDetails]);

  // Resolve effective selected year (default to latest calendar year, or 'all' if none)
  const latestDatedYear = useMemo(() => {
    const dated = yearSummaries.find((y) => y.key !== 'unscheduled');
    return dated ? dated.key : 'all';
  }, [yearSummaries]);

  const effectiveSelectedYear = useMemo(() => {
    if (selectedYear !== null) {
      if (selectedYear === 'all' || yearSummaries.some((y) => y.key === selectedYear)) {
        return selectedYear;
      }
    }
    if (selectedTournament) {
      const matched = tournamentDetails.find((t) => t.name === selectedTournament);
      if (matched) return matched.yearKey;
    }
    return latestDatedYear;
  }, [selectedYear, yearSummaries, selectedTournament, tournamentDetails, latestDatedYear]);

  // When searching, search across all years so users never miss past-year tournaments
  const isSearching = searchQuery.trim().length > 0;

  // Filter tournament entries by search query and active year tab
  const filteredEntries = useMemo(() => {
    return tournamentDetails.filter((item) => {
      if (isSearching) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = item.name.toLowerCase().includes(q);
        const matchYear = item.yearLabel.toLowerCase().includes(q);
        const matchMonth = item.yearMonthLabel.toLowerCase().includes(q);
        const matchDate = item.dateRangeLabel.toLowerCase().includes(q);
        return matchName || matchYear || matchMonth || matchDate;
      }
      if (effectiveSelectedYear !== 'all' && item.yearKey !== effectiveSelectedYear) {
        return false;
      }
      return true;
    });
  }, [tournamentDetails, isSearching, searchQuery, effectiveSelectedYear]);

  // 3. Build month groups within the currently filtered entries (for Month Filter Tabs)
  const monthGroups = useMemo(() => {
    const groupsMap = new Map();

    filteredEntries.forEach((item) => {
      if (!groupsMap.has(item.yearMonthKey)) {
        groupsMap.set(item.yearMonthKey, {
          key: item.yearMonthKey,
          yearKey: item.yearKey,
          label: item.yearMonthLabel,
          shortLabel: item.monthLabel,
          tournaments: [],
          latestTimestamp: 0,
          totalMatches: 0
        });
      }

      const grp = groupsMap.get(item.yearMonthKey);
      grp.tournaments.push(item);
      grp.totalMatches += item.matchCount;
      if (item.latestTimestamp > grp.latestTimestamp) {
        grp.latestTimestamp = item.latestTimestamp;
      }
    });

    const groups = Array.from(groupsMap.values());
    groups.sort((a, b) => {
      if (a.yearKey !== b.yearKey) {
        if (a.yearKey === 'unscheduled') return 1;
        if (b.yearKey === 'unscheduled') return -1;
        return b.yearKey.localeCompare(a.yearKey);
      }
      if (a.key.endsWith('unscheduled')) return 1;
      if (b.key.endsWith('unscheduled')) return -1;
      return b.key.localeCompare(a.key);
    });

    return groups;
  }, [filteredEntries]);

  // Reset month tab implicitly if selectedMonth isn't in current monthGroups
  const effectiveSelectedMonth = useMemo(() => {
    if (selectedMonth === 'all') return 'all';
    return monthGroups.some((g) => g.key === selectedMonth) ? selectedMonth : 'all';
  }, [selectedMonth, monthGroups]);

  // 4. Build Year -> Month nested sections for display
  const displayedYearGroups = useMemo(() => {
    const visibleMonths = effectiveSelectedMonth === 'all'
      ? monthGroups
      : monthGroups.filter((g) => g.key === effectiveSelectedMonth);

    const yearMap = new Map();
    visibleMonths.forEach((mGrp) => {
      const yKey = mGrp.yearKey;
      if (!yearMap.has(yKey)) {
        yearMap.set(yKey, {
          key: yKey,
          label: yKey === 'unscheduled' ? '일정 미등록' : `${yKey}년`,
          months: [],
          tournamentCount: 0,
          totalMatches: 0,
          totalWins: 0,
          totalLosses: 0,
          totalDraws: 0
        });
      }
      const yGrp = yearMap.get(yKey);
      yGrp.months.push(mGrp);
      yGrp.tournamentCount += mGrp.tournaments.length;
      mGrp.tournaments.forEach((t) => {
        yGrp.totalMatches += t.matchCount;
        yGrp.totalWins += t.wins;
        yGrp.totalLosses += t.losses;
        yGrp.totalDraws += t.draws;
      });
    });

    const list = Array.from(yearMap.values());
    list.sort((a, b) => {
      if (a.key === 'unscheduled') return 1;
      if (b.key === 'unscheduled') return -1;
      return b.key.localeCompare(a.key);
    });
    return list;
  }, [monthGroups, effectiveSelectedMonth]);

  // Identify active tournament & its year context
  const activeTournamentEntry = useMemo(() => {
    if (selectedTournament) {
      // 1. Prefer exact match with explicitly clicked year or active year tab
      const targetYear = selectedTournamentYear || (effectiveSelectedYear !== 'all' ? effectiveSelectedYear : null);
      if (targetYear) {
        const exact = tournamentDetails.find((t) => t.name === selectedTournament && t.yearKey === targetYear);
        if (exact) return exact;
      }
      // 2. Fallback to newest entry matching the tournament name
      const anyMatch = tournamentDetails.find((t) => t.name === selectedTournament);
      if (anyMatch) return anyMatch;
    }

    // Default to first tournament with matches in current year filter, or overall
    const pool = filteredEntries.length > 0 ? filteredEntries : tournamentDetails;
    return pool.find((t) => t.matchCount > 0) || pool[0] || null;
  }, [selectedTournament, selectedTournamentYear, effectiveSelectedYear, tournamentDetails, filteredEntries]);

  const activeTournament = activeTournamentEntry?.name || '';
  const activeTournamentDetail = activeTournamentEntry;

  // Handle switching year tab cleanly
  const handleSelectYear = (yearKey) => {
    setSelectedYear(yearKey);
    setSelectedMonth('all');
    if (yearKey !== 'all') {
      const candidates = tournamentDetails.filter((t) => t.yearKey === yearKey);
      const currentStillVisible = candidates.find((t) => t.name === activeTournament);
      if (currentStillVisible) {
        setSelectedTournamentYear(yearKey);
      } else {
        const nextTournament = candidates.find((t) => t.matchCount > 0) || candidates[0];
        if (nextTournament) {
          setSelectedTournamentYear(nextTournament.yearKey);
          onSelectTournament(nextTournament.name);
        }
      }
    }
  };

  const handleSelectTournamentChip = (entry) => {
    setSelectedTournamentYear(entry.yearKey);
    onSelectTournament(entry.name);
  };

  // Filter videos for active tournament (scoped to year when a specific year entry is active)
  const tournamentVideos = useMemo(() => {
    if (!activeTournament || activeTournament === '전체') {
      return videos;
    }
    const matchingNameVideos = videos.filter((v) => v.tournament === activeTournament);
    if (!activeTournamentDetail || activeTournamentDetail.yearKey === 'unscheduled') {
      return matchingNameVideos;
    }
    return matchingNameVideos.filter((v) => {
      const { year } = getKstComponents(v.published_at);
      return year === activeTournamentDetail.yearKey;
    });
  }, [videos, activeTournament, activeTournamentDetail]);

  // Group videos by sub-team division (새싹부, 꿈나무A, 꿈나무B, 꿈나무부, 유소년부, 구구불독스 등)
  const subTeamGroups = useMemo(() => {
    const groups = {};

    // Standard order of sub-teams
    const standardDivisions = ['새싹부', '꿈나무A', '꿈나무B', '꿈나무부', '유소년부', '구구불독스'];
    standardDivisions.forEach(div => {
      groups[div] = [];
    });

    tournamentVideos.forEach(v => {
      const div = v.team_division || '기타';
      if (!groups[div]) {
        groups[div] = [];
      }
      groups[div].push(v);
    });

    // Remove empty groups and format into array
    return Object.entries(groups)
      .filter(([_, list]) => list.length > 0)
      .map(([division, list]) => {
        let wins = 0;
        let losses = 0;
        let draws = 0;

        list.forEach(v => {
          const res = getBulldogsResult(v);
          if (res.outcome === 'win') wins++;
          else if (res.outcome === 'loss') losses++;
          else if (res.outcome === 'draw') draws++;
        });

        return {
          division,
          videos: list,
          wins,
          losses,
          draws,
          total: list.length
        };
      });
  }, [tournamentVideos]);

  const getDivisionIcon = (division) => {
    if (division.includes('새싹')) return '🌱';
    if (division.includes('꿈나무')) return '🌳';
    if (division.includes('유소년')) return '⚡';
    return '🐾';
  };

  const getDivisionBadgeStyle = (division) => {
    if (division.includes('새싹')) return 'bg-lime-50 text-lime-700 border-lime-200';
    if (division.includes('꿈나무')) return 'bg-amber-50 text-amber-700 border-amber-200';
    if (division.includes('유소년')) return 'bg-blue-50 text-blue-700 border-blue-200';
    return 'bg-purple-50 text-purple-700 border-purple-200';
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Tournament Selection Header (Compact Month-Grouped List) */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 space-y-4 shadow-xs">
        {/* Header Title & Quick Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-primary shrink-0">
              <Trophy className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
                대회별 세부팀 결과 모아보기
              </h2>
              <p className="text-xs text-slate-500">
                원하시는 대회를 선택하시면 각 세부팀(새싹부, 꿈나무부, 유소년부 등)의 경기 결과를 확인하실 수 있습니다.
              </p>
            </div>
          </div>

          {/* Quick Search Input */}
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="대회명 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-primary focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Year Filter Tabs Bar */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-slate-600" />
              <span>연도별 보기</span>
            </span>
            <span className="text-[11px] text-slate-400 font-medium">
              {isSearching
                ? `전체 연도 검색 결과 ${filteredEntries.length}개`
                : effectiveSelectedYear === 'all'
                  ? `전체 ${tournamentDetails.length}개 대회`
                  : `${effectiveSelectedYear === 'unscheduled' ? '일정 미등록' : `${effectiveSelectedYear}년`} · ${filteredEntries.length}개 대회`}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {/* 'All Years' button */}
            <button
              onClick={() => handleSelectYear('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                !isSearching && effectiveSelectedYear === 'all'
                  ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                  : 'bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              <span>전체 연도</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-semibold ${
                !isSearching && effectiveSelectedYear === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                {tournamentDetails.length}
              </span>
            </button>

            {/* Individual year tabs */}
            {yearSummaries.map((yr) => {
              const isYearSelected = !isSearching && effectiveSelectedYear === yr.key;
              return (
                <button
                  key={yr.key}
                  onClick={() => handleSelectYear(yr.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                    isYearSelected
                      ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                      : 'bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  <span>{yr.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-semibold ${
                    isYearSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {yr.tournamentCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Month Filter Tabs Bar (Scoped to selected year) */}
        {monthGroups.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {!isSearching && effectiveSelectedYear !== 'all' && effectiveSelectedYear !== 'unscheduled'
                    ? `${effectiveSelectedYear}년 월별 바로보기`
                    : '월별 바로보기'}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {/* 'All Months' button */}
              <button
                onClick={() => setSelectedMonth('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 cursor-pointer ${
                  effectiveSelectedMonth === 'all'
                    ? 'bg-primary text-white border-primary shadow-xs'
                    : 'bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                전체 월
              </button>

              {/* Individual month tabs */}
              {monthGroups.map((grp) => {
                const isTabSelected = effectiveSelectedMonth === grp.key;
                const tabText = (!isSearching && effectiveSelectedYear !== 'all') ? grp.shortLabel : grp.label;
                return (
                  <button
                    key={grp.key}
                    onClick={() => setSelectedMonth(grp.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 cursor-pointer flex items-center gap-1 ${
                      isTabSelected
                        ? 'bg-primary text-white border-primary shadow-xs'
                        : 'bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    <span>{tabText}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-semibold ${
                      isTabSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {grp.tournaments.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Year Sections with Month Subsections & Compact Chip List */}
        <div className="space-y-4 pt-1">
          {displayedYearGroups.length > 0 ? (
            displayedYearGroups.map((yGrp) => (
              <div
                key={yGrp.key}
                className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3.5"
              >
                {/* Year Section Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                      yGrp.key === 'unscheduled'
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-slate-800 text-white'
                    }`}>
                      {yGrp.label}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {yGrp.tournamentCount}개 대회
                    </span>
                    {yGrp.totalMatches > 0 && (
                      <span className="text-[11px] text-slate-400 font-medium">
                        · 총 {yGrp.totalMatches}경기
                      </span>
                    )}
                  </div>

                  {yGrp.totalMatches > 0 && (
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="text-blue-600">{yGrp.totalWins}승</span>
                      <span className="text-slate-500">{yGrp.totalLosses}패</span>
                      {yGrp.totalDraws > 0 && <span className="text-slate-400">{yGrp.totalDraws}무</span>}
                    </div>
                  )}
                </div>

                {/* Month Subsections inside this Year */}
                <div className="space-y-3">
                  {yGrp.months.map((mGrp) => (
                    <div key={mGrp.key} className="space-y-2">
                      {/* Month Label Header */}
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        <span>{mGrp.shortLabel}</span>
                        <span className="text-[11px] text-slate-400 font-normal">
                          ({mGrp.tournaments.length}개 대회)
                        </span>
                      </div>

                      {/* Compact Chips List */}
                      <div className="flex flex-wrap gap-2">
                        {mGrp.tournaments.map((t) => {
                          const isSelected = activeTournamentDetail?.entryKey === t.entryKey;
                          return (
                            <button
                              key={t.entryKey}
                              onClick={() => handleSelectTournamentChip(t)}
                              className={`px-3.5 py-2 rounded-xl text-xs md:text-sm font-bold border transition-all duration-200 cursor-pointer ${
                                isSelected
                                  ? 'bg-primary text-white border-primary shadow-xs'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                              }`}
                            >
                              {t.name} ({t.matchCount})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="py-6 text-center space-y-1 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <ShieldAlert className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-600 font-semibold">검색 조건에 맞는 대회가 없습니다.</p>
            </div>
          )}
        </div>
      </div>

      {/* Active Tournament Container */}
      {activeTournament && (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 md:p-6 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {activeTournamentDetail && activeTournamentDetail.yearKey !== 'unscheduled' && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs font-extrabold">
                    {activeTournamentDetail.yearLabel}
                  </span>
                )}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                  <Award className="w-3.5 h-3.5" />
                  <span>선택된 대회</span>
                </div>
              </div>
              <h3 className="text-lg md:text-2xl font-extrabold text-slate-800 tracking-tight">
                {activeTournament}
              </h3>
            </div>

            {activeTournamentDetail && activeTournamentDetail.matchCount > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-mono text-slate-600">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{activeTournamentDetail.dateRangeLabel}</span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700">
                  총 {activeTournamentDetail.matchCount}경기
                </div>
              </div>
            )}
          </div>

          {/* Sub-Team Group Cards */}
          {subTeamGroups.length > 0 ? (
            <div className="space-y-5">
              {subTeamGroups.map((group) => (
                <div 
                  key={group.division}
                  className="bg-slate-50/70 border border-slate-200 rounded-2xl overflow-hidden space-y-0"
                >
                  {/* Sub-Team Header Banner */}
                  <div className="bg-slate-100/90 px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base">{getDivisionIcon(group.division)}</span>
                      <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${getDivisionBadgeStyle(group.division)}`}>
                        {group.division}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">
                        ({group.total}경기)
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="text-blue-600">{group.wins}승</span>
                      <span className="text-slate-500">{group.losses}패</span>
                      {group.draws > 0 && <span className="text-slate-400">{group.draws}무</span>}
                    </div>
                  </div>

                  {/* Matches List for this Sub-Team */}
                  <div className="divide-y divide-slate-200/60 bg-white">
                    {group.videos.map((video) => {
                      const res = getBulldogsResult(video);
                      const hasScores = video.home_score !== undefined && video.home_score !== null && video.away_score !== undefined && video.away_score !== null;

                      return (
                        <div
                          key={video.id}
                          onClick={() => onSelectVideo(video)}
                          className="p-4 hover:bg-slate-50 transition-colors duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                        >
                          {/* Match Main Info */}
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            {/* Thumbnail preview */}
                            <div className="relative w-16 h-10 rounded-lg overflow-hidden shrink-0 bg-slate-200 border border-slate-200">
                              <img 
                                src={video.thumbnail_url} 
                                alt={video.title}
                                className={`w-full h-full object-cover group-hover:scale-105 transition-transform ${video.is_video_deleted ? 'grayscale-[35%] opacity-85' : ''}`} 
                              />
                              <div className="absolute inset-0 bg-black/10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                {video.is_video_deleted ? (
                                  <VideoOff className="w-3.5 h-3.5 text-red-500" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 text-white fill-current" />
                                )}
                              </div>
                            </div>

                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 text-xs text-slate-400">
                                <span className="flex items-center gap-1 font-mono">
                                  <Calendar className="w-3 h-3 text-slate-400" />
                                  {formatDate(video.published_at)}
                                </span>
                                {video.opponent && (
                                  <span className="flex items-center gap-1">
                                    <Users className="w-3 h-3 text-slate-400" />
                                    <span>vs <strong className="text-slate-700 font-semibold">{video.opponent}</strong></span>
                                  </span>
                                )}
                                {video.is_video_deleted && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 shrink-0 flex items-center gap-0.5">
                                    <VideoOff className="w-2.5 h-2.5" />
                                    영상 삭제
                                  </span>
                                )}
                              </div>
                              <h5 className="text-xs md:text-sm font-bold text-slate-800 truncate group-hover:text-primary transition-colors">
                                {getDisplayTitle(video)}
                              </h5>
                            </div>
                          </div>

                          {/* Outcome Badge (Unified Color Palette for Light Background) */}
                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                            {res.outcome === 'win' ? (
                              <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-200 rounded-xl px-2.5 py-1">
                                <span className="text-xs font-bold text-blue-700 flex items-center gap-1">
                                  <span className="bg-blue-600 text-white px-1.5 py-0.5 rounded text-[10px] font-black">
                                    🏆 승
                                  </span>
                                  <span>{res.label}</span>
                                  {hasScores && (
                                    <span className="text-[10px] font-extrabold text-blue-600 font-mono ml-1">
                                      {video.away_score} : {video.home_score}
                                    </span>
                                  )}
                                </span>
                              </div>
                            ) : res.outcome === 'loss' ? (
                              <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1">
                                <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                                  <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    패
                                  </span>
                                  <span>{res.label || '패'}</span>
                                  {hasScores && (
                                    <span className="text-[10px] font-bold text-slate-500 font-mono ml-1">
                                      {video.away_score} : {video.home_score}
                                    </span>
                                  )}
                                </span>
                              </div>
                            ) : res.outcome === 'draw' ? (
                              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                                  <span className="bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    무
                                  </span>
                                  <span>무승부</span>
                                  {hasScores && (
                                    <span className="text-[10px] font-bold text-slate-500 font-mono ml-1">
                                      {video.away_score} : {video.home_score}
                                    </span>
                                  )}
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                                <span className="text-xs font-semibold text-slate-500">
                                  {video.win_team ? `🏆 ${video.win_team}` : '결과 미기록'}
                                </span>
                              </div>
                            )}

                            <div className="text-slate-400 group-hover:text-primary transition-colors">
                              <ChevronRight className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center space-y-2 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-600 font-semibold">이 대회에 등록된 세부팀 경기 결과가 없습니다.</p>
              <p className="text-xs text-slate-400">상단의 다른 대회를 선택해 보세요.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
