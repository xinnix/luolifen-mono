<template>
	<view class="expert-mall-page">
		<!-- 门店信息 + 销售积分 Header -->
		<view class="store-header">
			<view class="store-left">
				<text class="store-title">{{ storeName || dealerName || '美容师' }}</text>
				<text class="store-sub">{{ storeName ? '门店美容师' : '美容师' }}</text>
			</view>
			<view class="sale-box">
				<text class="sale-value">{{ currentSalePoints }}</text>
				<text class="sale-label">销售积分</text>
			</view>
		</view>

		<!-- 快捷入口 -->
		<view class="tools-row">
			<view class="tool-item" @click="goOrders">
				<uni-icons type="list" size="16" color="#C67C5C" />
				<text class="tool-text">我的订单</text>
			</view>
			<view class="tool-item" @click="goScanVerify">
				<uni-icons type="scan" size="16" color="#C67C5C" />
				<text class="tool-text">扫码领积分</text>
			</view>
		</view>

		<!-- 品牌切换（多品牌时显示） -->
		<view class="brand-tabs" v-if="brand.brandAccounts.length > 1">
			<view v-for="acc in brand.brandAccounts" :key="acc.brandId" class="brand-tab"
				:class="{ active: acc.brandId === brand.currentBrandId }" @click="switchBrand(acc)">
				<text>{{ acc.brandName }}</text>
			</view>
		</view>

		<!-- 空态：无品牌账户 / 无销售积分 -->
		<view class="empty-state" v-if="!brand.brandAccounts.length">
			<uni-icons type="gift" size="52" color="#d8d2ca" />
			<text class="empty-text">暂无销售积分，请先扫码领取销售奖励</text>
			<view class="empty-btn" @click="goScanVerify">
				<text>去扫码</text>
			</view>
		</view>

		<!-- 美容师礼品列表 -->
		<view class="mall-section" v-else>
			<view class="mall-header">
				<text class="mall-title">美容师礼品</text>
				<text class="mall-sub">销售积分兑换</text>
			</view>
			<view class="goods-grid">
				<view class="goods-item" v-for="(item, idx) in list" :key="item.id">
					<view class="goods-item-inner" @click="goDetail(item)">
						<image :src="item.squarePic" class="goods-img" mode="aspectFill" />
						<view class="goods-delivery-tag" :class="{ 'is-express': item.pickupType === 1 }">
							<text>{{ item.pickupType === 1 ? '邮寄到家' : '门店自提' }}</text>
						</view>
						<view class="goods-info">
							<view class="goods-title">{{ item.name }}</view>
							<view class="goods-points">
								<uni-icons fontFamily="CustomFont" size="14" color="#C67C5C">{{ '' }}</uni-icons>
								<text>{{ item.costPoints }}</text>
							</view>
							<view class="goods-price-row">
								<text class="goods-price">¥<text class="goods-price-value">{{
									(item.price / 100).toFixed(2)
								}}</text></text>
							</view>
						</view>
					</view>
				</view>
			</view>
			<view class="list-empty" v-if="!listLoading && !list.length">
				<text>暂无美容师礼品</text>
			</view>
			<view class="list-empty" v-if="listLoading">
				<text>加载中...</text>
			</view>
		</view>
	</view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCool, usePager, router } from '/@/cool';
import { onShow } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import { useBrandStore } from '/@/cool/store/brand';

const { service } = useCool();
const user = useUserStore();
const brand = useBrandStore();
const { onRefresh, list } = usePager();

const storeName = ref('');
const dealerName = ref('');
const listLoading = ref(false);

// 当前品牌账户（含 salePoints），用于展示销售积分
const currentAccount = computed(() =>
	brand.brandAccounts.find((a: any) => a.brandId === brand.currentBrandId)
);
const currentSalePoints = computed(() => currentAccount.value?.salePoints ?? 0);

// 礼品列表"代际"序号：防上一品牌的慢响应覆盖当前品牌列表（与首页 refresh 同思路）
let goodsListResetSeq = 0;

function refreshGoods() {
	const brandId = brand.currentBrandId;
	if (!brandId) {
		list.value = [];
		listLoading.value = false;
		return;
	}
	listLoading.value = true;
	const { data, next } = onRefresh();
	if (data.page === 1) {
		goodsListResetSeq++;
	}
	const gen = goodsListResetSeq;
	const p = service.goods.goods.page({
		...data,
		status: 1,
		brandId,
		targetType: 1, // 仅美容师礼品
	});
	p.then(() => {
		listLoading.value = false;
	}).catch(() => {
		listLoading.value = false;
	});
	next(p, {
		isValid: () => gen === goodsListResetSeq,
	});
}

function switchBrand(acc: any) {
	brand.switchBrand(acc.brandId, acc.brandName, acc.brandLogo);
	refreshGoods();
}

function loadDealer() {
	service.user.expert
		.dealer()
		.then((res: any) => {
			if (res) {
				storeName.value = res.storeName || '';
				dealerName.value = res.dealerName || '';
			}
		})
		.catch(() => {
			storeName.value = '';
			dealerName.value = '';
		});
}

