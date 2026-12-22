const proxy = {
	"/dev/": {
		target: "http://127.0.0.1:8082",
		changeOrigin: true,
		rewrite: (path: string) => path.replace(/^\/dev/, ""),
	},

	"/prod/": {
		target: "https://yima.classmaster.cn",
		changeOrigin: true,
		rewrite: (path: string) => path.replace(/^\/prod/, "/api"),
	},
};

const value = process.env.NODE_ENV === "production" ? "prod" : "dev";
// 请保留下面这行：@cool-vue/vite-plugin 通过正则读取此文件里的固定值来决定 EPS 拉取地址，
// 保留后可确保 dev 与 build 均统一从 http://127.0.0.1:8082 拉取 EPS。
// const value = "dev";
const host = proxy[`/${value}/`]?.target;

export { proxy, host, value };
