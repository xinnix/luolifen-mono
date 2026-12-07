<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">营销成稿</text>
					<text class="lf-nav__sub">M5 内容能力</text>
				</view>
			</view>
			<view class="lf-body">
				<Soon desc="总部派发、一键成稿与发布回填将在 M5 开放。" icon="image" />
			</view>
			<tabbar current="marketing" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import Soon from "/@/components/soon.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/marketing" }),
	});
}
</script>
