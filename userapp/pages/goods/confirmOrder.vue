<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <cl-page>
        <view class="confirm-order-page">
            <!-- 配送方式选择（暂注释：配送方式已由礼品「发货方式」属性锁定，用户不可切换；需恢复时放开本注释块） -->
            <!--
            <view class="delivery-type-card">
                <view class="delivery-type-tabs">
                    <view class="delivery-tab" :class="{ active: deliveryType === 'pickup' }"
                        @click="selectDeliveryType('pickup')">
                        <uni-icons type="shop" size="20" :color="deliveryType === 'pickup' ? THEME.primary : THEME.text3" />
                        <text class="tab-text">门店自提</text>
                    </view>
                    <view class="delivery-tab" :class="{ active: deliveryType === 'express' }"
                        @click="selectDeliveryType('express')">
                        <uni-icons type="paperplane" size="20"
                            :color="deliveryType === 'express' ? THEME.primary : THEME.text3" />
                        <text class="tab-text">快递配送</text>
                    </view>
                </view>
            </view>
            -->

            <!-- 店铺信息 (默认门店自提)，整卡可点击进入选择门店页 -->
            <view class="shop-info-card" v-if="deliveryType === 'pickup'" @click="onShopCardClick">
                <view class="pickup-badge pickup-badge--floating">
                    <text class="pickup-text">自提门店</text>
                </view>
                <view v-if="currentShop" class="shop-content">
                    <view class="shop-header">
                        <view class="shop-left">
                            <view class="shop-name-row">
                                <uni-icons type="home" size="18" :color="THEME.text1" class="name-icon" />
                                <text class="shop-name">{{ currentShop?.name }}</text>
                                <uni-icons type="right" size="16" :color="THEME.text3" v-if="!user.info?.dealerId" />
                            </view>
                        </view>
                    </view>
                    <view class="shop-address-row">
                        <uni-icons type="location-filled" size="16" :color="THEME.text2" class="address-icon" />
                        <text class="shop-address">{{ currentShop?.address }}</text>
                    </view>
                </view>
                <view v-else class="no-shop-tip">
                    <uni-icons type="info" size="24" :color="THEME.primary" />
                    <view class="tip-content">
                        <text class="tip-text">{{ userCity || '当前城市' }}暂无自提门店</text>
                        <text class="tip-action" @click.stop="goShopSelect">浏览其他城市门店</text>
                    </view>
                </view>
            </view>

            <!-- 收货地址 (快递时显示) -->
            <view class="address-info-card" v-if="deliveryType === 'express'" @click="goAddressSelect">
                <view class="express-badge express-badge--floating">
                    <text class="express-text">快递配送</text>
                </view>
                <view v-if="selectedAddress">
                    <view class="address-header">
                        <view class="receiver-info">
                            <text class="receiver-name">{{ selectedAddress.name }}</text>
                            <text class="receiver-phone">{{ selectedAddress.phone }}</text>
                        </view>
                        <!-- <uni-icons type="right" size="16" :color="THEME.text3" /> -->
                    </view>
                    <view class="address-detail-row">
                        <uni-icons type="location-filled" size="16" :color="THEME.text2" class="address-icon" />
                        <text class="address-detail">{{ selectedAddress.province }} {{ selectedAddress.city }} {{
                            selectedAddress.district }} {{ selectedAddress.detail }}</text>
                    </view>
                </view>
                <view v-else class="no-address">
                    <uni-icons type="plus" size="24" :color="THEME.primary" />
                    <text class="no-address-text">请选择收货地址</text>
                    <uni-icons type="right" size="16" :color="THEME.text3" />
                </view>
                <!-- 一键导入微信保存的收货地址（已选地址时也可快速替换） -->
                <view class="address-import-row" @click.stop="importWechatAddress">
                    <uni-icons type="chatboxes" size="16" :color="THEME.primary" />
                    <text class="import-wechat-btn">从微信地址簿一键导入</text>
                </view>
            </view>

            <!-- 商品列表 -->
            <view class="goods-list">
                <view class="goods-card" v-for="(item, index) in goodsList" :key="index">
                    <image class="goods-img" :src="item.pic || item.squarePic" mode="aspectFill" />
                    <view class="goods-info">
                        <view class="goods-title">{{ item.name }}</view>
                        <view class="goods-bottom">
                            <view class="goods-score">
                                <uni-icons fontFamily="CustomFont" size="16" :color="THEME.primary">{{ '\ue70c'
                                }}</uni-icons>
                                <text class="score-value">{{ item.costPoints || item.points || 0 }}</text>
                            </view>
                            <view class="goods-quantity">x{{ item.count || 1 }}</view>
                        </view>
                        <view class="goods-price">参考价：¥{{ ((item.price || 0) / 100).toFixed(2) }}</view>
                    </view>
                </view>
            </view>

            <!-- 支付方式选择 -->
            <view class="payment-section">
                <view class="payment-item" @click="selectPay('points')">
                    <view class="payment-left">
                        <uni-icons type="wallet" size="20" :color="THEME.text1" class="payment-icon" />
                        <text class="payment-label">积分支付</text>
                        <text class="payment-desc">(可用积分{{ displayCurrentPoints }})</text>
                    </view>
                    <view class="payment-check" v-if="payType === 'points'">
                        <uni-icons type="checkbox-filled" size="20" :color="THEME.primary" />
                    </view>
                </view>
                <!-- 积分不足提示 -->
                <view class="points-warning" v-if="isPointsInsufficient">
                    <uni-icons type="info" size="16" :color="THEME.error" />
                    <text class="warning-text">{{ insufficientDetail || '积分不足，请确认各品牌账户余额' }}</text>
                </view>
            </view>

            <!-- 订单汇总 -->
            <view class="order-summary">
                <view class="summary-row">
                    <text class="summary-label">商品数量</text>
                    <text class="summary-value">{{ totalQuantity }}件</text>
                </view>
                <view class="summary-row total">
                    <text class="summary-label">合计积分</text>
                    <view class="summary-points">
                        <uni-icons fontFamily="CustomFont" size="24" :color="THEME.primary">{{ '\ue70c' }}</uni-icons>
                        <text class="summary-points-value">{{ totalPoints }}</text>
                    </view>
                </view>
                <view class="summary-row reference" v-if="totalCash > 0">
                    <text class="summary-label">参考价</text>
                    <text class="summary-cash-value">¥{{ (totalCash / 100).toFixed(2) }}</text>
                </view>
            </view>

            <!-- 底部确认按钮 -->
            <view class="bottom-action">
                <button class="confirm-btn" :class="{ disabled: !canSubmit }" @click="showConfirmDialog">
                    {{ isPointsInsufficient ? '积分不足' : '确认兑换' }}
                </button>
            </view>

            <!-- 确认兑换弹窗 -->
            <view class="confirm-dialog-overlay" v-if="showDialog" @click="hideConfirmDialog">
                <view class="confirm-dialog" @click.stop>
                    <view class="dialog-header">
                        <view class="warning-icon">
                            <uni-icons fontFamily="CustomFont" size="24" :color="THEME.primary">{{ '\ue710' }}</uni-icons>
                        </view>
                        <text class="dialog-title">兑换提醒</text>
                        <text class="dialog-subtitle">兑换积分不可逆，你仍想要兑换吗？</text>
                    </view>

                    <view class="dialog-content">
                        <view class="info-row">
                            <text class="info-label">配送方式</text>
                            <text class="info-value">{{ deliveryType === 'pickup' ? '门店自提' : '快递配送' }}</text>
                        </view>
                        <view class="info-row" v-if="deliveryType === 'pickup'">
                            <text class="info-label">自提门店</text>
                            <text class="info-value">{{ currentShop?.name || '西安电视塔店' }}</text>
                        </view>
                        <view class="info-row" v-if="deliveryType === 'express' && selectedAddress">
                            <text class="info-label">收货地址</text>
                            <text class="info-value">{{ selectedAddress.province }}{{ selectedAddress.city }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">商品数量</text>
                            <text class="info-value">{{ totalQuantity }}件</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">可用积分</text>
                            <text class="info-value">{{ displayCurrentPoints || 0 }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">消耗积分</text>
                            <text class="info-value negative">-{{ totalPoints }}</text>
                        </view>
                    </view>

                    <view class="dialog-actions">
                        <button class="cancel-btn" @click="hideConfirmDialog">取消</button>
                        <button class="confirm-submit-btn" @click="confirmSubmitOrder">确认</button>
                    </view>
                </view>
            </view>
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, computed, reactive } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import { router, useCool } from '/@/cool';
import { useUi } from '/@/uni_modules/cool-ui';
import { THEME } from '/@/styles/theme';

const themeStore = useThemeStore();

const payType = ref<string>('points');
// 商城场景：''=普通商城（购买积分） / 'expert'=美容师商城（销售积分），由入口页 query 透传
const scene = ref('');
const isExpertScene = computed(() => scene.value === 'expert');
// 暂注释：独立 pickupType 字符串已由 deliveryType 直接驱动（提交字段名仍为 pickupType）
// const pickupType = ref<string>('pickup');
const showDialog = ref(false);
const goodsList = ref<any[]>([]);
// 暂注释：购物车批量下单逻辑，需恢复时放开
// const fromCart = ref(false);
const deliveryType = ref<'pickup' | 'express'>('pickup'); // 配送方式：pickup-自提，express-快递
const selectedAddress = ref<any>(null); // 选中的收货地址
const userCity = ref<string>(''); // 用户所在城市
const userLocation = ref<{ latitude: number; longitude: number } | null>(null); // 用户位置

const user = useUserStore();
const { service } = useCool();

// 按品牌存储积分账户信息（key: brandId, value: UserAccountEntity）
const brandAccounts = ref<Record<number, Eps.UserAccountEntity>>({});

// 当前商城场景下某品牌的可用积分：美容师商城=销售积分 salePoints，普通商城=购买积分 currentPoints
function poolBalance(account?: Eps.UserAccountEntity | null): number {
    if (!account) return 0;
    return isExpertScene.value ? (account.salePoints ?? 0) : (account.currentPoints ?? 0);
}

const goods = ref<Eps.GoodsGoodsEntity | null>(null);
const currentShop = ref<Eps.DealerDealerEntity | null>(null);
const ui = useUi();

// 计算总数量
const totalQuantity = computed(() => {
    return goodsList.value.reduce((sum, item) => sum + (item.count || 1), 0);
});

// 计算总积分
const totalPoints = computed(() => {
    return goodsList.value.reduce((sum, item) => {
        const points = item.costPoints || item.points || 0;
        const count = item.count || 1;
        return sum + points * count;
    }, 0);
});

// 计算总现金（参考价）
const totalCash = computed(() => {
    return goodsList.value.reduce((sum, item) => sum + (item.price || 0) * (item.count || 1), 0);
});

// 按品牌分组计算所需积分
function getBrandPointsMap() {
    const map = new Map<number, number>();
    for (const item of goodsList.value) {
        const brandId = item.brandId;
        if (brandId != null) {
            const points = (item.costPoints || item.points || 0) * (item.count || 1);
            map.set(brandId, (map.get(brandId) || 0) + points);
        }
    }
    return map;
}

/**
 * 获取所有商品涉及品牌的积分账户
 * 并行请求所有品牌的积分余额
 */
async function loadAllBrandAccounts() {
    const brandPointsMap = getBrandPointsMap();
    const brandIds = Array.from(brandPointsMap.keys());
    if (!user.info?.id || brandIds.length === 0) return;

    const results = await Promise.all(
        brandIds.map(brandId =>
            service.user.account.getAccountInfoByUserId({
                userId: user.info.id,
                brandId,
            })
        )
    );

    const accounts: Record<number, Eps.UserAccountEntity> = {};
    brandIds.forEach((brandId, index) => {
        accounts[brandId] = results[index];
    });
    brandAccounts.value = accounts;
}

// 计算首个品牌的可展示积分（兼容旧 UI 展示）
const displayCurrentPoints = computed(() => {
    const firstBrandId = goodsList.value[0]?.brandId;
    if (firstBrandId != null && brandAccounts.value[firstBrandId]) {
        return poolBalance(brandAccounts.value[firstBrandId]);
    }
    return 0;
});

// 判断积分是否不足（按品牌逐一校验）
const isPointsInsufficient = computed(() => {
    const brandPointsMap = getBrandPointsMap();
    for (const [brandId, neededPoints] of brandPointsMap) {
        const account = brandAccounts.value[brandId];
        const available = poolBalance(account);
        if (available < neededPoints) {
            return true;
        }
    }
    return false;
});

// 获取第一个积分不足的品牌提示文本
const insufficientDetail = computed(() => {
    const brandPointsMap = getBrandPointsMap();
    for (const [brandId, neededPoints] of brandPointsMap) {
        const account = brandAccounts.value[brandId];
        const available = poolBalance(account);
        if (available < neededPoints) {
            return `该品牌${isExpertScene.value ? '销售' : ''}积分不足，还需${neededPoints - available}积分`;
        }
    }
    return '';
});

// 判断是否可以提交订单
const canSubmit = computed(() => {
    // 检查是否有商品
    if (goodsList.value.length === 0) {
        return false;
    }

    // 检查积分是否充足
    if (isPointsInsufficient.value) {
        return false;
    }

    // 门店自提时需要选择门店
    if (deliveryType.value === 'pickup' && !currentShop.value) {
        return false;
    }

    // 快递配送时需要选择地址
    if (deliveryType.value === 'express' && !selectedAddress.value) {
        return false;
    }

    return true;
});
// 计算两点之间的距离(单位:公里)
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // 地球半径,单位为公里
    const toRadians = (degrees: number) => degrees * (Math.PI / 180);
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

// 获取用户位置（精确定位；微信 requiredPrivateInfos 中模糊与精确定位接口互斥，已全站统一切换精确接口）
async function getUserLocation(): Promise<{ latitude: number; longitude: number } | null> {
    return new Promise((resolve) => {
        uni.getLocation({
            type: 'wgs84',
            success: (res) => {
                console.log('获取用户位置成功:', res);
                userLocation.value = {
                    latitude: res.latitude,
                    longitude: res.longitude
                };
                resolve(userLocation.value);
            },
            fail: (err) => {
                console.log('获取用户位置失败:', err);
                resolve(null);
            }
        });
    });
}

// 逆地理编码获取城市信息
async function getCityFromLocation(latitude: number, longitude: number): Promise<string> {
    return new Promise((resolve) => {
        // 使用微信小程序的逆地理编码API
        const key = 'APPBZ-ZMJ6T-ZZ2XH-VLHEV-W3LAO-SIBSN'; // 需要配置腾讯地图key
        uni.request({
            url: 'https://apis.map.qq.com/ws/geocoder/v1/',
            data: {
                location: `${latitude},${longitude}`,
                key: key,
                get_poi: 0
            },
            success: (res: any) => {
                if (res.data.status === 0) {
                    const city = res.data.result.address_component.city;
                    console.log('解析到的城市:', city);
                    resolve(city);
                } else {
                    console.error('地址解析失败:', res.data);
                    resolve('');
                }
            },
            fail: (err) => {
                console.error('地址解析请求失败:', err);
                resolve('');
            }
        });
    });
}

// 普通消费者的归属门店记录在品牌积分账户（user_account.dealerId）上，
// user_info.dealerId 仅员工/美容师/美导身份才会写入，不能作为消费者绑定门店的判断依据
function getAccountBoundDealerId(): number | null {
    // 优先取当前订单礼品所属品牌的账户
    for (const item of goodsList.value) {
        const acc = item.brandId != null ? brandAccounts.value[item.brandId] : null;
        if (acc?.dealerId) {
            return Number(acc.dealerId);
        }
    }
    // 兜底：任意品牌账户
    for (const acc of Object.values(brandAccounts.value)) {
        if (acc?.dealerId) {
            return Number(acc.dealerId);
        }
    }
    return null;
}

// 在候选门店中按定位取最近门店；无有效坐标的门店不参与距离比较
function pickNearestStore(stores: any[], location: { latitude: number; longitude: number }): any {
    let nearestStore: any = null;
    let minDistance = Infinity;
    for (const store of stores || []) {
        if (!store?.coordinates || store.coordinates.length < 2) continue;
        const lat = Number(store.coordinates[0]);
        const lng = Number(store.coordinates[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) continue;
        const distance = calculateDistance(location.latitude, location.longitude, lat, lng);
        if (distance < minDistance) {
            minDistance = distance;
            nearestStore = store;
        }
    }
    return nearestStore;
}

async function getMyStore() {
    // 1. 员工/美容师/美导身份：user_info.dealerId 即所属门店，固定不可更换
    if (user.info?.dealerId) {
        currentShop.value = await service.dealer.dealer.info({
            id: user.info?.dealerId
        })
        return;
    }

    // 2. 普通消费者：优先使用品牌积分账户绑定的门店（首次扫码领分时归属的门店），
    //    不能回退到门店列表第一条（接口默认按 id 倒序 = 最新录入的门店，与用户所在地无关）
    const boundDealerId = getAccountBoundDealerId();
    if (boundDealerId) {
        currentShop.value = await service.dealer.dealer.info({
            id: boundDealerId
        });
        return;
    }

    // 3. 无绑定门店：按定位所在城市就近选择
    const location = await getUserLocation();
    if (!location) {
        // 定位失败且无绑定门店：不随意指派门店，交由用户手动选择
        currentShop.value = null;
        return;
    }

    const city = await getCityFromLocation(location.latitude, location.longitude);
    userCity.value = city;

    const allStores = await service.dealer.dealer.list({
        isStore: 1
    });

    if (city) {
        // 过滤出当前城市的门店
        const cityStores = (allStores || []).filter((store: any) => store.city === city);

        if (cityStores.length > 0) {
            const nearestStore = pickNearestStore(cityStores, location) || cityStores[0];
            currentShop.value = nearestStore;
        } else {
            // 当前城市没有门店，提示用户
            currentShop.value = null;
            uni.showToast({
                title: `${city}暂无门店，请选择其他城市门店`,
                icon: 'none',
                duration: 3000
            });
        }
    } else {
        // 逆地理失败：按定位在全国有坐标的门店中就近取一家（仍无法确定则交由用户手动选择）
        currentShop.value = pickNearestStore(allStores || [], location);
    }
}
// 门店卡整卡点击进入选择门店页（门店账号固定自家门店，不可更换）
function onShopCardClick() {
    if (!user.info?.dealerId) {
        goShopSelect();
    }
}

function goShopSelect() {
    router.push({
        path: '/pages/goods/shopSelect',
        query: {
            city: userCity.value,
            latitude: userLocation.value?.latitude,
            longitude: userLocation.value?.longitude,
            shopId: currentShop.value?.id,
            allowOtherCity: 'true' // 允许浏览其他城市门店
        }
    });
}

// 选择配送方式（暂注释：配送方式由礼品「发货方式」属性锁定，用户不可切换；需恢复时放开）
// function selectDeliveryType(type: 'pickup' | 'express') {
//     deliveryType.value = type;
//     if (type === 'express') {
//         pickupType.value = 'express'; // 快递配送
//     } else {
//         pickupType.value = 'pickup'; // 门店自提
//     }
// }

// 进入地址选择页面
function goAddressSelect() {
    // 跳转到地址选择页面，您需要根据实际路径调整
    router.push({
        path: '/pages/user/address',
        query: { mode: 'select' }
    });
}

// 从微信地址簿一键导入收货地址（仅填充本次订单，不写入地址簿）
function importWechatAddress() {
    uni.chooseAddress({
        success: (res) => {
            // 微信地址字段映射到本项目地址结构
            selectedAddress.value = {
                name: res.userName,
                phone: res.telNumber,
                province: res.provinceName,
                city: res.cityName,
                district: res.countyName,
                detail: res.detailInfo
            };
            uni.showToast({
                title: '已导入微信地址',
                icon: 'none'
            });
        },
        fail: (err: any) => {
            console.error('chooseAddress 失败:', err);
            const msg = err?.errMsg || '';
            if (msg.includes('cancel')) {
                // 用户取消，不提示
                return;
            }
            if (msg.includes('auth')) {
                uni.showToast({
                    title: '未授权微信地址，请手动选择',
                    icon: 'none'
                });
                return;
            }
            uni.showToast({
                title: '导入失败，请手动选择',
                icon: 'none'
            });
        }
    });
}

function selectPay(type: 'points' | 'wechat') {
    payType.value = type;
}

function showConfirmDialog() {
    if (isPointsInsufficient.value) {
        uni.showToast({
            title: '积分不足，无法兑换',
            icon: 'none',
            duration: 2000
        });
        return;
    }

    // 门店自提时检查是否选择了门店
    if (deliveryType.value === 'pickup' && !currentShop.value) {
        uni.showToast({
            title: '请先选择自提门店',
            icon: 'none',
            duration: 2000
        });
        return;
    }

    // 快递配送时检查是否选择了收货地址
    if (deliveryType.value === 'express' && !selectedAddress.value) {
        uni.showToast({
            title: '请先选择收货地址',
            icon: 'none',
            duration: 2000
        });
        return;
    }

    showDialog.value = true;
}

function hideConfirmDialog() {
    showDialog.value = false;
}

async function confirmSubmitOrder() {
    await submitOrder();
    hideConfirmDialog();
}

onLoad(async (options: any) => {
    const { id, scene: sceneParam } = options;
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    // 美容师商城入口（scene=expert）：兑换走销售积分池
    scene.value = sceneParam === 'expert' ? 'expert' : '';

    // 单个商品购买（购物车批量下单已暂注释，需恢复时放开下面被注释的 from/goodsInfo 分支）
    // const { from, goodsInfo } = options;
    // // 判断是从购物车来还是单个商品
    // if (from === 'cart' && goodsInfo) {
    //     fromCart.value = true;
    //     goodsList.value = JSON.parse(decodeURIComponent(goodsInfo));
    // } else
    if (id) {
        // 单个商品购买
        goods.value = await service.goods.goods.info({ id });
        goodsList.value = [{
            id: goods.value.id,
            name: goods.value.name,
            count: 1,
            price: goods.value.price,
            points: goods.value.costPoints,
            costPoints: goods.value.costPoints,
            pic: goods.value.squarePic,
            squarePic: goods.value.squarePic,
            brandId: goods.value.brandId
        }];
    }

    // 按礼品「发货方式」属性锁定配送方式：1=发货给用户→快递配送，0=发货给门店→门店自提（用户不可切换）
    deliveryType.value = goods.value?.pickupType === 1 ? 'express' : 'pickup';

    // 按品牌分组查询所有涉及品牌的积分余额
    await loadAllBrandAccounts();

    await getMyStore();

    // 获取默认地址
    await getDefaultAddress();

    // 监听店铺选择
    uni.$on('onShopSelected', (shop: Eps.DealerDealerEntity) => {
        currentShop.value = shop;
    });

    // 监听地址选择
    uni.$on('onAddressSelected', (address: any) => {
        selectedAddress.value = address;
    });
})

// 获取默认地址
async function getDefaultAddress() {
    try {
        const defaultAddress = await service.user.address.default();
        if (defaultAddress) {
            // 将服务端返回的字段映射到前端使用的字段
            selectedAddress.value = {
                id: defaultAddress.id,
                name: defaultAddress.contact,
                phone: defaultAddress.phone,
                province: defaultAddress.province,
                city: defaultAddress.city,
                district: defaultAddress.district,
                detail: defaultAddress.address
            };
        }
    } catch (error) {
        console.log('获取默认地址失败:', error);
    }
}

async function submitOrder() {
    try {
        ui.showLoading();

        // 准备提交参数
        const submitData: any = {
            pickupType: deliveryType.value,
            payType: payType.value === 'points' ? 0 : 1,
            goodsInfo: goodsList.value.map(item => ({
                id: item.id,
                name: item.name,
                count: item.count || 1
            })),
            // 积分池：美容师商城=1（扣销售积分），普通商城=0（扣购买积分）
            pointsPool: isExpertScene.value ? 1 : 0
        };

        // 根据配送方式填充接收者信息
        if (deliveryType.value === 'pickup') {
            // 自提:使用经销商信息
            submitData.dealerId = currentShop.value?.id;
            submitData.dealerName = currentShop.value?.name;
            submitData.receiveAddress = currentShop.value?.address;
            submitData.receiveContact = currentShop.value?.contact;
            submitData.receivePhone = currentShop.value?.phone;
        } else {
            // 快递:使用用户选择的地址信息
            if (selectedAddress.value) {
                submitData.dealerId = currentShop.value?.id; // 可能需要经销商ID用于发货
                submitData.dealerName = currentShop.value?.name;
                submitData.receiveAddress = `${selectedAddress.value.province}${selectedAddress.value.city}${selectedAddress.value.district}${selectedAddress.value.detail}`;
                submitData.receiveContact = selectedAddress.value.name;
                submitData.receivePhone = selectedAddress.value.phone;
            }
        }

        const res = await service.order.order.submitOrder(submitData);

        if (res.status === 1) {
            router.push('/pages/goods/paySuccess?id=' + res.id);
        } else {
            // 进入微信支付的流程
        }
    } catch (error) {
        router.push('/pages/goods/payFail');
    } finally {
        ui.hideLoading();
    }
}
</script>

<style lang="scss" scoped>
.confirm-order-page {
    min-height: 100vh;
    background: $app-bg-page;
    padding-bottom: 180rpx;
}

/* 配送方式选择卡片 */
.delivery-type-card {
    background: $app-bg-card;
    margin: 30rpx $app-page-padding 20rpx $app-page-padding;
    padding: 24rpx;
    border-radius: $app-radius-md;
}

.delivery-type-tabs {
    display: flex;
    gap: 16rpx;
}

.delivery-tab {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24rpx 16rpx;
    background: $app-bg-fill;
    border-radius: $app-radius-md;
    gap: 8rpx;
    transition: all 0.3s;

    &.active {
        background: $app-color-primary-bg;
        border: 2rpx solid $app-color-primary;
    }
}

.tab-text {
    font-size: $app-font-body;
    color: $app-text-1;
    font-weight: 500;
}

.delivery-tab.active .tab-text {
    color: $app-color-primary;
    font-weight: 600;
}

.shop-info-card {
    background: $app-bg-card;
    // 顶部留出与导航栏的间距（首屏卡片互斥显示，两张卡都要有上边距）
    margin: 30rpx $app-page-padding 30rpx $app-page-padding;
    padding: 36rpx;
    box-sizing: border-box;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-sm;
    position: relative;
}

.shop-content {
    // 门店信息内容容器
}

.no-shop-tip {
    display: flex;
    align-items: flex-start;
    gap: 16rpx;
    padding: 20rpx 0;
}

.tip-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12rpx;
}

.tip-text {
    font-size: $app-font-body-lg;
    color: $app-text-2;
    line-height: 1.4;
}

.tip-action {
    font-size: $app-font-body;
    color: $app-color-primary;
    text-decoration: underline;
    cursor: pointer;
}

/* 收货地址卡片 */
.address-info-card {
    background: $app-bg-card;
    margin: 30rpx $app-page-padding 30rpx $app-page-padding;
    padding: 36rpx;
    box-sizing: border-box;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-sm;
    position: relative;
    cursor: pointer;
}

.express-badge {
    background: $app-color-success;
    padding: 6rpx 16rpx;
    // 保留对角圆角形状，角标圆角归一到 sm
    border-radius: 0rpx $app-radius-sm 0rpx $app-radius-sm;
}

.express-badge--floating {
    position: absolute;
    right: 0rpx;
    top: 0rpx;
    z-index: 1;
}

.express-text {
    font-size: $app-font-caption;
    color: $app-text-inverse;
    font-weight: 600;
}

.address-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12rpx;
}

