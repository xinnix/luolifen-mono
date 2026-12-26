import { isExperienceActive } from "/@/mock/experience/state";
// #ifndef H5
// 小程序端不支持运行时动态 import（uni-mp-vite 的 dynamicImportPolyfill 会把
// import() 降级成路径字符串，调用其导出会报 "xxx is not a function"），只能静态引入。
import * as handlersModule from "/@/mock/experience/handlers";
// #endif

/**
 * 体验模式服务层入口（静态薄封装）。
 *
 * state 模块轻量、随主包加载；fixtures / handlers 放独立模块，
 * H5 端只有体验态真正发起请求时才动态 import（正常模式永不加载）；
 * 小程序端因构建限制只能静态引入。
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
	// #ifdef H5
	return import("/@/mock/experience/handlers");
	// #endif
	// #ifndef H5
	return handlersModule;
	// #endif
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
	onEvent: (e: any) => void,
	onAbortRegister?: (abortFn: () => void) => void
): Promise<void> {
	if (!isExperienceActive()) throw new Error("体验模式未开启");
	const mod = await loadHandlers();
	await mod.experienceChatStream(path, data, onEvent, onAbortRegister);
}

/** 接管问小芬语音转写（体验模式模拟转写，不再报错） */
export async function experienceAsrUpload(path: string, filePath: string) {
	if (!isExperienceActive()) throw new Error("体验模式未开启");
	const mod = await loadHandlers();
	return mod.experienceAsrUpload(path, filePath);
}
