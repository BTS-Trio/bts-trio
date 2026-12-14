/* News titles enter human review without importing article bodies. */
(() => {
  const section = document.createElement('section');
  section.className = 'card';
  section.innerHTML = `<h2>자동 수집 기사로 검토 시작하기</h2>
    <p>저장된 기사 제목·매체·게시일을 고릅니다. 기사 본문을 읽거나 사실 확인을 끝낸 결과가 아닙니다.</p>
    <button id="loadSavedNews" type="button">저장 기사 목록 불러오기</button>
    <label for="savedNews">검토할 기사<select id="savedNews" disabled></select></label>
    <button id="createNewsDraft" type="button" disabled>선택 기사로 검토용 초안 만들기</button>
    <p id="newsState" role="status"></p>`;
  $('searchForm').closest('section').before(section);
  const checklist = document.createElement('div');
  checklist.innerHTML = '<h3>내보내기 전 확인</h3><div id="draftChecklist" role="status">아직 초안이 없습니다.</div><button type="button" id="refreshDraftReview">검토 상태 다시 확인</button>';
  $('draftText').closest('section').append(checklist);
  const labels = {pending:'검토 전',approved:'승인',rejected:'반려',correction_requested:'수정 요청',stale_review:'자료 변경으로 재검토 필요'};
  const oldMakeDraft = makeDraft;
  makeDraft = async record => { await oldMakeDraft(record); await refreshPacket(); };

  async function refreshPacket() {
    $('export').disabled = true;
    if (!draft) return;
    try {
      const packet = await api('drafts/' + encodeURIComponent(draft.id) + '/review');
      draft = packet.draft; draftHash = packet.entity_hash;
      $('draftText').textContent = draft.text;
      if ($('editTitle')) { $('editTitle').value = draft.title; $('editText').value = draft.text; $('saveCorrection').disabled = false; }
      const box = $('draftChecklist');
      box.replaceChildren();
      const summary = document.createElement('p');
      summary.textContent = '초안 검토: ' + (labels[packet.review.decision] || '확인 필요');
      box.append(summary);
      for (const source of packet.sources) {
        recordHashes[source.record.id] = source.entity_hash;
        const row = document.createElement('div');
        row.className = 'record';
        const info = document.createElement('p');
        info.textContent = source.record.title + ' / 원문 검토: ' + (labels[source.review.decision] || '확인 필요')
          + (source.matches_draft ? '' : ' / 초안 생성 후 자료가 바뀌었습니다.');
        const link = document.createElement('a');
        const url = new URL(source.record.url);
        if (!['http:', 'https:'].includes(url.protocol)) throw Error('원문 주소를 확인해 주세요.');
        link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = '등록 원문 열기';
        row.append(info, link, button('이 원문을 검토 대상으로 선택', async () => select(source.record)));
        box.append(row);
      }
      for (const message of packet.blockers) {
        const line = document.createElement('p'); line.textContent = message; box.append(line);
      }
      const notice = document.createElement('p'); notice.className = 'small'; notice.textContent = packet.notice; box.append(notice);
      $('draftInfo').textContent = '초안 번호: ' + draft.id + ' / 정해진 문장 틀 / 사람의 원문 확인과 초안 승인은 별도입니다.';
      $('export').disabled = !packet.ready_to_export;
    } catch (error) {
      $('draftChecklist').textContent = '검토 상태를 확인하지 못했습니다. 내보내기를 보류합니다. ' + error.message;
      throw error;
    }
  }
  $('loadSavedNews').onclick = async () => {
    $('loadSavedNews').disabled = true;
    $('createNewsDraft').disabled = true;
    $('savedNews').disabled = true;
    $('savedNews').replaceChildren();
    try {
      const data = await api('news');
      for (const row of data.records) {
        const option = document.createElement('option'); option.value = row.id;
        option.textContent = row.title + ' / ' + row.source; $('savedNews').append(option);
      }
      $('savedNews').disabled = $('createNewsDraft').disabled = data.records.length === 0;
      $('newsState').textContent = '저장 기사 ' + data.records.length + '건. 수집한 시점의 목록이며, 원문 검토는 아직 하지 않았습니다.';
    } catch (error) { $('newsState').textContent = '기사 목록을 불러오지 못했습니다. ' + error.message; }
    finally { $('loadSavedNews').disabled = false; }
  };
  $('createNewsDraft').onclick = async () => {
    if (!$('savedNews').value) return;
    $('createNewsDraft').disabled = true;
    $('export').disabled = true;
    try {
      const packet = await api('news/' + encodeURIComponent($('savedNews').value) + '/draft', {});
      draft = packet.draft;
      $('draftText').textContent = draft.text;
      $('selectDraft').disabled = $('downloadDraft').disabled = false;
      select(packet.sources[0].record);
      await refreshPacket(); await refresh();
      $('newsState').textContent = '검토용 초안을 만들었습니다. 아래 원문 검토와 초안 검토를 각각 진행하세요.';
    } catch (error) { $('newsState').textContent = '초안을 만들지 못했습니다. ' + error.message; }
    finally { $('createNewsDraft').disabled = false; }
  };
  $('reviewForm').onsubmit = async event => {
    event.preventDefault();
    try {
      const result = await api('reviews', {entity_type:$('reviewType').value,entity_id:$('reviewId').value,
        decision:$('decision').value,reviewer:$('reviewer').value,note:$('note').value,
        source_url:$('sourceUrl').value,source_quote:$('sourceQuote').value,
        expected_hash:$('reviewType').value==='draft'?draftHash:recordHashes[$('reviewId').value]});
      $('reviewState').textContent = '검토 기록 저장: ' + labels[result.decision] + ' / ' + result.at;
      await refreshPacket(); await refresh();
    } catch (error) { $('reviewState').textContent = '검토 저장 또는 상태 확인 실패: ' + error.message; }
  };
  const edit = document.createElement('form');
  edit.id = 'draftEdit';
  edit.innerHTML = `<h3>기사 문장 정정</h3>
    <p class="small">정정하면 기존 초안 승인이 해제됩니다. 원문과 문장을 다시 확인하고 승인하세요.</p>
    <label>기사 제목<input id="editTitle" maxlength="300" required></label>
    <label>기사 본문<textarea id="editText" maxlength="20000" required></textarea></label>
    <label>정정한 사람<input id="editEditor" maxlength="80" required></label>
    <label>정정 이유<textarea id="editReason" maxlength="2000" required></textarea></label>
    <button id="saveCorrection" disabled>정정본 저장 · 재검토 필요</button><p id="editState" role="status"></p>`;
  $('draftText').closest('section').append(edit);
  edit.onsubmit = async event => {
    event.preventDefault();
    if (!draft) return;
    $('saveCorrection').disabled = true; $('export').disabled = true;
    try {
      const packet = await api('drafts/' + encodeURIComponent(draft.id) + '/edit', {
        title:$('editTitle').value,text:$('editText').value,editor:$('editEditor').value,
        note:$('editReason').value,expected_hash:draftHash});
      draft = packet.draft;
      await refreshPacket();
      $('editState').textContent = '정정본을 저장했습니다. 이전 승인은 유효하지 않으며 다시 검토해야 합니다.';
    } catch (error) {
      $('editState').textContent = '정정 실패: ' + error.message;
      $('saveCorrection').disabled = false;
    }
  };
  $('refreshDraftReview').onclick = () => refreshPacket().catch(error => state(error.message, true));

  const auditKinds = {
    record_imported: '자료 등록', record_updated: '자료 갱신',
    import_completed: '자료 가져오기 완료', missing_summary_detection: '보완 항목 확인',
    claim_compared: '자료와 주장 비교', draft_created: '기사 초안 생성',
    draft_corrected: '기사 문장 정정', approved_draft_exported: '승인 기사 내보내기',
    approved_article_sources_imported: '검수 완료 근거 연결'
  };
  const auditDecisions = {approved:'승인', rejected:'반려', correction_requested:'수정 요청'};
  const auditDate = new Intl.DateTimeFormat('ko-KR', {
    timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
  });
  const auditString = value => typeof value === 'string' ? value : '';
  function auditBody(value) {
    try {
      const body = typeof value === 'string' ? JSON.parse(value) : value;
      return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
    } catch { return null; }
  }
  function auditTime(value) {
    if (typeof value !== 'string' || !value.trim()) return '시간 미기록';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '시간 확인 필요' : auditDate.format(date);
  }
  function auditCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
    return cell;
  }
  function renderAudit(events) {
    const box = $('auditText');
    box.replaceChildren();
    if (!events.length) return;
    const table = document.createElement('table');
    table.className = 'audit-table';
    const caption = document.createElement('caption');
    caption.textContent = '최근 변경과 검토 기록 · 한국 시간';
    table.append(caption);
    const head = document.createElement('thead');
    const header = document.createElement('tr');
    for (const title of ['일시', '작업', '대상', '처리자', '내용']) {
      const cell = document.createElement('th');
      cell.scope = 'col'; cell.textContent = title; header.append(cell);
    }
    head.append(header); table.append(head);
    const list = document.createElement('tbody');
    const systemEvents = new Set(['record_imported','record_updated','import_completed',
      'missing_summary_detection','approved_article_sources_imported']);
    for (const value of events) {
      const entry = value && typeof value === 'object' ? value : {};
      const body = auditBody(entry.body);
      const data = body || {};
      const kind = auditString(entry.event);
      const row = document.createElement('tr');
      const time = auditCell(row, auditTime(entry.created_at || data.at));
      time.className = 'audit-time';
      let action = auditKinds[kind] || '기타 작업';
      if (kind === 'human_review_submitted') {
        const target = data.entity_type === 'draft' ? '초안' : data.entity_type === 'record' ? '원문' : '대상';
        action = target + ' ' + (auditDecisions[data.decision] || '검토 기록');
      }
      const actionCell = auditCell(row, '');
      const tag = document.createElement('span');
      tag.className = 'audit-tag';
      if (kind === 'human_review_submitted' && Object.hasOwn(auditDecisions, data.decision)) {
        tag.classList.add('audit-' + data.decision);
      }
      tag.textContent = action; actionCell.append(tag);
      const target = auditString(data.title) || auditString(data.entity_id)
        || auditString(data.record_id) || auditString(data.id) || auditString(data.article_id);
      auditCell(row, target || (kind === 'import_completed' ? '팀 자료' :
        kind === 'missing_summary_detection' ? '저장 자료' : '—'));
      const actor = auditString(data.reviewer) || auditString(data.editor);
      auditCell(row, actor || (systemEvents.has(kind) && body ? '시스템' : '미기록'));
      const note = auditString(data.note);
      let summary = body ? '—' : '상세 기록을 읽을 수 없습니다.';
      if (kind === 'import_completed' && body) {
        const count = key => Number.isInteger(data[key]) && data[key] >= 0 ? data[key] : '미기록';
        summary = '신규 ' + count('inserted') + '건 · 갱신 ' + count('updated') + '건 · 동일 ' + count('unchanged') + '건';
      } else if (kind === 'missing_summary_detection' && Number.isInteger(data.count)) {
        summary = '추가 확인할 항목 ' + data.count + '건';
      } else if (kind === 'claim_compared') {
        summary = ({match:'저장 자료와 일치', mismatch:'저장 자료와 불일치',
          insufficient:'근거 부족 · 판단 보류'})[data.verdict] || '비교 기록';
      } else if (Number.isInteger(data.revision)) {
        summary = '자료 변경 ' + data.revision + '번째 버전';
      } else if (Array.isArray(data.evidence_ids)) {
        summary = '연결 근거 ' + data.evidence_ids.filter(id => typeof id === 'string').join(', ');
      } else if (Array.isArray(data.source_ids)) {
        summary = '연결 근거 ' + data.source_ids.filter(id => typeof id === 'string').join(', ');
      }
      const detail = auditCell(row, note ? '' : summary);
      if (note) {
        const disclosure = document.createElement('details');
        const label = document.createElement('summary');
        label.textContent = kind === 'draft_corrected' ? '정정 이유 보기' : '판단 이유 보기';
        const text = document.createElement('p');
        text.textContent = note;
        disclosure.append(label, text); detail.append(disclosure);
      }
      list.append(row);
    }
    table.append(list); box.append(table);
  }
  $('audit').onclick = async () => {
    const control = $('audit');
    if (control.disabled) return;
    control.disabled = true;
    $('auditState').textContent = '작업 기록을 불러오는 중입니다…';
    try {
      const data = await api('audit');
      if (!Array.isArray(data.events)) throw new Error('기록 응답 형식을 확인해 주세요.');
      renderAudit(data.events);
      $('auditState').textContent = data.events.length ?
        '최근 작업 기록 ' + data.events.length + '건입니다. 시간은 한국 시간으로 표시합니다.' :
        '아직 저장된 작업 기록이 없습니다.';
    } catch (error) {
      $('auditState').textContent = '작업 기록을 불러오지 못했습니다. ' + error.message;
    } finally { control.disabled = false; }
  };

})();
