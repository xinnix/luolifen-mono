import { describe, expect, it } from "vitest";
import {
	buildTaskScriptBody,
	defaultAllowedActions,
	defaultResultOptions,
	inferTaskCategory,
	isResultProcessed,
	maskPhone,
	normalizeAllowedActions,
	normalizeResultOptions,
	normalizeTaskCategory,
	normalizeTaskRows,
	normalizeTaskScriptResult,
	payloadFallbackRows,
	resolveActiveScript,
	resolveInitialScript,
	resolveTaskActionPath,
	resolveTaskDetailScript,
	resultLabelOf,
	statusAfterResult,
	taskOutcomeSummary,
} from "./task-detail";

describe("任务分类归一", () => {
	it("normalizeTaskCategory 大小写/空白归一，非法值返回 null", () => {
		expect(normalizeTaskCategory("CUSTOMER")).toBe("CUSTOMER");
		expect(normalizeTaskCategory(" goods ")).toBe("GOODS");
		expect(normalizeTaskCategory("performance")).toBe("PERFORMANCE");
		expect(normalizeTaskCategory("GENERIC")).toBe("GENERIC");
		expect(normalizeTaskCategory("")).toBeNull();
		expect(normalizeTaskCategory(null)).toBeNull();
		expect(normalizeTaskCategory("UNKNOWN")).toBeNull();
	});

	it("优先使用后端下发的 category，即使 kind 看起来像别的分类", () => {
		expect(inferTaskCategory({ category: "GENERIC", kind: "receive" })).toBe("GENERIC");
		expect(inferTaskCategory({ category: "CUSTOMER", kind: "stock" })).toBe("CUSTOMER");
	});

	it("旧后端缺 category 时按 taskType/actionKey/kind 回退", () => {
		expect(inferTaskCategory({ taskType: "PERFORMANCE_DEADLINE", kind: "audit" })).toBe(
			"PERFORMANCE"
		);
		expect(inferTaskCategory({ actionKey: "go_performance" })).toBe("PERFORMANCE");
		expect(inferTaskCategory({ kind: "receive" })).toBe("GOODS");
		expect(inferTaskCategory({ kind: "exception" })).toBe("GOODS");
		expect(inferTaskCategory({ kind: "stock" })).toBe("GOODS");
		expect(inferTaskCategory({ kind: "audit" })).toBe("GOODS");
		expect(inferTaskCategory({ actionKey: "go_stock" })).toBe("GOODS");
		expect(inferTaskCategory({ actionKey: "go_transfer" })).toBe("GOODS");
		expect(inferTaskCategory({ kind: "repurchase" })).toBe("CUSTOMER");
		expect(inferTaskCategory({ kind: "follow" })).toBe("CUSTOMER");
		expect(inferTaskCategory({ customerId: "c1" })).toBe("CUSTOMER");
		expect(inferTaskCategory({ kind: "manage", hasScript: true })).toBe("CUSTOMER");
		expect(inferTaskCategory({ kind: "manage" })).toBe("GENERIC");
		expect(inferTaskCategory({ kind: "material" })).toBe("GENERIC");
		expect(inferTaskCategory({ hasRows: true })).toBe("GOODS");
		expect(inferTaskCategory({})).toBe("GENERIC");
	});
});

describe("allowedActions 按钮显隐", () => {
	it("CUSTOMER 缺省：话术/拨打/会话按条件展示", () => {
		const actions = defaultAllowedActions({
			category: "CUSTOMER",
			canUrge: true,
			hasPhone: true,
			hasExternalUserId: true,
		});
		expect(actions).toEqual({
			complete: true,
			reschedule: true,
			urge: true,
			script: true,
			dial: true,
			chat: true,
		});
	});

	it("SELF 身份默认不显示改期/催办", () => {
		const actions = defaultAllowedActions({
			category: "CUSTOMER",
			canUrge: true,
			hasPhone: true,
			isSelf: true,
		});
		expect(actions.reschedule).toBe(false);
		expect(actions.urge).toBe(false);
		expect(actions.dial).toBe(true);
	});

	it("非 CUSTOMER 缺省不展示话术/拨打/会话", () => {
		const goods = defaultAllowedActions({ category: "GOODS", canUrge: true });
		expect(goods.script).toBe(false);
		expect(goods.dial).toBe(false);
		expect(goods.chat).toBe(false);
		expect(goods.complete).toBe(true);
		expect(goods.reschedule).toBe(true);
		expect(goods.urge).toBe(true);
		const generic = defaultAllowedActions({ category: "GENERIC" });
		expect(generic.script).toBe(false);
		expect(generic.urge).toBe(false);
	});

	it("后端下发 allowedActions 时字段优先，缺失字段按分类兜底", () => {
		const actions = normalizeAllowedActions(
			{ complete: false, reschedule: false, urge: false, script: true, dial: true, chat: true },
			{ category: "GOODS", canUrge: true }
		);
		expect(actions).toEqual({
			complete: false,
			reschedule: false,
			urge: false,
			script: true,
			dial: true,
			chat: true,
		});
		const partial = normalizeAllowedActions(
			{ reschedule: false },
			{ category: "CUSTOMER", canUrge: true, hasPhone: true }
		);
		expect(partial.reschedule).toBe(false);
		expect(partial.script).toBe(true);
		expect(partial.dial).toBe(true);
		const invalid = normalizeAllowedActions("bad", { category: "CUSTOMER", hasPhone: true });
		expect(invalid.script).toBe(true);
		expect(invalid.dial).toBe(true);
	});
});

