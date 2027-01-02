import { defineStore } from "pinia";
import { computed, ref, toRaw } from "vue";
import { storage } from "../utils";
import { router } from "../router";
import { service } from "../service";
import { useUserStore } from "./user";
import { cancelPendingRefresh } from "../service/request";
import {
	clearMallSession,
	issueTicket,
	exchangeSession,
	applyMallSession,
} from "../service/mall";
import { resetStaffBadge } from "/@/state/staff-badge";
import { resetNewsBadge } from "/@/state/news-badge";

// 快照软上限，超出按 savedAt 淘汰最旧
const MAX_SLOTS = 10;

// 账号快照：一条已登录会话的本地记忆（不存密码，凭 refresh token 维持有效期）
export interface AccountSlot {
	// 唯一键 = staff.id（token payload 的 id）；同一 admin 可能并存微信/账号两条登录身份，故不能用 adminId 做键
	staffId: number;
	// 关联后台管理员 ID
	adminId?: number;
	// 账号登录的账号名；微信登录为空
	username?: string;
	// 登录方式
	loginType: "account" | "mini";
	// 展示名：admin.name > nickname > "微信用户"
	nickname: string;
	// 展示头像：admin.headImg > avatarUrl > avatar
	avatar: string;
	// 门店名：admin.dealerName > dealerName
	dealerName: string;
	// 角色名（admin.roleName）
	roleName?: string;
	phone?: string;
	token: string;
	// 绝对时间戳 ms，即 storage 的 token_deadtime
	tokenExpireAt: number;
	refreshToken: string;
	// 绝对时间戳 ms，即 storage 的 refreshToken_deadtime
	refreshExpireAt: number;
	// 最近一次写回时间（LRU 淘汰依据）
	savedAt: number;
}

