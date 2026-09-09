<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <cl-page>
        <view class="expert-reg-page">


            <!-- 标题区域 -->
            <view class="title-section">
                <view class="main-title">美容师</view>
                <view class="sub-title"></view>
                <button class="join-btn">即刻加入，解锁推荐积分</button>
            </view>

            <!-- 注册表单 -->
            <view class="form-section">
                <view class="form-title">注册美容师</view>

                <view class="form-container">
                    <!-- 姓名 -->
                    <view class="form-item">
                        <view class="form-label">姓名</view>
                        <input class="form-input" v-model="form.realName" type="nickname" placeholder="请输入您的姓名"
                            placeholder-class="input-placeholder" />
                    </view>

                    <!-- 手机号 -->
                    <!-- <view class="form-item">
                    <view class="form-label">手机号</view>
                    <input class="form-input" v-model="form.phone" placeholder="请输入正确手机号"
                        placeholder-class="input-placeholder" type="number" />
                </view> -->

                    <!-- 推荐码 -->
                    <view class="form-item">
                        <view class="form-label">邀请码</view>
                        <input class="form-input" v-model="form.registerCode" placeholder="邀请码从店长处获得"
                            placeholder-class="input-placeholder" />
                    </view>
                </view>

                <!-- 奖励说明 -->
                <view class="rewards-section">
                    <view class="reward-item">
                        <view class="reward-icon">
                            <uni-icons type="wallet" size="32" :color="THEME.text2" />
                        </view>
                        <text class="reward-text">销售得积分</text>
                    </view>
                    <view class="reward-item">
                        <view class="reward-icon">
                            <uni-icons type="star" size="32" :color="THEME.text2" />
                        </view>
                        <text class="reward-text">服务得积分</text>
                    </view>
                    <view class="reward-item">
                        <view class="reward-icon">
                            <uni-icons type="redo" size="32" :color="THEME.text2" />
                        </view>
                        <text class="reward-text">分享得积分</text>
                    </view>
                </view>

                <!-- 注册按钮 -->
                <button class="register-btn" @click="register">立即注册</button>
            </view>
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { reactive, ref } from "vue";
import { useCool, useStore } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { useI18n } from "vue-i18n";
import { THEME } from "/@/styles/theme";

const themeStore = useThemeStore();

const { router, service } = useCool();
const ui = useUi();
const { t } = useI18n();
const { user } = useStore();
const loading = ref(false);

const form = reactive({
    realName: "",
    registerCode: ""
});

function goBack() {
    uni.navigateBack();
}

async function register() {
    if (!form.registerCode) {
        ui.showToast('请输入邀请码');
        return;
    }

    ui.showLoading("注册中...");
    const appId = uni.getAccountInfoSync().miniProgram.appId;

    try {
        // 调用美容师注册接口
        await service.user.expert.register({
            appId: appId,
            registerCode: form.registerCode,
            realName: form.realName
        });
        ui.hideLoading();
        ui.showConfirm({
            title: "注册成功",
            message: "注册成功",
            showCancelButton: false,
            callback(action) {
                if (action === 'confirm') {
                    user.get();
                    router.back();
                }
            }
        });
    } catch (err: any) {
        ui.hideLoading();
        ui.showConfirm({
            title: "注册失败",
            message: err.message || "注册失败",
            showCancelButton: false,
            callback(action) {
                if (action === 'confirm') {

                }
            }
        });
    }
}
</script>

<style lang="scss" scoped>
.expert-reg-page {
    background: $app-bg-page;
    min-height: 100vh;
}

.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 32rpx 0 32rpx;
    background: $app-bg-card;

    .header-right {
        display: flex;
        align-items: center;
        gap: 16rpx;
    }
}

.title-section {
    background: $app-bg-card;
    padding: 48rpx 32rpx;
    text-align: center;

    // 页面主标题（原 48rpx），对齐 display 档；纯中文不加数字字族
    .main-title {
        font-size: $app-font-display;
        font-weight: bold;
        color: $app-text-1;
        margin-bottom: 16rpx;
    }

    .sub-title {
        font-size: $app-font-body;
        color: $app-text-2;
        margin-bottom: 32rpx;
    }

    .join-btn {
        background: $app-gradient-primary;
        color: $app-text-inverse;
        font-size: $app-font-body-lg;
        font-weight: bold;
        border-radius: $app-radius-pill;
        padding: 16rpx 32rpx;
        border: none;
        margin: 0 auto;
        display: inline-block;
        box-shadow: $app-shadow-primary;
    }
}

.form-section {
    margin-top: 32rpx;
    background: $app-bg-card;
    padding: 32rpx;

    .form-title {
        font-size: $app-font-title-lg;
        font-weight: bold;
        color: $app-text-1;
        text-align: center;
        margin-bottom: 48rpx;
    }

    .form-container {
        margin-bottom: 48rpx;
    }

    .form-item {
        margin-bottom: 32rpx;

        .form-label {
            font-size: $app-font-body;
            color: $app-text-2;
            margin-bottom: 16rpx;
        }

        .form-input {
            width: 100%;
            height: 88rpx;
            background: $app-bg-fill;
            border-radius: $app-radius-md;
            padding: 0 24rpx;
            font-size: $app-font-body-lg;
            color: $app-text-1;
            box-sizing: border-box;
            border: none;

            .input-placeholder {
                color: $app-text-3;
            }
        }
    }

    .rewards-section {
        display: flex;
        justify-content: space-around;
        margin-bottom: 48rpx;
        padding: 32rpx 0;

        .reward-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 16rpx;

            .reward-icon {
                width: 96rpx;
                height: 96rpx;
                background: $app-bg-fill;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .reward-text {
                font-size: $app-font-caption;
                color: $app-text-3;
            }
        }
    }

    .register-btn {
        width: 100%;
        height: $app-btn-height;
        background: $app-gradient-primary;
        color: $app-text-inverse;
        font-size: $app-font-body-lg;
        font-weight: bold;
        border-radius: $app-radius-pill;
        border: none;
        line-height: $app-btn-height;
        box-shadow: $app-shadow-primary;
    }
}
</style>
