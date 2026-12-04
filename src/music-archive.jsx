import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { buildWindowCatalog } from './era-window-data.js';

const MusicArchiveContext = createContext(null);
export const useMusicArchive = () => useContext(MusicArchiveContext);

export function MusicArchiveProvider({ children }) {
  const [archive, setArchive] = useState({ status: 'loading', data: null });
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    const timer = setTimeout(() => controller.abort(), 15000);
    async function load() {
      for (const url of ['/api/music', '/data/bts_music.json']) {
        try {
          const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) throw Error('music_archive_unavailable');
          const data = await response.json();
          if (!Array.isArray(data.albums)) throw Error('invalid_music_archive');
          if (!disposed) setArchive({ status: 'ready', data });
          return;
        } catch {
          if (controller.signal.aborted) break;
        }
      }
      if (!disposed) setArchive({ status: 'error', data: null });
    }
    load().finally(() => clearTimeout(timer));
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, []);
  const albums = useMemo(() => buildWindowCatalog(archive.data), [archive.data]);
  const value = useMemo(() => ({ ...archive, albums }), [archive, albums]);
  return <MusicArchiveContext.Provider value={value}>{children}</MusicArchiveContext.Provider>;
}

export function AlbumArtwork({ album, className = '', size = 72, loading }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [album.cover]);
  return failed || !album.cover
    ? <span className={`album-artwork-placeholder ${className}`} role="img" aria-label={`${album.title} 표지 연결 없음`} style={{ width: size, height: size }}>♫</span>
    : <img className={className} src={album.cover} alt={`${album.title} ${album.officialSource ? '공식' : '자료실'} 표지`}
      width={size} height={size} loading={loading} referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}
