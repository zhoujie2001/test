/**
 * 增强版QQ音乐服务
 * 支持真实QQ音乐数据抓取 + 本地缓存 + 降级方案
 */

// 代理服务器地址（开发环境）
const PROXY_SERVER = 'http://localhost:3001';
// 备用音频源（当QQ音乐音频不可用时）
const FALLBACK_AUDIO_SOURCES = [
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3'
];

// 本地存储键名
const STORAGE_KEYS = {
    PLAYLIST_CACHE: 'qq_music_playlist_cache',
    SONG_CACHE: 'qq_music_song_cache',
    LAST_UPDATED: 'qq_music_last_updated'
};

/**
 * 获取歌单数据（带缓存）
 * @param {string} playlistId - 歌单ID
 * @param {boolean} forceRefresh - 是否强制刷新缓存
 * @returns {Promise<Object>} 歌单数据
 */
export async function getPlaylistWithCache(playlistId, forceRefresh = false) {
    console.log(`获取歌单数据: ${playlistId}, 强制刷新: ${forceRefresh}`);
    
    // 检查本地缓存
    if (!forceRefresh) {
        const cached = getCachedPlaylist(playlistId);
        if (cached) {
            console.log(`使用缓存数据: ${playlistId}`);
            return cached;
        }
    }
    
    try {
        // 从代理服务器获取数据
        console.log(`从服务器获取歌单数据: ${playlistId}`);
        const response = await fetch(`${PROXY_SERVER}/api/playlist/${playlistId}`);
        
        if (!response.ok) {
            throw new Error(`服务器响应错误: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(`获取歌单数据失败: ${data.error || '未知错误'}`);
        }
        
        // 增强歌曲数据，添加音频URL
        const enhancedSongs = await enhanceSongsWithAudio(data.songs);
        
        const result = {
            ...data,
            songs: enhancedSongs,
            cached: false,
            timestamp: Date.now()
        };
        
        // 缓存数据
        cachePlaylist(playlistId, result);
        
        return result;
        
    } catch (error) {
        console.error(`获取歌单数据失败: ${error.message}`);
        
        // 尝试使用备用方案
        return await getFallbackPlaylistData(playlistId);
    }
}

/**
 * 增强歌曲数据，添加音频URL
 * @param {Array} songs - 歌曲列表
 * @returns {Promise<Array>} 增强后的歌曲列表
 */
async function enhanceSongsWithAudio(songs) {
    console.log(`增强 ${songs.length} 首歌曲数据`);
    
    const enhancedSongs = [];
    
    for (const song of songs) {
        try {
            // 尝试获取QQ音乐音频URL
            let audioUrl = await getSongAudioUrl(song.id);
            
            // 如果获取失败，使用备用音频
            if (!audioUrl || audioUrl.includes('示例音频')) {
                audioUrl = getFallbackAudioUrl(song);
            }
            
            // 确保封面URL有效
            let coverUrl = song.albumCover;
            if (!coverUrl || !isValidUrl(coverUrl)) {
                coverUrl = getFallbackCoverUrl(song);
            }
            
            enhancedSongs.push({
                ...song,
                audioUrl,
                coverUrl,
                hasAudio: !!audioUrl,
                audioSource: audioUrl.includes('soundhelix') ? 'fallback' : 'qqmusic'
            });
            
        } catch (error) {
            console.error(`增强歌曲数据失败 "${song.title}":`, error);
            
            // 使用完全备用的数据
            enhancedSongs.push({
                ...song,
                audioUrl: getFallbackAudioUrl(song),
                coverUrl: getFallbackCoverUrl(song),
                hasAudio: true,
                audioSource: 'fallback'
            });
        }
    }
    
    return enhancedSongs;
}

/**
 * 获取歌曲音频URL
 * @param {string} songId - 歌曲ID
 * @returns {Promise<string>} 音频URL
 */
async function getSongAudioUrl(songId) {
    try {
        // 检查本地缓存
        const cached = getCachedSongAudio(songId);
        if (cached) {
            return cached;
        }
        
        // 从代理服务器获取
        const response = await fetch(`${PROXY_SERVER}/api/song/audio/${songId}`);
        
        if (!response.ok) {
            throw new Error(`获取音频URL失败: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.audioUrl && isValidUrl(data.audioUrl)) {
            // 缓存音频URL
            cacheSongAudio(songId, data.audioUrl);
            return data.audioUrl;
        }
        
        return null;
        
    } catch (error) {
        console.error(`获取歌曲音频URL失败 ${songId}:`, error.message);
        return null;
    }
}

/**
 * 获取备用歌单数据（当QQ音乐API不可用时）
 */
async function getFallbackPlaylistData(playlistId) {
    console.log(`使用备用数据: ${playlistId}`);
    
    // 根据歌单ID返回不同的备用数据
    const fallbackPlaylists = {
        '8670100374': {
            success: true,
            playlist: {
                id: '8670100374',
                name: '光和枯树',
                description: '温暖的光与静谧的树，适合安静思考的时光',
                cover: 'https://picsum.photos/600/600?image=1001',
                creator: '音乐爱好者',
                songCount: 5
            },
            songs: [
                {
                    id: '1',
                    title: '光',
                    artist: '陈粒',
                    album: '如也',
                    duration: 240,
                    albumCover: 'https://picsum.photos/300/300?image=1001',
                    audioUrl: FALLBACK_AUDIO_SOURCES[0],
                    coverUrl: 'https://picsum.photos/300/300?image=1001',
                    hasAudio: true,
                    audioSource: 'fallback'
                },
                {
                    id: '2',
                    title: '枯树',
                    artist: '房东的猫',
                    album: '柔软',
                    duration: 210,
                    albumCover: 'https://picsum.photos/300/300?image=1002',
                    audioUrl: FALLBACK_AUDIO_SOURCES[1],
                    coverUrl: 'https://picsum.photos/300/300?image=1002',
                    hasAudio: true,
                    audioSource: 'fallback'
                }
            ],
            cached: true,
            timestamp: Date.now(),
            source: 'fallback'
        },
        '8667064202': {
            success: true,
            playlist: {
                id: '8667064202',
                name: '雨和屋檐',
                description: '雨声与屋檐的对话，适合雨天聆听的旋律',
                cover: 'https://picsum.photos/600/600?image=1003',
                creator: '雨天音乐家',
                songCount: 5
            },
            songs: [
                {
                    id: '3',
                    title: '雨爱',
                    artist: '杨丞琳',
                    album: 'Rainie & Love...?',
                    duration: 260,
                    albumCover: 'https://picsum.photos/300/300?image=1003',
                    audioUrl: FALLBACK_AUDIO_SOURCES[2],
                    coverUrl: 'https://picsum.photos/300/300?image=1003',
                    hasAudio: true,
                    audioSource: 'fallback'
                },
                {
                    id: '4',
                    title: '屋檐',
                    artist: '周杰伦',
                    album: '七里香',
                    duration: 230,
                    albumCover: 'https://picsum.photos/300/300?image=1004',
                    audioUrl: FALLBACK_AUDIO_SOURCES[3],
                    coverUrl: 'https://picsum.photos/300/300?image=1004',
                    hasAudio: true,
                    audioSource: 'fallback'
                }
            ],
            cached: true,
            timestamp: Date.now(),
            source: 'fallback'
        },
        '8667059995': {
            success: true,
            playlist: {
                id: '8667059995',
                name: '风和草地',
                description: '风与草地的交响，适合户外漫步的节奏',
                cover: 'https://picsum.photos/600/600?image=1005',
                creator: '自然之声',
                songCount: 5
            },
            songs: [
                {
                    id: '5',
                    title: '风',
                    artist: '张杰',
                    album: '爱，不解释',
                    duration: 220,
                    albumCover: 'https://picsum.photos/300/300?image=1005',
                    audioUrl: FALLBACK_AUDIO_SOURCES[4],
                    coverUrl: 'https://picsum.photos/300/300?image=1005',
                    hasAudio: true,
                    audioSource: 'fallback'
                },
                {
                    id: '6',
                    title: '风吹麦浪',
                    artist: '李健',
                    album: '想念你',
                    duration: 250,
                    albumCover: 'https://picsum.photos/300/300?image=1006',
                    audioUrl: FALLBACK_AUDIO_SOURCES[0],
                    coverUrl: 'https://picsum.photos/300/300?image=1006',
                    hasAudio: true,
                    audioSource: 'fallback'
                }
            ],
            cached: true,
            timestamp: Date.now(),
            source: 'fallback'
        }
    };
    
    return fallbackPlaylists[playlistId] || fallbackPlaylists['8670100374'];
}

/**
 * 获取备用音频URL
 */
function getFallbackAudioUrl(song) {
    const hash = simpleHash(song.id + song.title);
    const index = hash % FALLBACK_AUDIO_SOURCES.length;
    return FALLBACK_AUDIO_SOURCES[index];
}

/**
 * 获取备用封面URL
 */
function getFallbackCoverUrl(song) {
    const hash = simpleHash(song.id + song.title + 'cover');
    const imageId = 1000 + (hash % 100);
    return `https://picsum.photos/300/300?image=${imageId}`;
}

/**
 * 简单哈希函数
 */
function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return Math.abs(hash);
}