describe("结果登记选项", () => {
	it("CUSTOMER 默认四项，非 CUSTOMER 默认三项（契约值）", () => {
		expect(defaultResultOptions("CUSTOMER")).toEqual([
			{ value: "NOT_REACHED", label: "未接通" },
			{ value: "CONTACTED", label: "已联系" },
			{ value: "INTERESTED", label: "有意向" },
			{ value: "REPURCHASED", label: "已复购" },
		]);
		for (const category of ["GOODS", "PERFORMANCE", "GENERIC"] as const) {
			expect(defaultResultOptions(category)).toEqual([
				{ value: "IN_PROGRESS", label: "进行中" },
				{ value: "COMPLETED", label: "已完成" },
				{ value: "CANCELLED", label: "已取消" },
			]);
		}
	});

	it("后端下发 resultOptions 优先，去重并过滤非法项，空时回退默认", () => {
		const opts = normalizeResultOptions(
			[
				{ value: "IN_PROGRESS", label: "进行中" },
				{ value: "COMPLETED", label: "已完成" },
				{ value: "IN_PROGRESS", label: "重复" },
				{ value: "", label: "无值" },
				null,
			],
			"GOODS"
		);
		expect(opts).toEqual([
			{ value: "IN_PROGRESS", label: "进行中" },
			{ value: "COMPLETED", label: "已完成" },
		]);
		expect(normalizeResultOptions([], "GOODS")).toHaveLength(3);
		expect(normalizeResultOptions(undefined, "CUSTOMER")).toHaveLength(4);
	});

	it("isResultProcessed：非 CUSTOMER 已完成/已取消锁定，进行中不锁定", () => {
		expect(isResultProcessed("GOODS", "IN_PROGRESS", "PENDING")).toBe(false);
		expect(isResultProcessed("GOODS", "COMPLETED", "DONE")).toBe(true);
		expect(isResultProcessed("GOODS", "CANCELLED", "DISMISSED")).toBe(true);
		expect(isResultProcessed("GENERIC", null, "DONE")).toBe(true);
		expect(isResultProcessed("GOODS", null, "PENDING")).toBe(false);
		// CUSTOMER 不受非顾客结果锁定规则影响
		expect(isResultProcessed("CUSTOMER", "CONTACTED", "DONE")).toBe(false);
	});

	it("statusAfterResult：进行中保持待办，已完成/已取消落终态", () => {
		expect(statusAfterResult("CUSTOMER", "CONTACTED")).toEqual({
			status: "DONE",
			outcome: "CONTACTED",
		});
		expect(statusAfterResult("GOODS", "IN_PROGRESS")).toEqual({
			status: "PENDING",
			outcome: "IN_PROGRESS",
		});
		expect(statusAfterResult("GOODS", "COMPLETED")).toEqual({
			status: "DONE",
			outcome: "COMPLETED",
		});
		expect(statusAfterResult("GOODS", "CANCELLED")).toEqual({
			status: "DISMISSED",
			outcome: "CANCELLED",
		});
	});

	it("结果标签与状态摘要兼容旧中文 outcome", () => {
		expect(resultLabelOf("CUSTOMER", "CONTACTED")).toBe("已联系");
		expect(resultLabelOf("GOODS", "IN_PROGRESS")).toBe("进行中");
		expect(resultLabelOf("GOODS", "COMPLETED", [{ value: "COMPLETED", label: "办结" }])).toBe(
			"办结"
		);
		expect(resultLabelOf("CUSTOMER", "已联系")).toBe("已联系");
		expect(taskOutcomeSummary("GOODS", "PENDING", "IN_PROGRESS")).toBe("进行中");
		expect(taskOutcomeSummary("GOODS", "DONE", null)).toBe("已完成");
		expect(taskOutcomeSummary("GOODS", "DISMISSED", null)).toBe("已取消");
		expect(taskOutcomeSummary("CUSTOMER", "PENDING", null)).toBe("");
	});
});

