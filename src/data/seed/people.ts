/** 固定資料：部門與使用者。與種子、基準日無關，每次載入完全相同。 */
import type { Department, User } from '../../domain/types';
import { Role } from '../../domain/types';
import { createRng } from './prng';

export const DEPT = {
  hr: 'd-hr',
  it: 'd-it',
  sales: 'd-sales',
  cs: 'd-cs',
  admin: 'd-admin',
} as const;

export const departments: Department[] = [
  { id: DEPT.hr, name: '人資部' },
  { id: DEPT.it, name: '資訊部' },
  { id: DEPT.sales, name: '業務部' },
  { id: DEPT.cs, name: '客服部' },
  { id: DEPT.admin, name: '行政部' },
];

export const ADMIN_IDS = ['u-admin-1', 'u-admin-2', 'u-admin-3'] as const;
export const DESIGNER_IDS = ['u-des-1', 'u-des-2', 'u-des-3'] as const;

/** 填答者人數：部門人數不均，客服部只有 2 人（用來觸發匿名保護） */
const RESPONDENT_COUNTS: [string, number][] = [
  [DEPT.hr, 9],
  [DEPT.it, 17],
  [DEPT.sales, 21],
  [DEPT.cs, 2],
  [DEPT.admin, 11],
];

const SURNAMES = [
  '陳', '林', '黃', '張', '李', '王', '吳', '劉', '蔡', '楊', '許', '鄭', '謝', '郭', '洪',
  '曾', '邱', '廖', '賴', '徐', '周', '葉', '蘇', '莊', '呂', '江', '何', '蕭', '羅', '高',
];

const GIVEN_NAMES = [
  '雅婷', '承翰', '怡君', '家豪', '佩珊', '宗翰', '淑芬', '俊傑', '美玲', '冠宇',
  '詩涵', '建宏', '郁婷', '柏翰', '心怡', '志明', '雅筑', '彥廷', '思穎', '嘉慧',
  '宜庭', '哲維', '婉婷', '昱廷', '慧君', '政翰', '靜怡', '品妍', '秉叡', '惠雯',
  '子軒', '欣怡', '偉誠', '玉婷', '信宏', '佳蓉', '紹華', '麗華', '家瑜', '育銘',
  '怡萱', '承恩', '詠晴', '博文', '怡伶', '士豪', '曉薇', '浩然', '芷若', '明哲',
  '依婷', '駿宇', '佩君', '國豪', '珮瑜', '立婷', '書豪', '雅雯', '宥辰', '蕙如',
];

function makeUsers(): User[] {
  // 使用固定種子，姓名組合與種子/基準日無關
  const rng = createRng(20240601);
  const usedNames = new Set<string>();
  const nextName = (): string => {
    for (;;) {
      const name = rng.pick(SURNAMES) + rng.pick(GIVEN_NAMES);
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
  };
  const users: User[] = [];
  const add = (id: string, role: User['role'], departmentId: string) => {
    users.push({
      id,
      name: nextName(),
      email: `${id.replace(/^u-/, '')}@surveyhub.example`,
      role,
      departmentId,
    });
  };

  add('u-admin-1', Role.Admin, DEPT.hr);
  add('u-admin-2', Role.Admin, DEPT.it);
  add('u-admin-3', Role.Admin, DEPT.admin);
  add('u-des-1', Role.Designer, DEPT.hr);
  add('u-des-2', Role.Designer, DEPT.it);
  add('u-des-3', Role.Designer, DEPT.sales);

  let n = 0;
  for (const [deptId, count] of RESPONDENT_COUNTS) {
    for (let i = 0; i < count; i++) {
      n++;
      add(`u-res-${String(n).padStart(2, '0')}`, Role.Respondent, deptId);
    }
  }
  return users;
}

export const users: User[] = makeUsers();

export const respondents: User[] = users.filter((u) => u.role === Role.Respondent);

export function respondentsOf(departmentIds: readonly string[]): User[] {
  return respondents.filter((u) => departmentIds.includes(u.departmentId));
}
