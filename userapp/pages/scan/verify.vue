<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<cl-page :statusBar="false">
		<view class="verify-page">
			<!-- 返回按钮：页面左上方与小程序胶囊一行 -->
			<view class="back-btn" @click="resetToInitial" v-if="pageState !== 'initial'">
				<uni-icons type="back" size="24" :color="THEME.text1" />
			</view>


			<!-- 品牌主题色氛围背景：顶部光晕 + 渐变高光（纯 CSS，随品牌换肤） -->
			<view class="brand-bg"></view>

			<!-- 弹性留白：上 1 下 1（基础留白 140/100rpx 略有差值），让卡片自然居中（自适应各种屏高） -->
			<view class="v-flex v-flex-top"></view>

			<!-- 中间卡片 -->
			<view class="result-card" :class="'state-' + pageState">
				<!-- 初始状态 -->
				<template v-if="pageState === 'initial'">
					<view class="state-content">
						<view class="circle-icon initial">
							<uni-icons type="scan" size="56" color="#ffffff" />
						</view>
						<view class="main-title">护肤蜜友</view>
						<view class="sub-title">扫码验真 · 兑好礼</view>
						<view class="dealer-name" v-if="user.info?.dealerName">服务门店：{{ user.info?.dealerName }}</view>
						<!-- 平台承诺点：三列横排 -->
						<view class="initial-tip">
							<view class="tip-item">
								<uni-icons type="checkmarkempty" size="22" />
								<text>验真</text>
							</view>
							<view class="tip-item">
								<uni-icons type="gift" size="22" />
								<text>积分</text>
							</view>
							<view class="tip-item">
								<uni-icons type="shop" size="22" />
								<text>好礼</text>
							</view>
						</view>
						<button class="scan-btn" @click="startScan">
							<uni-icons type="scan" size="22" color="#ffffff" />
							<text>开始扫码</text>
						</button>
						<!-- 返回商城按钮 - 无论是否有账户都显示；无账户用户点击后回首页，顶部卡片展示扫码验真引导 -->
						<button class="mall-btn" @click="navigateToMall">
							<uni-icons type="shop" size="22" :color="THEME.primary" />
							<text>返回商城</text>
						</button>
					</view>
				</template>

				<!-- 验证中状态 -->
				<template v-else-if="pageState === 'verifying'">
					<view class="state-content">
						<view class="circle-icon verifying">
							<uni-icons type="loop" size="48" color="#ffffff" />
						</view>
						<view class="main-title">正在验证</view>
						<view class="sub-title">正在查询产品信息，请稍候...</view>
					</view>
				</template>

				<!-- 验证成功状态 -->
				<template v-else-if="pageState === 'success'">
					<view class="state-content">
						<view class="main-title">正品认证</view>
						<view class="sub-title">恭喜！该商品已通过官方正品认证</view>
						<!-- 认证徽章骑缝在证书顶部 -->
						<view class="circle-icon success cert-badge">
							<uni-icons type="checkmarkempty" size="48" color="#ffffff" />
						</view>
						<!-- 证书托底 -->
						<view class="cert-card">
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
							<view class="info-value code-value">{{ verifyResult.codeValue || "-" }}</view>
						</view>
						<view class="info-row">
							<view class="info-label">认证时间</view>
							<view class="info-value">{{ verifyResult?.verifyTime || "-" }}</view>
						</view>
						<!-- 证书落款与印章 -->
						<view class="cert-footer">罗丽芬官方 · 扫码验真</view>
						<view class="cert-stamp">
							<view class="stamp-text">
								<text>官方</text>
								<text>正品</text>
							</view>
						</view>
					</view>


					<!-- 检测报告入口：仅当该产品所属批次有可用报告时展示 -->
					<button
						class="report-btn"
						v-if="verifyResult?.inspectionReports?.length"
						@click="viewReport"
					>
						<uni-icons type="file-text" size="20" :color="THEME.primary" />
						<text>查看检测报告</text>
					</button>

					<!-- 门店未签收提示（电商产品不经门店流转，可正常领积分，不提示） -->
					<view class="not-in-store-tip" v-if="verifyResult?.isInStore === 0 && !verifyResult?.isEcommerce">
						<uni-icons type="info-filled" size="20" :color="THEME.warning" />
						<text>门店未签收，不参与活动抽奖</text>
					</view>
					<!-- 质量问题提示：该产品已退回，不可领取积分 -->
					<view class="not-in-store-tip" v-if="verifyResult?.isQualityIssue">
						<uni-icons type="info-filled" size="20" :color="THEME.warning" />
						<text>该产品存在质量问题，无法领取积分</text>
					</view>
					<!-- 普通用户积分领取按钮（电商产品不经门店流转，无门店签收也可领） -->
					<view class="points-section"
						:class="{ 'has-report': verifyResult?.inspectionReports?.length }"
						v-if="(user.info as any)?.identity == 'user' && verifyResult?.buyPoint > 0 && (verifyResult?.isEcommerce || verifyResult?.isInStore === 1) && !verifyResult?.isQualityIssue">
						<!-- 已被领取：按钮直接置灰，无需点击后再提示 -->
						<button class="score-btn claimed" v-if="verifyResult?.buyPointClaimed" disabled>
							<view class="points-content">
								<uni-icons type="checkmarkempty" size="20" :color="THEME.text4" />
								<text>积分已领取</text>
							</view>
						</button>
						<!-- 一键直领：已授权手机号点击直接领取；未授权时按钮即微信手机号授权按钮，授权后自动续领（v-else 对齐上方已领取分支） -->
						<template v-else>
							<!-- #ifdef MP-WEIXIN -->
							<button class="score-btn" v-if="!hasBoundPhone" open-type="getPhoneNumber"
								@getphonenumber="onGetPhoneNumber">
								<view class="points-content">
									<uni-icons type="gift-filled" size="20" color="#ffffff" />
									<text>授权手机号后领取</text>
								</view>
							</button>
							<!-- #endif -->
							<!-- #ifndef MP-WEIXIN -->
							<button class="score-btn" v-if="!hasBoundPhone" @click="onPhoneGuide">
								<view class="points-content">
									<uni-icons type="gift-filled" size="20" color="#ffffff" />
									<text>先绑定手机号再领取</text>
								</view>
							</button>
							<!-- #endif -->
							<button class="score-btn"
								:class="{ 'active-promotion': verifyResult?.isInActive, claiming }" v-else
								@click="claimPoints">
								<view class="points-content">
									<uni-icons type="gift-filled" size="20" color="#ffffff" />
									<text>{{ claiming ? '领取中…' : '领取积分' }}</text>
								</view>
							</button>
						</template>
						<view class="activity-time"
							v-if="verifyResult?.isInActive && !verifyResult?.buyPointClaimed">
							<view>此商品正进行积分活动</view>
							活动时间：{{ verifyResult?.activeTimeRange }}
						</view>
					</view>
					<!-- 美容师·自家门店→销售奖励；电商产品不受门店归属限制，美容师均可领取 -->
					<view class="points-section"
						v-else-if="(user.info as any)?.identity == 'expert' && verifyResult?.salePoint > 0 && !verifyResult?.isQualityIssue && (verifyResult?.isEcommerce || (verifyResult?.isInStore === 1 && isOwnDealer))">
						<!-- 已被领取：按钮直接置灰，无需点击后再提示 -->
						<button class="score-btn claimed" v-if="verifyResult?.salePointClaimed" disabled>
							<view class="points-content">
								<uni-icons type="checkmarkempty" size="20" :color="THEME.text4" />
								<text>销售奖励已领取</text>
							</view>
						</button>
						<!-- 一键直领：与积分领取一致；未授权时按钮即微信手机号授权按钮，授权后自动续领（v-else 对齐上方已领取分支） -->
						<template v-else>
							<!-- #ifdef MP-WEIXIN -->
							<button class="score-btn" v-if="!hasBoundPhone" open-type="getPhoneNumber"
								@getphonenumber="onGetPhoneNumber">
								<view class="points-content">
									<uni-icons type="wallet-filled" size="20" color="#ffffff" />
									<text>授权手机号后领取</text>
								</view>
							</button>
							<!-- #endif -->
							<!-- #ifndef MP-WEIXIN -->
							<button class="score-btn" v-if="!hasBoundPhone" @click="onPhoneGuide">
								<view class="points-content">
									<uni-icons type="wallet-filled" size="20" color="#ffffff" />
									<text>先绑定手机号再领取</text>
								</view>
							</button>
							<!-- #endif -->
							<button class="score-btn"
								:class="{ 'active-promotion': verifyResult?.isInActive, claiming }" v-else
								@click="claimSalerPoints">
								<view class="points-content">
									<uni-icons type="wallet-filled" size="20" color="#ffffff" />
									<text>{{ claiming ? '领取中…' : '领取销售奖励' }}</text>
								</view>
							</button>
						</template>
						<view class="activity-time"
							v-if="verifyResult?.isInActive && !verifyResult?.salePointClaimed">
							<view>此商品正进行积分活动</view>
							活动时间：{{ verifyResult?.activeTimeRange }}
						</view>
					</view>
					<!-- 美容师·非自家门店：仅验证真伪，不开放任何积分领取（落到下方「继续认证」按钮） -->
					<!-- 导购人员积分记录按钮 -->
					<view class="points-section"
						v-else-if="(user.info as any)?.identity == 'guide'">
						<!-- 不可记录业绩时的范围提示（定位被拒时附「去开启」入口，避免重扫死循环） -->
						<view class="guide-range-tip" v-if="guideRangeStatus !== 'ok'">
							<uni-icons type="info-filled" size="20" :color="THEME.warning" />
							<view class="guide-tip-body">
								<text>{{ guideRangeMessage }}</text>
								<button class="guide-tip-action"
									v-if="guideRangeStatus === 'no-guide-location'"
									@click="openLocationSetting">去开启定位权限</button>
							</view>
						</view>
						<!-- 业绩提交失败原因：后端拒绝时持久展示，重新扫码/重新验真后清除 -->
						<view class="guide-range-tip guide-perf-error-tip" v-if="guidePerfError">
							<uni-icons type="clear" size="20" :color="THEME.error" />
							<view class="guide-tip-body">
								<text>{{ guidePerfError }}</text>
							</view>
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
						<button class="score-btn" @click="continueVerify" v-else>
							<uni-icons type="gift-filled" size="20" color="#ffffff" />
							<text>继续认证</text>
						</button>
					</view>
				</template>

				<!-- 验证失败状态 -->
				<template v-else-if="pageState === 'failed'">
					<view class="state-content">
						<view class="circle-icon failed">
							<uni-icons type="closeempty" size="48" color="#ffffff" />
						</view>
						<view class="main-title">验证失败</view>
						<view class="sub-title">{{
							errorMessage || "验证过程中遇到问题，请重试"
						}}</view>
						<view class="failed-actions">
							<button class="retry-btn" @click="startScan">
								<uni-icons type="refreshempty" size="20" color="#ffffff" />
								<text>重新扫码</text>
							</button>
							<button class="contact-btn" @click="contactService">
								<uni-icons type="chat" size="20" :color="THEME.text2" />
								<text>联系客服</text>
							</button>
						</view>
					</view>
				</template>
			</view>

			<view class="v-flex v-flex-bottom"></view>

			<!-- 底部当前品牌标识与文案；未识别品牌（未登录等）时回落平台 logo 与文案 -->
			<view class="verify-bottom">
				<image
					class="brand-logo"
					:src="currentBrandLogoUrl"
					mode="heightFix"
					v-if="currentBrandLogoUrl"
				/>
				<image class="logo-img" src="/static/logo.png" mode="widthFix" v-else />
				<view class="bottom-desc">开启{{ currentBrandName || "罗丽芬" }}的美丽之旅</view>
			</view>

			<!-- 积分领取失败弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showPointsFailedDialog" @click="hidePointsFailedDialog">
				<view class="confirm-dialog points-failed-dialog" @click.stop>
					<view class="dialog-header">
						<view class="dialog-icon error">
							<uni-icons type="closeempty" size="32" color="#ffffff" />
						</view>
						<text class="dialog-title">积分领取失败</text>
						<text class="dialog-subtitle">很抱歉，积分领取过程中遇到了问题</text>
					</view>

					<view class="dialog-content">
						<view class="error-message">
							<view class="error-text">{{ failureReason }}</view>
							<view class="help-tips">
								<view class="tips-title">
									<uni-icons type="info-filled" size="16" :color="THEME.primary" />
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
							<uni-icons type="refreshempty" size="16" :color="THEME.text2" />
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
						<view class="dialog-icon success">
							<uni-icons type="gift-filled" size="32" color="#ffffff" />
						</view>
						<text class="dialog-title">{{ currentClaimType === 'saler' ? '销售奖励领取成功！' : '积分领取成功！'
						}}</text>
						<text class="dialog-subtitle">{{ currentClaimType === 'saler' ? '恭喜您获得了销售奖励' :
							'恭喜您获得了专属积分奖励'
						}}</text>
					</view>

					<view class="dialog-content">
						<view class="points-display">
							<view class="points-number">+{{ earnedPoints }}</view>
							<view class="points-label">积分</view>
						</view>
						<view class="success-message">
							{{ currentClaimType === 'saler' ? '奖励已到账，快去商城使用吧！' :
								'积分已到账，快去商城使用吧！' }}
						</view>
					</view>

					<view class="dialog-actions">
						<button class="secondary-btn" @click="continueVerify">
							<uni-icons type="scan" size="16" :color="THEME.text2" />
							<text>继续验真</text>
						</button>
						<button class="primary-btn" @click="navigateToMall">
							<uni-icons type="shop" size="16" color="#ffffff" />
							<text>前往商城</text>
						</button>
					</view>
				</view>
			</view>

			<!-- 记录导购业绩弹窗 -->
			<view class="confirm-dialog-overlay" v-if="showGuideDialog" @click="hideGuideConfirmDialog">
				<view class="confirm-dialog" @click.stop>
					<view class="dialog-header">
						<view class="dialog-icon warning">
							<uni-icons fontFamily="CustomFont" size="24" color="#ffffff">{{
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
								verifyResult?.productName || "-"
							}}</text>
						</view>
						<view class="info-row">
							<text class="info-label">产品编码</text>
							<text class="info-value">{{
								verifyResult?.code || "-"
							}}</text>
						</view>
						<view class="phone-auth-tip" v-if="!hasBoundPhone">
							<uni-icons type="info-filled" size="14" :color="THEME.warning" />
							<text>记录业绩需先授权手机号，用于关联您的身份账号</text>
						</view>
					</view>

					<view class="dialog-actions">
						<button class="cancel-btn" @click="hideGuideConfirmDialog">
							<uni-icons type="closeempty" size="16" :color="THEME.text2" />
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

			<!-- 品牌客服选择弹窗：无法判定品牌（码错误等）且本地无记忆时让用户选一次，
			     选择后记录本地，后续免二次选择直接对接该品牌客服 -->
			<view class="confirm-dialog-overlay" v-if="showBrandPicker" @click="hideBrandPicker">
				<view class="confirm-dialog brand-picker-dialog" @click.stop>
					<view class="dialog-header">
						<view class="dialog-icon service">
							<uni-icons type="headphones" size="32" color="#ffffff" />
						</view>
						<text class="dialog-title">选择品牌客服</text>
						<text class="dialog-subtitle">暂时无法识别产品品牌，请选择要咨询的品牌</text>
					</view>

					<view class="brand-picker-list">
						<view
							class="brand-picker-item"
							v-for="item in brandLogos"
							:key="item.id"
							@click="onPickServiceBrand(item)"
						>
							<image
								class="brand-picker-logo"
								:src="item.logo || '/static/logo.png'"
								mode="aspectFit"
							/>
							<text class="brand-picker-name">{{ item.name }}</text>
							<uni-icons type="right" size="14" :color="THEME.text3" />
						</view>
					</view>

					<view class="brand-picker-footer">
						<uni-icons type="info-filled" size="14" :color="THEME.text3" />
						<text>选择后将记住您的偏好，下次直接为您接转</text>
					</view>
				</view>
			</view>
		</view>
	</cl-page>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { onLoad, onShow } from "@dcloudio/uni-app";
