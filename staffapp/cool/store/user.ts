import { defineStore } from "pinia";
import { ref } from "vue";
import { deepMerge, storage } from "../utils";
import { router } from "../router";
import { service } from "../service";
import { clearMallSession } from "../service/mall";
import { isExperienceActive, getExperienceUserInfo } from "/@/mock/experience/state";
import type { User } from "../types";

// 本地缓存
const data = storage.info();

const useUserStore = defineStore("user", function () {
	// 标识
	const token = ref(data.token || "");

	// 设置标识
	function setToken(data: User.Token) {
		token.value = data.token;

		// 访问
		storage.set("token", data.token, data.expire - 5);
		// 刷新
		storage.set("refreshToken", data.refreshToken, data.refreshExpire - 5);
	}

	// 直接写入会话凭据与到期时间戳（账号切换恢复快照用，时间戳为绝对毫秒）
	function setCredentials(
		tokenStr: string,
		refreshTokenStr: string,
		tokenDeadtime: number,
		refreshDeadtime: number
	) {
		token.value = tokenStr;
		uni.setStorageSync("token", tokenStr);
		uni.setStorageSync("token_deadtime", tokenDeadtime);
		uni.setStorageSync("refreshToken", refreshTokenStr);
		uni.setStorageSync("refreshToken_deadtime", refreshDeadtime);
	}

	// 刷新标识
	async function refreshToken() {
		const rt = storage.get("refreshToken");
		return service.staff.login
			.refreshToken({
				refreshToken: rt,
			})
			.then((res) => {
				// 仅当会话未变化时写回；切换账号后旧会话迟到的刷新结果直接丢弃，避免覆盖新会话
				if (storage.get("refreshToken") === rt) {
					setToken(res);
				}
				return res.token;
			});
	}

	// 用户信息
	const info = ref<User.Info | undefined>(data.userInfo);

	// 设置用户信息
	function set(value: User.Info) {
		info.value = value;
		storage.set("userInfo", value);
	}

	// 更新用户信息
	async function update(data: User.Info & { [key: string]: any }) {
		set(deepMerge(info.value, data));
		return service.staff.info.updatePerson(data);
	}

	// 清除用户
	function clear() {
		storage.remove("userInfo");
		storage.remove("token");
		storage.remove("refreshToken");
		// 商城会话随员工会话一并清理(切号后新账号重新签票)
		clearMallSession();
		token.value = "";
		info.value = undefined;
	}

	// 退出
	function logout() {
		clear();
		router.login({ reLaunch: true });
	}

	// 获取用户信息
	async function get() {
		// 体验模式：返回内存中的体验用户信息，不发请求、不写 userInfo、绝不触发登出
		if (isExperienceActive()) {
			return getExperienceUserInfo() as any;
		}
		return service.staff.info
			.person()
			.then((res) => {
				if (res) {
					set(res);
				}
				return res;
			})
			.catch((err) => {
				// 会话失效的跳转由 request.ts 处理；登录页内 logout 会 reLaunch 销毁页面，导致错误提示渲染不出来，
				// 所以登录页只清空状态，错误透传给调用方展示
				if (router.path == router.pages.login) {
					clear();
				} else {
					logout();
				}
				throw err;
			});
	}

	return {
		token,
		setToken,
		setCredentials,
		refreshToken,
		info,
		get,
		set,
		update,
		logout,
	};
});

export { useUserStore };
