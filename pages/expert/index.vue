<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="expert-page">
        <!-- 顶部区域 -->
        <view class="header-section">
            <!-- 标题区域 -->
            <view class="page-header">
                <text class="page-title">产品手册</text>
                <text class="page-subtitle">专业产品使用教程</text>
            </view>

            <!-- 搜索区域 -->
            <view class="search-section">
                <view class="search-box">
                    <uni-icons type="search" size="20" :color="THEME.text3" />
                    <input v-model="searchKeyword" placeholder="搜索产品名称、功效..." placeholder-class="search-placeholder"
                        @input="search" />
                </view>
            </view>

            <!-- 标签筛选区域 -->
            <view class="tags-filter-section">
                <scroll-view class="tags-scroll" scroll-x="true" :show-scrollbar="false">
                    <view class="tags-container">
                        <view class="tag-chip" v-for="(tag, index) in tagsOptions" :key="index"
                            :class="{ 'tag-chip-active': selectedTagIndex === index }" @click="selectTag(index)">
                            {{ tag }}
                        </view>
                    </view>
                </scroll-view>
            </view>
        </view>

        <!-- 产品网格区域 -->
        <view class="products-container">
            <view class="products-grid">
                <view class="product-card" v-for="(item, index) in list" :key="index">
                    <!-- 产品图片区域 -->
                    <view class="product-image-container">
                        <image :src="item.mainImage" class="product-image" mode="widthFix" />
                        <view class="image-overlay">
                            <view class="quick-actions">
                                <view class="quick-action" @click="shareProduct(item)">
                                    <uni-icons type="redo" size="18" color="#fff" />
                                </view>
                            </view>
                        </view>
                    </view>

                    <!-- 产品信息区域 -->
                    <view class="product-content">
                        <view class="product-name">{{ item.name }}</view>

                        <!-- 产品标签 -->
                        <view class="product-tags" v-if="item.tags">
                            <view class="product-tag" v-for="(tag, index) in item.tags.split(',')" :key="index">
                                {{ tag }}
                            </view>
                        </view>

                        <!-- 操作按钮 -->
                        <view class="product-actions">
                            <button class="action-btn primary-btn" @click="viewDetail(item)">
                                <uni-icons type="list" size="16" color="#fff" style="margin-right: 8rpx;" />
                                查看手册
                            </button>
                        </view>
                    </view>
                </view>
            </view>
        </view>

        <!-- 底部功能区 -->
        <view class="bottom-toolbar">
            <view class="toolbar-item" @click="goScan">
                <view class="toolbar-icon scan-icon">
                    <uni-icons type="scan" size="28" color="#fff" />
                </view>
                <text class="toolbar-text">扫码识别</text>
            </view>
            <view class="toolbar-item" @click="goRecommendRecord">
                <view class="toolbar-icon record-icon">
                    <uni-icons type="list" size="28" color="#fff" />
                </view>
                <text class="toolbar-text">推荐记录</text>
            </view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { reactive, ref, onMounted } from "vue";
import { useCool, usePager } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { onLoad } from "@dcloudio/uni-app";
import { THEME } from "/@/styles/theme";

const themeStore = useThemeStore();
const { onRefresh, list } = usePager();
const { router, service } = useCool();
const ui = useUi();

const searchKeyword = ref("");
const selectedTagIndex = ref(0);

// 功效标签配置
const tagsOptions = ref<any[]>(['全部']);

function refresh(params?: any) {
    const { data, next } = onRefresh(params);
    next(service.product.product.page(data));
}

defineExpose({
    refresh
})

function search(e: any) {
    refresh({
        keyWord: e.detail.value
    });
}

const productList = ref([
    {
        id: 1,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        effects: ["美白", "补水"],
        hot: true
    },
    {
        id: 2,
        name: "营林若精华液",
        image: "/static/product1.png",
        effects: ["抗衰", "紧致"],
        hot: true
    },
    {
        id: 3,
        name: "营林若防晒霜",
        image: "/static/product1.png",
        effects: ["防晒", "保湿"],
        hot: true
    },
    {
        id: 4,
        name: "营林若修护面膜",
        image: "/static/product1.png",
        effects: ["修护", "舒缓"],
        hot: true
    },
    {
        id: 5,
        name: "营林若控油洁面",
        image: "/static/product1.png",
        effects: ["控油", "清洁"],
        hot: true
    },
    {
        id: 6,
        name: "营林若保湿乳液",
        image: "/static/product1.png",
        effects: ["保湿", "补水"],
        hot: true
    }
]);

