<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="member-page" :class="{ 'expert-mode': mode.isExpertMode, 'has-mode-toggle': isExpert }">
        <!-- 入口 loading：判断完成前仅显示 loading，避免先渲染首页内容 -->
        <view v-if="entryLoading" class="entry-loading">
            <view class="entry-loading__spinner">
                <uni-icons type="loop" size="40" :color="THEME.primary" />
            </view>
        </view>

        <!-- 首页主体内容：判断完成（有品牌积分账户）后才渲染 -->
        <template v-if="!entryLoading">
        <!-- 模式切换圆形扩散遮罩：从美容师圆钮位置放大铺满全屏后淡出，掩盖整体换肤的突变 -->
        <view class="mode-reveal" :class="{ playing: revealPlaying, reverse: revealTarget === 'user' }"
            :style="revealStyle"></view>
        <!-- 顶部导航 -->
        <view class="header">
            <!-- <view class="header-left">
                <uni-icons type="back" size="24" color="#222" @click="goBack" />
            </view> -->
            <text class="title">{{ mode.isExpertMode ? '美容师商城' : '积分商城' }}</text>
            <view class="header-right"></view>
        </view>

        <!-- 美容师模式开关（仅美容师身份渲染）：右下角悬浮圆钮，点亮=美容师模式，熄灭=用户模式 -->
        <!-- 文案/图标展示点击后将切换到的目标模式：用户模式显示「美容师」，美容师模式显示「用户」 -->
        <view class="mode-toggle" v-if="isExpert" :class="{ lit: mode.isExpertMode }"
            @click="switchMode(mode.isExpertMode ? 'user' : 'expert')">
            <uni-icons :type="mode.isExpertMode ? 'person' : 'gift'" size="20"
                :color="mode.isExpertMode ? '#FFFFFF' : THEME.text3" />
            <text>{{ mode.isExpertMode ? '用户' : '美容师' }}</text>
        </view>

        <!-- 积分卡片：无品牌积分账户时展示登录/扫码引导；有积分账户时展示品牌积分卡 -->
        <view class="member-card">
            <!-- 无品牌积分账户（未登录 / 登录但无积分账户）：顶部卡片展示引导，点击进登录/扫码页 -->
            <view v-if="!canViewGoods" class="member-login-guide" @click="onLockedGoodsClick">
                <view class="login-guide-content">
                    <view class="login-guide-text">
                        <text class="login-guide-title">{{ lockedGoodsTitle }}</text>
                        <text class="login-guide-desc">{{ lockedGoodsDesc }}</text>
                    </view>
                    <!-- 顶部卡片引导按钮：未登录→立即登录；已登录但无品牌积分账户→去扫码 -->
                    <view class="login-guide-button"><text>{{ lockedGoodsBtn }}</text></view>
                </view>
            </view>

            <!-- 已登录且有品牌积分账户：品牌积分卡片横滑（美容师模式仅展示有美容师账户的品牌） -->
            <swiper v-else class="brand-swiper" :current="brand.currentBrandIndex"
                :indicator-dots="false" :duration="400" :previous-margin="'32rpx'" :next-margin="'32rpx'"
                @change="onBrandChange" style="width: 100%; height: 380rpx;">
                <swiper-item v-for="(acc, idx) in brand.effectiveAccounts" :key="acc.brandId"
                    class="brand-swiper-item"
                    style="display:flex;align-items:center;justify-content:center;background:transparent;">
                    <view class="brand-card" :class="{ 'brand-card-active': idx === brand.currentBrandIndex }"
                        :style="{ background: brandTheme(idx).bg }">
                        <view class="brand-card-glow" :style="{ background: brandTheme(idx).glow }"></view>
                        <view class="brand-card-sheen"></view>
                        <view class="brand-card-content">
                            <!-- 美容师模式角标：半透明金玻璃，轻量提示当前展示销售积分 -->
                            <view class="expert-badge" v-if="mode.isExpertMode">
                                <view class="badge-dot"></view>
                                <text>美容师模式</text>
                            </view>
                            <view class="brand-card-top">
                                <image v-if="acc.brandLogo" :src="acc.brandLogo" class="brand-logo" />
                                <text class="brand-name-text">{{ acc.brandName || '品牌积分' }}</text>
                            </view>
                            <view class="brand-card-main">
                                <text class="points-value">{{ mode.isExpertMode ? acc.salePoints : acc.currentPoints }}</text>
                                <text class="points-label">{{ mode.isExpertMode ? '可用销售积分' : '可用积分' }}</text>
                            </view>
                            <view class="brand-card-total">
                                <text>{{ mode.isExpertMode ? '累计销售积分' : '累计积分' }}</text>
                                <text class="brand-card-total-num">{{ mode.isExpertMode ? acc.totalSalePoints : acc.totalPoints }}</text>
                            </view>
                        </view>
                    </view>
                </swiper-item>
            </swiper>
        </view>



        <!-- 品牌切换指示点（生效品牌多于1个时显示，提示可左右滑动） -->
        <view class="brand-dots" v-if="brand.effectiveAccounts.length > 1">
            <view v-for="(acc, idx) in brand.effectiveAccounts" :key="acc.brandId" class="brand-dot"
                :class="{ 'brand-dot-active': idx === brand.currentBrandIndex }"
                @click="switchBrandByDot(idx)"></view>
        </view>

        <!-- 功能按钮区 -->
        <view class="function-buttons">

            <view class="function-item" @click="goOrders">
                <view class="function-icon">
                    <uni-icons type="shop" size="30" color="#FFFFFF" />
                    <view class="badge" v-if="orderBadgeCount > 0">{{ orderBadgeCount }}</view>
                </view>
                <text class="function-text">订单中心</text>
            </view>
            <!-- 购物车入口（暂注释：购物车功能暂隐藏，需恢复时放开本块） -->
            <!--
            <view class="function-item" @click="goShoppingCart">
                <view class="function-icon">
                    <uni-icons type="cart" size="30" :color="THEME.darkGold" />
                    <view class="badge" v-if="cartBadgeCount > 0">{{ cartBadgeCount }}</view>
                </view>
                <text class="function-text">购物车</text>
            </view>
            -->
            <view class="function-item" @click="goScoreDetail">
                <view class="function-icon">
                    <uni-icons fontFamily="CustomFont" size="25" color="#FFFFFF">{{ '\ue70c' }}</uni-icons>
                    <view class="badge" v-if="pointBadgeCount > 0">{{ pointBadgeCount }}</view>
                </view>
                <text class="function-text">积分明细</text>
            </view>
            <view class="function-item" @click="goService">
                <view class="function-icon">
                    <uni-icons type="headphones" size="30" color="#FFFFFF" />
                    <view class="badge" v-if="serviceBadgeCount > 0">{{ serviceBadgeCount }}</view>
                </view>
                <text class="function-text">专属客服</text>
            </view>
            <view class="function-item" @click="goScanVerify">
                <view class="function-icon scan-icon">
                    <uni-icons type="scan" size="32" color="#FFFFFF" />
                </view>
                <text class="function-text">扫码验真</text>
            </view>
            <view class="function-item" @click="goEdit">
                <view class="function-icon">
                    <uni-icons type="person" size="30" color="#FFFFFF" />
                </view>
                <text class="function-text">个人信息</text>
            </view>
        </view>

        <!-- 商城小程序跳转 Banner -->
        <view class="shop-banner" v-if="conf.conf?.shopBannerImg" @click="goToShop">
            <image class="shop-banner-img" :src="conf.conf.shopBannerImg" mode="widthFix" />
        </view>

        <!-- 积分商城区域：有账户显示礼品列表；无账户以纯文案占位，保持页面平衡 -->
        <view class="mall-section">
            <template v-if="canViewGoods">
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
                                :color="sortOrder === 'ASC' ? THEME.primary : THEME.text4">{{
                                    '\ue643' }}</uni-icons>
                            <uni-icons fontFamily="CustomFont" size="14"
                                :color="sortOrder === 'DESC' ? THEME.primary : THEME.text4">{{
                                    '\ue644' }}</uni-icons>
                        </view>
                    </view>

                </view>

            </view>

            <!-- 搜索框 -->
            <view class="search-container">
                <view class="search-box">
                    <uni-icons type="search" size="20" :color="THEME.text3" class="search-icon" />
                    <input class="search-input" placeholder="搜索商城礼品" v-model="searchKeyword" @input="onSearchInput" />
                    <uni-icons v-if="searchKeyword" type="clear" size="20" :color="THEME.text3" class="clear-icon"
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
                                <uni-icons fontFamily="CustomFont" size="14" :color="THEME.primary">{{ '\ue70c' }}</uni-icons>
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
            </template>

            <!-- 无品牌积分账户：礼盒预告占位——纯视觉礼盒卡 + 网格下方空态文案，明确是「预告」而非加载中 -->
            <view v-else class="goods-hint">
                <view class="mystery-grid">
                    <view class="mystery-card" v-for="i in 4" :key="i">
                        <view class="mystery-img" :class="{ 'is-alt': i % 2 === 0 }">
                            <view class="mystery-icon-ring">
                                <uni-icons type="gift" size="26" :color="THEME.primary" />
                            </view>
                        </view>
                    </view>
                </view>
                <view class="mystery-caption">
                    <text class="caption-main">隐藏好礼等你揭晓</text>
                    <text class="caption-sub">揭晓后即可用积分兑换</text>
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
                    <uni-icons type="close" size="28" :color="THEME.text3" />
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
import { useThemeStore } from "/@/cool/store/theme";
import { computed, onMounted, reactive, ref } from 'vue';
import { router, useCool, usePager } from '/@/cool';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import ScoreDialog from './components/ScoreDialog.vue';
import { useConfStore } from '/@/cool/store/conf';
import { useBrandStore } from '/@/cool/store/brand';
import { useModeStore } from '/@/cool/store/mode';
import { storage } from '/@/cool/utils';
import { THEME, brandCardTheme } from '/@/styles/theme';

