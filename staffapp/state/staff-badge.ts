import { ref } from "vue";
import { MOCK } from "/@/config/mock";
import { mallStaffTasksMeta } from "/@/cool/service/mall";

/** 任务角标：真接口 PENDING 列表数量；接口未上线时为 0，不用演示数兜底。 */
export const staffBadge = ref(0);

let inflight: Promise<number> | null = null;

export function setStaffBadge(count: number) {
	const n = Number(count);
	staffBadge.value = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 切 tab 与下拉时刷新；并发请求合并，失败不保留旧角标。 */
export function refreshStaffBadge(): Promise<number> {
	if (inflight) return inflight;
	inflight = (async () => {
		let count = 0;
		if (MOCK) {
			const demo = await import("/@/mock/context");
			count = demo.pendingCount();
		} else {
			const result = await mallStaffTasksMeta("PENDING");
			count = result.total;
		}
		setStaffBadge(count);
		return staffBadge.value;
	})()
		.catch(() => {
			staffBadge.value = 0;
			return 0;
		})
		.finally(() => {
			inflight = null;
		});
	return inflight;
}
