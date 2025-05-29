<template>
    <cl-page>
        <view class="verify-page">
            <!-- 背景大图 -->
            <image class="bg-img" src="/static/verify-bg.png" mode="widthFix" />


            <!-- 中间卡片 -->
            <view class="result-card">
                <view class="circle-icon">
                    <uni-icons type="checkmarkempty" size="36" color="#e06a2b" />
                </view>
                <view class="main-title">正品认证</view>
                <view class="sub-title">该商品已通过正品认证检测</view>
                <view class="info-table">
                    <view class="info-row">
                        <view class="info-label">商品名称</view>
                        <view class="info-value">{{ verifyResult?.productName || '-' }}</view>
                    </view>
                    <view class="info-row">
                        <view class="info-label">建议零售价</view>
                        <view class="info-value">￥{{ verifyResult?.price || '0.00' }}</view>
                    </view>
                    <view class="info-row">
                        <view class="info-label">认证结果</view>
                        <view class="info-value result-ok">正品</view>
                    </view>
                </view>
                <button class="score-btn" @click="handleGetPoints" v-if="user.info?.identity === 0">领取积分</button>
                <button class="score-btn" @click="showSalerConfirmDialog" v-else>激活销售积分</button>
            </view>

            <!-- 底部logo和文案 -->
            <view class="verify-bottom">
                <image class="logo-img" src="/static/logo.png" mode="widthFix" />
                <view class="bottom-desc">开启罗丽芬的美丽之旅</view>
            </view>

            <!-- 激活销售积分确认弹窗 -->
            <view class="confirm-dialog-overlay" v-if="showSalerDialog" @click="hideSalerConfirmDialog">
                <view class="confirm-dialog" @click.stop>
                    <view class="dialog-header">
                        <view class="warning-icon">
                            <uni-icons fontFamily="CustomFont" size="24" color="#DD8560">{{ '\ue710' }}</uni-icons>
                        </view>
                        <text class="dialog-title">激活销售积分</text>
                        <text class="dialog-subtitle">用户扫码领积分后，你的积分才能到账，确认激活吗？</text>
                    </view>

                    <view class="dialog-content">
                        <view class="info-row">
                            <text class="info-label">商品名称</text>
                            <text class="info-value">{{ verifyResult?.productName || '意林若出水芙蓉霜' }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">商品货号</text>
                            <text class="info-value">{{ verifyResult?.code || 'XADA928423211' }}</text>
                        </view>
                    </view>

                    <view class="dialog-actions">
                        <button class="cancel-btn" @click="hideSalerConfirmDialog">取消</button>
                        <button class="confirm-submit-btn" @click="confirmSalerPoints">确认</button>
                    </view>
                </view>
            </view>
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { onLoad, onShow } from '@dcloudio/uni-app';
import { ref } from 'vue';
import { useUserStore } from '/@/cool/store/user';
import { service, useCool } from '/@/cool';
import { router } from '/@/cool/router';
import { useUi } from '/@/uni_modules/cool-ui';
const user = useUserStore();
const verifyResult = ref();
const isCommonUser = ref(true);
const code = ref('');
const ui = useUi();
const showSalerDialog = ref(false);
function goBack() {
    uni.navigateBack();
}
onShow(async () => {
    // 拿到 code 后，调用接口查询结果
    try {
        verifyResult.value = await service.itemcode.verify.verifyCode({ code: code.value });
    } catch (e: any) {
        ui.showToast(e.message || '验证失败');
    }


    if (user.info?.identity === 1) {
        isCommonUser.value = false;
    } else {
        isCommonUser.value = true;
    }
});


async function handleGetPoints() {
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    try {
        await service.user.account.addUserPointsByCode({ code: code.value, appId: appId });
        router.push({
            path: '/pages/index/index',
            mode: 'reLaunch',
        })
    } catch (e: any) {
        ui.showToast(e.message || '领取失败');
    }


}

function showSalerConfirmDialog() {
    showSalerDialog.value = true;
}

function hideSalerConfirmDialog() {
    showSalerDialog.value = false;
}

async function confirmSalerPoints() {
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    try {
        await service.user.account.addSalerPointsByCode({ code: code.value, appId: appId });
        hideSalerConfirmDialog();

        // 跳转到激活成功页面，传递产品信息和积分信息
        router.push({
            path: '/pages/scan/activeSalerPoint',
            query: {
                productId: verifyResult.value?.productId || 0,

            }
        });
    } catch (e: any) {
        ui.showToast(e.message || '激活失败');
    }
}


onLoad(async (options) => {
    const q = decodeURIComponent(options?.q) // 获取到二维码原始链接内容
    const scancode_time = parseInt(options?.scancode_time) // 获取用户扫码时间 UNIX 时间戳
    // 获取 q 中最后的参数q的形式如下 https://lily.classmaster.cn/verify/123456
    code.value = q.split('/').pop() || '';
    console.log('code', code.value);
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
        flex: 1;
        text-align: center;
        margin-left: -24rpx; // 让标题居中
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
    margin: 280rpx 36rpx 0 36rpx;
    background: #fff;
    border-radius: 32rpx;
    box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.08);
    padding: 56rpx 32rpx 40rpx 32rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-sizing: border-box;
}

.circle-icon {
    width: 96rpx;
    height: 96rpx;
    background: #fff6ef;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24rpx;
}

.main-title {
    font-size: 36rpx;
    font-weight: bold;
    color: #222;
    margin-bottom: 12rpx;
}

.sub-title {
    font-size: 28rpx;
    color: #aaa;
    margin: 32rpx;
}

.info-table {
    width: 100%;
    background: #f8f8f8;
    border-radius: 16rpx;
    padding: 32rpx;
    margin: 50rpx;
    display: flex;
    flex-direction: column;
    gap: 24rpx;
    box-sizing: border-box;
}

.info-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 28rpx;
    color: #222;
    margin-bottom: 16rpx;
}

