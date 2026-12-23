import type { CourseSection, DkmhPortalData, RawToHoc, RegisteredCourse } from '../types/dkmh';
import { normalizeVietnamese, parseTkbHtml } from './tkbParser';

export function hydrateSection(raw: RawToHoc, subjectNames?: Record<string, string>): CourseSection {
  const ten_mon = (raw.ten_mon && raw.ten_mon.trim()) || subjectNames?.[raw.ma_mon] || raw.ma_mon;
  const { sessions, unparsedLines } = parseTkbHtml(raw.tkb);
  const so_tc_num = Number(raw.so_tc) || 0;
  const searchPieces = [
    raw.ma_mon,
    ten_mon,
    raw.nhom_to,
    raw.to || '',
    raw.lop || '',
    ...sessions.map(
      (s) =>
        `${s.dayLabel} tiet ${s.startPeriod}-${s.endPeriod} ${s.room} ${s.campus} ${
          s.campus ? s.campus.replace(/^CS\s*/i, 'co so ') : ''
        } ${s.lecturer}`
    ),
    ...unparsedLines,
  ];
  return {
    ...raw,
    ten_mon,
    so_tc_num,
    sessions,
    unparsedLines,
    searchIndex: normalizeVietnamese(searchPieces.join(' ')),
  };
}

