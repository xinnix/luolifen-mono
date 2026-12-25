import dev from "./dev";
import prod from "./prod";
import { isStaging } from "./env";

// 是否开发模式
export const isDev = import.meta.env.MODE === "development";

// 代理环境
const proxy = isDev ? dev : prod;

// 配置
// 注意：这里不要用对象展开（...proxy）合并。小程序构建会把 prod.js 的
// 默认导入内联成 `...require("./prod.js").prod`，微信开发者工具解析这种
// 写法异常，运行时报 `module 'config/prod.js' is not defined`。
// 用 Object.assign 合并，产物是 `require("./prod.js").prod`，取值不变。
export const config = Object.assign(
	{
		// 应用信息
		app: {
			// 应用名称
			name: "COOL-UNI",
			// 应用描述
			desc: "uniapp快速开发脚手架",
			// 页面配置
			pages: {
				login: "/pages/user/login",
			},
			// 微信配置
			wx: {
				debug: false,
			},
		},

		// 忽略
		ignore: {
			token: [],
		},
	},
	proxy
);

export * from "./proxy";
export * from "./env";
