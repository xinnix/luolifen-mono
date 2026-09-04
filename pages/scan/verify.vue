<template>
	<cl-page :statusBar="false">
		<view class="verify-page">
			<!-- 返回按钮：页面左上方与小程序胶囊一行 -->
			<view class="back-btn" @click="resetToInitial" v-if="pageState !== 'initial'">
				<uni-icons type="back" size="24" color="#222" />
			</view>


			<!-- 背景大图 -->
			<image class="bg-img" src="/static/verify-bg.png" mode="widthFix" />

			<!-- 中间卡片 -->
			<view class="result-card">
				<!-- 初始状态 -->
				<template v-if="pageState === 'initial'">
					<view class="circle-icon initial">
						<uni-icons type="scan" size="48" color="var(--text-tertiary)" />
					</view>
					<view class="main-title">护肤蜜友</view>
					<view class="sub-title">扫码验真 · 兑好礼</view>
					<view class="dealer-name" v-if="user.info?.dealerName">服务门店：{{ user.info?.dealerName }}</view>
					<view class="initial-tip">
						<view class="tip-item">
							<uni-icons type="checkmarkempty" size="20" color="#e06a2b" />
							<text>验证产品真伪</text>
						</view>
						<view class="tip-item">
							<uni-icons type="gift" size="20" color="#e06a2b" />
							<text>扫码攒积分 · 兑精美好礼</text>
						</view>
					</view>
					<button class="scan-btn" @click="startScan">
						<uni-icons type="scan" size="20" color="#ffffff" />
						<text>开始扫码</text>
					</button>
					<!-- 返回商城按钮 - 无论是否有账户都显示；无账户用户点击后回首页，顶部卡片展示扫码验真引导 -->
					<button class="mall-btn" @click="navigateToMall"
						style=" margin-top: 20rpx;">
						<uni-icons type="shop" size="22" color="var(--primary-color)" />
						<text>返回商城</text>
					</button>

				</template>

				<!-- 验证中状态 -->
				<template v-else-if="pageState === 'verifying'">
					<view class="circle-icon verifying">
						<uni-icons type="loop" size="48" color="var(--primary-color)" />
					</view>
					<view class="main-title">正在验证</view>
					<view class="sub-title">正在查询产品信息，请稍候...</view>
				</template>

				<!-- 验证成功状态 -->
				<template v-else-if="pageState === 'success'">
					<view class="circle-icon success">
						<uni-icons type="checkmarkempty" size="48" color="var(--success-color)" />
					</view>
					<view class="main-title">正品认证</view>
					<view class="sub-title">恭喜！该商品已通过官方正品认证</view>
					<view class="info-table">
						<view class="info-row">
							<view class="info-label">品牌</view>
							<view class="info-value">{{ verifyResult?.brandName || "-" }}</view>
						</view>
						<view class="info-row">
							<view class="info-label">商品名称</view>
							<view class="info-value">{{ verifyResult?.productName || "-" }}</view>
						</view>
						<view class="info-row">
							<view class="info-label">防伪编码</view>
							<view class="info-value">{{ verifyResult.codeValue || "-" }}</view>
						</view>
						<view class="info-row">
							<view class="info-label">认证时间</view>
							<view class="info-value">{{ verifyResult?.verifyTime || "-" }}</view>
						</view>

					</view>


					<!-- 门店未签收提示 -->
					<view class="not-in-store-tip" v-if="verifyResult?.isInStore === 0">
						<uni-icons type="info-filled" size="20" color="var(--warning-color)" />
						<text>门店未签收，不参与活动抽奖</text>
					</view>
					<!-- 质量问题提示：该产品已退回，不可领取积分 -->
					<view class="not-in-store-tip" v-if="verifyResult?.isQualityIssue">
						<uni-icons type="info-filled" size="20" color="var(--warning-color)" />
						<text>该产品存在质量问题，无法领取积分</text>
					</view>
					<!-- 普通用户积分领取按钮 -->
					<view class="points-section"
						v-if="(user.info as any)?.identity == 'user' && verifyResult?.buyPoint > 0 && verifyResult?.isInStore === 1 && !verifyResult?.isQualityIssue">
						<button class="score-btn" :class="{ 'active-promotion': verifyResult?.isInActive }"
							@click="handleGetPoints">
							<view class="points-content">
								<uni-icons type="gift-filled" size="20" color="#ffffff" />
								<text v-if="!verifyResult?.isInActive">领取积分 +{{ verifyResult?.buyPoint }}</text>
								<view class="points-active-content" v-else>

									<text class="active-points">领取积分 +{{ verifyResult?.activeBuyPoint }}</text>
									<text class="original-points">{{ verifyResult?.buyPoint }}</text>
								</view>
							</view>
						</button>
						<view class="activity-time" v-if="verifyResult?.isInActive">
							<view>此商品正进行积分活动</view>
							活动时间：{{ verifyResult?.activeTimeRange }}
						</view>
					</view>
					<!-- 美容师·自家门店→销售奖励 -->
					<view class="points-section"
						v-else-if="(user.info as any)?.identity == 'expert' && verifyResult?.salePoint > 0 && verifyResult?.isInStore === 1 && isOwnDealer && !verifyResult?.isQualityIssue">
						<button class="score-btn" :class="{ 'active-promotion': verifyResult?.isInActive }"
							@click="showSalerConfirmDialog">
							<view class="points-content">
								<uni-icons type="wallet-filled" size="20" color="#ffffff" />
								<text v-if="!verifyResult?.isInActive">销售奖励 +{{ verifyResult?.salePoint }}</text>
								<view class="points-active-content" v-else>

									<text class="active-points">销售奖励 +{{ verifyResult?.activeSalePoint }}</text>
									<text class="original-points"> {{ verifyResult?.salePoint }}</text>
								</view>
							</view>
						</button>
						<view class="activity-time" v-if="verifyResult?.isInActive">
							<view>此商品正进行积分活动</view>
							活动时间：{{ verifyResult?.activeTimeRange }}
						</view>
					</view>
					<!-- 美容师·非自家门店→领取用户积分 -->
					<view class="points-section"
						v-else-if="(user.info as any)?.identity == 'expert' && verifyResult?.buyPoint > 0 && verifyResult?.isInStore === 1 && !isOwnDealer && !verifyResult?.isQualityIssue">
						<button class="score-btn" :class="{ 'active-promotion': verifyResult?.isInActive }"
							@click="handleGetPoints">
							<view class="points-content">
								<uni-icons type="gift-filled" size="20" color="#ffffff" />
								<text v-if="!verifyResult?.isInActive">领取积分 +{{ verifyResult?.buyPoint }}</text>
								<view class="points-active-content" v-else>

									<text class="active-points">领取积分 +{{ verifyResult?.activeBuyPoint }}</text>
									<text class="original-points">{{ verifyResult?.buyPoint }}</text>
								</view>
							</view>
						</button>
						<view class="activity-time" v-if="verifyResult?.isInActive">
							<view>此商品正进行积分活动</view>
							活动时间：{{ verifyResult?.activeTimeRange }}
						</view>
					</view>
					<!-- 导购人员积分记录按钮 -->
					<view class="points-section"
						v-else-if="(user.info as any)?.identity == 'guide' && verifyResult?.isSold === 1">
						<!-- 不可记录业绩时的范围提示 -->
						<view class="guide-range-tip" v-if="guideRangeStatus !== 'ok'">
							<uni-icons type="info-filled" size="20" color="var(--warning-color)" />
							<text>{{ guideRangeMessage }}</text>
						</view>
						<button class="score-btn" :class="{ 'active-promotion': verifyResult?.isInActive }"
							@click="showGuideConfirmDialog" v-if="canGuideRecordPerformance">
							<view class="points-content">
								<uni-icons type="wallet-filled" size="20" color="#ffffff" />
								<text>记录业绩</text>
							</view>
						</button>
						<view class="activity-time" v-if="verifyResult?.isInActive">
							<view>此商品正进行积分活动</view>
							活动时间：{{ verifyResult?.activeTimeRange }}
						</view>
					</view>
					<!-- 继续认证按钮 -->
					<button class="score-btn" @click="backToHome" v-else>
						<uni-icons type="gift-filled" size="20" color="#ffffff" />
						<text>继续认证</text>
					</button>
				</template>

				<!-- 验证失败状态 -->
				<template v-else-if="pageState === 'failed'">
					<view class="circle-icon failed">
						<uni-icons type="closeempty" size="48" color="var(--error-color)" />
					</view>
					<view class="main-title">验证失败</view>
					<view class="sub-title">{{
						errorMessage || "验证过程中遇到问题，请重试"
					}}</view>
					<view class="failed-actions">
						<button class="retry-btn" @click="startScan">
							<uni-icons type="refreshempty" size="18" color="#ffffff" />
							<text>重新扫码</text>
						</button>
						<button class="contact-btn" @click="contactService">
							<uni-icons type="chat" size="18" color="var(--text-secondary)" />
							<text>联系客服</text>
						</button>
					</view>
				</template>
			</view>

			<!-- 底部logo和文案 -->
			<view class="verify-bottom">
				<image class="logo-img" src="/static/logo.png" mode="widthFix" />
				<view class="bottom-desc">开启罗丽芬的美丽之旅</view>
			</view>

			<!-- 积分领取确认弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showPointsConfirmDialog" @click="hidePointsConfirmDialog">
				<view class="confirm-dialog" @click.stop>
					<view class="dialog-header">
						<view class="warning-icon">
							<uni-icons fontFamily="CustomFont" size="24" color="#C67C5C">{{
								"\ue710"
							}}</uni-icons>
						</view>
						<text class="dialog-title">领取积分奖励</text>
						<text class="dialog-subtitle">确认领取积分奖励吗？</text>
					</view>

					<view class="dialog-content">
						<view class="info-row">
							<text class="info-label">产品名称</text>
							<text class="info-value">{{
								verifyResult?.productName || "意林若出水芙蓉霜"
							}}</text>
						</view>
						<view class="info-row">
							<text class="info-label">产品编码</text>
							<text class="info-value">{{
								verifyResult?.codeValue || "XADA928423211"
							}}</text>
						</view>
						<view class="info-row">
							<text class="info-label">可获得积分</text>
							<text class="info-value positive">{{
								verifyResult?.activeBuyPoint || verifyResult?.buyPoint || 10
							}}</text>
						</view>
						<view class="phone-auth-tip" v-if="!hasBoundPhone">
							<uni-icons type="info-filled" size="14" color="var(--warning-color)" />
							<text>领取积分需先授权手机号，用于关联您的积分账户</text>
						</view>
					</view>

					<view class="dialog-actions">
						<button class="cancel-btn" @click="hidePointsConfirmDialog">
							<uni-icons type="closeempty" size="16" color="var(--text-secondary)" />
							<text>取消</text>
						</button>
						<!-- 未授权手机号：确认按钮替换为微信授权按钮（授权成功自动续领） -->
						<template v-if="!hasBoundPhone">
							<!-- #ifdef MP-WEIXIN -->
							<button class="confirm-submit-btn" open-type="getPhoneNumber"
								@getphonenumber="onGetPhoneNumber">
								<text>授权手机号后领取</text>
							</button>
							<!-- #endif -->
							<!-- #ifndef MP-WEIXIN -->
							<button class="confirm-submit-btn" @click="onPhoneGuide">
								<text>先绑定手机号再领取</text>
							</button>
							<!-- #endif -->
						</template>
						<button v-else class="confirm-submit-btn" @click="confirmGetPoints">
							<uni-icons type="checkmarkempty" size="16" color="#ffffff" />
							<text>确认领取</text>
						</button>
					</view>
				</view>
			</view>

			<!-- 积分领取失败弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showPointsFailedDialog" @click="hidePointsFailedDialog">
				<view class="confirm-dialog points-failed-dialog" @click.stop>
					<view class="dialog-header">
						<view class="error-icon">
							<uni-icons type="closeempty" size="32" color="var(--error-color)" />
						</view>
						<text class="dialog-title">积分领取失败</text>
						<text class="dialog-subtitle">很抱歉，积分领取过程中遇到了问题</text>
					</view>

					<view class="dialog-content">
						<view class="error-message">
							<view class="error-text">{{ failureReason }}</view>
							<view class="help-tips">
								<view class="tips-title">
									<uni-icons type="info-filled" size="16" color="var(--primary-color)" />
									<text>常见问题解决方法：</text>
								</view>
								<view class="tips-list">
									<view class="tip-item">• 确认扫描的是正品防伪码</view>
									<view class="tip-item">• 每个防伪码只能使用一次</view>
									<view class="tip-item">• 检查网络连接是否正常</view>
									<view class="tip-item">• 如问题持续存在，请联系客服</view>
								</view>
							</view>
						</view>
					</view>

					<view class="dialog-actions">
						<!-- <button class="secondary-btn" @click="retryGetPoints">
							<uni-icons type="refreshempty" size="16" color="var(--text-secondary)" />
							<text>重试</text>
						</button> -->
						<button class="primary-btn" @click="contactService">
							<uni-icons type="chat" size="16" color="#ffffff" />
							<text>联系客服</text>
						</button>
					</view>
				</view>
			</view>

			<!-- 积分领取成功弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showPointsSuccessDialog" @click="hidePointsSuccessDialog">
				<view class="confirm-dialog points-success-dialog" @click.stop>
					<view class="dialog-header">
						<view class="success-icon">
							<uni-icons type="gift-filled" size="32" color="var(--success-color)" />
						</view>
						<text class="dialog-title">{{ (user.info as any)?.identity == 'expert' ? '销售奖励领取成功！' : '积分领取成功！'
						}}</text>
						<text class="dialog-subtitle">{{ (user.info as any)?.identity == 'expert' ? '恭喜您获得了销售奖励' :
							'恭喜您获得了专属积分奖励'
						}}</text>
					</view>

					<view class="dialog-content">
						<view class="points-display">
							<view class="points-number">+{{ earnedPoints }}</view>
							<view class="points-label">积分</view>
						</view>
						<view class="success-message">
							{{ (user.info as any)?.identity == 'expert' ? '销售奖励已成功存入您的账户，快去积分商城使用吧！' :
								'积分已成功存入您的账户，快去商城使用吧！' }}
						</view>
					</view>

					<view class="dialog-actions">
						<button class="secondary-btn" @click="continueVerify">
							<uni-icons type="scan" size="16" color="var(--text-secondary)" />
							<text>继续验真</text>
						</button>
						<button class="primary-btn" @click="navigateToMall">
							<uni-icons type="shop" size="16" color="#ffffff" />
							<text>前往商城</text>
						</button>
					</view>
				</view>
			</view>


			<!-- 激活销售积分确认弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showSalerDialog" @click="hideSalerConfirmDialog">
				<view class="confirm-dialog" @click.stop>
					<view class="dialog-header">
						<view class="warning-icon">
							<uni-icons fontFamily="CustomFont" size="24" color="#C67C5C">{{
								"\ue710"
							}}</uni-icons>
						</view>
						<text class="dialog-title">领取销售奖励</text>
						<text class="dialog-subtitle">确认领取吗？</text>
					</view>

					<view class="dialog-content">
						<view class="info-row">
							<text class="info-label">产品名称</text>
							<text class="info-value">{{
								verifyResult?.productName || "出水芙蓉霜"
							}}</text>
						</view>
						<view class="info-row">
							<text class="info-label">产品编码</text>
							<text class="info-value">{{
								verifyResult?.code || "XADA928423211"
							}}</text>
						</view>
						<view class="info-row">
							<text class="info-label">销售奖励</text>
							<text class="info-value">{{
								verifyResult?.activeSalePoint || verifyResult?.salePoint || 1
							}}</text>
						</view>
						<view class="phone-auth-tip" v-if="!hasBoundPhone">
							<uni-icons type="info-filled" size="14" color="var(--warning-color)" />
							<text>领取销售奖励需先授权手机号，用于关联您的账户</text>
						</view>
					</view>

					<view class="dialog-actions">
						<button class="cancel-btn" @click="hideSalerConfirmDialog">
							<uni-icons type="closeempty" size="16" color="var(--text-secondary)" />
							<text>取消</text>
						</button>
						<template v-if="!hasBoundPhone">
							<!-- #ifdef MP-WEIXIN -->
							<button class="confirm-submit-btn" open-type="getPhoneNumber"
								@getphonenumber="onGetPhoneNumber">
								<text>授权手机号后领取</text>
							</button>
							<!-- #endif -->
							<!-- #ifndef MP-WEIXIN -->
							<button class="confirm-submit-btn" @click="onPhoneGuide">
								<text>先绑定手机号再领取</text>
							</button>
							<!-- #endif -->
						</template>
						<button v-else class="confirm-submit-btn" @click="confirmSalerPoints">
							<uni-icons type="checkmarkempty" size="16" color="#ffffff" />
							<text>确认</text>
						</button>
					</view>
				</view>
			</view>

			<!-- 记录导购业绩弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showGuideDialog" @click="hideGuideConfirmDialog">
				<view class="confirm-dialog" @click.stop>
					<view class="dialog-header">
						<view class="warning-icon">
							<uni-icons fontFamily="CustomFont" size="24" color="#C67C5C">{{
								"\ue710"
							}}</uni-icons>
						</view>
						<text class="dialog-title">记录销售业绩</text>
						<text class="dialog-subtitle">确认记录吗？</text>
					</view>

					<view class="dialog-content">
						<view class="info-row">
							<text class="info-label">产品名称</text>
							<text class="info-value">{{
								verifyResult?.productName || "意林若出水芙蓉霜"
							}}</text>
						</view>
						<view class="info-row">
							<text class="info-label">产品编码</text>
							<text class="info-value">{{
								verifyResult?.code || "XADA928423211"
							}}</text>
						</view>
						<view class="phone-auth-tip" v-if="!hasBoundPhone">
							<uni-icons type="info-filled" size="14" color="var(--warning-color)" />
							<text>记录业绩需先授权手机号，用于关联您的身份账号</text>
						</view>
					</view>

					<view class="dialog-actions">
						<button class="cancel-btn" @click="hideGuideConfirmDialog">
							<uni-icons type="closeempty" size="16" color="var(--text-secondary)" />
							<text>取消</text>
						</button>
						<template v-if="!hasBoundPhone">
							<!-- #ifdef MP-WEIXIN -->
							<button class="confirm-submit-btn" open-type="getPhoneNumber"
								@getphonenumber="onGetPhoneNumber">
								<text>授权手机号后记录</text>
							</button>
							<!-- #endif -->
							<!-- #ifndef MP-WEIXIN -->
							<button class="confirm-submit-btn" @click="onPhoneGuide">
								<text>先绑定手机号再记录</text>
							</button>
							<!-- #endif -->
						</template>
						<button v-else class="confirm-submit-btn" @click="confirmGuidePerformance">
							<uni-icons type="checkmarkempty" size="16" color="#ffffff" />
							<text>确认</text>
						</button>
					</view>
				</view>
			</view>
		</view>
	</cl-page>
