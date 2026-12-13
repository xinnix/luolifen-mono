/**
 * 员工端演示状态
 *
 * 模块级 reactive，单次运行内跨页面共享（任务完成、成稿发布、资讯已读等）。
 * 真实接口接入后，把这里的状态与方法替换成 store / service 调用即可。
 */
import { reactive } from "vue";
import { mapRoleLabel } from "/@/utils/staff-roles";
import {
	DONE_SEEDS,
	KIND,
	NEWS,
	ROLES,
	SUMMARY,
	type RoleKey,
	type Task,
} from "./staff";

export const demo = reactive({
	role: "guide" as RoleKey,
	roleTouched: false,
	done: {} as Record<string, boolean>,
	result: {} as Record<string, string>,
	scriptAlt: {} as Record<string, boolean>,
	published: {} as Record<string, string | boolean>,
	createdVisits: false,
	titlePick: {} as Record<string, number>,
	readNews: {} as Record<string, boolean>,
	mktFilter: "all" as "all" | "todo" | "done",
	newsCat: "all",
});

export function roleData() {
	return ROLES[demo.role];
}

export function kindLabel(kind: string) {
	return (KIND[kind] || [kind])[0];
}

/** 根据真实登录身份推导演示角色 */
export function deriveRole(info: any): RoleKey {
	const admin = info?.admin;
	// 机器键（store_manager 等）译中文后再做「店长」判断，中英文键都命中
	const roleName: string = mapRoleLabel(admin?.roleName || "");
	const isStore = admin?.dealer?.isStore;

	if (roleName.includes("店长")) {
		return "manager";
	}
	if (isStore === 1) {
		return "guide";
	}
	if (admin?.dealerId || info?.dealerName) {
		return "dealer";
	}
	return "guide";
}

/** 首次进入时按真实身份初始化角色，用户手动切换后不再覆盖 */
export function initRole(info: any) {
	if (!demo.roleTouched) {
		demo.role = deriveRole(info);
	}
}

export function switchRole(role: RoleKey) {
	demo.role = role;
	demo.roleTouched = true;
}

/** 小芬新建的 12 条批量回访 */
export function createdTasks(): Task[] {
	if (!demo.createdVisits || demo.role !== "guide") {
		return [];
	}
	return [
		{
			id: "xf1",
			kind: "follow",
			title: "30 天未到店 · 批量回访",
			sub: "小芬刚建的 12 条，从明天上午排",
			due: "明天",
			_batch: true,
		},
	];
}

export function pendingTasks(): Task[] {
	return roleData().tasks.filter((t) => !demo.done[t.id]);
}

/** 待办列表（含小芬新建的批量任务） */
export function todoList(): Task[] {
	return createdTasks().concat(pendingTasks());
}

export function doneRows() {
	const local = Object.keys(demo.done)
		.filter((id) => roleData().tasks.some((t) => t.id === id))
		.map((id) => {
			const t = roleData().tasks.find((x) => x.id === id)!;
			return [t.kind, t.title, demo.result[id] || "已完成", "刚刚"] as [string, string, string, string];
		});
	return local.concat(DONE_SEEDS[demo.role]);
}

export function findTask(id: string): Task | null {
	if (id === "xf1") {
		return createdTasks()[0] || null;
	}
	return roleData().tasks.find((t) => t.id === id) || null;
}

export function markDone(id: string, result?: string) {
	demo.done[id] = true;
	if (!demo.result[id]) {
		demo.result[id] = result || "已完成";
	}
}

export function setResult(id: string, result: string) {
	demo.result[id] = result;
}

export function isPublished(itemId: string, plat: string, pre: Record<string, string | boolean>) {
	return demo.published[itemId + ":" + plat] || pre[plat];
}

export function isRead(newsId: string, fresh?: boolean) {
	return demo.readNews[newsId] || !fresh;
}

export function unreadNewsCount() {
	return NEWS.filter((n) => n.fresh && !demo.readNews[n.id]).length;
}

export function pendingCount() {
	return todoList().length;
}

export function summaryData() {
	return SUMMARY[demo.role];
}

export function copyText(text: string, tip = "已复制") {
	uni.setClipboardData({
		data: text,
		success: () => {
			uni.showToast({ title: tip, icon: "none" });
		},
		fail: () => {
			uni.showToast({ title: "复制失败", icon: "none" });
		},
	});
}

export function toast(title: string) {
	uni.showToast({ title, icon: "none", duration: 2200 });
}
