<template>
	<view class="picker-wrap">
		<!-- 已选图 -->
		<view v-for="(url, i) in urls" :key="url" class="thumb">
			<image :src="url" mode="aspectFill" class="thumb-img" @click="preview(i)" />
			<view v-if="!disabled" class="thumb-del" @click.stop="remove(i)">×</view>
		</view>
		<!-- 添加按钮 -->
		<view
			v-if="!disabled && urls.length < limit"
			class="thumb add"
			@click="pick"
		>
			<text class="add-icon">+</text>
		</view>
	</view>
</template>

<script lang="ts" setup>
// 进件证照选图器:相册/拍摄 → 直传商城 /api/staff/merchants/media。
// 与 cool-ui cl-upload 分开:cl-upload 走本仓后端上传管线,进件资料必须落到商城。
// 单图模式(v-model 为 string)与多图模式(multiple,v-model 为 string[])。
import { computed } from "vue";
import { mallMerchantPickUpload } from "/@/cool/service/mall";

const props = defineProps<{
	modelValue: string | string[];
	multiple?: boolean;
	limit?: number;
	disabled?: boolean;
}>();

const emit = defineEmits<{ (e: "update:modelValue", v: string | string[]): void }>();

const urls = computed<string[]>(() => {
	if (Array.isArray(props.modelValue)) return props.modelValue;
	return props.modelValue ? [props.modelValue] : [];
});

const limit = computed(() => (props.multiple ? props.limit || 5 : 1));

function preview(i: number) {
	uni.previewImage({ urls: urls.value, current: i });
}

function remove(i: number) {
	if (props.multiple) {
		const next = [...urls.value];
		next.splice(i, 1);
		emit("update:modelValue", next);
	} else {
		emit("update:modelValue", "");
	}
}

async function pick() {
	try {
		const remain = limit.value - urls.value.length;
		const picked = await mallMerchantPickUpload(Math.max(1, remain));
		if (props.multiple) {
			emit("update:modelValue", [...urls.value, ...picked].slice(0, limit.value));
		} else if (picked[0]) {
			emit("update:modelValue", picked[0]);
		}
	} catch (e: any) {
		const msg = String(e?.message || "");
		if (!msg.includes("cancel")) {
			uni.showToast({ title: msg || "上传失败", icon: "none" });
		}
	}
}
</script>

<style lang="scss" scoped>
.picker-wrap {
	display: flex;
	flex-wrap: wrap;
	gap: 16rpx;
}

.thumb {
	position: relative;
	width: 160rpx;
	height: 160rpx;
}

.thumb-img {
	width: 100%;
	height: 100%;
	border-radius: 12rpx;
}

.thumb-del {
	position: absolute;
	top: -12rpx;
	right: -12rpx;
	width: 40rpx;
	height: 40rpx;
	line-height: 36rpx;
	text-align: center;
	border-radius: 50%;
	background: #ef4444;
	color: #fff;
	font-size: 28rpx;
}

.thumb.add {
	border: 2rpx dashed #cbd5e1;
	border-radius: 12rpx;
	display: flex;
	align-items: center;
	justify-content: center;
}

.add-icon {
	font-size: 56rpx;
	color: #94a3b8;
}
</style>
