import type { StaffForma } from "./staff-roles";

/**
 * 首页「本店健康」请求门控：只有会渲染本店健康卡的形态才请求。
 * - manager（STORE）：店长看本店健康度；
 * - trainer（SELF + guide）：美导绑定门店后按辖区视角看本店健康度；
 * - beautician / owner / 未知（HQ）：不请求（美容师未绑门店会 403，经销商看板由 guide-overview 驱动）。
 */
export function shouldLoadStoreHealth(forma: StaffForma): boolean {
	return forma === "manager" || forma === "trainer";
}

/**
 * 首页「经销商看板」请求门控：仅经销商负责人（DEALER）消费 guide-overview/stores 汇总。
 */
export function shouldLoadGuideStores(forma: StaffForma): boolean {
	return forma === "owner";
}

export interface GuardedRequestOptions<T> {
	/** 发起请求时捕获的序号 */
	seq: number;
	/** 读取当前最新序号（today.vue 中为 () => requestSeq） */
	getCurrentSeq: () => number;
	request: () => Promise<T>;
	onSuccess: (result: T) => void;
	onFailure?: () => void;
}

/**
 * 首页静默请求：带 requestSeq 防串号，成功/失败都只在序号仍为最新时回调；
 * 拒绝一律吞掉（不弹 toast），由调用方在 onFailure 中置空对应 ref。
 */
export function runGuardedRequest<T>(options: GuardedRequestOptions<T>): Promise<void> {
	const { seq, getCurrentSeq, request, onSuccess, onFailure } = options;
	return Promise.resolve()
		.then(() => request())
		.then(
			(res) => {
				if (seq !== getCurrentSeq()) return;
				onSuccess(res);
			},
			() => {
				if (seq !== getCurrentSeq()) return;
				onFailure?.();
			}
		);
}
