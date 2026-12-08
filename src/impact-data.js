import { topicEvidence } from './topic-data.js';

export const impactGroups = [
  { id: 'international', title: '국제 활동 및 외교', label: '국제 활동', icon: '◎', note: '국제기관 협업·공식 발표·연설' },
  { id: 'social', title: '사회적 영향력', label: '사회적 영향', icon: '♡', note: '사회공헌·캠페인·팬덤 참여' },
  { id: 'culture', title: '문화·한국어 확산', label: '문화적 영향', icon: '▤', note: '한국문화 관심·한국어 학습 조사' },
  { id: 'economic', title: '경제·관광 파급효과', label: '경제·관광', icon: '↗', note: '경제·관광 연구와 통계 분석' },
];
export const sourceTypes = [
  ['official', '공식 발표'], ['survey', '기관 조사'], ['research', '연구 보고서'],
];
export function impactGroup(item) {
  if (impactGroups.some(group => group.id === item.impact_area)) return item.impact_area;
  const text = [item.title, item.category, item.record].join(' ').toLowerCase();
  if (/경제|관광|economic|tourism/.test(text)) return 'economic';
  if (/한국어|한국문화|문화|korean language|cultur/.test(text)) return 'culture';
  if (/기부|사회공헌|모금|캠페인|love myself|donation|campaign/.test(text)) return 'social';
  if (/국제|외교|연설|유엔|unicef|united nations|\bun\b/.test(text)) return 'international';
  return 'other';
}
// Only explicitly registered impact evidence is eligible; keywords classify it, not add new claims.
export function impactRecords(records) {
  return topicEvidence(records, 'impact').map(item => ({ ...item, area: impactGroup(item) }))
    .sort((a, b) => String(b.event_date || '').localeCompare(String(a.event_date || '')) || a.id.localeCompare(b.id));
}
export const impactYear = item => String(item.reference_year || item.event_date || '').match(/^\d{4}/)?.[0] || '';
