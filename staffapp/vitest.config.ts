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
		include: ["utils/**/*.test.ts"],
	},
});
