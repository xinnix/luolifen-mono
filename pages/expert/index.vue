<template>
    <view class="expert-page">
        <!-- 筛选器 -->
        <view class="filter-section">
            <view class="filter-dropdown" @click="showCategoryPicker">
                <text>{{ selectedCategory }}</text>
                <uni-icons type="down" size="16" color="#999" />
            </view>
            <view class="search-input">
                <input v-model="searchKeyword" placeholder="快速搜索" placeholder-class="search-placeholder"
                    @input="onSearch" />
                <uni-icons type="search" size="20" color="#ccc" />
            </view>
        </view>

        <!-- 产品网格 -->
        <view class="products-grid">
            <view class="product-item" v-for="(item, index) in productList" :key="index">
                <!-- 热度图标 -->
                <view class="hot-icon">
                    <uni-icons type="fire" size="20" color="#ff6b35" />
                </view>

                <!-- 产品图片 -->
                <image :src="item.image" class="product-image" mode="aspectFill" />

                <!-- 产品名称 -->
                <view class="product-name">{{ item.name }}</view>

                <!-- 操作按钮 -->
                <view class="product-actions">
                    <button class="action-btn share-btn" @click="shareProduct(item)">热文分享</button>
                    <button class="action-btn detail-btn" @click="viewDetail(item)">查看详情</button>
                </view>
            </view>
        </view>

        <!-- 底部功能区 -->
        <view class="bottom-actions">
            <view class="action-item" @click="goScan">
                <view class="action-icon">
                    <uni-icons type="scan" size="32" color="#666" />
                </view>
                <text class="action-text">扫码</text>
            </view>
            <view class="action-item" @click="goRecommendRecord">
                <view class="action-icon">
                    <uni-icons type="list" size="32" color="#666" />
                </view>
                <text class="action-text">推荐记录</text>
            </view>
        </view>

        <!-- 分类选择器 -->
        <cl-popup ref="categoryPopup" direction="bottom">
            <view class="picker-container">
                <view class="picker-header">
                    <text @click="cancelCategory">取消</text>
                    <text class="picker-title">选择分类</text>
                    <text @click="confirmCategory">确定</text>
                </view>
                <picker-view class="picker-view" :value="categoryIndex" @change="onCategoryChange">
                    <picker-view-column>
                        <view class="picker-item" v-for="(category, index) in categories" :key="index">
                            {{ category }}
                        </view>
                    </picker-view-column>
                </picker-view>
            </view>
        </cl-popup>
    </view>
</template>

<script setup lang="ts">
import { reactive, ref, onMounted } from "vue";
import { useCool } from "/@/cool";
import { useUi } from "/$/cool-ui";

const { router, service } = useCool();
const ui = useUi();

const categoryPopup = ref();
const searchKeyword = ref("");
const selectedCategory = ref("全部产品");
const categoryIndex = ref([0]);
const tempCategoryIndex = ref([0]);

const categories = ["全部产品", "面部护理", "身体护理", "彩妆", "香氛"];

