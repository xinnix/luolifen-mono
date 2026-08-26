<template>
    <view class="member-page">
        <!-- 入口 loading：判断完成前仅显示 loading，避免先渲染首页内容 -->
        <view v-if="entryLoading" class="entry-loading">
            <view class="entry-loading__spinner">
                <uni-icons type="loop" size="40" color="#C67C5C" />
            </view>
        </view>

        <!-- 首页主体内容：判断完成（有品牌积分账户）后才渲染 -->
        <template v-if="!entryLoading">
        <!-- 顶部导航 -->
        <view class="header">
            <!-- <view class="header-left">
                <uni-icons type="back" size="24" color="#222" @click="goBack" />
            </view> -->
            <text class="title">积分商城</text>
            <view class="header-right"></view>
        </view>

        <!-- 积分卡片 -->
        <view class="member-card">

            <!-- 未登录状态 -->
            <view v-if="!user.token" class="member-login-guide">
                <view class="login-guide-content">
                    <view class="login-guide-icon">
                        <uni-icons type="person" size="60" color="#EFE0B9" />
                    </view>
                    <view class="login-guide-text">
                        <text class="login-guide-title">欢迎来到积分商城</text>
                    </view>
                    <view class="login-guide-button" @click="goLogin">
                        <text>立即登录</text>
                    </view>
                </view>
            </view>

            <!-- 已登录状态：品牌积分卡片横滑 -->
            <template v-if="user.token">