const themeStore = useThemeStore();

const score = ref(404);

const sortType = ref('costPoints');
const showScoreSort = ref(false);
const showCategory = ref(false);
const sortOrder = ref<'ASC' | 'DESC'>('DESC');
const { service } = useCool();
const { onRefresh, list } = usePager();
const user = useUserStore();
const brand = useBrandStore();
const mode = useModeStore();
// 美容师身份（控制首页「美容师」模式切换入口显隐）
const isExpert = computed(() => (user.info as any)?.identity === 'expert');

// 礼品列表可见性：需登录且当前模式有生效品牌账户才可查看（美容师模式仅计有美容师账户的品牌）
const canViewGoods = computed(() => !!(user.token && brand.effectiveAccounts.length > 0));
// 锁定态引导文案：未登录 → 登录；已登录无生效品牌账户 → 去扫码（文案随模式区分积分类型）
const lockedGoodsTitle = computed(() =>
    user.token
        ? (mode.isExpertMode ? '尚未开通品牌销售积分账户' : '尚未开通品牌积分账户')
        : '登录后查看礼品列表'
);
const lockedGoodsDesc = computed(() =>
    user.token
        ? (mode.isExpertMode
            ? '扫码验真领取销售奖励，即可兑换美容师礼品'
            : '每件正品都藏着一份惊喜，扫码验真开启好礼兑换')
        : '登录并完成扫码验真，即可查看积分礼品'
);
const lockedGoodsBtn = computed(() => (user.token ? '去扫码' : '立即登录'));
// 锁定态点击：未登录去登录，已登录无账户去扫码验真
function onLockedGoodsClick() {
    if (user.token) {
        goScanVerify();
    } else {
        goLogin();
    }
}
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

    // 无品牌积分账户：不请求礼品列表，首页礼品区显示登录/扫码引导
    if (!canViewGoods.value) {
        next(
            Promise.resolve({
                list: [],
                pagination: { page: data.page, size: data.size, total: 0, pageCount: 0 },
            })
        );
        return;
    }

    const brandId = brand.currentBrandId;
    next(service.goods.goods.page({
        ...data,
        status: 1,
        brandId,
        // 礼品随浏览模式切换：用户模式展示普通礼品（0），美容师模式展示美容师礼品（1）
        targetType: mode.isExpertMode ? 1 : 0,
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

// 入口 loading：数据加载完成前用遮罩覆盖，避免首页占位内容先露出
const entryLoading = ref(true);

onShow(async () => {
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
        // 持久化的美容师模式仅对美容师身份有效：身份变化（后台禁用/切换账号）时回落用户模式
        mode.syncIdentity((user.info as any)?.identity);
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
            // 从其他小程序跳转过来，有指定的品牌。
            // 注意：不在此自动创建品牌账户——账户只允许在「扫码领取积分」或「后台创建客户」时落库，
            // 未开通该品牌账户时保持现有账户不变（不会再出现 0 分空账户）。
            const targetId = pendingBrandId.value;

            // 初始化品牌并切换到指定品牌卡片（当前模式生效列表中有该品牌才切换，无则保持默认选中第一个）
            brand.initBrand(accounts);
            const targetIdx = brand.effectiveAccounts.findIndex((a: any) => a.brandId === targetId);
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
            console.error('[入口] 首页数据加载失败:', e);
        }
    }

    // 无账户用户（未登录 / 登录但无品牌积分账户）直接停留在商城首页，
    // 顶部卡片展示"扫码验真开启好礼兑换"引导；不再自动跳转到扫码验真页。
    entryLoading.value = false;

    refresh({
    });


})
onLoad(async () => {
    await conf.getConf();
    // 提前加载用户信息与品牌积分账户，避免顶部积分卡先渲染占位再刷新。
    // 无账户用户（未登录 / 登录但无品牌积分账户）也直接展示商城首页，
    // 顶部卡片展示"扫码验真开启好礼兑换"引导；不再强制引导到扫码验真页。
    try {
        if (user.token && !user.info?.id) {
            await user.get();
        }
        // 恢复持久化模式：非美容师身份回落用户模式（防首帧按错误模式渲染）
        mode.syncIdentity((user.info as any)?.identity);
        if (user.token) {
            const acc = await service.user.account.listByUserId({ userId: user.info?.id });
            brand.setBrandAccounts(acc);
        }
    } catch (e) {
        console.error('[入口] 品牌积分账户加载失败，按未登录展示首页:', e);
    }
    // 关闭 loading 展示首页
    entryLoading.value = false;
})

defineExpose({
    refresh,
});

// 品牌卡片主题：色板与取色逻辑下沉至 /@/styles/theme.ts 共享，这里仅按当前模式做薄封装
function brandTheme(idx: number) {
    return brandCardTheme(idx, mode.isExpertMode);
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
// ===== 模式切换圆形扩散动画 =====
const revealPlaying = ref(false);
const revealTarget = ref<'user' | 'expert'>('expert');
// 扩散圆心（视口 px 坐标），默认屏幕右下角（美容师圆钮常驻位置附近）
const revealPos = ref({ x: 0, y: 0 });

// 遮罩定位：4000rpx 大圆的左上角 = 圆心坐标 - 半径（半径需 ≥ 圆钮到屏幕最远角的对角距离）
const revealStyle = computed(() => {
    const r = uni.upx2px(2000);
    return {
        left: (revealPos.value.x - r) + 'px',
        top: (revealPos.value.y - r) + 'px',
    };
});

// 切换浏览模式（美容师圆钮触发）：圆钮位置圆形放大铺满全屏 → 覆盖瞬间换肤 → 淡出露出新主题
// 原「美容师商城」独立页已收编进首页
function switchMode(target: 'user' | 'expert') {
    if (mode.mode === target || revealPlaying.value) return;
    revealTarget.value = target;
    // 以美容师圆钮中心为扩散原点
    uni.createSelectorQuery()
        .select('.mode-toggle')
        .boundingClientRect((rect: any) => {
            if (rect) {
                revealPos.value = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            } else {
                // 兜底：取不到按钮位置时以屏幕右下角为原点
                const info = uni.getSystemInfoSync();
                revealPos.value = { x: info.windowWidth, y: info.windowHeight };
            }
            // 启动扩散动画（放大 450ms + 淡出 350ms）
            revealPlaying.value = true;
            // 约 450ms 圆铺满全屏（页面被完全遮住）时切换模式换肤，淡出后露出的已是新主题
            setTimeout(() => {
                mode.setMode(target);
                // 当前品牌若不在新模式生效列表中（无美容师账户），回落第一个生效品牌
                brand.revalidateSelection();
                // 清空搜索词，避免上一模式的搜索过滤影响新模式列表
                searchKeyword.value = '';
                refresh({ page: 1, keyWord: '' });
                loadPosters(false);
            }, 450);
            // 动画结束后复位遮罩
            setTimeout(() => {
                revealPlaying.value = false;
            }, 850);
        })
        .exec();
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
    // 跳转到产品详情页，传递商品id；美容师模式带 scene=expert，兑换链路走销售积分池
    uni.navigateTo({
        url: `/pages/goods/detail?id=${item.id}${mode.isExpertMode ? '&scene=expert' : ''}`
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
    // 首页顶部铺品牌氛围渐变（随品牌主题换色，rgba 走 --app-color-primary-rgb 运行时变量），
    // 向下淡出为纯白与礼品区衔接；expert 模式由下方换肤整体覆盖
    background: linear-gradient(
        180deg,
        rgba(var(--app-color-primary-rgb), 0.16) 0rpx,
        rgba(var(--app-color-primary-rgb), 0.07) 520rpx,
        rgba(var(--app-color-primary-rgb), 0.02) 860rpx,
        #ffffff 1180rpx
    );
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
    background: $app-bg-card;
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
    // 透明底：透出整页品牌氛围渐变（expert 模式同此，标题色由下方 expert 覆盖为金）
    background: transparent;
    position: relative;
    transition: background 0.4s ease;

    .header-left {
        display: flex;
        align-items: center;
        width: 80rpx;
    }

    .title {
        font-size: $app-font-title;
        font-weight: bold;
        color: $app-color-primary-dark; // 标题随品牌主题转品牌深色
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
        transition: color 0.4s ease;
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 16rpx;
        width: 80rpx;
        justify-content: flex-end;
    }
}

// 美容师模式开关（仅美容师身份渲染）：右下角悬浮圆钮，半透明毛玻璃
// 点亮态 = 美容师模式（紫金渐变 + 光晕 + 反白）；熄灭态 = 用户模式（低调半透明暖白）
.mode-toggle {
    position: fixed;
    right: 32rpx;
    bottom: calc(20rpx + env(safe-area-inset-bottom));
    z-index: 100;
    width: 108rpx;
    height: 108rpx;
    border-radius: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4rpx;
    // 半透明暖白毛玻璃，背景可透出
    background: rgba(255, 252, 248, 0.6);
    backdrop-filter: blur(12px);
    border: 1rpx solid rgba(255, 255, 255, 0.5);
    box-shadow: 0 6rpx 24rpx rgba(36, 26, 56, 0.14);
    transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
    box-sizing: border-box;

    text {
        font-size: $app-font-caption;
        color: $app-text-3; // 原暖灰 #9a938a 归一为辅助文字色
        letter-spacing: 1rpx;
        white-space: nowrap;
        transition: color 0.35s ease;
    }

    // 点亮：半透明紫金渐变、外发光、反白文字
    &.lit {
        // 紫端主色归 $app-color-expert；渐变深端 #6b4494 无对应 token，保留原值
        background: linear-gradient(135deg, rgba($app-color-expert, 0.88) 0%, rgba(107, 68, 148, 0.88) 100%);
        border-color: rgba($app-dark-gold, 0.45);
        box-shadow: 0 6rpx 24rpx rgba($app-color-expert, 0.45), 0 0 20rpx rgba($app-color-expert, 0.35);

        text {
            color: #fff;
            font-weight: bold;
        }
    }
}

// 模式切换圆形扩散遮罩：从美容师圆钮放大铺满全屏后淡出，掩盖整体换肤的突变
.mode-reveal {
    position: fixed;
    width: 4000rpx;
    height: 4000rpx;
    border-radius: 50%;
    z-index: 9980; // 盖住页面内容与悬浮控件，低于入口 loading（9999）
    pointer-events: none;
    visibility: hidden;
    opacity: 0;
    transform: scale(0);
    // 切到美容师模式：深紫自圆钮涌出（换肤动画专用夜色，无对应 token，保留原值）
    background: radial-gradient(circle, #3a2c5c 0%, #241a38 70%);

    // 切回用户模式：暖白涌出冲掉深紫
    &.reverse {
        background: radial-gradient(circle, #ffffff 0%, #f6f2ea 80%);
    }

    &.playing {
        visibility: visible;
        animation: mode-reveal-grow 0.45s ease-in forwards,
            mode-reveal-fade 0.35s ease-out 0.45s forwards;
    }
}

// 扩散：圆钮处 scale 0 → 铺满全屏
@keyframes mode-reveal-grow {
    from {
        transform: scale(0);
        opacity: 1;
    }

    to {
        transform: scale(1);
        opacity: 1;
    }
}

// 覆盖后淡出，露出已换肤的新主题
@keyframes mode-reveal-fade {
    from {
        opacity: 1;
    }

    to {
        opacity: 0;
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
    border-radius: $app-radius-lg; // 积分大卡归 $app-radius-lg
    color: $app-dark-gold;
    overflow: hidden;
    box-sizing: border-box;

    // 未登录引导样式（与品牌积分卡 brand-card 一致的圆角）
    .member-login-guide {
        position: absolute;
        top: 0;
        left: 32rpx;
        right: 32rpx;
        width: auto;
        height: 100%;
        border-radius: $app-radius-lg;
        // 光泽层保留，底渐变归品牌暗色卡 token
        background:
            linear-gradient(160deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 50%),
            $app-gradient-card-warm;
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

            .login-guide-text {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 8rpx;

                .login-guide-title {
                    font-size: $app-font-title;
                    font-weight: bold;
                    color: $app-dark-gold;
                }

                .login-guide-desc {
                    font-size: $app-font-caption;
                    color: rgba($app-dark-gold, 0.7);
                }
            }

            .login-guide-button {
                margin-top: 12rpx;
                padding: 16rpx 48rpx;
                background: $app-gradient-primary;
                border-radius: $app-radius-pill; // 一切按钮胶囊
                box-shadow: $app-shadow-primary;
                transition: all 0.3s ease;

                text {
                    font-size: $app-font-body-lg;
                    color: $app-text-inverse;
                    font-weight: bold;
                }

                &:active {
                    transform: scale(0.95);
                    box-shadow: 0 2rpx 8rpx rgba($app-color-primary-rgb, 0.4);
                }
            }
        }
    }

    // 已登录状态样式



    // 无积分账户卡片上的扫码验真引导行（未登录 或 已登录但无品牌积分账户时展示）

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
    border-radius: $app-radius-lg; // 积分大卡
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

    // 美容师模式角标：半透明金玻璃 pill，融入深色卡片不突兀
    .expert-badge {
        position: absolute;
        top: 24rpx;
        right: 28rpx;
        display: flex;
        align-items: center;
        gap: 8rpx;
        height: 40rpx;
        padding: 0 16rpx;
        border-radius: $app-radius-pill;
        background: rgba($app-dark-gold, 0.14);
        border: 1rpx solid rgba($app-dark-gold, 0.28);
        box-sizing: border-box;

        // 亮灯小圆点：呼应右下角开关的点亮态
        .badge-dot {
            width: 8rpx;
            height: 8rpx;
            border-radius: 50%;
            // 点亮灯点专用亮金，无对应 token，保留原值
            background: #FFD86B;
            box-shadow: 0 0 6rpx rgba(255, 216, 107, 0.8);
        }

        text {
            font-size: $app-font-caption;
            line-height: 40rpx;
            color: rgba($app-dark-gold, 0.9);
            letter-spacing: 1rpx;
        }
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
            border: 2rpx solid rgba($app-dark-gold, 0.25);
        }

        .brand-name-text {
            font-size: $app-font-title;
            font-weight: bold;
            color: $app-dark-gold;
            letter-spacing: 1rpx;
        }
    }

    .brand-card-main {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6rpx;

        .points-value {
            font-family: $app-font-number;
            font-size: $app-font-display-hero;
            font-weight: bold;
            line-height: $app-font-display-hero;
            color: $app-dark-gold;
            letter-spacing: 2rpx;
        }

        .points-label {
            font-size: $app-font-caption;
            color: $app-dark-gold-dim;
            letter-spacing: 2rpx;
        }
    }

    .brand-card-total {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: $app-font-caption;
        color: rgba($app-dark-gold, 0.65);

        .brand-card-total-num {
            font-family: $app-font-number;
            font-weight: bold;
            color: rgba($app-dark-gold, 0.88);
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
        background: rgba($app-text-1, 0.18);
        transition: all 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);

        &.brand-dot-active {
            width: 36rpx;
            border-radius: $app-radius-pill; // 保持胶囊形态（等效原 6rpx 半高圆角）
            background: $app-color-primary;
        }
    }
}

.function-buttons {
    display: flex;
    justify-content: space-around;
    padding: 32rpx;

    margin-top: 1rpx;

    .function-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16rpx;

        .function-icon {
            width: 96rpx;
            height: 96rpx;
            border-radius: $app-radius-md; // 卡片圆角归档（原 24rpx）
            /* 图标底随品牌主题：主 CTA 同款品牌渐变 + 品牌投影（黑金点缀退役，
               与美容师模式"图标底随主题换色"的做法对齐；白色图标由模板绑定） */
            background: $app-gradient-primary;
            box-shadow: $app-shadow-primary;
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;

            // &.scan-icon {
            //     /* 扫码图标特殊样式 - 渐变金色背景 */
            //     background: $app-gradient-primary;
            //     box-shadow: $app-shadow-primary;
            // }

            .badge {
                position: absolute;
                top: -8rpx;
                right: -8rpx;
                background: $app-color-badge; // 角标红（唯一高饱和红）
                color: #fff;
                border-radius: 50%;
                width: 32rpx;
                height: 32rpx;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: $app-font-caption;
                font-weight: bold;
                line-height: 1;
                min-width: 32rpx;
                box-sizing: border-box;
            }
        }

        .function-text {
            font-size: $app-font-caption;
            color: $app-text-2;
            transition: color 0.4s ease;
        }
    }
}

/* 商城小程序跳转 Banner 样式 */
.shop-banner {
    margin: 0 32rpx 24rpx 32rpx;
    border-radius: $app-radius-md;
    overflow: hidden;
    box-shadow: $app-shadow-sm;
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
    background: $app-bg-card;
    padding: 0 32rpx 32rpx 32rpx;



    .mall-header {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        padding: 22rpx 0 12rpx 0;
        border-bottom: 2rpx solid $app-border-color;
        margin-bottom: 22rpx;

        .mall-title {
            font-size: $app-font-title-lg;
            font-weight: bold;
            color: $app-text-1;
            line-height: 1.2;
        }

        .mall-actions {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 8rpx;

            .mall-update {
                font-size: $app-font-caption;
                color: $app-text-1;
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
                font-size: $app-font-body;
                line-height: 32rpx;
                color: $app-color-primary;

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
            background: $app-color-primary-bg; // 随品牌主题的品牌浅底
            border-radius: $app-radius-pill; // 搜索框胶囊
            padding: 12rpx 24rpx;

            .search-icon {
                margin-right: 12rpx;
            }

            .search-input {
                flex: 1;
                background: transparent;
                border: none;
                outline: none;
                font-size: $app-font-body-lg;
                color: $app-text-1;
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
            background: $app-bg-card;
            border-radius: $app-radius-md; // 礼品卡归 $app-radius-md
            overflow: hidden;
            margin-bottom: 24rpx;
            position: relative;
            box-shadow: $app-shadow-sm;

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
                border-radius: $app-radius-pill;
                background: rgba($app-color-primary-rgb, 0.9);
                color: #fff;
                font-size: $app-font-caption;
                line-height: 1.4;

                &.is-express {
                    background: rgba($app-color-success, 0.9);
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
                    font-size: $app-font-body-lg;
                    font-weight: bold;
                    color: $app-text-1;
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
                    color: $app-color-points;
                    font-family: $app-font-number; // 积分数字字族
                    font-size: $app-font-body;
                    font-weight: bold;
                    margin-bottom: 8rpx;
                }

                .goods-price-row {
                    display: flex;
                    align-items: center;

                    .goods-price {
                        font-size: $app-font-caption; // 划线价弱化
                        color: $app-text-3;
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
                background: rgba($app-color-primary-rgb, 0.9);
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 2rpx 8rpx rgba($app-color-primary-rgb, 0.2);
                transition: all 0.3s ease;
                z-index: 10;

                &:active {
                    transform: scale(0.92);
                    background: rgba($app-color-primary-rgb, 1);
                    box-shadow: 0 1rpx 4rpx rgba($app-color-primary-rgb, 0.3);
                }
            }
        }
    }
}

// 无品牌积分账户时：礼盒预告占位。礼盒卡做纯视觉表达（不重复文案），消息以空态文案
// 收在网格下方——「插画在上、文案在下」的经典空态结构，替代悬浮标题，避免突兀感
.goods-hint {
    .mystery-grid {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;

        .mystery-card {
            width: 330rpx;
            background: $app-bg-card;
            border-radius: $app-radius-md;
            overflow: hidden;
            margin-bottom: 24rpx;
            box-shadow: $app-shadow-sm;

            // 图片位：主色暖调渐变 + 一道缎带斜纹，一眼是礼盒预告而非加载占位
            .mystery-img {
                width: 100%;
                height: 330rpx;
                display: flex;
                align-items: center;
                justify-content: center;
                background:
                    linear-gradient(45deg, transparent 42%, rgba($app-bg-card, 0.45) 50%, transparent 58%),
                    linear-gradient(180deg, rgba($app-color-primary-rgb, 0.10) 0%, rgba($app-color-primary-rgb, 0.04) 100%);

                // 偶数卡缎带镜像，四张不完全同构，更像有意的礼盒陈列
                &.is-alt {
                    background:
                        linear-gradient(-45deg, transparent 42%, rgba($app-bg-card, 0.45) 50%, transparent 58%),
                        linear-gradient(180deg, rgba($app-color-primary-rgb, 0.10) 0%, rgba($app-color-primary-rgb, 0.04) 100%);
                }

                .mystery-icon-ring {
                    width: 112rpx;
                    height: 112rpx;
                    border-radius: 50%;
                    background: $app-bg-card;
                    box-shadow: 0 4rpx 16rpx rgba($app-color-primary-rgb, 0.18);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
            }
        }
    }

    // 底部空态文案：主句点题 + 辅句补充「揭晓后可兑换」
    .mystery-caption {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8rpx;
        padding: 8rpx 0 16rpx;

        .caption-main {
            font-size: $app-font-body-lg;
            font-weight: 600;
            color: $app-color-primary;
            letter-spacing: 2rpx;
        }

        .caption-sub {
            font-size: $app-font-caption;
            color: $app-text-3;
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
        background: $app-bg-mask-heavy; // 海报全屏预览用沉浸遮罩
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
    border-radius: $app-radius-md;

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
    border-radius: $app-radius-md;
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
        background: $app-bg-mask; // 普通弹窗标准遮罩
        backdrop-filter: blur(4rpx);
    }
}

.member-qr-content {
    width: 560rpx;
    background: $app-bg-card;
    border-radius: $app-radius-md; // 普通弹窗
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
    background: $app-bg-fill; // 头像占位底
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
    font-size: $app-font-title;
    font-weight: bold;
    color: $app-text-1;
    margin-bottom: 8rpx;
    opacity: 0;
    transform: translateX(-20rpx);
    animation: none;

    .member-info-show & {
        animation: memberTextSlideIn 0.4s ease-out 0.25s forwards;
    }
}

.member-type {
    font-size: $app-font-caption;
    color: $app-color-primary;
    background: rgba($app-color-primary-rgb, 0.1);
    padding: 8rpx 16rpx;
    border-radius: $app-radius-pill;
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
    background: $app-bg-fill;
    border-radius: $app-radius-md;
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
    font-size: $app-font-caption;
    color: $app-text-3;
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

// 美容师身份渲染悬浮控件时，页面底部预留空间避免遮挡最后排商品
.member-page.has-mode-toggle {
    padding-bottom: 140rpx;
}

/* ===================== 美容师模式主题（紫金夜色） ===================== */
/* 切换到美容师模式时首页整体换肤：上半屏深紫渐变 + 主题色转紫金，
   礼品列表保持白色浮层（顶部圆角衔接深色背景），一眼可辨当前模式 */
.member-page.expert-mode {
    // 整页夜色渐变为多档位定制（非 token 覆盖范围），与 theme.ts EXPERT_CARD_THEMES 同源，保留原值
    background: linear-gradient(180deg, #241a38 0%, #2e2450 620rpx, #3a2c5c 880rpx, #7b68a6 1060rpx, #e9e2f5 1240rpx, #ffffff 1400rpx);

    // 入口 loading 遮罩融入夜色，避免恢复美容师模式时白屏闪烁（夜色中间档，无对应 token，保留原值）
    .entry-loading {
        background: #241a38;
    }

    // 导航融入深色背景，标题转金色
    .header {
        background: transparent;

        .title {
            color: $app-dark-gold;
        }
    }

    // 引导卡（无美容师账户品牌时）：棕黑卡换紫黑卡融入主题
    .member-login-guide {
        background:
            linear-gradient(160deg, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0) 50%),
            $app-gradient-card-expert; // 紫黑卡底与 token 完全同值
        border: 2rpx solid rgba(183, 138, 232, 0.25); // #b78ae8 系淡紫描边，无对应 token，保留原值
    }

    // 品牌指示点：深底上转浅色，激活点转紫
    .brand-dots .brand-dot {
        background: rgba(255, 255, 255, 0.3);

        &.brand-dot-active {
            background: #b78ae8; // 美容师浅紫激活点，无对应 token，保留原值
        }
    }

    // 功能按钮区：深紫玻璃底 + 淡紫文字，融入夜色主题
    .function-buttons {
        // 紫金玻璃底与淡紫文字为 expert 运行时色板（theme.ts）的样式补充，无对应 token，保留原值
        .function-icon {
            background: linear-gradient(135deg, rgba(155, 110, 220, 0.35) 0%, rgba(90, 60, 150, 0.45) 100%);
            border: 1rpx solid rgba(183, 138, 232, 0.25);
        }

        .function-text {
            color: #cbbce8;
        }
    }

    // 礼品区白色浮层：顶部圆角衔接，强调色随主题换紫
    .mall-section {
        border-radius: $app-radius-lg $app-radius-lg 0 0;
        margin-top: 20rpx;

        .mall-header {
            border-bottom-color: #e2dcef; // 淡紫分割线（expert 主题专属），保留原值
        }

        .sort-button {
            color: $app-color-expert;
        }

        .search-box {
            background: #f0edf7; // 淡紫填充（expert 主题专属），保留原值
        }

        .goods-points {
            color: $app-color-expert;
        }

        .goods-delivery-tag {
            background: rgba($app-color-expert, 0.9);
        }
    }
}
</style>