const productList = ref([
    {
        id: 1,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        category: "面部护理",
        hot: true
    },
    {
        id: 2,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        category: "面部护理",
        hot: true
    },
    {
        id: 3,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        category: "面部护理",
        hot: true
    },
    {
        id: 4,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        category: "面部护理",
        hot: true
    },
    {
        id: 5,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        category: "面部护理",
        hot: true
    },
    {
        id: 6,
        name: "营林若出水芙蓉霜",
        image: "/static/product1.png",
        category: "面部护理",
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

function showCategoryPicker() {
    tempCategoryIndex.value = [...categoryIndex.value];
    categoryPopup.value.open();
}

function onCategoryChange(e: any) {
    tempCategoryIndex.value = e.detail.value;
}

function confirmCategory() {
    categoryIndex.value = [...tempCategoryIndex.value];
    selectedCategory.value = categories[categoryIndex.value[0]];
    categoryPopup.value.close();
    loadProducts();
}

function cancelCategory() {
    categoryPopup.value.close();
}

function onSearch() {
    loadProducts();
}

function shareProduct(product: any) {
    // 分享产品热文
    uni.share({
        provider: "weixin",
        scene: "WXSceneSession",
        type: 0,
        href: `https://example.com/product/${product.id}`,
        title: product.name,
        summary: "产品专家推荐",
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
        url: `/pages/expert/productDetail?id=${product.id}`
    });
}

async function loadProducts() {
    try {
        const params = {
            category: selectedCategory.value === '全部产品' ? '' : selectedCategory.value,
            keyword: searchKeyword.value
        };

        const res = await service.request({
            url: '/app/expert/products',
            method: 'GET',
            params
        });

        productList.value = res.data || [];
    } catch (err: any) {
        console.error('加载产品失败:', err);
    }
}

onMounted(() => {
    loadProducts();
});
</script>

<style lang="scss" scoped>
.expert-page {
    background: #f5f5f5;
    min-height: 100vh;
    padding-bottom: 120rpx;
}

.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 32rpx 0 32rpx;
    background: #fff;

    .title {
        font-size: 32rpx;
        font-weight: bold;
        color: #222;
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 16rpx;
    }
}

.filter-section {
    background: #fff;
    padding: 24rpx 32rpx;
    display: flex;
    align-items: center;
    gap: 24rpx;
    border-bottom: 1rpx solid #f0f0f0;

    .filter-dropdown {
        display: flex;
        align-items: center;
        gap: 8rpx;
        background: #f8f8f8;
        padding: 16rpx 24rpx;
        border-radius: 8rpx;
        font-size: 28rpx;
        color: #666;
        min-width: 160rpx;
    }

    .search-input {
        flex: 1;
        position: relative;

        input {
            width: 100%;
            height: 64rpx;
            background: #f8f8f8;
            border-radius: 8rpx;
            padding: 0 48rpx 0 24rpx;
            font-size: 28rpx;
            color: #222;
            box-sizing: border-box;

            .search-placeholder {
                color: #ccc;
            }
        }

        .uni-icons {
            position: absolute;
            right: 16rpx;
            top: 50%;
            transform: translateY(-50%);
        }
    }
}

.products-grid {
    padding: 24rpx 32rpx;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;

    .product-item {
        width: 330rpx;
        background: #fff;
        border-radius: 12rpx;
        margin-bottom: 24rpx;
        overflow: hidden;
        position: relative;

        .hot-icon {
            position: absolute;
            top: 16rpx;
            right: 16rpx;
            z-index: 10;
            background: rgba(255, 255, 255, 0.9);
            border-radius: 50%;
            width: 48rpx;
            height: 48rpx;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .product-image {
            width: 100%;
            height: 250rpx;
            object-fit: cover;
        }

        .product-name {
            padding: 20rpx 24rpx 16rpx 24rpx;
            font-size: 28rpx;
            font-weight: bold;
            color: #222;
            line-height: 1.4;
        }

        .product-actions {
            padding: 0 24rpx 24rpx 24rpx;
            display: flex;
            gap: 16rpx;

            .action-btn {
                flex: 1;
                height: 56rpx;
                border-radius: 8rpx;
                font-size: 24rpx;
                border: none;
                line-height: 56rpx;

                &.share-btn {
                    background: #fff;
                    color: #ff6b35;
                    border: 1rpx solid #ff6b35;
                }

                &.detail-btn {
                    background: #ff6b35;
                    color: #fff;
                }
            }
        }
    }
}

.bottom-actions {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: #fff;
    padding: 24rpx 32rpx;
    border-top: 1rpx solid #f0f0f0;
    display: flex;
    justify-content: space-around;

    .action-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12rpx;

        .action-icon {
            width: 80rpx;
            height: 80rpx;
            background: #f0f0f0;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .action-text {
            font-size: 24rpx;
            color: #666;
        }
    }
}

.picker-container {
    background: #fff;
    border-radius: 24rpx 24rpx 0 0;

    .picker-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 32rpx;
        border-bottom: 1rpx solid #f0f0f0;

        .picker-title {
            font-size: 32rpx;
            font-weight: bold;
            color: #222;
        }

        text {
            font-size: 28rpx;
            color: #007AFF;
        }
    }

    .picker-view {
        height: 400rpx;
    }

    .picker-item {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 80rpx;
        font-size: 28rpx;
        color: #222;
    }
}
</style>
