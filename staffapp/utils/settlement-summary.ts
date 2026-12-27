import { MOCK } from "/@/config/mock";
import { mallGetSettlementBatches } from "/@/cool/service/mall";
import { getExperiencePersona, isExperienceActive } from "/@/mock/experience/state";
import type { SettlementBatchSummary } from "./settlement";

/**
 * 分账入口金额卡的会话级汇总缓存：
 * - 数据来源：GET /api/staff/settlement/batches?page=1&pageSize=1 的 summary
 *   （体验模式由 experienceMallRequest 接管，返回本地 mock summary）；
 * - 模块级内存缓存（不落 storage），同一角色会话内只拉一次，并发请求合并；
 * - 请求失败返回 null 且不缓存，调用方保持现有静态文案（不造 0、不报错）。
 */

let cachedKey = "";
let cachedSummary: SettlementBatchSummary | null = null;
let pendingKey = "";
let pendingPromise: Promise<SettlementBatchSummary | null> | null = null;

function summaryCacheKey(roleKey?: string): string {
	if (MOCK) return `mock:${String(roleKey || "guide")}`;
	if (isExperienceActive()) {
		return `exp:${String(getExperiencePersona()?.key || "expert")}`;
	}
	return "real";
}

export async function loadSettlementSummary(options: {
	roleKey?: string;
	force?: boolean;
} = {}): Promise<SettlementBatchSummary | null> {
	const key = summaryCacheKey(options.roleKey);
	if (!options.force) {
		if (cachedSummary && cachedKey === key) return cachedSummary;
		if (pendingPromise && pendingKey === key) return pendingPromise;
	}
	const requestKey = key;
	const holder: { promise?: Promise<SettlementBatchSummary | null> } = {};
	const request = (async () => {
		try {
			let summary: SettlementBatchSummary | null = null;
			if (MOCK) {
				const mod: any = await import("/@/mock/settlement");
				summary = mod.mockSettlementLedgerSummary(options.roleKey) || null;
			} else {
				const result = await mallGetSettlementBatches({ page: 1, pageSize: 1 });
				summary = result.summary || null;
			}
			if (summary) {
				cachedKey = requestKey;
				cachedSummary = summary;
			}
			return summary;
		} catch (e) {
			// 静默失败：不缓存、不造 0，入口卡保持静态副标题
			return null;
		} finally {
			if (pendingPromise === holder.promise) {
				pendingPromise = null;
				pendingKey = "";
			}
		}
	})();
	holder.promise = request;
	pendingKey = requestKey;
	pendingPromise = request;
	return request;
}

/** 退出体验/切换真实账号时清空缓存（避免串角色） */
export function clearSettlementSummaryCache() {
	cachedKey = "";
	cachedSummary = null;
	pendingKey = "";
	pendingPromise = null;
}