function goBack() {
    uni.navigateBack();
}

function goScan() {
    uni.navigateTo({
        url: '/pages/scan/index'
    });
}

function goRecommendRecord() {
    uni.navigateTo({
        url: '/pages/expert/recommend'
    });
}


// 选择标签
function selectTag(index: number) {
    selectedTagIndex.value = index;
    refresh({
        tags: tagsOptions.value[selectedTagIndex.value] === '全部' ? '' : tagsOptions.value[selectedTagIndex.value],
    });
}

function shareProduct(product: any) {
    // 分享产品热文
    uni.share({
        provider: "weixin",
        scene: "WXSceneSession",
        type: 0,
        href: `https://example.com/product/${product.id}`,
        title: product.name,
        summary: "美容师推荐",
        success: function (res) {
            ui.showToast("分享成功");
        },
        fail: function (err) {
            ui.showToast("分享失败");
        }
    });
}

function viewDetail(product: any) {
    uni.navigateTo({
        url: `/pages/expert/manuel?id=${product.id}`
    });
}



onLoad(async (options) => {
    const tags = await service.product.tag.list();
    tagsOptions.value = ['全部', ...tags.map((item: any) =>
        item.name
    )];
    refresh();

});
</script>

<style lang="scss" scoped>
.expert-page {
    background: $app-bg-page;
    min-height: 100vh;
    padding-bottom: 160rpx;
}

/* 顶部区域样式 */
.header-section {
    background: $app-bg-card;
    border-radius: 0 0 $app-radius-lg $app-radius-lg;
    box-shadow: $app-shadow-sm;
    margin-bottom: 24rpx;
}

.page-header {
    padding: 48rpx 32rpx 24rpx 32rpx;
    text-align: center;

    .page-title {
        display: block;
        font-size: $app-font-title-lg;
        font-weight: bold;
        color: $app-text-1;
        margin-bottom: 8rpx;
    }

    .page-subtitle {
        display: block;
        font-size: $app-font-caption;
        color: $app-text-3;
    }
}

.search-section {
    padding: 0 32rpx 32rpx 32rpx;

    .search-box {
        display: flex;
        align-items: center;
        background: $app-bg-card;
        border-radius: $app-radius-pill;
        padding: 20rpx 24rpx;
        box-shadow: $app-shadow-sm;
        border: 2rpx solid $app-border-color;
        transition: all 0.3s ease;

        &:focus-within {
            border-color: $app-color-primary;
            box-shadow: 0 4rpx 20rpx rgba($app-color-primary-rgb, 0.2);
        }

        .uni-icons {
            margin-right: 16rpx;
        }

        input {
            flex: 1;
            font-size: $app-font-body-lg;
            color: $app-text-1;
            border: none;
            background: transparent;

            .search-placeholder {
                color: $app-text-3;
            }
        }
    }
}

/* 标签筛选区域样式 */
.tags-filter-section {
    padding: 0 0 32rpx 0;
}

.tags-scroll {
    white-space: nowrap;
}

.tags-container {
    display: flex;
    padding: 5rpx 32rpx;
    gap: 16rpx;
}

.tag-chip {
    flex-shrink: 0;
    padding: 16rpx 28rpx;
    background: $app-bg-card;
    border-radius: $app-radius-pill;
    font-size: $app-font-body;
    color: $app-text-2;
    border: 2rpx solid $app-border-color;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

    &.tag-chip-active {
        background: $app-gradient-primary;
        color: $app-text-inverse;
        border-color: $app-color-primary;
        transform: translateY(-4rpx);
    }

    &:active {
        transform: scale(0.95) translateY(-2rpx);
    }
}

/* 产品网格区域 */
.products-container {
    padding: 0 24rpx;
    padding-bottom: 100rpx;
}

.products-grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 14rpx;
}

.product-card {
    width: calc(50% - 12rpx);
    background: $app-bg-card;
    border-radius: $app-radius-md;
    overflow: hidden;
    box-shadow: $app-shadow-sm;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

    &:hover {
        transform: translateY(-8rpx);
        box-shadow: $app-shadow-md;
    }
}

