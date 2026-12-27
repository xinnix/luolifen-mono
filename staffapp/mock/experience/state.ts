import { reactive } from "vue";

/**
 * 员工端「体验模式」状态模块（静态、轻量，可被服务层/路由/页面同步读取）。
 *
 * 硬约束：
 * - 持久化只使用独立 key experience_session，绝不读写 token / account / mall_session / userInfo；
 * - fixtures 与 handlers 放独立模块，进入体验态或首次请求时再动态 import；
 * - 退出体验只清体验 key，不影响进入体验前已有的真实登录态。
 */

export const EXPERIENCE_STORAGE_KEY = "experience_session";

/** 体验角色选择页路径（退出体验后的落点，便于现场多人轮换角色） */
export const EXPERIENCE_ROLES_URL = "/pages/experience/index";

/** 登录页路径（角色选择页「返回登录」落点） */
export const STAFF_LOGIN_URL = "/pages/user/login";

/** 写操作统一轻提示文案 */
export const EXPERIENCE_TOAST = "体验模式：模拟提交，未写入系统";

export type ExperienceRoleKey = "hq" | "dealer" | "guide" | "manager" | "expert";

export interface ExperiencePersona {
	key: ExperienceRoleKey;
	name: string;
	avatarText: string;
	roleLabel: string;
	store: string;
	brandName: string;
	dealerName: string;
	scope: "HQ" | "DEALER" | "STORE" | "SELF";
	identities: string[];
	/** 角色卡标题 */
	title: string;
	/** 角色卡说明 */
	desc: string;
	/** 体验态展示用脱敏手机号 */
	phone: string;
	bg: string;
	fg: string;
}

/** 五个层级的体验角色（人物与 1216 演示世界口径一致） */
export const EXPERIENCE_PERSONAS: Record<ExperienceRoleKey, ExperiencePersona> = {
	hq: {
		key: "hq",
		name: "梁汐",
		avatarText: "梁",
		roleLabel: "总部",
		store: "罗丽芬总部",
		brandName: "罗丽芬",
		dealerName: "罗丽芬总部",
		scope: "HQ",
		identities: [],
		title: "总部 · 梁汐",
		desc: "罗丽芬总部 · 看全国大盘与辖区",
		phone: "138 **** 0001",
		bg: "#EFE8F7",
		fg: "#6E47B0",
	},
	dealer: {
		key: "dealer",
		name: "刘敏",
		avatarText: "刘",
		roleLabel: "经销商",
		store: "杭州区域",
		brandName: "罗丽芬",
		dealerName: "杭州区域",
		scope: "DEALER",
		identities: [],
		title: "经销商 · 刘敏",
		desc: "杭州区域 · 管辖区 5 家门店",
		phone: "138 **** 1002",
		bg: "#F5F3FF",
		fg: "#6D28D9",
	},
	guide: {
		key: "guide",
		name: "周敏",
		avatarText: "周",
		roleLabel: "美导",
		store: "清本美业·西湖店",
		brandName: "清本美业",
		dealerName: "清本美业·西湖店",
		scope: "SELF",
		identities: ["guide"],
		title: "美导 · 周敏",
		desc: "清本美业·西湖店 · 下辖门店与巡店",
		phone: "137 **** 3316",
		bg: "#EFF6FF",
		fg: "#1D4ED8",
	},
	manager: {
		key: "manager",
		name: "陈立",
		avatarText: "陈",
		roleLabel: "店长",
		store: "清本美业·西湖店",
		brandName: "清本美业",
		dealerName: "清本美业·西湖店",
		scope: "STORE",
		identities: [],
		title: "店长 · 陈立",
		desc: "清本美业·西湖店 · 本店健康与员工",
		phone: "136 **** 5520",
		bg: "#ECFDF5",
		fg: "#047857",
	},
	expert: {
		key: "expert",
		name: "陈静",
		avatarText: "陈",
		roleLabel: "美容师",
		store: "拾光美肌·滨江店",
		brandName: "拾光美肌",
		dealerName: "拾光美肌·滨江店",
		scope: "SELF",
		identities: ["expert"],
		title: "美容师 · 陈静",
		desc: "拾光美肌·滨江店 · 顾客与今日行程",
		phone: "135 **** 6628",
		bg: "#FDF2F8",
		fg: "#BE185D",
	},
};

export const EXPERIENCE_ROLE_ORDER: ExperienceRoleKey[] = [
	"hq",
	"dealer",
	"guide",
	"manager",
	"expert",
];

interface StoredExperience {
	role: ExperienceRoleKey;
	startedAt: number;
}

export const experience = reactive({
	active: false,
	role: "" as ExperienceRoleKey | "",
	startedAt: 0,
});

function isRoleKey(value: unknown): value is ExperienceRoleKey {
	return typeof value === "string" && value in EXPERIENCE_PERSONAS;
}

function readStored(): StoredExperience | null {
	try {
		if (typeof uni === "undefined" || typeof uni.getStorageSync !== "function") return null;
		let raw: any = uni.getStorageSync(EXPERIENCE_STORAGE_KEY);
		if (typeof raw === "string" && raw) {
			try {
				raw = JSON.parse(raw);
			} catch (e) {
				return null;
			}
		}
		if (raw && typeof raw === "object" && isRoleKey(raw.role)) {
			return {
				role: raw.role,
				startedAt: Number(raw.startedAt) || Date.now(),
			};
		}
	} catch (e) {
		// storage 不可用按未进入体验处理
	}
	return null;
}

