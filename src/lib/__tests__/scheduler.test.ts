import { describe, expect, it } from 'vitest';
import type { RawKqDkmh, RawToHoc, ScheduledPlan, ScheduledPlanItem } from '../../types/dkmh';
import {
  buildManualPlanItem,
  expirePlan,
  isWindowExpired,
  orderPlanItems,
  resolveSection,
  runPlanPass,
  suggestOpenAt,
} from '../scheduler';
import { interpretSubmitResponse, type RegistrationState, type SubmitResult } from '../portalClient';

function sec(p: Partial<RawToHoc> & { id_to_hoc: string; ma_mon: string; nhom_to: string }): RawToHoc {
  return {
    id_mon: p.ma_mon,
    so_tc: 3,
    sl_cp: 60,
    sl_dk: 10,
    sl_cl: 50,
    enable: true,
    is_dk: false,
    tkb: 'Thứ 2,tiết 1->3,Ph A,GV X,05/01/27 đến 26/01/27',
    ...p,
  } as RawToHoc;
}

function kq(s: RawToHoc): RawKqDkmh {
  return { id_kqdk: 'k-' + s.id_to_hoc, ngay_dang_ky: '2026-12-17', enable_xoa: true, to_hoc: { ...s, is_dk: true } };
}

function item(p: Partial<ScheduledPlanItem> & Pick<ScheduledPlanItem, 'action' | 'ma_mon'>): ScheduledPlanItem {
  return {
    key: `${p.action}-${p.ma_mon}`,
    subjectKey: p.ma_mon,
    ten_mon: p.ma_mon,
    so_tc: 3,
    status: 'pending',
    attempts: 0,
    ...p,
  };
}

function plan(items: ScheduledPlanItem[], extra: Partial<ScheduledPlan> = {}): ScheduledPlan {
  return {
    id: 'p1',
    scopeKey: 'sv1',
    hocKy: 'HK2',
    label: 'test',
    createdAt: 0,
    openAt: 1_000,
    waitWindowMin: 30,
    maxAttemptsPerItem: 3,
    authorizedAt: 1,
    status: 'armed',
    items,
    log: [],
    ...extra,
  };
}

const A1 = sec({ id_to_hoc: 'a1', ma_mon: 'A', nhom_to: '01' });
const A2 = sec({ id_to_hoc: 'a2', ma_mon: 'A', nhom_to: '02' });
const B1 = sec({ id_to_hoc: 'b1', ma_mon: 'B', nhom_to: '01' });
const C1 = sec({ id_to_hoc: 'c1', ma_mon: 'C', nhom_to: '01' });
const C2FULL = sec({ id_to_hoc: 'c2', ma_mon: 'C', nhom_to: '02', sl_cl: 0, sl_dk: 60 });

function makeDeps(state: Partial<RegistrationState>, submitImpl?: (id: string, checked: boolean) => SubmitResult) {
  const calls: { id: string; checked: boolean }[] = [];
  return {
    calls,
    deps: {
      loadState: async (): Promise<RegistrationState> => ({
        open: true,
        sections: [],
        subjectNames: {},
        registered: [],
        rateLimitMinIntervalSec: 0,
        ...state,
      }),
      submit: async (id: string, checked: boolean) => {
        calls.push({ id, checked });
        return submitImpl ? submitImpl(id, checked) : { success: true, message: 'OK' };
      },
      sleep: async () => {},
      now: () => 5_000,
    },
  };
}

describe('scheduler helpers', () => {
  it('suggests the next 06:00', () => {
    const base = new Date(2026, 11, 23, 14, 45).getTime();
    expect(new Date(suggestOpenAt(base)).toString()).toBe(new Date(2026, 11, 24, 6, 0).toString());
    const early = new Date(2026, 11, 24, 3, 0).getTime();
    expect(new Date(suggestOpenAt(early)).toString()).toBe(new Date(2026, 11, 24, 6, 0).toString());
  });

  it('orders drop -> swap -> add', () => {
    const ordered = orderPlanItems([
      item({ action: 'add', ma_mon: 'X' }),
      item({ action: 'drop', ma_mon: 'Y' }),
      item({ action: 'swap', ma_mon: 'Z' }),
    ]);
    expect(ordered.map((i) => i.action)).toEqual(['drop', 'swap', 'add']);
  });

  it('resolves sections by id first, then by subject + group ignoring leading zeros', () => {
    expect(resolveSection({ id_to_hoc: 'a2', nhom_to: '99' }, 'A', [A1, A2])?.id_to_hoc).toBe('a2');
    expect(resolveSection({ nhom_to: '2' }, 'A', [A1, A2])?.id_to_hoc).toBe('a2');
    expect(resolveSection({ id_to_hoc: 'gone', nhom_to: '01' }, 'A', [A1, A2])?.id_to_hoc).toBe('a1');
    expect(resolveSection({ nhom_to: '05' }, 'A', [A1, A2])).toBeNull();
  });

  it('builds manual items as swap when the subject is already registered', () => {
    const reg = [{ ...A1, ten_mon: 'Môn A', so_tc_num: 3 }];
    expect(buildManualPlanItem({ ma_mon: 'A', nhom_to: '02', registered: reg }).action).toBe('swap');
    expect(buildManualPlanItem({ ma_mon: 'B', nhom_to: '01', registered: reg }).action).toBe('add');
  });

  it('expires plans after the waiting window', () => {
    const p = plan([item({ action: 'add', ma_mon: 'B', target: { nhom_to: '01' } })], { status: 'waiting_open' });
    expect(isWindowExpired(p, 1_000 + 29 * 60_000)).toBe(false);
    expect(isWindowExpired(p, 1_000 + 31 * 60_000)).toBe(true);
    const e = expirePlan(p, 99);
    expect(e.status).toBe('expired');
    expect(e.items[0].status).toBe('failed');
  });
});

