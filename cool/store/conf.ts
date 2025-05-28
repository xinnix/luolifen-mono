import { defineStore } from "pinia";
import { ref } from "vue";
import { storage } from "../utils";
import { service } from "../service";

// 本地缓存
const data = storage.info();
const useConfStore = defineStore("conf", function () {
	// 标识
	const conf = ref(data.conf || {});

	// 设置标识
	function setConf(data: Eps.BrandConfEntity) {
		conf.value = data;
		// 访问
		storage.set("conf", data);
	}

	// 获取用户信息
	async function getConf() {
		const appId = uni.getAccountInfoSync().miniProgram.appId;
		return service.brand.conf
			.list({ appId })
			.then((res) => {
				if (res) {
					setConf(res[0]);
				}
				return res[0];
			})
			.catch(() => {
				setConf({});
			});
	}

	return {
		getConf,
		conf,
	};
});

export { useConfStore };
