<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="shopping-cart-page">


        <!-- 购物车列表 -->
        <view class="cart-content" v-if="cartList.length > 0">
            <view class="cart-item" v-for="item in cartList" :key="item.id">
                <view class="cart-item-check" @click="toggleItemSelect(item)">
                    <uni-icons :type="item.isSelected ? 'checkbox-filled' : 'circle'" size="24"
                        :color="item.isSelected ? THEME.text1 : THEME.text4" />
                </view>
                <image class="cart-item-img" :src="item.goodsPic" mode="aspectFill"
                    @click="goGoodsDetail(item.goodsId)" />
                <view class="cart-item-info">
                    <view class="cart-item-header">
                        <view class="cart-item-title" @click="goGoodsDetail(item.goodsId)">{{ item.goodsName }}</view>
                        <view class="delete-btn" @click="deleteSingleItem(item)">
                            <uni-icons type="trash" size="20" :color="THEME.text3" />
                        </view>
                    </view>
                    <view class="cart-item-bottom">
                        <view class="cart-item-price">
                            <view class="points-row">
                                <uni-icons fontFamily="CustomFont" size="16" :color="THEME.primary">{{ '\ue70c' }}</uni-icons>
                                <text class="points-value">{{ item.costPoints }}</text>
                            </view>
                            <view class="price-reference">
                                <text class="cash-value">¥{{ (item.price / 100).toFixed(2) }}</text>
                            </view>
                        </view>
                        <view class="cart-item-stepper" v-if="!isManageMode">
                            <view class="stepper-btn" :class="{ disabled: item.quantity <= 1 }"
                                @click="decreaseQuantity(item)">
                                <uni-icons type="minus" size="16" :color="item.quantity <= 1 ? THEME.text4 : THEME.text1" />
                            </view>
                            <text class="stepper-value">{{ item.quantity }}</text>
                            <view class="stepper-btn" :class="{ disabled: item.stockEnabled && item.quantity >= item.stock }"
                                @click="increaseQuantity(item)">
                                <uni-icons type="plus" size="16"
                                    :color="item.stockEnabled && item.quantity >= item.stock ? THEME.text4 : THEME.text1" />
                            </view>
                        </view>
                    </view>
                    <!-- 库存不足提示（仅启用库存管理时才判断库存） -->
                    <view class="stock-warning" v-if="item.stockEnabled && item.stock <= 0">
                        <text class="warning-text">库存不足，暂时无法购买</text>
                    </view>
                    <view class="stock-warning" v-else-if="item.stockEnabled && item.quantity > item.stock">
                        <text class="warning-text">库存不足，当前库存仅 {{ item.stock }} 件，请减少购买数量</text>
                    </view>
                    <view class="stock-warning" v-else-if="item.goodsStatus === 0">
                        <text class="warning-text">商品已下架</text>
                    </view>
                </view>
            </view>
        </view>

        <!-- 空购物车 -->
        <view class="empty-cart" v-else>
            <view class="empty-icon">
                <uni-icons type="cart" size="100" :color="THEME.text4" />
            </view>
            <text class="empty-text">购物车空空如也</text>
            <button class="go-shopping-btn" @click="goShopping">去逛逛</button>
        </view>

        <!-- 底部结算栏 -->
        <view class="cart-footer" v-if="cartList.length > 0">
            <view class="footer-left">
                <view class="select-all" @click="toggleSelectAll">
                    <uni-icons :type="isAllSelected ? 'checkbox-filled' : 'circle'" size="24"
                        :color="isAllSelected ? THEME.text1 : THEME.text4" />
                    <text class="select-all-text">全选</text>
                </view>
                <view class="total-info" v-if="!isManageMode">
                    <view class="total-main">
                        <text class="total-label">合计：</text>
                        <view class="total-points">
                            <uni-icons fontFamily="CustomFont" size="24" :color="THEME.primary">{{ '\ue70c' }}</uni-icons>
                            <text class="total-points-value">{{ totalPoints }}</text>
                        </view>
                    </view>
                    <view class="total-reference" v-if="totalCash > 0">
                        <text class="reference-label">参考价：</text>
                        <text class="total-cash-value">¥{{ (totalCash / 100).toFixed(2) }}</text>
                    </view>
                </view>
            </view>
            <view class="footer-right">
                <button class="checkout-btn" :class="{ disabled: selectedCount === 0 || hasInvalidGoods }"
                    @click="handleCheckout">
                    {{ isManageMode ? `删除(${selectedCount})` : `结算(${selectedCount})` }}
                </button>
            </view>
        </view>

        <!-- 确认删除弹窗 -->
        <view class="confirm-dialog-overlay" v-if="showDeleteDialog" @click="hideDeleteDialog">
            <view class="confirm-dialog" @click.stop>
                <view class="dialog-header">
                    <text class="dialog-title">确认删除</text>
                    <text class="dialog-subtitle">确定要删除选中的商品吗？</text>
                </view>
                <view class="dialog-actions">
                    <button class="cancel-btn" @click="hideDeleteDialog">取消</button>
                    <button class="confirm-btn" @click="confirmDelete">确定</button>
                </view>
            </view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, computed, onMounted } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { router, useCool } from '/@/cool';
