import uni from "@dcloudio/vite-plugin-uni"; // ！此依赖不能安装
import path from "path";
import { defineConfig } from "vite";
import { cool } from "@cool-vue/vite-plugin";
import { proxy } from "./config/proxy";

function resolve(dir: string) {
	return path.resolve(__dirname, dir);
}

// https://vitejs.dev/config

export default defineConfig(() => {
	return {
		plugins: [
			uni(),
			cool({
				type: "app",
				proxy,
			}),
		],
		server: {
			port: 9900,
			proxy,
			hmr: {
				overlay: true,
			},
		},
		optimizeDeps: {
			// uni-app 页面是懒加载动态 import，vite 启动扫描发现不了 useH5Scanner 里的
			// @zxing/library，会在首次进入扫码页时中途重新预构建，触发 504 Outdated
			// Optimize Dep。声明在启动时预构建，避免该问题。
			include: ["@zxing/library"],
		},
		resolve: {
			alias: {
				"/@": resolve("./"),
				"/$": resolve("./uni_modules/"),
			},
		},
	};
});
