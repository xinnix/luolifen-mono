import { ref } from "vue";
import { MOCK } from "/@/config/mock";
import { mallStaffInfoUnreadCount } from "/@/cool/service/mall";

/** 资讯角标：真接口未读数；接口未上线时为 0，不用演示数兜底。 */
export const newsBadge = ref(0);

let inflight: Promise<number> | null = null;
// 会话代际：账号切换时递增，旧会话在途刷新的结果直接丢弃不写回
let generation = 0;

export function setNewsBadge(count: number) {
	const n = Number(count);
	newsBadge.value = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * 账号切换时重置：模块级 ref 跨 reLaunch 残留旧账号数值，首屏会闪旧值；
 * 同时作废在途刷新，防止旧会话的迟到结果把刚清零的角标写回旧值。
 */
export function resetNewsBadge() {
	generation += 1;
	inflight = null;
	newsBadge.value = 0;
}

/** 切 tab 与下拉时刷新；并发请求合并，失败不保留旧角标。 */
export function refreshNewsBadge(): Promise<number> {
	if (inflight) return inflight;
	const gen = generation;
	inflight = (async () => {
		let count = 0;
		if (MOCK) {
			const demo = await import("/@/mock/context");
			count = demo.unreadNewsCount();
		} else {
			count = await mallStaffInfoUnreadCount();
		}
		return count;
	})()
		.then((count) => {
			if (gen === generation) setNewsBadge(count);
			return newsBadge.value;
		})
		.catch(() => {
			if (gen === generation) newsBadge.value = 0;
			return 0;
		})
		.finally(() => {
			// 代际已变说明 inflight 已被 reset 清空（或已被新代际刷新占用），不动它
			if (gen === generation) inflight = null;
		});
	return inflight;
}