</template>

<script setup lang="ts">
import { onLoad, onShow } from "@dcloudio/uni-app";
import { ref, computed } from "vue";
import { useUserStore } from "/@/cool/store/user";
import { useBrandStore } from "/@/cool/store/brand";
import { service, useCool } from "/@/cool";
import { router } from "/@/cool/router";
import { useUi } from "/@/uni_modules/cool-ui";
const user = useUserStore();
const brand = useBrandStore();
const verifyResult = ref();
const isCommonUser = ref(true);
const code = ref("");
const ui = useUi();
const showSalerDialog = ref(false);
const showGuideDialog = ref(false);
const showPointsSuccessDialog = ref(false);
const showPointsFailedDialog = ref(false);
const showPointsConfirmDialog = ref(false);
const earnedPoints = ref(0);
const failureReason = ref("");
const globalConfig = ref<any>(null);
const customerServicePhone = ref("");
// 点击"开始扫码"时若未登录，先引导登录一次，登录成功返回后自动继续扫码
const pendingAutoScan = ref(false);

// 美容师门店归属判断
const expertDealerId = ref<number | null>(null);
const isOwnDealer = computed(() => {
	const expertId = expertDealerId.value;
	const codeDealerId = verifyResult.value?.currentDealerId;
	if (expertId == null || codeDealerId == null) return false;
	return Number(expertId) === Number(codeDealerId);
});