function writeStored(data: StoredExperience) {
	try {
		if (typeof uni !== "undefined" && typeof uni.setStorageSync === "function") {
			uni.setStorageSync(EXPERIENCE_STORAGE_KEY, data);
		}
	} catch (e) {
		// ignore
	}
}

function removeStored() {
	try {
		if (typeof uni !== "undefined" && typeof uni.removeStorageSync === "function") {
			uni.removeStorageSync(EXPERIENCE_STORAGE_KEY);
		}
	} catch (e) {
		// ignore
	}
}

// 模块加载时恢复上次未结束的体验态（只读体验 key）
const restored = readStored();
if (restored) {
	experience.active = true;
	experience.role = restored.role;
	experience.startedAt = restored.startedAt;
}

// 切换/退出角色时清理 demo store（由 store.ts 注册，避免 state 静态依赖 fixtures）
let resetListener: (() => void) | null = null;
export function setExperienceResetListener(fn: () => void) {
	resetListener = fn;
}

export function isExperienceActive(): boolean {
	return experience.active && isRoleKey(experience.role);
}

export function getExperiencePersona(role?: string): ExperiencePersona | null {
	const key = role || experience.role;
	return isRoleKey(key) ? EXPERIENCE_PERSONAS[key] : null;
}

/** 与 MallSession["staff"] 同构的身份对象（今日/工具页自动套用角色形态） */
export function getExperienceStaff() {
	const persona = getExperiencePersona();
	if (!persona) return null;
	return {
		name: persona.name,
		scope: persona.scope,
		dealerName: persona.dealerName,
		brandName: persona.brandName,
		identities: persona.identities.slice(),
		// 以下为体验态页面直接展示用的附加字段
		roleLabel: persona.roleLabel,
		store: persona.store,
	};
}

/** 体验态假会话（不写 mall_session、不签票、不访问网络） */
export function getExperienceMallSession() {
	const persona = getExperiencePersona();
	if (!persona) return null;
	return {
		mallBaseUrl: "experience://local",
		mallToken: "experience-local",
		expireAt: Date.now() + 24 * 3600 * 1000,
		staff: {
			name: persona.name,
			scope: persona.scope,
			dealerName: persona.dealerName,
			brandName: persona.brandName,
			identities: persona.identities.slice(),
		},
	};
}

/** 体验态用户信息（仅内存返回，绝不写入 userInfo/token） */
export function getExperienceUserInfo() {
	const persona = getExperiencePersona();
	if (!persona) return undefined;
	const dealerId =
		persona.key === "hq" ? 1 : persona.key === "dealer" ? 2 : persona.key === "manager" ? 3 : 4;
	return {
		id: 0,
		username: `experience_${persona.key}`,
		nickName: persona.name,
		name: persona.name,
		phone: persona.phone,
		avatarUrl: "",
		dealerId,
		dealerName: persona.store,
		roleName: persona.roleLabel,
		adminId: 1,
		admin: {
			id: 0,
			name: persona.name,
			roleName: persona.roleLabel,
			headImg: "",
			dealerId,
			dealer: { id: dealerId, name: persona.store, isStore: persona.scope === "STORE" ? 1 : 0 },
		},
	};
}

/** 选择角色进入（或切换）体验模式：重置 demo store，只写体验 key */
export function startExperience(role: ExperienceRoleKey): boolean {
	const persona = getExperiencePersona(role);
	if (!persona) return false;
	resetListener?.();
	experience.active = true;
	experience.role = role;
	experience.startedAt = Date.now();
	writeStored({ role, startedAt: experience.startedAt });
	return true;
}

/** 退出体验：只清体验 key 与体验内存态，不触碰任何真实登录态 */
export function exitExperience(): void {
	experience.active = false;
	experience.role = "";
	experience.startedAt = 0;
	removeStored();
	resetListener?.();
}

/** 角色化的问小芬示例问题（轻量文案，随角色选择展示） */
export function getExperienceChatChips(): string[] {
	const role = experience.role;
	if (role === "hq") return ["今天全国大盘怎么样？", "哪家门店需要重点关注？", "总部待办有哪些？"];
	if (role === "dealer") return ["辖区哪家店最需要关注？", "哪几单快被自动确认了？", "11 月辖区卖了多少？"];
	if (role === "guide") return ["我这个月卖了多少？", "我今天该跟进谁？", "给 30 天没来的顾客建回访"];
	if (role === "manager") return ["今天谁的任务逾期了？", "店里哪一项要改善？", "我这个月卖了多少？"];
	if (role === "expert") return ["我今天先回访谁？", "我的销售积分有多少？", "王艳最近来过吗？"];
	return [];
}

/** 测试辅助：从 storage 重新加载状态（仅单测使用） */
export function __resetExperienceStateForTest() {
	experience.active = false;
	experience.role = "";
	experience.startedAt = 0;
	resetListener = null;
}
