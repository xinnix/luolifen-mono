import { describe, expect, it } from "vitest";
import {
	ANON_CUSTOMER_LABEL,
	collectCustomerNames,
	isRawIdLike,
	sanitizeDisplayText,
} from "./display-text";

describe("sanitizeDisplayText 原始 id 脱敏", () => {
	it("无名字时 wx_ 开头微信 id 替换为「顾客」", () => {
		expect(sanitizeDisplayText("回访 wx_oAbC1234567890，提醒到店")).toBe("回访 顾客，提醒到店");
		expect(sanitizeDisplayText("wx_abc123")).toBe(ANON_CUSTOMER_LABEL);
	});

	it("有名字映射时显示名字", () => {
		const names = { wx_oAbC1234567890: "王女士" };
		expect(sanitizeDisplayText("wx_oAbC1234567890 领取了到店券", names)).toBe(
			"王女士 领取了到店券"
		);
	});

	it("用户无名字时的原始 id（企微 external_userid / uuid / cuid）也兜底", () => {
		expect(sanitizeDisplayText("联系人 wmAbCdEfGhIjKlMnOpQrS 待跟进")).toBe(
			"联系人 顾客 待跟进"
		);
		expect(sanitizeDisplayText("用户 3f2a1c4e-8b7d-4e6f-9a0b-1c2d3e4f5a6b 已领券")).toContain("顾客");
		expect(sanitizeDisplayText("用户 3f2a1c4e-8b7d-4e6f-9a0b-1c2d3e4f5a6b 已领券")).not.toContain(
			"3f2a1c4e"
		);
	});

	it("映射里的名字本身是 raw id 时视作无名字，走「顾客」", () => {
		expect(sanitizeDisplayText("wx_abcdef123 领券", { wx_abcdef123: "wx_abcdef123" })).toBe(
			"顾客 领券"
		);
	});

	it("避免「顾客 顾客」重复称呼", () => {
		expect(sanitizeDisplayText("顾客 wx_abcdef123 到店")).toBe("顾客 到店");
	});

	it("正常中文文本原样保留，空值返回空串", () => {
		expect(sanitizeDisplayText("今天有 3 件待办，先去回访王女士。")).toBe(
			"今天有 3 件待办，先去回访王女士。"
		);
		expect(sanitizeDisplayText("")).toBe("");
		expect(sanitizeDisplayText(null)).toBe("");
		expect(sanitizeDisplayText(undefined)).toBe("");
	});
});

describe("isRawIdLike", () => {
	it("识别 raw id 与普通文本", () => {
		expect(isRawIdLike("wx_oAbC1234567890")).toBe(true);
		expect(isRawIdLike("王女士")).toBe(false);
		expect(isRawIdLike("回访 wx_abc123")).toBe(false);
		expect(isRawIdLike("")).toBe(false);
	});
});

describe("collectCustomerNames 收集 id→名字映射", () => {
	it("从嵌套 todos/payload 收集，过滤 raw id 名字", () => {
		const names = collectCustomerNames({
			todos: [
				{ userId: "wx_abc123", customerName: "李姐" },
				{ userId: "wx_def456", nickname: "wx_def456" },
			],
			payload: { userId: "u-uuid", customerName: "赵阿姨" },
		});
		expect(names).toEqual({ wx_abc123: "李姐", "u-uuid": "赵阿姨" });
	});
});
