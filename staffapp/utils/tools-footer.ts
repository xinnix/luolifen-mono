import {
	APP_VERSION,
	formatVersionLine,
	type AppVersion,
} from "/@/utils/app-version";

export interface ToolsFooterState {
	/** 工具页底部当前版本一行（与「我的」页底部同口径） */
	versionLine: string;
}

/**
 * 工具页底部展示状态：仅当前版本一行，
 * 复用 APP_VERSION 与 formatVersionLine，与「我的」页底部版本展示同口径。
 */
export function resolveToolsFooter(
	version: AppVersion = APP_VERSION
): ToolsFooterState {
	return {
		versionLine: formatVersionLine(version),
	};
}
