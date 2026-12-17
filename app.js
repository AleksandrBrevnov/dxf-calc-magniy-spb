(function () {
  'use strict';

  const engine = window.DxfEngine;
  if (!engine) {
    throw new Error('DxfEngine не загружен.');
  }

  const state = {
    entries: [],
    selectedId: null,
    material: 'steel',
    thicknessMm: 2.0,
    customRateModified: false,
  };

  const els = {
    dropZone: document.getElementById('dropZone'),
    fileInput: document.getElementById('fileInput'),
    demoLinks: document.getElementById('demoLinks'),
    specTableBody: document.getElementById('specTableBody'),
    clearFilesBtn: document.getElementById('clearFilesBtn'),
    materialSelect: document.getElementById('materialSelect'),
    thicknessSelect: document.getElementById('thicknessSelect'),
    customRateInput: document.getElementById('customRateInput'),
    piercePriceInput: document.getElementById('piercePriceInput'),
    minOrderInput: document.getElementById('minOrderInput'),
    engineerFeeCheck: document.getElementById('engineerFeeCheck'),
    rateTag: document.getElementById('rateTag'),
    kpiCutM: document.getElementById('kpiCutM'),
    kpiPierces: document.getElementById('kpiPierces'),
    kpiMassKg: document.getElementById('kpiMassKg'),
    kpiTotalRub: document.getElementById('kpiTotalRub'),
    quoteNotice: document.getElementById('quoteNotice'),
    waSendBtn: document.getElementById('waSendBtn'),
    mailSendBtn: document.getElementById('mailSendBtn'),
    copyQuoteBtn: document.getElementById('copyQuoteBtn'),
    downloadCsvBtn: document.getElementById('downloadCsvBtn'),
    previewTitle: document.getElementById('previewTitle'),
    previewDims: document.getElementById('previewDims'),
    highlightIssuesToggle: document.getElementById('highlightIssuesToggle'),
    dxfSvg: document.getElementById('dxfSvg'),
    auditStatusText: document.getElementById('auditStatusText'),
    auditOpen: document.getElementById('auditOpen'),
    auditDup: document.getElementById('auditDup'),
    auditHole5: document.getElementById('auditHole5'),
    auditAnnot: document.getElementById('auditAnnot'),
    auditSheet: document.getElementById('auditSheet'),
    auditSmallThick: document.getElementById('auditSmallThick'),
    auditSummary: document.getElementById('auditSummary'),
  };

  function formatRub(val) {
    return `${Math.round(val).toLocaleString('ru-RU')} ₽`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function populateMaterials() {
    els.materialSelect.innerHTML = '';
    for (const mat of Object.values(engine.PRICE_MATRIX)) {
      const opt = document.createElement('option');
      opt.value = mat.id;
      opt.textContent = mat.name;
      els.materialSelect.appendChild(opt);
    }
    els.materialSelect.value = state.material;
    populateThicknesses();
  }

  function populateThicknesses() {
    const mat = engine.PRICE_MATRIX[state.material];
    const keys = Object.keys(mat.rates).sort((a, b) => parseFloat(a) - parseFloat(b));
    els.thicknessSelect.innerHTML = '';
    for (const k of keys) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = `${k} мм (${mat.rates[k]} ₽/м)`;
      els.thicknessSelect.appendChild(opt);
    }
    const desired = Number(state.thicknessMm).toFixed(1);
    if (mat.rates[desired] != null) {
      els.thicknessSelect.value = desired;
    } else {
      state.thicknessMm = parseFloat(keys[0]);
      els.thicknessSelect.value = keys[0];
    }
    if (!state.customRateModified) {
      syncMatrixRateToInput();
    }
  }

  function syncMatrixRateToInput() {
    const rate = engine.getRatePerMeter(state.material, state.thicknessMm);
    els.customRateInput.value = rate != null ? String(rate) : '8.2';
  }

  function reauditAll() {
    for (const entry of state.entries) {
      entry.audit = engine.auditDxfText(entry.dxfText, {
        fileName: entry.fileName,
        material: state.material,
        thicknessMm: state.thicknessMm,
      });
    }
  }

  function addDxfEntry(fileName, dxfText, qty = 1) {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const audit = engine.auditDxfText(dxfText, {
      fileName,
      material: state.material,
      thicknessMm: state.thicknessMm,
    });
    state.entries.push({ id, fileName, dxfText, qty, audit });
    state.selectedId = id;
    renderAll();
  }

  function renderDemoLinks() {
    els.demoLinks.innerHTML = '';
    for (const demo of Object.values(engine.DEMO_DXFS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'demo-link';
      btn.textContent = demo.title;
      btn.title = demo.subtitle;
      btn.addEventListener('click', () => {
        const existing = state.entries.find((e) => e.fileName === demo.fileName);
        if (existing) {
          state.selectedId = existing.id;
          renderAll();
        } else {
          addDxfEntry(demo.fileName, demo.dxf, 1);
        }
      });
      els.demoLinks.appendChild(btn);
    }
  }

  function currentQuote() {
    return engine.calculateQuote(state.entries, {
      material: state.material,
      thicknessMm: state.thicknessMm,
      customRatePerMeter: parseFloat(els.customRateInput.value) || 0,
      piercePrice: parseFloat(els.piercePriceInput.value) || 0,
      minOrderRub: parseFloat(els.minOrderInput.value) || 0,
      includeEngineerFee: els.engineerFeeCheck.checked,
    });
  }

  function renderSpecTable() {
    if (state.entries.length === 0) {
      els.clearFilesBtn.classList.add('hidden');
      els.specTableBody.innerHTML = '<tr><td colspan="8" class="empty-cell">Загрузите файлы .dxf или выберите пример выше</td></tr>';
      return;
    }

    els.clearFilesBtn.classList.remove('hidden');
    els.specTableBody.innerHTML = '';
    const q = currentQuote();

    state.entries.forEach((entry, idx) => {
      const a = entry.audit;
      const line = q.lineItems[idx];
      const tr = document.createElement('tr');
      if (entry.id === state.selectedId) tr.className = 'is-active';

      tr.addEventListener('click', (ev) => {
        if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'BUTTON') return;
        state.selectedId = entry.id;
        renderAll();
      });

      const statusHtml = a.hasDefects
        ? '<span class="flag-err">Замечания</span>'
        : '<span class="flag-ok">ОК</span>';

      tr.innerHTML =
        `<td>${escapeHtml(entry.fileName)}</td>` +
        `<td class="num">${a.bboxWidthMm}×${a.bboxHeightMm}</td>` +
        `<td class="num">${line.cutLengthM.toFixed(2)}</td>` +
        `<td class="num">${line.pierces}</td>` +
        `<td class="num"></td>` +
        `<td>${statusHtml}</td>` +
        `<td class="num">${Math.round(line.subtotalRub).toLocaleString('ru-RU')}</td>` +
        `<td></td>`;

      const qtyInput = document.createElement('input');
      qtyInput.type = 'number';
      qtyInput.min = '1';
      qtyInput.className = 'qty-input';
      qtyInput.value = String(entry.qty);
      qtyInput.addEventListener('change', () => {
        entry.qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
        renderAll();
      });
      tr.children[4].appendChild(qtyInput);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'remove-btn';
      delBtn.textContent = '×';
      delBtn.title = 'Удалить позицию';
      delBtn.addEventListener('click', () => {
        state.entries = state.entries.filter((e) => e.id !== entry.id);
        if (state.selectedId === entry.id) {
          state.selectedId = state.entries[0] ? state.entries[0].id : null;
        }
        renderAll();
      });
      tr.children[7].appendChild(delBtn);

      els.specTableBody.appendChild(tr);
    });
  }

  function buildWhatsAppText(q) {
    if (q.lineItems.length === 0) {
      return 'Здравствуйте! Хочу рассчитать лазерную резку металла по DXF в МАГНИЙ-СПб.';
    }
    const lines = [
      'Здравствуйте! Предварительный расчёт по DXF (МАГНИЙ-СПб):',
      `• Материал: ${q.materialName}, ${q.thicknessMm} мм`,
      `• Позиций: ${q.lineItems.length}, длина реза: ${q.totalCutLengthM} м, врезок: ${q.totalPierces}`,
      `• Оценка резки: ~${Math.round(q.totalRub).toLocaleString('ru-RU')} ₽ (ставка ${q.ratePerMeterRub} ₽/м)`,
    ];
    if (q.defectsSummary.filesWithDefects > 0) {
      lines.push(`• Есть замечания по DXF (разрывы: ${q.defectsSummary.totalOpenContours}, дубли: ${q.defectsSummary.totalDuplicates}, отв. < 5 мм: ${q.defectsSummary.totalHolesUnder5mm}).`);
    }
    lines.push('Файлы DXF готов прислать для точного расчёта.');
    return lines.join('\n');
  }

  function renderQuoteOnly() {
    const q = currentQuote();
    els.rateTag.textContent = `${q.ratePerMeterRub} ₽/м`;
    els.kpiCutM.textContent = `${q.totalCutLengthM.toLocaleString('ru-RU')} м`;
    els.kpiPierces.textContent = String(q.totalPierces);
    els.kpiMassKg.textContent = `${q.totalMassKg.toLocaleString('ru-RU')} кг`;
    els.kpiTotalRub.textContent = formatRub(q.totalRub);

    const notices = [];
    if (q.wholesaleDiscountEligible) {
      notices.push('Суммарный рез > 3 000 м — уточните серийную скидку у менеджера МАГНИЙ-СПб.');
    }
    if (q.minOrderApplied) {
      notices.push(`Применён минимальный заказ (${formatRub(q.minOrderRub)}).`);
    }
    if (q.engineerCleanupFeeRub > 0) {
      notices.push(`Доработка DXF инженером: ${formatRub(q.engineerCleanupFeeRub)}.`);
    }
    els.quoteNotice.textContent = notices.join(' ');

    const shareText = buildWhatsAppText(q);
    els.waSendBtn.href = `https://wa.me/79214249588?text=${encodeURIComponent(shareText)}`;
    els.mailSendBtn.href = `mailto:info@magniy-spb.ru?subject=${encodeURIComponent('Заявка на лазерную резку DXF (МАГНИЙ-СПб)')}&body=${encodeURIComponent(shareText)}`;
  }

  function setAuditCell(el, val, isBad) {
    el.textContent = String(val);
    const row = el.closest('.kv-row');
    if (row) row.classList.toggle('is-bad', Boolean(isBad));
  }

  function renderSelectedPreviewAndAudit() {
    const selected = state.entries.find((e) => e.id === state.selectedId);
    if (!selected) {
      els.previewTitle.textContent = 'Контур детали';
      els.previewDims.textContent = 'Выберите или загрузите файл DXF';
      els.dxfSvg.innerHTML = '<text x="400" y="250" fill="#888888" font-size="15" text-anchor="middle">Нет активного чертежа</text>';
      els.auditStatusText.textContent = 'Ожидание';
      els.auditStatusText.className = 'audit-status';
      setAuditCell(els.auditOpen, 0, false);
      setAuditCell(els.auditDup, 0, false);
      setAuditCell(els.auditHole5, 0, false);
      setAuditCell(els.auditSmallThick, 0, false);
      setAuditCell(els.auditAnnot, 0, false);
      setAuditCell(els.auditSheet, '—', false);
      els.auditSummary.textContent = '';
      return;
    }

    const a = selected.audit;
    els.previewTitle.textContent = a.fileName;
    els.previewDims.textContent = `${a.bboxWidthMm} × ${a.bboxHeightMm} мм · рез ${a.cutLengthM.toFixed(3)} м · врезок ${a.pierces}`;

    renderCadSvg(a);

    if (a.hasDefects) {
      els.auditStatusText.textContent = 'Требуется проверка';
      els.auditStatusText.className = 'audit-status is-warn';
    } else {
      els.auditStatusText.textContent = 'Готов к резке';
      els.auditStatusText.className = 'audit-status is-ok';
    }

    setAuditCell(els.auditOpen, a.openContours, a.openContours > 0);
    setAuditCell(els.auditDup, a.duplicateSegments, a.duplicateSegments > 0);
    setAuditCell(els.auditHole5, a.holesUnder5mm, a.holesUnder5mm > 0);
    setAuditCell(els.auditSmallThick, a.smallHoles, a.smallHoles > 0);
    setAuditCell(els.auditAnnot, a.nonCutAnnotations, a.nonCutAnnotations > 0);
    setAuditCell(els.auditSheet, a.exceedsSheet ? 'Превышает лист' : 'Вписывается', a.exceedsSheet);

    els.auditSummary.textContent = a.hasDefects
      ? 'Есть замечания по контуру (разрывы, дубли, отверстия < 5 мм или лишние подписи) — технолог проверит перед раскроем на TRUMPF.'
      : 'Контуры замкнуты, дублей и лишних подписей нет, деталь вписывается в рабочую зону 3000×1500 мм.';
  }

  function niceGridStep(span) {
    const raw = span / 10;
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
    for (const m of [1, 2, 5, 10]) {
      if (raw <= m * pow) return m * pow;
    }
    return 10 * pow;
  }

  function renderCadSvg(audit) {
    const { minX, minY, maxX, maxY } = audit.bounds;
    const w = Math.max(10, maxX - minX);
    const h = Math.max(10, maxY - minY);
    const maxDim = Math.max(w, h);
    const padLeft = maxDim * 0.17;
    const padTop = maxDim * 0.17;
    const padRight = maxDim * 0.10;
    const padBottom = maxDim * 0.10;

    const vbX = minX - padLeft;
    const vbY = -maxY - padTop;
    const vbW = w + padLeft + padRight;
    const vbH = h + padTop + padBottom;

    const strokeW = maxDim * 0.0038;
    const thinW = maxDim * 0.0018;
    const fontSz = maxDim * 0.038;
    const dimOffset = maxDim * 0.075;
    const tick = maxDim * 0.014;
    const issueR = maxDim * 0.02;
    const gridStep = niceGridStep(maxDim);

    els.dxfSvg.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);

    const parts = [];
    parts.push(
      `<defs>` +
      `<pattern id="cadGrid" width="${gridStep}" height="${gridStep}" patternUnits="userSpaceOnUse">` +
      `<path d="M ${gridStep} 0 L 0 0 0 ${gridStep}" fill="none" stroke="#e4e8ee" stroke-width="${thinW * 0.8}" />` +
      `</pattern>` +
      `</defs>`
    );
    parts.push(`<rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="url(#cadGrid)" />`);

    const dimTopY = -maxY - dimOffset;
    parts.push(
      `<g stroke="#8c96a4" stroke-width="${thinW}" fill="#4b5563" font-family="Consolas, monospace" font-size="${fontSz}">` +
      `<line x1="${minX}" y1="${-maxY}" x2="${minX}" y2="${dimTopY - tick}" />` +
      `<line x1="${maxX}" y1="${-maxY}" x2="${maxX}" y2="${dimTopY - tick}" />` +
      `<line x1="${minX}" y1="${dimTopY}" x2="${maxX}" y2="${dimTopY}" />` +
      `<text x="${minX + w / 2}" y="${dimTopY - tick * 0.9}" stroke="none" text-anchor="middle">${audit.bboxWidthMm} мм</text>` +
      `<line x1="${minX}" y1="${-maxY}" x2="${minX - dimOffset - tick}" y2="${-maxY}" />` +
      `<line x1="${minX}" y1="${-minY}" x2="${minX - dimOffset - tick}" y2="${-minY}" />` +
      `<line x1="${minX - dimOffset}" y1="${-maxY}" x2="${minX - dimOffset}" y2="${-minY}" />` +
      `<text x="${minX - dimOffset - tick * 0.9}" y="${-maxY + h / 2}" stroke="none" text-anchor="middle" transform="rotate(-90 ${minX - dimOffset - tick * 0.9} ${-maxY + h / 2})">${audit.bboxHeightMm} мм</text>` +
      `</g>`
    );

    const showIssues = els.highlightIssuesToggle.checked;

    for (const prim of audit.svgPrimitives) {
      if (prim.kind === 'circle') {
        const stroke = showIssues && prim.issue ? '#cc0a0a' : '#1e1d24';
        parts.push(
          `<circle cx="${prim.cx}" cy="${-prim.cy}" r="${prim.r}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" />`
        );
      } else if (prim.kind === 'polyline' && prim.pts.length >= 2) {
        const dPts = prim.pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`).join(' ');
        const d = prim.closed ? `${dPts} Z` : dPts;
        parts.push(
          `<path d="${d}" fill="none" stroke="#1e1d24" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" />`
        );
      }
    }

    if (showIssues) {
      for (const iss of audit.svgIssues) {
        const cx = iss.x;
        const cy = -iss.y;
        parts.push(
          `<g>` +
          `<circle cx="${cx}" cy="${cy}" r="${issueR}" fill="rgba(204,10,10,0.12)" stroke="#cc0a0a" stroke-width="${strokeW * 1.15}" />` +
          `<line x1="${cx - issueR * 0.7}" y1="${cy}" x2="${cx + issueR * 0.7}" y2="${cy}" stroke="#cc0a0a" stroke-width="${thinW * 1.3}" />` +
          `<line x1="${cx}" y1="${cy - issueR * 0.7}" x2="${cx}" y2="${cy + issueR * 0.7}" stroke="#cc0a0a" stroke-width="${thinW * 1.3}" />` +
          `<title>${escapeHtml(iss.label)}</title>` +
          `</g>`
        );
      }
    }

    els.dxfSvg.innerHTML = parts.join('');
  }

  function renderAll() {
    renderSpecTable();
    renderQuoteOnly();
    renderSelectedPreviewAndAudit();
  }

  function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.name.toLowerCase().endsWith('.dxf'));
    if (files.length === 0) return;
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = (ev) => addDxfEntry(file.name, String(ev.target.result || ''), 1);
      reader.readAsText(file);
    }
  }

  els.dropZone.addEventListener('click', () => els.fileInput.click());
  els.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.fileInput.click();
    }
  });
  els.fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    els.fileInput.value = '';
  });
  els.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropZone.classList.add('is-dragover');
  });
  els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('is-dragover'));
  els.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropZone.classList.remove('is-dragover');
    handleFiles(e.dataTransfer.files);
  });

  els.clearFilesBtn.addEventListener('click', () => {
    state.entries = [];
    state.selectedId = null;
    renderAll();
  });

  els.materialSelect.addEventListener('change', () => {
    state.material = els.materialSelect.value;
    state.customRateModified = false;
    populateThicknesses();
    reauditAll();
    renderAll();
  });

  els.thicknessSelect.addEventListener('change', () => {
    state.thicknessMm = parseFloat(els.thicknessSelect.value);
    state.customRateModified = false;
    syncMatrixRateToInput();
    reauditAll();
    renderAll();
  });

  els.customRateInput.addEventListener('input', () => {
    state.customRateModified = true;
    renderAll();
  });
  els.piercePriceInput.addEventListener('input', renderAll);
  els.minOrderInput.addEventListener('input', renderQuoteOnly);
  els.engineerFeeCheck.addEventListener('change', renderQuoteOnly);
  els.highlightIssuesToggle.addEventListener('change', renderSelectedPreviewAndAudit);

  els.copyQuoteBtn.addEventListener('click', async () => {
    const text = buildWhatsAppText(currentQuote());
    try {
      await navigator.clipboard.writeText(text);
      const orig = els.copyQuoteBtn.textContent;
      els.copyQuoteBtn.textContent = 'Скопировано';
      setTimeout(() => { els.copyQuoteBtn.textContent = orig; }, 1600);
    } catch {
      window.prompt('Скопируйте текст сметы:', text);
    }
  });

  els.downloadCsvBtn.addEventListener('click', () => {
    const csv = engine.buildCsvReport(currentQuote());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `magniy-spb-smeta-${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });

  populateMaterials();
  renderDemoLinks();
  const initialDemo = engine.DEMO_DXFS.cassette;
  addDxfEntry(initialDemo.fileName, initialDemo.dxf, 1);
})();
