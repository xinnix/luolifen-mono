import {
	APP_VERSION,
	formatVersionLine,
	type AppVersion,
} from "/@/utils/app-version";

/** 工具页底部「关于我们」入口文案与路由 */
export const ABOUT_ENTRY_TITLE = "关于我们";
export const ABOUT_ENTRY_ROUTE = "/pages/user/about";

export interface ToolsFooterContext {
	/** 是否 MOCK 演示分支 */
	mock: boolean;
	/** 是否体验模式 */
	experienceActive: boolean;
	/** 是否真实登录态 */
	loggedIn: boolean;
}

export interface ToolsFooterState {
	/** 关于我们入口是否展示 */
	aboutVisible: boolean;
	aboutTitle: string;
	aboutRoute: string;
	/** 工具页底部当前版本一行（与「我的」页底部同口径） */
	versionLine: string;
}

/**
 * 工具页底部展示状态。
 * 「关于我们」只读版本信息、不涉及登录态，真实登录 / 未登录 / 体验模式 / MOCK 演示一律可见。
 */
export function resolveToolsFooter(
	_ctx: ToolsFooterContext,
	version: AppVersion = APP_VERSION
): ToolsFooterState {
	return {
		aboutVisible: true,
		aboutTitle: ABOUT_ENTRY_TITLE,
		aboutRoute: ABOUT_ENTRY_ROUTE,
		versionLine: formatVersionLine(version),
	};
}