<swiper v-if="brand.brandAccounts.length" class="brand-swiper" :current="brand.currentBrandIndex"
                :indicator-dots="false" :duration="400" :previous-margin="'32rpx'" :next-margin="'32rpx'"
                @change="onBrandChange" style="width: 100%; height: 380rpx;">
                <swiper-item v-for="(acc, idx) in brand.brandAccounts" :key="acc.brandId"
                    class="brand-swiper-item"
                    style="display:flex;align-items:center;justify-content:center;background:transparent;">
                    <view class="brand-card" :class="{ 'brand-card-active': idx === brand.currentBrandIndex }"
                        :style="{ background: brandTheme(idx).bg }">
                        <view class="brand-card-glow" :style="{ background: brandTheme(idx).glow }"></view>
                        <view class="brand-card-sheen"></view>
                        <view class="brand-card-content">
                            <view class="brand-card-top">
                                <image v-if="acc.brandLogo" :src="acc.brandLogo" class="brand-logo" />
                                <text class="brand-name-text">{{ acc.brandName || '品牌积分' }}</text>
                            </view>
                            <view class="brand-card-main">
                                <text class="points-value">{{ acc.currentPoints }}</text>
                                <text class="points-label">可用积分</text>
                            </view>
                            <view class="brand-card-total">
                                <text>累计积分</text>
                                <text class="brand-card-total-num">{{ acc.totalPoints }}</text>
                            </view>
                        </view>
                    </view>
                </swiper-item>
            </swiper>
            <!-- 暂无品牌积分（新用户未扫码） -->
            <view v-else class="member-logged-in">
                <view class="member-header">
                    <view class="member-name">
                        <view class="member-name-text">
                            <text>{{ user.info?.nickName || '爱美小姐姐' }}</text>
                        </view>
                        <view class="member-subtitle">扫码正品即可累积品牌积分</view>
                    </view>
                </view>
                <view class="member-bottom">
                    <view class="member-points">
                        <text class="points-value">0</text>
                    </view>
                    <view class="member-action" @click="goScanVerify">
                        <text>去扫码</text>
                    </view>
                </view>
            </view>
            </template>
        </view>



        <!-- 品牌切换指示点（多于1个品牌时显示，提示可左右滑动） -->
        <view class="brand-dots" v-if="brand.brandAccounts.length > 1">
            <view v-for="(acc, idx) in brand.brandAccounts" :key="acc.brandId" class="brand-dot"
                :class="{ 'brand-dot-active': idx === brand.currentBrandIndex }"
                @click="switchBrandByDot(idx)"></view>
        </view>

        <!-- 功能按钮区 -->
        <view class="function-buttons">

            <view class="function-item" @click="goOrders">
                <view class="function-icon">
                    <uni-icons type="shop" size="30" color="#EFE0B9" />
                    <view class="badge" v-if="orderBadgeCount > 0">{{ orderBadgeCount }}</view>
                </view>
                <text class="function-text">订单中心</text>
            </view>
            <!-- 购物车入口（暂注释：购物车功能暂隐藏，需恢复时放开本块） -->
            <!--
            <view class="function-item" @click="goShoppingCart">
                <view class="function-icon">
                    <uni-icons type="cart" size="30" color="#EFE0B9" />
                    <view class="badge" v-if="cartBadgeCount > 0">{{ cartBadgeCount }}</view>
                </view>
                <text class="function-text">购物车</text>
            </view>
            -->
            <view class="function-item" @click="goScoreDetail">
                <view class="function-icon">
                    <uni-icons fontFamily="CustomFont" size="25" color="#EFE0B9">{{ '\ue70c' }}</uni-icons>
                    <view class="badge" v-if="pointBadgeCount > 0">{{ pointBadgeCount }}</view>
                </view>
                <text class="function-text">积分明细</text>
            </view>
            <view class="function-item" @click="goService">
                <view class="function-icon">
                    <uni-icons type="headphones" size="30" color="#EFE0B9" />
                    <view class="badge" v-if="serviceBadgeCount > 0">{{ serviceBadgeCount }}</view>
                </view>
                <text class="function-text">专属客服</text>
            </view>
            <view class="function-item" @click="goScanVerify">
                <view class="function-icon scan-icon">
                    <uni-icons type="scan" size="32" color="#EFE0B9" />
                </view>
                <text class="function-text">扫码验真</text>
            </view>
            <view class="function-item" @click="goEdit">
                <view class="function-icon">
                    <uni-icons type="person" size="30" color="#EFE0B9" />
                </view>
                <text class="function-text">个人信息</text>
            </view>
        </view>

        <!-- 商城小程序跳转 Banner -->
        <view class="shop-banner" v-if="conf.conf?.shopBannerImg" @click="goToShop">
            <image class="shop-banner-img" :src="conf.conf.shopBannerImg" mode="widthFix" />
        </view>

        <!-- 积分商城区域 -->
        <view class="mall-section">
            <view class="mall-header">
                <text class="mall-title">礼品列表</text>
                <view class="mall-actions">
                    <!-- <text class="mall-update">每日更新</text> -->

                </view>
                <view class="sort-button-container">
                    <view class="sort-button" @click="toggleScoreSort">
                        <view :class="{ active: sortType === 'score' }">积分</view>
                        <view class="score-sort-icons">
                            <uni-icons fontFamily="CustomFont" size="14"
                                :color="sortOrder === 'ASC' ? '#C67C5C' : '#ccc'">{{
                                    '\ue643' }}</uni-icons>
                            <uni-icons fontFamily="CustomFont" size="14"
                                :color="sortOrder === 'DESC' ? '#C67C5C' : '#ccc'">{{
                                    '\ue644' }}</uni-icons>
                        </view>
                    </view>

                </view>

            </view>

            <!-- 搜索框 -->
            <view class="search-container">
                <view class="search-box">
                    <uni-icons type="search" size="20" color="#999" class="search-icon" />
                    <input class="search-input" placeholder="搜索商城礼品" v-model="searchKeyword" @input="onSearchInput" />
                    <uni-icons v-if="searchKeyword" type="clear" size="20" color="#999" class="clear-icon"
                        @click="clearSearch" />
                </view>
            </view>

            <!-- 商品列表 -->
            <view class="goods-grid">
                <view class="goods-item" v-for="(item, idx) in list" :key="item.id">
                    <view class="goods-item-inner" @click="goGoodsDetail(item)">
                        <image :src="item.squarePic" class="goods-img" mode="aspectFill" />
                        <!-- 提货方式标签：由礼品「发货方式」属性决定（1=发货给用户/邮寄，0=发货给门店/自提） -->
                        <view class="goods-delivery-tag" :class="{ 'is-express': item.pickupType === 1 }">
                            <text>{{ item.pickupType === 1 ? '邮寄到家' : '门店自提' }}</text>
                        </view>
                        <view class="goods-info">
                            <view class="goods-title">{{ item.name }}</view>
                            <view class="goods-points">
                                <uni-icons fontFamily="CustomFont" size="14" color="#C67C5C">{{ '\ue70c' }}</uni-icons>
                                <text>{{ item.costPoints }}</text>
                            </view>
                            <view class="goods-price-row">
                                <text class="goods-price">¥<text class="goods-price-value">{{ (item.price /
                                    100).toFixed(2)
                                        }}</text></text>
                            </view>
                        </view>
                    </view>
                    <!-- 加入购物车按钮（暂注释：购物车功能暂隐藏，需恢复时放开本块） -->
                    <!--
                    <view class="cart-btn" @click.stop="addToCart(item)">
                        <uni-icons type="cart" size="20" color="#fff" />
                    </view>
                    -->
                </view>
            </view>
        </view>

        <ScoreDialog :show="showScoreDialog" icon="gift" iconType="uni" :title="currentMsg.title"
            :desc="currentMsg.description" :amount="currentMsg.value" buttonText="我知道了" @confirm="onMsgDialogConfirm" />

        <!-- 营销海报遮罩弹窗 -->
        <view class="poster-modal" v-if="showPosterModal" :class="{ 'poster-modal-show': isModalVisible }"
            @click="closePosterModal">
            <view class="poster-modal-content" :class="{ 'poster-content-show': isModalVisible }" @click.stop>

                <swiper class="poster-swiper" :indicator-dots="false" :autoplay="false" :duration="300"
                    :previous-margin="60" :next-margin="60" @change="onPosterChange">
                    <swiper-item v-for="(poster, index) in posterList" :key="poster.id">
                        <view class="poster-card" :class="{
                            'poster-card-active': index === currentPosterIndex
                        }" @click="handlePosterClick(poster)">
                            <image class="poster-image" :src="poster.mainPic" mode="widthFix"
                                style="width: 100%; height: 100%;" />
                        </view>
                    </swiper-item>
                </swiper>

                <!-- 关闭按钮 -->
                <view class="poster-close-btn" :class="{ 'close-btn-show': isModalVisible }" @click="closePosterModal">
                    <view class="close-btn-bg">
                        <uni-icons type="close" size="44" color="#fff" />
                    </view>
                </view>
            </view>
        </view>



        <!-- 会员码弹窗 -->
        <view class="member-qr-modal" v-if="showMemberModal" :class="{ 'member-modal-show': isMemberModalVisible }"
            @click="hideMemberQR">
            <view class="member-qr-content" :class="{ 'member-content-show': isMemberModalVisible }" @click.stop>
                <view class="member-qr-close" :class="{ 'member-close-show': isMemberModalVisible }"
                    @click="hideMemberQR">
                    <uni-icons type="close" size="28" color="#999" />
                </view>

                <view class="member-avatar" :class="{ 'member-avatar-show': isMemberModalVisible }">
                    <image class="avatar-img" :src="user.info?.avatarUrl || '/static/default-avatar.png'"
                        mode="aspectFill" />
                </view>

                <view class="member-info" :class="{ 'member-info-show': isMemberModalVisible }">
                    <text class="member-name-modal">{{ user.info?.nickName || '爱美小姐姐' }}</text>
                    <text class="member-type">品牌会员</text>
                </view>

                <view class="qr-code-area" :class="{ 'qr-code-show': isMemberModalVisible }">
                    <image class="member-qr-code" :src="user.info?.memberCode || '/static/member-qr-placeholder.png'"
                        mode="aspectFit" />
                </view>

                <text class="qr-tip" :class="{ 'qr-tip-show': isMemberModalVisible }">请向店员出示此会员码</text>
            </view>
        </view>
        </template>
    </view>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { router, useCool, usePager } from '/@/cool';
import { onHide, onLoad, onReady, onShow, onUnload } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import ScoreDialog from './components/ScoreDialog.vue';
import { useConfStore } from '/@/cool/store/conf';
import { useBrandStore } from '/@/cool/store/brand';
import { storage } from '/@/cool/utils';

const score = ref(404);

const sortType = ref('costPoints');
const showScoreSort = ref(false);
const showCategory = ref(false);
const sortOrder = ref<'ASC' | 'DESC'>('DESC');
const { service } = useCool();
const { onRefresh, list } = usePager();
const user = useUserStore();
const brand = useBrandStore();
const showScoreDialog = ref(false);
const showMemberModal = ref(false);
const showPosterModal = ref(false);
const isModalVisible = ref(false);
const isMemberModalVisible = ref(false);
const userQRCode = ref('');
const posterList = ref<any[]>([]);
const hasShownPoster = ref(false);
const currentPosterIndex = ref(0);

// 搜索相关
const searchKeyword = ref('');
let searchTimer: any = null;

// 礼品列表"代际"序号：整页重载（第 1 页，如切品牌/首屏/下拉刷新/搜索）时自增；
// 各请求记录发起时的代际，响应仅当仍是最新一代才允许写入列表，
// 避免"上一个品牌的礼品"接口慢返回、晚于"当前品牌"响应而覆盖礼品列表
let goodsListResetSeq = 0;

