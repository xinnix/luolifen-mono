<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="coupon-page">


        <!-- 标签切换 -->
        <view class="tabs-container">
            <view class="tabs">
                <view v-for="(tab, index) in tabs" :key="index" class="tab-item"
                    :class="{ active: currentTab === index }" @click="switchTab(index)">
                    {{ tab.name }}
                </view>
            </view>
        </view>

        <!-- 卡券列表 -->
        <view class="coupon-list">
            <view v-for="(coupon, index) in filteredCoupons" :key="index" class="coupon-item" :class="{
                expired: coupon.status === 'expired',
                used: coupon.status === 'used'
            }">
                <view class="coupon-content">
                    <!-- 左侧内容 -->
                    <view class="coupon-left">
                        <view class="coupon-title">{{ coupon.title }}</view>
                        <view class="coupon-validity">
                            有效期至 {{ coupon.validUntil }} 到期
                        </view>
                        <view class="coupon-desc">{{ coupon.description }}</view>
                        <view class="coupon-location">
                            <uni-icons type="location" size="12" :color="THEME.text3"></uni-icons>
                            <text>{{ coupon.location }}</text>
                        </view>
                    </view>

                    <!-- 右侧按钮 -->
                    <view class="coupon-right">
                        <view class="coupon-btn" :class="{
                            disabled: coupon.status !== 'available',
                            expired: coupon.status === 'expired',
                            used: coupon.status === 'used'
                        }" @click="viewCouponCode(coupon)">
                            {{ getCouponButtonText(coupon.status) }}
                        </view>
                    </view>
                </view>

                <!-- 状态标签 -->
                <view v-if="coupon.status !== 'available'" class="status-tag">
                    {{ getStatusText(coupon.status) }}
                </view>
            </view>

            <!-- 空状态 -->
            <view v-if="filteredCoupons.length === 0" class="empty-state">
                <image src="/static/images/empty-coupon.png" class="empty-image"></image>
                <text class="empty-text">暂无{{ tabs[currentTab].name }}卡券</text>
            </view>
        </view>

        <!-- 券码弹窗（遮罩用 modal-background 对齐 $app-bg-mask 值） -->
        <cl-popup ref="codePopup" type="center" background-color="#fff" modal-background="rgba(0, 0, 0, 0.5)">
            <view class="code-popup">
                <view class="popup-header">
                    <view class="popup-title">{{ selectedCoupon?.title }}</view>
                    <view class="popup-close" @click="closeCodePopup">
                        <uni-icons type="close" size="20" :color="THEME.text3"></uni-icons>
                    </view>
                </view>
                <view class="popup-content">
                    <view class="qr-code">
                        <canvas canvas-id="qrCanvas" class="qr-canvas"></canvas>
                    </view>
                    <view class="code-number">券码：{{ selectedCoupon?.code }}</view>
                    <view class="code-tip">请向工作人员出示此券码</view>
                </view>
                <view class="popup-footer">
                    <button class="popup-btn" @click="closeCodePopup">关闭</button>
                </view>
            </view>
        </cl-popup>

        <!-- 菜单弹窗（遮罩用 modal-background 对齐 $app-bg-mask 值） -->
        <cl-popup ref="menuPopup" type="top" modal-background="rgba(0, 0, 0, 0.5)">
            <view class="menu-popup">
                <view class="menu-item" @click="handleMenuAction('help')">
                    <text>使用帮助</text>
                </view>
                <view class="menu-item" @click="handleMenuAction('contact')">
                    <text>联系客服</text>
                </view>
            </view>
        </cl-popup>
    </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, computed, onMounted } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { service } from '/@/cool'
import { THEME } from '/@/styles/theme'

const themeStore = useThemeStore();

// 卡券类型定义
interface CouponItem {
    id: number
    title: string
    validUntil: string
    description: string
    location: string
    status: 'available' | 'expired' | 'used'
    code: string
}

// 标签类型定义
interface TabItem {
    name: string
    value: string
}

// 响应式数据
const currentTab = ref(0)
const selectedCoupon = ref<CouponItem | null>(null)
const coupons = ref<Eps.UserCouponEntity[]>([])

// 标签配置
const tabs: TabItem[] = [
    { name: '全部', value: 'all' },
    { name: '已过期', value: 'expired' },
    { name: '已使用', value: 'used' }
]

