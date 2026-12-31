import { In, Repository } from 'typeorm';
import { WecomOrgDeptMapEntity } from '../entity/dept_map';
import type { DeptMapAdapter } from './sync_engine';

/**
 * 基于 TypeORM 仓库的企微部门映射适配器：
 * - load：一次性读取 dealerId → wecomDeptId 全量映射；
 * - upsert：按 dealerId 幂等写入/更新（已存在且不同则更新 wecomDeptId）；
 * - removeByWecomDeptIds：cleanup 删除企微部门后按企微部门 id 清理映射。
 */
export function createDeptMapAdapter(
  repo: Repository<WecomOrgDeptMapEntity>
): DeptMapAdapter {
  return {
    async load(): Promise<Map<number, number>> {
      const rows = (await repo.find()) || [];
      const map = new Map<number, number>();
      for (const row of rows as any[]) {
        const dealerId = Number(row.dealerId);
        const wecomDeptId = Number(row.wecomDeptId);
        if (
          Number.isFinite(dealerId) &&
          dealerId > 0 &&
          Number.isFinite(wecomDeptId) &&
          wecomDeptId > 0
        ) {
          map.set(dealerId, wecomDeptId);
        }
      }
      return map;
    },

    async upsert(dealerId: number, wecomDeptId: number): Promise<void> {
      const existing = await repo.findOneBy({ dealerId });
      if (existing) {
        if (Number(existing.wecomDeptId) !== Number(wecomDeptId)) {
          await repo.update(
            { id: existing.id },
            { wecomDeptId: Number(wecomDeptId) }
          );
        }
        return;
      }
      await repo.save({
        dealerId: Number(dealerId),
        wecomDeptId: Number(wecomDeptId),
      } as any);
    },

    async removeByWecomDeptIds(wecomDeptIds: number[]): Promise<void> {
      const ids = Array.from(
        new Set(
          (wecomDeptIds || [])
            .map(Number)
            .filter(id => Number.isFinite(id) && id > 0)
        )
      );
      if (ids.length === 0) return;
      await repo.delete({ wecomDeptId: In(ids) });
    },
  };
}

/**
 * 查询一批 dealerId 对应的企微部门映射（开放窗口字典 dealers 用，避免 N+1）
 */
export async function loadDeptMapForDealers(
  repo: Repository<WecomOrgDeptMapEntity>,
  dealerIds: number[]
): Promise<Map<number, number>> {
  const ids = Array.from(
    new Set(
      (dealerIds || []).map(Number).filter(id => Number.isFinite(id) && id > 0)
    )
  );
  const map = new Map<number, number>();
  if (ids.length === 0) return map;
  const rows = (await repo.find({ where: { dealerId: In(ids) } } as any)) || [];
  for (const row of rows as any[]) {
    const dealerId = Number(row.dealerId);
    const wecomDeptId = Number(row.wecomDeptId);
    if (
      Number.isFinite(dealerId) &&
      dealerId > 0 &&
      Number.isFinite(wecomDeptId) &&
      wecomDeptId > 0
    ) {
      map.set(dealerId, wecomDeptId);
    }
  }
  return map;
}