.receiver-info {
    display: flex;
    align-items: center;
    gap: 20rpx;
}

.receiver-name {
    font-size: $app-font-title;
    font-weight: bold;
    color: $app-text-1;
}

.receiver-phone {
    font-size: $app-font-body-lg;
    font-family: $app-font-number;
    color: $app-text-2;
}

.address-detail-row {
    display: flex;
    align-items: flex-start;
    gap: 8rpx;
    margin-top: 6rpx;
}

.address-detail {
    font-size: $app-font-body;
    color: $app-text-2;
    flex: 1;
    line-height: 1.5;
}

.no-address {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12rpx;
    padding: 24rpx 0;
}

.no-address-text {
    font-size: $app-font-body-lg;
    color: $app-color-primary;
    font-weight: 500;
}

/* 微信地址导入入口：分隔线与上方内容隔开 */
.address-import-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8rpx;
    margin-top: 20rpx;
    padding-top: 20rpx;
    border-top: 1rpx solid $app-border-color;
}

.import-wechat-btn {
    font-size: $app-font-body;
    color: $app-color-primary;
    font-weight: 500;
}

.shop-header {
    display: flex;
    align-items: center;
    margin-bottom: 12rpx;
}

.shop-left {
    display: flex;
    align-items: center;
    flex: 1;
    gap: 10rpx;
}

