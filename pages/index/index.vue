<template>
    <view class="gift-page">
        <!-- 顶部栏 -->
        <!-- <view class="header">
            <uni-icons type="back" size="24" @click="goBack" />
            <text class="title">积分商城</text>
            <view class="header-right">
                <uni-icons type="more-filled" size="22" />
                <uni-icons type="scan" size="22" />
            </view>
        </view> -->

        <!-- 积分卡片 -->
        <view class="score-card">
            <view class="score-info">
                <text class="score-label">我的积分</text>
                <text class="score-value">{{ userAccount.currentPoints }}</text>
            </view>
            <view class="score-links">
                <text @click="goDetail">积分明细</text>
                <text>|</text>
                <text @click="goExchange">兑换记录</text>
                <text>|</text>
                <text @click="goRule">积分规则</text>
            </view>
            <image class="score-bg" src="/static/score-bg.png" mode="aspectFill" />
        </view>

        <!-- 心愿单 -->
        <view class="wish-card">
            <view class="wish-content" v-if="!wishInfo.joined">
                <view>
                    <text class="wish-title">心愿单</text>
                    <text class="wish-desc">非凡挚友，共启新生</text>
                </view>
                <button class="wish-btn" @click="goWish">即刻参与&gt;</button>
            </view>

            <!-- 已参与状态 -->
            <view class="wish-content active" v-else>
                <view class="wish-left">
                    <view>
                        <text class="wish-title">心愿单</text>
                        <text class="wish-desc">{{ wishInfo.title }}</text>
                    </view>
                    <view class="wish-progress">
                        <text>已邀请 {{ wishInfo.invitedCount }}/3 名好友</text>
                        <progress :percent="(wishInfo.invitedCount / 3) * 100" stroke-width="4" activeColor="#E6B76A"
                            backgroundColor="#F5F5F5" />
                    </view>
                </view>
                <view class="wish-right">
                    <image class="wish-product" :src="wishInfo.productImage" mode="aspectFill" />
                    <text class="wish-value">¥{{ wishInfo.value }}</text>
                </view>
            </view>
            <image class="wish-bg" src="/static/wish-bg.png" mode="aspectFill" />
        </view>

        <!-- 筛选栏 -->
        <view class="filter-bar">
            <view class="filter-item filter-item-score" @click="toggleScoreSort">
                <text :class="{ active: sortType === 'score' }">积分</text>
                <view class="score-sort-icons">
                    <cl-icon name="caret-top" :size="32" :color="'#E6B76A'" v-if="sortOrder === 'ASC'" />
                    <cl-icon name="caret-bottom" :size="32" :color="'#E6B76A'" v-if="sortOrder === 'DESC'" />
                </view>
            </view>
        </view>

        <!-- 商品列表 -->
        <view class="goods-list">
            <view class="goods-item" v-for="(item, idx) in list" :key="item.id" @click="goGoodsDetail(item)">
                <image :src="item.squarePic" class="goods-img" mode="aspectFill" />
                <view class="goods-title">{{ item.name }}</view>
                <view class="goods-old-price">CNY{{ item.price }}</view>
                <view class="goods-bottom">
                    <view class="goods-score">
                        <uni-icons type="star-filled" size="16" color="#E6B76A" />
                        <text>{{ item.costPoints }}</text>
                    </view>
                </view>
            </view>
        </view>

        <cl-dialog v-model="showMsgDialog" title="消息通知" :close-on-click-modal="false" :showCloseBtn="false" width="80%">
            <view style="min-height: 80rpx; text-align: center; padding: 32rpx 0;">
                {{ currentMsgContent }}
            </view>
            <template #footer>
                <button class="msg-dialog-btn" @click="onMsgDialogConfirm">确定</button>
            </template>
        </cl-dialog>
    </view>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { router, useCool, usePager } from '/@/cool';
import { onReady, onShow } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import ClDialog from '@/uni_modules/cool-ui/components/cl-dialog/cl-dialog.vue';

const score = ref(404);

const sortType = ref('costPoints');
const showScoreSort = ref(false);
const showCategory = ref(false);
const sortOrder = ref<'ASC' | 'DESC'>('DESC');
const { service } = useCool();
const { onRefresh, list } = usePager();
const user = useUserStore();

