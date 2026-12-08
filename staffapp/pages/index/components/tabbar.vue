<template>
	<view class="staff-tabbar">
		<!-- 测试版常驻标识，防止把连测试环境的包当成正式版发出去 -->
		<view class="env-badge" v-if="isStaging">测试环境 · 非正式数据</view>
		<view class="tabs">
			<view
				v-for="item in list"
				:key="item.key"
				class="tab"
				:class="{ 'is-on': isOn(item.key) }"
				@tap="go(item)"
			>
				<view class="tab__icon">
					<ui-icon
						:name="item.icon"
						:size="42"
						:color="isOn(item.key) ? '#2A2A2E' : '#8A8A92'"
						:stroke="isOn(item.key) ? 1.85 : 1.7"
					/>
					<view v-if="badgeOf(item.key) > 0" class="tab__badge">{{ badgeOf(item.key) }}</view>
				</view>
				<text class="tab__label">{{ item.label }}</text>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed, onMounted } from "vue";
import { useCool } from "/@/cool";
import { isStaging } from "/@/config";
import UiIcon from "/@/components/ui-icon.vue";
import { refreshNewsBadge, newsBadge } from "/@/state/news-badge";
import { refreshStaffBadge, staffBadge } from "/@/state/staff-badge";

const props = defineProps({
	// 指定当前 Tab；不传则按路由自动判断
	current: { type: String, default: "" },
});

const { router } = useCool();

onMounted(() => {
	// 自定义 tabbar 在每次 reLaunch 后重新挂载，顺带兜底刷新一次角标。
	void refreshStaffBadge();
	void refreshNewsBadge();
});

const list = [
	{ key: "today", label: "今天", icon: "sun", path: "/pages/index/today" },
	{ key: "tasks", label: "任务", icon: "tasks", path: "/pages/index/tasks" },
	{ key: "marketing", label: "营销", icon: "mega", path: "/pages/index/marketing" },
	{ key: "news", label: "资讯", icon: "news", path: "/pages/index/news" },
	{ key: "tools", label: "工具", icon: "grid", path: "/pages/index/tools" },
];

const currentKey = computed(() => {
	if (props.current) {
		return props.current;
	}

	const path = router.path || "";

	if (path.includes("/pages/index/today")) return "today";
	if (path.includes("/pages/index/tasks") || path.includes("/pages/task/")) return "tasks";
	if (path.includes("/pages/index/marketing") || path.includes("/pages/marketing/")) return "marketing";
	if (path.includes("/pages/index/news") || path.includes("/pages/news/")) return "news";
	return "tools";
});

function isOn(key: string) {
	return currentKey.value === key;
}

function badgeOf(key: string) {
	if (key === "tasks") {
		return staffBadge.value;
	}
	if (key === "news") {
		return newsBadge.value;
	}
	return 0;
}

function go(item: { key: string; path: string }) {
	if (isOn(item.key)) {
		return;
	}
	uni.reLaunch({ url: item.path });
}
</script>

<style lang="scss" scoped>
.staff-tabbar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	z-index: 399;
	background: rgba(255, 255, 255, 0.94);
	border-top: 1rpx solid #e6e6ec;
	backdrop-filter: blur(18px);
	-webkit-backdrop-filter: blur(18px);
	padding: 10rpx 10rpx 10rpx;
	padding-bottom: calc(10rpx + constant(safe-area-inset-bottom));
	padding-bottom: calc(10rpx + env(safe-area-inset-bottom));
}

.env-badge {
	height: 32rpx;
	line-height: 32rpx;
	text-align: center;
	font-size: 20rpx;
	color: #fff;
	background-color: #e6a23c;
	margin: -10rpx -10rpx 6rpx;
}

.tabs {
	display: flex;
	align-items: flex-end;
}

.tab {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 5rpx;
	padding: 8rpx 0 4rpx;
	position: relative;
	color: #8a8a92;
}

.tab__icon {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
}

.tab__label {
	font-size: 20rpx;
	font-weight: 500;
	line-height: 1;
}

.tab.is-on {
	color: #2a2a2e;
}

.tab.is-on::after {
	content: "";
	position: absolute;
	left: 50%;
	bottom: 0;
	width: 36rpx;
	height: 4rpx;
	border-radius: 4rpx;
	background: #b7c85a;
	transform: translateX(-50%);
}

.tab__badge {
	position: absolute;
	left: 24rpx;
	top: -8rpx;
	min-width: 28rpx;
	height: 28rpx;
	padding: 0 8rpx;
	border-radius: 14rpx;
	background: #6e47b0;
	color: #fff;
	font-size: 18rpx;
	line-height: 28rpx;
	text-align: center;
	font-weight: 500;
	box-sizing: border-box;
}
</style>