const useAccountStore = defineStore("account", function () {
	const user = useUserStore();

	// 快照列表（与 storage["accountSlots"] 双向同步）
	const slots = ref<AccountSlot[]>(storage.get("accountSlots") || []);

	// 落盘
	function persist() {
		storage.set("accountSlots", toRaw(slots.value));
	}

	// 列表（UI 用）：按最近使用倒序，派生 当前/已过期 标记
	const list = computed(() =>
		slots.value
			.slice()
			.sort((a, b) => b.savedAt - a.savedAt)
			.map((s) => ({
				...s,
				isCurrent: s.staffId === user.info?.id,
				isExpired: Date.now() >= s.refreshExpireAt,
			}))
	);

	// upsert 单条快照（按 staffId 幂等）
	function upsert(slot: AccountSlot) {
		const index = slots.value.findIndex((s) => s.staffId === slot.staffId);
		if (index >= 0) {
			slots.value[index] = slot;
		} else {
			slots.value.push(slot);
			// 超出上限淘汰最旧（不含当前登录账号）
			if (slots.value.length > MAX_SLOTS) {
				const sorted = slots.value
					.slice()
					.sort((a, b) => a.savedAt - b.savedAt);
				const oldest = sorted.find((s) => s.staffId !== user.info?.id);
				if (oldest) {
					remove(oldest.staffId);
				}
			}
		}
		persist();
	}

	// 移除快照
	function remove(staffId: number) {
		slots.value = slots.value.filter((s) => s.staffId !== staffId);
		persist();
	}

	// 当前活跃会话写回（upsert）自己的槽位：登录成功、切换离开时调用
	// loginType/username 仅登录成功时传入；切换离开时沿用槽位已有值
	function syncCurrent(loginType?: "account" | "mini", username?: string) {
		const info: any = user.info;
		if (!info?.id || !user.token) {
			return;
		}

		const admin = info.admin || {};
		const slot: AccountSlot = {
			staffId: info.id,
			adminId: info.adminId,
			username,
			loginType: loginType || (storage.get("loginType") as any) || "mini",
			nickname: admin.name || info.nickName || "微信用户",
			avatar: admin.headImg || info.avatarUrl || info.avatar || "",
			dealerName: admin.dealerName || info.dealerName || "",
			roleName: admin.roleName,
			phone: info.phone,
			token: user.token,
			tokenExpireAt: uni.getStorageSync("token_deadtime") || 0,
			refreshToken: storage.get("refreshToken") || "",
			refreshExpireAt: uni.getStorageSync("refreshToken_deadtime") || 0,
			savedAt: Date.now(),
		};

		upsert(slot);
	}

	// 恢复槽位凭据到活跃 key（配合 user.setCredentials）
	function activate(slot: AccountSlot) {
		user.setCredentials(
			slot.token,
			slot.refreshToken,
			slot.tokenExpireAt,
			slot.refreshExpireAt
		);
	}

	// 把账号密码登录的结果写入快照（用于切换面板内「添加账号」，不影响当前活跃会话）
	// 登录响应已附带账号展示信息（staffId/nickname/dealerName 等）
	function upsertFromLogin(result: any, username: string): AccountSlot {
		const slot: AccountSlot = {
			staffId: result.staffId,
			adminId: result.adminId,
			username,
			loginType: "account",
			nickname: result.nickname || username,
			avatar: result.avatar || "",
			dealerName: result.dealerName || "",
			roleName: undefined,
			phone: result.phone,
			token: result.token,
			tokenExpireAt: Date.now() + (result.expire - 5) * 1000,
			refreshToken: result.refreshToken,
			refreshExpireAt: Date.now() + (result.refreshExpire - 5) * 1000,
			savedAt: Date.now(),
		};
		upsert(slot);
		return slot;
	}

	// 回滚：把 prevId 槽位重新激活并恢复用户信息
	// prev 槽位不存在说明活跃会话已被 401 logout 清空，交给登录页流程
	function rollbackTo(prevId?: number) {
		const prev = prevId && slots.value.find((s) => s.staffId === prevId);
		if (prev) {
			activate(prev);
			const info = storage.get("userInfo");
			if (info) {
				user.set(info);
			}
		}
	}

	// 切换账号（核心流程）
	async function switchTo(staffId: number): Promise<boolean> {
		const target = slots.value.find((s) => s.staffId === staffId);
		// 不存在或已是当前账号
		if (!target || target.staffId === user.info?.id) {
			return false;
		}

		// 1、取消排队中的静默刷新，防止旧会话刷新结果串写新会话
		cancelPendingRefresh();

		// 2、当前会话（含最新 token）写回其槽位；记录回滚点
		const prevId = user.info?.id;
		syncCurrent();

		// 3、refreshToken 已失效：移除快照，提示重新登录（当前会话不动）
		if (Date.now() >= target.refreshExpireAt) {
			remove(staffId);
			uni.showToast({ title: "该账号登录已过期，请重新登录", icon: "none" });
			return false;
		}

		// 4、清商城会话与角标:mallToken 与账号绑定(约 2 小时有效),不清则切换后
		// 商城域接口(today/健康度/营销资讯/角标)仍带旧账号会话,reLaunch 重建页面也
		// 救不回来;角标是模块级 ref,跨页面重建残留旧账号数值,一并清零作废在途刷新
		clearMallSession();
		resetStaffBadge();
		resetNewsBadge();

		// 5、激活目标凭据
		activate(target);

		// 6、token 过期但 refreshToken 有效：独立静默刷新（不走 request.ts 队列）
		if (Date.now() >= target.tokenExpireAt) {
			try {
				const res = await service.staff.login.refreshToken({
					refreshToken: target.refreshToken,
				});
				user.setToken(res);
				upsert({
					...target,
					token: res.token,
					tokenExpireAt: uni.getStorageSync("token_deadtime"),
					refreshToken: res.refreshToken,
					refreshExpireAt: uni.getStorageSync("refreshToken_deadtime"),
					savedAt: Date.now(),
				});
			} catch (err) {
				// refreshToken 也已失效或账号被禁用：移除并回滚原会话
				remove(staffId);
				rollbackTo(prevId);
				uni.showToast({ title: "该账号登录已过期，请重新登录", icon: "none" });
				return false;
			}
		}

		// 7、直连校验目标账号可用性
		// 不走 user.get：其失败会自动 logout，会干扰回滚逻辑
		try {
			const info = await service.staff.info.person();
			user.set(info);
			// 保持既有约定（router.nextLogin 之外的路径也记录登录方式）
			storage.set("loginType", target.loginType);
			// 回首页，onShow 守卫会重新判定权限
			uni.reLaunch({ url: router.pages.home });
			return true;
		} catch (err: any) {
			// admin 被后台禁用/删除等：移除槽位；若活跃态已被 401 流程清掉则交给登录页，否则回滚
			remove(staffId);
			if (user.token) {
				rollbackTo(prevId);
			}
			uni.showToast({
				title: err.message || "该账号暂不可用",
				icon: "none",
			});
			return false;
		}
	}

	/**
	 * 切换到同人名下的另一员工身份（免密，凭当前员工会话向服务端换目标身份会话）
	 * @param target staffId（legacy）或 { identityId, staffId }（统一身份 P1）
	 * @param redirect 可选：切换成功后跳转的页面（如分账详情页）；不传回首页
	 * @param opts 登录期选身份传 force + loginType/username（跳过当前身份判断并记录登录方式）
	 * 失败提示错误并完整恢复原会话（员工 token / 用户信息 / 商城会话均不动）。
	 */
	async function switchIdentity(
		target: number | { staffId?: number; identityId?: number | null },
		redirect?: string,
		opts?: {
			loginType?: "account" | "mini";
			username?: string;
			force?: boolean;
		}
	): Promise<boolean> {
		const obj =
			typeof target === "object" && target !== null
				? target
				: { staffId: target as number };
		const identityIdNum = Number(obj.identityId);
		const hasIdentity = Number.isFinite(identityIdNum) && identityIdNum > 0;
		const staffId = Number(obj.staffId);

		if (!hasIdentity && (!staffId || staffId <= 0)) {
			return false;
		}

		if (!opts?.force) {
			if (hasIdentity) {
				const curIdentityId = Number((user.info as any)?.identityId);
				if (
					Number.isFinite(curIdentityId) &&
					curIdentityId > 0 &&
					curIdentityId === identityIdNum
				) {
					return false;
				}
			} else if (staffId === Number(user.info?.id)) {
				return false;
			}
		}

		// 1、取消排队中的静默刷新，防旧会话结果串写
		cancelPendingRefresh();

		// 2、快照原会话凭据，失败时完整回滚
		const prevToken = storage.get("token") || "";
		const prevRefresh = storage.get("refreshToken") || "";
		const prevTokenExp = uni.getStorageSync("token_deadtime") || 0;
		const prevRefreshExp = uni.getStorageSync("refreshToken_deadtime") || 0;
		const prevInfo = storage.get("userInfo");
		let prevMall: any = null;
		try {
			prevMall = uni.getStorageSync("mall_session");
		} catch (e) {
			prevMall = null;
		}

		try {
			// 3、用当前员工 token 为目标身份签票（服务端校验同人关系）+ 换目标身份商城会话
			const ticketResult = await issueTicket(
				hasIdentity ? { identityId: identityIdNum } : staffId
			);
			if (!ticketResult?.staffSession) {
				throw new Error("当前版本不支持切换身份，请更新后重试");
			}
			const session = await exchangeSession(
				ticketResult.ticket,
				ticketResult.mallBaseUrl
			);

			// 4、提交：写入目标身份员工会话、商城会话，清角标缓存
			user.setToken(ticketResult.staffSession);
			applyMallSession(session);
			resetStaffBadge();
			resetNewsBadge();

			// 5、拉取目标身份的用户信息（失败会回滚）
			const info = await service.staff.info.person();
			if (info) {
				user.set(info);
			}

			// 6、写入账号快照并记录登录方式
			const loginType = opts?.loginType || "mini";
			storage.set("loginType", loginType);
			syncCurrent(loginType, opts?.username);

			// 7、跳转：指定 redirect 时回原页（如分账详情），否则回首页
			if (redirect) {
				uni.redirectTo({
					url: redirect,
					fail: () => uni.reLaunch({ url: redirect }),
				});
			} else {
				uni.reLaunch({ url: router.pages.home });
			}
			return true;
		} catch (err: any) {
			// 回滚原会话（员工凭据 + 用户信息 + 商城会话）
			user.setCredentials(prevToken, prevRefresh, prevTokenExp, prevRefreshExp);
			if (prevInfo) {
				user.set(prevInfo);
			}
			try {
				if (prevMall) {
					uni.setStorageSync("mall_session", prevMall);
				} else {
					uni.removeStorageSync("mall_session");
				}
			} catch (e) {
				// ignore
			}
			uni.showToast({
				title: err?.message || "切换身份失败，请重试",
				icon: "none",
			});
			return false;
		}
	}

	return {
		slots,
		list,
		syncCurrent,
		upsertFromLogin,
		remove,
		switchTo,
		switchIdentity,
	};
});

export { useAccountStore };
