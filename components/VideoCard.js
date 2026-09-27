import React from 'react';
import { Calendar, Trophy, Users, Play, VideoOff, FileText } from 'lucide-react';
import { getDisplayTitle, formatDate, getBulldogsResult } from '@/lib/utils';

export default function VideoCard({ video, onClick }) {
  // Get color styles for team divisions
  const getDivisionBadgeStyle = (division) => {
    switch (division) {
      case '새싹부':
        return 'bg-lime-50 text-lime-700 border-lime-200';
      case '꿈나무부':
      case '꿈나무A':
      case '꿈나무B':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case '유소년부':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case '구구불독스':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  const bulldogsResult = getBulldogsResult(video);
  const hasScores = video.home_score !== undefined && video.home_score !== null && video.away_score !== undefined && video.away_score !== null;
  const hasResult = bulldogsResult.outcome !== 'unknown' || video.win_team || hasScores;

  return (
    <div 
      onClick={() => onClick(video)}
      className="glass-card rounded-2xl overflow-hidden cursor-pointer group flex flex-col h-full"
    >
      {/* Thumbnail Container */}
      <div className="relative aspect-video w-full overflow-hidden bg-gray-900">
        <img 
          src={video.thumbnail_url || '/placeholder-baseball.jpg'} 
          alt={video.title}
          className={`object-cover w-full h-full transform transition-transform duration-500 group-hover:scale-105 ${video.is_video_deleted ? 'grayscale-[35%] opacity-90' : ''}`}
          loading="lazy"
        />
        
        {/* Hover overlay: Play vs Score Inspection */}
        {video.is_video_deleted ? (
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
            <div className="bg-slate-900/95 text-white px-3.5 py-2 rounded-xl shadow-lg transform scale-95 group-hover:scale-100 transition-transform duration-300 flex items-center gap-2 border border-slate-700">
              <FileText className="w-4 h-4 text-primary" />
              <span className="text-xs font-bold">점수 경과 보기</span>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
            <div className="bg-primary/95 text-dark-bg p-3 rounded-full shadow-lg transform scale-90 group-hover:scale-100 transition-transform duration-300">
              <Play className="w-6 h-6 fill-current" />
            </div>
          </div>
        )}

        {/* Deleted Video Tag */}
        {video.is_video_deleted && (
          <div className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-600/90 text-white shadow-md backdrop-blur-xs">
            <VideoOff className="w-3.5 h-3.5" />
            <span>영상 삭제됨</span>
          </div>
        )}

        {/* Source Logo Overlay */}
        <div className={`absolute bottom-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold shadow-md backdrop-blur-md border ${video.is_video_deleted ? 'opacity-60' : ''}`}>
          {video.source === 'youtube' ? (
            <div className="flex items-center gap-1 text-red-500 bg-red-950/70 border-red-500/30 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
              YouTube
            </div>
          ) : (
            <div className="flex items-center gap-1 text-blue-400 bg-blue-950/70 border-blue-500/30 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse"></span>
              SOOP
            </div>
          )}
        </div>

        {/* Team Division tag */}
        <div className="absolute top-3 left-3">
          <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${getDivisionBadgeStyle(video.team_division)}`}>
            {video.team_division}
          </span>
        </div>
      </div>

      {/* Content Container */}
      <div className="p-4 flex flex-col flex-grow justify-between">
        <div className="space-y-2">
          {/* Match Title */}
          <h3 className="text-sm md:text-base font-bold text-gray-100 line-clamp-2 leading-snug group-hover:text-primary transition-colors duration-200">
            {getDisplayTitle(video)}
          </h3>

          {/* Score & Match Result Info */}
          {hasResult && (
            <div className="mt-2">
              {bulldogsResult.outcome === 'win' ? (
                // GUGBULLDOGS WIN: Primary Blue Unified Theme (High legibility on light background)
                <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-200/80 rounded-xl px-2.5 py-1 w-fit shadow-xs">
                  <span className="text-[11px] font-bold text-blue-700 flex items-center gap-1 font-sans">
                    <span className="bg-blue-600 text-white px-1.5 py-0.5 rounded text-[10px] font-black tracking-tight">
                      🏆 승
                    </span>
                    <span className="font-bold">{bulldogsResult.label}</span>
                    {hasScores && (
                      <span className="text-[10px] font-extrabold text-blue-600 font-mono ml-1">
                        {video.away_score} : {video.home_score}
                      </span>
                    )}
                  </span>
                </div>
              ) : bulldogsResult.outcome === 'loss' ? (
                // LOSS: Muted Slate Theme
                <div className="flex items-center gap-1.5 bg-slate-100/80 border border-slate-200 rounded-xl px-2.5 py-1 w-fit">
                  <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 font-sans">
                    <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-bold">
                      패
                    </span>
                    <span>{bulldogsResult.label || '패'}</span>
                    {hasScores && (
                      <span className="text-[10px] font-bold text-slate-500 font-mono ml-1">
                        {video.away_score} : {video.home_score}
                      </span>
                    )}
                  </span>
                </div>
              ) : bulldogsResult.outcome === 'draw' ? (
                // DRAW: Soft Light Slate Theme
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 w-fit">
                  <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 font-sans">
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
                // FALLBACK / GENERAL
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 w-fit">
                  <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1 font-sans">
                    <span>{video.win_team ? `🏆 ${video.win_team}` : '경기 결과'}</span>
                    {hasScores && (
                      <span className="text-[10px] font-bold text-slate-500 font-mono ml-1">
                        {video.away_score} : {video.home_score}
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>
          )}

          {video.is_video_deleted && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-400 bg-red-950/40 border border-red-500/20 px-2.5 py-1 rounded-xl w-fit">
              <VideoOff className="w-3.5 h-3.5 shrink-0" />
              <span>영상 삭제됨 · 점수 경과만 제공</span>
            </div>
          )}
        </div>


        <div className="mt-4 pt-3 border-t border-gray-700 space-y-1.5 text-xs text-gray-400">
          {/* Match Info Badges */}
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-gray-400" />
            <span>{formatDate(video.published_at)}</span>
          </div>

          {video.opponent && (
            <div className="flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-gray-400" />
              <span>상대: <strong className="text-gray-300 font-medium">{video.opponent}</strong></span>
            </div>
          )}

          {video.tournament ? (
            <div className="flex items-center gap-2">
              <Trophy className="w-3.5 h-3.5 text-gray-400" />
              <span className="truncate">대회: <span className="text-gray-300 font-medium">{video.tournament}</span></span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-gray-400">
              <Trophy className="w-3.5 h-3.5 text-gray-400" />
              <span>대회명 없음</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
