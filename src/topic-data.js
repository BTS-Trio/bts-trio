// One classification rule for previews, search filters and the topic pages.
const topicKinds = {
  music: ['album', 'track', 'music', 'credit', 'release'],
  achievements: ['grammy', 'award', 'chart', 'achievement'],
  members: ['member', 'profile'],
  content: ['popup', 'tour', 'video', 'show', 'content'],
  impact: ['impact'],
  timeline: [],
  press: ['news', 'article', 'press'],
};

export function hasTopicEvidence(topic) {
  return Object.hasOwn(topicKinds, topic);
}

export function recordTopics(item) {
  const explicit = Array.isArray(item.topic_ids) ? item.topic_ids : [];
  return Object.keys(topicKinds).filter(topic => explicit.includes(topic)
    || topicKinds[topic].includes(item.kind) || (topic === 'timeline' && Boolean(item.event_date)));
}

export function uniqueEvidence(records) {
  return [...new Map(records.filter(item => item?.id && !item.is_demo).map(item => [item.id, item])).values()];
}

export function topicEvidence(records, topic) {
  return uniqueEvidence(records).filter(item => recordTopics(item).includes(topic));
}

export function recentEvidence(records) {
  return [...records].sort((left, right) => (right.verified_on ?? '').localeCompare(left.verified_on ?? '')
    || (right.event_date ?? '').localeCompare(left.event_date ?? '') || left.id.localeCompare(right.id));
}

const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase();
const aliases = [
  ['버터', 'butter'], ['다이너마이트', 'dynamite'], ['그래미', 'grammy'],
  ['가오슝', 'kaohsiung'], ['베를린', 'berlin'], ['밀라노', 'milan', 'milano'],
  ['투어', 'tour'], ['팝업', 'popup', 'pop-up'],
];
const kindTerms = {
  grammy: '그래미 grammy 주요 성과 수상 후보',
  popup: '팝업 popup pop-up 행사 일정',
  tour: '투어 tour 공연 콘서트 concert 일정',
};
const ignoredTerms = new Set(['bts', 'bts의', '방탄', '방탄소년단', '방탄소년단의', '알려줘', '알려주세요',
  '보여줘', '보여주세요', '찾아줘', '관련', '자료', '기록', '기록은', '기록이', '공식', '정보', '정보는',
  '언제', '뭐야', '무엇', '어떤', '있나요', '있어', '궁금해', '해주세요', '대해', '대한', '좀', '다음', '예정', '앞으로']);

function containsTerm(text, term) {
  if (!/[a-z0-9]/i.test(term)) return text.includes(term);
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}(?![a-z0-9])`, 'u').test(text);
}

export function searchEvidence(records, question) {
  const unique = uniqueEvidence(records);
  const query = normalize(question).trim();
  if (!query || /^(?:bts|방탄소년단|전체)(?:\s*자료)?[?？.! ]*$/.test(query)) return recentEvidence(unique);
  const terms = (query.match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? [])
    .filter(term => !ignoredTerms.has(term));
  if (!terms.length) return [];
  const futureOnly = /다음|예정|앞으로/.test(query);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  return recentEvidence(unique.filter(item => {
    if (futureOnly && (!item.event_date || item.event_date < today)) return false;
    let text = normalize([item.id, item.title, item.category, item.record, item.source,
      item.event_date, ...(item.aliases ?? []), kindTerms[item.kind] ?? ''].join(' '));
    for (const group of aliases) {
      if (group.some(alias => containsTerm(text, alias))) text += ' ' + group.join(' ');
    }
    return terms.every(term => {
      if (containsTerm(text, term)) return true;
      const stem = term.replace(/(?:했나요|하나요|인가요|인가|나요|은|는|을|를|의)$/u, '');
      return stem.length >= 2 && stem !== term && containsTerm(text, stem);
    });
  }));
}
