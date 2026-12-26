import { reactive } from "vue";
import { setExperienceResetListener } from "./state";

/**
 * 体验模式本地可变数据（demo store）。
 *
 * 所有写操作只改这里的 reactive 状态，不访问网络、不写任何真实登录态；
 * 角色切换 / 退出体验时由 state.ts 回调 resetDemoStore() 复位。
 */

export interface DemoStore {
	/** 任务：id -> { status, outcome } */
	tasks: Record<string, { status: string; outcome?: string; dueAt?: string }>;
	/** 任务生成过话术的 id（生成后脚本可能变化） */
	scripted: Record<string, boolean>;
	/** 已催办任务 */
	urged: Record<string, boolean>;
	/** 顾客新增记忆：customerId -> memory[] */
	memoriesAdded: Record<string, any[]>;
	/** 美导管辖门店覆盖：guideExtId -> storeExternalIds */
	guideStores: Record<number, number[]>;
	/** 门店负责美导覆盖：storeExternalId -> guideExtIds */
	storeGuides: Record<number, number[]>;
	/** 巡店签到：storeId -> ISO 时间 */
	visits: Record<number, string>;
	/** 到店核销结果：orderId -> fulfillResult */
	fulfilled: Record<string, any>;
	/** 口述业绩草稿（最近一次） */
	perfDraft: any;
	/** 业绩登记记录 */
	perfAdded: any[];
	/** 积分激活 */
	pointsActivated: Record<string, any>;
	/** 存量券核销 */
	couponsVerified: Record<string, any>;
	/** 美容师注册 / 美容师管理列表变更 */
	experts: any[];
	/** 内容发布回填：contentId -> platforms[] */
	published: Record<string, string[]>;
	/** 内容成稿缓存：`${contentId}:${platform}` -> remix 数据 */
	remixCache: Record<string, any>;
	/** 资讯已读 */
	readNews: Record<string, boolean>;
	readAll: boolean;
	/** 资讯新增评论：newsId -> comment[] */
	commentsAdded: Record<string, any[]>;
	/** 评论点赞：commentId -> { liked, likesCount } */
	commentLikes: Record<string, { liked: boolean; likesCount: number }>;
	/** 小芬对话计数（仅演示使用） */
	chatCount: number;
	/** 体验模式语音口述轮播游标（按角色隔离，切角色自动复位） */
	asrCursorByRole: Record<string, number>;
	/** 体验模式悬浮球首次轻引导是否已展示 */
	fabVoiceHintShown: boolean;
}

function initialExperts() {
	return [
		{ id: 1, name: "苏晚", phone: "136 **** 4180", dealerId: 3, dealerName: "清本美业·西湖店", status: 1, createTime: "2026-11-02 10:20" },
		{ id: 2, name: "林溪", phone: "137 **** 2296", dealerId: 3, dealerName: "清本美业·西湖店", status: 1, createTime: "2026-11-15 14:05" },
	];
}

function createInitial(): DemoStore {
	return {
		tasks: {},
		scripted: {},
		urged: {},
		memoriesAdded: {},
		guideStores: {},
		storeGuides: {},
		visits: {},
		fulfilled: {},
		perfDraft: null,
		perfAdded: [],
		pointsActivated: {},
		couponsVerified: {},
		experts: initialExperts(),
		published: {},
		remixCache: {},
		readNews: {},
		readAll: false,
		commentsAdded: {},
		commentLikes: {},
		chatCount: 0,
		asrCursorByRole: {},
		fabVoiceHintShown: false,
	};
}

export const demo = reactive<DemoStore>(createInitial());

export function resetDemoStore() {
	Object.assign(demo, createInitial());
}

// 角色切换 / 退出体验时复位体验数据
setExperienceResetListener(resetDemoStore);