const DEMO_RAW_SECTIONS: RawToHoc[] = [
  // 1. Cơ sở dữ liệu (Đã đăng ký nhóm 01 - Thứ 2 tiết 1->3; có nhóm 02 Thứ 4 tiết 1->3 còn slot, nhóm 03 Thứ 3 tiết 7->9 HẾT SLOT)
  {
    id_to_hoc: '708010101',
    id_mon: 'M7080101',
    ma_mon: '7080101',
    ten_mon: 'Cơ sở dữ liệu',
    nhom_to: '01',
    so_tc: 3,
    lop: 'DCCTCT66_04A',
    ds_lop: ['DCCTCT66_04A'],
    ds_khoa: ['CNTT'],
    sl_cp: 65,
    sl_dk: 58,
    sl_cl: 7,
    tkb: 'Thứ 2, tiết 1->3, Ph HNAA303, CS 1, GV Nguyễn Minh Tuấn, 05/10/26 đến 22/03/27<hr>Thứ 5, tiết 4->5, Ph HNBG203, CS 2, GV Nguyễn Minh Tuấn, 19/10/26 đến 15/03/27',
    enable: true,
    is_dk: true,
    is_ctdt: true,
  },
  {
    id_to_hoc: '708010102',
    id_mon: 'M7080101',
    ma_mon: '7080101',
    ten_mon: 'Cơ sở dữ liệu',
    nhom_to: '02',
    so_tc: 3,
    lop: 'DCCTCT66_04B',
    ds_lop: ['DCCTCT66_04B'],
    ds_khoa: ['CNTT'],
    sl_cp: 65,
    sl_dk: 51,
    sl_cl: 14,
    tkb: 'Thứ 4, tiết 1->3, Ph HNA1-504, CS 4, GV Trần Thu Hương, tuần 1-15<hr>Thứ 6, tiết 7->8, Ph HNBG204, CS 2, GV Trần Thu Hương, tuần 5-14',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },
  {
    id_to_hoc: '708010103',
    id_mon: 'M7080101',
    ma_mon: '7080101',
    ten_mon: 'Cơ sở dữ liệu',
    nhom_to: '03',
    so_tc: 3,
    lop: 'DCCTCT66_04C',
    ds_lop: ['DCCTCT66_04C'],
    ds_khoa: ['CNTT'],
    sl_cp: 60,
    sl_dk: 60,
    sl_cl: 0,
    tkb: 'Thứ 3, tiết 7->9, Ph HNA1-401, CS 4, GV Lê Quang Hải, tuần 1-15<hr>Thứ 5, tiết 7->8, Ph HNBG201, CS 2, GV Lê Quang Hải, tuần 5-14',
    enable: false,
    gc_enable: 'Nhóm lớp đã hết chỗ đăng ký',
    is_dk: false,
    is_ctdt: true,
  },

  // 2. Lập trình Web (Đã đăng ký nhóm 01 - Thứ 3 tiết 1->3; nhóm 02 Thứ 4 tiết 7->9)
  {
    id_to_hoc: '708020501',
    id_mon: 'M7080205',
    ma_mon: '7080205',
    ten_mon: 'Phát triển ứng dụng Web',
    nhom_to: '01',
    so_tc: 3,
    lop: 'DCCTCT66_04A',
    ds_lop: ['DCCTCT66_04A'],
    ds_khoa: ['CNTT'],
    sl_cp: 60,
    sl_dk: 55,
    sl_cl: 5,
    tkb: 'Thứ 3, tiết 1->3, Ph HNAA301, CS 1, GV Phạm Văn Hùng, 05/10/26 đến 22/03/27',
    enable: true,
    is_dk: true,
    is_ctdt: true,
  },
  {
    id_to_hoc: '708020502',
    id_mon: 'M7080205',
    ma_mon: '7080205',
    ten_mon: 'Phát triển ứng dụng Web',
    nhom_to: '02',
    so_tc: 3,
    lop: 'DCCTCT66_04B',
    ds_lop: ['DCCTCT66_04B'],
    ds_khoa: ['CNTT'],
    sl_cp: 60,
    sl_dk: 42,
    sl_cl: 18,
    tkb: 'Thứ 4, tiết 7->9, Ph HNAA302, CS 1, GV Phạm Văn Hùng, tuần 1-15',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },

  // 3. Trí tuệ nhân tạo (Chưa ĐK — nhóm 01 HẾT SLOT, nhóm 02 còn slot)
  {
    id_to_hoc: '708031201',
    id_mon: 'M7080312',
    ma_mon: '7080312',
    ten_mon: 'Trí tuệ nhân tạo',
    nhom_to: '01',
    so_tc: 3,
    lop: 'DCCTCT66_04A',
    ds_lop: ['DCCTCT66_04A'],
    ds_khoa: ['CNTT'],
    sl_cp: 50,
    sl_dk: 50,
    sl_cl: 0,
    tkb: 'Thứ 5, tiết 1->3, Ph HNA1-601, CS 4, GV TS. Vũ Hoàng Nam, tuần 1-15',
    enable: false,
    gc_enable: 'Nhóm lớp đã đủ sĩ số (50/50)',
    is_dk: false,
    is_ctdt: true,
  },
  {
    id_to_hoc: '708031202',
    id_mon: 'M7080312',
    ma_mon: '7080312',
    ten_mon: 'Trí tuệ nhân tạo',
    nhom_to: '02',
    so_tc: 3,
    lop: 'DCCTCT66_04B',
    ds_lop: ['DCCTCT66_04B'],
    ds_khoa: ['CNTT'],
    sl_cp: 50,
    sl_dk: 38,
    sl_cl: 12,
    tkb: 'Thứ 6, tiết 1->3, Ph HNA1-602, CS 4, GV TS. Vũ Hoàng Nam, tuần 1-15',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },

  // 4. Mạng máy tính (Chưa ĐK — nhóm 01 trùng Thứ 2 tiết 1->3, nhóm 02 Thứ 2 tiết 7->9 còn slot)
  {
    id_to_hoc: '708011801',
    id_mon: 'M7080118',
    ma_mon: '7080118',
    ten_mon: 'Mạng máy tính',
    nhom_to: '01',
    so_tc: 3,
    lop: 'DCCTCT66_04A',
    ds_lop: ['DCCTCT66_04A'],
    ds_khoa: ['CNTT'],
    sl_cp: 70,
    sl_dk: 61,
    sl_cl: 9,
    tkb: 'Thứ 2, tiết 1->3, Ph HNBG301, CS 2, GV Đỗ Đức Anh, tuần 1-15',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },
  {
    id_to_hoc: '708011802',
    id_mon: 'M7080118',
    ma_mon: '7080118',
    ten_mon: 'Mạng máy tính',
    nhom_to: '02',
    so_tc: 3,
    lop: 'DCCTCT66_04B',
    ds_lop: ['DCCTCT66_04B'],
    ds_khoa: ['CNTT'],
    sl_cp: 70,
    sl_dk: 45,
    sl_cl: 25,
    tkb: 'Thứ 2, tiết 7->9, Ph HNBG302, CS 2, GV Đỗ Đức Anh, tuần 1-15',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },

  // 5. Công nghệ phần mềm (Chưa ĐK — nhóm 01 Thứ 4 tiết 4->5 & Thứ 6 tiết 4->5)
  {
    id_to_hoc: '708022001',
    id_mon: 'M7080220',
    ma_mon: '7080220',
    ten_mon: 'Công nghệ phần mềm',
    nhom_to: '01',
    so_tc: 3,
    lop: 'DCCTCT66_04A',
    ds_lop: ['DCCTCT66_04A'],
    ds_khoa: ['CNTT'],
    sl_cp: 65,
    sl_dk: 49,
    sl_cl: 16,
    tkb: 'Thứ 4, tiết 4->5, Ph HNAA305, CS 1, GV Nguyễn Thị Lan, tuần 1-15<hr>Thứ 6, tiết 4->5, Ph HNAA305, CS 1, GV Nguyễn Thị Lan, tuần 1-15',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },
  {
    id_to_hoc: '708022002',
    id_mon: 'M7080220',
    ma_mon: '7080220',
    ten_mon: 'Công nghệ phần mềm',
    nhom_to: '02',
    so_tc: 3,
    lop: 'DCCTCT66_04B',
    ds_lop: ['DCCTCT66_04B'],
    ds_khoa: ['CNTT'],
    sl_cp: 65,
    sl_dk: 65,
    sl_cl: 0,
    tkb: 'Thứ 7, tiết 1->4, Ph HNAA306, CS 1, GV Nguyễn Thị Lan, tuần 1-12',
    enable: false,
    gc_enable: 'Nhóm lớp đã hết chỗ đăng ký',
    is_dk: false,
    is_ctdt: true,
  },

  // 6. Pháp luật đại cương (2 TC - Nửa đầu học kỳ: T10 -> T12)
  {
    id_to_hoc: '701001201',
    id_mon: 'M7010012',
    ma_mon: '7010012',
    ten_mon: 'Pháp luật đại cương',
    nhom_to: '05',
    so_tc: 2,
    lop: 'DCCT_CHUNG',
    ds_lop: ['DCCTCT66_04A', 'DCCT_CHUNG'],
    ds_khoa: ['KHCB'],
    sl_cp: 120,
    sl_dk: 108,
    sl_cl: 12,
    tkb: 'Thứ 3, tiết 4->5, Ph HNAA101, CS 1, GV Bùi Minh Châu, 05/10/26 đến 14/12/26',
    enable: true,
    is_dk: false,
    is_rot: true,
    is_ctdt: true,
  },
  {
    id_to_hoc: '701001202',
    id_mon: 'M7010012',
    ma_mon: '7010012',
    ten_mon: 'Pháp luật đại cương',
    nhom_to: '06',
    so_tc: 2,
    lop: 'DCCT_CHUNG',
    ds_lop: ['DCCT_CHUNG'],
    ds_khoa: ['KHCB'],
    sl_cp: 120,
    sl_dk: 89,
    sl_cl: 31,
    tkb: 'Thứ 7, tiết 7->8, Ph HNAA102, CS 1, GV Bùi Minh Châu, 05/10/26 đến 14/12/26',
    enable: true,
    is_dk: false,
    is_rot: true,
    is_ctdt: true,
  },

  // 7. Tiếng Anh chuyên ngành CNTT (2 TC - Nửa sau học kỳ: T1 -> T4, cùng Thứ 3 Tiết 4-5 nhưng KHÔNG trùng lịch!)
  {
    id_to_hoc: '708040101',
    id_mon: 'M7080401',
    ma_mon: '7080401',
    ten_mon: 'Tiếng Anh chuyên ngành CNTT',
    nhom_to: '01',
    so_tc: 2,
    lop: 'DCCTCT66_04A',
    ds_lop: ['DCCTCT66_04A'],
    ds_khoa: ['CNTT'],
    sl_cp: 45,
    sl_dk: 30,
    sl_cl: 15,
    tkb: 'Thứ 3, tiết 4->5, Ph HNBG104, CS 2, GV Hoàng Thị Mai, 04/01/27 đến 05/04/27',
    enable: true,
    is_dk: false,
    is_ctdt: true,
  },
];

