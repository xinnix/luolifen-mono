import uni from "@dcloudio/vite-plugin-uni";
import path from "path";
import { defineConfig, loadEnv } from "vite";
import { cool } from "@cool-vue/vite-plugin";
import { proxy } from "./config/proxy";
import { buildVersionPlugin, collectBuildVersion } from "./config/build-version";

function resolve(dir: string) {
	return path.resolve(__dirname, dir);
}

// https://vitejs.dev/config

export default defineConfig(({ mode }) => {
	// 测试环境的两个变量（写在项目根目录不入库的 .env.production.local 里）在这里取出来，做成编译期常量。
	// 不这样做的话，Vite 遇到没定义的 import.meta.env.XXX，会把整个 env 对象（含本机绝对路径）打进产物。
	const env = loadEnv(mode, __dirname);
	if (env.VITE_APP_ENV === "staging" && !env.VITE_APP_HOST) {
		throw new Error(
			"测试环境缺少 VITE_APP_HOST，请在项目根目录的 .env.production.local 里配置测试域名"
		);
	}

	const appVersion = collectBuildVersion(__dirname);

	return {
		define: {
			// 1204 演示层只在显式开启时进入运行时；产线包默认走真接口。
			__MOCK__: JSON.stringify(env.VITE_STAFF_MOCK === "1"),
			// 构建期版本信息（版本号 / 短 commit / 构建时间 / 是否含未提交改动）
			__APP_VERSION__: JSON.stringify(appVersion),
			"import.meta.env.VITE_STAFF_MOCK": JSON.stringify(env.VITE_STAFF_MOCK ?? ""),
			"import.meta.env.VITE_APP_ENV": JSON.stringify(env.VITE_APP_ENV ?? ""),
			"import.meta.env.VITE_APP_HOST": JSON.stringify(env.VITE_APP_HOST ?? ""),
		},
			plugins: [
				uni(),
				// 无论 dev 还是 build，EPS 均通过 config/proxy.ts 固定拉取 http://127.0.0.1:8001/app/base/comm/eps；
				// 本地后端未启动时自动回退使用仓库内的 build/cool/eps.json。
				cool({
					type: "app",
					proxy,
				}),
				buildVersionPlugin(appVersion),
			],
			css: {
				preprocessorOptions: {
					scss: {
						silenceDeprecations: ["legacy-js-api", "import"],
					},
				},
			},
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
