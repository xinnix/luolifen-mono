import { describe, expect, it } from "vitest";
import { KIND, kindOf, normalizeKindKey, taskStatusLabel, toneOf } from "./staff-view";

const BACKEND_TASK_TYPES: Array<[string, string]> = [
	["RECEPTION_PREP", "接待准备"],
	["AFTERSALE_VISIT", "售后回访"],
	["RECEIVE_PENDING", "待收货"],
	["RECEIVE_AUTO_SOON", "即将自动收货"],
	["RECEIPT_ABNORMAL", "异常单待处理"],
	["RETURN_VISIT", "退货回访"],
	["RETURN_ESCALATION", "退回上级"],
	["STOCK_WARNING", "库存预警"],
	["STOCK_MIXED_CHECK", "窜货核查"],
	["STAFF_FOLLOW_UP", "员工端跟进"],
	["NEW_CUSTOMER_VISIT", "新客回访"],
	["REPURCHASE_REMIND", "复购提醒"],
	["PERFORMANCE_VISIT", "业绩回访"],
	["PERFORMANCE_DEADLINE", "业绩登记到期"],
	["SKIN_TEST_VISIT", "测肤回访"],
	["SHIPMENT_FOLLOWUP", "发货后跟进"],
];

describe("kindOf 任务类型中文标签", () => {
	it("后端全部 STAFF_TASK_TYPES 枚举都有中文标签（大写/小写/驼峰都能命中）", () => {
		for (const [en, zh] of BACKEND_TASK_TYPES) {
			expect(kindOf(en)).toBe(zh);
			expect(kindOf(en.toLowerCase())).toBe(zh);
			expect(KIND[en.toLowerCase()][0]).toBe(zh);
		}
	});

	it("演示层短键仍保持原标签", () => {
		expect(kindOf("repurchase")).toBe("复购");
		expect(kindOf("follow")).toBe("回访");
		expect(kindOf("after")).toBe("售后");
		expect(kindOf("store_visit")).toBe("到店");
	});

	it("未映射的英文/枚举值兜底为「任务」，绝不原样展示", () => {
		expect(kindOf("reception_prep_v2")).toBe("任务");
		expect(kindOf("unknown_task_type")).toBe("任务");
		expect(kindOf("SOME_ENUM")).toBe("任务");
		expect(kindOf("foo-bar")).toBe("任务");
	});

	it("空值兜底「任务」，中文标签原样展示", () => {
		expect(kindOf("")).toBe("任务");
		expect(kindOf(null as any)).toBe("任务");
		expect(kindOf(undefined as any)).toBe("任务");
		expect(kindOf("复购提醒")).toBe("复购提醒");
	});

	it("normalizeKindKey 收敛大小写/连字符/驼峰", () => {
		expect(normalizeKindKey("RECEPTION_PREP")).toBe("reception_prep");
		expect(normalizeKindKey("reception-prep")).toBe("reception_prep");
		expect(normalizeKindKey("receptionPrep")).toBe("reception_prep");
	});
});

describe("toneOf 任务类型配色", () => {
	it("已映射类型取对应 tone，未知类型回落 lilac", () => {
		expect(toneOf("reception_prep")).toBe("lime");
		expect(toneOf("RECEPTION_PREP")).toBe("lime");
		expect(toneOf("repurchase")).toBe("lilac");
		expect(toneOf("unknown_task_type")).toBe("lilac");
		expect(toneOf("")).toBe("lilac");
	});
});

describe("taskStatusLabel 状态标签", () => {
	it("CLOSED 等后端状态有中文标签", () => {
		expect(taskStatusLabel("PENDING")).toBe("待办");
		expect(taskStatusLabel("CLOSED")).toBe("已关闭");
	});
});