let demoSectionsState: CourseSection[] = DEMO_RAW_SECTIONS.map((s) => hydrateSection(s));
let demoRegisteredIds = new Set<string>(['708010101', '708020501']);

export function resetDemoState(): void {
  demoSectionsState = DEMO_RAW_SECTIONS.map((s) => hydrateSection(s));
  demoRegisteredIds = new Set<string>(['708010101', '708020501']);
}

export function simulateDemoSlotOpen(idToHoc?: string): CourseSection | null {
  const target = idToHoc
    ? demoSectionsState.find((s) => s.id_to_hoc === idToHoc)
    : demoSectionsState.find((s) => s.sl_cl <= 0);
  if (!target) return null;
  target.sl_cl = Math.max(1, target.sl_cl + 2);
  target.sl_dk = Math.max(0, target.sl_cp - target.sl_cl);
  target.enable = true;
  target.gc_enable = undefined;
  return target;
}

export function getDemoPortalData(): DkmhPortalData {
  const sections = demoSectionsState.map((s) => ({
    ...s,
    is_dk: demoRegisteredIds.has(s.id_to_hoc),
  }));
  const registered: RegisteredCourse[] = sections
    .filter((s) => demoRegisteredIds.has(s.id_to_hoc))
    .map((sec, idx) => ({
      id_kqdk: `DEMO_KQ_${idx + 1}`,
      ngay_dang_ky: new Date(Date.now() - (idx + 1) * 3600_000).toISOString(),
      enable_xoa: true,
      section: sec,
    }));

  return {
    isDemo: true,
    hocKyDangKy: 'HỌC KỲ 2 - NĂM HỌC 2026-2027 (CHẾ ĐỘ DEMO)',
    ghiChuDkmh:
      'Dữ liệu mẫu giả lập cấu trúc thực tế của daotaodaihoc.humg.edu.vn để bạn thử nghiệm trực quan mọi tính năng trước khi dùng trên đợt đăng ký thật.',
    trongThoiGianDangKy: true,
    soTinChiMin: 12,
    sections,
    registered,
    dieuKienLoc: [
      { gia_tri: -1, mieu_ta: 'Tất cả học phần mở', is_mac_dinh: true },
      { gia_tri: 0, mieu_ta: 'Theo lớp sinh viên (DCCTCT66_04A)' },
      { gia_tri: 2, mieu_ta: 'Theo chương trình đào tạo' },
      { gia_tri: 1, mieu_ta: 'Môn học lại / cải thiện' },
    ],
    dsKhoa: [
      { ma: 'CNTT', ten: 'Khoa Công nghệ thông tin' },
      { ma: 'KHCB', ten: 'Khoa Khoa học cơ bản' },
    ],
    dsLop: [
      { ma: 'DCCTCT66_04A', ten: 'DCCTCT66_04A' },
      { ma: 'DCCTCT66_04B', ten: 'DCCTCT66_04B' },
      { ma: 'DCCTCT66_04C', ten: 'DCCTCT66_04C' },
    ],
    userInfo: {
      userName: '2121050001',
      name: 'Sinh viên HUMG (Demo)',
      lop: 'DCCTCT66_04A',
    },
    rateLimit: {
      enabled: false,
      minIntervalSec: 0,
      maxPerMinute: 0,
    },
    fetchedAt: Date.now(),
  };
}

