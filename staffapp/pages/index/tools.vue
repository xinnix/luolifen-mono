<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<view class="lf-page-head">
				<text class="lf-h1">工具</text>
				<text class="lf-page-head__desc">到店核销、收发货、库存这些照常在这里办</text>
			</view>

			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view class="lf-body tools-body">
					<view class="tools-grid">
						<view v-for="(t, i) in demoTools" :key="i" class="tool" @tap="onTool(t)">
							<view class="tool__ico" :class="'is-' + t.tint">
								<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
							</view>
							<text class="tool__title">{{ t.title }}</text>
							<text class="tool__desc">{{ t.desc }}</text>
						</view>
					</view>
					<view class="note">
						<text class="note__title">原有能力保留</text>
						<text class="note__text">收货、发货、退货、库存仍在这里办理。完整仓储流程沿用现有能力，本页是入口，不改变原有收发货页面。</text>
					</view>
				</view>
			</template>

			<!-- 产线入口清单：到店核销真接口 + 旧货页面 + B-X 灰置 -->
			<template v-else>
				<view class="lf-body tools-body">
					<view class="lf-sec tools-sec"><text class="lf-sec__title">到店服务</text></view>
					<view class="tools-grid">
						<view v-for="t in primaryTools" :key="t.title" class="tool" @tap="onTool(t)">
							<view class="tool__ico" :class="'is-' + t.tint">
								<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
							</view>
							<text class="tool__title">{{ t.title }}</text>
							<text class="tool__desc">{{ t.desc }}</text>
							<text class="tool__tag">真接口</text>
						</view>
					</view>

					<view class="lf-sec tools-sec"><text class="lf-sec__title">门店服务</text></view>
					<view class="tools-grid">
						<view v-for="t in storeTools" :key="t.title" class="tool" @tap="onTool(t)">
							<view class="tool__ico" :class="'is-' + t.tint">
								<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
							</view>
							<text class="tool__title">{{ t.title }}</text>
							<text class="tool__desc">{{ t.desc }}</text>
							<text class="tool__tag">真接口</text>
						</view>
					</view>

					<view class="lf-sec tools-sec"><text class="lf-sec__title">货与门店</text></view>
					<view class="tools-grid">
						<view v-for="t in legacyTools" :key="t.title" class="tool" @tap="onTool(t)">
							<view class="tool__ico" :class="'is-' + t.tint">
								<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
							</view>
							<text class="tool__title">{{ t.title }}</text>
							<text class="tool__desc">{{ t.desc }}</text>
						</view>
					</view>

					<view class="note">
						<text class="note__title">原有能力保留</text>
						<text class="note__text">收货、发货、退货、扫码、库存和美容师管理沿用现有页面；本页只做入口，不改动原有流程。</text>
					</view>
				</view>
			</template>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="tools" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref, shallowRef } from "vue";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { toast } from "/@/utils/feedback";

interface ToolEntry {
	icon: string;
	title: string;
	desc: string;
	tint: string;
	path?: string;
	action?: string;
}

const sheetVisible = ref(false);
const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
		})
		.catch(() => undefined);
}

const demoTools = computed<any[]>(() => (mock.value ? mock.value.TOOLS[mock.value.demo.role] : []));
const primaryTools: ToolEntry[] = [
	{
		icon: "check",
		title: "到店核销",
		desc: "扫顾客券码，查单并确认核销",
		tint: "green",
		path: "/pages/tools/store-visit",
	},
];
const legacyTools: ToolEntry[] = [
	{ icon: "inbox", title: "收货管理", desc: "查看和处理收货流转单", tint: "blue", path: "/pages/transfer/inBoundList" },
	{ icon: "plane", title: "发货管理", desc: "扫码发货与发货记录", tint: "green", path: "/pages/transfer/outBoundList" },
	{ icon: "undo", title: "用户退货", desc: "处理退货与回收记录", tint: "red", path: "/pages/transfer/returnList" },
	{ icon: "grid", title: "扫码", desc: "打开原有扫码页面", tint: "amber", path: "/pages/transfer/scan" },
	{ icon: "layers", title: "库存数据", desc: "查库存与预警", tint: "violet", path: "/pages/datapanel/index" },
	{ icon: "staff", title: "美容师管理", desc: "新增、删除美容师", tint: "violet", path: "/pages/user/expert" },
	{ icon: "grid", title: "商户进件", desc: "门店微信支付进件", tint: "blue", path: "/pages/merchant/apply" },
	{ icon: "user", title: "我的账户", desc: "账号、门店与退出登录", tint: "violet", path: "/pages/index/my" },
];
const storeTools: ToolEntry[] = [
	{ icon: "user", title: "我的顾客", desc: "顾客资料、记忆与回访要点", tint: "violet", path: "/pages/customer/list" },
	{ icon: "mic", title: "业绩登记", desc: "扫码登记美导业绩", tint: "amber", path: "/pages/tools/bx-form?kind=performance" },
	{ icon: "spark", title: "激活积分", desc: "激活本人销售积分", tint: "green", path: "/pages/tools/bx-form?kind=points" },
	{ icon: "check", title: "存量券核销", desc: "门店柜台核销顾客券", tint: "blue", path: "/pages/tools/bx-form?kind=coupon" },
	{ icon: "staff", title: "美容师注册", desc: "登记本店美容师", tint: "violet", path: "/pages/tools/bx-form?kind=expert" },
	{ icon: "layers", title: "产品手册", desc: "按产品查看手册", tint: "amber", path: "/pages/tools/bx-form?kind=manual" },
];