import { useUserStore } from '/@/cool/store/user';
import { useUi } from '/@/uni_modules/cool-ui';
import { useBrandStore } from '/@/cool/store/brand';
import { THEME } from '/@/styles/theme';

const themeStore = useThemeStore();

const { service } = useCool();
const user = useUserStore();
const brand = useBrandStore();
const ui = useUi();

// 购物车列表
const cartList = ref<any[]>([]);
const isManageMode = ref(false);
const showDeleteDialog = ref(false);

// 切换管理模式
function toggleManageMode() {
    isManageMode.value = !isManageMode.value;
}

// 切换单项选中状态
function toggleItemSelect(item: any) {
    item.isSelected = !item.isSelected;
}

// 全选/取消全选
const isAllSelected = computed(() => {
    return cartList.value.length > 0 && cartList.value.every(item => item.isSelected);
});

function toggleSelectAll() {
    const newSelectState = !isAllSelected.value;
    cartList.value.forEach(item => {
        item.isSelected = newSelectState;
    });
}

// 已选商品数量
const selectedCount = computed(() => {
    return cartList.value.filter(item => item.isSelected).length;
});

// 是否有无效商品（库存不足或已下架）——未启用库存管理的商品不判断库存
const hasInvalidGoods = computed(() => {
    return cartList.value.some(item => item.isSelected && (
        (item.stockEnabled && (item.stock <= 0 || item.quantity > item.stock)) ||
        item.goodsStatus === 0
    ));
});

// 计算总积分（主要计算逻辑）
const totalPoints = computed(() => {
    return cartList.value
        .filter(item => item.isSelected)
        .reduce((sum, item) => sum + (item.costPoints || 0) * item.quantity, 0);
});

// 计算总现金（仅作为参考对比）
const totalCash = computed(() => {
    return cartList.value
        .filter(item => item.isSelected)
        .reduce((sum, item) => sum + (item.price || 0) * item.quantity, 0);
});

// 格式化规格信息
function formatSpecs(specs: any) {
    if (!specs) return '';
    if (typeof specs === 'string') return specs;
    if (typeof specs === 'object') {
        return Object.values(specs).join(' / ');
    }
    return '';
}

// 减少数量
async function decreaseQuantity(item: any) {
    if (item.quantity <= 1) return;
    item.quantity--;
    await updateCartItem(item);
}

// 增加数量
async function increaseQuantity(item: any) {
    // 仅启用库存管理时才校验库存，否则视为无限库存
    if (item.stockEnabled && item.quantity >= item.stock) {
        uni.showToast({
            title: '库存仅剩 ' + item.stock + ' 件',
            icon: 'none'
        });
        return;
    }
    item.quantity++;
    await updateCartItem(item);
}