function refresh(params?: any) {
    const { data, next } = onRefresh(params);

    // 整页重载开启新一轮代际，此后旧代际的响应一律丢弃
    if (data.page === 1) {
        goodsListResetSeq++;
    }
    const gen = goodsListResetSeq;

    const brandId = brand.currentBrandId;
    next(service.goods.goods.page({
        ...data,
        status: 1,
        brandId,
    }), {
        // 过期响应校验：发起后被更新的整页加载（如再次切换品牌）取代时丢弃
        isValid: () => gen === goodsListResetSeq,
    });
}

// 搜索防抖
function onSearchInput() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        // 重置分页状态并执行搜索
        refresh({
            page: 1,
            keyWord: searchKeyword.value
        });
    }, 500); // 500ms防抖
}

// 清空搜索
function clearSearch() {
    searchKeyword.value = '';
    // 重置分页状态并刷新列表
    refresh({
        page: 1,
        keyWord: ''
    });
}

//拿到 msg。用弹窗连续展现 未读 msg 的消息
const msg = ref<any[]>([]);
const currentMsgIndex = ref(0);
const currentMsg = reactive<any>({});
const conf = useConfStore();

function showNextMsg() {

    if (msg.value && msg.value.length > 0 && currentMsgIndex.value < msg.value.length) {
        console.log('showNextMsg', msg.value, currentMsgIndex.value);
        const m = msg.value[currentMsgIndex.value];
        currentMsg.title = m.title || '新消息';
        currentMsg.description = m.description;
        currentMsg.value = m.value;
        currentMsg.id = m.id;
        showScoreDialog.value = true;
    } else {
        showScoreDialog.value = false;
    }
}

async function onMsgDialogConfirm() {
    showScoreDialog.value = false;
    await service.msg.msg.update({
        id: msg.value[currentMsgIndex.value].id,
        status: 1,
    })
    currentMsgIndex.value++;
    console.log('onMsgDialogConfirm', currentMsgIndex.value, msg.value.length);
    if (currentMsgIndex.value < msg.value.length) {
        showNextMsg();
    } else {
        showScoreDialog.value = false;
    }
}

// 从其他小程序跳转的品牌 ID（暂存，登录后处理）
const pendingBrandId = ref<number | undefined>(undefined);

// 入口分流守卫：本次会话内仅引导一次到扫码验真页，避免重复/循环跳转
const hasGuidedToVerify = ref(false);

// 正在跳转提示：onLoad 引导跳转后、verify 覆盖前的窗口期，onShow 跳过加载并保持遮罩
const jumpingToVerify = ref(false);

// 页面是否曾被覆盖（如被 verify 覆盖后返回）：用于区分"首次进入"与"从扫码页返回"
const pageWasHidden = ref(false);

// 入口 loading：在品牌账户判断完成前用遮罩覆盖，避免首页内容先露出后再跳转
const entryLoading = ref(true);

// 登录成功后复位入口分流守卫：登录前可能因无 token 抢先置位了跳转标记，
// 登录返回首页 onShow 时需重新评估"是否无品牌账户需引导到扫码验真页"。
uni.$on('afterLogin', () => {
    console.log('[入口分流] afterLogin，复位引导标记，返回时重新评估品牌账户分流');
    hasGuidedToVerify.value = false;
    pageWasHidden.value = false;
});
// 页面卸载时解绑事件，避免跨页面重复监听
onUnload(() => {
    uni.$off('afterLogin');
});

onShow(async () => {
    // 刚由 onLoad 引导跳转微信页面，verify 尚未覆盖完成：跳过加载并保持遮罩，避免内容先露出
    if (jumpingToVerify.value) {
        return;
    }

    // 处理从其他小程序跳转过来的品牌（使用来源小程序的 appId 反查品牌）
    if (!pendingBrandId.value) {
        // 先尝试从 storage 恢复（跨页面重建）
        const savedBrandId = storage.get('pendingBrandId');
        if (savedBrandId) {
            pendingBrandId.value = Number(savedBrandId);
        } else {
            // 从来源小程序 appId 反查品牌
            const sourceAppId = uni.getStorageSync('sourceMiniAppId');
            if (sourceAppId) {
                try {
                    const brand = await service.brand.brand.findByAppId({
                        appId: sourceAppId,
                    });
                    if (brand && brand.id) {
                        pendingBrandId.value = brand.id;
                        // 备份到 storage，以防页面重建后 ref 丢失
                        storage.set('pendingBrandId', brand.id);
                        console.log('[品牌跳转] 通过 appId 反查品牌ID:', brand.id);
                    }
                } catch (err) {
                    console.error('[品牌跳转] 通过 appId 反查品牌失败:', err);
                }
            }
        }
    }

    // 如果用户已登录，才获取用户信息
    if (user.token) {
        try {
        await user.get();
        const res = await service.msg.msg.list({
            status: 0,
            userId: user.info?.id,
        })
        msg.value = res || [];
        currentMsgIndex.value = 0;
        if (msg.value && msg.value.length > 0) {
            showNextMsg();
        }

        const appId = uni.getAccountInfoSync().miniProgram.appId;

        const accounts = await service.user.account.listByUserId({
            userId: user.info?.id,
        });

        if (pendingBrandId.value) {
            // 从其他小程序跳转过来，有指定的品牌
            const targetId = pendingBrandId.value;
            const existingAccount = accounts.find((a: any) => a.brandId === targetId);
            let finalAccounts = accounts;

            if (!existingAccount) {
                // 没有该品牌的账户，自动创建一个积分为 0 的账户
                try {
                    await service.user.account.getAccountInfoByUserId({
                        userId: user.info?.id,
                        brandId: targetId,
                    });
                    console.log('[品牌跳转] 已自动创建品牌账户，brandId:', targetId);
                    // 重新获取账户列表
                    finalAccounts = await service.user.account.listByUserId({
                        userId: user.info?.id,
                    });
                } catch (err) {
                    console.error('[品牌跳转] 创建账户失败:', err);
                }
            }

            // 初始化品牌并切换到指定品牌卡片
            brand.initBrand(finalAccounts);
            const targetIdx = brand.brandAccounts.findIndex((a: any) => a.brandId === targetId);
            if (targetIdx !== -1) {
                brand.switchBrandByIndex(targetIdx);
            }
            // 消费完毕，清除 storage 标记
            storage.remove('pendingBrandId');
            pendingBrandId.value = undefined;
        } else {
            // 常规打开：首次加载时初始化品牌，返回时保持当前选中品牌不变
            if (brand.brandAccounts.length === 0 || !brand.currentBrandId) {
                // 未选中品牌（如 onLoad 只 set 了列表未初始化）→ 默认选中第一个
                brand.initBrand(accounts);
            } else {
                // 非首次：更新列表但保持当前选中品牌不变
                brand.setBrandAccounts(accounts);
            }
        }
        // 加载当前品牌的海报（首次自动弹窗）
        await loadPosters(true);

        // 获取未兑换的订单数量
        const unExchangeOrderCount = await service.order.order.unExchangeOrderCount({
            userId: user.info?.id,
            brandId: brand.currentBrandId,
        })
        orderBadgeCount.value = unExchangeOrderCount;

        // 获取购物车商品数量（暂注释：购物车功能暂隐藏，需恢复时放开）
        // try {
        //     const cartCount = await service.goods.shoppingCart.getCartCount()
        //     cartBadgeCount.value = cartCount || 0;
        // } catch (error) {
        //     console.error('获取购物车数量失败:', error);
        // }
        } catch (e) {
            console.error('[入口] 首页数据加载失败，继续执行分流:', e);
        }
    }

    // 入口分流：未登录 或 登录但无品牌积分账户 → 引导进入扫码验真/兑好礼页；
    // 仅会话内引导一次，避免重复/循环跳转；有账户的用户正常留在商城首页。
    console.log('[入口分流] token:', !!user.token, '品牌账户数:', brand.brandAccounts.length, 'hasGuidedToVerify:', hasGuidedToVerify.value);
    const shouldGuideToScan = !user.token || brand.brandAccounts.length === 0;
    console.log('[入口分流] shouldGuideToScan:', shouldGuideToScan);
    if (!hasGuidedToVerify.value && shouldGuideToScan) {
        hasGuidedToVerify.value = true;
        console.log('[入口分流] 引导进入扫码验真页');
        uni.redirectTo({
            url: '/pages/scan/verify',
        });
        // 跳转中：保持 loading 遮罩，绝不在跳转前关闭
    } else if (!shouldGuideToScan || pageWasHidden.value) {
        // 有账户，或已从 verify 覆盖返回（可安全展示首页）→ 关闭 loading
        entryLoading.value = false;
    } else {
        // 已引导但页面尚未被覆盖（onShow 抢跑于 onLoad 跳转）→ 保持 loading，等待跳转
        console.log('[入口分流] 跳转窗口期，保持 loading');
    }

    refresh({
    });


})
// 页面被 verify 覆盖时复位跳转标记，下次返回 onShow 恢复正常加载
onHide(() => {
    jumpingToVerify.value = false;
    pageWasHidden.value = true;
})

