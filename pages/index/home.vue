<template>
	<view class="home-page">
		<!-- 顶部栏 -->
		<view class="home-header">
			<view class="header-left" @click="sidebarVisible = true">
				<cl-icon name="app" size="28" class="menu-btn" />
			</view>
			<image class="logo-img" src="/static/logo.png" mode="widthFix" />
			<view class="header-right"></view>
		</view>

		<!-- 侧边栏 -->
		<cl-popup v-model="sidebarVisible" direction="left" :show-close="false">
			<view class="sidebar" @click.stop>
				<view class="sidebar-list">
					<view class="sidebar-item">
						<uni-icons type="qrcode" size="22" />
						<text>会员码</text>
					</view>
					<view class="sidebar-item">
						<uni-icons type="car" size="22" />
						<text>我的门店</text>
					</view>
					<view class="sidebar-item">
						<uni-icons type="gift" size="22" />
						<text>产品专家</text>
					</view>
				</view>
			</view>
		</cl-popup>

		<!-- Banner大图 -->
		<view class="banner-section">
			<image class="banner-img" src="/static/home-big.png" mode="aspectFill" />

			<view class="banner-btn" @click="goMall" :style="{ opacity: bannerOpacity, transition: 'opacity 0.3s' }">
				积分商城</view>
			<image src="/static/arrow-down.png" mode="widthFix" style="width: 40rpx;height: auto;" class="arrow-down" />

		</view>

		<!-- 精选礼遇产品 横向滑动（无品牌账户时不展示） -->
		<view v-if="hasBrandAccount">
			<view class="section-title">精选礼遇</view>
			<view class="section-divider">
				<image src="/static/section-divider.png" mode="widthFix" style="width: 250rpx;height: auto;" />
			</view>
			<scroll-view class="product-scroll" scroll-x>
				<view class="product-list">
					<view class="product-card" v-for="item in goodsList" :key="item.id" @click="goProduct(item.id)">
						<image class="product-img" :src="item.mainPic" mode="aspectFill" />
						<view class="product-name">{{ item.name }}</view>
						<view class="product-info">
							<!-- <text class="product-price">￥{{ item.price }}</text> -->
							<text class="product-score">{{ item.costPoints }} 积分</text>


						</view>
					</view>
				</view>
			</scroll-view>
		</view>

		<!-- 品牌特色 -->
		<view class="section-title">品牌特色</view>
		<view class="section-divider">
			<image src="/static/section-divider.png" mode="widthFix" style="width: 250rpx;height: auto;" />
		</view>
		<view class="news-swiper-section">
			<swiper class="news-swiper" :indicator-dots="true" :autoplay="true" interval="4000">
				<swiper-item v-for="item in newsList" :key="item.id">
					<image class="news-img" :src="item.img" mode="aspectFill" @click="goNews(item)" />
				</swiper-item>
			</swiper>
		</view>

		<view class="home-bottom">
			<image class="logo-img" src="/static/logo.png" mode="widthFix" />
		</view>
	</view>
</template>

<script lang="ts" setup>
import { useApp, useCool, module, useStore } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { onReady, onPageScroll } from "@dcloudio/uni-app";
import { onMounted, reactive, ref } from "vue";
import { isEmpty } from "lodash-es";
import { setLocale } from "/@/locale";
import Tabbar from "./components/tabbar.vue";
import { useI18n } from "vue-i18n";

const { router, service } = useCool();
const ui = useUi();
const app = useApp();
const { dict, user } = useStore();
const { t } = useI18n();

const sidebarVisible = ref(false);
const goodsList = ref<Eps.GoodsGoodsEntity[] | null>(null);
// 当前用户是否有品牌账户：无品牌账户时不展示礼品列表
const hasBrandAccount = ref(false);
const newsList = ref([
	{ id: 1, img: '/static/news1.png', url: '/pages/news/detail?id=1' },
]);

const bannerOpacity = ref(1);

onPageScroll((e) => {
	const max = 200;
	bannerOpacity.value = Math.max(0, 1 - (e.scrollTop / max));
});

function goProduct(id: number) {
	uni.navigateTo({ url: `/pages/goods/detail?id=${id}` });
}
function goNews(item: any) {
	if (item.url) {
		uni.navigateTo({ url: item.url });
	} else {
		// 跳转公众号
		uni.showToast({ title: '跳转公众号', icon: 'none' });
	}
}
function goMall() {
	router.push({ path: '/pages/goods/index' });
}
onMounted(async () => {
	// 无品牌账户时不展示礼品列表
	if (user.token) {
		if (!user.info?.id) {
			await user.get();
		}
		const accounts = await service.user.account.listByUserId({
			userId: user.info?.id,
		});
		hasBrandAccount.value = (accounts || []).length > 0;
	}

	if (!hasBrandAccount.value) return;

	const res = await service.goods.goods.list({
		isRecommend: true,
		status: 1,
	})
	goodsList.value = res;
});

onReady(() => {
	// cool-ui 示例
	// router.routes.forEach((e) => {
	// 	if (e.path.includes("pages/demo")) {
	// 		const [, , key] = e.path.split("/");

	// 		const item = list.value.find((e) => e.value == key);

	// 		if (item) {
	// 			item.children.push({
	// 				label: e.style.navigationBarTitleText,
	// 				path: "/" + e.path,
	// 			});
	// 		}
	// 	}
	// });

	// 插件示例
	// const children = module.list.filter((e) => e.demo).map((e) => e.demo!);

	// if (!isEmpty(children)) {
	// 	products.value.unshift({
	// 		id: 0,
	// 		name: t("插件 / 模块"),
	// 		img: "",
	// 		score: 0,
	// 		price: 0,
	// 	});
	// }
});
</script>

