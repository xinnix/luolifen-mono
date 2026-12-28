/**
 * 员工端演示数据
 *
 * 数据来源：1204 会议《罗丽芬经销商助手-门店员工端演示》data.js。
 * 今天 / 任务 / 营销 / 资讯 / 顾客 目前后端尚无对应接口（顾客端点 M3-C 并行开发中），
 * 先以本文件 mock 数据驱动；收发货、库存、美容师等「工具」入口仍走原有真实接口。
 * 后续接入真实接口时，只需替换本文件与 mock/store.ts 的适配层。
 */

export type RoleKey = "guide" | "manager" | "dealer";

export interface Metric {
	v: string;
	l: string;
	d?: string;
	tone?: string;
}

export interface BriefItem {
	title: string;
	kind: string;
	note: string;
}

export interface FlowAction {
	title: string;
	desc: string;
	ok: string;
	cancel: string;
	tool: [string, string];
	result: string;
}

export interface Flow {
	q: string;
	stage: string;
	tools: [string, string][];
	text: string;
	card?:
		| { type: "list"; rows: [string, string][] }
		| { type: "metrics"; items: [string, string, string?][] };
	link?: string;
	linkToast?: string;
	openFirst?: boolean;
	action?: FlowAction;
}

export interface Task {
	id: string;
	kind: string;
	title: string;
	sub: string;
	due: string;
	dueKind?: "" | "warn" | "overdue";
	/** 挂靠顾客 id（M3-F 演示「查看顾客」跳转用） */
	customerId?: string;
	/** 顾客企微外部联系人 external_userid（演示「去会话」按钮用） */
	externalUserId?: string;
	points?: string[];
	script?: string;
	alt?: string;
	next?: string;
	okToast?: string;
	rows?: [string, string][];
	tip?: string;
	primary?: { label: string; toast?: string; done?: boolean; draft?: string; draftToast?: string };
	secondary?: { label: string; toast: string };
	_batch?: boolean;
}

export interface Role {
	label: string;
	name: string;
	short: string;
	role: string;
	store: string;
	bg: string;
	fg: string;
	mtitle: string;
	metrics: Metric[];
	brief: { headline: string; items: BriefItem[]; actions: { key: string; label: string; toast?: string }[] };
	tasks: Task[];
	placeholder: string;
	sheetSub: string;
	chips: { k: string; q: string }[];
	flows: Record<string, Flow>;
}

export interface MktItem {
	id: string;
	pack: string;
	title: string;
	from: string;
	pub: number;
	pre: Record<string, string | boolean>;
	fixed?: string;
	fx: { text: string; images: number; hint: string };
	xhs: { titles: string[]; body: string; tags: string[]; images: number; hint: string };
	dy: {
		hook: string;
		shots: [string, string, string][];
		tags: string[];
		tip: string;
	};
}

export interface NewsItem {
	id: string;
	cat: string;
	title: string;
	source: string;
	from: string;
	reads: number;
	top?: boolean;
	fresh?: boolean;
	ai: string;
	points: string[];
	takeaway: string;
	body: string[];
	comments: {
		name: string;
		role?: string;
		store?: string;
		time: string;
		text: string;
		likes: number;
		hq?: boolean;
	}[];
}

export const KIND: Record<string, [string, string]> = {
	repurchase: ["复购", "k-repurchase"],
	follow: ["回访", "k-follow"],
	birthday: ["生日", "k-birthday"],
	after: ["售后", "k-after"],
	receive: ["待收货", "k-receive"],
	exception: ["异常", "k-exception"],
	stock: ["库存", "k-stock"],
	manage: ["督办", "k-manage"],
	audit: ["核查", "k-audit"],
	material: ["营销", "k-material"],
};