import { ref, computed } from "vue";
import { useUserStore } from "/@/cool/store/user";
import { useBrandStore } from "/@/cool/store/brand";
import { useModeStore } from "/@/cool/store/mode";
import { service, useCool } from "/@/cool";
import { router } from "/@/cool/router";
import { useUi } from "/@/uni_modules/cool-ui";
// 运行时主题色（uni-icons 的 color 等模板属性用）
import { THEME } from "/@/styles/theme";

const themeStore = useThemeStore();
const user = useUserStore();
const brand = useBrandStore();
const mode = useModeStore();
const verifyResult = ref();
const isCommonUser = ref(true);
const code = ref("");
const ui = useUi();
const showGuideDialog = ref(false);
// 提交业绩失败的原因(持久展示在业绩区块,重新扫码/重新验真时清除)
const guidePerfError = ref("");
const showPointsSuccessDialog = ref(false);
const showPointsFailedDialog = ref(false);
// 领取请求进行中：防连点（直领后无确认弹窗挡双击，由处理函数自行忽略重复触发）
const claiming = ref(false);
const earnedPoints = ref(0);
const failureReason = ref("");
// 全局配置
const globalConfig = ref<any>(null);

// 品牌 logo 数据：启用品牌清单（免登录接口，取 brand 实体的 logo 字段）
const brandLogos = ref<{ id: number; name: string; logo: string }[]>([]);

