/**
 * 工作台 mock 数据(临时方案)
 *
 * 后端目前没有提供工作台所需的聚合统计接口(早报、今日待办、公告),
 * 这里先用 mock 数据撑起页面结构。等后端接口就绪后,把对应的
 * mock 常量替换成 service 调用即可,页面代码不需要再动。
 */
import { service } from "/@/cool";

// 公告
export interface Notice {
	id: number;
	// 公告内容
	text: string;
}

export const mockNotices: Notice[] = [
	{ id: 1, text: "中秋礼盒系列已到仓,请及时安排收货" },
	{ id: 2, text: "9 月 1 日起华东仓发货时间调整为 9:00-18:00" },
];

// 今日待办
export interface TodoItem {
	id: number;
	// 类型标签:收货 / 发货 / 退货 / 其他
	type: string;
	// 标签颜色:primary | success | warning | error | info
	typeColor: "primary" | "success" | "warning" | "error" | "info";
	// 待办内容
	title: string;
	// 补充说明
	desc: string;
	// 建议处理时间
	time: string;
	// 点击跳转的页面
	path: string;
}

export const mockTodos: TodoItem[] = [
	{
		id: 1,
		type: "收货",
		typeColor: "primary",
		title: "华东中转仓发出 1 件流转单待确认",
		desc: "TF202609010001 · 共 3 箱 120 件",
		time: "09:00",
		path: "/pages/transfer/inBoundList",
	},
	{
		id: 2,
		type: "发货",
		typeColor: "success",
		title: "上海徐汇店要货 2 个品种待发货",
		desc: "已等 1 天,建议优先安排",
		time: "10:30",
		path: "/pages/transfer/outBoundList",
	},
	{
		id: 3,
		type: "退货",
		typeColor: "warning",
		title: "1 笔消费者退货待处理",
		desc: "需回收积分并登记退货原因",
		time: "14:00",
		path: "/pages/transfer/returnList",
	},
];

// 数据速览的兜底数据(接口不可用时展示)
export interface WorkStats {
	// 待收货流转单
	pendingInbound: number;
	// 在途发货(对方待确认)
	pendingOutbound: number;
	// 库存预警商品数(低于最低预警值)
	stockWarning: number;
	// 今日待办数
	todayTodos: number;
}

export const fallbackWorkStats: WorkStats = {
	pendingInbound: 2,
	pendingOutbound: 3,
	stockWarning: 5,
	todayTodos: mockTodos.length,
};

// 「我的」页工作统计的兜底数据(任务系统上线后替换为真实接口)
export const fallbackMyStats = {
	// 今日任务
	todayTasks: 5,
	// 已完成
	completedTasks: 3,
	// 待处理
	pendingTasks: 2,
	// 本月累计
	monthlyTasks: 156,
};

/**
 * 拉取数据速览。
 * 真实接口只覆盖流转单计数;库存预警后端暂不支持"低于预警值"筛选,
 * 先取 mock 值。任何一步失败都退回兜底数据,保证工作台始终有内容。
 */
export async function loadWorkStats(dealerId?: number): Promise<WorkStats> {
	const stats: WorkStats = { ...fallbackWorkStats };

	if (!dealerId) {
		return stats;
	}

	try {
		// 待收货:我是收货方、流转中的单
		const inbound = await service.inventory.transfer.page({
			page: 1,
			size: 1,
			toDealerId: dealerId,
			status: 0,
		});
		stats.pendingInbound = inbound.pagination?.total ?? stats.pendingInbound;

		// 在途发货:我是发货方、对方还未确认
		const outbound = await service.inventory.transfer.page({
			page: 1,
			size: 1,
			fromDealerId: dealerId,
			status: 0,
		});
		stats.pendingOutbound = outbound.pagination?.total ?? stats.pendingOutbound;
	} catch (err) {
		console.log("工作台统计接口不可用,使用 mock 数据:", err);
	}

	return stats;
}