export const ROLES: Record<RoleKey, Role> = {
	guide: {
		label: "美导",
		name: "周敏",
		short: "周",
		role: "美导",
		store: "杭州西湖店",
		bg: "#EFF6FF",
		fg: "#1D4ED8",
		mtitle: "我的本月数据",
		metrics: [
			{ v: "¥12,860", l: "本月业绩", d: "+18.4%", tone: "up" },
			{ v: "38", l: "成交单数", d: "", tone: "" },
			{ v: "92.0%", l: "回访完成率", d: "46 次", tone: "" },
		],
		brief: {
			headline:
				"今天要跟进 4 位。先联系李姐：她 45 天前买的精华，按用量这周就用完了。",
			items: [
				{ title: "回访李姐", kind: "复购提醒", note: "精华快用完，正是提复购的时候" },
				{ title: "跟进王姐", kind: "回访", note: "上次说周末带朋友来体验" },
				{ title: "张阿姨后天生日", kind: "生日关怀", note: "提前约到店，把护理礼留好" },
			],
			actions: [
				{ key: "start", label: "开始回访" },
				{ key: "all", label: "看今天的安排" },
				{ key: "toast", label: "先登记业绩", toast: "跳转到业绩登记：按住说话，一句话出草稿" },
			],
		},
		tasks: [
			{
				id: "g1",
				kind: "repurchase",
				title: "李姐",
				sub: "焕活精华露快用完了",
				due: "今天",
				customerId: "c1",
				externalUserId: "wm_li_jie_demo_001",
				points: [
					"45 天前买了焕活精华露 30ml × 2，按每天 2 泵算，这周用完",
					"累计购买 4 次，认抗初老这条线",
					"上次回访：说最近熬夜、担心暗沉；只有周三、周五白天方便接电话",
				],
				script:
					"李姐，上次您拿的两瓶精华，按每天的用量这周差不多见底了。换季皮肤容易干，周五上午我在店里，您方便的话过来坐坐，我帮您看看皮肤状态。",
				alt: "李姐，算算日子您那两瓶精华快用完了，这周别断了保养。周五我在店，过来我给您做个补水检测，顺便把面霜的用法也给您讲讲。",
				next: "李姐说月底发工资再买。要我在月底再提醒一次吗？",
				okToast: "已记下「月底再买」，并在 30 日新建一条回访任务",
			},
			{
				id: "g2",
				kind: "follow",
				title: "王姐",
				sub: "上次说带朋友来体验",
				due: "今天",
				points: [
					"12 天前买了舒缓修护面膜 × 1",
					"上次回访：说周末带朋友来体验补水项目",
					"记得：朋友是敏感肌，怕刺激",
				],
				script:
					"王姐，上次您说周末带朋友来体验补水，这周六下午我把位置留出来了。您朋友是敏感肌的话也不用担心，我们用的都是温和项目。",
				alt: "王姐，周六下午的体验位我给您和朋友留好了。敏感肌做之前我会先帮她测一下耐受，您让她放心来。",
				next: "王姐约了周六 14:30 带朋友到店。要建一条周六的接待提醒吗？",
				okToast: "已建接待提醒：周六 14:30，王姐带朋友 1 位",
			},
			{
				id: "g3",
				kind: "birthday",
				title: "张阿姨",
				sub: "后天生日",
				due: "今天",
				points: ["累计购买 6 次，客单价最高", "偏爱身体护理线", "去年生日到店领过护理礼"],
				script:
					"张阿姨，后天就是您生日了，提前祝您生日快乐。今年的护理礼我给您留好了，这周哪天来都能领，来之前跟我说一声，我把时间给您留出来。",
				alt: "张阿姨，马上到您生日了，祝您生日快乐。店里备了一份护理礼，是您常用的身体护理那一套，这周过来就能领。",
				next: "张阿姨说周五上午过来领。要建一条周五的提醒吗？",
				okToast: "已建提醒：周五上午，张阿姨到店领生日礼",
			},
			{
				id: "g4",
				kind: "after",
				title: "陈女士",
				sub: "3 天前买了洁面慕斯，问问用得怎么样",
				due: "今天",
				points: [
					"3 天前买了氨基酸洁面慕斯 × 1",
					"首次购买，之前只在店里做过 1 次护理",
					"住在店对面小区，到店方便",
				],
				script:
					"陈女士，前几天拿的洁面慕斯用了几天啦？早上用完要是觉得紧，告诉我一声，我给您调一下用量。店里有新的补水体验，路过随时进来坐。",
				alt: "陈女士，洁面慕斯用着还顺手吗？头几天要是有点干是正常的，起泡后停留别超过一分钟。您住得近，什么时候想过来试试补水，提前说一声就好。",
				next: "陈女士说用着不错，想周末来做补水。要帮她约周末吗？",
				okToast: "已建回访任务：周末前确认陈女士的补水预约",
			},
			{
				id: "g5",
				kind: "repurchase",
				title: "赵先生",
				sub: "45 天前买的保湿乳液到期",
				due: "明天",
				points: [
					"45 天前买了保湿乳液 50ml × 1",
					"累计购买 2 次，偏好清爽质地",
					"上次是晚上 8 点后接的电话",
				],
				script:
					"赵先生，上次的乳液按日常用量差不多用一个多月了。天气转干，这次可以试试滋润一点的版本，您要的话我给您留一瓶。",
				alt: "赵先生，算下来您那瓶乳液这几天该用完了。最近降温皮肤容易起皮，需要补货跟我说，给您留货。",
				next: "赵先生说这周末路过店里来拿。要建一条周末的提醒吗？",
				okToast: "已建提醒：周末，赵先生到店取乳液",
			},
		],
		placeholder: "问小芬：我今天该跟进谁？",
		sheetSub: "你名下顾客的事，问我就行",
		chips: [
			{ k: "sales", q: "我这个月卖了多少？" },
			{ k: "who", q: "我今天该跟进谁？" },
			{ k: "create", q: "给 30 天没来的顾客建回访" },
		],
		flows: {
			sales: {
				q: "我这个月卖了多少？",
				stage: "正在查业绩…",
				tools: [["查业绩", "0.8 秒"]],
				text: "本月您卖了 ¥12,860，共 38 单，在店里排第 2，比上个月多了 18.4%。",
				card: {
					type: "metrics",
					items: [
						["¥12,860", "本月业绩", "+18.4%"],
						["38", "成交单数", ""],
						["第 2", "门店排名", "↑ 1 位"],
					],
				},
				link: "查看业绩明细",
				linkToast: "跳转到业绩明细",
			},
			who: {
				q: "我今天该跟进谁？",
				stage: "正在看今天的任务…",
				tools: [["查任务", "0.6 秒"]],
				text: "今天有 4 位要跟进。最该先联系李姐：她的精华这周用完，正是提复购的时候。",
				card: {
					type: "list",
					rows: [
						["李姐", "复购提醒 · 今天"],
						["王姐", "回访 · 今天"],
						["张阿姨", "生日关怀 · 今天"],
					],
				},
				link: "开始回访李姐",
				openFirst: true,
			},
			create: {
				q: "给 30 天没来的顾客建回访",
				stage: "正在找符合条件的顾客…",
				tools: [["找顾客", "1.2 秒"]],
				text: "找到 12 位 30 天没来的老客。给他们各建一条回访任务，从明天上午开始排，可以吗？",
				action: {
					title: "新建回访任务 · 12 条",
					desc: "对象：30 天未购买的顾客 · 从明天上午开始",
					ok: "确认创建",
					cancel: "先不用",
					tool: ["建任务", "0.4 秒"],
					result: "建好了。12 条任务已经排进明天的待办，话术到时我先写好。",
				},
			},
		},
	},

	manager: {
		label: "店长",
		name: "陈立",
		short: "陈",
		role: "店长",
		store: "杭州西湖店",
		bg: "#ECFDF5",
		fg: "#047857",
		mtitle: "本店本月数据",
		metrics: [
			{ v: "¥86,300", l: "本店本月业绩", d: "+6.2%", tone: "up" },
			{ v: "78.3%", l: "回访完成率", d: "5 条逾期", tone: "down" },
			{ v: "3", l: "低库存产品", d: "安全线 50 件", tone: "" },
		],
		brief: {
			headline:
				"今天有 5 件事。最要紧的是在途的 2 单货：其中 1 单明天 18:00 会被自动确认，先验这单。",
			items: [
				{ title: "验收在途货", kind: "待收货", note: "不验货也会被自动确认" },
				{ title: "3 个产品低于安全库存", kind: "低库存", note: "焕活精华露还能卖 4 天" },
				{ title: "小王还有 3 条回访逾期", kind: "督办", note: "今天早上先提醒她" },
			],
			actions: [
				{ key: "start", label: "去验货" },
				{ key: "all", label: "看今天的安排" },
				{ key: "toast", label: "看员工进度", toast: "跳转到员工进度：按人看任务完成率" },
			],
		},
		tasks: [
			{
				id: "m1",
				kind: "receive",
				title: "在途 2 单货待验收",
				sub: "总部发来 2 单，其中 1 单快到期",
				due: "明天 18:00",
				dueKind: "warn",
				rows: [
					["流转单", "LY1120031 · 总部发来"],
					["发出", "6 天前 · 4 箱 36 件"],
					["自动确认", "明天 18:00"],
					["另一单", "2 天前发出，不急"],
				],
				tip: "不验货也会被自动确认。验货时发现缺件，当场上报异常。",
				primary: { label: "去验货", toast: "跳转到扫码验货" },
				secondary: { label: "到点提醒我", toast: "已设提醒：明天 12:00" },
			},
			{
				id: "m2",
				kind: "exception",
				title: "异常单等总部处理",
				sub: "11 月 18 日上报，缺 2 箱",
				due: "已等 9 天",
				dueKind: "overdue",
				rows: [
					["流转单", "LY1108077 · 区域仓发来"],
					["异常", "缺 2 箱（18 件）"],
					["上报", "9 天前"],
					["状态", "总部处理中"],
				],
				tip: "超过 7 天未处理。建议催办，并把入库凭证留好。",
				primary: { label: "催一下", toast: "已提醒总部的处理人", done: true },
				secondary: { label: "查看凭证", toast: "跳转到异常单详情" },
			},
			{
				id: "m3",
				kind: "stock",
				title: "3 个产品低于安全库存",
				sub: "焕活精华露最紧，还能卖 4 天",
				due: "今天",
				rows: [
					["焕活精华露", "8 件 · 安全线 50"],
					["舒缓修护面膜", "21 件 · 安全线 50"],
					["洁面慕斯", "34 件 · 安全线 50"],
				],
				tip: "焕活精华露最近 30 天卖了 62 件，按这个速度还能卖 4 天。",
				primary: {
					label: "生成补货单草稿",
					toast: "草稿已生成：3 个产品共 120 件。到「发货」里核对后提交",
					draft: "草稿已生成 · 去核对",
					draftToast: "跳转到「发货」：核对补货单草稿",
				},
				secondary: { label: "看库存", toast: "跳转到库存页" },
			},
			{
				id: "m4",
				kind: "manage",
				title: "小王还有 3 条回访逾期",
				sub: "其中 1 位顾客的复购窗口快关了",
				due: "逾期 2 天",
				dueKind: "overdue",
				rows: [
					["王倩（小王）", "待办 6 条 · 逾期 3 条"],
					["周敏（小周）", "待办 5 条 · 逾期 0 条"],
				],
				tip: "小王昨天休息。逾期的 3 条里，李婷的复购窗口这两天就关了。",
				primary: {
					label: "提醒小王",
					toast: "已提醒小王，明早她的早报会把这 3 条排在最前面",
					done: true,
				},
				secondary: { label: "我来处理", toast: "已把 3 条任务转给你" },
			},
			{
				id: "m5",
				kind: "material",
				title: "总部新内容待派给同事",
				sub: "换季保湿专题 · 朋友圈图文",
				due: "今天",
				rows: [
					["内容", "朋友圈图文 5 张 · 文案 3 版"],
					["派发", "总部今天 09:12"],
				],
				tip: "派给同事后，每人会生成一条内容任务，文案按各自口吻改写。",
				primary: { label: "派给 3 位同事", toast: "已派给 3 位同事，各生成一条内容任务", done: true },
			},
		],
		placeholder: "问小芬：今天谁的任务逾期了？",
		sheetSub: "店里的事，问我就行",
		chips: [
			{ k: "overdue", q: "今天谁的任务逾期了？" },
			{ k: "stock", q: "哪些货快没了？" },
			{ k: "sales", q: "我这个月卖了多少？" },
		],
		flows: {
			overdue: {
				q: "今天谁的任务逾期了？",
				stage: "正在查员工的任务…",
				tools: [["查任务", "0.7 秒"]],
				text: "2 位员工手上有 5 条逾期回访，小王最多，有 3 条。要我提醒她们吗？",
				card: {
					type: "list",
					rows: [
						["王倩（小王）", "逾期 3 条"],
						["李婷（小李）", "逾期 2 条"],
					],
				},
				action: {
					title: "提醒 2 位员工",
					desc: "会出现在她们明早的早报第一条",
					ok: "确认提醒",
					cancel: "先不用",
					tool: ["发提醒", "0.3 秒"],
					result: "提醒已发出。她们明早的早报会把逾期任务排在第一条。",
				},
			},
			stock: {
				q: "哪些货快没了？",
				stage: "正在查库存…",
				tools: [["查库存", "0.9 秒"]],
				text: "3 个产品低于安全库存。焕活精华露最紧，最近 30 天卖了 62 件，还能卖 4 天。",
				card: {
					type: "list",
					rows: [
						["焕活精华露 30ml", "8 件 · 还能卖 4 天"],
						["舒缓修护面膜", "21 件 · 还能卖 11 天"],
						["氨基酸洁面慕斯", "34 件 · 还能卖 19 天"],
					],
				},
				action: {
					title: "生成补货单草稿",
					desc: "3 个产品 · 共 120 件 · 生成后到「发货」里核对",
					ok: "生成草稿",
					cancel: "先不用",
					tool: ["建草稿", "0.5 秒"],
					result: "补货单草稿已生成，共 120 件。到「发货」里核对无误再提交，提交前可以随时改。",
				},
			},
			sales: {
				q: "我这个月卖了多少？",
				stage: "正在查业绩…",
				tools: [["查业绩", "0.8 秒"]],
				text: "本店本月卖了 ¥86,300，共 212 单，在杭州 12 家门店里排第 3。",
				card: {
					type: "metrics",
					items: [
						["¥86,300", "本店本月业绩", "+6.2%"],
						["212", "成交单数", ""],
						["第 3", "杭州 12 店", "持平"],
					],
				},
				link: "查看门店看板",
				linkToast: "跳转到门店看板",
			},
		},
	},

	dealer: {
		label: "经销商",
		name: "刘敏",
		short: "刘",
		role: "操作员",
		store: "杭州区域经销商",
		bg: "#F5F3FF",
		fg: "#6D28D9",
		mtitle: "辖区本月数据",
		metrics: [
			{ v: "¥412,600", l: "辖区本月出货", d: "+5.7%", tone: "up" },
			{ v: "7", l: "在途流转单", d: "2 单临近自动确认", tone: "down" },
			{ v: "5", l: "低库存门店", d: "共 11 个产品", tone: "" },
		],
		brief: {
			headline:
				"今天有 4 件事。最要紧的是辖区有 2 单货明天 18:00 会被自动确认，门店还没验。",
			items: [
				{ title: "提醒 2 家门店验货", kind: "待收货", note: "西湖店、滨江店" },
				{ title: "2 个产品库存超阈值", kind: "积压", note: "眼霜 89 天没动销" },
				{ title: "3 家门店回访积压超 10 条", kind: "督办", note: "拱墅店最多，14 条" },
			],
			actions: [
				{ key: "start", label: "提醒门店" },
				{ key: "all", label: "看今天的安排" },
				{ key: "toast", label: "看辖区看板", toast: "跳转到辖区看板：汇总加单店下钻" },
			],
		},
		tasks: [
			{
				id: "d1",
				kind: "receive",
				title: "2 单货明天自动确认",
				sub: "门店还没验：西湖店、滨江店",
				due: "明天 18:00",
				dueKind: "warn",
				rows: [
					["西湖店", "1 单 · 4 箱 36 件 · 发出 6 天"],
					["滨江店", "1 单 · 2 箱 18 件 · 发出 5 天"],
				],
				tip: "门店不验货也会被自动确认。发条提醒，让店长先验货再确认。",
				primary: {
					label: "提醒这两家店",
					toast: "已提醒 2 位店长，会出现在他们今天首页的第一条",
					done: true,
				},
			},
			{
				id: "d2",
				kind: "stock",
				title: "2 个产品库存高于区域阈值",
				sub: "紧致眼霜 89 天没动销",
				due: "今天",
				rows: [
					["紧致眼霜 15ml", "1,260 件 · 阈值 1,000"],
					["焕活精华露 30ml", "1,180 件 · 阈值 1,000"],
					["动销", "眼霜已 89 天没有出库"],
				],
				tip: "辖区 5 家门店缺焕活精华露。从仓里调出去，比压在仓里划算。",
				primary: {
					label: "生成调拨单草稿",
					toast: "草稿已生成：调拨 400 件到辖区 4 家低库存门店。到「发货」里核对",
					draft: "草稿已生成 · 去核对",
					draftToast: "跳转到「发货」：核对调拨单草稿",
				},
				secondary: { label: "看库存", toast: "跳转到库存页" },
			},
			{
				id: "d3",
				kind: "audit",
				title: "窜货预警待核查",
				sub: "批次 B2611 的货在宁波被扫到",
				due: "今天",
				rows: [
					["预警", "宁波 · 3 次扫码验真"],
					["归属", "杭州区域 · 11 月发往拱墅店"],
				],
				tip: "同一批次在归属区域外被扫到 3 次，建议先问拱墅店这批货的流向。",
				primary: { label: "发起核查", toast: "已通知拱墅店店长说明该批次流向", done: true },
			},
			{
				id: "d4",
				kind: "manage",
				title: "3 家门店回访积压超 10 条",
				sub: "拱墅店连续 6 天排第一",
				due: "今天",
				rows: [
					["拱墅店", "14 条"],
					["余杭店", "11 条"],
					["滨江店", "10 条"],
				],
				tip: "拱墅店已经连续 6 天排第一，店长可能需要人手。",
				primary: { label: "提醒这 3 位店长", toast: "已提醒 3 位店长", done: true },
				secondary: { label: "下钻拱墅店", toast: "跳转到拱墅店看板" },
			},
		],
		placeholder: "问小芬：哪几单快被自动确认了？",
		sheetSub: "辖区的事，问我就行",
		chips: [
			{ k: "auto", q: "哪几单快被自动确认了？" },
			{ k: "low", q: "辖区哪些门店的货快没了？" },
			{ k: "sales", q: "这个月辖区卖了多少？" },
		],
		flows: {
			auto: {
				q: "哪几单快被自动确认了？",
				stage: "正在查流转单…",
				tools: [["查流转单", "0.7 秒"]],
				text: "辖区有 2 单货明天 18:00 会被自动确认收货，门店都还没验。",
				card: {
					type: "list",
					rows: [
						["西湖店", "4 箱 · 明天 18:00"],
						["滨江店", "2 箱 · 明天 18:00"],
					],
				},
				action: {
					title: "提醒 2 位店长验货",
					desc: "西湖店陈立 · 滨江店孙悦 · 出现在他们今天首页第一条",
					ok: "确认提醒",
					cancel: "先不用",
					tool: ["发提醒", "0.3 秒"],
					result: "提醒已发出。两位店长今天首页的第一条就是这件事。",
				},
			},
			low: {
				q: "辖区哪些门店的货快没了？",
				stage: "正在查各门店库存…",
				tools: [["查库存", "1.1 秒"]],
				text: "5 家门店有 11 个产品低于安全库存。拱墅店最紧，焕活精华露还能卖 2 天。",
				card: {
					type: "list",
					rows: [
						["拱墅店", "焕活精华露 · 还能卖 2 天"],
						["余杭店", "3 个产品低于安全线"],
						["滨江店", "2 个产品低于安全线"],
					],
				},
				action: {
					title: "生成调拨建议草稿",
					desc: "从区域仓调 380 件到 5 家门店 · 生成后到「发货」里核对",
					ok: "生成草稿",
					cancel: "先不用",
					tool: ["建草稿", "0.6 秒"],
					result: "调拨建议草稿已生成，共 380 件。到「发货」里核对后再提交。",
				},
			},
			sales: {
				q: "这个月辖区卖了多少？",
				stage: "正在查辖区业绩…",
				tools: [["查业绩", "0.9 秒"]],
				text: "辖区本月出货 ¥412,600，共 1,286 单，比上个月多 5.7%。",
				card: {
					type: "metrics",
					items: [
						["¥412,600", "辖区本月出货", "+5.7%"],
						["1,286", "出货单数", ""],
						["12", "辖区门店数", ""],
					],
				},
				link: "查看辖区看板",
				linkToast: "跳转到辖区看板",
			},
		},
	},
};

