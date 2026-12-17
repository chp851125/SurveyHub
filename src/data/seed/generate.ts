/**
 * 示範資料產生器：同一組（種子, 基準日）永遠產生完全相同的資料。
 * 純函式，不碰任何儲存（P1）；不使用 Math.random、Date.now 或 generateId。
 */
import type { AuditLog, Department, Participation, Response, Survey, User } from '../../domain/types';
import { generateAuditLogs } from './audit';
import { makeTime } from './content';
import { buildSurvey } from './dsl';
import type { BuiltSurvey } from './dsl';
import { departments, users } from './people';
import { generateSurveyResponses } from './responses';
import { buildSurveyDefs } from './surveyDefs';

export interface SeedMeta {
  seed: number;
  /** 基準日（yyyy-MM-ddT00:00:00） */
  baseDate: string;
}

export interface SeedData {
  meta: SeedMeta;
  departments: Department[];
  users: User[];
  /** 含系統範本（isTemplate） */
  surveys: Survey[];
  responses: Response[];
  participations: Participation[];
  auditLogs: AuditLog[];
}

export const DEFAULT_SEED = 20260601;

export function generateSeedData(seed: number, baseDate: string): SeedData {
  const t = makeTime(baseDate);
  const built: BuiltSurvey[] = buildSurveyDefs(t).map(buildSurvey);

  const responses: Response[] = [];
  const participations: Participation[] = [];
  for (const b of built) {
    const r = generateSurveyResponses(b, seed, baseDate);
    responses.push(...r.responses);
    participations.push(...r.participations);
  }

  return {
    meta: { seed, baseDate },
    departments: departments.map((d) => ({ ...d })),
    users: users.map((u) => ({ ...u })),
    surveys: built.map((b) => b.survey),
    responses,
    participations,
    auditLogs: generateAuditLogs(built, users, departments, t),
  };
}
