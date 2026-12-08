import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import { refreshStaffBadge } from "/@/state/staff-badge";
import { refreshNewsBadge } from "/@/state/news-badge";

/** 页面级角标刷新：切 tab 触发 onShow，下拉触发 onPullDownRefresh。 */
export function useStaffBadgeRefresh(extraRefresh?: () => Promise<void> | void) {
	async function run() {
		await Promise.all([
			refreshStaffBadge().catch(() => 0),
			refreshNewsBadge().catch(() => 0),
			extraRefresh ? Promise.resolve(extraRefresh()).catch(() => undefined) : Promise.resolve(),
		]);
	}
	onShow(() => {
		void run();
	});
	onPullDownRefresh(async () => {
		try {
			await run();
		} finally {
			uni.stopPullDownRefresh();
		}
	});
}
