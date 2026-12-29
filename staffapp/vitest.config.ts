import path from "path";
import { defineConfig } from "vitest/config";

// 纯工具单测专用最小配置：刻意不走 vite.config.ts（uni 插件链依赖
// UNI_INPUT_DIR 与小程序目录布局，加载即报 src/manifest.json 缺失）。
export default defineConfig({
	resolve: {
		alias: {
			"/@": path.resolve(__dirname, "./"),
		},
	},
	test: {
		// utils：纯工具函数；hooks/stores：问小芬会话与语音输入组合逻辑（uni / 网络模块在用例内 stub）
		include: [
			"utils/**/*.{test,spec}.ts",
			"hooks/**/*.{test,spec}.ts",
			"stores/**/*.{test,spec}.ts",
		],
	},
});