describe("rows 归一与 payload 兜底", () => {
	it("兼容 {label,value}、[label,value] 与 map 对象", () => {
		expect(
			normalizeTaskRows([
				{ label: "流转单", value: "LY1" },
				["异常", "缺 2 箱"],
				{ k: "门店", v: "西湖店" },
				null,
			])
		).toEqual([
			{ label: "流转单", value: "LY1" },
			{ label: "异常", value: "缺 2 箱" },
			{ label: "门店", value: "西湖店" },
		]);
		expect(normalizeTaskRows({ 流转单: "LY1" })).toEqual([{ label: "流转单", value: "LY1" }]);
		expect(normalizeTaskRows(undefined)).toEqual([]);
	});

	it("payload 回退只取有值的关键字段", () => {
		expect(
			payloadFallbackRows({
				codeValue: "P-001",
				expiryDate: "2026-12-31",
				productName: "",
				nested: { a: 1 },
				unknownKey: "x",
			})
		).toEqual([
			{ label: "登记码", value: "P-001" },
			{ label: "到期日", value: "2026-12-31" },
		]);
	});

	it("maskPhone 脱敏并保留已掩码串", () => {
		expect(maskPhone("13900003027")).toBe("139 **** 3027");
		expect(maskPhone("138 **** 0001")).toBe("138 **** 0001");
		expect(maskPhone("")).toBe("");
	});
});

describe("去处理 actionKey 路由映射", () => {
	it("按契约小写 actionKey 映射到实际页面", () => {
		expect(resolveTaskActionPath("go_transfer")).toBe("/pages/transfer/inBoundList");
		expect(resolveTaskActionPath("go_exception")).toBe("/pages/transfer/returnList");
		expect(resolveTaskActionPath("go_return")).toBe("/pages/transfer/returnList");
		expect(resolveTaskActionPath("go_stock")).toBe("/pages/datapanel/index");
		expect(resolveTaskActionPath("go_reception", { customerId: "c9" })).toBe(
			"/pages/customer/detail?id=c9"
		);
		expect(resolveTaskActionPath("go_customer", { customerId: "c9" })).toBe(
			"/pages/customer/detail?id=c9"
		);
		expect(resolveTaskActionPath("go_customer")).toBe("");
		expect(resolveTaskActionPath("go_performance")).toBe("/pages/performance/register");
		expect(resolveTaskActionPath("go_performance", { codeValue: "P 001" })).toBe(
			"/pages/performance/register?code=P%20001"
		);
	});

	it("兼容旧大写 actionKey 与存量业绩到期任务", () => {
		expect(resolveTaskActionPath("RECEIVE")).toBe("/pages/transfer/inBoundList");
		expect(resolveTaskActionPath("EXCEPTION")).toBe("/pages/transfer/returnList");
		expect(resolveTaskActionPath("STOCK")).toBe("/pages/datapanel/index");
		expect(resolveTaskActionPath("GO_PERFORMANCE", { codeValue: "C1" })).toBe(
			"/pages/performance/register?code=C1"
		);
		// 存量任务 actionKey 仍 go_customer，但 taskType 是业绩登记到期
		expect(
			resolveTaskActionPath("go_customer", {
				taskType: "PERFORMANCE_DEADLINE",
				codeValue: "C2",
				customerId: "u1",
			})
		).toBe("/pages/performance/register?code=C2");
		// 实际短信/AI 白名单键也兼容
		expect(resolveTaskActionPath("go_receive_list")).toBe("/pages/transfer/inBoundList");
		expect(resolveTaskActionPath("go_deliver_list")).toBe("/pages/transfer/outBoundList");
	});

	it("未知 actionKey 返回空串由页面 toast 兜底", () => {
		expect(resolveTaskActionPath("")).toBe("");
		expect(resolveTaskActionPath("go_unknown")).toBe("");
		expect(resolveTaskActionPath(undefined)).toBe("");
	});
});

