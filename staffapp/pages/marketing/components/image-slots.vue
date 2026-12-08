<template>
	<view v-if="images.length || hint">
		<view v-if="images.length" class="lf-sec slots-sec">
			<text class="lf-sec__title slots-sec__title">配图建议</text>
		</view>
		<scroll-view v-if="images.length" class="imgs" scroll-x>
			<view class="imgs__inner">
				<view v-for="(s, i) in images" :key="i" class="img">
					<image v-if="isImageSrc(s)" class="img__pic" :src="s" mode="aspectFill" />
					<view v-else class="img__ph">
						<ui-icon name="image" :size="40" color="#6E47B0" />
					</view>
					<text class="img__cap" :class="{ 'is-photo': isImageSrc(s) }">
						{{ isImageSrc(s) ? "建议配图" : s }}
					</text>
				</view>
			</view>
		</scroll-view>
		<text v-if="hint" class="lf-tip slots-tip">{{ hint }}</text>
	</view>
</template>

<script lang="ts" setup>
// 成稿配图建议槽位：字符串是图片地址（http/绝对路径）就渲染图，
// 否则当槽位说明（如「护理前后」）渲染占位。
import UiIcon from "/@/components/ui-icon.vue";

defineProps<{
	images: string[];
	hint?: string;
}>();

function isImageSrc(s: string) {
	return /^https?:\/\//.test(s) || s.startsWith("/");
}
</script>

<style lang="scss" scoped>
.slots-sec {
	margin: 30rpx 0 16rpx;
}

.slots-sec__title {
	font-size: 29rpx;
}

.imgs {
	white-space: nowrap;
}

.imgs__inner {
	display: flex;
	gap: 18rpx;
	padding: 2rpx 0 8rpx;
}

.img {
	position: relative;
	width: 200rpx;
	height: 200rpx;
	border-radius: 30rpx;
	background: #efe8f7;
	border: 1rpx solid #d2c2e8;
	overflow: hidden;
	flex: none;
	display: flex;
	align-items: center;
	justify-content: center;
}

.img__pic {
	position: absolute;
	left: 0;
	top: 0;
	width: 100%;
	height: 100%;
}

.img__ph {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	height: 100%;
}

.img__cap {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 9rpx 8rpx;
	text-align: center;
	font-size: 20rpx;
	font-weight: 500;
	color: #2a2a2e;
	background: linear-gradient(180deg, rgba(239, 232, 247, 0), rgba(239, 232, 247, 0.95) 40%);
	z-index: 2;
}

.img__cap.is-photo {
	color: #fff;
	background: linear-gradient(180deg, rgba(28, 28, 34, 0), rgba(28, 28, 34, 0.72));
}

.slots-tip {
	margin: 10rpx 0 4rpx;
}
</style>