.name-icon {
    margin-right: 0;
}

.shop-name-row {
    display: flex;
    align-items: center;
    gap: 8rpx;
}

.shop-name {
    font-size: $app-font-title;
    font-weight: bold;
    color: $app-text-1;
}

.pickup-badge {
    background: $app-color-primary;
    padding: 6rpx 16rpx;
    // 保留对角圆角形状，角标圆角归一到 sm
    border-radius: 0rpx $app-radius-sm 0rpx $app-radius-sm;
}

.pickup-badge--floating {
    position: absolute;
    right: 0rpx;
    top: 0rpx;
    z-index: 1;
}

.pickup-text {
    font-size: $app-font-caption;
    color: $app-text-inverse;
    font-weight: 600;
}

.shop-address-row {
    display: flex;
    align-items: center;
    gap: 8rpx;
    margin-top: 6rpx;
}

.address-icon {
    flex-shrink: 0;
}

.shop-address {
    font-size: $app-font-body;
    color: $app-text-2;
    flex: 1;
    line-height: 1.4;
}

/* 移除了操作图标区域 */

.goods-list {
    margin: $app-page-padding;
}

.goods-card {
    background: $app-bg-card;
    display: flex;
    align-items: center;
    padding: $app-card-padding;
    margin-bottom: 20rpx;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-sm;

    &:last-child {
        margin-bottom: 0;
    }
}

