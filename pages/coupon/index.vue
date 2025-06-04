<template>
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
                            <uni-icons type="location" size="12" color="#999"></uni-icons>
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

        <!-- 券码弹窗 -->
        <cl-popup ref="codePopup" type="center" background-color="#fff">
            <view class="code-popup">
                <view class="popup-header">
                    <view class="popup-title">{{ selectedCoupon?.title }}</view>
                    <view class="popup-close" @click="closeCodePopup">
                        <uni-icons type="close" size="20" color="#999"></uni-icons>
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

        <!-- 菜单弹窗 -->
        <cl-popup ref="menuPopup" type="top">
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
import { ref, computed, onMounted } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { service } from '/@/cool'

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
    background-color: #f5f5f5;
}

.custom-navbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 88rpx;
    background-color: #fff;
    border-bottom: 1rpx solid #eee;
    z-index: 1000;

    .navbar-content {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 100%;
        padding: 0 32rpx;
        padding-top: 44rpx;
    }

    .nav-left,
    .nav-right {
        width: 60rpx;
        height: 60rpx;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .nav-title {
        font-size: 36rpx;
        font-weight: 600;
        color: #333;
    }
}

.tabs-container {
    // position: fixed;
    // top: 88rpx;
    left: 0;
    right: 0;
    background-color: #fff;
    border-bottom: 1rpx solid #eee;
    z-index: 999;

    .tabs {
        display: flex;
        padding: 0 32rpx;

        .tab-item {
            flex: 1;
            text-align: center;
            padding: 28rpx 0;
            font-size: 28rpx;
            color: #666;
            position: relative;

            &.active {
                color: #333;
                font-weight: 600;

                &::after {
                    content: '';
                    position: absolute;
                    bottom: 0;
                    left: 50%;
                    transform: translateX(-50%);
                    width: 40rpx;
                    height: 4rpx;
                    background-color: #e6b76a;
                    border-radius: 2rpx;
                }
            }
        }
    }
}

.coupon-list {
    margin-top: 176rpx;
    padding: 32rpx;

    .coupon-item {
        background-color: #fff;
        border-radius: 16rpx;
        margin-bottom: 24rpx;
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
            padding: 32rpx;

            .coupon-left {
                flex: 1;
                margin-right: 24rpx;

                .coupon-title {
                    font-size: 32rpx;
                    font-weight: 600;
                    color: #333;
                    margin-bottom: 16rpx;
                }

                .coupon-validity {
                    font-size: 24rpx;
                    color: #999;
                    margin-bottom: 12rpx;
                }

                .coupon-desc {
                    font-size: 24rpx;
                    color: #666;
                    margin-bottom: 16rpx;
                }

                .coupon-location {
                    display: flex;
                    align-items: center;
                    font-size: 24rpx;
                    color: #999;

                    text {
                        margin-left: 8rpx;
                    }
                }
            }

            .coupon-right {
                display: flex;
                align-items: center;

                .coupon-btn {
                    padding: 16rpx 32rpx;
                    background-color: #333;
                    color: #fff;
                    font-size: 24rpx;
                    border-radius: 8rpx;

                    &.disabled {
                        background-color: #ccc;
                        color: #999;
                    }

                    &.expired {
                        background-color: #f5f5f5;
                        color: #999;
                    }

                    &.used {
                        background-color: #f5f5f5;
                        color: #999;
                    }
                }
            }
        }

        .status-tag {
            position: absolute;
            top: 16rpx;
            right: 16rpx;
            padding: 4rpx 12rpx;
            background-color: rgba(0, 0, 0, 0.1);
            color: #999;
            font-size: 20rpx;
            border-radius: 8rpx;
        }
    }
}

.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 120rpx 32rpx;

    .empty-image {
        width: 200rpx;
        height: 200rpx;
        margin-bottom: 32rpx;
        opacity: 0.3;
    }

    .empty-text {
        font-size: 28rpx;
        color: #999;
    }
}

.code-popup {
    width: 600rpx;
    background-color: #fff;
    border-radius: 16rpx;
    overflow: hidden;

    .popup-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 32rpx;
        border-bottom: 1rpx solid #eee;

        .popup-title {
            font-size: 32rpx;
            font-weight: 600;
            color: #333;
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
        padding: 48rpx 32rpx;
        text-align: center;

        .qr-code {
            margin-bottom: 32rpx;

            .qr-canvas {
                width: 300rpx;
                height: 300rpx;
                border: 1rpx solid #eee;
                border-radius: 8rpx;
            }
        }

        .code-number {
            font-size: 28rpx;
            color: #333;
            margin-bottom: 16rpx;
        }

        .code-tip {
            font-size: 24rpx;
            color: #999;
        }
    }

    .popup-footer {
        padding: 0 32rpx 32rpx;

        .popup-btn {
            width: 100%;
            height: 88rpx;
            background-color: #333;
            color: #fff;
            border: none;
            border-radius: 8rpx;
            font-size: 28rpx;
        }
    }
}

.menu-popup {
    background-color: #fff;
    border-bottom-left-radius: 16rpx;
    border-bottom-right-radius: 16rpx;

    .menu-item {
        padding: 32rpx;
        border-bottom: 1rpx solid #eee;
        font-size: 28rpx;
        color: #333;
        text-align: center;

        &:last-child {
            border-bottom: none;
        }
    }
}
</style>
