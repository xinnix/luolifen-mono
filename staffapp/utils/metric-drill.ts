/**
 * 体验模式「数据速览」指标卡下钻映射。
 *
 * 纯函数：给定体验角色与指标 key，返回目标页面；未知 key / 非体验角色返回 null。
 * 产线真实接口不下发 key，因此不会命中任何映射，卡片保持不可点。
 */

export type MetricDrillRole = "hq" | "dealer" | "guide" | "manager" | "expert";

export interface MetricDrillTarget {
	url: string;
	/** true = 使用 uni.reLaunch（底部 tab 页，如任务页），否则 navigateTo */
	relaunch?: boolean;
}

const DRILL_MAP: Record<string, Record<string, MetricDrillTarget>> = {
	hq: {
		store_count: { url: "/pages/store/health" },
		active_guides: { url: "/pages/guide/list" },
		guide_visit_rate: { url: "/pages/guide/list" },
		store_red: { url: "/pages/store/health?grade=RED" },
	},
	guide: {
		performance_amount: { url: "/pages/metric/detail?type=performance" },
		performance_count: { url: "/pages/metric/detail?type=performance" },
		visit_rate: { url: "/pages/metric/detail?type=visits" },
	},
	manager: {
		store_sales: { url: "/pages/metric/detail?type=store-sales" },
		visit_rate: { url: "/pages/metric/detail?type=visits" },
		low_stock: { url: "/pages/metric/detail?type=low-stock" },
	},
	expert: {
		points_balance: { url: "/pages/points/index" },
		today_sales: { url: "/pages/metric/detail?type=today-sales" },
		visit_todo: { url: "/pages/index/tasks", relaunch: true },
	},
	// 经销商四张卡目前由 guideStores summary 渲染并已可点，这里补齐 key 映射备用
	dealer: {
		guides: { url: "/pages/guide/list" },
		visit_rate: { url: "/pages/guide/list" },
		stores: { url: "/pages/store/health" },
		store_red: { url: "/pages/store/health?grade=RED" },
	},
};

const ROLE_ALIAS: Record<string, string> = {
	beautician: "expert",
};

export function resolveMetricDrill(
	role: string | null | undefined,
	key: string | null | undefined
): MetricDrillTarget | null {
	const rawRole = String(role || "").trim();
	const rawKey = String(key || "").trim();
	if (!rawRole || !rawKey) return null;
	const roleKey = ROLE_ALIAS[rawRole] || rawRole;
	const map = DRILL_MAP[roleKey];
	if (!map) return null;
	const target = map[rawKey];
	return target ? { ...target } : null;
}