.goods-img {
    width: 120rpx;
    height: 120rpx;
    margin-right: 20rpx;
    background: $app-bg-fill;
    border-radius: $app-radius-sm;
    flex-shrink: 0;
}

.goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8rpx;
}

.goods-title {
    font-size: $app-font-body-lg;
    font-weight: 600;
    color: $app-text-1;
    line-height: 1.5;
    letter-spacing: 0.5rpx;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
}

.goods-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.goods-score {
    display: flex;
    align-items: center;
    gap: 6rpx;
    font-family: $app-font-number;
    font-weight: bold;
    color: $app-color-points;
}

.score-value {
    font-size: $app-font-body-lg;
    font-weight: bold;
    color: $app-color-points;
    line-height: 1;
    letter-spacing: 0.5rpx;
}

.goods-quantity {
    font-size: $app-font-caption;
    color: $app-text-2;
}

.goods-price {
    font-size: $app-font-caption;
    color: $app-text-3;
}

.payment-section {
    background: $app-bg-card;
    margin: $app-page-padding;
    border-radius: $app-radius-md;
    border: 1rpx solid $app-border-color;
    box-shadow: $app-shadow-sm;
}

.payment-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 24rpx;
}

.payment-left {
    display: flex;
    align-items: center;
    flex: 1;
}