onLoad(async () => {
    await conf.getConf();
    // 提前入口分流：未登录 或 已登录但无品牌积分账户 → 引导进入扫码验真/兑好礼页；
    // 判断期间 loading 遮罩保持显示，避免商城首页内容先露出再跳转。
    try {
        if (user.token && !user.info?.id) {
            await user.get();
        }
        if (!user.token) {
            // 未登录 → 引导扫码页
            hasGuidedToVerify.value = true;
            jumpingToVerify.value = true;
            uni.redirectTo({ url: '/pages/scan/verify' });
            return;
        }
        const acc = await service.user.account.listByUserId({ userId: user.info?.id });
        brand.setBrandAccounts(acc);
        if (acc.length === 0) {
            // 已登录但无品牌积分账户 → 引导扫码页
            hasGuidedToVerify.value = true;
            jumpingToVerify.value = true;
            uni.redirectTo({ url: '/pages/scan/verify' });
            return;
        }
    } catch (e) {
        console.error('[入口分流] 提前判断失败，按有账户展示首页:', e);
    }
    // 有品牌积分账户（或判断失败兜底）→ 关闭 loading 展示首页
    entryLoading.value = false;
})

defineExpose({
    refresh,
});

// 品牌主题色调色板（深色调 + 金文字，协调不突兀；按卡片索引循环取色，相邻不同色）
const brandThemes = [
    { bg: 'linear-gradient(135deg, #2b2520 0%, #15110d 100%)', glow: 'rgba(198,124,92,0.18)' },
    { bg: 'linear-gradient(135deg, #3a2434 0%, #1c1018 100%)', glow: 'rgba(198,92,124,0.16)' },
    { bg: 'linear-gradient(135deg, #1f302a 0%, #0e1815 100%)', glow: 'rgba(124,180,150,0.14)' },
    { bg: 'linear-gradient(135deg, #1f2a3a 0%, #0e141e 100%)', glow: 'rgba(124,150,198,0.16)' },
    { bg: 'linear-gradient(135deg, #2c2438 0%, #15101e 100%)', glow: 'rgba(150,124,198,0.16)' },
    { bg: 'linear-gradient(135deg, #3a2c1f 0%, #1c150e 100%)', glow: 'rgba(198,150,92,0.16)' },
];
function brandTheme(idx: number) {
    return brandThemes[Math.abs(idx) % brandThemes.length];
}

// 切换品牌卡片 → 联动礼品列表、海报、清理购物车
async function handleBrandSwitch() {
    // 切换品牌清空购物车（暂注释：购物车功能暂隐藏，需恢复时放开）
    // if (cartBadgeCount.value > 0) {
    //     try {
    //         await service.goods.shoppingCart.clearCart();
    //         cartBadgeCount.value = 0;
    //         uni.showToast({
    //             title: '已切换品牌，购物车已清空',
    //             icon: 'none',
    //             duration: 2000
    //         });
    //     } catch (error) {
    //         console.error('清空购物车失败:', error);
    //     }
    // }
    refresh({ page: 1 });
    loadPosters(false);
}

function onBrandChange(e: any) {
    brand.switchBrandByIndex(e.detail.current);
    handleBrandSwitch();
}

// 指示点点击切换品牌
async function switchBrandByDot(idx: number) {
    if (idx === brand.currentBrandIndex) return;
    brand.switchBrandByIndex(idx);
    handleBrandSwitch();
}


// 角标数量
const orderBadgeCount = ref(5);
// 暂注释：购物车角标，需恢复购物车功能时放开
// const cartBadgeCount = ref(0); // 购物车商品数量
const pointBadgeCount = ref(0);
const serviceBadgeCount = ref(0);

