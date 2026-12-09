import { uniqueEvidence } from './topic-data.js';

export const archiveSections = [
  ['all', '전체'], ['performance', '공연·투어'], ['popup', '팝업·전시'],
  ['content', '공식 영상·콘텐츠'], ['music', '음악'],
];

// Display classification of existing team records; IDs and source data stay intact.
const teamSections = {
  performance: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 62, 66, 68],
  popup: [54, 55, 56, 60, 67, 71, 72],
  music: [1, 2, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 63, 64, 70],
};
const kinds = {
  performance: ['tour', 'concert', 'performance', 'fanmeeting'],
  popup: ['popup', 'exhibition', 'event'],
  content: ['video', 'show', 'content'],
  music: ['album', 'track', 'music', 'credit', 'release'],
};
export function archiveSection(record) {
  if (isAnalysisReport(record)) return null;
  if (record.collection_provider === 'official_youtube_feed'
      && ['performance', 'popup', 'content'].includes(record.activity_section)) return record.activity_section;
  if (['news', 'article', 'press', 'report', 'analysis', 'analysis_report'].includes(record.kind)) return null;
  const teamId = /^BTS-N(\d+)$/.exec(record.id)?.[1];
  if (teamId) {
    for (const [section, numbers] of Object.entries(teamSections)) {
      if (numbers.includes(Number(teamId))) return section;
    }
  }
  return Object.keys(kinds).find(section => kinds[section].includes(record.kind)) ?? null;
}
export function archiveRecords(records, section = 'all', query = '') {
  const needle = query.trim().normalize('NFKC').toLocaleLowerCase();
  return uniqueEvidence(records).filter(record => {
    const group = archiveSection(record);
    return group && (section === 'all' || section === group)
      && [record.id, record.title, record.record, record.source, ...(record.aliases ?? [])]
        .join(' ').normalize('NFKC').toLocaleLowerCase().includes(needle);
  });
}
export const isAnalysisReport = record => ['report', 'analysis', 'analysis_report'].includes(record.kind)
  || ['analysis_report', '분석리포트', '분석 리포트'].includes(record.record_type);

export function pageDestination(page) {
  return page === 'content' ? 'archive' : page === 'press' ? 'reports' : page;
}