function refresh(params?: any) {
    const { data, next } = onRefresh(params);
    next(service.goods.goods.page(data));
}

//拿到 msg。用弹窗连续展现 未读 msg 的消息
const msg = ref<any[]>([]);
const showMsgDialog = ref(false);
const currentMsgIndex = ref(0);
const currentMsgContent = ref('');

function showNextMsg() {

    if (msg.value && msg.value.length > 0 && currentMsgIndex.value < msg.value.length) {
        console.log('showNextMsg', msg.value, currentMsgIndex.value);
        const m = msg.value[currentMsgIndex.value];
        currentMsgContent.value = m.description || m.title || '新消息';
        console.log('currentMsgContent', currentMsgContent.value);
        showMsgDialog.value = true;
    } else {
        showMsgDialog.value = false;
    }
}

async function onMsgDialogConfirm() {
    showMsgDialog.value = false;
    await service.msg.msg.update({
        id: msg.value[currentMsgIndex.value].id,
        status: 1,
    })
    currentMsgIndex.value++;
    console.log('onMsgDialogConfirm', currentMsgIndex.value, msg.value.length);
    if (currentMsgIndex.value < msg.value.length) {
        showNextMsg();
    } else {
        showMsgDialog.value = false;
    }
}

onShow(async () => {
    const res = await service.msg.msg.list({
        status: 0,
        userId: user.info?.id,
        appId: uni.getAccountInfoSync().miniProgram.appId,
    })
    msg.value = res || [];
    currentMsgIndex.value = 0;
    if (msg.value && msg.value.length > 0) {
        showNextMsg();
    }

    const appId = uni.getAccountInfoSync().miniProgram.appId;

    userAccount.value = await service.user.account.getAccountInfoByUserId({
        userId: user.info?.id,
        appId
    })
    refresh();
})

defineExpose({
    refresh,
});
const userAccount = ref<{ currentPoints: number; cash: number }>({
    currentPoints: 404,
    cash: 0,
});

// 心愿单信息
const wishInfo = ref({
    joined: false,
    title: '葛林若出水芙蓉霜',
    invitedCount: 1,
    productImage: '/static/goods1.png',
    value: 897,
});

function goBack() {
    uni.navigateBack();
}
function goDetail() {
    router.push('/pages/index/pointRecords');
}
function goExchange() {
    router.push('/pages/goods/orderList');
}
function goRule() { }
function goWish() {
    if (!wishInfo.value.joined) {
        wishInfo.value.joined = true;
        // 这里可以添加实际的参与逻辑
    } else {
        // 已参与则跳转到心愿单详情页
        uni.navigateTo({
            url: '/pages/wish/detail'
        });
    }
}
function exchange(item: any) {
    if (!item.exchanged) {
        // 兑换逻辑
        item.exchanged = true;
    }
}

function toggleScoreSort() {
    sortOrder.value = sortOrder.value === 'DESC' ? 'ASC' : 'DESC';
    // 排序逻辑示例
    refresh({
        sort: sortOrder.value,
        order: "costPoints"
    });
}

function goGoodsDetail(item: any) {
    // 跳转到产品详情页，传递商品id
    uni.navigateTo({
        url: `/pages/goods/detail?id=${item.id}`
    });
}
</script>

