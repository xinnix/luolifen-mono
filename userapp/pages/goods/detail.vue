<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<view class="product-detail-page" v-if="product">


		<!-- 产品主图 -->
		<view class="main-img-box">
			<image class="main-img" :src="product.squarePic" mode="aspectFill" />
		</view>

		<!-- 产品信息 -->
		<view class="product-info">
			<view class="product-title">{{ product.name }}</view>
			<view class="product-description" v-if="product.description">
				<text class="description-text">{{ product.description }}</text>
			</view>
			<view class="product-price-box">
				<view class="product-score">
					<uni-icons fontFamily="CustomFont" size="20" :color="THEME.primary">{{ '\ue70c' }}</uni-icons>
					<text class="score">{{ product.costPoints }}</text>
				</view>
				<view class="product-price">
					<text class="cash-label">参考价：</text>
					<text class="old-price">¥{{ ((product.price || 0) / 100).toFixed(2) }}</text>
				</view>
			</view>
			<!-- 发货方式提示：由礼品「发货方式」属性决定（1=发货给用户/邮寄，0=发货给门店/自提） -->
			<view class="product-delivery">
				<text class="delivery-label">发货方式：</text>
				<text class="delivery-value">{{ product.pickupType === 1 ? '邮寄到家' : '门店自提' }}</text>
			</view>
		</view>

		<!-- 产品长图介绍 -->



		<view class="product-long-img-box">
			<view class="product-long-img-box-title">商品详情</view>
			<image class="long-img" :src="product.detailPic" mode="widthFix" />

		</view>

		<!-- 使用 confirmBar 组件 -->
		<view class="confirm-bar-container">
			<!-- 暂注释：购物车功能暂隐藏，原 @addCart="handleAddCart" 已去掉、showCartBtn 置 false，恢复时加上并改回 true -->
			<!-- scene=expert（美容师商城）时余额取销售积分、只可销售积分兑换 -->
			<ConfirmBar :points="product.costPoints"
				:availablePoints="scene === 'expert' ? userAccount?.salePoints : userAccount?.currentPoints"
				:btnText="scene === 'expert' ? '销售积分兑换' : '立即兑换'" :showCartBtn="false" @confirm="goConfirmOrder" />
		</view>
	</view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import ConfirmBar from './components/confirmBar.vue';
import { service } from '/@/cool';
import { useUserStore } from '/@/cool/store/user';
import { useUi } from '/@/uni_modules/cool-ui';
import { THEME } from '/@/styles/theme';

const themeStore = useThemeStore();

const product = ref<Eps.GoodsGoodsEntity>();
const user = useUserStore();
const userAccount = ref<Eps.UserAccountEntity>();
const scene = ref('');
const ui = useUi();


function goBack() {
	uni.navigateBack();
}

function goConfirmOrder() {
	uni.navigateTo({
		url: '/pages/goods/confirmOrder?id=' + product.value?.id + (scene.value === 'expert' ? '&scene=expert' : ''),
	});
}

// 加入购物车（暂注释：购物车功能暂隐藏，需恢复时放开）
// async function handleAddCart() {
// 	try {
// 		if (!product.value?.id) {
// 			uni.showToast({
// 				title: '商品信息异常',
// 				icon: 'none'
// 			});
// 			return;
// 		}

// 		ui.showLoading();
// 		await service.goods.shoppingCart.addToCart({
// 			userId: user.info?.id,
// 			goodsId: product.value.id,
// 			quantity: 1
// 		});

// 		uni.showToast({
// 			title: '已加入购物车',
// 			icon: 'success'
// 		});
// 	} catch (error) {
// 		console.error('加入购物车失败:', error);
// 		uni.showToast({
// 			title: '加入购物车失败',
// 			icon: 'none'
// 		});
// 	} finally {
// 		ui.hideLoading();
// 	}
// }

