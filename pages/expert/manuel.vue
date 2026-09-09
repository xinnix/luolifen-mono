<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="manuel-page">
        <!-- 产品主图 -->
        <view class="product-main-image">
            <image :src="productInfo.mainImage || '/static/product-main.jpg'" class="main-img" mode="aspectFill" />
        </view>

        <!-- 产品基本信息 -->
        <view class="product-info">
            <view class="product-name">{{ productInfo.name || '营林若出水芙蓉霜' }}</view>
            <view class="product-price">
                <text class="price-label">建议零售价</text>
                <text class="price-value">¥{{ productInfo.price / 100 || '1000.00' }}</text>
            </view>
        </view>

        <!-- 产品手册长图 -->
        <view class="product-manuel">
            <image :src="productInfo.manual || '/static/product-manuel.jpg'" class="manuel-img" mode="widthFix"
                @load="onManuelImageLoad" />
        </view>

        <!-- 分享按钮 -->
        <view class="share-section">
            <button class="share-btn" open-type="share">
                <uni-icons type="redo" size="20" color="#fff" style="margin-right: 12rpx;" />
                分享好友
            </button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, reactive, onMounted } from 'vue';
import { useCool } from '/@/cool';
import { useUi } from "/$/cool-ui";
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app';

const themeStore = useThemeStore();

const { router, service } = useCool();
const ui = useUi();

const productId = ref('');
const productInfo = reactive({
    id: '',
    name: '',
    mainImage: '',
    manual: '',
    price: '',
    description: ''
});

// 页面加载时获取产品ID
onLoad((options: any) => {
    if (options.id) {
        productId.value = options.id;
        loadProductInfo();
    }
});

// 返回上一页
function goBack() {
    uni.navigateBack();
}

// 加载产品信息
async function loadProductInfo() {
    try {
        const res = await service.product.product.info({
            id: productId.value
        });

        if (res) {
            Object.assign(productInfo, res);
            console.log(productInfo);
        }
    } catch (error) {
        console.error('加载产品信息失败:', error);
    }
}

// 手册图片加载完成
function onManuelImageLoad() {
    console.log('产品手册图片加载完成');
}

// 分享产品
// function shareProduct() {
//     // 微信小程序分享
//     uni.share({
//         provider: "weixin",
//         scene: "WXSceneSession",
//         type: 0,
//         href: `https://example.com/product/manuel?id=${productId.value}`,
//         title: productInfo.name || '产品手册',
//         summary: "专业产品介绍手册",
//         imageUrl: productInfo.mainImage,
//         success: function (res) {
//             ui.showToast("分享成功");
//         },
//         fail: function (err) {
//             // 如果微信分享失败，可以显示其他分享选项
//             showShareOptions();
//         }
//     });
// }

// 显示分享选项
function showShareOptions() {
    uni.showActionSheet({
        itemList: ['复制链接', '保存图片'],
        success: function (res) {
            if (res.tapIndex === 0) {
                // 复制链接
                uni.setClipboardData({
                    data: `${productInfo.name} - 产品手册详情`,
                    success: function () {
                        ui.showToast('链接已复制');
                    }
                });
            } else if (res.tapIndex === 1) {
                // 保存图片
                saveProductImages();
            }
        }
    });
}

onShareAppMessage((res) => {
    return {
        title: `${productInfo.name} - 产品手册`,
        path: '/pages/expert/manuel?id=' + productId.value,
        imageUrl: productInfo.mainImage,
    }
})

// 保存产品图片
function saveProductImages() {
    // 先保存主图
    uni.saveImageToPhotosAlbum({
        filePath: productInfo.mainImage,
        success: function () {
            // 再保存手册图
            uni.saveImageToPhotosAlbum({
                filePath: productInfo.manuelImage,
                success: function () {
                    ui.showToast('图片已保存到相册');
                },
                fail: function () {
                    ui.showToast('保存失败');
                }
            });
        },
        fail: function () {
            ui.showToast('保存失败');
        }
    });
}
</script>

<style lang="scss" scoped>
.manuel-page {
    background: $app-bg-page;
    min-height: 100vh;
    padding-bottom: 120rpx;
}

.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 32rpx 0 32rpx;
    background: $app-bg-card;
    position: sticky;
    top: 0;
    z-index: 100;

    .header-left {
        display: flex;
        align-items: center;
        padding: 8rpx;
    }

    .title {
        font-size: $app-font-title;
        font-weight: bold;
        color: $app-text-1;
    }

    .header-right {
        display: flex;
        align-items: center;
    }
}

.product-main-image {
    width: 100%;
    height: 750rpx;
    background: $app-bg-fill;
    display: flex;
    align-items: center;
    justify-content: center;


    .main-img {
        width: 100%;
        height: 100%;
    }
}

.product-info {
    padding: 32rpx;
    background: $app-bg-card;
    border-bottom: 1rpx solid $app-border-color;

    .product-name {
        font-size: $app-font-title-lg;
        font-weight: bold;
        color: $app-text-1;
        margin-bottom: 16rpx;
        line-height: 1.4;
    }

    .product-price {
        display: flex;
        align-items: baseline;
        gap: 16rpx;

        .price-label {
            font-size: $app-font-caption;
            color: $app-text-3;
        }

        .price-value {
            font-size: $app-font-title;
            font-weight: bold;
            font-family: $app-font-number;
            color: $app-color-points;
        }
    }
}

.product-manuel {
    width: 100%;
    background: $app-bg-card;

    .manuel-img {
        width: 100%;
        display: block;
    }
}

.share-section {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: $app-bg-card;
    padding: 24rpx 32rpx;
    padding-bottom: calc(env(safe-area-inset-bottom) + 24rpx);
    border-top: 1rpx solid $app-border-color;
    z-index: 100;

    .share-btn {
        width: 100%;
        height: $app-btn-height;
        background: $app-gradient-primary;
        color: $app-text-inverse;
        font-size: $app-font-body-lg;
        font-weight: bold;
        border-radius: $app-radius-pill;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: $app-shadow-primary;
        transition: all 0.3s ease;

        &:active {
            transform: scale(0.98);
            box-shadow: $app-shadow-md;
        }
    }
}

/* 加载状态 */
.product-main-image .main-img,
.product-manuel .manuel-img {
    opacity: 0;
    animation: fadeIn 0.5s ease-out forwards;
}

@keyframes fadeIn {
    0% {
        opacity: 0;
        transform: translateY(20rpx);
    }

    100% {
        opacity: 1;
        transform: translateY(0);
    }
}

/* 响应式适配 */
@media (max-width: 375px) {
    .product-info {
        padding: 24rpx;
    }

    .product-name {
        font-size: $app-font-title !important;
    }
}
</style>