<style lang="scss" scoped>
.gift-page {
    background: #fafbfc;
    min-height: 100vh;

    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16rpx 24rpx 0 24rpx;

        .title {
            font-size: 36rpx;
            font-weight: bold;
        }

        .header-right {
            display: flex;
            align-items: center;
            gap: 16rpx;
        }
    }

    .score-card {
        position: relative;
        background: #fff;
        margin: 24rpx 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: flex-start;
        padding: 0rpx 32rpx;
        width: 750rpx;
        height: 360rpx;
        overflow: hidden;
        box-sizing: border-box;

        .score-info {
            font-size: 28rpx;

            .score-label {
                color: #2E261B;
            }

            .score-value {
                display: block;
                font-size: 64rpx;
                font-weight: bold;
                color: #222;
                margin-top: 8rpx;
            }
        }

        .score-links {
            margin-top: 12rpx;
            color: #aaa;
            font-size: 22rpx;
            display: flex;
            gap: 16rpx;
        }

        .score-bg {
            position: absolute;
            right: 0;
            top: 0;
            width: 750rpx;
            height: 360rpx;
            opacity: 1;
            z-index: 1;
        }

        .score-info,
        .score-links {
            position: relative;
            z-index: 3;
        }
    }

    .wish-card {
        position: relative;
        margin: 24rpx 32rpx;
        width: 688rpx;
        height: 236rpx;
        background: #fff;
        border-radius: 8rpx;
        overflow: hidden;

        .wish-content {
            position: relative;
            z-index: 2;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            align-items: flex-start;
            padding: 32rpx;
            box-sizing: border-box;

            .wish-title {
                font-size: 32rpx;
                font-weight: bold;
                color: #7a5c3e;
            }

            .wish-desc {
                display: block;
                color: #888;
                font-size: 24rpx;
                margin-top: 8rpx;
            }

            .wish-btn {
                background: #222;
                color: #fff;
                border-radius: 8rpx;
                margin: 0;
                margin-top: 16rpx;
                font-size: 28rpx;
            }

            &.active {
                display: flex;
                justify-content: space-between;
                padding: 24rpx;

                .wish-left {
                    flex: 1;
                    margin-right: 24rpx;

                    .wish-progress {
                        margin-top: 24rpx;
                        font-size: 24rpx;
                        color: #888;

                        progress {
                            margin-top: 12rpx;
                        }
                    }
                }

                .wish-right {
                    display: flex;
                    flex-direction: column;
                    align-items: center;

                    .wish-product {
                        width: 120rpx;
                        height: 120rpx;
                        border-radius: 8rpx;
                        margin-bottom: 8rpx;
                    }

                    .wish-value {
                        font-size: 24rpx;
                        color: #E6B76A;
                    }
                }
            }
        }

        .wish-bg {
            position: absolute;
            right: 0;
            top: 0;
            width: 100%;
            height: 100%;
            opacity: 1;
            z-index: 1;
        }
    }

    .filter-bar {
        display: flex;
        align-items: center;
        margin-bottom: 16rpx;
        justify-content: flex-end;
        padding: 0 32rpx;
        box-sizing: border-box;
        width: 750rpx;

        .filter-item-score {
            display: flex;
            align-items: center;
            font-size: 28rpx;
            color: #E6B76A;
            cursor: pointer;

            .score-sort-icons {
                display: flex;
                flex-direction: column;
                margin-left: 8rpx;
            }

            &.active {
                color: #e6b76a;
            }
        }
    }

    .goods-list {
        display: flex;
        flex-wrap: wrap;
        margin: 0 32rpx;
        justify-content: space-between;

        .goods-item {
            width: calc(50% - 12rpx);
            background: #fff;
            border-radius: 16rpx;
            margin-bottom: 24rpx;
            // padding: 24rpx;
            box-sizing: border-box;

            .goods-img {
                width: 330rpx;
                height: 330rpx;
                border-radius: 12rpx;
                object-fit: cover;
                margin-bottom: 16rpx;
            }

            .goods-title {
                font-size: 28rpx;
                font-weight: bold;
                margin-bottom: 8rpx;
            }

            .goods-old-price {
                color: #888;
                font-size: 24rpx;
                margin-bottom: 8rpx;
                text-decoration: line-through;
            }

            .goods-bottom {
                display: flex;
                align-items: center;
                justify-content: space-between;

                .goods-score {
                    display: flex;
                    align-items: center;
                    color: #e6b76a;
                    font-size: 24rpx;

                    .goods-divider {
                        color: #ccc;
                        margin: 0 8rpx;
                    }

                    .goods-score-value {
                        color: #e6b76a;
                    }
                }

                .exchange-btn {
                    background: #222;
                    color: #fff;
                    border-radius: 8rpx;
                    padding: 8rpx 24rpx;
                    font-size: 24rpx;

                    &.disabled {
                        background: #eee;
                        color: #aaa;
                    }
                }
            }
        }
    }
}
</style>