export const MKT: MktItem[] = [
	{
		id: "c1",
		pack: "图文 5 张 · 文案 3 版",
		title: "换季保湿专题",
		from: "总部今天 09:12 派发",
		pub: 128,
		pre: {},
		fx: {
			text: "这几天风一吹脸就开始紧绷的姐妹举手。不是缺水，是锁不住水。\n店里这周给补水护理加了「锁水」这一步，做完当天上妆都服帖。\n想来试的私我，周三、周五上午都有位置。",
			images: 3,
			hint: "护理前后对比放第 1 张，第 2 张放产品，第 3 张放店内环境",
		},
		xhs: {
			titles: [
				"换季脸紧绷？我在店里学到 3 步锁水法",
				"风一吹脸就干？补水别只拍水",
				"换季保湿，第 3 步才是关键",
			],
			body: "最近风一吹脸就紧绷，上妆还卡粉。\n\n在店里跟着做了几次，记下这 3 步：\n1. 先用温毛巾敷 30 秒\n2. 精华按 2 泵，掌心搓热再按压上脸\n3. 最后用面霜封住，这步别省\n\n做完当天上妆真的服帖很多。敏感肌的话第 1 步时间减半。\n\n想试的姐妹可以来店里找我，周三、周五上午都在。",
			tags: ["换季护肤", "保湿", "干皮自救", "补水护理", "护肤日常"],
			images: 4,
			hint: "首图用前后对比，第 2 张放产品，后 2 张放步骤图",
		},
		dy: {
			hook: "风一吹脸就紧绷的，进来听我说 30 秒。",
			shots: [
				["0–3 秒", "对着镜头，手指轻点脸颊", "风一吹脸就紧绷的，进来听我说 30 秒。"],
				["3–12 秒", "坐在护理床边，手里拿精华", "不是你缺水，是锁不住水。先敷温毛巾 30 秒，再按两泵精华，掌心搓热往上按压。"],
				["12–22 秒", "镜头给面霜和涂面霜的手", "关键在最后一步：用面霜封住。这步省了，前面全白做。"],
				["22–30 秒", "回到镜头，微笑", "周三、周五上午我在店里，想试的评论区扣 1。"],
			],
			tags: ["换季护肤", "保湿小妙招", "美容师日常"],
			tip: "竖屏拍，护理床边自然光最好。口播照着念就行，不用背。",
		},
	},
	{
		id: "c2",
		pack: "图文 4 张 · 文案 2 版",
		title: "熬夜急救面膜",
		from: "总部 3 天前 16:40 派发",
		pub: 86,
		pre: { xhs: "昨天" },
		fx: {
			text: "昨晚又熬夜了，早上脸色真的没法看。\n出门前敷了店里这款舒缓面膜 10 分钟，上妆才没那么卡。\n最近总熬夜的姐妹可以来店里试试，我给你们留两片。",
			images: 3,
			hint: "面膜放床头拍第 1 张，第 2 张放敷面特写，第 3 张放产品",
		},
		xhs: {
			titles: [
				"熬夜后脸色差？我早上只做这一件事",
				"急救面膜怎么选，美容师只看这一点",
				"总熬夜的姐妹，这片面膜帮过我很多个早上",
			],
			body: "昨晚追剧到两点，早上起来脸黄还出油。\n\n我的急救流程就三步：\n1. 冷水拍脸 10 下，先把油压下去\n2. 舒缓面膜冷藏 5 分钟再敷，10 分钟就摘\n3. 正常上妆，粉底里别再混精华\n\n面膜选温和的，成分表越短越好，敏感肌先在耳后试。\n\n店里这款我这周自己也在用，想试的来找我。",
			tags: ["熬夜急救", "面膜推荐", "早上护肤", "美容师日常"],
			images: 4,
			hint: "首图放面膜和闹钟同框，后面放三步流程",
		},
		dy: {
			hook: "熬夜的姐妹，早上别急着上妆。",
			shots: [
				["0–3 秒", "素颜对镜头，指眼下", "熬夜的姐妹，早上别急着上妆。"],
				["3–13 秒", "洗手台前，冷水拍脸", "先冷水拍 10 下，把油压下去，不然粉底全卡在 T 区。"],
				["13–23 秒", "从冰箱拿面膜，敷上", "面膜提前放冷藏，敷 10 分钟就摘，别贪久。"],
				["23–30 秒", "对镜头，展示上妆后的脸", "再做正常上妆，服帖很多。想试的评论区扣 1。"],
			],
			tags: ["熬夜护肤", "急救面膜", "早八人"],
			tip: "在洗手台实拍，开头 3 秒一定要素颜出镜。",
		},
	},
	{
		id: "c3",
		pack: "短视频脚本 + 封面图",
		title: "年底礼物清单",
		from: "总部上周五 10:05 派发",
		pub: 54,
		pre: {},
		fixed: "已自动改掉 1 处不合规表述：「最有面子」改为「很有面子」",
		fx: {
			text: "一到年底就不知道送什么？\n我按预算整理了一份护理礼清单，分了三档，送妈妈、送闺蜜都用得上。\n要清单的私我，我发给你。",
			images: 2,
			hint: "第 1 张放礼盒摆拍，第 2 张放手写清单",
		},
		xhs: {
			titles: [
				"年底送礼不踩雷：护理礼清单按预算分好了",
				"送妈妈送闺蜜都行，这份护理礼清单收好",
				"预算 300 以内，也能送出很有面子的护理礼",
			],
			body: "每年年底都被问送什么，今年干脆整理成清单。\n\n按预算分了三档：\n100 以内：小样礼盒，送同事邻居\n100 到 300：单片面膜加护手霜，送闺蜜\n300 以上：护理卡加正装，送妈妈婆婆\n\n都是店里常被回头客买走的，按预算选就行。包装可以帮忙写贺卡。\n\n要完整版的评论区扣清单。",
			tags: ["年底送礼", "礼物清单", "护理礼盒", "送妈妈的礼物"],
			images: 4,
			hint: "首图放三档礼盒的合影，后面每档各一张",
		},
		dy: {
			hook: "年底送礼还在纠结？30 秒给你一份清单。",
			shots: [
				["0–3 秒", "桌上摆三档礼盒，手依次点", "年底送礼还在纠结？30 秒给你一份清单。"],
				["3–12 秒", "拿起第一档", "100 以内，小样礼盒，送同事邻居，拿到手不尴尬。"],
				["12–22 秒", "拿起第二档、第三档", "100 到 300，面膜加护手霜送闺蜜。300 以上，护理卡加正装，送妈妈婆婆很有面子。"],
				["22–30 秒", "回到镜头", "要完整清单的，评论区扣清单，我发给你。"],
			],
			tags: ["年底送礼", "礼物清单", "美容师推荐"],
			tip: "礼盒提前摆好，一次拍完。三档要按从便宜到贵的顺序拿。",
		},
	},
	{
		id: "c4",
		pack: "朋友圈 + 顾客群文案",
		title: "门店护理体验日",
		from: "总部上周二派发",
		pub: 203,
		pre: { fx: "上周二" },
		fx: {
			text: "这周六店里做体验日，补水护理体验价 39.9，位置只有 12 个。\n带朋友来，两个人都送小样。\n想来的直接私我占位。",
			images: 2,
			hint: "第 1 张放体验价海报，第 2 张放护理室环境",
		},
		xhs: {
			titles: [
				"39.9 做一次补水护理，这家店本周六开放",
				"周末不知道去哪？来做个补水护理",
				"第一次做护理，我推荐这个体验日",
			],
			body: "这周六店里做体验日，补水护理体验价 39.9。\n\n流程大概 40 分钟：清洁、补水、锁水，做完脸上是那种喝饱水的感觉。\n\n位置只有 12 个，带朋友来两个人都送小样。\n\n第一次做护理也不用担心，做之前会先帮你测皮肤状态，全程不推销。\n\n想来可以私信我占位。",
			tags: ["补水护理", "体验日", "周末去哪", "美容院推荐"],
			images: 3,
			hint: "首图放海报，第 2 张放护理室，第 3 张放小样",
		},
		dy: {
			hook: "这周六 39.9 做一次补水护理，位置只有 12 个。",
			shots: [
				["0–3 秒", "对镜头，举三根手指", "这周六 39.9 做一次补水护理，位置只有 12 个。"],
				["3–13 秒", "在护理室走一圈", "全程 40 分钟，清洁、补水、锁水，做之前先帮你测皮肤状态。"],
				["13–22 秒", "展示小样", "带朋友来，两个人都送小样。"],
				["22–28 秒", "回到镜头", "全程不推销。想来评论区扣 1，我给你占位。"],
			],
			tags: ["补水护理", "体验日", "美容师日常"],
			tip: "提前把护理室收拾好，开自然光拍。",
		},
	},
];

