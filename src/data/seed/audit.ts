/** 示範稽核紀錄：依問卷生命週期與少量使用者異動產生，時間與問卷資料一致。 */
import type { AuditLog, Department, User } from '../../domain/types';
import { AuditAction, AuditTargetType } from '../../domain/types';
import type { TimeHelpers } from './content';
import type { BuiltSurvey } from './dsl';
import { ADMIN_IDS } from './people';

export function generateAuditLogs(
  built: readonly BuiltSurvey[],
  users: readonly User[],
  departments: readonly Department[],
  t: TimeHelpers,
): AuditLog[] {
  const [admin] = ADMIN_IDS;
  const logs: Omit<AuditLog, 'id'>[] = [];
  const log = (
    actorId: string,
    action: AuditAction,
    targetType: AuditLog['targetType'],
    targetId: string,
    description: string,
    createdAt: string,
  ) => logs.push({ actorId, action, targetType, targetId, description, createdAt });

  for (const b of built) {
    const s = b.survey;
    if (s.isTemplate) continue;
    const label = `「${s.title}」`;
    log(s.ownerId, AuditAction.SurveyCreated, AuditTargetType.Survey, s.id, `建立問卷${label}`, s.createdAt);
    if (b.publishedAt) log(s.ownerId, AuditAction.SurveyPublished, AuditTargetType.Survey, s.id, `發佈問卷${label}`, b.publishedAt);
    if (b.closedAt) log(s.ownerId, AuditAction.SurveyClosed, AuditTargetType.Survey, s.id, `關閉問卷${label}`, b.closedAt);
    if (b.archivedAt) log(admin, AuditAction.SurveyArchived, AuditTargetType.Survey, s.id, `封存問卷${label}`, b.archivedAt);
  }

  const deptName = (id: string): string => departments.find((d) => d.id === id)?.name ?? id;
  const promoted = users.find((u) => u.id === 'u-des-3');
  if (promoted) {
    log(admin, AuditAction.UserRoleChanged, AuditTargetType.User, promoted.id,
      `將使用者「${promoted.name}」的角色由 Respondent 調整為 Designer`, t.at(-120, 10, 5));
  }
  const moved = users.find((u) => u.id === 'u-res-05');
  if (moved) {
    log(admin, AuditAction.UserDepartmentChanged, AuditTargetType.User, moved.id,
      `將使用者「${moved.name}」的部門調整為「${deptName(moved.departmentId)}」`, t.at(-45, 14, 40));
  }

  logs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return logs.map((l, i) => ({ id: `a-${String(i + 1).padStart(3, '0')}`, ...l }));
}
