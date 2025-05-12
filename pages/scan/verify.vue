<template>
    <view class="verify-page">
        <!-- 背景大图 -->
        <image class="bg-img" src="/static/verify-bg.png" mode="widthFix" />

        <!-- 顶部栏 -->
        <view class="header">
            <uni-icons type="back" size="24" @click="goBack" />
            <text class="title">查询结果</text>
            <view class="header-right">
                <uni-icons type="more-filled" size="22" />
                <uni-icons type="scan" size="22" />
            </view>
        </view>

        <!-- 中间卡片 -->
        <view class="result-card" v-if="isCommonUser && verifyResult">
            <image class="stamp" src="/static/verify-stamp.png" mode="widthFix" />
            <view class="result-row">
                您所查询的是：<text class="result-value">{{ verifyResult.productName }}</text>
            </view>
            <view class="result-row">规格：<text class="result-value">{{ verifyResult.productSize }}</text></view>
            <view class="result-row">查询次数：<text class="result-count">{{ verifyResult.verifyCount }}次</text></view>
            <view class="result-row">首次查询时间：{{ verifyResult.verifyTime }}</view>
            <view class="result-row">首次查询地址：{{ verifyResult.verifyAddr }}</view>
            <view class="result-row">查询结果：<text class="result-value">{{ verifyResult.verifyResult }}</text></view>
            <button class="score-btn" @click="handleGetPoints">领取积分</button>
        </view>
        <view class="result-card" v-else>
            你是产品专家，请领取积分，当此产品被售出时，你将获得积分奖励。
            <button class="score-btn" @click="handleGetSalerPoints">领取积分</button>
        </view>

        <!-- 底部logo和文案 -->
        <view class="verify-bottom">
            <image class="logo-img" src="/static/logo.png" mode="widthFix" />
            <view class="bottom-desc">开启罗丽芬的美丽之旅</view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { onLoad, onShow } from '@dcloudio/uni-app';
import { ref } from 'vue';
import { useUserStore } from '/@/cool/store/user';
import { service } from '/@/cool';
import { router } from '/@/cool/router';
const user = useUserStore();
const verifyResult = ref();
const isCommonUser = ref(true);
const code = ref('');
function goBack() {
    uni.navigateBack();
}
onShow(async () => {
    // 拿到 code 后，调用接口查询结果
    const res = await service.itemcode.verify.verifyCode({ code: code.value });
    verifyResult.value = res;
    if (user.info?.identity === 1) {
        isCommonUser.value = false;
    } else {
        isCommonUser.value = true;
    }
});


function handleGetPoints() {
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    service.user.account.addUserPointsByCode({ code: code.value, appId: appId });
    router.push({
        path: '/pages/goods/index',
        mode: 'reLaunch',
    })
}

function handleGetSalerPoints() {
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    service.user.account.addSalerPointsByCode({ code: code.value, appId: appId });
    router.push({
        path: '/pages/goods/index',
        mode: 'reLaunch',
    })
}

onLoad(async (options) => {
    const q = decodeURIComponent(options?.q) // 获取到二维码原始链接内容
    const scancode_time = parseInt(options?.scancode_time) // 获取用户扫码时间 UNIX 时间戳
    // 获取 q 中最后的参数q的形式如下 https://lily.classmaster.cn/verify/123456
    code.value = q.split('/').pop();
    // 拿到 code 后，调用接口查询结果
    // const res = await service.itemcode.verify.verifyCode({ code: code.value });
    // console.log('res', res);
    // verifyResult.value = res;


});
</script>

<style lang="scss" scoped>
.verify-page {
    min-height: 100vh;
    background: #f6f7fa;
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

.header {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 88rpx;
    padding: 0 32rpx;
    background: transparent;

    .title {
        font-size: 32rpx;
        font-weight: bold;
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 16rpx;
    }
}

.result-card {
    position: relative;
    z-index: 2;
    margin: 120rpx 24rpx 0 24rpx;
    background: #fff;
    border-radius: 24rpx;
    box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.08);
    padding: 48rpx 32rpx 32rpx 32rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
}

.stamp {
    width: 180rpx;
    margin-bottom: 24rpx;
}

.result-row {
    width: 100%;
    font-size: 28rpx;
    color: #222;
    margin-bottom: 16rpx;

    .result-value {
        font-weight: 500;
        color: #222;
    }

    .result-count {
        color: #e06a2b;
        font-weight: bold;
    }
}

.score-btn {
    width: 100%;
    height: 80rpx;
    background: #000;
    color: #fff;
    font-size: 32rpx;
    font-weight: bold;
    border-radius: 16rpx;
    margin-top: 32rpx;
}

.verify-bottom {
    margin-top: 120rpx;
    display: flex;
    flex-direction: column;
    align-items: center;

    .logo-img {
        width: 120rpx;
        height: 120rpx;
        margin-bottom: 16rpx;
    }

    .bottom-desc {
        font-size: 28rpx;
        color: #222;
        letter-spacing: 2rpx;
    }
}
</style>