export const TOOLS: Record<RoleKey, { icon: string; title: string; desc: string; tint: string; action: string }[]> = {
	guide: [
		{ icon: "inbox", title: "收货管理", desc: "查看和处理收货流转单", tint: "blue", action: "inBoundList" },
		{ icon: "plane", title: "发货 / 退货管理", desc: "扫码发货，查看发货记录", tint: "green", action: "outBoundList" },
		{ icon: "mic", title: "业绩登记", desc: "按住说一句话，出草稿", tint: "amber", action: "mock" },
		{ icon: "layers", title: "库存", desc: "查本店库存和预警", tint: "violet", action: "datapanel" },
		{ icon: "layers", title: "分账结算", desc: "分账明细与结算批次", tint: "green", action: "settlement" },
	],
	manager: [
		{ icon: "inbox", title: "收货管理", desc: "查看和处理收货流转单", tint: "blue", action: "inBoundList" },
		{ icon: "plane", title: "发货 / 退货管理", desc: "扫码发货，查看发货记录", tint: "green", action: "outBoundList" },
		{ icon: "undo", title: "用户退货", desc: "处理退货，回收积分", tint: "red", action: "returnList" },
		{ icon: "mic", title: "业绩登记", desc: "按住说一句话，出草稿", tint: "amber", action: "mock" },
		{ icon: "staff", title: "美容师管理", desc: "新增、删除美容师", tint: "violet", action: "expert" },
		{ icon: "layers", title: "库存", desc: "查本店库存和预警", tint: "blue", action: "datapanel" },
		{ icon: "user", title: "我的账户", desc: "账号、门店与退出登录", tint: "violet", action: "my" },
		{ icon: "layers", title: "分账结算", desc: "分账明细与结算批次", tint: "green", action: "settlement" },
	],
	dealer: [
		{ icon: "inbox", title: "收货管理", desc: "查看和处理收货流转单", tint: "blue", action: "inBoundList" },
		{ icon: "plane", title: "发货 / 退货管理", desc: "扫码发货，查看发货记录", tint: "green", action: "outBoundList" },
		{ icon: "layers", title: "库存", desc: "查仓库库存和预警", tint: "violet", action: "datapanel" },
		{ icon: "staff", title: "门店管理", desc: "辖区门店和店长", tint: "amber", action: "mock" },
		{ icon: "user", title: "我的账户", desc: "账号、门店与退出登录", tint: "violet", action: "my" },
		{ icon: "layers", title: "分账结算", desc: "分账明细与结算批次", tint: "green", action: "settlement" },
	],
};

