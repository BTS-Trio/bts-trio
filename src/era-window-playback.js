// Player availability is established by YouTube events, never by a saved video ID.
export function defaultListeningTrack(tracks = [], preferredId) {
  return tracks.find(track => preferredId && track.videoId && (track.id === preferredId || track.catalogSongId === preferredId))
    ?? tracks.find(track => track.videoId) ?? tracks[0];
}

export function playbackError(code) {
  const reason = {
    2: '영상 주소가 올바르지 않습니다',
    5: '브라우저에서 영상을 재생하지 못했습니다',
    100: '영상이 삭제되었거나 비공개 상태입니다',
    101: 'YouTube가 외부 사이트 재생을 제한한 영상입니다',
    150: 'YouTube가 외부 사이트 재생을 제한한 영상입니다',
    153: 'YouTube가 사이트 정보를 확인하지 못했습니다',
  }[code] ?? 'YouTube 플레이어 오류가 발생했습니다';
  return `${reason} (${code}) · 다시 연결하거나 공식 영상에서 확인해 주세요.`;
}
