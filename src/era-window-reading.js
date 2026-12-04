// Reading material is matched inside one album only, never by a fuzzy song title.
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
export function readingSource(source) {
  if (!nonempty(source?.label) || !nonempty(source?.url)) return null;
  try {
    const url = new URL(source.url);
    return url.protocol === 'https:' ? { label: source.label, url: url.href } : null;
  } catch { return null; }
}
function summaryEntry(entry, scope) {
  const source = readingSource(entry?.source);
  return nonempty(entry?.text) && source ? { ...entry, source, scope } : null;
}
function trackEntry(entries, track) {
  if (!track) return undefined;
  return [track.catalogSongId, track.id, track.recording_id].filter(nonempty)
    .map(id => entries?.[id]).find(Boolean);
}
export function resolveEraReading(data, album, track) {
  const albumId = album?.musicBrainzId ?? album?.id;
  const summary = summaryEntry(trackEntry(data?.track_summaries?.[albumId], track), 'track')
    ?? summaryEntry(data?.album_summaries?.[albumId], 'album');
  const entry = trackEntry(data?.lyrics?.[albumId], track);
  const source = readingSource(entry?.source);
  const lyrics = entry?.display_allowed === true && nonempty(entry?.text) && nonempty(entry?.rights) && source
    ? { text: entry.text, rights: entry.rights, source } : null;
  return { summary, lyrics };
}