.payment-icon {
    margin-right: 16rpx;
}

.payment-label {
    font-size: $app-font-body-lg;
    color: $app-text-1;
    margin-right: 12rpx;
}

.payment-desc {
    font-size: $app-font-caption;
    color: $app-text-3;
}

.payment-check {
    display: flex;
    align-items: center;
}

.points-warning {
    display: flex;
    align-items: center;
    gap: 8rpx;
    padding: 20rpx 24rpx;
    background: $app-color-error-bg;
    border-top: 1rpx solid rgba($app-color-error, 0.15);
}

.warning-text {
    font-size: $app-font-caption;
    color: $app-color-error;
    flex: 1;
}

.order-summary {
    background: $app-bg-card;
    margin: $app-page-padding;
    padding: $app-card-padding;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-sm;
}

.summary-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16rpx 0;

    &.total {
        border-top: 1rpx solid $app-border-color;
        margin-top: 8rpx;
        padding-top: 20rpx;
    }

    &.reference {
        padding-top: 8rpx;
    }
}

.summary-label {
    font-size: $app-font-body-lg;
    color: $app-text-2;
}

.summary-value {
    font-size: $app-font-body-lg;
    color: $app-text-1;
    font-weight: 500;
}

.summary-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
}

// 本页视觉焦点：合计积分大数字
.summary-points-value {
    font-size: $app-font-display;
    font-family: $app-font-number;
    font-weight: bold;
    color: $app-color-points;
    line-height: 1;
    letter-spacing: 1rpx;
}

