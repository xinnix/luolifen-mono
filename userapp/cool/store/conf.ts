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
	function setConf(data: any) {
		conf.value = data;
		// 访问
		storage.set("conf", data);
	}

	// 获取配置信息（合并 agentConf 和 globalConf）
	async function getConf() {
		const appId = uni.getAccountInfoSync().miniProgram.appId;

		try {
			// 并行获取 agentConf 和 globalConf
			const [agentConfRes, globalConfRes] = await Promise.all([
				service.brand.conf.list({ appId }),
				service.globalConf.conf.list()
			]);

			// 合并配置：agentConf 为主，globalConf 的字段会覆盖 agentConf 的同名字段
			const mergedConf = {
				...(agentConfRes?.[0] || {}),
				...(globalConfRes?.[0] || {})
			};

			setConf(mergedConf);
			return mergedConf;
		} catch (error) {
			console.error('获取配置失败:', error);
			setConf({});
			return {};
		}
	}

	return {
		getConf,
		conf,
	};
});

export { useConfStore };
