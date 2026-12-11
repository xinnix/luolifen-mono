import { ref } from "vue";
import { MOCK } from "/@/config/mock";
import { mallStaffTasksMeta } from "/@/cool/service/mall";

/** 任务角标：真接口 PENDING 列表数量；接口未上线时为 0，不用演示数兜底。 */
export const staffBadge = ref(0);

let inflight: Promise<number> | null = null;
// 会话代际：账号切换时递增，旧会话在途刷新的结果直接丢弃不写回
let generation = 0;

export function setStaffBadge(count: number) {
	const n = Number(count);
	staffBadge.value = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * 账号切换时重置：模块级 ref 跨 reLaunch 残留旧账号数值，首屏会闪旧值；
 * 同时作废在途刷新，防止旧会话的迟到结果把刚清零的角标写回旧值。
 */
export function resetStaffBadge() {
	generation += 1;
	inflight = null;
	staffBadge.value = 0;
}

/** 切 tab 与下拉时刷新；并发请求合并，失败不保留旧角标。 */
export function refreshStaffBadge(): Promise<number> {
	if (inflight) return inflight;
	const gen = generation;
	inflight = (async () => {
		let count = 0;
		if (MOCK) {
			const demo = await import("/@/mock/context");
			count = demo.pendingCount();
		} else {
			const result = await mallStaffTasksMeta("PENDING");
			count = result.total;
		}
		return count;
	})()
		.then((count) => {
			if (gen === generation) setStaffBadge(count);
			return staffBadge.value;
		})
		.catch(() => {
			if (gen === generation) staffBadge.value = 0;
			return 0;
		})
		.finally(() => {
			// 代际已变说明 inflight 已被 reset 清空（或已被新代际刷新占用），不动它
			if (gen === generation) inflight = null;
		});
	return inflight;
}