// 位置信息相关状态
interface LocationInfo {
	latitude: number;
	longitude: number;
	accuracy?: number;
}

const locationInfo = ref<LocationInfo | null>(null);
const locationPermissionGranted = ref(false);

// 本次扫码捕获到的定位（美导记录业绩时的距离校验用）
const scanLocation = ref<LocationInfo | null>(null);

// 位置获取工具函数
// 使用 getFuzzyLocation API 获取模糊位置，保护用户隐私
// 位置获取是可选的，不会影响产品验真的主要流程
const locationUtils = {
	// 获取用户位置（使用fuzzy location）
	async getFuzzyLocation(): Promise<LocationInfo | null> {
		return new Promise((resolve) => {
			uni.getFuzzyLocation({
				type: "wgs84",
				success: (res) => {
					console.log("获取模糊位置成功:", res);
					const location: LocationInfo = {
						latitude: res.latitude,
						longitude: res.longitude,
						accuracy: (res as any).accuracy || undefined,
					};
					locationInfo.value = location;
					locationPermissionGranted.value = true;
					resolve(location);
				},
				fail: (err) => {
					console.log("获取模糊位置失败:", err);
					locationPermissionGranted.value = false;
					// 不阻塞验真流程，返回null表示未获取到位置
					resolve(null);
				},
			});
		});
	},

	// 检查位置权限
	async checkLocationPermission(): Promise<boolean | null> {
		return new Promise((resolve) => {
			uni.getSetting({
				success: (res) => {
					const locationAuth = (res.authSetting as any)["scope.userFuzzyLocation"];
					if (locationAuth === true) {
						locationPermissionGranted.value = true;
						resolve(true);
					} else if (locationAuth === false) {
						locationPermissionGranted.value = false;
						resolve(false);
					} else {
						// 未授权过，可以请求授权
						resolve(null);
					}
				},
				fail: () => {
					resolve(false);
				},
			});
		});
	},

	// 请求位置授权
	async requestLocationPermission(): Promise<boolean> {
		return new Promise((resolve) => {
			uni.authorize({
				scope: "scope.userFuzzyLocation",
				success: () => {
					locationPermissionGranted.value = true;
					resolve(true);
				},
				fail: () => {
					locationPermissionGranted.value = false;
					resolve(false);
				},
			});
		});
	},
};

// 美导记录业绩的距离限制（全局配置，0表示不限制）
const guideDistanceLimit = computed(
	() => Number(globalConfig.value?.guidePerformanceDistanceLimit) || 0
);

// 美导记录业绩的可用状态：ok-可记录 not-in-store-码不在门店 out-of-range-超出范围 no-guide-location-无法获取定位
const guideRangeStatus = computed<
	'ok' | 'not-in-store' | 'out-of-range' | 'no-guide-location'
>(() => {
	if ((user.info as any)?.identity !== 'guide') return 'ok';
	// 前提条件：码不在门店 → 禁止记录（与距离阈值无关）
	if (verifyResult.value?.isInStore !== 1) return 'not-in-store';
	const limit = guideDistanceLimit.value;
	if (limit <= 0) return 'ok'; // 距离未限制
	if (!scanLocation.value) return 'no-guide-location'; // 无法确认位置 → 禁止
	const distKm = verifyResult.value?.storeDistanceKm;
	if (distKm == null) return 'ok'; // 门店无坐标 → 放行
	if (distKm * 1000 > limit) return 'out-of-range';
	return 'ok';
});

// 美导是否可以点「记录业绩」
const canGuideRecordPerformance = computed(() => guideRangeStatus.value === 'ok');

// 美导不可记录业绩时的提示文案
const guideRangeMessage = computed(() => {
	if (guideRangeStatus.value === 'not-in-store') return '该码不在门店，无法记录业绩';
	if (guideRangeStatus.value === 'no-guide-location')
		return '无法获取您的位置信息，请开启定位权限后重新扫码再记录业绩';
	const distKm = verifyResult.value?.storeDistanceKm;
	return `您当前不在可记录业绩的范围内（距码所在门店约${distKm.toFixed(1)}公里），无法记录业绩`;
});