// 模拟卡券数据
const mockCoupons: CouponItem[] = [
    {
        id: 1,
        title: '面部护理',
        validUntil: '2025-05-08 23:59',
        description: '建议到店前提前预约电话号',
        location: '仅限西安大雁塔店',
        status: 'available',
        code: 'FC20240101001'
    },
    {
        id: 2,
        title: '面部护理',
        validUntil: '2025-05-08 23:59',
        description: '建议到店前提前预约电话号',
        location: '仅限西安大雁塔店',
        status: 'available',
        code: 'FC20240101002'
    },
    {
        id: 3,
        title: '面部护理',
        validUntil: '2025-05-08 23:59',
        description: '建议到店前提前预约电话号',
        location: '仅限西安大雁塔店',
        status: 'available',
        code: 'FC20240101003'
    },
    {
        id: 4,
        title: '面部护理',
        validUntil: '2024-12-08 23:59',
        description: '建议到店前提前预约电话号',
        location: '仅限西安大雁塔店',
        status: 'expired',
        code: 'FC20231201001'
    },
    {
        id: 5,
        title: '身体护理',
        validUntil: '2024-11-08 23:59',
        description: '建议到店前提前预约电话号',
        location: '仅限西安大雁塔店',
        status: 'used',
        code: 'BC20231101001'
    }
]

// 计算过滤后的卡券
const filteredCoupons = computed(() => {
    if (currentTab.value === 0) {
        return coupons.value
    } else if (currentTab.value === 1) {
        return coupons.value.filter(item => item.status === 'expired')
    } else if (currentTab.value === 2) {
        return coupons.value.filter(item => item.status === 'used')
    }
    return []
})

// 弹窗引用
const codePopup = ref()
const menuPopup = ref()

// 页面生命周期
onLoad((options) => {
    console.log('卡券页面加载')
})

onShow(() => {
    loadCoupons()
})

onMounted(() => {
    // 设置导航栏
    uni.setNavigationBarTitle({
        title: '卡券'
    })
})

// 方法
const loadCoupons = async () => {
    try {
        // 这里应该调用API获取卡券数据
        // const res = await service.request({
        //   url: '/api/coupon/list',
        //   method: 'GET'
        // })
        // coupons.value = res.data

        // 暂时使用模拟数据
        coupons.value = await service.user.coupon.list()
    } catch (error) {
        console.error('加载卡券失败:', error)
        uni.showToast({
            title: '加载失败',
            icon: 'none'
        })
    }
}

const switchTab = (index: number) => {
    currentTab.value = index
}

const viewCouponCode = (coupon: CouponItem) => {
    if (coupon.status !== 'available') {
        return
    }

    selectedCoupon.value = coupon
    // 生成二维码
    generateQRCode(coupon.code)
    // 显示弹窗
    codePopup.value?.open()
}

const generateQRCode = (code: string) => {
    // 这里应该使用二维码生成库生成二维码
    // 暂时跳过二维码生成逻辑
    console.log('生成二维码:', code)
}

const closeCodePopup = () => {
    codePopup.value?.close()
    selectedCoupon.value = null
}

const showMenu = () => {
    menuPopup.value?.open()
}

const handleMenuAction = (action: string) => {
    menuPopup.value?.close()

    if (action === 'help') {
        uni.showToast({
            title: '使用帮助',
            icon: 'none'
        })
    } else if (action === 'contact') {
        uni.showToast({
            title: '联系客服',
            icon: 'none'
        })
    }
}

const goBack = () => {
    uni.navigateBack()
}

const getCouponButtonText = (status: string) => {
    switch (status) {
        case 'available':
            return '查看券码'
        case 'expired':
            return '已过期'
        case 'used':
            return '已使用'
        default:
            return '查看券码'
    }
}

const getStatusText = (status: string) => {
    switch (status) {
        case 'expired':
            return '已过期'
        case 'used':
            return '已使用'
        default:
            return ''
    }
}
</script>

<style lang="scss" scoped>
.coupon-page {
    min-height: 100vh;
    background-color: $app-bg-page;
}

// 原页内自绘 88rpx 固定导航栏（.custom-navbar）已删除：
// 模板中并无对应节点（死样式），且本页原生导航已有"卡券"标题，保留会重复。

.tabs-container {
    left: 0;
    right: 0;
    background-color: $app-bg-card;
    border-bottom: 1rpx solid $app-border-color;
    z-index: 999;

    .tabs {
        display: flex;
        padding: 0 $app-page-padding;

        .tab-item {
            flex: 1;
            text-align: center;
            padding: 28rpx 0;
            font-size: $app-font-body;
            color: $app-text-2;
            position: relative;

            &.active {
                color: $app-text-1;
                font-weight: 600;

                &::after {
                    content: '';
                    position: absolute;
                    bottom: 0;
                    left: 50%;
                    transform: translateX(-50%);
                    width: 40rpx;
                    height: 4rpx;
                    // 券面金语义：下划线对齐券色 token
                    background-color: $app-color-warning;
                    border-radius: 2rpx;
                }
            }
        }
    }
}

