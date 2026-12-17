import type {
  AuditLog, Department, Participation, Response, Survey, User,
} from '../domain/types';
import type { Meta } from './MetaStore';
import { MetaStore } from './MetaStore';
import { OverlayRepository } from './OverlayRepository';
import type { SeedData } from './seed/generate';
import type { StorageAdapter } from './StorageAdapter';

export interface Repositories {
  meta: Meta;
  metaStore: MetaStore;
  surveys: OverlayRepository<Survey>;
  responses: OverlayRepository<Response>;
  participations: OverlayRepository<Participation>;
  users: OverlayRepository<User>;
  departments: OverlayRepository<Department>;
  auditLogs: OverlayRepository<AuditLog>;
}

export const participationId = (p: Pick<Participation, 'surveyId' | 'userId'>): string =>
  `${p.surveyId}:${p.userId}`;

/**
 * 以示範資料（記憶體）為基底建立各集合的 OverlayRepository。
 * 建立過程只讀取，不寫入（P1–P3）。
 */
export function createRepositories(adapter: StorageAdapter, demo: SeedData): Repositories {
  const metaStore = new MetaStore(adapter, demo.meta);
  const overlay = <T>(name: string, getId: (item: T) => string, base: readonly T[]) =>
    new OverlayRepository<T>({ adapter, name, getId, getBase: () => base, metaStore });

  return {
    meta: demo.meta,
    metaStore,
    surveys: overlay<Survey>('surveys', (s) => s.id, demo.surveys),
    responses: overlay<Response>('responses', (r) => r.id, demo.responses),
    participations: overlay<Participation>('participations', participationId, demo.participations),
    users: overlay<User>('users', (u) => u.id, demo.users),
    departments: overlay<Department>('departments', (d) => d.id, demo.departments),
    auditLogs: overlay<AuditLog>('auditLogs', (a) => a.id, demo.auditLogs),
  };
}
