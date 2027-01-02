import { defineStore } from 'pinia';
import { ref } from 'vue';
import { storage } from '/@/cool/utils';
import { service, router } from '/@/cool';

// 本地缓存
const data = storage.info();

export const useUserStore = defineStore('user', function () {
	// 标识
	const token = ref<string>(data.token);

	// 设置标识
	function setToken(data: {
		token: string;
		expire: number;
		refreshToken: string;
		refreshExpire: number;
	}) {
		// 请求的唯一标识
		token.value = data.token;
		storage.set('token', data.token, data.expire);

		// 刷新 token 的唯一标识
		storage.set('refreshToken', data.refreshToken, data.refreshExpire);
	}

	// 刷新标识
	async function refreshToken(): Promise<string> {
		return new Promise((resolve, reject) => {
			service.base.open
				.refreshToken({
					refreshToken: storage.get('refreshToken')
				})
				.then(res => {
					setToken(res);
					resolve(res.token);
				})
				.catch(err => {
					logout();
					reject(err);
				});
		});
	}

	// 用户信息
	const info = ref<any>(data.userInfo);

	// 当前登录身份（统一身份 P1；legacy 账号为空）
	const identity = ref<any>(storage.get('base.identity') || null);

	// 当前账号可选身份列表
	const identities = ref<any[]>(storage.get('base.identities') || []);

	// 设置当前身份
	function setIdentity(value: any) {
		identity.value = value || null;

		if (value) {
			storage.set('base.identity', value);
		} else {
			storage.remove('base.identity');
		}
	}

	// 设置身份列表
	function setIdentities(list: any[]) {
		identities.value = Array.isArray(list) ? list : [];

		if (identities.value.length > 0) {
			storage.set('base.identities', identities.value);
		} else {
			storage.remove('base.identities');
		}
	}

	// 设置用户信息
	function set(value: any) {
		info.value = value;
		storage.set('userInfo', value);
	}

	// 清除用户
	function clear() {
		storage.remove('userInfo');
		storage.remove('token');
		storage.remove('base.identity');
		storage.remove('base.identities');
		token.value = '';
		info.value = null;
		identity.value = null;
		identities.value = [];
	}

	// 退出
	async function logout() {
		clear();
		router.clear();
		router.push('/login');
	}

	// 获取用户信息
	async function get() {
		return service.base.comm.person().then(res => {
			set(res);
			return res;
		});
	}

	return {
		token,
		info,
		identity,
		identities,
		get,
		set,
		logout,
		clear,
		setToken,
		setIdentity,
		setIdentities,
		refreshToken
	};
});
