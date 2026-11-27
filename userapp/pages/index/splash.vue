<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="splash-page" :class="{ 'fade-out': isExiting }">
        <image class="splash-image" :src="conf.conf.splashScreen" mode="aspectFill"
            :class="{ 'fade-in': isImageLoaded }" @load="onImageLoad" />
    </view>
</template>

<script lang="ts" setup>
import { useThemeStore } from "/@/cool/store/theme";
import { onUnmounted, ref } from 'vue';
import { useCool } from "/@/cool";
import { useConfStore } from "/@/cool/store/conf";
import { onLoad, onShow } from '@dcloudio/uni-app';

const themeStore = useThemeStore();

const conf = useConfStore();
const { router } = useCool();
let timer: NodeJS.Timeout | null = null;

// 动画状态控制
const isImageLoaded = ref(false);
const isExiting = ref(false);

// 图片加载完成处理
function onImageLoad() {
    isImageLoaded.value = true;
}

// 执行跳转
function navigateToHome() {
    // 等待淡出动画完成后跳转
    setTimeout(() => {
        router.push({
            path: '/pages/index/index',
            mode: 'redirectTo'
        });
    }, 300); // 淡出动画持续时间
}

onLoad(async (options) => {
    await conf.getConf();
})

onShow(() => {
    isExiting.value = false;
    // 2秒后开始跳转（包含淡入动画时间）
    timer = setTimeout(() => {
        isExiting.value = true;
        navigateToHome();
    }, 1500);
});

onUnmounted(() => {
    // 清除定时器
    if (timer) {
        clearTimeout(timer);
        timer = null;
    }
});
</script>

<style lang="scss" scoped>
.splash-page {
    width: 100vw;
    height: 100vh;
    background: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    opacity: 1;
    transition: opacity 0.3s ease-out;

    &.fade-out {
        opacity: 0;
    }
}

.splash-image {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transform: scale(1.1);
    transition: all 0.8s ease-out;

    &.fade-in {
        opacity: 1;
        transform: scale(1);
    }
}

/* 关键帧动画 */
@keyframes fadeInScale {
    0% {
        opacity: 0;
        transform: scale(1.1);
    }

    100% {
        opacity: 1;
        transform: scale(1);
    }
}

@keyframes fadeOut {
    0% {
        opacity: 1;
    }

    100% {
        opacity: 0;
    }
}
</style>