// 更新购物车项
async function updateCartItem(item: any) {
    try {
        await service.goods.shoppingCart.updateCartItem(item);
    } catch (error) {
        console.error('更新购物车失败:', error);
        uni.showToast({
            title: '更新失败',
            icon: 'none'
        });
    }
}

// 加载购物车数据
async function loadCartList() {
    try {
        ui.showLoading();

        const currentBrandId = brand.currentBrandId;
        if (currentBrandId) {
            // 按当前品牌过滤
            const res = await service.goods.shoppingCart.getCartListByBrand({
                brandId: currentBrandId,
            });
            cartList.value = res || [];
        } else {
            // 没有品牌筛选时取全部（兼容旧逻辑）
            const res = await service.goods.shoppingCart.list({
                userId: user.info?.id
            });
            cartList.value = res || [];
        }
    } catch (error) {
        console.error('加载购物车失败:', error);
        uni.showToast({
            title: '加载失败',
            icon: 'none'
        });
    } finally {
        ui.hideLoading();
    }
}

// 处理结算或删除
function handleCheckout() {
    if (selectedCount.value === 0) return;

    if (isManageMode.value) {
        // 管理模式下删除
        showDeleteDialog.value = true;
    } else {
        // 正常模式下结算
        if (hasInvalidGoods.value) {
            // 找到具体原因的提示
            const invalidItems = cartList.value.filter(item => item.isSelected && (
                (item.stockEnabled && (item.stock <= 0 || item.quantity > item.stock)) ||
                item.goodsStatus === 0
            ));
            const overstock = invalidItems.find(item => item.stockEnabled && item.quantity > item.stock);
            if (overstock) {
                uni.showToast({
                    title: '「' + overstock.goodsName + '」库存仅剩 ' + overstock.stock + ' 件，请调整数量',
                    icon: 'none'
                });
            } else {
                uni.showToast({
                    title: '存在无效商品，请移除后再结算',
                    icon: 'none'
                });
            }
            return;
        }
        goCheckout();
    }
}

// 显示删除确认弹窗
function hideDeleteDialog() {
    showDeleteDialog.value = false;
}

// 确认删除
async function confirmDelete() {
    try {
        ui.showLoading();
        const selectedIds = cartList.value
            .filter(item => item.isSelected)
            .map(item => item.id);

        await service.goods.shoppingCart.deleteCartItems({
            ids: selectedIds
        });

        uni.showToast({
            title: '删除成功',
            icon: 'success'
        });

        hideDeleteDialog();
        await loadCartList();
    } catch (error) {
        console.error('删除失败:', error);
        uni.showToast({
            title: '删除失败',
            icon: 'none'
        });
    } finally {
        ui.hideLoading();
    }
}

// 去结算
function goCheckout() {
    const selectedItems = cartList.value.filter(item => item.isSelected);
    if (selectedItems.length === 0) return;

    // 将选中的商品信息传递到订单确认页，带上品牌ID
    const goodsInfo = selectedItems.map(item => ({
        id: item.goodsId,
        name: item.goodsName,
        count: item.quantity,
        price: item.price,
        points: item.costPoints,
        costPoints: item.costPoints,
        payType: item.payType,
        pic: item.goodsPic,
        brandId: item.brandId  // 传递品牌ID，用于按品牌校验积分
    }));

    uni.navigateTo({
        url: '/pages/goods/confirmOrder?from=cart&goodsInfo=' + encodeURIComponent(JSON.stringify(goodsInfo))
    });
}

// 跳转到商品详情
function goGoodsDetail(goodsId: number) {
    uni.navigateTo({
        url: `/pages/goods/detail?id=${goodsId}`
    });
}

// 返回上一页
function goBack() {
    uni.navigateBack();
}