/**
 * 验证URL是否有效
 */
function isValidUrl(url) {
    try {
        new URL(url);
        return true;
    } catch {
        return false;
    }
}

/**
 * 缓存管理函数
 */
function getCachedPlaylist(playlistId) {
    try {
        const cacheKey = `${STORAGE_KEYS.PLAYLIST_CACHE}_${playlistId}`;
        const cached = localStorage.getItem(cacheKey);
        
        if (cached) {
            const data = JSON.parse(cached);
            // 检查缓存是否过期（24小时）
            if (Date.now() - data.timestamp < 24 * 60 * 60 * 1000) {
                return { ...data, cached: true };
            }
        }
    } catch (error) {
        console.error('读取缓存失败:', error);
    }
    return null;
}

function cachePlaylist(playlistId, data) {
    try {
        const cacheKey = `${STORAGE_KEYS.PLAYLIST_CACHE}_${playlistId}`;
        localStorage.setItem(cacheKey, JSON.stringify(data));
    } catch (error) {
        console.error('缓存数据失败:', error);
    }
}

function getCachedSongAudio(songId) {
    try {
        const cacheKey = `${STORAGE_KEYS.SONG_CACHE}_${songId}`;
        const cached = localStorage.getItem(cacheKey);
        
        if (cached) {
            const data = JSON.parse(cached);
            // 检查缓存是否过期（12小时）
            if (Date.now() - data.timestamp < 12 * 60 * 60 * 1000) {
                return data.audioUrl;
            }
        }
    } catch (error) {
        console.error('读取音频缓存失败:', error);
    }
    return null;
}