export const SUMMARY: Record<RoleKey, any> = {
	guide: { type: "self", title: "本周回访", done: 18, total: 21, foot: "回访带来复购 3 单" },
	manager: {
		type: "people",
		title: "按员工汇总",
		rows: [
			{ name: "王倩", sub: "美导", todo: 6, od: 3, pct: 62.5 },
			{ name: "李婷", sub: "美导", todo: 4, od: 2, pct: 71.4 },
			{ name: "周敏", sub: "美导", todo: 5, od: 0, pct: 85.7 },
		],
	},
	dealer: {
		type: "people",
		title: "按门店汇总",
		rows: [
			{ name: "拱墅店", sub: "店长 黄敏", todo: 14, od: 6, pct: 58.1 },
			{ name: "余杭店", sub: "店长 徐磊", todo: 11, od: 3, pct: 66.7 },
			{ name: "滨江店", sub: "店长 孙悦", todo: 12, od: 2, pct: 70.0 },
			{ name: "西湖店", sub: "店长 陈立", todo: 9, od: 5, pct: 77.8 },
		],
	},
};

export const DONE_SEEDS: Record<RoleKey, [string, string, string, string][]> = {
	guide: [
		["after", "售后回访孙女士", "已联系", "昨天 15:20"],
		["repurchase", "复购提醒郑先生", "已复购 · 2 件", "昨天 11:04"],
		["follow", "回访吴阿姨", "有意向 · 周末到店", "周二"],
		["material", "发《熬夜急救面膜》小红书笔记", "带来 4 位咨询", "3 天前"],
	],
	manager: [
		["stock", "提交上周补货单", "3 个产品 · 120 件", "昨天 16:42"],
		["exception", "异常单缺件已补齐", "总部昨天处理完", "周二"],
		["manage", "提醒李婷处理逾期回访", "她当天完成 2 条", "周二"],
		["material", "派发《熬夜急救面膜》给 3 位同事", "已发 2 人次", "3 天前"],
	],
	dealer: [
		["receive", "提醒拱墅店验货", "当天已确认收货", "昨天 17:10"],
		["stock", "提交调拨单", "400 件到 4 家门店", "昨天"],
		["manage", "提醒余杭店店长", "当天完成 3 条", "周二"],
		["material", "转发《年底礼物清单》到辖区群", "9 家门店已发", "上周五"],
	],
};

export const MKT_STATS: Record<RoleKey, { base: number; bl: string; rest: [string, string][] }> = {
	guide: { base: 3, bl: "本月已发", rest: [["11", "带来咨询"], ["第 2", "店内排名"]] },
	manager: { base: 7, bl: "本店已发人次", rest: [["3 人", "参与同事"], ["2 条", "待派给同事"]] },
	dealer: { base: 37, bl: "辖区已发人次", rest: [["9 / 12", "已发门店"], ["128", "单条最高"]] },
};

export const DOCK: Record<RoleKey, Record<string, string>> = {
	guide: {
		tasks: "问小芬：这周我完成了多少？",
		marketing: "问小芬：帮我写一条朋友圈",
		news: "问小芬：今天有什么新资讯？",
		tools: "问小芬：业绩怎么登记？",
	},
	manager: {
		tasks: "问小芬：今天谁的任务逾期了？",
		marketing: "问小芬：帮我写一条朋友圈",
		news: "问小芬：今天有什么新资讯？",
		tools: "问小芬：怎么上报异常？",
	},
	dealer: {
		tasks: "问小芬：哪家门店积压最多？",
		marketing: "问小芬：帮我写一条朋友圈",
		news: "问小芬：今天有什么新资讯？",
		tools: "问小芬：怎么发起调拨？",
	},
};

