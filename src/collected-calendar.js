import { dayIndex, koreanDate, pastOnThisDay } from './archive-calendar.js';

export function collectedCalendarRecords(documents) {
  return documents.flatMap(item => {
    let eventDate;
    if (item.kind === 'music') {
      eventDate = item.date;
      if (dayIndex(eventDate) === null) return [];
    } else if (['video','news'].includes(item.kind)) {
      if (typeof item.date !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/.test(item.date)) return [];
      const date = new Date(item.date);
      if (!Number.isFinite(date.getTime())) return [];
      eventDate = koreanDate(date);
    } else return [];
    let sourceURL;
    try {
      const url = new URL(item.url);
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password) return [];
      sourceURL=url.href;
    } catch { return []; }
    return [{id:item.id,title:item.title,source:item.source,url:sourceURL,event_date:eventDate,
      record:item.record,collected_kind:item.kind,review_status:'pending',
      date_label:item.kind === 'music' ? '자료실 최초 발매일' : item.kind === 'video' ? '영상 게시일(한국 시간)' : '기사 게시일(한국 시간)'}];
  });
}

export function capsuleRecords(existing, collected, reference) {
  if (dayIndex(reference) === null) return [];
  return pastOnThisDay([...existing,...collectedCalendarRecords(collected)],reference);
}