// 当前选中品牌（logo 与名称同源匹配，均取 brand 实体）；
// 未识别品牌（未登录，或已登录但未在首页选择过品牌）时不猜品牌 →
// 由平台 logo（/static/logo.png）与「开启罗丽芬的美丽之旅」文案兜底
const currentBrand = computed(() => {
	if (!brand.currentBrandId) return null;
	const withLogo = brandLogos.value.filter((b) => b.logo);
	if (!withLogo.length) return null;
	return withLogo.find((b) => b.id === brand.currentBrandId) || null;
});

const currentBrandLogoUrl = computed(() => currentBrand.value?.logo || "");

const currentBrandName = computed(() => currentBrand.value?.name || "");

// 获取品牌清单：失败静默（logo 仅氛围展示，不阻塞验真）；返回是否拉取成功，
// 供「记忆品牌有效性核对」区分「清单为空」与「清单没拉到」
async function loadBrandLogos() {
	try {
		const list = await service.brand.brand.logoList();
		brandLogos.value = list || [];
		return true;
	} catch (e) {
		console.log("获取品牌列表失败:", e);
		return false;
	}
}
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
// 使用 getLocation API 获取精确位置（米级）；微信 requiredPrivateInfos 中模糊与精确定位接口互斥，已全站统一切换精确接口
// 位置获取是可选的，不会影响产品验真的主要流程
const locationUtils = {
	// 获取用户位置（精确位置，美导记录业绩的距离校验依赖此精度）
	async getLocation(): Promise<LocationInfo | null> {
		return new Promise((resolve) => {
			uni.getLocation({
				type: "wgs84",
				success: (res) => {
					console.log("获取精确位置成功:", res);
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
					console.log("获取精确位置失败:", err);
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
					const locationAuth = (res.authSetting as any)["scope.userLocation"];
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
				scope: "scope.userLocation",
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

// 美导登记业绩天数限制（顾客扫码领取积分后N天×24小时内可登记，滚动72小时口径，0表示不限制）
const guideRecordDays = computed(
	() => Number(globalConfig.value?.guidePerformanceRecordDays) || 0
);

// 判断顾客扫码领取积分后是否已超过登记期限：领分时刻起 N×24 小时（滚动口径）
function isGuideRecordExpired(soldTime: any, days: number): boolean {
	if (!days || !soldTime) return false;
	const sold = new Date(soldTime);
	if (isNaN(sold.getTime())) return false;
	// 领分时刻 + days 天整，过了该时刻即超期
	return Date.now() > sold.getTime() + days * 86400000;
}

// 美导记录业绩的可用状态：ok-可记录 not-sold-码未售出 record-expired-超过登记期限 not-in-store-码不在门店 out-of-range-超出范围 no-guide-location-无法获取定位
const guideRangeStatus = computed<
	| 'ok'
	| 'not-sold'
	| 'record-expired'
	| 'not-in-store'
	| 'out-of-range'
	| 'no-guide-location'
>(() => {
	if ((user.info as any)?.identity !== 'guide') return 'ok';
	// 前提条件：码不在门店 → 禁止记录（与距离阈值无关）
	if (verifyResult.value?.isInStore !== 1) return 'not-in-store';
	// 前提条件：码尚未售出（消费者未扫码领取积分）→ 禁止记录
	if (verifyResult.value?.isSold !== 1) return 'not-sold';
	// 顾客扫码领取积分后第 N 个自然日起禁止登记（N 全局配置，0=不限制）
	if (isGuideRecordExpired(verifyResult.value?.soldTime, guideRecordDays.value))
		return 'record-expired';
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
	if (guideRangeStatus.value === 'not-sold')
		return '该码尚未售出，需消费者先扫码领取积分后才能记录业绩';
	if (guideRangeStatus.value === 'record-expired') {
		const sold = new Date(verifyResult.value?.soldTime);
		const deadline = new Date(
			sold.getTime() + guideRecordDays.value * 86400000
		);
		const fmt = (d: Date) =>
			isNaN(d.getTime())
				? ''
				: `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
		return `顾客已于${fmt(sold)}扫码领取积分，登记已于${fmt(deadline)}截止（${guideRecordDays.value}天期限），无法记录业绩`;
	}
	if (guideRangeStatus.value === 'not-in-store') return '该码尚未由门店签收（可能在仓库或流转途中），无法记录业绩';
	if (guideRangeStatus.value === 'no-guide-location')
		return '无法获取您的位置信息，无法确认您是否在门店范围内';
	const distKm = verifyResult.value?.storeDistanceKm;
	return `您当前位置距码所在门店约${distKm.toFixed(1)}公里，超出可记录范围，无法记录业绩。若您已在门店内，可能是手机定位精度偏差所致`;
});

// 获取全局配置
async function loadGlobalConfig() {
	try {
		const res = await service.globalConf.conf.list();
		if (res && res.length > 0) {
			globalConfig.value = res[0];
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
	// 进入页面刷新一次用户信息：身份以后台为准——后台删除/禁用美容师（或导购）后，
	// user_info.identity 已被后端重置，但本地缓存仍是旧身份，会导致扫码页
	// 错误出现「领取销售奖励」等入口；刷新成功后按新身份对齐浏览模式（与首页同口径）
	const refreshUser = user.token
		? user.get()
			.then(() => mode.syncIdentity((user.info as any)?.identity))
			.catch((e) => {
				console.log("[扫码页] 刷新用户信息失败:", e);
			})
		: Promise.resolve();

	// 获取全局配置（与用户信息刷新并行，互不依赖，不拖慢验真入口）
	await Promise.all([refreshUser, loadGlobalConfig()]);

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

// 验真防重（进行中锁 + 同码短窗去重）：
// 根治「uni.scanCode 成功回调」与「页面 onShow」几乎同时触发造成的同秒双发流水
// （此前 startScan 里清 code.value 的缓解只挡 onShow 先行一种顺序，顺序翻转即失效）。
// 请求完成即记窗口——业务失败（码失效/未找到）同样落了流水行，一并纳入去重；
// 网络异常误记的代价只是窗口期内不自动重验。扫码成功回调属用户主动动作，
// 传 { force: true } 跳过短窗（相机开合耗时远超窗口，不会误伤主动重扫）
const VERIFY_DEDUPE_MS = 3000;
let verifying = false;
let lastVerifyCode = "";
let lastVerifyAt = 0;

// 执行验证的函数
async function performVerification(options?: { force?: boolean }) {
	// 同一时刻只允许一次验真在途；窗口期内同码不重复验真
	if (verifying) return;
	if (
		!options?.force &&
		code.value === lastVerifyCode &&
		Date.now() - lastVerifyAt < VERIFY_DEDUPE_MS
	) {
		return;
	}
	verifying = true;
	pageState.value = "verifying";
	// 清掉上一次验证结果：失败态不残留旧品牌，避免联系客服时误用旧品牌客服配置
	verifyResult.value = null;
	// 新一次验真清掉上一次业绩提交失败原因（重新扫码/定位修复后重验时同步清空）
	guidePerfError.value = "";
	try {
		// 尝试获取用户位置（可选，不影响验真流程）
		// 如果用户授权，将位置信息保存到验真日志中
		let userLocation: LocationInfo | null = null;
		try {
			// 检查位置权限状态
			const permissionStatus = await locationUtils.checkLocationPermission();

			if (permissionStatus === true) {
				// 已授权，直接获取位置
				userLocation = await locationUtils.getLocation();
			} else if (permissionStatus === null) {
				// 未授权过，尝试请求授权
				const authResult = await locationUtils.requestLocationPermission();
				if (authResult) {
					userLocation = await locationUtils.getLocation();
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
		// 记录同码去重窗口起点（本次验真已落流水行）
		lastVerifyCode = code.value;
		lastVerifyAt = Date.now();
		pageState.value = "success";
		// 验证成功震动反馈
		vibrationUtils.success();
	} catch (e: any) {
		// 业务失败（码失效/未找到）同样落了失败流水，一并纳入去重窗口
		lastVerifyCode = code.value;
		lastVerifyAt = Date.now();
		pageState.value = "failed";
		errorMessage.value = e.message || "验证失败，请重试";
		// 验证失败震动反馈
		vibrationUtils.error();
	} finally {
		verifying = false;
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
				// 用户主动扫码动作，force 跳过同码短窗；进行中锁仍生效，挡住随后 onShow 的二次触发
				await performVerification({ force: true });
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

// 一键领取积分（「领取积分」按钮入口；未授权手机号时经微信授权后由 runCurrentClaim 进入）
async function claimPoints() {
	// 未授权手机号不可领取（正常路径下按钮已替换为授权按钮，此处为兜底）
	if (!hasBoundPhone.value) return;
	// 防连点：请求进行中忽略重复触发
	if (claiming.value) return;
	claiming.value = true;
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
	} finally {
		claiming.value = false;
	}
}

// 是否已授权手机号（手机号是与后台导入积分账户关联的唯一凭证，领取前必须授权）
const hasBoundPhone = computed(() => !!user.info?.phone);

// 证书卡片当前展示的领取按钮类型（与模板身份分支一一对应），微信授权成功后据此重放对应领取。
// 美容师仅自家门店可领销售奖励；非自家门店不显示领取按钮（仅验证），不会进入领取流程
const currentClaimType = computed<"points" | "saler" | "guide">(() => {
	const identity = (user.info as any)?.identity;
	if (identity === "expert") return "saler";
	if (identity === "guide") return "guide";
	return "points";
});

// H5 端无微信手机号授权能力，引导去个人资料绑定
function onPhoneGuide() {
	ui.showToast("请先在「我的-个人资料」中绑定手机号后领取积分");
}

// 微信 getPhoneNumber 授权按钮回调：授权成功后自动继续当前领取动作
async function onGetPhoneNumber(e: any) {
	const { detail } = e;
	if (detail.errMsg !== "getPhoneNumber:ok") {
		ui.showToast("未授权手机号，无法领取积分");
		return; // 卡片按钮保持可点，可重试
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

// 按当前卡片的领取类型重放领取动作（授权成功后自动续领；同一个人不同场景可能领不同积分池）
function runCurrentClaim() {
	if (currentClaimType.value === "saler") {
		claimSalerPoints();
	} else if (currentClaimType.value === "guide") {
		confirmGuidePerformance();
	} else {
		claimPoints();
	}
}

async function confirmGuidePerformance() {
	// 未授权手机号时确认按钮已被替换为授权按钮，此处为兜底
	if (!hasBoundPhone.value) return;
	// 清掉上一次提交失败原因，避免残留旧错误
	guidePerfError.value = "";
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
		// 仅成功后刷新页面（防止同码重复提交）；失败留在原地，原因持久展示在业绩区块
		const timeoutId = setTimeout(() => {
			clearTimeout(timeoutId);
			uni.reLaunch({
				url: "/pages/scan/verify",
			});
		}, 1000);
	} catch (e: any) {
		// 失败不再跳转：后端拒绝原因持久展示在业绩区块，避免 toast 一闪而过、美导不知为何记录不了
		const reason = e.message || "记录失败，请稍后重试";
		guidePerfError.value = reason;
		ui.showToast({
			message: reason,
			type: "error",
		});
		hideGuideConfirmDialog();
	}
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

// 定位权限被拒时的恢复入口：跳微信设置开启，回来后自动重新验真（带上定位刷新距离判定）
function openLocationSetting() {
	uni.openSetting({
		success: async (res) => {
			const auth = (res.authSetting as any)?.["scope.userLocation"];
			if (auth === true) {
				ui.showToast("定位权限已开启");
				if (code.value) await performVerification();
			} else {
				ui.showToast("未开启定位，无法确认您是否在门店范围内");
			}
		},
		fail: () => {
			ui.showToast("打开设置失败，请在微信设置中手动开启定位");
		},
	});
}

function showGuideConfirmDialog() {
	showGuideDialog.value = true;
}

function hideGuideConfirmDialog() {
	showGuideDialog.value = false;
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

// 返回商城：美容师领完销售奖励回首页并自动进入美容师模式（原跳「美容师商城」独立页已收编进首页）；
// 其余身份（含美容师扫非自家门店产品——不开放领取）返回上一页/回首页。
// 首页已取消无账户强制分流，返回商城后直接停留，顶部卡片展示"扫码验真开启好礼兑换"引导
function navigateToMall() {
	hidePointsSuccessDialog();
	if (currentClaimType.value === 'saler') {
		mode.setMode('expert');
		router.push({ path: '/pages/index/index', mode: 'reLaunch' });
		return;
	}
	router.back();
}

// 查看检测报告：报告随验真结果一次性下发，暂存后跳转报告页（避免 URL 超长）
function viewReport() {
	const reports = verifyResult.value?.inspectionReports || [];
	if (!reports.length) {
		return;
	}
	try {
		uni.setStorageSync("inspectionReport", {
			reports,
			productName: verifyResult.value?.productName || "",
			batchNo: verifyResult.value?.batchNo || "",
		});
	} catch (e) {
		console.log("暂存检测报告失败:", e);
	}
	router.push({ path: "/pages/scan/report" });
}

// 继续验真：关闭弹窗并重置页面状态，直接进入扫码流程
function continueVerify() {
	resetToInitial();
	startScan();
}

// 客服品牌本地记忆 key：无法判定品牌（码错误等）时联系客服，
// 首次由用户选择品牌后记录，之后免二次选择直接对接该品牌客服
const SERVICE_BRAND_STORAGE_KEY = "serviceBrand";

// 品牌选择弹窗显隐；pickingBrand 防连点（选择后异步对接客服，忽略重复触发）
const showBrandPicker = ref(false);
const pickingBrand = ref(false);

// 读取本地记忆的客服品牌（损坏/为空视为未选择，异常静默）
function getRememberedServiceBrand(): { brandId: number } | null {
	try {
		const saved = uni.getStorageSync(SERVICE_BRAND_STORAGE_KEY);
		if (saved && saved.brandId) {
			return saved;
		}
	} catch (e) {
		console.log("读取客服品牌记忆失败:", e);
	}
	return null;
}

// 记录用户选择的客服品牌到本地
function rememberServiceBrand(item: { id: number; name: string; logo: string }) {
	try {
		uni.setStorageSync(SERVICE_BRAND_STORAGE_KEY, {
			brandId: item.id,
			brandName: item.name || "",
			logo: item.logo || "",
			updateTime: Date.now(),
		});
	} catch (e) {
		console.log("保存客服品牌记忆失败:", e);
	}
}

// 按品牌打开企微客服（与首页专属客服一致）；品牌无配置/查询失败时回落全局配置兜底；
// 未传 brandId 时直接走全局兜底
async function openBrandServiceChat(brandId?: number) {
	let corpId = "";
	let serviceLink = "";

	if (brandId) {
		try {
			const confs = await service.brand.conf.list({ brandId });
			corpId = confs?.[0]?.corpId || "";
			serviceLink = confs?.[0]?.serviceLink || "";
		} catch (err) {
			console.error("[客服] 查询品牌配置失败:", err);
		}
	}

	// 品牌未配置或查询失败 → 全局配置兜底
	if (!corpId) {
		corpId = globalConfig.value?.corpId || "";
		serviceLink = serviceLink || globalConfig.value?.customerServiceWechatLink || "";
	}

	// 检查是否已配置企微客服企业 id
	if (!corpId) {
		ui.showToast("企微客服未配置，请稍后再试");
		return;
	}

	uni.openCustomerServiceChat({
		corpId: corpId,
		extInfo: {
			url: serviceLink || ""
		},
		success: () => {
			console.log("打开客服成功");
		},
		fail: (err) => {
			console.error("打开客服失败:", err);
			ui.showToast("打开客服失败，请稍后再试");
		}
	});
}

// 联系客服：验证成功按结果品牌对接；码错误等无法判定品牌时，
// 已有本地记忆则直接使用（免二次选择），首次弹窗让用户选一次品牌
async function contactService() {
	hidePointsFailedDialog();

	// 验证成功 → 结果带 brandId，取品牌客服配置
	const brandId = verifyResult.value?.brandId;
	if (brandId) {
		await openBrandServiceChat(brandId);
		return;
	}

	// 验真失败但码可推断品牌（服务端解密成功 → 码值前缀对应品牌）时直接对接，
	// 码上事实品牌优先于用户记忆，也不写入记忆
	if (code.value) {
		try {
			const inferred = await service.brand.brand.findByCode({ code: code.value });
			if (inferred?.id) {
				await openBrandServiceChat(inferred.id);
				return;
			}
		} catch (e) {
			console.log("[客服] 按码推断品牌失败:", e);
		}
	}

	// 无法判定品牌 → 本地已记忆过选择且品牌仍在启用清单中才直接使用（免二次选择）；
	// 记忆品牌已被删除/禁用则清除记录，走弹窗重新选择
	const remembered = getRememberedServiceBrand();
	if (remembered) {
		// 核对口径与弹窗数据同源（免登录 logoList，只含启用品牌）；
		// 清单拉取失败时无从核对，保守信任记忆，不做清除
		const loaded = brandLogos.value.length > 0 || (await loadBrandLogos());
		const expired = loaded && !brandLogos.value.some((b) => b.id === remembered.brandId);
		if (!expired) {
			await openBrandServiceChat(remembered.brandId);
			return;
		}
		try {
			uni.removeStorageSync(SERVICE_BRAND_STORAGE_KEY);
		} catch (e) {
			console.log("清除客服品牌记忆失败:", e);
		}
	}

	// 首次/记忆失效 → 弹品牌选择
	openBrandPicker();
}

// 打开品牌选择弹窗：品牌清单加载失败/为空时补拉一次，仍为空则退回全局客服兜底
async function openBrandPicker() {
	if (!brandLogos.value.length) {
		await loadBrandLogos();
	}
	if (!brandLogos.value.length) {
		ui.showToast("暂无可选品牌，为您转接平台客服");
		await openBrandServiceChat();
		return;
	}
	showBrandPicker.value = true;
}

function hideBrandPicker() {
	showBrandPicker.value = false;
}

// 选中品牌：记录到本地后立即对接该品牌客服（下次免选择）
async function onPickServiceBrand(item: { id: number; name: string; logo: string }) {
	if (pickingBrand.value) return;
	pickingBrand.value = true;
	rememberServiceBrand(item);
	hideBrandPicker();
	try {
		await openBrandServiceChat(item.id);
	} finally {
		pickingBrand.value = false;
	}
}

// 重试领取积分
function retryGetPoints() {
	hidePointsFailedDialog();
	claimPoints();
}

// 返回到初始页面状态（不跳转，不重载）
function resetToInitial() {
	// 关闭可能打开的弹窗
	hidePointsSuccessDialog();
	hidePointsFailedDialog();
	hideGuideConfirmDialog();
	// 重置核心状态
	pageState.value = 'initial';
	code.value = '';
	errorMessage.value = '';
	verifyResult.value = null;
}

// 一键领取销售奖励（「领取销售奖励」按钮入口；未授权手机号时经微信授权后由 runCurrentClaim 进入）
async function claimSalerPoints() {
	// 未授权手机号不可领取（正常路径下按钮已替换为授权按钮，此处为兜底）
	if (!hasBoundPhone.value) return;
	// 防连点：请求进行中忽略重复触发
	if (claiming.value) return;
	claiming.value = true;
	try {
		const result = await service.user.account.addSalerPointsByCode({ code: code.value });

		// 销售积分激活成功震动
		vibrationUtils.success();

		// 设置积分数量并显示成功弹窗
		earnedPoints.value = result?.points || result?.earnedPoints || verifyResult.value?.salePoint || 1;
		showPointsSuccessDialog.value = true;
		// 积分成功庆祝震动
		vibrationUtils.celebration();

	} catch (e: any) {
		// 激活失败警告震动
		vibrationUtils.warning();
		// 设置失败原因并显示失败弹窗
		failureReason.value = getFailureMessage(e);
		showPointsFailedDialog.value = true;
	} finally {
		claiming.value = false;
	}
}

onLoad(async (options) => {
	// 品牌墙 logo（免登录，进页即拉，与扫码流程互不依赖）
	loadBrandLogos();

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
// 设计 token：$app-* 变量由 uni.scss 自动注入（styles/tokens.scss），此处直接使用，无需 import。
// cl-page 组件样式重置
::v-deep .cl-page {
	height: 100%;
	min-height: 100vh;
	background: transparent;
}

/* 页面容器：flex 纵向布局，配合上下弹性留白让卡片"居中"；
   底色唯一 $app-bg-page（原三叠层渐变背景已归一，无需兼容层） */
/* 页面容器：flex 纵向布局，配合上下弹性留白让卡片"居中"；
   底色与首页同口径：品牌主题色纵向渐变淡出至纯白（rgba 走 --app-color-primary-rgb 运行时变量，随品牌换肤） */
.verify-page {
	position: relative;
	display: flex;
	flex-direction: column;
	min-height: 100vh;
	height: 100%;
	background: linear-gradient(
		180deg,
		rgba(var(--app-color-primary-rgb), 0.16) 0rpx,
		rgba(var(--app-color-primary-rgb), 0.07) 520rpx,
		rgba(var(--app-color-primary-rgb), 0.02) 860rpx,
		#ffffff 1180rpx
	);
	overflow-x: hidden;
	padding-bottom: env(safe-area-inset-bottom);
}

/* 弹性留白：上 1 : 下 1，卡片中心落在内容区约 50% 高度（居中）；
   flex-basis 保证内容较长时顶部仍有基本空隙 */
.v-flex-top {
	flex: 1 0 140rpx;
}

.v-flex-bottom {
	flex: 1 0 100rpx;
}

/* 返回按钮样式 - 与小程序胶囊对齐；白底圆形按钮保证叠在品牌色背景上依然可见 */
.back-btn {
	position: fixed;
	top: 100rpx;
	left: 32rpx;
	z-index: 10;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 64rpx;
	height: 64rpx;
	line-height: 1;
	border-radius: 50%;
	background: rgba(255, 255, 255, 0.82);
	border: 2rpx solid $app-border-color;
	box-shadow: $app-shadow-sm;
	transition: all 0.3s ease;

	&:active {
		background: $app-bg-card;
		box-shadow: $app-shadow-md;
		transform: scale(0.94);
	}
}

/* 品牌主题色高光点缀：覆盖全页的径向光斑（不占文档流，随品牌换肤）。
   页面主体渐变已由 .verify-page 按首页口径承担，这里只叠三处柔和光斑：
   ① 顶部品牌色光晕（主光源）② 右下柔和光斑 ③ 左中微光 */
.brand-bg {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
	z-index: 0;
	pointer-events: none;
	background:
		radial-gradient(
			ellipse 90% 42% at 50% -6%,
			rgba($app-color-primary-rgb, 0.14) 0%,
			rgba($app-color-primary-rgb, 0) 66%
		),
		radial-gradient(
			ellipse 62% 34% at 88% 94%,
			rgba($app-color-primary-rgb, 0.1) 0%,
			rgba($app-color-primary-rgb, 0) 70%
		),
		radial-gradient(
			ellipse 44% 28% at 6% 56%,
			rgba($app-color-primary-rgb, 0.07) 0%,
			rgba($app-color-primary-rgb, 0) 72%
		);
}

/* 四态内容统一进场动效 */
.state-content {
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;
	animation: state-in 0.4s ease-out both;
}

@keyframes state-in {
	from {
		opacity: 0;
		transform: translateY(16rpx);
	}

	to {
		opacity: 1;
		transform: translateY(0);
	}
}

.result-card {
	position: relative;
	z-index: 2;
	margin: 0 32rpx;
	background: $app-bg-card;
	border: 2rpx solid rgba($app-color-primary-rgb, 0.08);
	border-radius: $app-radius-lg;
	box-shadow: $app-shadow-md;
	padding: 56rpx 40rpx 40rpx 40rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
	box-sizing: border-box;
}

.circle-icon {
	width: 132rpx;
	height: 132rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 36rpx;
	position: relative;

	// 高光弧面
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
		background: $app-gradient-primary;
		box-shadow: 0 12rpx 32rpx rgba($app-color-primary-rgb, 0.35);
	}

	&.verifying {
		background: $app-gradient-primary;
		box-shadow: 0 12rpx 32rpx rgba($app-color-primary-rgb, 0.35);
		animation:
			rotate 2s linear infinite,
			pulse 1.5s ease-in-out infinite;
	}

	&.success {
		// 成功绿统一 $app-color-success，浅端以半透明就近替代原 success-light
		background: linear-gradient(135deg, rgba($app-color-success, 0.7), $app-color-success);
		box-shadow: 0 12rpx 32rpx rgba($app-color-success, 0.35);
		animation: success-pop 0.6s ease-out;
	}

	&.failed {
		background: linear-gradient(135deg, rgba($app-color-error, 0.7), $app-color-error);
		box-shadow: 0 12rpx 32rpx rgba($app-color-error, 0.35);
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
	font-size: $app-font-title;
	font-weight: 700;
	color: $app-text-1;
	margin: 0 8rpx;
	letter-spacing: 1rpx;
	line-height: 1.3;
	text-align: center;
}

.sub-title {
	font-size: $app-font-body-lg;
	font-weight: 400;
	color: $app-text-2;
	margin: 16rpx 8rpx 0;
	line-height: 1.4;
	text-align: center;
	letter-spacing: 0.5rpx;
}

// 正品认证页（证书页）整体纵向节奏更松弛
.state-success .sub-title {
	margin-top: 24rpx;
}

/* 认证徽章：骑缝在证书顶部 */
.cert-badge {
	margin-top: 24rpx;
	margin-bottom: -60rpx;
	z-index: 3;
}

/* 证书托底：主色浅底双线框 + 落款 + 印章 */
.cert-card {
	width: 100%;
	// 证书底色归一 $app-color-primary-bg（原 #fff7f2），描边用主色浅底描边 token
	background: linear-gradient(180deg, $app-color-primary-bg, $app-bg-card 36%);
	border: 2rpx solid $app-color-primary-border;
	border-radius: $app-radius-lg;
	padding: 104rpx 32rpx 32rpx;
	margin: 0 0 32rpx;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	box-shadow: $app-shadow-sm;
	position: relative;

	// 内细线框（证书双线效果）
	&::before {
		content: "";
		position: absolute;
		top: 10rpx;
		left: 10rpx;
		right: 10rpx;
		bottom: 10rpx;
		border: 1rpx solid $app-color-primary-border;
		border-radius: $app-radius-md;
		pointer-events: none;
	}

	// 凭证单分隔线：虚线更具单据感
	.info-row {
		padding: 20rpx 0;
		border-bottom: 1rpx dashed rgba($app-color-primary-rgb, 0.25);
	}
}

.cert-footer {
	margin-top: 40rpx;
	// 落款：辅助信息弱化（caption + 三级文字）
	font-size: $app-font-caption;
	color: $app-text-3;
	letter-spacing: 2rpx;
	text-align: center;
}

/* 认证印章：田字排列「官方正品」（印章色归入主色系） */
.cert-stamp {
	position: absolute;
	right: 30rpx;
	bottom: 60rpx;
	width: 132rpx;
	height: 132rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	border: 5rpx solid rgba($app-color-primary-rgb, 0.45);
	border-radius: 50%;
	color: rgba($app-color-primary-rgb, 0.55);
	transform: rotate(-18deg);

	.stamp-text {
		display: flex;
		flex-direction: column;
		align-items: center;
		font-size: $app-font-title;
		font-weight: 800;
		line-height: 1.25;
		letter-spacing: 4rpx;
		text-indent: 4rpx; // 抵消 letter-spacing 尾部空隙，保证视觉居中
	}

	// 印章内圈
	&::after {
		content: "";
		position: absolute;
		top: 8rpx;
		left: 8rpx;
		right: 8rpx;
		bottom: 8rpx;
		border: 1rpx solid rgba($app-color-primary-rgb, 0.35);
		border-radius: 50%;
	}
}

.info-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 16rpx 0;
	border-bottom: 1rpx solid rgba($app-color-primary-rgb, 0.08);

	&:last-child {
		border-bottom: none;
	}
}

.info-label {
	// 证书字段名：辅助信息弱化（caption + 三级文字，不加粗）
	color: $app-text-3;
	font-size: $app-font-caption;
	letter-spacing: 0.5rpx;
}

.info-value {
	color: $app-text-1;
	font-weight: 600;
	font-size: $app-font-body-lg;
	letter-spacing: 0.5rpx;

	// 防伪编码高亮：凭证单里最关键的一眼信息（保留等宽字族，保证字符可辨）
	&.code-value {
		color: $app-color-primary;
		font-weight: 700;
		letter-spacing: 1rpx;
		font-family: "SFMono-Regular", Consolas, Menlo, monospace;
	}
}

.points-section {
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;

	// 有检测报告时积分按钮贴近报告按钮（与初始页「开始扫码→返回商城」20rpx 间距一致）
	&.has-report .score-btn {
		margin-top: 20rpx;
	}
}

.score-btn {
	width: 100%;
	// 主按钮统一规格：88rpx 高 + 胶囊 + 品牌渐变 + 主 CTA 投影
	height: 88rpx;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	font-size: $app-font-body-lg;
	font-weight: 700;
	border: none;
	border-radius: $app-radius-pill;
	margin-top: 32rpx;
	box-shadow: $app-shadow-primary;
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
		box-shadow: $app-shadow-primary;
	}

	&:hover::before {
		left: 100%;
	}

	// 活动商品强调：促销红与错误色同源归一（浅端用半透明就近替代原 promotion-light）
	&.active-promotion {
		background: linear-gradient(135deg, $app-color-error, rgba($app-color-error, 0.7));
		box-shadow: 0 8rpx 24rpx rgba($app-color-error, 0.4);

		&:active {
			box-shadow: 0 4rpx 12rpx rgba($app-color-error, 0.5);
		}
	}

	// 领取请求进行中：弱化反馈（重复点击由处理函数防连点忽略）
	&.claiming {
		opacity: 0.7;
	}

	.points-content {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;
		width: 100%;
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

/* 已领取态：置灰不可点（领取状态直接展示在按钮上，避免点击后再提示） */
.score-btn.claimed {
	background: $app-bg-fill;
	color: $app-text-4;
	box-shadow: none;

	&::before {
		display: none;
	}

	&:active {
		transform: none;
		box-shadow: none;
	}
}

.activity-time {
	// 活动说明：辅助信息弱化（caption + 三级文字）
	font-size: $app-font-caption;
	color: $app-text-3;
	margin-top: 16rpx;
	padding: 8rpx 24rpx;
	background: rgba($app-color-error, 0.1);
	border-radius: $app-radius-sm;
	border: 1rpx solid rgba($app-color-error, 0.2);
}

.verify-bottom {
	position: relative;
	z-index: 1; // 确保浮在品牌色背景之上
	margin-top: 0; // 间距由 v-flex-bottom 弹性留白控制
	display: flex;
	flex-direction: column;
	align-items: center;
	padding-bottom: 60rpx;

	/* 当前品牌 logo：高度统一控制（heightFix 按原图比例自适应宽度，保证不变形）；
	   multiply 混合让白底 JPG 也在浅色背景上隐形，与背景更融合 */
	.brand-logo {
		height: 120rpx;
		max-width: 70%; // 防御极端宽长条 logo，避免超屏
		margin-bottom: 24rpx;
		mix-blend-mode: multiply;
	}

	/* 平台 logo 兜底（未识别品牌时显示，样式保持原样） */
	.logo-img {
		width: 60rpx;
		height: 60rpx;
		margin-bottom: 40rpx;
		opacity: 0.8;
		filter: drop-shadow(0 4rpx 8rpx rgba(0, 0, 0, 0.1));
	}

	.bottom-desc {
		font-size: $app-font-body;
		color: $app-text-3;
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
	background: $app-bg-mask;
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
	// 弹窗统一：白底卡片 + md 圆角 + 浮层阴影
	background: $app-bg-card;
	border-radius: $app-radius-md;
	overflow: hidden;
	box-shadow: $app-shadow-md;
	border: 1rpx solid $app-border-color;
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
	background: linear-gradient(135deg, $app-color-primary-bg, rgba(255, 255, 255, 0.95));
}

/* 弹窗头部图标 - 统一圆形底 + 色彩变体（渐变前均有纯色兜底） */
.dialog-icon {
	width: 96rpx;
	height: 96rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 32rpx;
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

	// 确认类弹窗统一用品牌渐变（与页面主按钮同源，避免出现第二种"橙"）
	&.warning {
		background: $app-gradient-primary;
		box-shadow: 0 8rpx 24rpx rgba($app-color-primary-rgb, 0.3);
	}

	&.error {
		background: linear-gradient(135deg, rgba($app-color-error, 0.7), $app-color-error);
		box-shadow: 0 8rpx 24rpx rgba($app-color-error, 0.3);
		animation: error-shake 0.5s ease-in-out;
	}

	// 成功图标同样走品牌渐变（成功语义由图标与文案表达，颜色不另起一套）
	&.success {
		background: $app-gradient-primary;
		box-shadow: 0 8rpx 24rpx rgba($app-color-primary-rgb, 0.3);
		animation: success-bounce 0.6s ease-out;
	}
}

.dialog-title {
	// 弹窗标题：title 档 + 一级文字
	font-size: $app-font-title;
	font-weight: 700;
	color: $app-text-1;
	margin-bottom: 20rpx;
	letter-spacing: 1rpx;
	line-height: 1.3;
}

.dialog-subtitle {
	font-size: $app-font-body-lg;
	font-weight: 400;
	color: $app-text-2;
	line-height: 1.5;
	letter-spacing: 0.5rpx;
	max-width: 480rpx;
}

.dialog-content {
	padding: 32rpx 40rpx;
	background: $app-bg-card;
	border-top: 1rpx solid $app-border-color;
	border-bottom: 1rpx solid $app-border-color;
}

.dialog-content .info-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20rpx 0;
	border-bottom: 1rpx solid rgba($app-color-primary-rgb, 0.08);

	&:last-child {
		border-bottom: none;
	}
}

.dialog-content .info-label {
	// 弹窗字段名：辅助信息弱化（caption + 三级文字，不加粗）
	font-size: $app-font-caption;
	color: $app-text-3;
	letter-spacing: 0.5rpx;
}

.dialog-content .info-value {
	font-size: $app-font-body-lg;
	color: $app-text-1;
	font-weight: 600;
	letter-spacing: 0.5rpx;

	// 可获积分数：弹窗焦点数字（display 档 + 积分色 + 数字字族）
	&.positive {
		color: $app-color-points;
		font-size: $app-font-display;
		font-family: $app-font-number;
		font-weight: 700;
	}
}

.phone-auth-tip {
	display: flex;
	align-items: center;
	gap: 8rpx;
	margin-top: 16rpx;
	padding: 12rpx 16rpx;
	background: rgba($app-color-warning, 0.08);
	border: 1rpx solid rgba($app-color-warning, 0.25);
	border-radius: $app-radius-sm;
	font-size: $app-font-caption;
	color: $app-color-warning;
	line-height: 1.4;
}

.dialog-actions {
	display: flex;
	padding: 40rpx;
	gap: 24rpx;
	background: $app-bg-page;
}

.cancel-btn {
	flex: 1;
	// 次按钮统一：胶囊 + 填充底 + 一级文字
	height: 88rpx;
	background: $app-bg-fill;
	color: $app-text-1;
	border: none;
	border-radius: $app-radius-pill;
	font-size: $app-font-body-lg;
	font-weight: 600;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(1rpx);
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
	// 主弹窗按钮：胶囊 + 品牌渐变 + 主 CTA 投影
	height: 88rpx;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	border: none;
	border-radius: $app-radius-pill;
	font-size: $app-font-body-lg;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	box-shadow: $app-shadow-primary;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(2rpx);
		box-shadow: $app-shadow-primary;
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

/* 品牌客服选择弹窗：头部沿用确认弹窗规格，列表区限高可滚动 */
.dialog-icon.service {
	background: $app-gradient-primary;
	box-shadow: 0 8rpx 24rpx rgba($app-color-primary-rgb, 0.3);
}

.brand-picker-dialog {
	// 弹窗列布局 + 限高：品牌多时由列表区收缩滚动。
	// 微信小程序竖向滚动容器只配 max-height 拿不到确定高度会无法滚动，
	// 参照 address.vue 的已验证方案：flex 列 + overflow-y:auto
	display: flex;
	flex-direction: column;
	max-height: 80vh;

	.dialog-header,
	.brand-picker-footer {
		flex-shrink: 0;
	}
}

.brand-picker-list {
	flex: 1 1 auto;
	min-height: 0;
	overflow-y: auto;
	max-height: 480rpx;
	padding: 8rpx 24rpx;
	background: $app-bg-card;
	box-sizing: border-box;
}

.brand-picker-item {
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 24rpx 16rpx;
	border-bottom: 1rpx solid rgba($app-color-primary-rgb, 0.08);
	transition: background 0.2s ease;

	&:last-child {
		border-bottom: none;
	}

	&:active {
		background: $app-bg-fill;
	}
}

.brand-picker-logo {
	width: 64rpx;
	height: 64rpx;
	border-radius: $app-radius-sm;
	background: $app-bg-fill;
	flex-shrink: 0;
}

.brand-picker-name {
	flex: 1;
	font-size: $app-font-body-lg;
	color: $app-text-1;
	font-weight: 600;
	letter-spacing: 0.5rpx;
}

.brand-picker-footer {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	padding: 24rpx 40rpx 40rpx;
	background: $app-bg-page;
	font-size: $app-font-caption;
	color: $app-text-3;
	letter-spacing: 0.5rpx;
}

/* 积分失败弹窗样式 */
.points-failed-dialog {
	.dialog-header {
		background: linear-gradient(135deg, $app-color-error-bg, rgba(255, 255, 255, 0.95));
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
	font-size: $app-font-body-lg;
	color: $app-text-1;
	line-height: 1.5;
	margin-bottom: 32rpx;
	text-align: center;
	letter-spacing: 0.5rpx;
	font-weight: 500;
}

.help-tips {
	padding: 24rpx;
	background: $app-bg-page;
	border-radius: $app-radius-md;
	border: 1rpx solid $app-border-color;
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
		background: rgba($app-color-primary-rgb, 0.1);
		border-radius: 50%;
	}

	text {
		font-size: $app-font-body-lg;
		font-weight: 600;
		color: $app-text-1;
		letter-spacing: 0.5rpx;
	}
}

.tips-list {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
}

.tip-item {
	font-size: $app-font-body;
	color: $app-text-2;
	line-height: 1.4;
	letter-spacing: 0.5rpx;
	padding-left: 16rpx;
}

/* 积分成功弹窗样式（配色对齐全站积分色：品牌积分色，随品牌换肤） */
.points-success-dialog {
	.dialog-header {
		background: linear-gradient(135deg, $app-color-primary-bg, rgba(255, 255, 255, 0.95));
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

// 到账积分容器：品牌浅底 + 主色描边（静态，无扫光动效）
.points-display {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 32rpx 0;
	margin: 16rpx 0;
	background: $app-color-primary-bg;
	border-radius: $app-radius-md;
	border: 2rpx solid $app-color-primary-border;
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

.points-number {
	// 到账大数字：display 档 + 数字字族 + 品牌积分色（与首页「积分到账」弹窗同源）
	font-size: $app-font-display;
	font-family: $app-font-number;
	font-weight: 800;
	color: $app-color-points;
	line-height: 1;
	margin-bottom: 8rpx;
	animation: count-up 1s ease-out 0.3s both;
}

.points-label {
	font-size: $app-font-body-lg;
	font-weight: 600;
	color: $app-color-points;
	letter-spacing: 2rpx;
}

.success-message {
	text-align: center;
	font-size: $app-font-body-lg;
	color: $app-text-2;
	line-height: 1.5;
	margin-top: 24rpx;
	letter-spacing: 0.5rpx;
}

.primary-btn {
	flex: 1;
	// 主弹窗按钮：胶囊 + 品牌渐变 + 主 CTA 投影
	height: 88rpx;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	border: none;
	border-radius: $app-radius-pill;
	font-size: $app-font-body-lg;
	font-weight: 700;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	box-shadow: $app-shadow-primary;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(2rpx);
		box-shadow: $app-shadow-primary;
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
	// 次按钮统一：胶囊 + 填充底 + 一级文字
	height: 88rpx;
	background: $app-bg-fill;
	color: $app-text-1;
	border: none;
	border-radius: $app-radius-pill;
	font-size: $app-font-body-lg;
	font-weight: 600;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;

	&:active {
		transform: translateY(1rpx);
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
	margin: 24rpx 0 4rpx;
	color: $app-text-3;
	font-size: $app-font-caption;
	text-align: center;
	letter-spacing: 0.5rpx;
}

/* 初始状态：平台承诺点三列横排 */
.initial-tip {
	width: 100%;
	padding: 28rpx 12rpx;
	display: flex;
	flex-direction: row;
	margin: 32rpx 0 0;
	background: linear-gradient(135deg, $app-color-primary-bg, rgba(255, 255, 255, 0.8));
	border-radius: $app-radius-md;
	border: 1rpx solid rgba($app-color-primary-rgb, 0.15);
}

.tip-item {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12rpx;
	font-size: $app-font-body;
	color: $app-text-2;
	font-weight: 600;

	&:not(:first-child) {
		border-left: 1rpx solid rgba($app-color-primary-rgb, 0.12);
	}

	.uni-icons {
		width: 64rpx;
		height: 64rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		background: $app-gradient-primary;
		border-radius: 50%;
		color: #ffffff !important;
		box-shadow: 0 6rpx 16rpx rgba($app-color-primary-rgb, 0.25);
	}

	text {
		letter-spacing: 1rpx;
		line-height: 1.4;
	}
}

.scan-btn {
	width: 100%;
	// 主按钮统一规格：88rpx 高 + 胶囊 + 品牌渐变 + 主 CTA 投影
	height: 88rpx;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	font-size: $app-font-body-lg;
	font-weight: 700;
	border: none;
	border-radius: $app-radius-pill;
	margin-top: 32rpx;
	box-shadow: $app-shadow-primary;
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
		transform: translateY(2rpx) scale(0.98);
		box-shadow: $app-shadow-primary;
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

/* 门店未签收提示样式（弱化块：警示浅底 + 正文层级，不加粗） */
.not-in-store-tip {
	width: 100%;
	background: $app-color-warning-bg;
	border: 1rpx solid rgba($app-color-warning, 0.4);
	border-radius: $app-radius-md;
	padding: 32rpx 28rpx;
	margin: 32rpx 0;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	box-sizing: border-box;
	box-shadow: $app-shadow-sm;

	text {
		color: $app-text-2;
		font-size: $app-font-body;
		letter-spacing: 0.5rpx;
	}

	.uni-icons {
		flex-shrink: 0;
		color: $app-color-warning;
	}
}

/* 查看检测报告入口（描边次级按钮，与 mall-btn 观感一致） */
.report-btn {
	width: 100%;
	height: 88rpx;
	background: transparent;
	color: $app-color-primary;
	font-size: $app-font-body-lg;
	font-weight: 600;
	border: 3rpx solid $app-color-primary;
	border-radius: $app-radius-pill;
	// 下方不留白：与积分按钮的间距由对方 margin-top 提供（对齐初始页「返回商城」的 20rpx 节奏）
	margin: 32rpx 0 0;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	letter-spacing: 0.8rpx;
	box-sizing: border-box;

	.uni-icons {
		flex-shrink: 0;
	}
}

/* 美导不可记录业绩时的拦截提示样式（未售出/不在门店/超出范围/无定位，与「门店未签收」提示视觉统一） */
.guide-range-tip {
	width: 100%;
	background: $app-color-warning-bg;
	border: 1rpx solid rgba($app-color-warning, 0.4);
	border-radius: $app-radius-md;
	padding: 24rpx 28rpx;
	margin: 32rpx 0 0;
	display: flex;
	align-items: flex-start;
	justify-content: center;
	gap: 12rpx;
	box-sizing: border-box;
	box-shadow: $app-shadow-sm;

	// 图标与首行文字对齐
	.uni-icons {
		flex-shrink: 0;
		color: $app-color-warning;
		margin-top: 2rpx;
	}

	text {
		color: $app-text-2;
		font-size: $app-font-body;
		letter-spacing: 0.5rpx;
		line-height: 1.4;
	}

	// 提示正文竖排容器：文案 + 可选操作按钮（如「去开启定位权限」）
	.guide-tip-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 16rpx;
	}

	.guide-tip-action {
		// 黄条内嵌的描边小按钮：覆盖小程序 button 默认样式
		margin: 0;
		padding: 0 28rpx;
		height: 56rpx;
		line-height: 56rpx;
		font-size: $app-font-caption;
		font-weight: 600;
		color: $app-color-warning;
		background: transparent;
		border: 1rpx solid rgba($app-color-warning, 0.6);
		border-radius: $app-radius-pill;
		letter-spacing: 0.5rpx;

		&::after {
			border: none;
		}

		&:active {
			background: rgba($app-color-warning, 0.12);
		}
	}
}

/* 业绩提交失败原因条：错误配色 variant（结构与拦截提示一致） */
.guide-perf-error-tip {
	background: $app-color-error-bg;
	border-color: rgba($app-color-error, 0.4);

	.uni-icons {
		color: $app-color-error;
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
	// 主按钮统一规格：88rpx 高 + 胶囊 + 品牌渐变 + 主 CTA 投影
	height: 88rpx;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	font-size: $app-font-body-lg;
	font-weight: 700;
	border: none;
	border-radius: $app-radius-pill;
	box-shadow: $app-shadow-primary;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;

	&:active {
		transform: translateY(2rpx);
		box-shadow: $app-shadow-primary;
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
	// 次按钮统一：胶囊 + 填充底 + 一级文字
	height: 88rpx;
	background: $app-bg-fill;
	color: $app-text-1;
	font-size: $app-font-body-lg;
	font-weight: 600;
	border: none;
	border-radius: $app-radius-pill;
	box-shadow: $app-shadow-sm;
	transition: all 0.3s ease;
	letter-spacing: 0.5rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8rpx;

	&:active {
		transform: translateY(1rpx);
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
	color: $app-color-primary;
	font-size: $app-font-body-lg;
	font-weight: 600;
	border: 3rpx solid $app-color-primary;
	border-radius: $app-radius-pill;
	margin-top: 20rpx;
	box-shadow: 0 4rpx 16rpx rgba($app-color-primary-rgb, 0.15);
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
		background: $app-gradient-primary;
		opacity: 0;
		transition: opacity 0.3s ease;
		z-index: 0;
	}

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 2rpx 8rpx rgba($app-color-primary-rgb, 0.25);
		border-color: $app-color-primary-light;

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
