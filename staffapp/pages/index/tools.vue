<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-page-head">
				<text class="lf-h1">工具</text>
				<text class="lf-page-head__desc">收发货、库存这些照常在这里办</text>
			</view>

			<view class="lf-body tools-body">
				<view class="tools-grid">
					<view
						v-for="(t, i) in tools"
						:key="i"
						class="tool"
						@tap="onTool(t)"
					>
						<view class="tool__ico" :class="'is-' + t.tint">
							<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
						</view>
						<text class="tool__title">{{ t.title }}</text>
						<text class="tool__desc">{{ t.desc }}</text>
					</view>
				</view>

				<view class="note">
					<text class="note__title">原有能力保留</text>
					<text class="note__text">
						收货、发货、退货、库存仍在这里办理。完整仓储流程沿用现有能力，本页是入口，不改变原有收发货页面。
					</text>
				</view>
			</view>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="tools" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { DOCK, TOOLS } from "/@/mock/staff";
import { demo, toast } from "/@/mock/store";

const sheetVisible = ref(false);

const tools = computed(() => TOOLS[demo.role]);
const dockPlaceholder = computed(() => DOCK[demo.role].tools);

const ROUTES: Record<string, string> = {
	inBoundList: "/pages/transfer/inBoundList",
	outBoundList: "/pages/transfer/outBoundList",
	returnList: "/pages/transfer/returnList",
	expert: "/pages/user/expert",
	datapanel: "/pages/datapanel/index",
	my: "/pages/index/my",
};

const COLORS: Record<string, string> = {
	blue: "#2563EB",
	green: "#059669",
	red: "#DC2626",
	amber: "#D97706",
	violet: "#7C3AED",
};

function iconColor(tint: string) {
	return COLORS[tint] || "#6E47B0";
}

function onTool(t: { title: string; desc: string; action: string }) {
	const url = ROUTES[t.action];
	if (url) {
		uni.navigateTo({ url });
		return;
	}
	if (t.title === "业绩登记") {
		toast("演示：按住说一句话，出草稿");
		return;
	}
	if (t.title === "门店管理") {
		toast("演示：辖区门店和店长");
		return;
	}
	toast("演示：正式版进入「" + t.title + "」");
}
</script>

<style lang="scss" scoped>
.tools-body {
	padding-top: 8rpx;
}

.tools-grid {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 23rpx;
}

.tool {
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

.tool__ico.is-blue {
	background: #eff6ff;
}

.tool__ico.is-green {
	background: #ecfdf5;
}

.tool__ico.is-red {
	background: #fef2f2;
}

.tool__ico.is-amber {
	background: #fffbeb;
}

.tool__ico.is-violet {
	background: #f5f3ff;
}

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
