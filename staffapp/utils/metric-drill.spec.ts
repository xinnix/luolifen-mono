import { describe, expect, it } from "vitest";
import pagesJson from "/@/pages.json";
import { resolveMetricDrill } from "/@/utils/metric-drill";
import { ROLE_DATA } from "/@/mock/experience/fixtures";

/** 校验目标 url 的页面路径都已在 pages.json 注册（含分包）。 */
function registeredPagePaths(): Set<string> {
	const out = new Set<string>();
	for (const p of (pagesJson as any).pages || []) {
		out.add(String(p.path || ""));
	}
	for (const sp of (pagesJson as any).subPackages || []) {
		const root = String(sp.root || "").replace(/\/$/, "");
		for (const p of sp.pages || []) {
			out.add(`${root}/${String(p.path || "")}`);
		}
	}
	return out;
}

function pathOfUrl(url: string): string {
	return url.split("?")[0].replace(/^\/+/, "");
}

describe("resolveMetricDrill 体验模式指标下钻映射", () => {
	const cases: Array<{
		role: string;
		key: string;
		url: string;
		relaunch?: boolean;
	}> = [
		// 总部
		{ role: "hq", key: "store_count", url: "/pages/store/health" },
		{ role: "hq", key: "active_guides", url: "/pages/guide/list" },
		{ role: "hq", key: "guide_visit_rate", url: "/pages/guide/list" },
		{ role: "hq", key: "store_red", url: "/pages/store/health?grade=RED" },
		// 美导
		{ role: "guide", key: "performance_amount", url: "/pages/metric/detail?type=performance" },
		{ role: "guide", key: "performance_count", url: "/pages/metric/detail?type=performance" },
		{ role: "guide", key: "visit_rate", url: "/pages/metric/detail?type=visits" },
		// 店长
		{ role: "manager", key: "store_sales", url: "/pages/metric/detail?type=store-sales" },
		{ role: "manager", key: "visit_rate", url: "/pages/metric/detail?type=visits" },
		{ role: "manager", key: "low_stock", url: "/pages/metric/detail?type=low-stock" },
		// 美容师
		{ role: "expert", key: "points_balance", url: "/pages/points/index" },
		{ role: "expert", key: "today_sales", url: "/pages/metric/detail?type=today-sales" },
		{ role: "expert", key: "visit_todo", url: "/pages/index/tasks", relaunch: true },
		// 经销商（可选覆盖）
		{ role: "dealer", key: "guides", url: "/pages/guide/list" },
		{ role: "dealer", key: "visit_rate", url: "/pages/guide/list" },
		{ role: "dealer", key: "stores", url: "/pages/store/health" },
		{ role: "dealer", key: "store_red", url: "/pages/store/health?grade=RED" },
	];

	it.each(cases)("$role / $key → $url", ({ role, key, url, relaunch }) => {
		const target = resolveMetricDrill(role, key);
		expect(target).not.toBeNull();
		expect(target!.url).toBe(url);
		expect(!!target!.relaunch).toBe(!!relaunch);
	});

	it("未知 key / 空 key / 空角色 / 未知角色返回 null", () => {
		expect(resolveMetricDrill("hq", "not_exists")).toBeNull();
		expect(resolveMetricDrill("guide", "")).toBeNull();
		expect(resolveMetricDrill("guide", undefined as any)).toBeNull();
		expect(resolveMetricDrill("", "store_count")).toBeNull();
		expect(resolveMetricDrill(null as any, "store_count")).toBeNull();
		expect(resolveMetricDrill("unknown-role", "store_count")).toBeNull();
	});

	it("未知 key 不会误命中其他角色同名 key 的路由", () => {
		// visit_rate 在 guide/manager/dealer 有映射，但在 hq / expert 不应命中
		expect(resolveMetricDrill("hq", "visit_rate")).toBeNull();
		expect(resolveMetricDrill("expert", "visit_rate")).toBeNull();
		expect(resolveMetricDrill("guide", "store_sales")).toBeNull();
	});

	it("beautician 别名按 expert 解析", () => {
		expect(resolveMetricDrill("beautician", "today_sales")?.url).toBe(
			"/pages/metric/detail?type=today-sales"
		);
	});

	it("所有下钻目标页面均已在 pages.json 注册", () => {
		const registered = registeredPagePaths();
		const targets: string[] = [];
		for (const role of ["hq", "dealer", "guide", "manager", "expert"]) {
			for (const key of [
				"store_count",
				"active_guides",
				"guide_visit_rate",
				"store_red",
				"performance_amount",
				"performance_count",
				"visit_rate",
				"store_sales",
				"low_stock",
				"points_balance",
				"today_sales",
				"visit_todo",
				"guides",
				"stores",
			]) {
				const target = resolveMetricDrill(role, key);
				if (target) targets.push(target.url);
			}
		}
		expect(targets.length).toBeGreaterThan(0);
		for (const url of targets) {
			expect(registered.has(pathOfUrl(url))).toBe(true);
		}
	});

	it("五个体验角色的数据速览指标 key 全部可解析", () => {
		for (const role of ["hq", "dealer", "guide", "manager", "expert"]) {
			const metrics = ROLE_DATA[role].metrics;
			for (const m of metrics) {
				expect(m.key).toBeTruthy();
				expect(resolveMetricDrill(role, m.key)).not.toBeNull();
			}
		}
		expect(ROLE_DATA.hq.metrics).toHaveLength(4);
		expect(ROLE_DATA.guide.metrics).toHaveLength(3);
		expect(ROLE_DATA.manager.metrics).toHaveLength(3);
		expect(ROLE_DATA.expert.metrics).toHaveLength(3);
		expect(ROLE_DATA.dealer.metrics).toEqual([]);
	});
});