function goDetail(item: any) {
	// 美容师商城入口：scene=expert，兑换链路全程走销售积分池
	uni.navigateTo({
		url: `/pages/goods/detail?id=${item.id}&scene=expert`,
	});
}

function goOrders() {
	router.push('/pages/goods/orderList');
}

function goScanVerify() {
	uni.navigateTo({
		url: '/pages/scan/verify',
	});
}

onShow(async () => {
	loadDealer();
	if (user.info?.id) {
		const accounts = await service.user.account.listByUserId({
			userId: user.info.id,
		});
		brand.initBrand(accounts);
		refreshGoods();
	} else {
		brand.clear();
	}
});
</script>

<style lang="scss" scoped>
.expert-mall-page {
	min-height: 100vh;
	background: #faf8f5;
	padding-bottom: 48rpx;
	box-sizing: border-box;
}

/* 门店信息 + 销售积分 */
.store-header {
	margin: 24rpx;
	padding: 40rpx 36rpx;
	border-radius: 24rpx;
	background: linear-gradient(135deg, #c67c5c 0%, #b5695d 100%);
	display: flex;
	align-items: center;
	justify-content: space-between;
	color: #fff;
	box-shadow: 0 12rpx 32rpx rgba(181, 105, 93, 0.25);

	.store-left {
		display: flex;
		flex-direction: column;
		gap: 8rpx;

		.store-title {
			font-size: 38rpx;
			font-weight: bold;
			letter-spacing: 1rpx;
		}

		.store-sub {
			font-size: 24rpx;
			opacity: 0.85;
		}
	}

	.sale-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4rpx;

		.sale-value {
			font-size: 56rpx;
			font-weight: bold;
			font-family: Alimama Agile VF;
			line-height: 64rpx;
		}

		.sale-label {
			font-size: 22rpx;
			opacity: 0.85;
		}
	}
}

/* 快捷入口 */
.tools-row {
	display: flex;
	gap: 20rpx;
	margin: 0 24rpx 24rpx;

	.tool-item {
		flex: 1;
		background: #fff;
		border-radius: 20rpx;
		height: 92rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;

		.tool-text {
			font-size: 26rpx;
			color: #444;
		}
	}
}

/* 品牌切换 */
.brand-tabs {
	display: flex;
	gap: 16rpx;
	margin: 0 24rpx 20rpx;
	overflow-x: auto;

	.brand-tab {
		flex-shrink: 0;
		padding: 12rpx 28rpx;
		border-radius: 999rpx;
		background: #fff;
		color: #666;
		font-size: 26rpx;
		border: 2rpx solid transparent;

		&.active {
			color: #c67c5c;
			border-color: #c67c5c;
			font-weight: 500;
		}
	}
}

/* 空态 */
.empty-state {
	margin: 24rpx;
	padding: 96rpx 40rpx;
	background: #fff;
	border-radius: 24rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 24rpx;

	.empty-text {
		font-size: 28rpx;
		color: #999;
	}

	.empty-btn {
		margin-top: 8rpx;
		padding: 16rpx 64rpx;
		border-radius: 999rpx;
		background: linear-gradient(135deg, #c67c5c 0%, #b5695d 100%);
		color: #fff;
		font-size: 28rpx;
	}
}

/* 礼品列表 */
.mall-section {
	margin: 0 24rpx;

	.mall-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 8rpx;

		.mall-title {
			font-size: 34rpx;
			font-weight: bold;
			color: #222;
		}

		.mall-sub {
			font-size: 24rpx;
			color: #c67c5c;
		}
	}

	.goods-grid {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;

		.goods-item {
			width: 342rpx;
			margin-bottom: 20rpx;

			.goods-item-inner {
				position: relative;
				background: #fff;
				border-radius: 20rpx;
				overflow: hidden;
				box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04);

				.goods-img {
					width: 100%;
					height: 342rpx;
					display: block;
				}

				.goods-delivery-tag {
					position: absolute;
					left: 16rpx;
					top: 16rpx;
					background: rgba(0, 0, 0, 0.45);
					color: #fff;
					font-size: 20rpx;
					padding: 4rpx 14rpx;
					border-radius: 999rpx;

					&.is-express {
						background: rgba(198, 124, 92, 0.9);
					}
				}

				.goods-info {
					padding: 20rpx;

					.goods-title {
						font-size: 28rpx;
						color: #222;
						line-height: 40rpx;
						overflow: hidden;
						text-overflow: ellipsis;
						white-space: nowrap;
						margin-bottom: 12rpx;
					}

					.goods-points {
						display: flex;
						align-items: center;
						gap: 4rpx;
						color: #c67c5c;
						font-size: 28rpx;
						font-weight: bold;
					}

					.goods-price {
						color: #999;
						font-size: 22rpx;
					}
				}
			}
		}
	}

	.list-empty {
		text-align: center;
		padding: 80rpx 0;
		color: #999;
		font-size: 26rpx;
	}
}
</style>