// 获取全局配置
async function loadGlobalConfig() {
	try {
		const res = await service.globalConf.conf.list();
		if (res && res.length > 0) {
			globalConfig.value = res[0];
			customerServicePhone.value = globalConfig.value.customerServicePhone || "";
		}
	} catch (error) {
		console.log("获取全局配置失败:", error);
	}
}

// 震动反馈工具函数
const vibrationUtils = {
	// 成功震动 - 轻快的双击
	success() {
		uni.vibrateShort({
			type: "light", // 轻震动
			success: () => {
				setTimeout(() => {
					uni.vibrateShort({ type: "light" });
				}, 100);
			},
		});
	},

	// 失败震动 - 强烈的三次震动
	error() {
		uni.vibrateLong({
			success: () => {
				setTimeout(() => {
					uni.vibrateShort({ type: "heavy" });
					setTimeout(() => {
						uni.vibrateShort({ type: "heavy" });
					}, 150);
				}, 200);
			},
		});
	},

	// 积分成功震动 - 庆祝模式（多次轻快震动）
	celebration() {
		const celebrate = (count: number) => {
			if (count > 0) {
				uni.vibrateShort({ type: "medium" });
				setTimeout(() => celebrate(count - 1), 80);
			}
		};
		celebrate(4); // 连续4次庆祝震动
	},

	// 警告震动 - 单次中等强度
	warning() {
		uni.vibrateShort({ type: "heavy" });
	},
};

// 页面状态：initial(初始), verifying(验证中), success(成功), failed(失败)
const pageState = ref("initial");
const errorMessage = ref("");
onShow(async () => {
	// 获取全局配置
	await loadGlobalConfig();

	// 点击"开始扫码"时引导登录，登录成功返回后自动继续扫码
	if (pendingAutoScan.value) {
		pendingAutoScan.value = false;
		if (user.token) {
			// 延迟到页面渲染稳定后再调起扫码
			setTimeout(() => startScan(), 300);
		}
		// 未登录成功（取消登录）则放弃自动扫码
	}

	// 检查位置权限状态（不阻塞页面显示）
	locationUtils
		.checkLocationPermission()
		.then((status) => {
			console.log("位置权限状态:", status);
		})
		.catch((err) => {
			console.log("检查位置权限失败:", err);
		});

	// 只有当有code时才进行验证
	if (code.value) {
		await performVerification();
	}

	// 已登录时同步品牌积分账户（用于"返回商城"按钮的展示判断）
	if (user.token) {
		try {
			const accounts = await service.user.account.listByUserId({
				userId: user.info?.id,
			});
			brand.setBrandAccounts(accounts);
		} catch (e) {
			console.log("获取品牌积分账户失败:", e);
		}
	}

	if ((user.info as any)?.identity === "1") {
		isCommonUser.value = false;
	} else {
		isCommonUser.value = true;
	}
});

// 执行验证的函数
async function performVerification() {
	pageState.value = "verifying";
	try {
		// 尝试获取用户位置（可选，不影响验真流程）
		// 如果用户授权，将位置信息保存到验真日志中
		let userLocation: LocationInfo | null = null;
		try {
			// 检查位置权限状态
			const permissionStatus = await locationUtils.checkLocationPermission();

			if (permissionStatus === true) {
				// 已授权，直接获取位置
				userLocation = await locationUtils.getFuzzyLocation();
			} else if (permissionStatus === null) {
				// 未授权过，尝试请求授权
				const authResult = await locationUtils.requestLocationPermission();
				if (authResult) {
					userLocation = await locationUtils.getFuzzyLocation();
				}
			}
			// permissionStatus === false 表示用户已拒绝，不再请求
		} catch (locationError) {
			console.log("位置获取过程中出现错误:", locationError);
			// 位置获取失败不影响验真流程
		}

		// 记录本次扫码定位（美导记录业绩时的距离校验用）
		scanLocation.value = userLocation;

		// 构建验真请求参数
		const verifyParams: any = {
			code: code.value,
		};

		// 如果获取到位置信息，则添加到请求参数中
		if (userLocation) {
			verifyParams.location = {
				latitude: userLocation.latitude,
				longitude: userLocation.longitude,
			};
		}

		console.log("验真请求参数:", verifyParams);
		verifyResult.value = await service.itemcode.verify.verifyCode(verifyParams);
		pageState.value = "success";
		// 验证成功震动反馈
		vibrationUtils.success();
	} catch (e: any) {
		pageState.value = "failed";
		errorMessage.value = e.message || "验证失败，请重试";
		// 验证失败震动反馈
		vibrationUtils.error();
	}
}

// 开始扫码
function startScan() {
	// 未登录时先引导登录一次，登录成功返回后自动继续扫码
	if (!user.token) {
		pendingAutoScan.value = true;
		router.login();
		return;
	}

	code.value = "";
	uni.scanCode({
		success: async (res) => {
			const scannedUrl = res.result;
			// 从扫码结果中提取code
			code.value = scannedUrl.split("/").pop() || "";
			if (code.value) {
				await performVerification();
			} else {
				pageState.value = "failed";
				errorMessage.value = "二维码格式不正确，请重试";
			}
		},
		fail: (err) => {
			console.log("扫码失败:", err);
			ui.showToast("扫码失败，请重试");
		},
	});
}

// 计算积分增加百分比
function calculatePointsIncrease(original: number, active: number): number {
	if (!original || original === 0) return 0;
	return Math.round(((active - original) / original) * 100);
}

// 显示积分领取确认弹窗
function showPointsConfirmDialogFunc() {
	showPointsConfirmDialog.value = true;
}

// 隐藏积分领取确认弹窗
function hidePointsConfirmDialog() {
	showPointsConfirmDialog.value = false;
}

// 确认领取积分
async function confirmGetPoints() {
	// 未授权手机号时确认按钮已被替换为授权按钮，此处为兜底
	if (!hasBoundPhone.value) return;
	hidePointsConfirmDialog();
	// const appId = uni.getAccountInfoSync().miniProgram.appId;
	try {
		const result = await service.user.account.addUserPointsByCode({
			code: code.value,
			// appId: appId,
		});
		// 假设接口返回积分数量，如果没有返回则使用默认值
		earnedPoints.value = result?.points || 10;
		showPointsSuccessDialog.value = true;
		// 积分成功庆祝震动
		vibrationUtils.celebration();
	} catch (e: any) {
		// 设置失败原因并显示失败弹窗
		failureReason.value = getFailureMessage(e);
		showPointsFailedDialog.value = true;
		// 积分领取失败警告震动
		vibrationUtils.warning();
	}
}

async function handleGetPoints() {
	// 显示确认弹窗而不是直接执行积分领取
	showPointsConfirmDialogFunc();
}

// 是否已授权手机号（手机号是与后台导入积分账户关联的唯一凭证，领取前必须授权）
const hasBoundPhone = computed(() => !!user.info?.phone);

// H5 端无微信手机号授权能力，引导去个人资料绑定
function onPhoneGuide() {
	ui.showToast("请先在「我的-个人资料」中绑定手机号后领取积分");
}

// 微信 getPhoneNumber 授权按钮回调：授权成功后自动继续当前领取动作
async function onGetPhoneNumber(e: any) {
	const { detail } = e;
	if (detail.errMsg !== "getPhoneNumber:ok") {
		ui.showToast("未授权手机号，无法领取积分");
		return; // 弹窗保持打开，可重试或取消
	}
	try {
		await service.user.info.bindMiniPhone({ code: detail.code });
		await user.get(); // 刷新 user.info（phone 已回填）
		ui.showToast("手机号授权成功");
		runCurrentClaim(); // 授权后自动续领，无需再点确认
	} catch (err: any) {
		ui.showToast(err.message || "手机号绑定失败，请重试");
	}
}

// 按当前打开的弹窗重放领取动作（授权成功后自动续领；同一个人不同场景可能领不同积分池）
function runCurrentClaim() {
	if (showSalerDialog.value) {
		confirmSalerPoints();
	} else if (showGuideDialog.value) {
		confirmGuidePerformance();
	} else {
		confirmGetPoints();
	}
}

