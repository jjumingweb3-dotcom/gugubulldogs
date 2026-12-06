import { NextResponse } from 'next/server';
import { addVideos } from '@/lib/db';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

// Helper to fetch Open Graph image from a URL
async function fetchOgImage(url) {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      next: { revalidate: 0 }
    });
    if (!response.ok) return null;
    const html = await response.text();
    
    // Check og:image meta tag
    const ogImageMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i) || 
                         html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
    if (ogImageMatch) {
      return ogImageMatch[1].trim();
    }
    
    // Check twitter:image meta tag
    const twitterImageMatch = html.match(/<meta[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i) ||
                              html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']twitter:image["']/i);
    if (twitterImageMatch) {
      return twitterImageMatch[1].trim();
    }
    
    return null;
  } catch (e) {
    console.error('Failed to fetch og:image from', url, e);
    return null;
  }
}

// Helper to extract video ID from YouTube or SOOP URL
function extractVideoId(source, url) {
  if (!url) return '';
  const trimmedUrl = url.trim();
  
  if (source === 'youtube') {
    // Standard: https://www.youtube.com/watch?v=VIDEO_ID
    let match = trimmedUrl.match(/[?&]v=([^&#]+)/);
    if (match) return match[1];
    
    // Short: https://youtu.be/VIDEO_ID
    match = trimmedUrl.match(/youtu\.be\/([^?&#]+)/);
    if (match) return match[1];
    
    // Embed: https://www.youtube.com/embed/VIDEO_ID
    match = trimmedUrl.match(/embed\/([^?&#]+)/);
    if (match) return match[1];
    
    return trimmedUrl; // fallback
  } else {
    // SOOP: https://vod.sooplive.com/player/1234567 (or sooplive.co.kr)
    // or: https://play.sooplive.com/bj_id/1234567
    const match = trimmedUrl.match(/\/(\d+)(?:[/?#]|$)/);
    if (match) return match[1];
    
    return trimmedUrl; // fallback
  }
}

export async function POST(request) {
  try {
    const payload = await request.json();
    const { 
      password, 
      source, 
      url, 
      title, 
      published_at, 
      team_division, 
      tournament, 
      opponent,
      home_team,
      away_team,
      home_score,
      away_score,
      win_team,
      is_video_deleted
    } = payload;

    const adminPassword = process.env.ADMIN_PASSWORD || '1234';

    if (password !== adminPassword) {
      return NextResponse.json(
        { success: false, error: '올바르지 않은 비밀번호입니다.' },
        { status: 401 }
      );
    }

    if (!url || !title) {
      return NextResponse.json(
        { success: false, error: '영상 주소와 제목은 필수 입력 항목입니다.' },
        { status: 400 }
      );
    }

    const sourceVideoId = extractVideoId(source, url);
    if (!sourceVideoId) {
      return NextResponse.json(
        { success: false, error: '올바른 영상 주소 형식을 입력해 주세요.' },
        { status: 400 }
      );
    }

    const finalVideoUrl = source === 'youtube'
      ? `https://www.youtube.com/watch?v=${sourceVideoId}`
      : `https://vod.sooplive.com/player/${sourceVideoId}`;

    let thumbnailUrl = '';
    if (source === 'youtube') {
      thumbnailUrl = `https://i.ytimg.com/vi/${sourceVideoId}/hqdefault.jpg`;
    } else {
      const scrapedThumb = await fetchOgImage(finalVideoUrl);
      thumbnailUrl = scrapedThumb || 'https://images.unsplash.com/photo-1530541930197-ff16ac917b0e?w=800';
      if (thumbnailUrl.startsWith('//')) {
        thumbnailUrl = `https:${thumbnailUrl}`;
      }
    }

    const newVideo = {
      source,
      source_video_id: sourceVideoId,
      title: title.trim(),
      thumbnail_url: thumbnailUrl,
      published_at: published_at ? new Date(published_at).toISOString() : new Date().toISOString(),
      url: finalVideoUrl,
      team_division: team_division || '미분류',
      tournament: tournament?.trim() || '',
      opponent: opponent?.trim() || '',
      home_team: home_team?.trim() || '',
      away_team: away_team?.trim() || '',
      home_score: home_score !== '' && home_score !== null && home_score !== undefined ? Number(home_score) : null,
      away_score: away_score !== '' && away_score !== null && away_score !== undefined ? Number(away_score) : null,
      win_team: win_team?.trim() || '',
      parsed_status: team_division === '미분류' ? 'pending' : 'success',
      is_video_deleted: Boolean(is_video_deleted)
    };

    const addedCount = await addVideos([newVideo]);

    if (addedCount > 0) {
      try {
        revalidatePath('/');
        revalidatePath('/admin');
      } catch (e) {
        console.warn('Failed to revalidate paths:', e);
      }
      return NextResponse.json({ 
        success: true, 
        message: '새로운 영상이 성공적으로 수기 등록되었습니다.' 
      });
    } else {
      return NextResponse.json(
        { success: false, error: '이미 등록된 영상이거나 저장에 실패했습니다.' },
        { status: 409 }
      );
    }
  } catch (e) {
    console.error('Error adding video manually:', e);
    return NextResponse.json(
      { success: false, error: '영상 등록 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
