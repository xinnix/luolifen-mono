import { defineStore } from "pinia";
import { ref } from "vue";
import { deepMerge, storage } from "../utils";
import { router } from "../router";
import { service } from "../service";
import { useModeStore } from "./mode";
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

	// 刷新标识
	async function refreshToken() {
		return service.user.login
			.refreshToken({
				refreshToken: storage.get("refreshToken"),
			})
			.then((res) => {
				setToken(res);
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
		return service.user.info.updatePerson(data);
	}

	// 清除用户
	function clear() {
		storage.remove("userInfo");
		storage.remove("token");
		storage.remove("refreshToken");
		token.value = "";
		info.value = undefined;
		// 登出/账号切换时浏览模式重置为用户模式（新账号的身份由首页 syncIdentity 重新校验）
		useModeStore().reset();
	}

	// 退出
	function logout(reLaunch: boolean = false) {
		clear();
		router.login({ reLaunch });
	}

	// 获取用户信息
	async function get() {
		return service.user.info
			.person()
			.then((res) => {
				if (res) {
					set(res);
				}
				return res;
			})
			.catch((err) => {
				console.error("[用户信息] 获取用户信息失败:", err);
				// 修改：不再自动调用 logout()，而是让调用方决定如何处理
				// 这样可以避免在登录过程中因网络问题导致的跳转混乱
				// logout();
				throw err;
			});
	}

	return {
		token,
		setToken,
		refreshToken,
		info,
		get,
		set,
		update,
		logout,
	};
});

export { useUserStore };
