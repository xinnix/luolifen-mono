import { describe, expect, it } from "vitest";
import {
	changePasswordTip,
	defaultOldPassword,
	identityKey,
	identityLabel,
	needsIdentitySelection,
	needsSelectionAfterLogin,
	normalizeLoginIdentities,
	ticketTargetForIdentity,
} from "./identity";

describe("staffapp 统一身份工具", () => {
	const item = (over: any = {}) => ({
		staffId: 501,
		adminId: 3001,
		name: "张三",
		roleLabel: "美导",
		scopeType: "SELF_GUID",
		orgName: "雁塔门店",
		...over,
	});

	it("identityLabel：label 优先，其次 roleLabel，兜底员工", () => {
		expect(identityLabel(item({ label: "美导身份" }))).toBe("美导身份");
		expect(identityLabel(item({ label: "" }))).toBe("美导");
		expect(identityLabel(null)).toBe("员工");
	});

	it("identityKey：业务身份用 identityId，legacy 用 staffId", () => {
		expect(identityKey(item({ identityId: 11 }))).toBe("id:11");
		expect(identityKey(item({ identityId: null }))).toBe("staff:501");
	});

	it("normalizeLoginIdentities：过滤非法项并兼容旧 server 无字段", () => {
		expect(normalizeLoginIdentities(undefined)).toEqual([]);
		expect(normalizeLoginIdentities({ identities: "x" as any })).toEqual([]);
		expect(
			normalizeLoginIdentities({
				identities: [item({ identityId: 1 }), {}, { staffId: 0, identityId: 0 }],
			})
		).toEqual([item({ identityId: 1 })]);
	});

	it("needsIdentitySelection：单身份/legacy/强改密不选身份，多身份未选中需选择", () => {
		const multi = [item({ identityId: 1 }), item({ identityId: 2 })];
		expect(needsIdentitySelection({ identities: multi, identityId: null })).toBe(true);
		// 单身份已自动选中
		expect(needsIdentitySelection({ identities: [item({ identityId: 1 })], identityId: 1 })).toBe(
			false
		);
		// legacy
		expect(needsIdentitySelection({ identities: [], identityId: null })).toBe(false);
		// 旧 server 无字段
		expect(needsIdentitySelection({})).toBe(false);
		// 强改密优先
		expect(
			needsIdentitySelection({
				identities: multi,
				identityId: null,
				mustChangePassword: true,
			})
		).toBe(false);
		// 已选中身份不重复选择
		expect(needsIdentitySelection({ identities: multi, identityId: 2 })).toBe(false);
	});

	it("needsSelectionAfterLogin：多身份且当前未选中才需选择", () => {
		const multi = [item({ identityId: 1 }), item({ identityId: 2 })];
		expect(needsSelectionAfterLogin(multi, null)).toBe(true);
		expect(needsSelectionAfterLogin(multi, 2)).toBe(false);
		expect(needsSelectionAfterLogin([item({ identityId: 1 })], null)).toBe(false);
		expect(needsSelectionAfterLogin([], null)).toBe(false);
	});

	it("ticketTargetForIdentity：identityId 优先，legacy 回落 staffId", () => {
		expect(ticketTargetForIdentity(item({ identityId: 11 }))).toEqual({ identityId: 11 });
		expect(ticketTargetForIdentity(item({ identityId: null }))).toEqual({ staffId: 501 });
		expect(ticketTargetForIdentity(item({ identityId: 0 }))).toEqual({ staffId: 501 });
	});

	it("defaultOldPassword：取手机号后六位，非手机号返回空串", () => {
		expect(defaultOldPassword("13800001234")).toBe("001234");
		expect(defaultOldPassword("138-0000-1234")).toBe("001234");
		expect(defaultOldPassword("12345")).toBe("");
		expect(defaultOldPassword(undefined)).toBe("");
		expect(changePasswordTip("13800001234")).toContain("001234");
		expect(changePasswordTip("")).toBe("初始密码为手机号后六位");
	});
});
