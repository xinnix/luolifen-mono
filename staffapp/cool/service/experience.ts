import { isExperienceActive } from "/@/mock/experience/state";

/**
 * 体验模式服务层入口（静态薄封装）。
 *
 * state 模块轻量、随主包加载；fixtures / handlers 放独立模块，
 * 只有体验态真正发起请求时才动态 import（正常模式永不加载）。
 */

export {
	EXPERIENCE_STORAGE_KEY,
	EXPERIENCE_TOAST,
	EXPERIENCE_PERSONAS,
	EXPERIENCE_ROLE_ORDER,
	experience,
	isExperienceActive,
	getExperiencePersona,
	getExperienceStaff,
	getExperienceMallSession,
	getExperienceUserInfo,
	getExperienceChatChips,
	startExperience,
	exitExperience,
	__resetExperienceStateForTest,
} from "/@/mock/experience/state";

async function loadHandlers() {
	return import("/@/mock/experience/handlers");
}

/** 接管 mall.ts 的 mallRequest */
export async function experienceMallRequest(path: string, data?: any, method?: string) {
	if (!isExperienceActive()) throw new Error("体验模式未开启");
	const mod = await loadHandlers();
	return mod.experienceMallRequest(path, data, method);
}

/** 接管旧 request.ts / staff-guide / staff-bx */
export async function experienceLegacyRequest(url: string, data?: any, method?: string) {
	if (!isExperienceActive()) throw new Error("体验模式未开启");
	const mod = await loadHandlers();
	return mod.experienceLegacyRequest(url, data, method);
}

/** 接管问小芬同步对话 */
export async function experienceChatSync(path: string, data?: any) {
	if (!isExperienceActive()) throw new Error("体验模式未开启");
	const mod = await loadHandlers();
	return mod.experienceChatSync(path, data);
}

/** 接管问小芬流式对话 */
export async function experienceChatStream(
	path: string,
	data: any,
	onEvent: (e: any) => void
): Promise<void> {
	if (!isExperienceActive()) throw new Error("体验模式未开启");
	const mod = await loadHandlers();
	await mod.experienceChatStream(path, data, onEvent);
}