.summary-cash-value {
    font-size: $app-font-caption;
    font-family: $app-font-number;
    color: $app-text-3;
    text-decoration: line-through;
}

.bottom-action {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: $app-bg-card;
    padding: 32rpx 24rpx;
    // 底部固定容器：追加安全区
    padding-bottom: calc(32rpx + env(safe-area-inset-bottom));
    box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.08); // 顶部投影（浮层阴影反向，色值同 $app-shadow-md 色系）
}

.confirm-btn {
    width: 100%;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
    letter-spacing: 2rpx;
    box-shadow: $app-shadow-primary;

    &.disabled {
        background: $app-border-color;
        color: $app-text-3;
        box-shadow: none;
    }
}

.confirm-btn::after {
    border: none;
}

/* 确认弹窗样式 */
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
    z-index: 9999;
}

.confirm-dialog {
    width: 650rpx;
    background: $app-bg-card;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-md;
    overflow: hidden;
}

.dialog-header {
    padding: 48rpx 40rpx 32rpx 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
}

.warning-icon {
    width: 80rpx;
    height: 80rpx;
    background: $app-bg-fill;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24rpx;
}

.dialog-title {
    font-size: $app-font-title-lg;
    font-weight: bold;
    color: $app-text-1;
    margin-bottom: 16rpx;
}

