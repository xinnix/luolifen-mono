import { proxy } from "./proxy";
import { isStaging } from "./env";

export default {
	// 根地址：正式环境固定；测试环境取 .env.production.local 里的 VITE_APP_HOST
	host: isStaging ? import.meta.env.VITE_APP_HOST : proxy["/prod/"].target,

	// 美丽俱乐部（meiliclub）对外基址（企微 OAuth 授权页入口等 H5 页所在域）：
	// 测试环境用 meiliclub 测试域名，正式环境用其生产主域（与 meiliclub 小程序生产 API 主域一致）
	mallHost: isStaging ? "https://mall-staging.luolifen.cn" : "https://meiliclub.classmaster.cn",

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