async function confirmGuidePerformance() {
	// 未授权手机号时确认按钮已被替换为授权按钮，此处为兜底
	if (!hasBoundPhone.value) return;
	try {
		await service.user.performance.add({
			userId: user.info?.id,
			code: verifyResult?.value.code,
			latitude: scanLocation.value?.latitude,
			longitude: scanLocation.value?.longitude,
			productId: verifyResult.value?.productId,
			productName: verifyResult.value?.productName,
			brandId: verifyResult.value?.brandId,
			brandName: verifyResult.value?.brandName,
		});
		ui.showToast({
			message: "记录成功",
			type: "success",
		});
		hideGuideConfirmDialog();

	} catch (e: any) {
		console.log(e)
		ui.showToast({
			message: e.message,
			type: "error",
		});
		hideGuideConfirmDialog();

	}
	const timeoutId = setTimeout(() => {
		clearTimeout(timeoutId);
		uni.reLaunch({
			url: "/pages/scan/verify",
		});
	}, 1000);
}

// 根据错误信息获取用户友好的失败原因
function getFailureMessage(error: any) {
	const message = error.message || "";
	const code = error.code || "";

	// 根据不同的错误类型返回不同的提示信息
	if (
		message.includes("已领取") ||
		message.includes("已使用") ||
		code === "POINTS_ALREADY_CLAIMED"
	) {
		return "该产品的积分奖励已经被领取过了，每个防伪码只能领取一次积分。";
	} else if (message.includes("无效") || message.includes("不存在") || code === "INVALID_CODE") {
		return "防伪码无效或不存在，请确认扫描的是正品防伪码。";
	} else if (message.includes("过期") || code === "CODE_EXPIRED") {
		return "防伪码已过期，无法领取积分奖励。";
	} else if (code === 1002 || message.includes("授权手机号")) {
		return "请先授权手机号后再领取积分";
	} else if (code === 1003 || message.includes("绑定其他账号")) {
		return "该手机号已绑定其他账号，请联系客服";
	} else if (message.includes("网络") || code === "NETWORK_ERROR") {
		return "网络连接异常，请检查网络后重试。";
	} else if (message.includes("服务器") || code === "SERVER_ERROR") {
		return "服务器繁忙，请稍后重试。";
	} else {
		return message || "积分领取失败，请联系客服获取帮助。";
	}
}

function showSalerConfirmDialog() {
	showSalerDialog.value = true;
}

function showGuideConfirmDialog() {
	showGuideDialog.value = true;
}

function hideGuideConfirmDialog() {
	showGuideDialog.value = false;
}

function hideSalerConfirmDialog() {
	showSalerDialog.value = false;
}

function hidePointsSuccessDialog() {
	showPointsSuccessDialog.value = false;
}

function hidePointsFailedDialog() {
	showPointsFailedDialog.value = false;
}

// 跳转到商城小程序
// async function navigateToMall(brandId: number) {
// 	hidePointsSuccessDialog();
// 	const res = await service.brand.conf.list({ brandId });
// 	const brandConf = res[0];
// 	// 跳转到其他小程序
// 	if (brandConf?.appId) {
// 		uni.navigateToMiniProgram({
// 			appId: brandConf.appId,
// 			path: "/pages/index/index",
// 			success: () => {
// 				console.log("跳转成功");
// 			},
// 		});
// 	} else {
// 		ui.showToast("商城配置错误");
// 	}
// }

// 返回商城：美容师去美容师商城；其余用户（含无品牌积分账户）返回上一页/回首页。
// 首页已取消无账户强制分流，返回商城后直接停留，顶部卡片展示"扫码验真开启好礼兑换"引导
function navigateToMall() {
	hidePointsSuccessDialog();
	if ((user.info as any)?.identity === 'expert') {
		uni.redirectTo({ url: '/pages/expert/mall' });
		return;
	}
	router.back();
}

// 关闭弹窗并返回首页
function backToHome() {
	hidePointsSuccessDialog();
	router.push({
		path: "/pages/scan/verify",
		mode: "reLaunch",
	});
}

// 继续验真：关闭弹窗并重置页面状态，直接进入扫码流程
function continueVerify() {
	resetToInitial();
	startScan();
}

// 联系客服
function contactService() {
	hidePointsFailedDialog();

	// 检查是否有配置客服电话
	if (!customerServicePhone.value) {
		ui.showToast("客服电话未配置，请稍后再试");
		return;
	}

	// 直接拨打客服电话
	uni.makePhoneCall({
		phoneNumber: customerServicePhone.value,
		success: () => {
			console.log("拨打客服电话成功");
		},
		fail: (err) => {
			console.log("拨打客服电话失败:", err);
			ui.showToast("拨打电话失败，请手动拨打：" + customerServicePhone.value);
		}
	});
}

// 重试领取积分
function retryGetPoints() {
	hidePointsFailedDialog();
	handleGetPoints();
}

// 返回到初始页面状态（不跳转，不重载）
function resetToInitial() {
	// 关闭可能打开的弹窗
	hidePointsSuccessDialog();
	hidePointsFailedDialog();
	hideSalerConfirmDialog();
	hideGuideConfirmDialog();
	// 重置核心状态
	pageState.value = 'initial';
	code.value = '';
	errorMessage.value = '';
	verifyResult.value = null;
}

async function confirmSalerPoints() {
	// 未授权手机号时确认按钮已被替换为授权按钮，此处为兜底
	if (!hasBoundPhone.value) return;
	try {
		const result = await service.user.account.addSalerPointsByCode({ code: code.value });
		hideSalerConfirmDialog();

		// 销售积分激活成功震动
		vibrationUtils.success();

		// 设置积分数量并显示成功弹窗
		earnedPoints.value = result?.points || result?.earnedPoints || verifyResult.value?.salePoint || 1;
		showPointsSuccessDialog.value = true;
		// 积分成功庆祝震动
		vibrationUtils.celebration();

	} catch (e: any) {
		// 激活失败警告震动
		hideSalerConfirmDialog();
		vibrationUtils.warning();
		// 设置失败原因并显示失败弹窗
		failureReason.value = getFailureMessage(e);
		showPointsFailedDialog.value = true;
	}
}

onLoad(async (options) => {
	// 美容师扫码时，获取其所属门店ID用于门店归属判断
	if ((user.info as any)?.identity === 'expert' && (user.info as any)?.identityId) {
		try {
			const expertInfo = await service.user.expert.info({ id: (user.info as any).identityId });
			expertDealerId.value = expertInfo?.dealerId || null;
			console.log('美容师门店ID:', expertDealerId.value);
		} catch (e) {
			console.log('获取美容师信息失败', e);
		}
	}

	if (options?.q) {
		const q = decodeURIComponent(options.q); // 获取到二维码原始链接内容
		const scancode_time = parseInt(options?.scancode_time); // 获取用户扫码时间 UNIX 时间戳
		// 获取 q 中最后的参数q的形式如下 https://yima.luolifen.cn/verify/123456
		code.value = q.split("/").pop() || "";
		console.log("code", code.value);

	} else {
		// 没有参数时保持初始状态
		pageState.value = "initial";
		console.log("没有扫码参数，显示初始状态");
	}
});
</script>

<style lang="scss" scoped>
// 全局样式重置
page {
	height: 100%;
	background: #f8fafb;
}

// cl-page 组件样式重置
::v-deep .cl-page {
	height: 100%;
	min-height: 100vh;
	background: transparent;
}

// 设计系统变量
:root {
	// 主色调 - 基于品牌橙色的专业配色
	--primary-color: #e5622e;
	--primary-light: #f2853c;
	--primary-dark: #cc5528;
	--primary-bg: #fff7f2;

	// 功能色彩
	--success-color: #2dbe60;
	--success-bg: #f0faf3;
	--error-color: #e74c3c;
	--error-bg: #fdf2f2;
	--warning-color: #f39c12;
	--warning-bg: #fef9e7;
	--promotion-color: #e74c3c; // 活动促销红色
	--promotion-bg: #fdf2f2; // 活动促销背景色

	// 中性色系
	--text-primary: #1a1a1a;
	--text-secondary: #4a4a4a;
	--text-tertiary: #7a7a7a;
	--text-disabled: #bdbdbd;

	// 背景色系
	--bg-primary: #ffffff;
	--bg-secondary: #f8fafb;
	--bg-tertiary: #f1f3f5;
	--border-color: #e5e7eb;

	// 阴影系统
	--shadow-sm: 0 2rpx 8rpx rgba(0, 0, 0, 0.04);
	--shadow-md: 0 8rpx 24rpx rgba(0, 0, 0, 0.08);
	--shadow-lg: 0 16rpx 48rpx rgba(0, 0, 0, 0.12);

	// 圆角系统
	--radius-sm: 8rpx;
	--radius-md: 16rpx;
	--radius-lg: 24rpx;
	--radius-xl: 32rpx;
}