function cacheSongAudio(songId, audioUrl) {
    try {
        const cacheKey = `${STORAGE_KEYS.SONG_CACHE}_${songId}`;
        const data = {
            audioUrl,
            timestamp: Date.now()
        };
        localStorage.setItem(cacheKey, JSON.stringify(data));
    } catch (error) {
        console.error('缓存音频URL失败:', error);
    }
}

/**
 * 批量获取多个歌单
 */
export async function getMultiplePlaylists(playlistIds, forceRefresh = false) {
    console.log(`批量获取歌单: ${playlistIds.join(', ')}`);
    
    const results = {};
    const promises = playlistIds.map(async (playlistId) => {
        try {
            const data = await getPlaylistWithCache(playlistId, forceRefresh);
            results[playlistId] = data;
        } catch (error) {
            console.error(`获取歌单 ${playlistId} 失败:`, error);
            results[playlistId] = {
                success: false,
                error: error.message,
                playlistId
            };
        }
    });
    
    await Promise.all(promises);
    return results;
}

/**
 * 搜索歌曲
 */
export async function searchSongs(query, limit = 20) {
    try {
        const response = await fetch(
            `${PROXY_SERVER}/api/search?q=${encodeURIComponent(query)}&limit=${limit}`
        );
        
        if (!response.ok) {
            throw new Error(`搜索失败: ${response.status}`);
        }
        
        return await response.json();
        
    } catch (error) {
        console.error('搜索歌曲失败:', error);
        return {
            success: false,
            error: error.message,
            query,
            songs: []
        };
    }
}

/**
 * 获取服务状态
 */
export function getServiceStatus() {
    return {
        name: '增强版QQ音乐服务',
        version: '1.1.0',
        proxyServer: PROXY_SERVER,
        features: [
            '真实QQ音乐数据抓取',
            '本地缓存机制',
            '智能降级方案',
            '音频URL获取',
            '批量歌单支持'
        ],
        cacheEnabled: typeof localStorage !== 'undefined',
        fallbackAudioSources: FALLBACK_AUDIO_SOURCES.length,
        lastUpdated: new Date().toISOString()
    };
}

/**
 * 清空所有缓存
 */
export function clearAllCache() {
    try {
        // 清除歌单缓存
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key.startsWith(STORAGE_KEYS.PLAYLIST_CACHE) || 
                key.startsWith(STORAGE_KEYS.SONG_CACHE)) {
                localStorage.removeItem(key);
            }
        }
        
        console.log('已清空所有音乐缓存');
        return { success: true, message: '缓存已清空' };
        
    } catch (error) {
        console.error('清空缓存失败:', error);
        return { success: false, error: error.message };
    }
}