// 去逛逛
function goShopping() {
    router.push('/pages/index/index');
}

// 删除单个商品
async function deleteSingleItem(item: any) {
    try {
        const result = await new Promise((resolve) => {
            uni.showModal({
                title: '确认删除',
                content: '确定要删除该商品吗？',
                success: (res) => {
                    resolve(res.confirm);
                }
            });
        });

        if (!result) return;

        ui.showLoading();
        await service.goods.shoppingCart.deleteCartItems({
            ids: [item.id]
        });

        uni.showToast({
            title: '删除成功',
            icon: 'success'
        });

        await loadCartList();
    } catch (error) {
        console.error('删除失败:', error);
        uni.showToast({
            title: '删除失败',
            icon: 'none'
        });
    } finally {
        ui.hideLoading();
    }
}

onShow(async () => {
    await user.get();
    await loadCartList();
});

onLoad(() => {
    // 页面加载时的初始化
});
</script>

<style lang="scss" scoped>
.shopping-cart-page {
    min-height: 100vh;
    background: $app-bg-page;
    padding-bottom: 180rpx;
}

// 原 .header 自绘顶栏样式块已删除：模板中无对应节点（死样式），本页使用原生导航栏。

.cart-content {
    padding: 20rpx 0;
}

.cart-item {
    display: flex;
    align-items: flex-start;
    background: $app-bg-card;
    padding: 20rpx $app-page-padding;
    margin-bottom: 20rpx;

    .cart-item-check {
        padding: $app-space-xs;
        margin-right: $app-space-sm;
    }

    .cart-item-img {
        width: 120rpx;
        height: 120rpx;
        border-radius: $app-radius-sm;
        margin-right: $app-space-sm;
        flex-shrink: 0;
    }

    .cart-item-info {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 120rpx;

        .cart-item-header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            margin-bottom: 12rpx;
        }

        .cart-item-title {
            flex: 1;
            font-size: $app-font-title;
            font-weight: 600;
            color: $app-text-1;
            line-height: 1.4;
            letter-spacing: 0.5rpx;
            overflow: hidden;
            text-overflow: ellipsis;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
        }

        .delete-btn {
            padding: 4rpx;
            margin-left: 12rpx;
            flex-shrink: 0;
        }

        .cart-item-bottom {
            display: flex;
            align-items: flex-end;
            justify-content: space-between;

            .cart-item-price {
                display: flex;
                flex-direction: column;
                gap: 6rpx;

                .points-row {
                    display: flex;
                    align-items: center;
                    gap: 6rpx;

                    // 商品积分数字：积分语义色 + 数字字族
                    .points-value {
                        font-size: $app-font-title-lg;
                        font-family: $app-font-number;
                        font-weight: bold;
                        color: $app-color-points;
                        line-height: 1;
                        letter-spacing: 0.5rpx;
                    }
                }

                .price-reference {
                    display: flex;
                    align-items: center;

                    .cash-value {
                        font-size: $app-font-caption;
                        font-family: $app-font-number;
                        color: $app-text-3;
                        text-decoration: line-through;
                    }
                }
            }

            .cart-item-stepper {
                display: flex;
                align-items: center;
                gap: 20rpx;

                .stepper-btn {
                    width: 48rpx;
                    height: 48rpx;
                    border: 1rpx solid $app-border-color;
                    border-radius: $app-radius-sm;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: $app-bg-card;

                    &.disabled {
                        opacity: 0.4;
                    }
                }

                // 商品数量角标：caption 档 + 数字字族
                .stepper-value {
                    font-size: $app-font-caption;
                    font-family: $app-font-number;
                    color: $app-text-1;
                    min-width: 48rpx;
                    text-align: center;
                }
            }
        }

        .stock-warning {
            margin-top: $app-space-xs;

            .warning-text {
                font-size: $app-font-caption;
                color: $app-color-error;
            }
        }
    }
}

