<template>
	<page-meta :page-style="themeStore.pageStyle" />
	<view class="report-page">
		<!-- 报告头部信息 -->
		<view class="report-head" v-if="reports.length">
			<view class="report-title">产品检测报告</view>
			<view class="report-meta" v-if="productName">
				<text class="meta-label">商品</text>
				<text class="meta-value">{{ productName }}</text>
			</view>
			<view class="report-meta" v-if="batchNo">
				<text class="meta-label">批次号</text>
				<text class="meta-value">{{ batchNo }}</text>
			</view>
		</view>

		<!-- 报告图片：点击可全屏预览 -->
		<view class="report-images">
			<view class="report-image-item" v-for="(item, index) in reports" :key="index">
				<image
					:src="item.url"
					class="report-img"
					mode="widthFix"
					@click="previewImage(index)"
				/>
				<view class="report-name" v-if="item.name">{{ item.name }}</view>
			</view>
		</view>

		<!-- 空态 -->
		<view class="report-empty" v-if="!reports.length && !loading">
			<uni-icons type="info-filled" size="40" :color="THEME.text3" />
			<text>暂无检测报告</text>
		</view>
	</view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import { THEME } from "/@/styles/theme";

const themeStore = useThemeStore();

interface ReportItem {
	name: string;
	url: string;
}

const reports = ref<ReportItem[]>([]);
const productName = ref("");
const batchNo = ref("");
const loading = ref(true);

onLoad(() => {
	try {
		// 报告随验真结果一次性下发，verify.vue 跳转前已暂存到本地
		const cache: any = uni.getStorageSync("inspectionReport");
		if (cache?.reports?.length) {
			reports.value = cache.reports
				.map((r: any) =>
					typeof r === "string" ? { name: "", url: r } : { name: r?.name || "", url: r?.url }
				)
				.filter((r: any) => r?.url);
			productName.value = cache.productName || "";
			batchNo.value = cache.batchNo || "";
		}
	} catch (e) {
		console.log("读取检测报告失败:", e);
	} finally {
		loading.value = false;
	}
});

// 全屏预览某张报告
function previewImage(index: number) {
	const urls = reports.value.map((r) => r.url);
	if (!urls.length) return;
	uni.previewImage({
		urls,
		current: index,
	});
}
</script>

<style lang="scss" scoped>
.report-page {
	background: $app-bg-page;
	min-height: 100vh;
	padding: 24rpx 24rpx calc(env(safe-area-inset-bottom) + 40rpx);
	box-sizing: border-box;
}

.report-head {
	background: $app-bg-card;
	border-radius: $app-radius-lg;
	padding: 32rpx 28rpx;
	margin-bottom: 24rpx;
	box-shadow: $app-shadow-sm;

	.report-title {
		font-size: $app-font-title-lg;
		font-weight: bold;
		color: $app-text-1;
		margin-bottom: 16rpx;
	}

	.report-meta {
		display: flex;
		align-items: baseline;
		gap: 16rpx;
		margin-top: 8rpx;

		.meta-label {
			font-size: $app-font-caption;
			color: $app-text-3;
			flex-shrink: 0;
		}

		.meta-value {
			font-size: $app-font-body;
			color: $app-text-2;
		}
	}
}

.report-images {
	display: flex;
	flex-direction: column;
	gap: 24rpx;

	.report-image-item {
		background: $app-bg-card;
		border-radius: $app-radius-lg;
		overflow: hidden;
		box-shadow: $app-shadow-sm;

		.report-img {
			width: 100%;
			display: block;
		}

		.report-name {
			padding: 20rpx 28rpx;
			font-size: $app-font-body;
			color: $app-text-2;
		}
	}
}

.report-empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16rpx;
	padding-top: 200rpx;

	text {
		font-size: $app-font-body;
		color: $app-text-3;
	}
}
</style>
