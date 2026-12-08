import { ref } from "vue";
import { MOCK } from "/@/config/mock";
import { mallStaffInfoUnreadCount } from "/@/cool/service/mall";

/** 资讯角标：真接口未读数；接口未上线时为 0，不用演示数兜底。 */
export const newsBadge = ref(0);

let inflight: Promise<number> | null = null;

export function setNewsBadge(count: number) {
	const n = Number(count);
	newsBadge.value = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 切 tab 与下拉时刷新；并发请求合并，失败不保留旧角标。 */
export function refreshNewsBadge(): Promise<number> {
	if (inflight) return inflight;
	inflight = (async () => {
		let count = 0;
		if (MOCK) {
			const demo = await import("/@/mock/context");
			count = demo.unreadNewsCount();
		} else {
			count = await mallStaffInfoUnreadCount();
		}
		setNewsBadge(count);
		return newsBadge.value;
	})()
		.catch(() => {
			newsBadge.value = 0;
			return 0;
		})
		.finally(() => {
			inflight = null;
		});
	return inflight;
}
