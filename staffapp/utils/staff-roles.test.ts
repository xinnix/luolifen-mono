import { describe, expect, it } from "vitest";
import { mapRoleLabel, mapScopeLabel, resolveFormaRoleLabel, resolveStaffForma } from "./staff-roles";

describe("mapRoleLabel 角色键中文映射", () => {
	it("已知机器键译中文", () => {
		expect(mapRoleLabel("dealer_op")).toBe("经销商负责人");
		expect(mapRoleLabel("store_manager")).toBe("门店店长");
		expect(mapRoleLabel("self_guide")).toBe("美导");
		expect(mapRoleLabel("self_expert")).toBe("美容师");
		expect(mapRoleLabel("dealer_keeper")).toBe("经销商库管");
		expect(mapRoleLabel("admin")).toBe("管理员");
	});

	it("已是中文的角色名原样返回", () => {
		expect(mapRoleLabel("店长")).toBe("店长");
		expect(mapRoleLabel("美容师")).toBe("美容师");
	});

	it("多角色逗号串逐段映射", () => {
		expect(mapRoleLabel("dealer_op,store_manager")).toBe(
			"经销商负责人、门店店长"
		);
		expect(mapRoleLabel("dealer_op, self_expert")).toBe(
			"经销商负责人、美容师"
		);
	});

	it("未知键原样兜底，不白屏不 undefined", () => {
		expect(mapRoleLabel("regional_boss")).toBe("regional_boss");
		expect(mapRoleLabel("dealer_op,future_key")).toBe(
			"经销商负责人、future_key"
		);
	});

	it("空值返回空串，交给调用方兜底", () => {
		expect(mapRoleLabel(undefined)).toBe("");
		expect(mapRoleLabel(null)).toBe("");
		expect(mapRoleLabel("")).toBe("");
		expect(mapRoleLabel(" , ")).toBe("");
	});
});

describe("mapScopeLabel 数据范围映射", () => {
	it("已知 scope 译中文", () => {
		expect(mapScopeLabel("HQ")).toBe("总部");
		expect(mapScopeLabel("DEALER")).toBe("经销商");
		expect(mapScopeLabel("STORE")).toBe("门店");
		expect(mapScopeLabel("SELF")).toBe("美容师 / 美导");
		expect(mapScopeLabel("self_guid")).toBe("美导");
	});

	it("未知 scope 原样返回，空值返回空串", () => {
		expect(mapScopeLabel("OTHER")).toBe("OTHER");
		expect(mapScopeLabel("")).toBe("");
		expect(mapScopeLabel(undefined)).toBe("");
	});
});

describe("resolveStaffForma 角色形态推导（与 meiliclub 同规则）", () => {
	it("四种形态按 scope × identities 推导", () => {
		expect(resolveStaffForma({ scope: "STORE", identities: [] })).toBe("manager");
		expect(resolveStaffForma({ scope: "DEALER", identities: [] })).toBe("owner");
		expect(resolveStaffForma({ scope: "SELF", identities: ["guide"] })).toBe("trainer");
		expect(resolveStaffForma({ scope: "SELF", identities: ["expert"] })).toBe("beautician");
	});

	it("guide 优先于 expert；HQ / 未知 / 缺省一律 null", () => {
		expect(resolveStaffForma({ scope: "SELF", identities: ["expert", "guide"] })).toBe("trainer");
		expect(resolveStaffForma({ scope: "SELF", identities: [] })).toBeNull();
		expect(resolveStaffForma({ scope: "HQ", identities: [] })).toBeNull();
		expect(resolveStaffForma({ scope: "SELF" })).toBeNull();
		expect(resolveStaffForma({})).toBeNull();
		expect(resolveStaffForma(null)).toBeNull();
		expect(resolveStaffForma(undefined)).toBeNull();
	});
});

describe("resolveFormaRoleLabel 形态中文标签", () => {
	it("四种形态各自译中文", () => {
		expect(resolveFormaRoleLabel("beautician")).toBe("美容师");
		expect(resolveFormaRoleLabel("trainer")).toBe("美导");
		expect(resolveFormaRoleLabel("manager")).toBe("门店店长");
		expect(resolveFormaRoleLabel("owner")).toBe("经销商负责人");
	});

	it("形态未知（null）返回空串，交给调用方兜底", () => {
		expect(resolveFormaRoleLabel(null)).toBe("");
	});
});