<style lang="scss" scoped>
.home-page {
	min-height: 100vh;
	background: #FAF8F5;
	padding-bottom: 32rpx;
}

.home-header {
	display: flex;
	align-items: center;
	justify-content: space-between;

	padding: 0rpx 24rpx;
	padding-top: 80rpx;

	.menu-btn {
		margin-right: 16rpx;
	}

	.logo-img {
		width: 120rpx;
		height: 120rpx;
	}

	.header-right {
		display: flex;
		align-items: center;
		gap: 16rpx;
	}
}

.home-bottom {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	box-sizing: border-box;
	padding: 32rpx 24rpx;

	.logo-img {
		width: 120rpx;
		height: 120rpx;
	}
}

.sidebar-mask {
	position: fixed;
	left: 0;
	top: 0;
	right: 0;
	bottom: 0;
	background: rgba(0, 0, 0, 0.15);
	z-index: 1000;
	display: flex;
	justify-content: flex-start;
	align-items: flex-start;
}

.sidebar {
	width: 260rpx;
	height: 600rpx;
	background: #FFFFFF;
	border-radius: 60rpx;
	margin: 60rpx 0 0 32rpx;

	display: flex;
	flex-direction: column;
	align-items: center;
	padding-top: 60rpx;
}

.sidebar-list {
	width: 100%;
}

.sidebar-item {
	display: flex;
	align-items: center;
	font-size: 28rpx;
	color: #222;
	padding: 32rpx 40rpx;
	gap: 24rpx;
}

.banner-section {
	position: relative;
	height: 90vh;
	overflow: hidden;

	.banner-img {
		width: 100vw;
		display: block;
		height: 100%;
		object-fit: cover;
	}

	.banner-btn {
		border: 2rpx solid #C67C5C;
		color: #C67C5C;
		font-size: 30rpx;
		font-weight: 500;
		border-radius: 12rpx;
		padding: 20rpx 136rpx;
		position: absolute;
		bottom: 200rpx;
		left: 50%;
		transform: translateX(-50%);
		letter-spacing: 2rpx;
		backdrop-filter: blur(8rpx);
		background: rgba(255, 255, 255, 0.75);
		box-shadow: 0 8rpx 24rpx rgba(198, 124, 92, 0.15);
	}

	.arrow-down {
		position: absolute;
		bottom: 150rpx;
		left: 50%;
		transform: translateX(-50%);
		animation: arrowDownFade 1.5s infinite;
		will-change: transform, opacity;
	}

	@keyframes arrowDownFade {
		0% {
			opacity: 0;
			transform: translateX(-50%) translateY(0);
		}

		50% {
			opacity: 1;
			transform: translateX(-50%) translateY(40rpx);
		}

		100% {
			opacity: 0;
			transform: translateX(-50%) translateY(60rpx);
		}
	}
}

.section-title {
	font-size: 40rpx;
	font-weight: 400;
	margin: 56rpx 0;
	margin-bottom: 28rpx;
	position: relative;
	text-align: center;
	color: #444444;
	letter-spacing: 4rpx;
}

.section-divider {
	width: 100vw;
	display: flex;
	justify-content: center;
	align-items: center;
	margin-bottom: 24rpx;
}

.product-scroll {
	width: 100vw;
	overflow-x: scroll;
}

.product-list {
	display: flex;
	flex-direction: row;
	gap: 32rpx;
	padding: 0 32rpx 0 32rpx;
}

.product-card {
	border-radius: 20rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 24rpx 0 20rpx 0;
	box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.04);
}

.product-img {
	width: 500rpx;
	height: 670rpx;
	object-fit: cover;
	margin-bottom: 16rpx;
}

.product-name {
	font-size: 30rpx;
	font-weight: 500;
	margin-bottom: 12rpx;
	letter-spacing: 1rpx;
	color: #333333;
}

.product-info {
	display: flex;
	flex-direction: column;
	align-items: center;
	font-size: 28rpx;
	color: #C67C5C;
	font-weight: 600;
}

.product-score {
	font-weight: bold;

}

.product-price {
	color: #888;
}

.brand-feature {
	margin: 32rpx 0 0 0;
	position: relative;

	.feature-img {
		width: 100vw;
		display: block;
		border-radius: 12rpx;
	}

	.feature-content {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;

		.feature-logo {
			width: 180rpx;
			margin-bottom: 16rpx;
		}

		.feature-title {
			font-size: 32rpx;
			font-weight: bold;
			margin-bottom: 16rpx;
		}

		.feature-btn {
			border: 2rpx solid #222;
			background: #fff;
			color: #222;
			font-size: 28rpx;
			border-radius: 8rpx;
			padding: 8rpx 40rpx;
		}
	}
}

.news-swiper-section {
	margin: 48rpx 0 0 0;

	.news-swiper {
		width: 100%;
		height: 370rpx;
		overflow: hidden;
	}

	.news-img {
		width: 100%;
		height: 370rpx;
		object-fit: cover;
	}
}
</style>