export const NEWS: NewsItem[] = [
	{
		id: "n1",
		cat: "company",
		title: "扫码验真页可以看产品检测报告了",
		source: "总部运营",
		from: "今天 08:30",
		reads: 286,
		top: true,
		fresh: true,
		ai: "顾客扫产品码验真时，能直接看到这一批的检测报告，回访时多了一个让人放心的由头。",
		points: [
			"顾客扫任意一个产品码，验真页底部多了「查看检测报告」",
			"报告按批次出，和顾客手里这盒是对得上的",
			"门店不用做任何操作，已经全量上线",
		],
		takeaway: "回访时提一句「现在扫码能看到检测报告」，比讲成分更容易让顾客放心。",
		body: [
			"从今天起，顾客用微信扫描产品上的二维码进入验真页，往下滑就能看到这个产品所属批次的检测报告，包括检测机构、检测日期和各项指标的结论。",
			"报告是按批次提供的。同一批次的产品对应同一份报告，所以顾客看到的就是自己手里这盒产品的报告，不是一张通用图。",
			"这次更新不需要门店做任何配置。之前已经卖出去的产品，只要批次信息完整，同样可以查看。",
		],
		comments: [
			{ name: "孙悦", role: "店长", store: "滨江店", time: "2 小时前", text: "上午已经有顾客自己发现了，说看着放心。", likes: 6 },
			{ name: "罗丽芬总部", hq: true, time: "1 小时前", text: "大家回访时可以顺带提一下。有顾客反馈报告打不开的，把码值发到辖区群里，我们来查批次。", likes: 18 },
		],
	},
	{
		id: "n2",
		cat: "skill",
		title: "年底客流下降，4 家门店这样把体验日做起来",
		source: "总部精选 · 转自门店经营观察",
		from: "昨天 17:20",
		reads: 412,
		fresh: true,
		ai: "4 家门店做体验日的共同点：名额有限、带朋友有礼、全程不推销。",
		points: [
			"名额限定在 10 到 12 个，报满就关，比长期有效的报名多三成",
			"带朋友来两人都送小样，老客带新客最划算",
			"体验全程不推销，想成交放到第二天的回访里",
		],
		takeaway: "营销页里的「门店护理体验日」就是按这个思路做的。发的时候把「只有 12 个位置」写进第一句。",
		body: [
			"11 月以来，不少门店反映工作日客流明显下降。我们看了杭州区域 4 家门店最近一个月的做法，它们都在做体验日，而且有三件事是相同的。",
			"第一是限制名额。每场只放 10 到 12 个位置，报满就关。和长期有效的报名相比，限定名额的报名量多了三成左右。第二是老客带新客：带一位朋友来，两个人都送小样。这 4 家店里，新客有六成以上是老客带来的。",
			"第三是体验全程不推销。顾客做完就走，第二天由美容师回访询问感受。有购买意愿的，在回访里再推荐。店长们反馈，这样做的成交率比当场推销高，顾客也没有反感。",
		],
		comments: [
			{ name: "黄敏", role: "店长", store: "拱墅店", time: "昨天 18:02", text: "我们上周六试了一场，12 个位置两天就报满了。", likes: 9 },
			{ name: "王倩", role: "美导", store: "西湖店", time: "昨天 19:14", text: "不推销这条最难忍住，但确实第二天回访的时候顾客态度好很多。", likes: 5 },
			{ name: "罗丽芬总部", hq: true, time: "今天 09:00", text: "体验日的名额海报在营销页的「门店护理体验日」里，可以直接用。", likes: 12 },
		],
	},
	{
		id: "n3",
		cat: "platform",
		title: "美妆短视频内容规范更新，这 4 类表述别再用",
		source: "总部精选 · 转自平台规则",
		from: "昨天 10:05",
		reads: 538,
		fresh: true,
		ai: "主要卡 4 类表述：医疗功效、绝对化用语、暗示疗效的对比、没有依据的成分功效。",
		points: [
			"「修复」「消炎」这类医疗功效词不能用，可以换成「舒缓」「温和」",
			"「第一」「最有效」等绝对化用语，命中会被限流",
			"前后对比要标注「效果因人而异」，不能暗示疗效",
			"成分功效要有依据，没有依据的写「含有」，不写「能」",
		],
		takeaway: "营销页的抖音成稿，小芬发给你之前已经按这份规范检查过。自己另外加的文字，注意避开这 4 类。",
		body: [
			"短视频平台本周更新了美妆类目的内容规范，集中在四类表述上。总部运营整理了一份对照表，这里说重点。",
			"医疗功效是第一条。修复、消炎、祛痘这类词都属于医疗功效表述，生活美容和化妆品都不能用，可以换成舒缓、温和、改善外观等说法。第二条是绝对化用语，第一、最有效、顶级，命中后视频会被限流。",
			"第三条是对比内容。使用前后对比画面的，需要在画面里标注「效果因人而异」。第四条是成分功效：讲某个成分的作用要有依据，没有依据的，写「含有」而不是「能」，避免被判定为虚假宣传。",
		],
		comments: [
			{ name: "刘敏", role: "操作员", store: "杭州区域经销商", time: "昨天 11:30", text: "已经转给辖区 9 家店了，让她们发之前对一遍。", likes: 7 },
			{ name: "李婷", role: "美导", store: "西湖店", time: "昨天 13:05", text: "之前有一条视频用了「修复」，难怪一直没量。", likes: 4 },
		],
	},
	{
		id: "n4",
		cat: "industry",
		title: "成分观察：明年春季保湿市场的 3 个方向",
		source: "总部精选 · 转自行业报告",
		from: "昨天 09:00",
		reads: 197,
		ai: "行业报告看好 3 个方向：锁水型保湿、敏感肌温和配方、用肤感代替功效做卖点。",
		points: [
			"锁水排在补水前面，顾客开始在意「能留住多少」",
			"敏感肌温和配方增长最快，配方表越短越受欢迎",
			"卖点从「含什么成分」转向「用完什么感觉」",
		],
		takeaway: "焕活系列正好在锁水这条线上。顾客问「有什么不一样」，可以从锁水讲起，不用背成分。",
		body: [
			"这是总部精选的一份行业报告要点，展望明年春季的保湿市场。",
			"第一个方向是锁水。过去两年讲保湿都在讲补水，现在顾客更在意水分能不能留在皮肤里，「锁水」成了新的关键词。第二个方向是敏感肌温和配方，这是增长最快的一块，配方表短、成分简单的产品更受欢迎。",
			"第三个方向是卖点表达的变化。顾客对成分名的记忆负担越来越重，「用完是什么感觉」比「含有什么成分」更能打动人。",
		],
		comments: [
			{ name: "徐磊", role: "店长", store: "余杭店", time: "昨天 12:40", text: "锁水这个词确实好讲，顾客一听就懂。", likes: 3 },
		],
	},
	{
		id: "n5",
		cat: "skill",
		title: "案例：一位美导怎么把复购率做到 46%",
		source: "总部精选 · 转自门店经营观察",
		from: "上周五 16:20",
		reads: 364,
		ai: "她只做三件事：卖出去两天内一定回访、按用量算复购日、每次只提一个建议。",
		points: [
			"售出后两天内必回访，先问使用感受，不提新产品",
			"按顾客的用量推算用完的日子，提前一周提醒",
			"每次回访只提一个建议，不贪多",
		],
		takeaway: "任务页里的「复购提醒」和「售后回访」，就是按这个做法排的。",
		body: [
			"这位美导在浙江一家门店工作了三年，名下老客的复购率是 46%，店里平均是 31%。总部整理了她的做法，主要是三件事。",
			"第一，卖出去两天内一定回访，只问使用感受，不提任何新产品。第二，她会按顾客的用量推算产品用完的日子，提前一周提醒，提醒的话术很短，只说日子到了，不催。",
			"第三，每次回访只提一个建议。顾客这次接受了，下次再提下一个。她说一次提三个，顾客一个也记不住。",
		],
		comments: [
			{ name: "周敏", role: "美导", store: "西湖店", time: "上周五 17:02", text: "按用量算复购日这个我们现在的任务里已经有了，确实好用。", likes: 8 },
			{ name: "陈立", role: "店长", store: "西湖店", time: "上周五 18:15", text: "一次只提一个建议，我准备在周会上讲讲。", likes: 5 },
		],
	},
	{
		id: "n6",
		cat: "product",
		title: "敏感肌顾客护理前，这 3 个问题要先问",
		source: "总部培训",
		from: "上周三 10:00",
		reads: 151,
		ai: "护理前先问三件事：最近有没有泛红刺痛、正在用什么药、上次护理后有没有不舒服。",
		points: [
			"最近一周有没有泛红、刺痛或脱皮，有就先不做去角质",
			"正在使用外用药的，护理前要问清楚",
			"上次护理后如果不舒服，这次换更温和的方案",
		],
		takeaway: "给敏感肌顾客做护理之前，先把这三个问题问一遍，再定方案。",
		body: [
			"这是总部培训整理的一份护理前沟通要点，针对敏感肌顾客。",
			"护理前需要先问清楚三个问题。第一，最近一周皮肤有没有泛红、刺痛或脱皮。如果有，这次不做去角质类的项目。第二，目前是否在使用外用药物。正在用药的顾客，护理方案需要更保守。",
			"第三，上一次护理之后皮肤有没有不舒服。如果有过，这次要换成更温和的方案，并且在护理前先做小面积测试。",
		],
		comments: [
			{ name: "孙悦", role: "店长", store: "滨江店", time: "上周三 11:20", text: "新来的美容师我都让她把这三个问题背下来。", likes: 6 },
		],
	},
];