.empty-cart {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 200rpx 0;

    .empty-icon {
        margin-bottom: $app-space-lg;
    }

    .empty-text {
        font-size: $app-font-body;
        color: $app-text-3;
        margin-bottom: $app-space-xl;
    }

    .go-shopping-btn {
        background: $app-gradient-primary;
        color: $app-text-inverse;
        border-radius: $app-radius-pill;
        padding: 24rpx 68rpx;
        font-size: $app-font-body-lg;
        font-weight: bold;
        letter-spacing: 2rpx;
        box-shadow: $app-shadow-primary;
    }
}

.cart-footer {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: $app-bg-card;
    padding: $app-space-md $app-page-padding;
    // 底部固定容器补安全区
    padding-bottom: calc(#{$app-space-md} + env(safe-area-inset-bottom));
    box-shadow: $app-shadow-md;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 100;

    .footer-left {
        display: flex;
        align-items: center;
        gap: $app-space-lg;
        flex: 1;

        .select-all {
            display: flex;
            align-items: center;
            gap: 12rpx;

            .select-all-text {
                font-size: $app-font-body-lg;
                color: $app-text-1;
            }
        }

        .total-info {
            display: flex;
            flex-direction: column;
            gap: 4rpx;

            .total-main {
                display: flex;
                align-items: center;

                .total-label {
                    font-size: $app-font-body-lg;
                    color: $app-text-1;
                    margin-right: $app-space-xs;
                }

                .total-points {
                    display: flex;
                    align-items: center;
                    gap: 6rpx;

                    // 合计积分数字：本页焦点数字
                    .total-points-value {
                        font-size: $app-font-title-lg;
                        font-family: $app-font-number;
                        font-weight: bold;
                        color: $app-color-points;
                        line-height: 1;
                        letter-spacing: 1rpx;
                    }
                }
            }

            .total-reference {
                display: flex;
                align-items: center;

                .reference-label {
                    font-size: $app-font-caption;
                    color: $app-text-3;
                    margin-right: 6rpx;
                }

                .total-cash-value {
                    font-size: $app-font-caption;
                    font-family: $app-font-number;
                    color: $app-text-3;
                    text-decoration: line-through;
                }
            }
        }
    }

    .footer-right {
        .checkout-btn {
            // 结算主 CTA：保留底栏小胶囊高度（约 88rpx 视觉等效），统一渐变+胶囊+主投影
            background: $app-gradient-primary;
            color: $app-text-inverse;
            border-radius: $app-radius-pill;
            padding: 24rpx 52rpx;
            font-size: $app-font-body-lg;
            font-weight: bold;
            letter-spacing: 2rpx;
            box-shadow: $app-shadow-primary;

            &.disabled {
                background: $app-border-color;
                color: $app-text-3;
                box-shadow: none;
            }
        }
    }
}

.confirm-dialog-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: $app-bg-mask;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
}

.confirm-dialog {
    width: 560rpx;
    background: $app-bg-card;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-md;
    padding: $app-space-xl 40rpx;
    display: flex;
    flex-direction: column;

    .dialog-header {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 40rpx;

        .dialog-title {
            font-size: $app-font-title;
            font-weight: bold;
            color: $app-text-1;
            margin-bottom: $app-space-sm;
        }

        .dialog-subtitle {
            font-size: $app-font-body-lg;
            color: $app-text-2;
            text-align: center;
        }
    }

    .dialog-actions {
        display: flex;
        gap: $app-space-md;

        .cancel-btn,
        .confirm-btn {
            flex: 1;
            height: $app-btn-height;
            border-radius: $app-radius-pill;
            font-size: $app-font-body-lg;
            font-weight: bold;
        }

        .cancel-btn {
            background: $app-bg-fill;
            color: $app-text-2;
        }

        .confirm-btn {
            background: $app-gradient-primary;
            color: $app-text-inverse;
            box-shadow: $app-shadow-primary;
        }
    }
}
</style>