.dialog-subtitle {
    font-size: $app-font-body-lg;
    color: $app-text-3;
    line-height: 1.4;
}

.dialog-content {
    padding: 0 40rpx;
    border-top: 1rpx solid $app-border-color;
    border-bottom: 1rpx solid $app-border-color;
}

.info-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18rpx 0;
    border-bottom: 1rpx solid $app-border-color;

    &:last-child {
        border-bottom: none;
    }
}

.info-label {
    // 表单 label 次要信息弱化
    font-size: $app-font-caption;
    color: $app-text-3;
    width: 120rpx;
}

.info-value {
    font-size: $app-font-body-lg;
    color: $app-text-1;
    font-weight: 500;
    text-align: right;


    &.negative {
        // 积分支出 -N：中性事实用深灰（$app-color-points-minus）
        color: $app-color-points-minus;
    }
}

.dialog-actions {
    display: flex;
    padding: 32rpx 40rpx;
    gap: 24rpx;
}

.cancel-btn {
    flex: 1;
    height: $app-btn-height;
    background: $app-bg-fill;
    color: $app-text-2;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.cancel-btn::after {
    border: none;
}

.confirm-submit-btn {
    flex: 1;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: $app-shadow-primary;
}

.confirm-submit-btn::after {
    border: none;
}
</style>
