const titleOrder = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });
export const validAlbumId = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
export const normalizeTrackTitle = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function sortAlbums(albums, order = 'oldest') {
  return [...albums].sort((a, b) => {
    const left = a.releaseDate ?? a.first_release_date;
    const right = b.releaseDate ?? b.first_release_date;
    if (!left || !right) return left ? -1 : right ? 1 : titleOrder.compare(a.title, b.title);
    const date = left.localeCompare(right);
    return (order === 'newest' ? -date : date) || titleOrder.compare(a.artist_name ?? '', b.artist_name ?? '') || titleOrder.compare(a.title, b.title);
  });
}

export function sortTracks(tracks) {
  return [...tracks].sort((a, b) => (Number(a.disc ?? 1) - Number(b.disc ?? 1)) || titleOrder.compare(String(a.number ?? ''), String(b.number ?? '')));
}

export function mergeRegisteredTracks(collected, registered = []) {
  const remaining = new Set(registered);
  const tracks = collected.map(track => {
    const title = normalizeTrackTitle(track.title);
    const match = registered.find(item => normalizeTrackTitle(item.title) === title
      || (item.titleAlias && (item.disc ?? 1) === (track.disc ?? 1)
        && String(item.number) === String(track.number) && normalizeTrackTitle(item.titleAlias) === title));
    if (!match) return { ...track };
    remaining.delete(match);
    return { ...track, videoId: match.videoId, channel: match.channel, alternateVideoId: match.alternateVideoId, alternateChannel: match.alternateChannel, catalogSongId: match.id, mediaSource: match.videoId ? 'registered-official-video' : undefined };
  });
  for (const track of remaining) tracks.push({ ...track, mediaSource: track.videoId ? 'registered-official-video' : undefined });
  const recordings = new Set();
  return sortTracks(tracks).filter(track => {
    // Keep separate disc positions and distinct recordings across editions.
    const key = JSON.stringify([Number(track.disc ?? 1), String(track.number ?? ''),
      track.recording_id || normalizeTrackTitle(track.title)]);
    if (recordings.has(key)) return false;
    recordings.add(key);
    return true;
  });
}
