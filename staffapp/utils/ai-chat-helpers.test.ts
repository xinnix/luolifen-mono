import { beforeEach, describe, expect, it } from "vitest";
import {
	buildSessionTitle,
	groupSessionsByTime,
	isAiFabHiddenRoute,
	parseLightMarkdown,
	resolveAiActionPath,
	resolveAiRoleConfig,
} from "./ai-chat-helpers";
import { __resetExperienceStateForTest, startExperience } from "/@/mock/experience/state";

beforeEach(() => {
	(globalThis as any).uni = {
		getStorageSync: () => "",
		setStorageSync: () => undefined,
		removeStorageSync: () => undefined,
	};
	__resetExperienceStateForTest();
});

describe("resolveAiRoleConfig 五类角色精准适配", () => {
	it("产线准确区分总部 / 经销商 / 美导 / 店长 / 美容师（接入 resolveStaffForma）", () => {
		const hq = resolveAiRoleConfig({ scope: "HQ", dealerId: 1 });
		expect(hq.key).toBe("hq");
		expect(hq.roleBadge).toBe("总部视角");
		expect(hq.suggestions).toHaveLength(3);

		const dealer = resolveAiRoleConfig({ scope: "DEALER" });
		expect(dealer.key).toBe("dealer");
		expect(dealer.roleBadge).toBe("经销商视角");

		const guide = resolveAiRoleConfig({ scope: "SELF", identities: ["guide"] });
		expect(guide.key).toBe("guide");
		expect(guide.roleBadge).toBe("美导视角");
		expect(guide.greeting).toContain("巡店");
		expect(guide.suggestions.join("")).not.toContain("辖区哪些门店的货");

		const manager = resolveAiRoleConfig({ scope: "STORE" });
		expect(manager.key).toBe("manager");
		expect(manager.roleBadge).toBe("店长视角");

		const expert = resolveAiRoleConfig({ scope: "SELF", identities: ["expert"] });
		expect(expert.key).toBe("expert");
		expect(expert.roleBadge).toBe("美容师视角");
		expect(expert.greeting).toContain("回访");
		expect(expert.suggestions.join("")).toContain("积分");
	});

	it("体验模式返回各角色专属标签与 3 条预设推荐问", () => {
		startExperience("expert");
		const cfg = resolveAiRoleConfig({});
		expect(cfg.key).toBe("expert");
		expect(cfg.roleBadge).toContain("美容师");
		expect(cfg.suggestions).toHaveLength(3);
		expect(cfg.suggestions[0]).toContain("回访");
	});
});

describe("resolveAiActionPath 动作跳转白名单", () => {
	it("覆盖后端 6 个产线动作键，未知 key 静默忽略", () => {
		expect(resolveAiActionPath("go_receive_list")).toBe("/pages/transfer/inBoundList");
		expect(resolveAiActionPath("go_deliver_list")).toBe("/pages/transfer/outBoundList");
		expect(resolveAiActionPath("go_store_health")).toBe("/pages/store/health");
		expect(resolveAiActionPath("go_tasks")).toBe("/pages/index/tasks");
		expect(resolveAiActionPath("go_customers")).toBe("/pages/customer/list");
		expect(resolveAiActionPath("go_performance_register")).toBe("/pages/performance/register");
		expect(resolveAiActionPath("evil_unknown_key")).toBeNull();
	});

	it("体验模式额外兼容演示动作键", () => {
		expect(resolveAiActionPath("go_customer_wyy", true)).toBe("/pages/customer/detail?id=wyy");
		expect(resolveAiActionPath("go_points", true)).toBe("/pages/points/index");
	});
});

describe("轻量 Markdown 与会话工具函数", () => {
	it("parseLightMarkdown 正确解析标题、加粗、行内代码、无序/有序列表", () => {
		const blocks = parseLightMarkdown(
			"### 今日要点\n- 先联系 **李姐** 复购 `精华液`\n1. 核对库存\n普通段落文本"
		);
		expect(blocks).toHaveLength(4);
		expect(blocks[0]).toEqual({
			type: "heading",
			spans: [{ type: "text", text: "今日要点" }],
		});
		expect(blocks[1]).toEqual({
			type: "ul",
			marker: "•",
			spans: [
				{ type: "text", text: "先联系 " },
				{ type: "bold", text: "李姐" },
				{ type: "text", text: " 复购 " },
				{ type: "code", text: "精华液" },
			],
		});
		expect(blocks[2].type).toBe("ol");
		expect(blocks[2].marker).toBe("1.");
		expect(blocks[3].type).toBe("paragraph");
	});

	it("buildSessionTitle 自动截取首条用户消息前 18 字", () => {
		expect(buildSessionTitle("  今天哪些门店需要重点关注  ")).toBe("今天哪些门店需要重点关注");
		expect(buildSessionTitle("这是一条超过十八个字符的长问题用来测试自动截断功能")).toBe(
			"这是一条超过十八个字符的长问题用来测…"
		);
	});

	it("groupSessionsByTime 按今天 / 近 7 天 / 更早正确分组", () => {
		const now = new Date("2026-12-25T15:00:00+08:00").getTime();
		const groups = groupSessionsByTime(
			[
				{ id: "a", updatedAt: now - 1000 },
				{ id: "b", updatedAt: now - 3 * 24 * 3600 * 1000 },
				{ id: "c", updatedAt: now - 10 * 24 * 3600 * 1000 },
			],
			now
		);
		expect(groups.map((g) => g.label)).toEqual(["今天", "近 7 天", "更早"]);
		expect(groups[0].items[0].id).toBe("a");
		expect(groups[1].items[0].id).toBe("b");
		expect(groups[2].items[0].id).toBe("c");
	});

	it("isAiFabHiddenRoute 自动排除登录页、体验角色选择页与独立对话页", () => {
		expect(isAiFabHiddenRoute("/pages/user/login")).toBe(true);
		expect(isAiFabHiddenRoute("pages/experience/index?from=bar")).toBe(true);
		expect(isAiFabHiddenRoute("/pages/ai/chat")).toBe(true);
		expect(isAiFabHiddenRoute("/pages/index/today")).toBe(false);
		expect(isAiFabHiddenRoute("/pages/customer/detail?id=wyy")).toBe(false);
	});
});
