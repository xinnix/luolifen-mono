import { host, value } from "./proxy";

export default {
	// 根地址
	host,

	// 美丽俱乐部（meiliclub）对外基址：本地开发直连本机 meiliclub API（3030）
	mallHost: "http://127.0.0.1:3030",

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
