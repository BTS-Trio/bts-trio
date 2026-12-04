// User-supplied scenes are presentation settings, independent of music evidence.
const scenes = [
  ['c7800324-d78e-445b-a042-0556b6f008da', '2 COOL 4 SKOOL', '2 COOL 4 SKOOL.png', '황금빛 도시를 바라보는 어두운 옥상'],
  ['7a3f8a64-30f8-4914-b6eb-11f760c5cc17', 'O!RUL8,2?', 'N.O.png', '붉은 꽃밭 위로 떠오르는 햇살'],
  ['28a34ea0-4198-4f0e-be85-34a130814db6', 'SKOOL LUV AFFAIR', 'SKOOL LUV AFFAIR.png', '푸른 하늘과 햇살이 들어오는 교실'],
  [null, 'SKOOL LUV AFFAIR SPECIAL ADDITION', 'SKOOL LUV AFFAIR SPECIAL ADDITION.png', '벚꽃과 노을이 비치는 학교 농구장'],
  [null, 'DARK&WILD', 'DARK&WILD.png', '붉은 네온과 도시 야경이 보이는 창고'],
  ['9da1f278-4c74-49df-bc1a-f0f68747cfaa', '화양연화 pt.1', '화양연화 pt.1.png', '벚꽃 너머 노을빛 강과 도시'],
  ['8c72972f-e54e-47b0-bcb0-275dbe3ec43a', '화양연화 Young Forever', '화양연화 Young Forever.png', '분홍빛 노을이 물드는 청춘의 옥상'],
  ['ddbf733c-1182-42a2-9bae-059afcbc3b93', 'WINGS', 'WINGS.png', '달빛과 흰 깃털이 머무는 흑백 공간'],
  [null, 'YOU NEVER WALK ALONE', 'YOU NEVER WALK ALONE.png', '노을빛 바다 앞 버스 정류장'],
  ['ee28c781-09a9-419b-9db5-f3ddf8fe8adb', 'LOVE YOURSELF 承 Her', "LOVE YOURSELF 承 'Her'.png", '흰 꽃과 조각상, 라벤더빛 하늘의 온실'],
];

export const albumLandscapes = scenes.map(([releaseGroupId, title, fileName, description], index) => ({
  releaseGroupId, title, fileName, id: `window-landscape-${index}`,
  background: { theme: 'user-scene', image: `/era-window/landscapes/${encodeURIComponent(fileName)}`, description, kind: 'ai-generated' },
}));

const normalize = title => String(title ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function withAlbumLandscapes(albums, includeMissing = false) {
  const used = new Set();
  const result = albums.map(album => {
    const scene = albumLandscapes.find(item => item.releaseGroupId === (album.musicBrainzId ?? album.id))
      ?? (['BTS', '방탄소년단'].includes(album.artist_name) ? albumLandscapes.find(item => normalize(item.title) === normalize(album.title)) : undefined);
    if (!scene) return album;
    used.add(scene);
    return { ...album, background: scene.background, hasCustomBackground: true };
  });
  if (includeMissing) {
    // These entries expose the supplied scenery without inventing archive IDs,
    // release dates, song lists, official covers or playable videos.
    for (const scene of albumLandscapes.filter(item => !used.has(item))) {
      result.push({ id: scene.id, title: scene.title, artist_name: 'BTS', member: 'BTS',
        background: scene.background, hasCustomBackground: true, officialSource: false,
        accent: '#e7c4df', glow: '#947494', palette: [], tracks: [], archiveTrackCount: 0 });
    }
  }
  return result;
}
