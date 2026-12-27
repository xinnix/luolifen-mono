/**
 * 人员主档 / 企微登录单测用的内存仓库假实现（不连库）。
 * 支持 findOneBy / find / findOne / save / update（含 TypeORM In 与数组 where）。
 */
export function createFakeRepo(initial: any[] = []) {
  const rows = initial.map(r => ({ ...r }));
  let nextId = Math.max(0, ...rows.map(r => Number(r.id) || 0)) + 1;
  const calls: any = { find: [], findOneBy: [], findOne: [], save: [], update: [] };
  const matchVal = (rowVal: any, condVal: any): boolean => {
    if (condVal && typeof condVal === 'object') {
      if (Array.isArray(condVal._value)) {
        return condVal._value
          .map((v: any) => String(v))
          .includes(String(rowVal ?? ''));
      }
      if ('_value' in condVal) {
        return matchVal(rowVal, condVal._value);
      }
      if (condVal instanceof Date) {
        return new Date(rowVal).getTime() === condVal.getTime();
      }
    }
    return String(rowVal ?? '') === String(condVal ?? '');
  };
  const matchesWhere = (row: any, where: any): boolean => {
    if (!where) return true;
    if (Array.isArray(where)) {
      return where.some((w: any) => matchesWhere(row, w));
    }
    return Object.keys(where).every(k => matchVal(row[k], where[k]));
  };
  const repo: any = {
    _rows: rows,
    _calls: calls,
    find: async (opts: any = {}) => {
      calls.find.push(opts);
      return rows
        .filter(r => matchesWhere(r, opts.where))
        .map(r => ({ ...r }));
    },
    findOneBy: async (where: any) => {
      calls.findOneBy.push(where);
      const hit = rows.find(r => matchesWhere(r, where));
      return hit ? { ...hit } : null;
    },
    findBy: async (where: any) => {
      calls.find.push({ where });
      return rows
        .filter(r => matchesWhere(r, where))
        .map(r => ({ ...r }));
    },
    findOne: async (opts: any = {}) => {
      calls.findOne.push(opts);
      const hit = rows.find(r => matchesWhere(r, opts?.where));
      return hit ? { ...hit } : null;
    },
    save: async (data: any) => {
      calls.save.push(data);
      if (data && data.id != null) {
        const idx = rows.findIndex(r => Number(r.id) === Number(data.id));
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...data };
          return { ...rows[idx] };
        }
        const created = { ...data };
        rows.push(created);
        return { ...created };
      }
      const created = { ...data, id: nextId++ };
      rows.push(created);
      return { ...created };
    },
    update: async (cond: any, data: any) => {
      calls.update.push({ cond, data });
      let affected = 0;
      for (const r of rows) {
        if (matchesWhere(r, cond)) {
          Object.assign(r, data);
          affected++;
        }
      }
      return { affected };
    },
    insert: async (data: any) => repo.save(data),
    delete: async (cond: any) => {
      calls.update.push({ cond, data: '__delete__' });
      let affected = 0;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (matchesWhere(rows[i], cond)) {
          rows.splice(i, 1);
          affected++;
        }
      }
      return { affected };
    },
  };
  return repo;
}