function goBack() {
    uni.navigateBack();
}
function goExpertReg() {
    router.push('/pages/expert/reg');
}
function goExpert() {
    router.push('/pages/expert/index');
}
function goScoreDetail() {
    router.push('/pages/index/pointRecords');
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

function goOrders() {
    router.push('/pages/goods/orderList');
}

// 跳转购物车（暂注释：购物车功能暂隐藏，需恢复时放开）
// function goShoppingCart() {
//     // 跳转到购物车
//     uni.navigateTo({
//         url: '/pages/goods/shoppingCart'
//     });
// }

// 打开当前品牌卡片对应的客服
async function goService() {
    const currentBrandId = brand.currentBrandId;

    if (currentBrandId) {
        try {
            // 从当前品牌的 brandconf 获取客服配置
            const confs = await service.brand.conf.list({
                brandId: currentBrandId,
            });
            const brandConf = confs && confs.length > 0 ? confs[0] : null;
            const corpId = brandConf?.corpId || conf.conf?.corpId;
            const serviceLink = brandConf?.serviceLink || conf.conf?.customerServiceWechatLink;

            if (corpId) {
                uni.openCustomerServiceChat({
                    corpId: corpId,
                    extInfo: {
                        url: serviceLink || ''
                    },
                    success: () => {
                        console.log('打开客服成功');
                    },
                    fail: (err: any) => {
                        console.error('打开客服失败:', err);
                        uni.navigateTo({
                            url: '/pages/service/index'
                        });
                    }
                });
                return;
            }
        } catch (err) {
            console.error('[客服] 查询品牌配置失败:', err);
        }
    }

    // 兜底：使用全局配置或跳转客服页面
    const corpId = conf.conf?.corpId;
    const serviceLink = conf.conf?.customerServiceWechatLink;

    if (corpId) {
        uni.openCustomerServiceChat({
            corpId: corpId,
            extInfo: {
                url: serviceLink || ''
            },
            success: () => {
                console.log('打开客服成功');
            },
            fail: (err: any) => {
                console.error('打开客服失败:', err);
                uni.navigateTo({
                    url: '/pages/service/index'
                });
            }
        });
    } else {
        uni.navigateTo({
            url: '/pages/service/index'
        });
    }
}

function goEdit() {
    router.push('/pages/user/edit');
}

function goScanVerify() {
    // 跳转到扫码验真页面
    uni.navigateTo({
        url: '/pages/scan/verify'
    });
}

function goLogin() {
    // 跳转到登录页面
    router.push('/pages/user/login');
}

function showMemberQR() {
    showMemberModal.value = true;
    // 延迟启动动画，确保DOM渲染完成
    setTimeout(() => {
        isMemberModalVisible.value = true;
    }, 50);
}

function hideMemberQR() {
    isMemberModalVisible.value = false;
    // 等待动画完成后隐藏弹窗
    setTimeout(() => {
        showMemberModal.value = false;
    }, 350);
}

// 海报相关方法
async function loadPosters(autoShow = false) {
    try {
        const brandId = brand.currentBrandId;
        const res = await service.poster.poster.list({
            brandId,
            status: 1,
        });
        posterList.value = res || [];

        // 仅首次进入时自动弹窗，切换品牌只更新数据不再弹
        if (autoShow && !hasShownPoster.value && posterList.value.length > 0) {
            hasShownPoster.value = true;
            showPosterModal.value = true;
            // 延迟启动动画，确保DOM渲染完成
            setTimeout(() => {
                isModalVisible.value = true;
            }, 50);
        }
    } catch (error) {
        console.error('加载海报失败:', error);
    }
}

function onPosterChange(e: any) {
    currentPosterIndex.value = e.detail.current;
}

function closePosterModal() {
    isModalVisible.value = false;
    // 等待动画完成后隐藏弹窗
    setTimeout(() => {
        showPosterModal.value = false;
    }, 400);
}

function handlePosterClick(poster: any) {
    if (poster?.link) {
        // 根据链接类型判断跳转方式
        if (poster.link.startsWith('http')) {
            // 外部链接，使用web-view打开
            uni.navigateTo({
                url: `/pages/webview/index?url=${encodeURIComponent(poster.link)}`
            });
        } else {
            // 内部页面跳转
            uni.navigateTo({
                url: poster.link
            });
        }
    }
    // 点击后关闭弹窗
    closePosterModal();
}

// 跳转到当前品牌卡片对应的商城小程序
async function goToShop() {
    console.log('========== 小程序跳转调试信息 ==========');

    const currentBrandId = brand.currentBrandId;

    if (currentBrandId) {
        try {
            // 根据当前品牌的 brandId 查 brandconf，获取该品牌的小程序 appId
            const confs = await service.brand.conf.list({
                brandId: currentBrandId,
            });
            if (confs && confs.length > 0 && confs[0].appId) {
                const brandAppId = confs[0].appId;
                console.log('[品牌跳转] 当前品牌 brandId:', currentBrandId, '→ appId:', brandAppId);

                uni.navigateToMiniProgram({
                    appId: brandAppId,
                    success: () => {
                        console.log('✅ 跳转品牌商城小程序成功');
                    },
                    fail: (err) => {
                        console.error('❌ 跳转品牌商城小程序失败:', err);
                        uni.showToast({
                            title: '跳转失败，请稍后重试',
                            icon: 'none'
                        });
                    }
                });
                console.log('======================================');
                return;
            }
        } catch (err) {
            console.error('[品牌跳转] 查询品牌配置失败:', err);
        }
    }

    // 兜底：没有品牌映射时使用全局配置的商城 appId
    console.log('[静态跳转] 无品牌映射，使用配置 appId');
    const shopMiniAppId = conf.conf?.shopAppid;
    const shopLink = conf.conf?.shopLink;

    console.log('shopAppid (商城小程序 appId):', shopMiniAppId);

    if (!shopMiniAppId) {
        console.error('❌ 商城配置不存在: shopAppid 为空');
        console.log('======================================');
        uni.showToast({
            title: '商城配置不存在',
            icon: 'none'
        });
        return;
    }

    const finalPath = shopLink || 'pages/index/index';
    console.log('最终跳转路径:', finalPath);
    console.log('======================================');

    uni.navigateToMiniProgram({
        appId: shopMiniAppId,
        path: finalPath,
        success: () => {
            console.log('✅ 跳转商城成功');
        },
        fail: (err) => {
            console.error('❌ 跳转商城失败:', err);
            uni.showToast({
                title: '跳转失败，请稍后重试',
                icon: 'none'
            });
        }
    });
}

// 添加商品到购物车（暂注释：购物车功能暂隐藏，需恢复时放开）
// async function addToCart(item: any) {
//     try {
//         await service.goods.shoppingCart.addToCart({
//             goodsId: item.id,
//             quantity: 1
//         });

//         uni.showToast({
//             title: '已加入购物车',
//             icon: 'success',
//             duration: 1500
//         });

//         // 更新购物车数量
//         const cartCount = await service.goods.shoppingCart.getCartCount();
//         cartBadgeCount.value = cartCount || 0;
//     } catch (error: any) {
//         uni.showToast({
//             title: error.message || '加入购物车失败',
//             icon: 'none',
//             duration: 2000
//         });
//     }
// }

</script>

<style lang="scss" scoped>
.member-page {
    background: #fff;
    min-height: 100vh;
}

// 入口 loading 遮罩：全屏铺底，居中转圈
.entry-loading {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 9999;
    background: #fff;
    display: flex;
    align-items: center;
    justify-content: center;

    &__spinner {
        .uni-icons {
            animation: entry-loading-rotate 1s linear infinite;
        }
    }
}

// 首页主体内容通过 <template v-if="!entryLoading"> 在判断完成前不渲染，避免先曝光再跳转

@keyframes entry-loading-rotate {
    from {
        transform: rotate(0deg);
    }

    to {
        transform: rotate(360deg);
    }
}

.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 120rpx 32rpx 20rpx 32rpx;
    background: #fff;
    position: relative;

    .header-left {
        display: flex;
        align-items: center;
        width: 80rpx;
    }

    .title {
        font-size: 32rpx;
        font-weight: bold;
        color: #222;
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 16rpx;
        width: 80rpx;
        justify-content: flex-end;
    }
}