/* 顶部返回初始状态按钮样式 */
.verify-page {
	position: relative;
}

/* 返回按钮样式 - 与小程序胶囊对齐 */
.back-btn {
	position: fixed;
	top: 100rpx;
	/* 与胶囊顶部对齐 */
	left: 32rpx;
	z-index: 10;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 64rpx;
	/* 标准胶囊高度为64rpx */
	height: 64rpx;
	/* 与小程序胶囊高度一致 */

	/* 使用接近白色的背景 */
	/* 更明显的阴影 */
	transition: all 0.3s ease;

	/* 确保与胶囊在同一视觉层级 */
	// border: 1rpx solid rgba(0, 0, 0, 0.08);

	/* 确保图标完美居中 */
	line-height: 1;
}


.verify-page {
	min-height: 100vh;
	height: 100%;
	background: linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%);
	position: relative;
	overflow-x: hidden;
	padding-bottom: env(safe-area-inset-bottom);

	// 确保背景始终填满整个屏幕
	&::before {
		content: "";
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%);
		z-index: -1;
	}

	// 为了兼容性，确保页面内容区域也有背景
	&::after {
		content: "";
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%);
		z-index: -2;
		min-height: 100vh;
	}
}

.bg-img {
	position: absolute;
	top: 0;
	left: 0;
	width: 100vw;
	height: 60vh; // 使用视口高度，更好适配不同屏幕
	min-height: 380rpx; // 保持最小高度
	max-height: 600rpx; // 限制最大高度
	z-index: 0;
	opacity: 0.95;
	object-fit: cover; // 确保图片覆盖整个区域
}

.header {
	position: relative;
	z-index: 2;
	display: flex;
	align-items: center;
	justify-content: space-between;
	height: 88rpx;
	padding: 0 32rpx;
	background: transparent;

	.title {
		font-size: 32rpx;
		font-weight: bold;
		flex: 1;
		text-align: center;
		margin-left: -24rpx; // 让标题居中
	}

	.header-right {
		display: flex;
		align-items: center;
		gap: 16rpx;
	}
}

.result-card {
	position: relative;
	z-index: 2;
	margin: 200rpx 32rpx 0 32rpx;
	background: var(--bg-primary);
	border: 2rpx solid rgba(229, 98, 46, 0.08);
	border-radius: var(--radius-xl);
	box-shadow: var(--shadow-lg);
	padding: 64rpx 40rpx 48rpx 40rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	box-sizing: border-box;
	backdrop-filter: blur(10rpx);
}

.circle-icon {
	width: 120rpx;
	height: 120rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 32rpx;
	box-shadow: var(--shadow-md);
	position: relative;

	&::before {
		content: "";
		position: absolute;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		background: linear-gradient(135deg, transparent 30%, rgba(255, 255, 255, 0.3));
		top: 0;
		left: 0;
	}

	&.initial {
		background: linear-gradient(135deg, var(--bg-tertiary), var(--bg-secondary));
		border: 3rpx solid var(--border-color);
	}

	&.verifying {
		background: linear-gradient(135deg, var(--primary-bg), var(--primary-light));
		border: 3rpx solid var(--primary-color);
		animation:
			rotate 2s linear infinite,
			pulse 1.5s ease-in-out infinite;
	}

	&.success {
		background: linear-gradient(135deg, var(--success-bg), var(--success-color));
		border: 3rpx solid var(--success-color);
		animation: success-pop 0.6s ease-out;
	}

	&.failed {
		background: linear-gradient(135deg, var(--error-bg), var(--error-color));
		border: 3rpx solid var(--error-color);
		animation: shake 0.5s ease-in-out;
	}
}

// 动画系统
@keyframes rotate {
	from {
		transform: rotate(0deg);
	}

	to {
		transform: rotate(360deg);
	}
}

@keyframes pulse {

	0%,
	100% {
		transform: scale(1);
		opacity: 1;
	}

	50% {
		transform: scale(1.05);
		opacity: 0.8;
	}
}

@keyframes success-pop {
	0% {
		transform: scale(0.8);
		opacity: 0;
	}

	50% {
		transform: scale(1.1);
	}

	100% {
		transform: scale(1);
		opacity: 1;
	}
}

@keyframes shake {

	0%,
	100% {
		transform: translateX(0);
	}

	25% {
		transform: translateX(-10rpx);
	}

	75% {
		transform: translateX(10rpx);
	}
}

.main-title {
	font-size: 42rpx;
	font-weight: 700;
	color: var(--text-primary);
	margin-bottom: 0rpx;
	letter-spacing: 1rpx;
	line-height: 1.3;
	text-align: center;
}

.sub-title {
	font-size: 30rpx;
	font-weight: 400;
	color: var(--text-secondary);
	margin: 24rpx 16rpx;
	line-height: 1.4;
	text-align: center;
	letter-spacing: 0.5rpx;
}

.info-table {
	width: 100%;
	background: var(--bg-secondary);
	border: 1rpx solid var(--border-color);
	border-radius: var(--radius-md);
	padding: 32rpx 28rpx;
	margin: 32rpx 0;
	display: flex;
	flex-direction: column;
	gap: 20rpx;
	box-sizing: border-box;
	box-shadow: var(--shadow-sm);
}

.info-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 16rpx 0;
	border-bottom: 1rpx solid rgba(229, 98, 46, 0.08);

	&:last-child {
		border-bottom: none;
	}
}

.info-label {
	color: var(--text-tertiary);
	font-size: 28rpx;
	font-weight: 500;
	letter-spacing: 0.5rpx;
}

.info-value {
	color: var(--text-primary);
	font-weight: 600;
	font-size: 30rpx;
	letter-spacing: 0.5rpx;
}

.result-ok {
	color: var(--success-color);
	font-weight: 700;
	position: relative;

	&::before {
		content: "✓";
		margin-right: 8rpx;
		font-size: 24rpx;
	}
}

.points-section {
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;
}