export const NEWS_CATS: Record<string, string> = {
	skill: "销售技巧",
	product: "产品知识",
	industry: "行业动态",
	platform: "平台规则",
	company: "公司动态",
};

export const RESULTS = ["未接通", "已联系", "有意向", "已复购"];

export const PLATFORMS: Record<string, { label: string; btn: string; out: string }> = {
	fx: { label: "朋友圈", btn: "一键朋友圈", out: "朋友圈成稿" },
	xhs: { label: "小红书", btn: "一键小红书", out: "小红书笔记" },
	dy: { label: "抖音", btn: "一键抖音", out: "抖音口播脚本" },
};

export const KIND_TONE: Record<string, string> = {
	repurchase: "lilac",
	follow: "lime",
	birthday: "lilac",
	after: "quiet",
	receive: "quiet",
	exception: "lilac",
	stock: "quiet",
	manage: "lime",
	audit: "lilac",
	material: "lilac",
};

/** 成稿配图槽位 */
export const DRAFT_SLOTS: Record<string, { l: string; src?: string }[]> = {
	"c1:fx": [{ l: "护理前后" }, { l: "产品", src: "product.jpg" }, { l: "店内环境" }],
	"c1:xhs": [{ l: "前后对比" }, { l: "产品", src: "product.jpg" }, { l: "步骤 1" }, { l: "步骤 2" }],
	"c1:dy": [{ l: "封面钩子" }, { l: "护理床边" }, { l: "产品特写", src: "product.jpg" }, { l: "对镜收尾" }],
	"c2:fx": [{ l: "床头面膜" }, { l: "敷面特写" }, { l: "产品", src: "ampoules.jpg" }],
	"c2:xhs": [{ l: "面膜和闹钟" }, { l: "步骤 1" }, { l: "步骤 2" }, { l: "步骤 3" }],
	"c2:dy": [{ l: "素颜出镜" }, { l: "冷水拍脸" }, { l: "冷藏面膜" }, { l: "上妆收尾" }],
	"c3:fx": [{ l: "礼盒摆拍", src: "boxes.jpg" }, { l: "手写清单" }],
	"c3:xhs": [
		{ l: "三档礼盒", src: "set.jpg" },
		{ l: "100 以内", src: "ampoules.jpg" },
		{ l: "100 到 300", src: "product.jpg" },
		{ l: "300 以上", src: "boxes.jpg" },
	],
	"c3:dy": [
		{ l: "礼盒合影", src: "set.jpg" },
		{ l: "第一档", src: "ampoules.jpg" },
		{ l: "二三档", src: "boxes.jpg" },
		{ l: "对镜收尾" },
	],
	"c4:fx": [{ l: "体验价海报" }, { l: "护理室环境" }],
	"c4:xhs": [{ l: "海报" }, { l: "护理室" }, { l: "小样", src: "ampoules.jpg" }],
	"c4:dy": [{ l: "封面钩子" }, { l: "护理室" }, { l: "小样", src: "ampoules.jpg" }, { l: "对镜占位" }],
};

/** 抖音成稿视频封面 */
export const DRAFT_POSTERS: Record<string, { src: string; dur: string }> = {
	c1: { src: "dy-c1.jpg", dur: "0:10" },
	c2: { src: "dy-c2.jpg", dur: "0:10" },
	c3: { src: "dy-c3.jpg", dur: "0:10" },
	c4: { src: "dy-c4.jpg", dur: "0:10" },
};

// ============================================
// M3-F 顾客视图演示数据（形状与 m3-c 契约一字不差）
// 产线路径零引用：页面只读 mall.ts 真接口；本文件仅在 VITE_STAFF_MOCK=1
// 时被动态 import。三条顾客分别覆盖「资料齐全 / 资料稀疏 / 无码记录」
// 三种分区渲染形态。
// ============================================

export interface CustomerRow {
	id: string;
	nickname: string;
	phoneMasked: string;
	levelName: string | null;
	pointsBalance: number;
	boundStoreName: string | null;
	boundBeauticianName: string | null;
	lastOrderAt: string | null;
}

export interface CustomerOrderRow {
	id: string;
	orderNo: string;
	statusLabel: string;
	paidFen: number;
	createdAt: string;
	itemSummary: string;
}

export interface CustomerCouponRow {
	title: string;
	statusLabel: string;
	storeName: string | null;
	redeemedAt: string | null;
}

export interface CustomerSkinSummaryRow {
	reportDate: string;
	skinType: string;
	concerns: string[];
	summary: string;
}

export interface CustomerMemoryRow {
	id: string;
	type: string;
	subject: string;
	content: string;
	sourceType: string;
	status: string;
	createdAt: string;
}

export interface CustomerTaskRow {
	id: string;
	taskType: string;
	title: string;
	status: string;
	createdAt: string;
}

export interface CustomerItemcodeRow {
	kind: string;
	soldAt: string;
	productName: string;
	dealerName: string;
}

export interface CustomerDetailData {
	profile: CustomerRow & { boundAt: string | null };
	recentOrders: CustomerOrderRow[];
	coupons: CustomerCouponRow[];
	skinSummary: CustomerSkinSummaryRow | null;
	memories: CustomerMemoryRow[];
	tasks: CustomerTaskRow[];
	itemcode: CustomerItemcodeRow[] | null;
	contactLinked: boolean;
	/** 顾客企微外部联系人 external_userid；null=未关联企微 */
	externalUserId: string | null;
}