const COLORS: Record<string, string> = {
	blue: "#2563EB",
	green: "#059669",
	red: "#DC2626",
	amber: "#D97706",
	violet: "#7C3AED",
};

const DEMO_ROUTES: Record<string, string> = {
	inBoundList: "/pages/transfer/inBoundList",
	outBoundList: "/pages/transfer/outBoundList",
	returnList: "/pages/transfer/returnList",
	expert: "/pages/user/expert",
	datapanel: "/pages/datapanel/index",
	my: "/pages/index/my",
};

function iconColor(tint: string) {
	return COLORS[tint] || "#6E47B0";
}

const dockPlaceholder = computed(() =>
	MOCK && mock.value ? mock.value.DOCK[mock.value.demo.role].tools : "问小芬：怎么核销到店券？"
);

useStaffBadgeRefresh();

function onTool(t: ToolEntry) {
	if (MOCK && mock.value) {
		const url = t.action ? DEMO_ROUTES[t.action] : t.path;
		if (url) {
			uni.navigateTo({ url });
			return;
		}
		if (t.title === "业绩登记") {
			toast("演示：按住说一句话，出草稿");
			return;
		}
		toast("演示：正式版进入「" + t.title + "」");
		return;
	}
	if (!t.path) return;
	uni.navigateTo({ url: t.path });
}
</script>

<style lang="scss" scoped>
.tools-body {
	padding-top: 8rpx;
}

.tools-sec {
	margin: 34rpx 0 18rpx;
}

.tools-grid {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 23rpx;
}

.tool {
	position: relative;
	background: #fff;
	border-radius: 35rpx;
	padding: 30rpx;
	border: 1rpx solid #e6e6ec;
	box-sizing: border-box;
}

.tool:active {
	transform: scale(0.98);
	opacity: 0.94;
}

.tool__ico {
	width: 72rpx;
	height: 72rpx;
	border-radius: 36rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 18rpx;
}

.tool__ico.is-blue { background: #eff6ff; }
.tool__ico.is-green { background: #ecfdf5; }
.tool__ico.is-red { background: #fef2f2; }
.tool__ico.is-amber { background: #fffbeb; }
.tool__ico.is-violet { background: #f5f3ff; }

.tool__title {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	line-height: 1.35;
}

.tool__desc {
	display: block;
	margin-top: 7rpx;
	font-size: 22rpx;
	line-height: 1.45;
	color: #8a8a92;
}

.tool__tag {
	display: inline-block;
	margin-top: 16rpx;
	padding: 5rpx 14rpx;
	border-radius: 999rpx;
	background: #e8edc8;
	color: #4a5530;
	font-size: 19rpx;
	line-height: 1.3;
}

.note {
	margin-top: 24rpx;
	padding: 28rpx 32rpx;
	border-radius: 35rpx;
	background: #f0f0f4;
}

.note__title {
	display: block;
	font-size: 25rpx;
	font-weight: 500;
	color: #2a2a2e;
	margin-bottom: 7rpx;
}

.note__text {
	display: block;
	font-size: 22rpx;
	line-height: 1.55;
	color: #8a8a92;
}
</style>