.product-image-container {
    position: relative;
    width: 100%;
    height: 300rpx;
    overflow: hidden;

    .product-image {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.3s ease;
    }

    .image-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg,
                rgba(0, 0, 0, 0) 0%,
                rgba(0, 0, 0, 0.1) 50%,
                rgba(0, 0, 0, 0.3) 100%);
        opacity: 0;
        transition: opacity 0.3s ease;
    }

    .quick-actions {
        position: absolute;
        top: 16rpx;
        right: 16rpx;
        display: flex;
        gap: 12rpx;
    }

    .quick-action {
        width: 56rpx;
        height: 56rpx;
        background: rgba(0, 0, 0, 0.6);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        backdrop-filter: blur(10rpx);
        transition: all 0.3s ease;

        &:active {
            transform: scale(0.9);
            background: rgba(0, 0, 0, 0.8);
        }
    }

    &:hover {
        .product-image {
            transform: scale(1.05);
        }

        .image-overlay {
            opacity: 1;
        }
    }
}

.product-content {
    padding: 24rpx 20rpx 20rpx 20rpx;

    .product-name {
        font-size: $app-font-body-lg;
        font-weight: 600;
        color: $app-text-1;
        margin-bottom: 16rpx;
        line-height: 1.4;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
    }
}

.product-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8rpx;
    margin-bottom: 20rpx;
    height: 40rpx;

    .product-tag {
        padding: 6rpx 16rpx;
        background: $app-bg-fill;
        border-radius: $app-radius-pill;
        font-size: $app-font-caption;
        color: $app-text-2;
        border: 1rpx solid $app-border-color;
        white-space: nowrap;
    }
}

.product-actions {
    .action-btn {
        width: 100%;
        height: $app-btn-height-sm;
        border-radius: $app-radius-pill;
        font-size: $app-font-body;
        font-weight: 600;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;

        &.primary-btn {
            background: $app-gradient-primary;
            color: $app-text-inverse;

            &:active {
                transform: scale(0.98);
                box-shadow: 0 2rpx 8rpx rgba($app-color-primary-rgb, 0.4);
            }
        }
    }
}

/* 底部工具栏 */
.bottom-toolbar {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    color: $app-text-1;
    background: $app-bg-card;
    padding: 24rpx 32rpx;
    display: flex;
    justify-content: space-around;
    // border-radius: 32rpx 32rpx 0 0;
    box-shadow: $app-shadow-md;
    backdrop-filter: blur(20rpx);
    padding-bottom: calc(env(safe-area-inset-bottom) + 14rpx);
    z-index: 100;

    .toolbar-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12rpx;
        flex: 1;
        transition: all 0.3s ease;

        &:active {
            transform: scale(0.95);
        }
    }

    .toolbar-icon {
        width: 80rpx;
        height: 80rpx;
        border-radius: $app-radius-lg;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;

        &.scan-icon {
            background: $app-gradient-primary;
            box-shadow: $app-shadow-primary;
        }

        // 记录图标与扫码图标统一主渐变，靠图标形状区分功能
        &.record-icon {
            background: $app-gradient-primary;
            box-shadow: $app-shadow-primary;
        }
    }

    .toolbar-text {
        font-size: $app-font-caption;
        color: $app-text-1;
        font-weight: 500;
    }
}

/* 动画效果 */
@keyframes slideInUp {
    from {
        opacity: 0;
        transform: translateY(30rpx);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.product-card {
    animation: slideInUp 0.6s ease-out;
    animation-fill-mode: both;
}

.product-card:nth-child(1) {
    animation-delay: 0.1s;
}

.product-card:nth-child(2) {
    animation-delay: 0.2s;
}

.product-card:nth-child(3) {
    animation-delay: 0.3s;
}

.product-card:nth-child(4) {
    animation-delay: 0.4s;
}

.product-card:nth-child(5) {
    animation-delay: 0.5s;
}

.product-card:nth-child(6) {
    animation-delay: 0.6s;
}

/* 响应式适配 */
@media (max-width: 375px) {
    .product-card {
        width: 100%;
    }

    .products-grid {
        flex-direction: column;
    }
}
</style>
