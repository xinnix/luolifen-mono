import { proxy } from "./proxy";
import { isStaging } from "./env";

export default {
	// 根地址：正式环境固定；测试环境取 .env.production.local 里的 VITE_APP_HOST
	host: isStaging ? import.meta.env.VITE_APP_HOST : proxy["/prod/"].target,

	// 请求地址
	get baseUrl() {
		// #ifdef H5
		return "/api";
		// #endif

		// #ifndef H5
		return this.host + "/api";
		// #endif
	},
};