export function executeDemoRegistration(
  idToHoc: string,
  isChecked: boolean
): { success: boolean; message: string } {
  const sec = demoSectionsState.find((s) => s.id_to_hoc === idToHoc);
  if (!sec) {
    return { success: false, message: 'Không tìm thấy tổ học trong dữ liệu Demo.' };
  }
  if (isChecked) {
    if (sec.sl_cl <= 0) {
      return { success: false, message: `Lớp ${sec.ma_mon} (Nhóm ${sec.nhom_to}) đã hết slot!` };
    }
    // Replace any existing registered section of the same subject
    for (const existingId of [...demoRegisteredIds]) {
      const existing = demoSectionsState.find((s) => s.id_to_hoc === existingId);
      if (existing && existing.ma_mon === sec.ma_mon && existing.id_to_hoc !== sec.id_to_hoc) {
        demoRegisteredIds.delete(existingId);
        existing.sl_cl = Math.min(existing.sl_cp, existing.sl_cl + 1);
        existing.sl_dk = Math.max(0, existing.sl_dk - 1);
      }
    }
    demoRegisteredIds.add(sec.id_to_hoc);
    sec.sl_cl = Math.max(0, sec.sl_cl - 1);
    sec.sl_dk = Math.min(sec.sl_cp, sec.sl_dk + 1);
    return {
      success: true,
      message: `Đăng ký thành công ${sec.ten_mon} (Nhóm ${sec.nhom_to}) [Demo]`,
    };
  } else {
    if (demoRegisteredIds.has(sec.id_to_hoc)) {
      demoRegisteredIds.delete(sec.id_to_hoc);
      sec.sl_cl = Math.min(sec.sl_cp, sec.sl_cl + 1);
      sec.sl_dk = Math.max(0, sec.sl_dk - 1);
    }
    return {
      success: true,
      message: `Đã hủy học phần ${sec.ten_mon} (Nhóm ${sec.nhom_to}) [Demo]`,
    };
  }
}
