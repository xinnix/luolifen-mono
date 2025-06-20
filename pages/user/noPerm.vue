<template>
    <view class="no-perm-container">
        <!-- 状态栏占位 -->
        <view class="status-bar"></view>

        <!-- 主要内容区域 -->
        <view class="content-area">
            <!-- 警告图标区域 -->
            <view class="icon-area">
                <!-- 主警告图标 -->
                <view class="warning-icon">
                    <view class="warning-triangle">
                        <text class="warning-text">!</text>
                    </view>
                </view>

                <!-- 装饰性小图标 -->
                <view class="decoration-icons">
                    <view class="small-icon left">
                        <text class="small-warning">!</text>
                    </view>
                    <view class="small-icon right">
                        <text class="small-warning">!</text>
                    </view>
                </view>
            </view>

            <!-- 提示文字 -->
            <view class="message-area">
                <text class="main-message">您暂无访问权限</text>
                <text class="sub-message">如需申请，请联系站点管理员400-2102-2121</text>
            </view>

            <!-- 返回登录按钮 -->
            <view class="action-area">
                <view class="login-btn" @click="goToLogin">
                    <text class="btn-text">返回登录</text>
                </view>
            </view>
        </view>

        <!-- 底部指示器 -->
        <view class="bottom-indicator">
            <view class="indicator-line"></view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'

// 页面方法
const goToLogin = () => {
    // 清除本地存储的用户信息
    uni.removeStorageSync('userInfo')
    uni.removeStorageSync('token')

    // 跳转到登录页面
    uni.reLaunch({
        url: '/pages/user/login'
    })
}

// 页面加载时的处理
onMounted(() => {
    // 可以在这里添加页面统计或其他初始化逻辑
    console.log('无权限页面加载')
})
</script>

<style lang="scss" scoped>
.no-perm-container {
    min-height: 100vh;
    background-color: #f8f9fa;
    display: flex;
    flex-direction: column;
    position: relative;
}

/* 状态栏占位 */
.status-bar {
    height: var(--status-bar-height, 44px);
    background-color: transparent;
}

/* 主要内容区域 */
.content-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0 60rpx;
    margin-top: -100rpx;
    /* 向上偏移一些，让内容更居中 */
}

/* 图标区域 */
.icon-area {
    position: relative;
    margin-bottom: 80rpx;
    width: 300rpx;
    height: 200rpx;
    display: flex;
    align-items: center;
    justify-content: center;
}

/* 主警告图标 */
.warning-icon {
    position: relative;
    z-index: 2;
}

.warning-triangle {
    width: 120rpx;
    height: 120rpx;
    background: linear-gradient(135deg, #ff6b6b, #ff8e8e);
    border-radius: 20rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8rpx 24rpx rgba(255, 107, 107, 0.3);
    position: relative;

    &::before {
        content: '';
        position: absolute;
        top: -6rpx;
        left: -6rpx;
        right: -6rpx;
        bottom: -6rpx;
        background: linear-gradient(135deg, #ff6b6b, #ff8e8e);
        border-radius: 26rpx;
        opacity: 0.2;
        z-index: -1;
    }
}

.warning-text {
    color: #fff;
    font-size: 48rpx;
    font-weight: bold;
    line-height: 1;
}

/* 装饰性小图标 */
.decoration-icons {
    position: absolute;
    width: 100%;
    height: 100%;
    top: 0;
    left: 0;
}

.small-icon {
    position: absolute;
    width: 40rpx;
    height: 40rpx;
    background: linear-gradient(135deg, #ffb3b3, #ffc9c9);
    border-radius: 10rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0.8;

    &.left {
        top: 20rpx;
        left: 20rpx;
        animation: float-left 3s ease-in-out infinite;
    }

    &.right {
        bottom: 20rpx;
        right: 20rpx;
        animation: float-right 3s ease-in-out infinite 1.5s;
    }
}

.small-warning {
    color: #fff;
    font-size: 20rpx;
    font-weight: bold;
}

/* 浮动动画 */
@keyframes float-left {

    0%,
    100% {
        transform: translateY(0) rotate(0deg);
    }

    50% {
        transform: translateY(-10rpx) rotate(5deg);
    }
}

@keyframes float-right {

    0%,
    100% {
        transform: translateY(0) rotate(0deg);
    }

    50% {
        transform: translateY(-8rpx) rotate(-5deg);
    }
}

/* 提示文字区域 */
.message-area {
    text-align: center;
    margin-bottom: 100rpx;
}

.main-message {
    display: block;
    font-size: 36rpx;
    font-weight: 600;
    color: #333;
    margin-bottom: 24rpx;
    line-height: 1.4;
}

.sub-message {
    display: block;
    font-size: 28rpx;
    color: #666;
    line-height: 1.5;
    max-width: 500rpx;
}

/* 操作按钮区域 */
.action-area {
    width: 100%;
    max-width: 500rpx;
}

.login-btn {
    width: 100%;
    height: 88rpx;
    background: linear-gradient(135deg, #ff6b6b, #ff8e8e);
    border-radius: 44rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8rpx 24rpx rgba(255, 107, 107, 0.3);
    transition: all 0.3s ease;

    &:active {
        transform: translateY(2rpx);
        box-shadow: 0 4rpx 12rpx rgba(255, 107, 107, 0.3);
    }
}

.btn-text {
    color: #fff;
    font-size: 32rpx;
    font-weight: 500;
}

/* 底部指示器 */
.bottom-indicator {
    position: absolute;
    bottom: 20rpx;
    left: 50%;
    transform: translateX(-50%);
    width: 268rpx;
    height: 8rpx;
    display: flex;
    align-items: center;
    justify-content: center;
}

.indicator-line {
    width: 268rpx;
    height: 8rpx;
    background-color: #333;
    border-radius: 4rpx;
}

/* 响应式适配 */
@media screen and (max-height: 667px) {
    .content-area {
        margin-top: -50rpx;
    }

    .icon-area {
        margin-bottom: 60rpx;
    }

    .message-area {
        margin-bottom: 80rpx;
    }
}

/* iPhone X 及以上机型适配 */
@supports (bottom: env(safe-area-inset-bottom)) {
    .bottom-indicator {
        bottom: calc(20rpx + env(safe-area-inset-bottom));
    }
}
</style>
