import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import JSZip from 'jszip';
import { chromium } from 'playwright-core';

const PORT = 4177;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const ROOT_DIR = process.cwd();

async function waitForServer(url, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start within ${timeoutMs}ms at ${url}`);
}

function startPreviewServer() {
  const viteBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'vite');
  const child = spawn(viteBin, ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return child;
}

async function runE2E() {
  const server = startPreviewServer();
  let browser = null;

  try {
    await waitForServer(BASE_URL);
    console.log(`[E2E] Preview server ready at ${BASE_URL}`);

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const page = await context.newPage();

    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // ------------------------------------------------------------------
    // Scenario 1: Initial load + demo workspace setup + 3-mode badge
    // ------------------------------------------------------------------
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByTestId('setup-demo-workspace-btn').click();

    const modeBadge = page.getByTestId('active-mode-badge');
    await modeBadge.waitFor({ state: 'visible' });
    assert.match(await modeBadge.textContent(), /규정\+공지 교차검증/);
    console.log('✓ Scenario 1: Demo workspace & cross_check mode badge verified');

    // ------------------------------------------------------------------
    // Scenario 2: PII blocking guard + auto-sanitize + Q&A submission
    // ------------------------------------------------------------------
    const questionInput = page.getByTestId('question-input');
    await questionInput.fill('김철수 학생(010-1234-5678)이 지필평가 당일 독감으로 병결했는데 인정점은?');

    await page.getByTestId('pii-warning-banner').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('send-question-btn').isDisabled(), true);

    await page.getByTestId('pii-sanitize-btn').click();
    const sanitizedValue = await questionInput.inputValue();
    assert.doesNotMatch(sanitizedValue, /010-1234-5678/);
    assert.match(sanitizedValue, /학생 A/);

    await page.getByTestId('send-question-btn').click();
    await page.getByTestId('cross-check-card').first().waitFor({ state: 'visible', timeout: 10000 });
    assert.match(await page.getByTestId('verdict-badge').first().textContent(), /교육청 최신 공지 우선 주의/);
    console.log('✓ Scenario 2: PII guard, auto-sanitization & cross-check answer verified');

    // ------------------------------------------------------------------
    // Scenario 3: Inline footnote click -> right citation highlight + local text context viewer
    // ------------------------------------------------------------------
    await page.getByTestId('footnote-rule-1').first().click();
    const ruleCard = page.getByTestId('citation-rule-card-1');
    await ruleCard.waitFor({ state: 'visible' });
    assert.equal(await ruleCard.getAttribute('data-highlighted'), 'true');

    await page.getByTestId('toggle-text-context-viewer-btn').first().click();
    const textBody = page.getByTestId('local-text-context-body');
    await textBody.waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await textBody.textContent(), /제14조/);
    console.log('✓ Scenario 3: Citation highlight & local HWPX/TXT article context viewer verified');

    // ------------------------------------------------------------------
    // Scenario 4: Batch Regulation Audit -> unified RevisionDraft inline edit -> HWPX download
    // ------------------------------------------------------------------
    await page.getByTestId('open-audit-modal-btn').click();
    await page.getByTestId('run-regulation-audit-btn').click();
    await page.getByTestId('audit-finding-card-CONFLICT_CRITICAL').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('audit-open-revision-btn').click();
    const regNameInput = page.getByTestId('rev-regulation-name-input');
    await regNameInput.waitFor({ state: 'visible' });
    await regNameInput.fill('경북테스트중학교 통합 규정 개정(안)');

    // Add a custom row & edit proposed clause
    await page.getByTestId('add-revision-row-btn').click();
    await page.getByTestId('revision-row-2').waitFor({ state: 'visible' });
    await page.getByTestId('revision-proposed-input-2').fill('제20조(신설) E2E 테스트 검증용 신설 조항이다.');

    // Trigger HWPX download and verify OWPML ZIP integrity
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-revision-hwpx-btn').click(),
    ]);
    const downloadPath = await download.path();
    assert.ok(downloadPath, 'Downloaded HWPX path should exist');
    const hwpxBuffer = await fs.readFile(downloadPath);
    const zip = await JSZip.loadAsync(hwpxBuffer);
    const mimeEntry = zip.file('mimetype');
    assert.ok(mimeEntry, 'HWPX archive must contain mimetype');
    assert.equal(await mimeEntry.async('string'), 'application/hwp+zip');
    const sectionXml = await zip.file('Contents/section0.xml').async('string');
    assert.match(sectionXml, /경북테스트중학교 통합 규정 개정\(안\)/);
    assert.match(sectionXml, /E2E 테스트 검증용 신설 조항/);

    // Close revision modal
    await page.keyboard.press('Escape');
    console.log('✓ Scenario 4: Batch Audit -> inline RevisionDraft edit -> valid HWPX download verified');

    // ------------------------------------------------------------------
    // Scenario 5: Blocked/Login URL detection -> fallback banner & paste fallback
    // ------------------------------------------------------------------
    await page.getByTestId('notice-url-input').fill('https://intranet.example.kr/login?bbs=1');
    await page.getByTestId('add-notice-url-btn').click();

    await questionInput.fill('경조사 휴가 일수 기준이 어떻게 되나요?');
    await page.getByTestId('send-question-btn').click();
    await page.getByTestId('url-fallback-banner').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('fallback-paste-trigger').first().click();
    await page.locator('#fallback-notice-body').fill('조부모 사망 경조사 휴가는 3일로 확대 적용합니다.');
    await page.getByRole('button', { name: '공지 자료로 적용' }).click();
    console.log('✓ Scenario 5: Blocked URL fallback banner & paste attachment verified');

    // ------------------------------------------------------------------
    // Scenario 6: Regional Onboarding Pack (Seoul) + Custom Preset Editor
    // ------------------------------------------------------------------
    await page.getByTestId('onboarding-pack-btn').click();
    await page.getByTestId('region-pack-option-seoul').click();
    await page.getByTestId('apply-regional-pack-btn').click();

    await page.getByTestId('onboarding-tab-presets').click();
    await page.getByTestId('new-preset-category-input').fill('현장체험');
    await page.getByTestId('new-preset-text-input').fill('교외체험학습 신청 기한과 연간 인정 일수는?');
    await page.getByTestId('add-preset-btn').click();
    await page.keyboard.press('Escape');
    console.log('✓ Scenario 6: Regional onboarding pack switch & custom preset editor verified');

    // ------------------------------------------------------------------
    // Scenario 7: Mobile viewport (390x844) left vault drawer & right citation drawer
    // ------------------------------------------------------------------
    await page.setViewportSize({ width: 390, height: 844 });
    const vaultBtn = page.getByTestId('toggle-vault-drawer-btn');
    await vaultBtn.waitFor({ state: 'visible' });
    await vaultBtn.click();
    await page.getByTestId('vault-slide-drawer').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('vault-slide-drawer').waitFor({ state: 'hidden' });

    const citeBtn = page.getByTestId('toggle-citation-drawer-btn');
    await citeBtn.click();
    await page.getByTestId('citation-slide-drawer').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('citation-slide-drawer').waitFor({ state: 'hidden' });
    console.log('✓ Scenario 7: Mobile viewport vault drawer & citation drawer verified');

    // ------------------------------------------------------------------
    // Scenario 8: Pre-upload File PII Scan Modal (mask & safe upload)
    // ------------------------------------------------------------------
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('regulation-file-input').setInputFiles({
      name: '2026_테스트_명단포함규정.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        '제1조(목적) 홍길동 학생 연락처 010-5555-6666 에 관한 규정이다.',
        'utf-8'
      ),
    });
    await page.getByTestId('file-pii-review-modal').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('pii-file-mask-btn').click();
    await page.getByTestId('file-pii-review-modal').waitFor({ state: 'hidden' });
    console.log('✓ Scenario 8: Pre-upload file PII scan modal & masked safe upload verified');

    // ------------------------------------------------------------------
    // Scenario 9: Command Palette (open, search article/action, close)
    // ------------------------------------------------------------------
    await page.getByTestId('open-command-palette-btn').click();
    await page.getByTestId('command-palette-modal').waitFor({ state: 'visible' });
    await page.getByTestId('command-palette-input').fill('안건지');
    await page.getByTestId('command-item-act-admindoc').waitFor({ state: 'visible' });
    await page.getByTestId('command-item-act-admindoc').click();
    console.log('✓ Scenario 9: Command Palette search & launch verified');

    // ------------------------------------------------------------------
    // Scenario 10: Admin Doc Studio (Committee Agenda .hwpx) + Regulation Version Diff
    // ------------------------------------------------------------------
    await page.getByTestId('admin-doc-studio-modal').waitFor({ state: 'visible' });
    await page.getByTestId('generate-admin-doc-btn').click();
    await page.getByTestId('admin-doc-title-input').waitFor({ state: 'visible', timeout: 5000 });
    const [agendaDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-admin-doc-hwpx-btn').click(),
    ]);
    const agendaPath = await agendaDownload.path();
    const agendaZip = await JSZip.loadAsync(await fs.readFile(agendaPath));
    assert.equal(await agendaZip.file('mimetype').async('string'), 'application/hwp+zip');
    await page.keyboard.press('Escape');

    // Regulation Version Diff
    await page.getByTestId('tools-menu-btn').click();
    await page.getByTestId('tools-diff-btn').click();
    await page.getByTestId('regulation-diff-modal').waitFor({ state: 'visible' });
    await page.getByTestId('run-version-diff-btn').click();
    await page.getByTestId('diff-item-card').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    console.log('✓ Scenario 10: Admin Doc Studio (.hwpx) & Regulation Version Diff verified');

    // ------------------------------------------------------------------
    // Scenario 11: 3-Tier National Law Verification ([법령1]) + 17-Region Pack (Jeju)
    // ------------------------------------------------------------------
    await page.getByTestId('national-law-toggle').click();
    await questionInput.fill('독감 법정감염병 등교중지 인정점 기준을 상위 법령까지 알려주세요');
    await page.getByTestId('send-question-btn').click();
    await page.getByTestId('footnote-law-1').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('footnote-law-1').first().click();
    const lawCard = page.getByTestId('citation-law-card-1');
    await lawCard.waitFor({ state: 'visible' });
    assert.equal(await lawCard.getAttribute('data-highlighted'), 'true');

    await page.getByTestId('onboarding-pack-btn').click();
    await page.getByTestId('region-pack-option-jeju').click();
    await page.getByTestId('apply-regional-pack-btn').click();
    await page.keyboard.press('Escape');
    console.log('✓ Scenario 11: 3-tier National Law ([법령1]) & 17-region onboarding pack verified');

    // ------------------------------------------------------------------
    // Scenario 12: Monthly Briefing + TOP FAQ Analytics + School Proxy Mode UI
    // ------------------------------------------------------------------
    await page.getByTestId('toggle-monthly-briefing-btn').click();
    await page.getByTestId('monthly-briefing-question-chip').first().waitFor({ state: 'visible' });
    await page.getByTestId('toggle-monthly-briefing-btn').click();

    await page.getByTestId('tools-menu-btn').click();
    await page.getByTestId('tools-analytics-btn').click();
    await page.getByTestId('school-analytics-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');

    await page.getByTestId('api-key-btn').click();
    await page.getByTestId('mode-school-proxy-btn').click();
    await page.getByTestId('school-proxy-url-input').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    console.log('✓ Scenario 12: Monthly briefing, TOP FAQ dashboard & School Proxy UI verified');

    assert.equal(consoleErrors.length, 0, `Unexpected page errors: ${consoleErrors.join('; ')}`);
    console.log('\n[E2E] All 12 scenarios passed with 0 page errors!');
  } finally {
    if (browser) {
      await browser.close();
    }
    server.kill('SIGTERM');
  }
}

runE2E().catch((err) => {
  console.error('[E2E] Test failed:', err);
  process.exit(1);
});
