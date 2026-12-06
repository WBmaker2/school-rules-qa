import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  buildDemoCommitteePacket,
  buildDemoNoticeLetter,
} from '../services/gemini/adminDocGeneratorService';
import {
  buildCommitteePacketHwpx,
  buildNoticeLetterHwpx,
} from '../services/hwpx/hwpxExportBuilder';

describe('adminDocExport (.hwpx committee packet & notice letters)', () => {
  it('builds a valid OWPML .hwpx for committee agenda & meeting minutes', async () => {
    const draft = buildDemoCommitteePacket({ schoolName: '경북한빛중학교' });
    const exported = await buildCommitteePacketHwpx(draft, '경북한빛중학교', {
      approvalMode: '3col',
      includePageNumbers: true,
    });

    expect(exported.fileName).toContain('심의안건지_회의록');
    const zip = await JSZip.loadAsync(exported.bytes);
    const mime = await zip.file('mimetype')!.async('string');
    expect(mime).toBe('application/hwp+zip');

    const xml = await zip.file('Contents/section0.xml')!.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    expect(doc.getElementsByTagName('parsererror').length).toBe(0);
    expect(xml).toContain('학업성적관리위원회');
    expect(xml).toContain('참석 위원 확인 및 서명');
  });

  it('builds valid OWPML .hwpx for parent letter and staff briefing notice', async () => {
    const parentDraft = buildDemoNoticeLetter({ schoolName: '경북한빛중학교' }, 'parent_letter');
    const parentExport = await buildNoticeLetterHwpx(parentDraft, '경북한빛중학교');
    const zip = await JSZip.loadAsync(parentExport.bytes);
    const xml = await zip.file('Contents/section0.xml')!.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');

    expect(doc.getElementsByTagName('parsererror').length).toBe(0);
    expect(parentExport.fileName).toContain('가정통신문');
    expect(xml).toContain('가정통신문');
    expect(xml).toContain('경북한빛중학교장');

    const staffDraft = buildDemoNoticeLetter({ schoolName: '경북한빛중학교' }, 'staff_notice');
    const staffExport = await buildNoticeLetterHwpx(staffDraft, '경북한빛중학교');
    expect(staffExport.fileName).toContain('교직원안내문');
  });
});
