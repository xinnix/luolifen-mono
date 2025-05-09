<template>
	<view class="product-detail-page" v-if="product">


		<!-- 产品主图 -->
		<view class="main-img-box">
			<image class="main-img" :src="product.squarePic" mode="aspectFill" />
		</view>

		<!-- 产品信息 -->
		<view class="product-info">
			<view class="product-title">{{ product.name }}</view>
			<view class="product-price">
				<text class="old-price">CNY {{ product.price }}</text>
			</view>
			<view class="product-score">
				<text class="score">{{ product.costPoints }}积分</text>
			</view>
		</view>

		<!-- 产品长图介绍 -->
		<view class="product-long-img-box">
			<image class="long-img" :src="product.detailPic" mode="widthFix" />

		</view>

		<!-- 使用 confirmBar 组件 -->
		<view class="confirm-bar-container">
			<ConfirmBar :score="product.score" :money="product.scoreValue" btnText="立即兑换" @confirm="goConfirmOrder" />
		</view>
	</view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import ConfirmBar from './components/confirmBar.vue';
import { service } from '/@/cool';
const product = ref<Eps.GoodsGoodsEntity>();

function goBack() {
	uni.navigateBack();
}

function goConfirmOrder() {
	uni.navigateTo({
		url: '/pages/goods/confirmOrder?id=' + product.value?.id,
	});
}

onLoad(async (options) => {
	// 这里可以根据 options.id 拉取产品详情
	const goodId = options?.id;
	const res = await service.goods.goods.info({
		id: goodId,
	});
	if (res) {
		product.value = res;
	}
});
</script>

<style lang="scss" scoped>
.product-detail-page {
	background: #fafbfc;
	min-height: 100vh;

	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16rpx 24rpx 0 24rpx;

		.title {
			font-size: 36rpx;
			font-weight: bold;
		}

		.header-right {
			display: flex;
			align-items: center;
			gap: 16rpx;
		}
	}

	.main-img-box {
		position: relative;
		width: 100%;
		background: #fff;
		margin-top: 24rpx;
		display: flex;
		justify-content: center;
		align-items: center;

		.main-img {
			width: 688rpx;
			height: 688rpx;
			object-fit: cover;
		}

		.fav-icon {
			position: absolute;
			top: 24rpx;
			right: 32rpx;
			color: #e6b76a;
			background: #fff;
			border-radius: 50%;
			padding: 8rpx;
			z-index: 2;
		}
	}

	.product-info {
		background: #fff;
		margin: 0 0 24rpx 0;
		padding: 32rpx 32rpx 0 32rpx;
		border-radius: 0 0 24rpx 24rpx;

		.product-title {
			font-size: 32rpx;
			font-weight: bold;
			margin-bottom: 8rpx;
		}

		.product-price {
			color: #888;
			font-size: 24rpx;
			margin-bottom: 8rpx;

			.old-price {
				text-decoration: line-through;
			}
		}

		.product-score {
			color: #e6b76a;
			font-size: 24rpx;
			display: flex;
			align-items: center;

			.score-icon {
				margin-right: 8rpx;
			}

			.divider {
				color: #ccc;
				margin: 0 8rpx;
			}

			.score-value {
				color: #e6b76a;
			}
		}
	}

	.product-long-img-box {
		margin: 0 0 24rpx 0;
		padding-bottom: 250rpx;

		.long-img {
			width: 688rpx;
			display: block;
			margin: 0 auto;
		}

		.exchange-bar {
			position: fixed;
			left: 24rpx;
			right: 24rpx;
			bottom: 48rpx;
			background: #111;
			color: #fff;
			border-radius: 16rpx;
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: 24rpx 32rpx;
			z-index: 10;

			.score-info {
				font-size: 28rpx;
				font-weight: bold;

				.current-score {
					font-size: 22rpx;
					font-weight: normal;
					margin-left: 16rpx;
				}
			}

			.exchange-btn {
				background: #fff;
				color: #111;
				border-radius: 8rpx;
				font-size: 32rpx;
				font-weight: bold;
				padding: 12rpx 48rpx;
			}
		}
	}


}

.confirm-bar-container {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 20rpx;
}
</style>
