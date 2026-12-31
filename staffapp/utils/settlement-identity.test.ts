import { describe, expect, it } from "vitest";
import {
	buildIdentityMismatchPrompt,
	matchesCurrentIdentity,
	parseRoleAs,
	resolveCurrentIdentityLabel,
	resolveTargetIdentity,
	settlementRoleAsLabel,
} from "./settlement-identity";

describe("parseRoleAs 推送角色解析", () => {
	it("识别 DEALER / STORE / BEAUTICIAN，大小写与空白容错", () => {
		expect(parseRoleAs("DEALER")).toBe("DEALER");
		expect(parseRoleAs(" store ")).toBe("STORE");
		expect(parseRoleAs("beautician")).toBe("BEAUTICIAN");
		expect(parseRoleAs("Beautician\n")).toBe("BEAUTICIAN");
	});

	it("非法/空值返回 null", () => {
		expect(parseRoleAs("")).toBeNull();
		expect(parseRoleAs(null)).toBeNull();
		expect(parseRoleAs(undefined)).toBeNull();
		expect(parseRoleAs("HQ")).toBeNull();
		expect(parseRoleAs("GUID")).toBeNull();
		expect(parseRoleAs("DEALER,STORE")).toBeNull();
	});

	it("角色中文名映射", () => {
		expect(settlementRoleAsLabel("DEALER")).toBe("经销商负责人");
		expect(settlementRoleAsLabel("STORE")).toBe("门店店长");
		expect(settlementRoleAsLabel("beautician")).toBe("美容师");
		expect(settlementRoleAsLabel("X")).toBe("");
	});
});

describe("matchesCurrentIdentity 当前身份匹配", () => {
	it("DEALER 仅匹配 scope=DEALER", () => {
		expect(matchesCurrentIdentity("DEALER", { scope: "DEALER" })).toBe(true);
		expect(matchesCurrentIdentity("DEALER", { scope: "STORE" })).toBe(false);
		expect(matchesCurrentIdentity("DEALER", { scope: "SELF", identities: ["expert"] })).toBe(false);
	});

	it("STORE 仅匹配 scope=STORE", () => {
		expect(matchesCurrentIdentity("STORE", { scope: "STORE" })).toBe(true);
		expect(matchesCurrentIdentity("STORE", { scope: "DEALER" })).toBe(false);
		expect(matchesCurrentIdentity("STORE", null)).toBe(false);
	});

	it("BEAUTICIAN 需 scope=SELF 且 identities 含 expert", () => {
		expect(matchesCurrentIdentity("BEAUTICIAN", { scope: "SELF", identities: ["expert"] })).toBe(true);
		expect(matchesCurrentIdentity("BEAUTICIAN", { scope: "SELF", identities: ["guide", "expert"] })).toBe(true);
		expect(matchesCurrentIdentity("BEAUTICIAN", { scope: "SELF", identities: ["guide"] })).toBe(false);
		expect(matchesCurrentIdentity("BEAUTICIAN", { scope: "SELF" })).toBe(false);
		expect(matchesCurrentIdentity("BEAUTICIAN", { scope: "STORE", identities: ["expert"] })).toBe(false);
	});

	it("case 容错与非法 as 一律不匹配", () => {
		expect(matchesCurrentIdentity("store", { scope: "store" })).toBe(true);
		expect(matchesCurrentIdentity("BAD", { scope: "STORE" })).toBe(false);
	});
});

describe("resolveTargetIdentity 目标身份筛选", () => {
	const list = [
		{ staffId: 1, roleLabel: "美容师", scopeType: "SELF_EXPERT", isCurrent: true },
		{ staffId: 2, roleLabel: "门店店长", scopeType: "STORE", isCurrent: false },
		{ staffId: 3, roleLabel: "美导", scopeType: "SELF_GUID", isCurrent: false },
		{ staffId: 4, roleLabel: "美容师", scopeType: "SELF_EXPERT", isCurrent: false },
	];

	it("按 scopeType 匹配三个分账角色", () => {
		expect(resolveTargetIdentity(list, "STORE")?.staffId).toBe(2);
		expect(resolveTargetIdentity(list, "BEAUTICIAN")?.staffId).toBe(4);
		expect(resolveTargetIdentity(list, "DEALER")).toBeNull();
	});

	it("美导 SELF_GUID 不匹配任何分账角色", () => {
		expect(resolveTargetIdentity([{ staffId: 3, scopeType: "SELF_GUID" }], "BEAUTICIAN")).toBeNull();
		expect(resolveTargetIdentity([{ staffId: 3, scopeType: "SELF_GUID" }], "STORE")).toBeNull();
		expect(resolveTargetIdentity([{ staffId: 3, scopeType: "SELF_GUID" }], "DEALER")).toBeNull();
	});

	it("非法 as / 空列表返回 null", () => {
		expect(resolveTargetIdentity(list, "HQ")).toBeNull();
		expect(resolveTargetIdentity(null, "STORE")).toBeNull();
		expect(resolveTargetIdentity([], "STORE")).toBeNull();
	});

	it("只有当前身份标记匹配项时也能返回（由调用方兜底提示）", () => {
		const onlyCurrent = [{ staffId: 9, scopeType: "DEALER", isCurrent: true }];
		expect(resolveTargetIdentity(onlyCurrent, "DEALER")?.staffId).toBe(9);
	});
});

describe("引导文案", () => {
	it("目标角色 / 当前角色与文案口径", () => {
		const prompt = buildIdentityMismatchPrompt("BEAUTICIAN", {
			scope: "SELF",
			identities: ["guide"],
		});
		expect(prompt).toEqual({
			targetLabel: "美容师",
			currentLabel: "美导",
			message: "这条消息属于你的『美容师』身份，当前正以〈美导〉身份查看",
			switchText: "切换为美容师并查看",
			continueText: "继续以当前身份查看",
		});
	});

	it("经销商 / 门店店长文案", () => {
		expect(buildIdentityMismatchPrompt("DEALER", { scope: "STORE" })?.message).toBe(
			"这条消息属于你的『经销商负责人』身份，当前正以〈门店店长〉身份查看"
		);
		expect(buildIdentityMismatchPrompt("STORE", { scope: "SELF", identities: ["expert"] })?.switchText).toBe(
			"切换为门店店长并查看"
		);
	});

	it("当前身份未知时回落「员工」，非法 as 返回 null", () => {
		expect(resolveCurrentIdentityLabel(null)).toBe("");
		expect(resolveCurrentIdentityLabel({ scope: "HQ" })).toBe("总部");
		expect(buildIdentityMismatchPrompt("STORE", null)?.currentLabel).toBe("员工");
		expect(buildIdentityMismatchPrompt("BAD", { scope: "STORE" })).toBeNull();
	});
});
