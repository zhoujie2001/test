/**
 * 增强版音乐播放器组件
 * 支持真实QQ音乐数据 + 完整播放功能
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import '../styles/MusicPlayer.css';
import { playlists } from '../data/playlistData';
import { getPlaylistWithCache, getMultiplePlaylists, getServiceStatus } from '../services/enhancedQQMusicService';

// 歌单ID映射
const PLAYLIST_IDS = {
  '光和枯树': '8670100374',
  '雨和屋檐': '8667064202', 
  '风和草地': '8667059995'
};

const EnhancedMusicPlayer = () => {
    // 状态管理
    const [playlistData, setPlaylistData] = useState({});
    const [currentSong, setCurrentSong] = useState(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(0.7);
    const [playMode, setPlayMode] = useState('sequential'); // sequential, random, loop
    const [playQueue, setPlayQueue] = useState([]);
    const [currentPlaylist, setCurrentPlaylist] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    
    // Refs
    const audioRef = useRef(null);
    const progressRef = useRef(null);
    const volumeRef = useRef(null);

    // 初始化：加载所有歌单数据
    useEffect(() => {
        const initializePlayer = async () => {
            console.log('初始化增强版音乐播放器...');
            setIsLoading(true);
            setError(null);
            
            try {
                // 获取服务状态
                const serviceStatus = getServiceStatus();
                console.log('音乐服务状态:', serviceStatus);
                
                // 批量获取所有歌单数据
                const playlistIds = Object.values(PLAYLIST_IDS);
                console.log('获取歌单数据:', playlistIds);
                
                const results = await getMultiplePlaylists(playlistIds);
                
                // 处理结果
                const processedData = {};
                for (const [playlistId, data] of Object.entries(results)) {
                    if (data.success) {
                        processedData[playlistId] = data;
                    } else {
                        console.error(`歌单 ${playlistId} 加载失败:`, data.error);
                    }
                }
                
                setPlaylistData(processedData);
                console.log('歌单数据加载完成:', Object.keys(processedData).length, '个歌单');
                
                // 初始化播放队列（第一个歌单的所有歌曲）
                if (processedData[playlistIds[0]]?.songs?.length > 0) {
                    const firstPlaylist = processedData[playlistIds[0]];
                    setPlayQueue(firstPlaylist.songs);
                    setCurrentPlaylist(playlistIds[0]);
                    setCurrentSong(firstPlaylist.songs[0]);
                }
                
            } catch (error) {
                console.error('初始化播放器失败:', error);
                setError(`初始化失败: ${error.message}`);
            } finally {
                setIsLoading(false);
            }
        };
        
        initializePlayer();
    }, []);

    // 音频事件处理
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;

        const handleTimeUpdate = () => {
            setCurrentTime(audio.currentTime);
            setDuration(audio.duration || 0);
        };

        const handleLoadedData = () => {
            setDuration(audio.duration || 0);
        };

        const handleEnded = () => {
            playNext();
        };

        const handleError = (e) => {
            console.error('音频播放错误:', e);
            setError('音频播放失败，请检查网络或尝试其他歌曲');
        };

        audio.addEventListener('timeupdate', handleTimeUpdate);
        audio.addEventListener('loadeddata', handleLoadedData);
        audio.addEventListener('ended', handleEnded);
        audio.addEventListener('error', handleError);

        return () => {
            audio.removeEventListener('timeupdate', handleTimeUpdate);
            audio.removeEventListener('loadeddata', handleLoadedData);
            audio.removeEventListener('ended', handleEnded);
            audio.removeEventListener('error', handleError);
        };
    }, []);

    // 播放控制函数
    const playSong = useCallback((song) => {
        if (!song?.audioUrl) {
            setError('歌曲音频不可用');
            return;
        }

        const audio = audioRef.current;
        if (!audio) return;

        // 如果正在播放同一首歌，切换播放状态
        if (currentSong?.id === song.id && currentSong?.audioUrl === song.audioUrl) {
            if (isPlaying) {
                audio.pause();
                setIsPlaying(false);
            } else {
                audio.play().catch(e => {
                    console.error('播放失败:', e);
                    setError('播放失败，请检查音频文件');
                });
                setIsPlaying(true);
            }
            return;
        }

        // 播放新歌曲
        setCurrentSong(song);
        audio.src = song.audioUrl;
        audio.volume = volume;
        
        audio.play().then(() => {
            setIsPlaying(true);
            setError(null);
        }).catch(e => {
            console.error('播放失败:', e);
            setError('播放失败，请检查音频文件或网络连接');
            setIsPlaying(false);
        });
    }, [currentSong, isPlaying, volume]);

    const pauseSong = useCallback(() => {
        const audio = audioRef.current;
        if (audio) {
            audio.pause();
            setIsPlaying(false);
        }
    }, []);

    const playNext = useCallback(() => {
        if (playQueue.length === 0) return;

        const currentIndex = playQueue.findIndex(song => 
            song.id === currentSong?.id && song.audioUrl === currentSong?.audioUrl
        );

        let nextIndex;
        switch (playMode) {
            case 'random':
                nextIndex = Math.floor(Math.random() * playQueue.length);
                break;
            case 'loop':
                nextIndex = currentIndex;
                break;
            case 'sequential':
            default:
                nextIndex = currentIndex >= playQueue.length - 1 ? 0 : currentIndex + 1;
                break;
        }

        if (nextIndex >= 0 && nextIndex < playQueue.length) {
            playSong(playQueue[nextIndex]);
        }
    }, [playQueue, currentSong, playMode, playSong]);

    const playPrev = useCallback(() => {
        if (playQueue.length === 0) return;

        const currentIndex = playQueue.findIndex(song => 
            song.id === currentSong?.id && song.audioUrl === currentSong?.audioUrl
        );

        let prevIndex = currentIndex <= 0 ? playQueue.length - 1 : currentIndex - 1;
        
        if (prevIndex >= 0 && prevIndex < playQueue.length) {
            playSong(playQueue[prevIndex]);
        }
    }, [playQueue, currentSong, playSong]);

    // 进度条控制
    const handleProgressClick = (e) => {
        if (!progressRef.current || !audioRef.current) return;
        
        const rect = progressRef.current.getBoundingClientRect();
        const percent = (e.clientX - rect.left) / rect.width;
        const newTime = percent * duration;
        
        audioRef.current.currentTime = newTime;
        setCurrentTime(newTime);
    };

    // 音量控制
    const handleVolumeChange = (e) => {
        const newVolume = parseFloat(e.target.value);
        setVolume(newVolume);
        if (audioRef.current) {
            audioRef.current.volume = newVolume;
        }
    };

    // 播放模式切换
    const togglePlayMode = () => {
        const modes = ['sequential', 'random', 'loop'];
        const currentIndex = modes.indexOf(playMode);
        const nextIndex = (currentIndex + 1) % modes.length;
        setPlayMode(modes[nextIndex]);
    };

    // 选择歌单
    const selectPlaylist = async (playlistId) => {
        try {
            setIsLoading(true);
            const data = await getPlaylistWithCache(playlistId, false);
            
            if (data.success) {
                setPlayQueue(data.songs);
                setCurrentPlaylist(playlistId);
                setCurrentSong(data.songs[0]);
                setError(null);
            } else {
                setError(`加载歌单失败: ${data.error}`);
            }
        } catch (error) {
            console.error('选择歌单失败:', error);
            setError(`选择歌单失败: ${error.message}`);
        } finally {
            setIsLoading(false);
        }
    };

    // 格式化时间
    const formatTime = (seconds) => {
        if (!seconds || isNaN(seconds)) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    // 获取播放模式图标
    const getPlayModeIcon = () => {
        switch (playMode) {
            case 'sequential': return '▶️';
            case 'random': return '🔀';
            case 'loop': return '🔁';
            default: return '▶️';
        }
    };

    // 渲染加载状态
    if (isLoading) {
        return (
            <div className="music-player loading">
                <div className="loading-spinner"></div>
                <p>加载音乐数据中...</p>
            </div>
        );
    }

    // 渲染错误状态
    if (error && Object.keys(playlistData).length === 0) {
        return (
            <div className="music-player error">
                <p>❌ {error}</p>
                <button onClick={() => window.location.reload()}>重试</button>
            </div>
        );
    }

    return (
        <div className="enhanced-music-player">
            {/* 隐藏的音频元素 */}
            <audio ref={audioRef} preload="auto" />
            
            {/* 歌单选择器 */}
            <div className="playlist-selector">
                <h3>选择歌单</h3>
                <div className="playlist-buttons">
                    {Object.entries(PLAYLIST_IDS).map(([name, id]) => (
                        <button
                            key={id}
                            className={`playlist-btn ${currentPlaylist === id ? 'active' : ''}`}
                            onClick={() => selectPlaylist(id)}
                            disabled={isLoading}
                        >
                            {name}
                            {playlistData[id]?.playlist?.songCount && 
                                ` (${playlistData[id].playlist.songCount}首)`
                            }
                        </button>
                    ))}
                </div>
            </div>

            {/* 当前播放信息 */}
            {currentSong && (
                <div className="now-playing">
                    <div className="song-info">
                        <img 
                            src={currentSong.coverUrl || currentSong.albumCover} 
                            alt={currentSong.title}
                            className="song-cover"
                            onError={(e) => {
                                e.target.src = 'https://picsum.photos/100/100?image=1000';
                            }}
                        />
                        <div className="song-details">
                            <h4 className="song-title">{currentSong.title}</h4>
                            <p className="song-artist">{currentSong.artist}</p>
                            <p className="song-album">{currentSong.album}</p>
                        </div>
                    </div>
                    
                    {/* 播放控制 */}
                    <div className="player-controls">
                        <button 
                            className="control-btn"
                            onClick={togglePlayMode}
                            title={`播放模式: ${playMode === 'sequential' ? '顺序' : playMode === 'random' ? '随机' : '循环'}`}
                        >
                            {getPlayModeIcon()}
                        </button>
                        
                        <button 
                            className="control-btn prev-btn"
                            onClick={playPrev}
                            disabled={playQueue.length === 0}
                        >
                            ⏮️
                        </button>
                        
                        <button 
                            className="control-btn play-btn"
                            onClick={() => currentSong ? playSong(currentSong) : null}
                            disabled={!currentSong}
                        >
                            {isPlaying ? '⏸️' : '▶️'}
                        </button>
                        
                        <button 
                            className="control-btn next-btn"
                            onClick={playNext}
                            disabled={playQueue.length === 0}
                        >
                            ⏭️
                        </button>
                        
                        <div className="volume-control">
                            <span>🔊</span>
                            <input
                                ref={volumeRef}
                                type="range"
                                min="0"
                                max="1"
                                step="0.01"
                                value={volume}
                                onChange={handleVolumeChange}
                                className="volume-slider"
                            />
                            <span className="volume-percent">{Math.round(volume * 100)}%</span>
                        </div>
                    </div>
                    
                    {/* 进度条 */}
                    <div className="progress-container">
                        <span className="time-current">{formatTime(currentTime)}</span>
                        <div 
                            ref={progressRef}
                            className="progress-bar"
                            onClick={handleProgressClick}
                        >
                            <div 
                                className="progress-fill"
                                style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                            ></div>
                            <div 
                                className="progress-thumb"
                                style={{ left: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                            ></div>
                        </div>
                        <span className="time-total">{formatTime(duration)}</span>
                    </div>
                </div>
            )}

            {/* 播放队列 */}
            {playQueue.length > 0 && (
                <div className="play-queue">
                    <h4>播放队列 ({playQueue.length}首)</h4>
                    <div className="queue-list">
                        {playQueue.slice(0, 10).map((song, index) => (
                            <div 
                                key={`${song.id}-${index}`}
                                className={`queue-item ${currentSong?.id === song.id ? 'active' : ''}`}
                                onClick={() => playSong(song)}
                            >
                                <span className="queue-index">{index + 1}</span>
                                <img 
                                    src={song.coverUrl || song.albumCover} 
                                    alt={song.title}
                                    className="queue-cover"
                                    onError={(e) => {
                                        e.target.src = 'https://picsum.photos/40/40?image=1000';
                                    }}
                                />
                                <div className="queue-info">
                                    <span className="queue-title">{song.title}</span>
                                    <span className="queue-artist">{song.artist}</span>
                                </div>
                                <span className="queue-duration">{formatTime(song.duration)}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 错误显示 */}
            {error && (
                <div className="error-message">
                    <p>⚠️ {error}</p>
                    <button onClick={() => setError(null)}>关闭</button>
                </div>
            )}

            {/* 服务状态 */}
            <div className="service-status">
                <small>
                    数据源: {currentSong?.audioSource === 'qqmusic' ? 'QQ音乐' : '备用音频'} | 
                    模式: {playMode === 'sequential' ? '顺序' : playMode === 'random' ? '随机' : '循环'} | 
                    音量: {Math.round(volume * 100)}%
                </small>
            </div>
        </div>
    );
};

export default EnhancedMusicPlayer;