.coupon-list {
    // 原为固定导航+固定 tab 预留的 176rpx 偏移，二者均已不存在，归零
    margin-top: 0;
    padding: $app-page-padding;

    .coupon-item {
        background-color: $app-bg-card;
        border-radius: $app-radius-md;
        box-shadow: $app-shadow-sm;
        margin-bottom: $app-space-md;
        overflow: hidden;
        position: relative;

        &.expired {
            opacity: 0.6;
        }

        &.used {
            opacity: 0.6;
        }

        .coupon-content {
            display: flex;
            padding: $app-card-padding;

            .coupon-left {
                flex: 1;
                margin-right: $app-space-md;

                .coupon-title {
                    font-size: $app-font-title;
                    font-weight: 600;
                    color: $app-text-1;
                    margin-bottom: $app-space-sm;
                }

                .coupon-validity {
                    font-size: $app-font-caption;
                    color: $app-text-3;
                    margin-bottom: 12rpx;
                }

                .coupon-desc {
                    font-size: $app-font-caption;
                    color: $app-text-3;
                    margin-bottom: $app-space-sm;
                }

                .coupon-location {
                    display: flex;
                    align-items: center;
                    font-size: $app-font-caption;
                    color: $app-text-3;

                    text {
                        margin-left: $app-space-xs;
                    }
                }
            }

            .coupon-right {
                display: flex;
                align-items: center;

                .coupon-btn {
                    padding: 16rpx $app-space-lg;
                    background: $app-gradient-primary;
                    color: $app-text-inverse;
                    font-size: $app-font-body;
                    border-radius: $app-radius-pill;

                    &.disabled,
                    &.expired,
                    &.used {
                        background: $app-bg-fill;
                        color: $app-text-3;
                    }
                }
            }
        }

        .status-tag {
            position: absolute;
            top: $app-space-sm;
            right: $app-space-sm;
            padding: 4rpx 12rpx;
            background-color: $app-bg-fill;
            color: $app-text-3;
            font-size: $app-font-caption;
            border-radius: $app-radius-sm;
        }
    }
}

.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 120rpx $app-page-padding;

    .empty-image {
        width: 200rpx;
        height: 200rpx;
        margin-bottom: $app-space-lg;
        opacity: 0.3;
    }

    .empty-text {
        font-size: $app-font-body;
        color: $app-text-3;
    }
}

.code-popup {
    width: 600rpx;
    background-color: $app-bg-card;
    border-radius: $app-radius-md;
    overflow: hidden;

    .popup-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: $app-page-padding;
        border-bottom: 1rpx solid $app-border-color;

        .popup-title {
            font-size: $app-font-title;
            font-weight: 600;
            color: $app-text-1;
        }

        .popup-close {
            width: 48rpx;
            height: 48rpx;
            display: flex;
            align-items: center;
            justify-content: center;
        }
    }

    .popup-content {
        padding: $app-space-xl $app-page-padding;
        text-align: center;

        .qr-code {
            margin-bottom: $app-space-lg;

            .qr-canvas {
                width: 300rpx;
                height: 300rpx;
                border: 1rpx solid $app-border-color;
                border-radius: $app-radius-sm;
            }
        }

        // 券码大字：本页焦点数字
        .code-number {
            font-size: $app-font-display;
            font-family: $app-font-number;
            color: $app-text-1;
            margin-bottom: $app-space-sm;
        }

        .code-tip {
            font-size: $app-font-caption;
            color: $app-text-3;
        }
    }

    .popup-footer {
        padding: 0 $app-page-padding $app-page-padding;

        .popup-btn {
            width: 100%;
            height: $app-btn-height;
            background: $app-gradient-primary;
            color: $app-text-inverse;
            border: none;
            border-radius: $app-radius-pill;
            font-size: $app-font-body-lg;
            font-weight: bold;
            box-shadow: $app-shadow-primary;
        }
    }
}

.menu-popup {
    background-color: $app-bg-card;
    border-bottom-left-radius: $app-radius-md;
    border-bottom-right-radius: $app-radius-md;

    .menu-item {
        padding: $app-page-padding;
        border-bottom: 1rpx solid $app-border-color;
        font-size: $app-font-body-lg;
        color: $app-text-1;
        text-align: center;

        &:last-child {
            border-bottom: none;
        }
    }
}
</style>