.member-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    width: 100%;
    height: 380rpx;
    position: relative;
    // background: linear-gradient(135deg, #1a1a1a 0%, #978b8b 50%, #1a1a1a 100%);
    margin: 20rpx 0;
    border-radius: 28rpx;
    color: #EFE0B9;
    overflow: hidden;
    box-sizing: border-box;

    // 未登录引导样式
    .member-login-guide {
        position: absolute;
        top: 0;
        left: 32rpx;
        right: 32rpx;
        width: auto;
        height: 100%;
        background:
            linear-gradient(160deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 50%),
            linear-gradient(135deg, #2b2520 0%, #15110d 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 40rpx 48rpx;
        z-index: 2;
        box-sizing: border-box;

        .login-guide-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 20rpx;

            .login-guide-icon {
                width: 100rpx;
                height: 100rpx;
                border-radius: 50%;
                background: rgba(239, 224, 185, 0.1);
                display: flex;
                align-items: center;
                justify-content: center;
                margin-bottom: 8rpx;
            }

            .login-guide-text {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 8rpx;

                .login-guide-title {
                    font-size: 32rpx;
                    font-weight: bold;
                    color: #EFE0B9;
                }

                .login-guide-desc {
                    font-size: 24rpx;
                    color: rgba(239, 224, 185, 0.7);
                }
            }

            .login-guide-button {
                margin-top: 12rpx;
                padding: 16rpx 48rpx;
                background: linear-gradient(135deg, #C67C5C 0%, #C67A4E 100%);
                border-radius: 48rpx;
                box-shadow: 0 4rpx 12rpx rgba(198, 124, 92, 0.3);
                transition: all 0.3s ease;

                text {
                    font-size: 28rpx;
                    color: #fff;
                    font-weight: bold;
                }

                &:active {
                    transform: scale(0.95);
                    box-shadow: 0 2rpx 8rpx rgba(198, 124, 92, 0.4);
                }
            }
        }
    }

    // 已登录状态样式
    .member-logged-in {
        position: absolute;
        top: 0;
        left: 32rpx;
        right: 32rpx;
        width: auto;
        height: 100%;
        background:
            linear-gradient(160deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 50%),
            linear-gradient(135deg, #2b2520 0%, #15110d 100%);
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: space-between;
        padding: 40rpx 48rpx;
        z-index: 2;
        box-sizing: border-box;
    }

    .member-header {
        display: flex;
        flex-direction: row;
        align-items: flex-start;
        justify-content: space-between;
        margin-bottom: 16rpx;
        width: 100%;
        z-index: 1;

        .member-name {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 8rpx;
            font-size: 32rpx;
            font-weight: bold;
            flex: 1;
        }

        .member-name-text {
            display: flex;
            align-items: center;
            gap: 12rpx;
        }
    }

    .member-subtitle {
        font-size: 24rpx;
        color: #ccc;
        margin-bottom: 40rpx;
        z-index: 1;
    }

    .member-bottom {
        display: flex;
        width: 100%;
        flex-direction: row;
        align-items: flex-end;
        justify-content: space-between;
        z-index: 1;

        .member-points {
            display: flex;
            align-items: center;
            gap: 12rpx;

            .points-value {
                font-family: Alimama Agile VF;
                font-size: 60rpx;
                font-weight: bold;
                line-height: 60rpx;
                color: #EFE0B9;
            }
        }

        .member-action {
            font-size: 24rpx;
            color: #EFE0B9;
        }
    }
}

.brand-swiper {
    width: 100%;
    height: 380rpx;
    margin: 0;
    background: transparent;

    /* 兜底：确保 swiper-item 透明，避免圆角缺口处露出方角底色 */
    .brand-swiper-item {
        background: transparent;
    }
}

.brand-card {
    width: 686rpx;
    height: 380rpx;
    margin: 0 auto;
    border-radius: 32rpx;
    overflow: hidden;
    position: relative;
    transform: scale(0.9);
    opacity: 0.6;
    transition: transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.35s ease;
    /* 不用外阴影：swiper 的 overflow:hidden 会按 swiper 自身的方角边界裁切卡片圆角阴影，
       在卡片四角外侧留下"直角灰边"。卡片层次改由渐变背景 + glow 光晕 + sheen 光泽提供 */
    box-shadow: none;

    &.brand-card-active {
        transform: scale(1);
        opacity: 1;
    }

    .brand-card-glow {
        position: absolute;
        top: -40%;
        right: -25%;
        width: 80%;
        height: 120%;
        filter: blur(50rpx);
        z-index: 0;
        pointer-events: none;
    }

    .brand-card-sheen {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(160deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 45%);
        z-index: 1;
        pointer-events: none;
    }

    .brand-card-content {
        position: relative;
        z-index: 2;
        height: 100%;
        padding: 40rpx 44rpx;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        box-sizing: border-box;
    }

    .brand-card-top {
        display: flex;
        align-items: center;
        gap: 14rpx;

        .brand-logo {
            width: 52rpx;
            height: 52rpx;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.12);
            border: 2rpx solid rgba(239, 224, 185, 0.25);
        }

        .brand-name-text {
            font-size: 30rpx;
            font-weight: bold;
            color: #EFE0B9;
            letter-spacing: 1rpx;
        }
    }

    .brand-card-main {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6rpx;

        .points-value {
            font-family: Alimama Agile VF;
            font-size: 84rpx;
            font-weight: bold;
            line-height: 84rpx;
            color: #EFE0B9;
            letter-spacing: 2rpx;
        }

        .points-label {
            font-size: 22rpx;
            color: rgba(239, 224, 185, 0.6);
            letter-spacing: 2rpx;
        }
    }

    .brand-card-total {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 24rpx;
        color: rgba(239, 224, 185, 0.65);

        .brand-card-total-num {
            font-weight: bold;
            color: rgba(239, 224, 185, 0.88);
        }
    }
}