describe("话术换一版请求/响应", () => {
	it("shift 参数按布尔透传：生成 false、换一版 true", () => {
		expect(buildTaskScriptBody()).toEqual({ shift: false });
		expect(buildTaskScriptBody({})).toEqual({ shift: false });
		expect(buildTaskScriptBody({ shift: true })).toEqual({ shift: true });
	});

	it("归一脚本响应（active/cached/degraded 兜底）", () => {
		expect(
			normalizeTaskScriptResult({
				script: "主话术",
				alt: "备选话术",
				active: "alt",
				cached: true,
				degraded: true,
			})
		).toEqual({
			script: "主话术",
			alt: "备选话术",
			active: "alt",
			cached: true,
			degraded: true,
		});
		expect(normalizeTaskScriptResult({ scriptText: "旧字段" })).toEqual({
			script: "旧字段",
			alt: "",
			active: "main",
			cached: false,
			degraded: false,
		});
		expect(normalizeTaskScriptResult(null)).toEqual({
			script: "",
			alt: "",
			active: "main",
			cached: false,
			degraded: false,
		});
	});

	it("按 active 取展示话术：script 恒主版、alt 恒备版", () => {
		// 换一版切到备版：必须展示 alt
		expect(resolveActiveScript({ script: "主话术", alt: "备选话术", active: "alt" })).toBe(
			"备选话术"
		);
		expect(resolveActiveScript({ script: "主话术", alt: "备选话术", active: "main" })).toBe(
			"主话术"
		);
		// active 缺省/大小写归一
		expect(resolveActiveScript({ script: "主话术", alt: "备选话术" })).toBe("主话术");
		expect(resolveActiveScript({ script: "主话术", alt: "备选话术", active: " ALT " })).toBe(
			"备选话术"
		);
		// 对应版本为空时互相兜底
		expect(resolveActiveScript({ script: "主话术", alt: "", active: "alt" })).toBe("主话术");
		expect(resolveActiveScript({ script: "", alt: "备选话术", active: "main" })).toBe(
			"备选话术"
		);
	});

	it("初始话术按 payload.suggestActive 取激活版本", () => {
		expect(
			resolveInitialScript({
				suggestText: "主话术",
				suggestAlt: "备选话术",
				suggestActive: "alt",
			})
		).toBe("备选话术");
		expect(
			resolveInitialScript({
				suggestText: "主话术",
				suggestAlt: "",
				suggestActive: "alt",
			})
		).toBe("主话术");
		expect(
			resolveInitialScript({
				suggestText: "主话术",
				suggestAlt: "备选话术",
				suggestActive: "main",
			})
		).toBe("主话术");
		// 旧缓存无 suggestActive 走主版
		expect(resolveInitialScript({ suggestText: "主话术", suggestAlt: "备选话术" })).toBe(
			"主话术"
		);
		expect(resolveInitialScript({})).toBe("");
		expect(resolveInitialScript(null)).toBe("");
	});
});

describe("normalizeTaskDetail 初始话术取数（纯逻辑）", () => {
	it("初始话术优先按 payload.suggestActive 取激活版本，旧缓存走 suggestText", () => {
		expect(
			resolveTaskDetailScript({
				payload: {
					suggestText: "payload 主话术",
					suggestAlt: "payload 备选话术",
					suggestActive: "alt",
				},
				script: "主话术（顶层）",
			})
		).toBe("payload 备选话术");

		expect(
			resolveTaskDetailScript({
				payload: { suggestText: "payload 主话术", suggestAlt: "payload 备选话术" },
			})
		).toBe("payload 主话术");

		expect(
			resolveTaskDetailScript({
				payload: { suggestText: "payload 主话术", suggestAlt: "", suggestActive: "alt" },
			})
		).toBe("payload 主话术");
	});

	it("payload 无 suggestText 时回退顶层 script/旧字段", () => {
		expect(resolveTaskDetailScript({ payload: {}, script: "顶层旧话术" })).toBe("顶层旧话术");
		expect(
			resolveTaskDetailScript({ payload: {}, suggestedScript: "suggestedScript 话术" })
		).toBe("suggestedScript 话术");
		expect(resolveTaskDetailScript({ scriptText: "scriptText 话术" })).toBe(
			"scriptText 话术"
		);
		expect(resolveTaskDetailScript({})).toBe("");
	});
});
