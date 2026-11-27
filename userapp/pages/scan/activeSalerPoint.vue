<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <cl-page>
        <view class="active-success-page">
            <!-- 背景图片 -->
            <image class="bg-img" src="/static/verify-bg.png" mode="widthFix" />

            <!-- 成功卡片 -->
            <view class="success-card">
                <view class="success-icon">
                    <uni-icons type="checkmarkempty" size="36" :color="THEME.primary" />
                </view>
                <view class="success-title">领取成功</view>
                <view class="success-desc">
                    <text class="desc-line">当其它美容师首次扫码时享受永久激活效</text>
                    <text class="desc-line">请尽快推荐给客户扫码体验</text>
                </view>

                <view class="info-section">
                    <view class="info-row">
                        <text class="info-label">商品名称</text>
                        <text class="info-value">{{ productName || '意林若出水芙蓉霜' }}</text>
                    </view>
                    <view class="info-row">
                        <text class="info-label">预计推荐奖励</text>
                        <text class="info-value positive">+{{ salerPoints || 500 }}</text>
                    </view>
                    <view class="info-row">
                        <text class="info-label">预计用户奖励</text>
                        <text class="info-value positive">+{{ userPoints || 1000 }}</text>
                    </view>
                </view>

                <button class="check-points-btn" @click="goToPoints">去「我的积分」查看</button>
            </view>

            <!-- 底部品牌信息 -->
            <view class="brand-bottom">
                <view class="brand-logo">
                    <text class="logo-text">glingluo</text>
                    <text class="logo-chinese">格林若</text>
                </view>
                <text class="brand-slogan">开启罗丽芬的美丽之旅</text>
            </view>
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { router, service } from '/@/cool';
import { THEME } from '/@/styles/theme';

const themeStore = useThemeStore();

// 数据
const productName = ref('');
const salerPoints = ref(0);
const userPoints = ref(0);

// 跳转到积分页面
function goToPoints() {
    router.push('/pages/index/pointRecords');
}

onLoad(async (options: any) => {
    // 接收传递过来的参数
    if (options.productId) {
        const productPoint = await service.product.point.list({ productId: options.productId, status: 1 });
        productName.value = productPoint[0].name;
        salerPoints.value = productPoint[0].salePoint || 0;
        userPoints.value = productPoint[0].point || 0;
    }
});
</script>

<style lang="scss" scoped>
.active-success-page {
    min-height: 100vh;
    background: $app-bg-page;
    position: relative;
    overflow-x: hidden;
}

.bg-img {
    position: absolute;
    top: 0;
    left: 0;
    width: 100vw;
    height: 340rpx;
    z-index: 0;
}

.success-card {
    position: relative;
    z-index: 2;
    margin: 280rpx 36rpx 0 36rpx;
    background: $app-bg-card;
    border-radius: $app-radius-lg;
    box-shadow: $app-shadow-sm;
    padding: 56rpx 32rpx 40rpx 32rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-sizing: border-box;
}

.success-icon {
    width: 96rpx;
    height: 96rpx;
    background: $app-color-primary-bg;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24rpx;
}

.success-title {
    font-size: $app-font-title-lg;
    font-weight: bold;
    color: $app-text-1;
    margin-bottom: 24rpx;
}

.success-desc {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8rpx;
    margin-bottom: 40rpx;
}

.desc-line {
    font-size: $app-font-caption;
    color: $app-text-3;
    text-align: center;
    line-height: 1.4;
}

.info-section {
    width: 100%;
    background: $app-bg-fill;
    border-radius: $app-radius-md;
    padding: 32rpx;
    margin-bottom: 40rpx;
    display: flex;
    flex-direction: column;
    gap: 24rpx;
    box-sizing: border-box;
}

.info-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.info-label {
    font-size: $app-font-body;
    color: $app-text-2;
}

.info-value {
    font-size: $app-font-body-lg;
    color: $app-text-1;
    font-weight: 500;

    // 积分数字：排版重点项（大号 + 积分色 + 数字字族）
    &.positive {
        font-size: $app-font-display;
        font-family: $app-font-number;
        color: $app-color-points;
        font-weight: bold;
    }
}

.check-points-btn {
    width: 100%;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    box-shadow: $app-shadow-primary;
    display: flex;
    align-items: center;
    justify-content: center;
}

.check-points-btn::after {
    border: none;
}

.brand-bottom {
    margin-top: 120rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24rpx;
}

.brand-logo {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8rpx;
}

.logo-text {
    font-size: 40rpx;
    color: $app-text-1;
    font-style: italic;
    font-weight: 300;
    letter-spacing: 2rpx;
}

.logo-chinese {
    font-size: $app-font-body-lg;
    color: $app-text-2;
    letter-spacing: 4rpx;
}

.brand-slogan {
    font-size: $app-font-body-lg;
    color: $app-text-1;
    letter-spacing: 2rpx;
}
</style>