describe('runPlanPass', () => {
  it('waits while the portal is closed and does not submit anything', async () => {
    const { deps, calls } = makeDeps({ open: false, message: 'Ngoài thời gian đăng ký' });
    const p = await runPlanPass(plan([item({ action: 'add', ma_mon: 'B', target: { nhom_to: '01' } })]), deps);
    expect(p.status).toBe('waiting_open');
    expect(calls).toHaveLength(0);
  });

  it('executes drop, swap and add in order once the portal opens', async () => {
    const { deps, calls } = makeDeps({ sections: [A1, A2, B1, C1], registered: [kq(A1), kq(C1)] });
    const p = await runPlanPass(
      plan([
        item({ action: 'add', ma_mon: 'B', target: { id_to_hoc: 'b1', nhom_to: '01' } }),
        item({ action: 'swap', ma_mon: 'A', target: { id_to_hoc: 'a2', nhom_to: '02' }, previous: { id_to_hoc: 'a1', nhom_to: '01' } }),
        item({ action: 'drop', ma_mon: 'C', previous: { id_to_hoc: 'c1', nhom_to: '01' } }),
      ]),
      deps
    );
    expect(calls).toEqual([
      { id: 'c1', checked: false },
      { id: 'a2', checked: true },
      { id: 'b1', checked: true },
    ]);
    expect(p.status).toBe('completed');
    expect(p.items.every((i) => i.status === 'success')).toBe(true);
  });

  it('skips items that are already in the registration result', async () => {
    const { deps, calls } = makeDeps({ sections: [A1, A2], registered: [kq(A2)] });
    const p = await runPlanPass(
      plan([item({ action: 'swap', ma_mon: 'A', target: { id_to_hoc: 'a2', nhom_to: '02' } })]),
      deps
    );
    expect(calls).toHaveLength(0);
    expect(p.items[0].status).toBe('skipped');
    expect(p.status).toBe('completed');
  });

  it('keeps retrying full sections and fails after maxAttempts', async () => {
    const { deps, calls } = makeDeps({ sections: [C1, C2FULL], registered: [kq(C1)] });
    let p = plan([item({ action: 'swap', ma_mon: 'C', target: { id_to_hoc: 'c2', nhom_to: '02' } })]);
    p = await runPlanPass(p, deps);
    expect(p.status).toBe('running');
    expect(p.items[0].status).toBe('pending');
    p = await runPlanPass(p, deps);
    p = await runPlanPass(p, deps);
    expect(p.items[0].status).toBe('failed');
    expect(p.status).toBe('failed');
    expect(calls).toHaveLength(0);
  });

  it('resolves manual items by subject code + group at opening time', async () => {
    const { deps, calls } = makeDeps({ sections: [A1, A2], registered: [kq(A1)] });
    const p = await runPlanPass(plan([item({ action: 'swap', ma_mon: 'A', target: { nhom_to: '2' } })]), deps);
    expect(calls).toEqual([{ id: 'a2', checked: true }]);
    expect(p.status).toBe('completed');
  });

  it('reports partial when some submissions fail with business errors', async () => {
    const { deps } = makeDeps({ sections: [A1, B1], registered: [] }, (id) =>
      id === 'b1' ? { success: false, message: 'Trùng lịch' } : { success: true, message: 'OK' }
    );
    let p = plan([
      item({ action: 'add', ma_mon: 'A', target: { id_to_hoc: 'a1', nhom_to: '01' } }),
      item({ action: 'add', ma_mon: 'B', target: { id_to_hoc: 'b1', nhom_to: '01' } }),
    ]);
    for (let i = 0; i < 3; i++) p = await runPlanPass(p, deps);
    expect(p.items.find((i) => i.ma_mon === 'A')?.status).toBe('success');
    expect(p.items.find((i) => i.ma_mon === 'B')?.status).toBe('failed');
    expect(p.status).toBe('partial');
  });
});

describe('interpretSubmitResponse', () => {
  it('treats is_choose + is_thanh_cong as an already-saved registration', () => {
    const r = interpretSubmitResponse(
      { code: 200, message: 'Trùng lịch, bạn có muốn giữ?', data: { is_choose: true, is_thanh_cong: true } },
      true
    );
    expect(r.success).toBe(true);
    expect(r.needsChoiceConfirm).toBe(true);
  });

  it('reports portal errors', () => {
    expect(interpretSubmitResponse({ code: 200, data: { is_thanh_cong: false, thong_bao_loi: 'Hết chỗ' } }, true)).toMatchObject({
      success: false,
      message: 'Hết chỗ',
    });
    expect(interpretSubmitResponse(null, true).success).toBe(false);
  });
});