.brand-dots {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 12rpx;
    padding: 20rpx 0 4rpx 0;

    .brand-dot {
        width: 12rpx;
        height: 12rpx;
        border-radius: 50%;
        background: rgba(34, 34, 34, 0.18);
        transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);

        &.brand-dot-active {
            width: 36rpx;
            border-radius: 6rpx;
            background: #C67C5C;
        }
    }
}

.function-buttons {
    display: flex;
    justify-content: space-around;
    padding: 32rpx;
    color: #EFE0B9;

    margin-top: 1rpx;

    .function-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16rpx;

        .function-icon {
            width: 96rpx;
            height: 96rpx;
            border-radius: 24rpx;
            opacity: 0.9;
            /* 渐变黑 */
            background: linear-gradient(317deg, #3F3F3F 1%, #222222 81%);
            border-radius: 24rpx;
            color: #EFE0B9;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;

            // &.scan-icon {
            //     /* 扫码图标特殊样式 - 渐变金色背景 */
            //     background: linear-gradient(135deg, #C67C5C 0%, #C67A4E 100%);
            //     box-shadow: 0 4rpx 12rpx rgba(221, 133, 96, 0.3);
            // }

            .badge {
                position: absolute;
                top: -8rpx;
                right: -8rpx;
                background: #ff4444;
                color: #fff;
                border-radius: 50%;
                width: 32rpx;
                height: 32rpx;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 20rpx;
                font-weight: bold;
                line-height: 1;
                min-width: 32rpx;
                box-sizing: border-box;
            }
        }

        .function-text {
            font-size: 24rpx;
            color: #666;
        }
    }
}

/* 商城小程序跳转 Banner 样式 */
.shop-banner {
    margin: 0 32rpx 24rpx 32rpx;
    border-radius: 16rpx;
    overflow: hidden;
    box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
    transition: all 0.3s ease;

    &:active {
        transform: scale(0.98);
        box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.12);
    }

    .shop-banner-img {
        width: 100%;
        display: block;
    }
}

.mall-section {
    margin-top: 12rpx;
    background: #fff;
    padding: 0 32rpx 32rpx 32rpx;



    .mall-header {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        padding: 22rpx 0 12rpx 0;
        border-bottom: 2rpx solid #ccc;
        margin-bottom: 22rpx;

        .mall-title {
            font-size: 36rpx;
            font-weight: bold;
            color: #222;
            line-height: 1.2;
        }

        .mall-actions {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 8rpx;

            .mall-update {
                font-size: 20rpx;
                color: #252525;
            }




        }

        .sort-button-container {
            display: flex;
            flex-direction: row;
            height: 40rpx;
            justify-content: flex-end;
            align-items: flex-end;
            margin: 22rpx 0;


            .sort-button {
                display: flex;
                align-items: center;
                justify-content: center;
                flex-direction: row;
                font-size: 26rpx;
                line-height: 32rpx;
                color: #C67C5C;

                .score-sort-icons {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    margin-left: 10rpx;
                    font-size: 14rpx;
                    line-height: 14rpx;


                }
            }
        }
    }

    .search-container {
        padding: 20rpx 0;

        .search-box {
            display: flex;
            align-items: center;
            background: #f5f5f5;
            border-radius: 30rpx;
            padding: 12rpx 24rpx;

            .search-icon {
                margin-right: 12rpx;
            }

            .search-input {
                flex: 1;
                background: transparent;
                border: none;
                outline: none;
                font-size: 28rpx;
                color: #333;
            }

            .clear-icon {
                margin-left: 12rpx;
            }
        }
    }

    .goods-grid {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;

        .goods-item {
            width: 330rpx;
            background: #fff;
            border-radius: 12rpx;
            overflow: hidden;
            margin-bottom: 24rpx;
            position: relative;
            box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);

            .goods-item-inner {
                width: 100%;
                position: relative;
            }

            .goods-delivery-tag {
                position: absolute;
                top: 12rpx;
                left: 12rpx;
                z-index: 2;
                padding: 4rpx 14rpx;
                border-radius: 20rpx;
                background: rgba(198, 124, 92, 0.9);
                color: #fff;
                font-size: 20rpx;
                line-height: 1.4;

                &.is-express {
                    background: rgba(127, 168, 118, 0.9);
                }
            }

            .goods-img {
                width: 100%;
                height: 330rpx;
                object-fit: cover;
            }

            .goods-info {
                padding: 16rpx;
                padding-bottom: 36rpx;

                .goods-title {
                    font-size: 28rpx;
                    font-weight: bold;
                    color: #222;
                    margin-bottom: 12rpx;
                    line-height: 1.1;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    // min-height: 78rpx;
                }

                .goods-points {
                    display: flex;
                    align-items: center;
                    gap: 4rpx;
                    color: #C67C5C;
                    font-size: 26rpx;
                    font-weight: bold;
                    margin-bottom: 8rpx;
                }

                .goods-price-row {
                    display: flex;
                    align-items: center;

                    .goods-price {
                        font-size: 24rpx;
                        color: #999;
                    }

                    .goods-price-value {
                        text-decoration: line-through;
                    }
                }
            }

            .cart-btn {
                position: absolute;
                bottom: 16rpx;
                right: 16rpx;
                width: 54rpx;
                height: 54rpx;
                border-radius: 50%;
                background: rgba(221, 133, 96, 0.9);
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 2rpx 8rpx rgba(221, 133, 96, 0.2);
                transition: all 0.3s ease;
                z-index: 10;

                &:active {
                    transform: scale(0.92);
                    background: rgba(221, 133, 96, 1);
                    box-shadow: 0 1rpx 4rpx rgba(221, 133, 96, 0.3);
                }
            }
        }
    }
}

/* 营销海报遮罩弹窗样式 */
.poster-modal {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
    transition: background-color 0.4s ease;
    backdrop-filter: blur(0px);

    &.poster-modal-show {
        background: rgba(0, 0, 0, 0.8);
        backdrop-filter: blur(8rpx);
    }
}

.poster-modal-content {
    width: 100%;
    height: 100%;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transform: scale(0.8);
    transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94);

    &.poster-content-show {
        opacity: 1;
        transform: scale(1);
    }
}

.poster-swiper {
    width: 100%;
    height: 870rpx;
    display: flex;
    align-items: center;
}

.poster-card {
    margin: 0 auto;
    overflow: hidden;
    transition: all 0.3s ease;
    transform: scale(0.9);
    opacity: 0.7;
    border-radius: 16rpx;

    &.poster-card-active {
        transform: scale(1);
        opacity: 1;
        box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.3);
    }
}