.score-btn {
	width: 100%;
	height: 96rpx;
	background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
	color: var(--bg-primary);
	font-size: 32rpx;
	font-weight: 700;
	border: none;
	border-radius: var(--radius-md);
	margin-top: 32rpx;
	box-shadow: 0 8rpx 24rpx rgba(229, 98, 46, 0.25);
	position: relative;
	overflow: hidden;
	transition: all 0.3s ease;
	letter-spacing: 1rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	padding: 0 32rpx;

	&::before {
		content: "";
		position: absolute;
		top: 0;
		left: -100%;
		width: 100%;
		height: 100%;
		background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
		transition: left 0.5s ease;
	}

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 4rpx 12rpx rgba(229, 98, 46, 0.3);
	}

	&:hover::before {
		left: 100%;
	}

	&.active-promotion {
		background: linear-gradient(135deg, var(--promotion-color), #ff6b6b);
		box-shadow: 0 8rpx 24rpx rgba(231, 76, 60, 0.4);

		&:active {
			box-shadow: 0 4rpx 12rpx rgba(231, 76, 60, 0.5);
		}
	}

	.points-content {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;
		width: 100%;

		.points-active-content {
			display: flex;
			flex-direction: row;
			align-items: center;
			justify-content: center;
			gap: 4rpx;

			.original-points {
				font-size: 24rpx;
				text-decoration: line-through;
				opacity: 0.8;
			}

			.active-points {
				font-size: 36rpx;
				font-weight: 700;
			}

			.points-increase {
				font-size: 20rpx;
				background: rgba(255, 255, 255, 0.2);
				border-radius: 20rpx;
				padding: 2rpx 12rpx;
				margin-top: 4rpx;
			}
		}
	}

	.uni-icons {
		z-index: 1;
		flex-shrink: 0;
	}

	text {
		z-index: 1;
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

// 活动促销按钮脉冲动画
@keyframes pulse-promotion {

	0%,
	100% {
		transform: scale(1);
		box-shadow: 0 8rpx 24rpx rgba(231, 76, 60, 0.4);
	}

	50% {
		transform: scale(1.02);
		box-shadow: 0 12rpx 32rpx rgba(231, 76, 60, 0.6);
	}
}

.activity-time {
	font-size: 24rpx;
	color: var(--text-secondary);
	margin-top: 16rpx;
	padding: 8rpx 24rpx;
	background: rgba(231, 76, 60, 0.1);
	border-radius: 20rpx;
	border: 1rpx solid rgba(231, 76, 60, 0.2);
}

.verify-bottom {
	margin-top: 120rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	padding-bottom: 60rpx;

	.logo-img {
		width: 60rpx;
		height: 60rpx;
		margin-bottom: 40rpx;
		opacity: 0.8;
		filter: drop-shadow(0 4rpx 8rpx rgba(0, 0, 0, 0.1));
	}

	.bottom-desc {
		font-size: 26rpx;
		color: var(--text-tertiary);
		letter-spacing: 2rpx;
		font-weight: 500;
		text-align: center;
	}
}

/* 确认弹窗样式 */
.confirm-dialog-overlay {
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background: rgba(26, 26, 26, 0.6);
	backdrop-filter: blur(8rpx);
	display: flex;
	align-items: center;
	justify-content: center;
	z-index: 9999;
	animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
	from {
		opacity: 0;
	}

	to {
		opacity: 1;
	}
}

.confirm-dialog {
	width: 640rpx;
	max-width: 90vw;
	background: var(--bg-primary);
	border-radius: var(--radius-lg);
	overflow: hidden;
	box-shadow: 0 24rpx 64rpx rgba(0, 0, 0, 0.15);
	border: 1rpx solid var(--border-color);
	animation: slideUp 0.4s ease-out;
}

@keyframes slideUp {
	from {
		transform: translateY(60rpx);
		opacity: 0;
	}

	to {
		transform: translateY(0);
		opacity: 1;
	}
}

.dialog-header {
	padding: 56rpx 40rpx 40rpx 40rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
	background: linear-gradient(135deg, var(--primary-bg), rgba(255, 255, 255, 0.95));
}

.warning-icon {
	width: 96rpx;
	height: 96rpx;
	background: linear-gradient(135deg, var(--warning-bg), var(--warning-color));
	border: 3rpx solid var(--warning-color);
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 32rpx;
	box-shadow: 0 8rpx 24rpx rgba(243, 156, 18, 0.2);
	position: relative;

	&::before {
		content: "";
		position: absolute;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		background: linear-gradient(135deg, transparent 30%, rgba(255, 255, 255, 0.3));
		top: 0;
		left: 0;
	}
}

.dialog-title {
	font-size: 38rpx;
	font-weight: 700;
	color: var(--text-primary);
	margin-bottom: 20rpx;
	letter-spacing: 1rpx;
	line-height: 1.3;
}

.dialog-subtitle {
	font-size: 28rpx;
	font-weight: 400;
	color: var(--text-secondary);
	line-height: 1.5;
	letter-spacing: 0.5rpx;
	max-width: 480rpx;
}

.dialog-content {
	padding: 32rpx 40rpx;
	background: var(--bg-primary);
	border-top: 1rpx solid var(--border-color);
	border-bottom: 1rpx solid var(--border-color);
}

.dialog-content .info-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20rpx 0;
	border-bottom: 1rpx solid rgba(229, 98, 46, 0.08);

	&:last-child {
		border-bottom: none;
	}
}

.dialog-content .info-label {
	font-size: 28rpx;
	font-weight: 500;
	color: var(--text-tertiary);
	letter-spacing: 0.5rpx;
}

.dialog-content .info-value {
	font-size: 30rpx;
	color: var(--text-primary);
	font-weight: 600;
	letter-spacing: 0.5rpx;

	&.positive {
		color: var(--primary-color);
		font-weight: 700;
	}
}

.phone-auth-tip {
	display: flex;
	align-items: center;
	gap: 8rpx;
	margin-top: 16rpx;
	padding: 12rpx 16rpx;
	background: rgba(230, 106, 43, 0.06);
	border-radius: 12rpx;
	font-size: 24rpx;
	color: var(--warning-color);
	line-height: 1.4;
}

.dialog-actions {
	display: flex;
	padding: 40rpx;
	gap: 24rpx;
	background: var(--bg-secondary);
}

.cancel-btn {
	flex: 1;
	height: 88rpx;
	background: var(--bg-primary);
	color: var(--text-secondary);
	border: 2rpx solid var(--border-color);
	border-radius: var(--radius-md);
	font-size: 28rpx;
	font-weight: 600;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(1rpx);
		background: var(--bg-tertiary);
		border-color: var(--text-tertiary);
	}

	.uni-icons {
		flex-shrink: 0;
	}

	text {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

.cancel-btn::after {
	border: none;
}

.confirm-submit-btn {
	flex: 1;
	height: 88rpx;
	background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
	color: var(--bg-primary);
	border: none;
	border-radius: var(--radius-md);
	font-size: 28rpx;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	box-shadow: 0 4rpx 16rpx rgba(229, 98, 46, 0.25);
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 2rpx 8rpx rgba(229, 98, 46, 0.3);
	}

	.uni-icons {
		flex-shrink: 0;
	}

	text {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

.confirm-submit-btn::after {
	border: none;
}

/* 积分失败弹窗样式 */
.points-failed-dialog {
	.dialog-header {
		background: linear-gradient(135deg, var(--error-bg), rgba(255, 255, 255, 0.95));
	}

	.error-icon {
		width: 96rpx;
		height: 96rpx;
		background: linear-gradient(135deg, var(--error-bg), var(--error-color));
		border: 3rpx solid var(--error-color);
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 32rpx;
		box-shadow: 0 8rpx 24rpx rgba(231, 76, 60, 0.2);
		position: relative;
		animation: error-shake 0.5s ease-in-out;

		&::before {
			content: "";
			position: absolute;
			width: 100%;
			height: 100%;
			border-radius: 50%;
			background: linear-gradient(135deg, transparent 30%, rgba(255, 255, 255, 0.3));
			top: 0;
			left: 0;
		}
	}
}

@keyframes error-shake {

	0%,
	100% {
		transform: translateX(0);
	}

	25% {
		transform: translateX(-8rpx);
	}

	75% {
		transform: translateX(8rpx);
	}
}

.error-message {
	padding: 16rpx 0;
}

.error-text {
	font-size: 30rpx;
	color: var(--text-primary);
	line-height: 1.5;
	margin-bottom: 32rpx;
	text-align: center;
	letter-spacing: 0.5rpx;
	font-weight: 500;
}

.help-tips {
	padding: 24rpx;
	background: var(--bg-secondary);
	border-radius: var(--radius-md);
	border: 1rpx solid var(--border-color);
}

.tips-title {
	display: flex;
	align-items: center;
	gap: 12rpx;
	margin-bottom: 20rpx;

	.uni-icons {
		flex-shrink: 0;
		width: 32rpx;
		height: 32rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(229, 98, 46, 0.1);
		border-radius: 50%;
	}

	text {
		font-size: 28rpx;
		font-weight: 600;
		color: var(--text-primary);
		letter-spacing: 0.5rpx;
	}
}

.tips-list {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
}

.tip-item {
	font-size: 26rpx;
	color: var(--text-secondary);
	line-height: 1.4;
	letter-spacing: 0.5rpx;
	padding-left: 16rpx;
}

/* 积分成功弹窗样式 */
.points-success-dialog {
	.dialog-header {
		background: linear-gradient(135deg, var(--success-bg), rgba(255, 255, 255, 0.95));
	}

	.success-icon {
		width: 96rpx;
		height: 96rpx;
		background: linear-gradient(135deg, var(--success-bg), var(--success-color));
		border: 3rpx solid var(--success-color);
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 32rpx;
		box-shadow: 0 8rpx 24rpx rgba(45, 190, 96, 0.2);
		position: relative;
		animation: success-bounce 0.6s ease-out;

		&::before {
			content: "";
			position: absolute;
			width: 100%;
			height: 100%;
			border-radius: 50%;
			background: linear-gradient(135deg, transparent 30%, rgba(255, 255, 255, 0.3));
			top: 0;
			left: 0;
		}
	}
}

@keyframes success-bounce {
	0% {
		transform: scale(0);
		opacity: 0;
	}

	50% {
		transform: scale(1.2);
	}

	100% {
		transform: scale(1);
		opacity: 1;
	}
}

.points-display {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 32rpx 0;
	margin: 16rpx 0;
	background: linear-gradient(135deg, var(--success-bg), rgba(45, 190, 96, 0.05));
	border-radius: var(--radius-md);
	border: 2rpx solid rgba(45, 190, 96, 0.15);
	position: relative;
	overflow: hidden;

	&::before {
		content: "";
		position: absolute;
		top: 0;
		left: -100%;
		width: 100%;
		height: 100%;
		background: linear-gradient(90deg, transparent, rgba(45, 190, 96, 0.1), transparent);
		animation: shimmer-success 2s infinite;
	}
}

@keyframes shimmer-success {
	0% {
		left: -100%;
	}

	100% {
		left: 100%;
	}
}

.points-number {
	font-size: 72rpx;
	font-weight: 800;
	color: var(--success-color);
	line-height: 1;
	margin-bottom: 8rpx;
	text-shadow: 0 2rpx 8rpx rgba(45, 190, 96, 0.3);
	animation: count-up 1s ease-out 0.3s both;
}

@keyframes count-up {
	from {
		transform: scale(0.5);
		opacity: 0;
	}

	to {
		transform: scale(1);
		opacity: 1;
	}
}

.points-label {
	font-size: 28rpx;
	font-weight: 600;
	color: var(--success-color);
	letter-spacing: 2rpx;
}

.success-message {
	text-align: center;
	font-size: 28rpx;
	color: var(--text-secondary);
	line-height: 1.5;
	margin-top: 24rpx;
	letter-spacing: 0.5rpx;
}

.primary-btn {
	flex: 1;
	height: 88rpx;
	background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
	color: var(--bg-primary);
	border: none;
	border-radius: var(--radius-md);
	font-size: 28rpx;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	box-shadow: 0 4rpx 16rpx rgba(229, 98, 46, 0.25);
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 2rpx 8rpx rgba(229, 98, 46, 0.3);
	}

	.uni-icons {
		flex-shrink: 0;
	}

	text {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

.secondary-btn {
	flex: 1;
	height: 88rpx;
	background: var(--bg-primary);
	color: var(--text-secondary);
	border: 2rpx solid var(--border-color);
	border-radius: var(--radius-md);
	font-size: 28rpx;
	font-weight: 600;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(1rpx);
		background: var(--bg-tertiary);
		border-color: var(--text-tertiary);
	}

	.uni-icons {
		flex-shrink: 0;
	}

	text {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

/* 经销商名称样式 */
.dealer-name {

	color: #888;
	font-size: 24rpx;


}

/* 初始状态样式 */
.initial-tip {
	width: 100%;
	padding: 24rpx 16rpx;
	display: flex;
	flex-direction: column;
	gap: 24rpx;
	margin: 32rpx 0;
	background: linear-gradient(135deg, var(--primary-bg), rgba(255, 255, 255, 0.8));
	border-radius: var(--radius-md);
	border: 1rpx solid rgba(229, 98, 46, 0.15);
}

.tip-item {
	display: flex;
	align-items: center;
	gap: 20rpx;
	font-size: 28rpx;
	color: var(--text-secondary);
	font-weight: 500;
	padding: 8rpx 0;

	.uni-icons {
		width: 40rpx;
		height: 40rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--primary-color);
		border-radius: 50%;
		color: white !important;
		font-size: 20rpx;
	}

	text {
		letter-spacing: 0.5rpx;
		line-height: 1.4;
	}
}

.scan-btn {
	width: 100%;
	height: 96rpx;
	background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
	color: var(--bg-primary);
	font-size: 32rpx;
	font-weight: 700;
	border: none;
	border-radius: var(--radius-md);
	margin-top: 32rpx;
	box-shadow: 0 8rpx 24rpx rgba(229, 98, 46, 0.25);
	position: relative;
	overflow: hidden;
	transition: all 0.3s ease;
	letter-spacing: 1rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;

	&::before {
		content: "";
		position: absolute;
		top: 0;
		left: -100%;
		width: 100%;
		height: 100%;
		background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
		transition: left 0.5s ease;
	}

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 4rpx 12rpx rgba(229, 98, 46, 0.3);
	}

	&:hover::before {
		left: 100%;
	}

	.uni-icons {
		z-index: 1;
	}

	text {
		z-index: 1;
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

/* 门店未签收提示样式 */
.not-in-store-tip {
	width: 100%;
	background: #fff9e6;
	border: 1rpx solid #f0ad4e;
	border-radius: var(--radius-md);
	padding: 32rpx 28rpx;
	margin: 32rpx 0;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	box-sizing: border-box;
	box-shadow: var(--shadow-sm);

	text {
		color: #d58512;
		font-size: 30rpx;
		font-weight: 600;
		letter-spacing: 0.5rpx;
	}

	.uni-icons {
		flex-shrink: 0;
		color: #d58512;
	}
}

/* 美导不可记录业绩时的范围提示样式 */
.guide-range-tip {
	width: 100%;
	background: var(--warning-bg);
	border: 1rpx solid var(--warning-color);
	border-radius: var(--radius-md);
	padding: 24rpx 28rpx;
	margin: 32rpx 0 0;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	box-sizing: border-box;
	box-shadow: var(--shadow-sm);

	text {
		color: var(--warning-color);
		font-size: 28rpx;
		font-weight: 600;
		letter-spacing: 0.5rpx;
		line-height: 1.4;
	}

	.uni-icons {
		flex-shrink: 0;
		color: var(--warning-color);
	}
}

/* 失败状态样式 */
.failed-actions {
	width: 100%;
	display: flex;
	gap: 20rpx;
	margin-top: 40rpx;
}

.retry-btn {
	flex: 1;
	height: 88rpx;
	background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
	color: var(--bg-primary);
	font-size: 28rpx;
	font-weight: 600;
	border: none;
	border-radius: var(--radius-md);
	box-shadow: 0 4rpx 16rpx rgba(229, 98, 46, 0.2);
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 2rpx 8rpx rgba(229, 98, 46, 0.3);
	}

	.uni-icons {
		flex-shrink: 0;
	}

	text {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

.contact-btn {
	flex: 1;
	height: 88rpx;
	background: var(--bg-secondary);
	color: var(--text-secondary);
	font-size: 28rpx;
	font-weight: 600;
	border: 2rpx solid var(--border-color);
	border-radius: var(--radius-md);
	box-shadow: var(--shadow-sm);
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;

	&:active {
		transform: translateY(1rpx);
		background: var(--bg-tertiary);
		border-color: var(--text-tertiary);
	}

	.uni-icons {
		flex-shrink: 0;
	}

	text {
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
	}
}

/* mall-btn 样式 - 轮廓风格，与主色调和谐但有所区别 */
.mall-btn {
	width: 100%;
	height: 88rpx;
	background: transparent;
	color: var(--primary-color);
	font-size: 32rpx;
	font-weight: 600;
	border: 3rpx solid var(--primary-color);
	border-radius: var(--radius-md);
	box-shadow: 0 4rpx 16rpx rgba(229, 98, 46, 0.15);
	position: relative;
	overflow: hidden;
	transition: all 0.3s ease;
	letter-spacing: 0.8rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;

	/* 悬浮时的渐变背景效果 */
	&::before {
		content: "";
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
		opacity: 0;
		transition: opacity 0.3s ease;
		z-index: 0;
	}

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 2rpx 8rpx rgba(229, 98, 46, 0.25);
		border-color: var(--primary-light);

		&::before {
			opacity: 1;
		}

		.uni-icons,
		text {
			color: #ffffff;
		}
	}

	&:hover::before {
		opacity: 0.1;
	}

	.uni-icons {
		z-index: 1;
		transition: color 0.3s ease;
	}

	text {
		z-index: 1;
		color: inherit;
		font-size: inherit;
		font-weight: inherit;
		transition: color 0.3s ease;
	}
}
</style>