async function loadAccount() {
	if (user.info?.id && product.value?.brandId) {
		userAccount.value = await service.user.account.getAccountInfoByUserId({
			userId: user.info.id,
			brandId: product.value.brandId,
		});
	}
}

onLoad(async (options) => {
	// 这里可以根据 options.id 拉取产品详情
	const goodId = options?.id;
	// scene=expert（美容师商城入口）时，兑换走销售积分池
	scene.value = options?.scene === 'expert' ? 'expert' : '';
	const res = await service.goods.goods.info({
		id: goodId,
	});

	if (res) {
		product.value = res;
		await loadAccount();
	}
});
onShow(async () => {
	await loadAccount();
});
</script>

<style lang="scss" scoped>
.product-detail-page {
	background: $app-bg-page;
	min-height: 100vh;

	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16rpx 24rpx 0 24rpx;

		.title {
			font-size: $app-font-title-lg;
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
		background: $app-bg-card;
		margin-top: 24rpx;
		display: flex;
		justify-content: center;
		align-items: center;

		.main-img {
			width: 750rpx;
			height: 750rpx;
			object-fit: cover;
		}

		.fav-icon {
			position: absolute;
			top: 24rpx;
			right: 32rpx;
			color: $app-color-primary;
			background: $app-bg-card;
			border-radius: 50%;
			padding: 8rpx;
			z-index: 2;
		}
	}

	.product-info {
		background: $app-bg-card;
		padding: 48rpx;
		box-sizing: border-box;
		// 信息卡上浮结构：负 margin 压住主图 + 顶部大圆角
		border-radius: $app-radius-lg $app-radius-lg 0 0;
		margin-top: -24rpx;
		position: relative;
		z-index: 2;
		box-shadow: $app-shadow-sm;

		.product-title {
			font-size: $app-font-title;
			font-weight: bold;
			line-height: 52rpx;
			color: $app-text-1;
			margin-bottom: 24rpx;
			letter-spacing: 1rpx;
		}

		.product-description {
			margin-bottom: 28rpx;

			.description-text {
				font-size: $app-font-body-lg;
				color: $app-text-2;
				line-height: 42rpx;
				letter-spacing: 0.5rpx;
			}
		}

		.product-price-box {
			display: flex;
			flex-direction: column;
			gap: 12rpx;
		}

		// 本页视觉焦点：积分价大数字
		.product-score {
			color: $app-color-points;
			display: flex;
			align-items: center;
			gap: 8rpx;

			.score {
				font-size: $app-font-display;
				font-family: $app-font-number;
				font-weight: bold;
				letter-spacing: 1rpx;
			}
		}

		.product-price {
			display: flex;
			align-items: center;

			.cash-label {
				font-size: $app-font-caption;
				color: $app-text-3;
				margin-right: 8rpx;
			}

			.old-price {
				font-size: $app-font-caption;
				color: $app-text-3;
				text-decoration: line-through;
			}
		}

		.product-delivery {
			display: flex;
			align-items: center;
			gap: 8rpx;
			margin-top: 20rpx;

			.delivery-label {
				font-size: $app-font-caption;
				color: $app-text-3;
			}

			.delivery-value {
				font-size: $app-font-body;
				color: $app-color-primary;
				font-weight: 500;
			}
		}
	}

	.product-long-img-box {
		margin-top: 28rpx;
		padding-bottom: 250rpx;

		// 章节标题弱化：不用主色，主色只留给积分价
		.product-long-img-box-title {
			font-size: $app-font-title;
			font-weight: bold;
			color: $app-text-1;
			line-height: 52rpx;
			padding: 0 42rpx;
			letter-spacing: 2rpx;
		}

		.long-img {

			display: block;
			margin-top: 56rpx;
			width: 100%;
			padding: 0 42rpx;
			box-sizing: border-box;
		}
	}

}

.confirm-bar-container {
	position: fixed;
	left: 24rpx;
	right: 24rpx;
	bottom: 48rpx;
	z-index: 100;
}
</style>