export const CUSTOMERS: CustomerRow[] = [
	{
		id: "c1",
		nickname: "李婷（李姐）",
		phoneMasked: "138****6204",
		levelName: "金卡会员",
		pointsBalance: 1860,
		boundStoreName: "杭州西湖店",
		boundBeauticianName: "周敏",
		lastOrderAt: "2026-11-23T14:32:00+08:00",
	},
	{
		id: "c2",
		nickname: "王芳",
		phoneMasked: "159****0871",
		levelName: null,
		pointsBalance: 120,
		boundStoreName: "杭州西湖店",
		boundBeauticianName: null,
		lastOrderAt: "2026-10-02T10:15:00+08:00",
	},
	{
		id: "c3",
		nickname: "陈静",
		phoneMasked: "186****3325",
		levelName: "银卡会员",
		pointsBalance: 430,
		boundStoreName: "杭州滨江店",
		boundBeauticianName: "孙悦",
		lastOrderAt: "2026-12-01T16:48:00+08:00",
	},
];

export const CUSTOMER_DETAIL: Record<string, CustomerDetailData> = {
	c1: {
		profile: {
			id: "c1",
			nickname: "李婷（李姐）",
			phoneMasked: "138****6204",
			levelName: "金卡会员",
			pointsBalance: 1860,
			boundStoreName: "杭州西湖店",
			boundBeauticianName: "周敏",
			lastOrderAt: "2026-11-23T14:32:00+08:00",
			boundAt: "2025-03-14T11:20:00+08:00",
		},
		recentOrders: [
			{
				id: "o11",
				orderNo: "SO202611230042",
				statusLabel: "已完成",
				paidFen: 46800,
				createdAt: "2026-11-23T14:32:00+08:00",
				itemSummary: "焕活精华露 30ml × 2、舒缓修护面膜 × 1",
			},
			{
				id: "o12",
				orderNo: "SO202610080120",
				statusLabel: "已完成",
				paidFen: 21900,
				createdAt: "2026-10-08T10:05:00+08:00",
				itemSummary: "氨基酸洁面慕斯 × 1",
			},
		],
		coupons: [
			{
				title: "补水护理体验券",
				statusLabel: "未使用",
				storeName: "杭州西湖店",
				redeemedAt: null,
			},
			{
				title: "生日护理礼券",
				statusLabel: "已使用",
				storeName: "杭州西湖店",
				redeemedAt: "2026-09-18T15:40:00+08:00",
			},
		],
		skinSummary: {
			reportDate: "2026-11-20T09:30:00+08:00",
			skinType: "混合偏干",
			concerns: ["暗沉", "换季干燥", "熬夜后出油"],
			summary:
				"整体水油失衡，T 区偏油两颊偏干。近期熬夜多，肤色发暗。建议以锁水为主，先做两周温和补水再考虑功效线。",
		},
		memories: [
			{
				id: "m11",
				type: "TABOO",
				subject: "过敏原",
				content: "对山椒素过敏，外用含辣的产品会红肿刺痛",
				sourceType: "staffapp",
				status: "生效中",
				createdAt: "2025-06-02T16:10:00+08:00",
			},
			{
				id: "m12",
				type: "PREFERENCE",
				subject: "香型偏好",
				content: "偏好无香型，闻到浓香会说头晕",
				sourceType: "profile_run",
				status: "待确认",
				createdAt: "2026-11-24T08:12:00+08:00",
			},
			{
				id: "m13",
				type: "CYCLE",
				subject: "复购周期",
				content: "精华 30ml 按每天 2 泵约 5-6 周用完，复购窗口在第 5 周",
				sourceType: "profile_run",
				status: "生效中",
				createdAt: "2026-11-24T08:12:00+08:00",
			},
			{
				id: "m14",
				type: "CONTEXT",
				subject: "作息",
				content: "最近带二宝睡眠少，只有周三、周五白天方便接电话",
				sourceType: "profile_run",
				status: "生效中",
				createdAt: "2026-11-10T09:00:00+08:00",
			},
		],
		tasks: [
			{
				id: "t11",
				taskType: "REPURCHASE_REMIND",
				title: "复购提醒：李姐精华快用完",
				status: "PENDING",
				createdAt: "2026-12-07T09:10:00+08:00",
			},
			{
				id: "t12",
				taskType: "SKIN_TEST_VISIT",
				title: "测肤回访：李姐 11 月报告",
				status: "DONE",
				createdAt: "2026-11-21T10:00:00+08:00",
			},
			{
				id: "t13",
				taskType: "AFTERSALE_VISIT",
				title: "售后回访：10 月洁面慕斯",
				status: "DONE",
				createdAt: "2026-10-11T09:30:00+08:00",
			},
		],
		itemcode: [
			{
				kind: "scan",
				soldAt: "2026-11-25T18:22:00+08:00",
				productName: "焕活精华露 30ml（批次 B2611）",
				dealerName: "杭州区域经销商",
			},
			{
				kind: "sold",
				soldAt: "2026-11-23T14:32:00+08:00",
				productName: "舒缓修护面膜",
				dealerName: "杭州西湖店",
			},
		],
		contactLinked: true,
		externalUserId: "wm_li_jie_demo_001",
	},
	c2: {
		profile: {
			id: "c2",
			nickname: "王芳",
			phoneMasked: "159****0871",
			levelName: null,
			pointsBalance: 120,
			boundStoreName: "杭州西湖店",
			boundBeauticianName: null,
			lastOrderAt: "2026-10-02T10:15:00+08:00",
			boundAt: "2026-09-28T14:00:00+08:00",
		},
		recentOrders: [
			{
				id: "o21",
				orderNo: "SO202610020075",
				statusLabel: "已完成",
				paidFen: 15900,
				createdAt: "2026-10-02T10:15:00+08:00",
				itemSummary: "护手霜 × 2",
			},
		],
		coupons: [],
		skinSummary: null,
		memories: [
			{
				id: "m21",
				type: "PREFERENCE",
				subject: "沟通偏好",
				content: "不爱接电话，微信回复快，白天发消息即可",
				sourceType: "staffapp",
				status: "生效中",
				createdAt: "2026-10-03T11:20:00+08:00",
			},
		],
		tasks: [
			{
				id: "t21",
				taskType: "NEW_CUSTOMER_VISIT",
				title: "新客回访：王芳首单",
				status: "DONE",
				createdAt: "2026-10-04T09:00:00+08:00",
			},
		],
		itemcode: null,
		contactLinked: false,
		externalUserId: null,
	},
	c3: {
		profile: {
			id: "c3",
			nickname: "陈静",
			phoneMasked: "186****3325",
			levelName: "银卡会员",
			pointsBalance: 430,
			boundStoreName: "杭州滨江店",
			boundBeauticianName: "孙悦",
			lastOrderAt: "2026-12-01T16:48:00+08:00",
			boundAt: "2026-01-06T10:30:00+08:00",
		},
		recentOrders: [
			{
				id: "o31",
				orderNo: "SO202612010093",
				statusLabel: "已支付",
				paidFen: 39900,
				createdAt: "2026-12-01T16:48:00+08:00",
				itemSummary: "到店券 · 补水护理 × 1",
			},
		],
		coupons: [],
		skinSummary: {
			reportDate: "2026-12-01T15:00:00+08:00",
			skinType: "敏感肌",
			concerns: ["泛红", "屏障受损"],
			summary: "角质层薄，遇冷热交替易泛红。近期避免去角质与高浓度功效品，以修护舒缓为主。",
		},
		memories: [
			{
				id: "m31",
				type: "TABOO",
				subject: "护理禁忌",
				content: "敏感肌，做护理前要先问最近有没有泛红刺痛",
				sourceType: "staffapp",
				status: "生效中",
				createdAt: "2026-12-02T10:05:00+08:00",
			},
			{
				id: "m32",
				type: "HISTORY",
				subject: "购买历史",
				content: "今年第 4 次到店，稳定复购修护线",
				sourceType: "profile_run",
				status: "生效中",
				createdAt: "2026-12-02T09:00:00+08:00",
			},
		],
		tasks: [
			{
				id: "t31",
				taskType: "STORE_VISIT",
				title: "接待准备：陈静到店核销补水券",
				status: "PENDING",
				createdAt: "2026-12-01T17:00:00+08:00",
			},
		],
		itemcode: [],
		contactLinked: true,
		externalUserId: null,
	},
};