.poster-image {
    width: 100%;
    height: 100%;
    transition: transform 0.3s ease;
    border-radius: 16rpx;
}

.poster-close-btn {
    position: absolute;
    bottom: 180rpx;
    left: 50%;
    transform: translateX(-50%) translateY(60rpx);
    z-index: 10001;
    opacity: 0;
    transition: all 0.4s ease;

    &.close-btn-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
        animation: bounceIn 0.6s ease-out 0.3s forwards;
    }
}

.close-btn-bg {
    width: 80rpx;
    height: 80rpx;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    // backdrop-filter: blur(10rpx);
    // background: rgba(0, 0, 0, 0.4);
    transition: all 0.3s ease;

    &:active {
        transform: scale(0.9) rotate(90deg);
        // background: rgba(0, 0, 0, 0.6);
    }
}

/* 海报动画关键帧 */
@keyframes bounceIn {
    0% {
        transform: translateX(-50%) translateY(60rpx) scale(0.6);
        opacity: 0.5;
    }

    50% {
        transform: translateX(-50%) translateY(-10rpx) scale(1.1);
        opacity: 0.8;
    }

    100% {
        transform: translateX(-50%) translateY(0) scale(1);
        opacity: 1;
    }
}

/* 会员码弹窗样式 */
.member-qr-modal {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    transition: background-color 0.3s ease;
    backdrop-filter: blur(0px);

    &.member-modal-show {
        background: rgba(0, 0, 0, 0.5);
        backdrop-filter: blur(4rpx);
    }
}

.member-qr-content {
    width: 560rpx;
    background: #fff;
    border-radius: 16rpx;
    padding: 48rpx 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
    opacity: 0;
    transform: scale(0.8) translateY(40rpx);
    transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);

    &.member-content-show {
        opacity: 1;
        transform: scale(1) translateY(0);
    }
}

.member-qr-close {
    position: absolute;
    top: 24rpx;
    right: 24rpx;
    padding: 8rpx;
    opacity: 0;
    transform: translateX(20rpx) rotate(-90deg);
    transition: all 0.3s ease;

    &.member-close-show {
        opacity: 1;
        transform: translateX(0) rotate(0deg);
        animation: memberCloseIn 0.4s ease-out 0.15s forwards;
    }

    &:active {
        transform: scale(0.9) rotate(90deg);
    }
}

.member-avatar {
    width: 120rpx;
    height: 120rpx;
    border-radius: 50%;
    overflow: hidden;
    margin-bottom: 24rpx;
    background: #f0f0f0;
    opacity: 0;
    transform: scale(0.6) translateY(30rpx);
    transition: all 0.4s ease;

    &.member-avatar-show {
        opacity: 1;
        transform: scale(1) translateY(0);
        animation: memberAvatarBounce 0.6s ease-out 0.1s forwards;
    }
}

.avatar-img {
    width: 100%;
    height: 100%;
    transition: transform 0.3s ease;
}

.member-info {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-bottom: 32rpx;
    opacity: 0;
    transform: translateY(20rpx);
    transition: all 0.3s ease;

    &.member-info-show {
        opacity: 1;
        transform: translateY(0);
        animation: memberInfoSlideIn 0.5s ease-out 0.2s forwards;
    }
}

.member-name-modal {
    font-size: 32rpx;
    font-weight: bold;
    color: #333;
    margin-bottom: 8rpx;
    opacity: 0;
    transform: translateX(-20rpx);
    animation: none;

    .member-info-show & {
        animation: memberTextSlideIn 0.4s ease-out 0.25s forwards;
    }
}

.member-type {
    font-size: 24rpx;
    color: #C67C5C;
    background: rgba(221, 133, 96, 0.1);
    padding: 8rpx 16rpx;
    border-radius: 20rpx;
    opacity: 0;
    transform: translateX(20rpx);
    animation: none;

    .member-info-show & {
        animation: memberTextSlideIn 0.4s ease-out 0.35s forwards;
    }
}

.qr-code-area {
    width: 240rpx;
    height: 240rpx;
    background: #f8f8f8;
    border-radius: 12rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 32rpx;
    overflow: hidden;
    opacity: 0;
    transform: scale(0.7) rotateY(180deg);
    transition: all 0.4s ease;

    &.qr-code-show {
        opacity: 1;
        transform: scale(1) rotateY(0deg);
        animation: memberQRFlip 0.7s ease-out 0.3s forwards;
    }
}

.member-qr-code {
    width: 200rpx;
    height: 200rpx;
    transition: transform 0.3s ease;
}

.qr-tip {
    font-size: 24rpx;
    color: #999;
    text-align: center;
    line-height: 1.4;
    opacity: 0;
    transform: translateY(20rpx);
    transition: all 0.3s ease;

    &.qr-tip-show {
        opacity: 1;
        transform: translateY(0);
        animation: memberTipFadeIn 0.4s ease-out 0.5s forwards;
    }
}

/* 会员码弹窗动画关键帧 */
@keyframes memberCloseIn {
    0% {
        opacity: 0;
        transform: translateX(20rpx) rotate(-90deg) scale(0.5);
    }

    50% {
        transform: translateX(-5rpx) rotate(45deg) scale(1.1);
    }

    100% {
        opacity: 1;
        transform: translateX(0) rotate(0deg) scale(1);
    }
}

@keyframes memberAvatarBounce {
    0% {
        opacity: 0;
        transform: scale(0.6) translateY(30rpx);
    }

    50% {
        opacity: 0.8;
        transform: scale(1.1) translateY(-10rpx);
    }

    70% {
        transform: scale(0.95) translateY(5rpx);
    }

    100% {
        opacity: 1;
        transform: scale(1) translateY(0);
    }
}

@keyframes memberInfoSlideIn {
    0% {
        opacity: 0;
        transform: translateY(20rpx);
    }

    100% {
        opacity: 1;
        transform: translateY(0);
    }
}

@keyframes memberTextSlideIn {
    0% {
        opacity: 0;
        transform: translateX(-20rpx);
    }

    100% {
        opacity: 1;
        transform: translateX(0);
    }
}

@keyframes memberQRFlip {
    0% {
        opacity: 0;
        transform: scale(0.7) rotateY(180deg);
    }

    50% {
        opacity: 0.6;
        transform: scale(1.05) rotateY(90deg);
    }

    100% {
        opacity: 1;
        transform: scale(1) rotateY(0deg);
    }
}

@keyframes memberTipFadeIn {
    0% {
        opacity: 0;
        transform: translateY(20rpx);
    }

    100% {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>