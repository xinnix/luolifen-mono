import { host, value } from "./proxy";

export default {
	// 根地址
	host,

	// 美丽俱乐部（meiliclub）对外基址：开发环境使用 meiliclub 开发域名
	mallHost: "https://meiliclub-dev.classmaster.cn",

	// 请求地址
	get baseUrl() {
		// #ifdef H5
		return `/${value}`;
		// #endif

		// #ifndef H5
		return this.host + "";
		// #endif
	},
};