.info-label {
    color: #888;
    font-size: 28rpx;
}

.info-value {
    color: #222;
    font-weight: bold;
    font-size: 28rpx;
}

.result-ok {
    color: #e06a2b;
}

.score-btn {
    width: 100%;
    height: 88rpx;
    background: #111;
    color: #fff;
    font-size: 32rpx;
    font-weight: bold;
    border-radius: 8rpx;
    margin-top: 16rpx;
    box-shadow: 0 4rpx 16rpx rgba(224, 106, 43, 0.08);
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

/* 确认弹窗样式 */
.confirm-dialog-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
}

.confirm-dialog {
    width: 600rpx;
    background: #fff;
    border-radius: 16rpx;
    overflow: hidden;
}

.dialog-header {
    padding: 48rpx 40rpx 32rpx 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
}

.warning-icon {
    width: 80rpx;
    height: 80rpx;
    background: #F8F8F8;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24rpx;
}

.dialog-title {
    font-size: 36rpx;
    font-weight: bold;
    color: #333;
    margin-bottom: 16rpx;
}

.dialog-subtitle {
    font-size: 28rpx;
    color: #c4c4c4;
    line-height: 1.4;
}

.dialog-content {
    padding: 0 40rpx;
    border-top: 1rpx solid #F0F0F0;
    border-bottom: 1rpx solid #F0F0F0;
}

.dialog-content .info-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18rpx 0;
    border-bottom: 1rpx solid #F8F8F8;

    &:last-child {
        border-bottom: none;
    }
}

.dialog-content .info-label {
    font-size: 28rpx;
    color: #666;
}

.dialog-content .info-value {
    font-size: 28rpx;
    color: #333;
    font-weight: 500;

    &.positive {
        color: #DD8560;
    }
}

.dialog-actions {
    display: flex;
    padding: 32rpx 40rpx;
    gap: 24rpx;
}

.cancel-btn {
    flex: 1;
    height: 88rpx;
    background: #F8F8F8;
    color: #666;
    border: none;
    border-radius: 8rpx;
    font-size: 28rpx;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.cancel-btn::after {
    border: none;
}

.confirm-submit-btn {
    flex: 1;
    height: 88rpx;
    background: #333;
    color: #fff;
    border: none;
    border-radius: 8rpx;
    font-size: 28rpx;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.confirm-submit-btn::after {
    border: none;
}
</style>
