<template>
	<view class="login-page">
		<!-- 品牌字标 -->
		<view class="brand">
			<text class="brand__wordmark">LUOLIH-FEN</text>
			<text class="brand__sub">罗丽芬经销商助手</text>
		</view>

		<!-- 主要内容区域 -->
		<view class="main-content">
			<!-- 用户信息 - 占据上半部分 -->
			<view class="user-section">
				<view class="user-name">罗丽芬</view>
				<view class="user-role">经销商助手</view>
				<text class="user-desc">门店员工端 · 让小芬帮你把今天安排好</text>
			</view>
		</view>

		<!-- 底部操作区域 -->
		<view class="bottom-section">
			<!-- #ifdef APP-PLUS || H5 -->
			<!-- 安卓 App / H5：账号密码 / 短信验证码登录 -->
			<view class="account-login">
				<template v-if="accountMode === 'password'">
					<view class="field">
						<text class="field-label">账号</text>
						<input
							v-model="accountForm.username"
							class="field-input"
							placeholder="请输入手机号或账号"
							placeholder-class="field-placeholder"
						/>
					</view>
					<view class="field">
						<text class="field-label">密码</text>
						<input
							v-model="accountForm.password"
							class="field-input"
							password
							placeholder="请输入密码"
							placeholder-class="field-placeholder"
							@confirm="accountLogin"
						/>
					</view>
				</template>
				<template v-else>
					<view class="field">
						<text class="field-label">手机号</text>
						<input
							v-model="smsForm.phone"
							class="field-input"
							type="number"
							maxlength="11"
							placeholder="请输入手机号"
							placeholder-class="field-placeholder"
						/>
					</view>
					<view class="field">
						<text class="field-label">验证码</text>
						<view class="sms-code-row">
							<input
								v-model="smsForm.code"
								class="field-input"
								type="number"
								maxlength="6"
								placeholder="请输入短信验证码"
								placeholder-class="field-placeholder"
								@confirm="smsLogin"
							/>
							<button
								class="sms-send-btn"
								:disabled="smsSending || smsCountdown > 0"
								@tap="sendSmsCode"
							>
								{{ smsCountdown > 0 ? `${smsCountdown}s` : "获取验证码" }}
							</button>
						</view>
					</view>
				</template>
				<button
					class="login-btn account-btn"
					:disabled="accountLoading"
					@click="accountMode === 'password' ? accountLogin() : smsLogin()"
				>
					{{ accountLoading ? "登录中..." : "登录" }}
				</button>
				<view class="sms-switch" @tap="toggleAccountMode">
					<text class="sms-switch-text">
						{{ accountMode === "password" ? "短信验证码登录" : "账号密码登录" }}
					</text>
				</view>

				<!-- 体验模式：无需登录，走本地演示数据 -->
				<button class="skip-btn exp-btn" @click="goExperience">先逛逛 · 体验模式</button>

				<!-- 协议勾选 -->
				<view class="agreement-section">
					<cl-checkbox v-model="agree" color="#6E47B0" size="small">
						<text class="agreement-text">已阅读并同意 </text>
						<text class="link-text" @click="goToServiceAgreement">《服务协议》</text>
						<text class="link-text" @click="goToPrivacyPolicy">《隐私政策》</text>
					</cl-checkbox>
				</view>
			</view>
			<!-- #endif -->

			<!-- #ifdef MP-WEIXIN -->
			<!-- 微信小程序：双 Tab（微信登录 | 账号登录） -->
			<view class="login-tabs">
				<view
					class="tab-item"
					:class="{ active: activeTab === 'wx' }"
					@tap="selectTab('wx')"
				>
					{{ wxEntryLabel }}
				</view>
				<view
					class="tab-item"
					:class="{ active: activeTab === 'account' }"
					@tap="selectTab('account')"
				>
					账号登录
				</view>
			</view>

			<!-- 微信登录流程 -->
			<view v-if="activeTab === 'wx'">
				<!-- 第一步：登录入口（企微内主入口为企业微信登录，次要入口为微信登录；普通微信内为微信登录） -->
				<template v-if="loginStep === 1">
					<!-- 授权页返回仍未绑定：停留展示引导 + 手动按钮，避免失败时无限自动跳转 -->
					<template v-if="qywxOauthPrompt">
						<button class="login-btn" @click="reauthorizeQywx" :disabled="loading">
							{{ loading ? "登录中..." : "重新授权手机号" }}
						</button>
						<button
							class="skip-btn wx-fallback-btn"
							v-if="!qywxWxNotBound"
							@click="useWxLogin"
							:disabled="loading"
						>
							使用微信登录
						</button>
						<button
							class="skip-btn wx-fallback-btn"
							@click="selectTab('account')"
							:disabled="loading"
						>
							账号登录
						</button>
					</template>
					<template v-else-if="inWorkEnv">
						<button class="login-btn" @click="qywxLogin" :disabled="loading">
							{{ loading ? "登录中..." : "企业微信登录" }}
						</button>
						<!-- 成员未绑定个人微信时隐藏「使用微信登录」，改为直接引导账号登录 -->
						<button
							v-if="!qywxWxNotBound"
							class="skip-btn wx-fallback-btn"
							@click="wxLogin"
							:disabled="loading"
						>
							使用微信登录
						</button>
						<button
							v-else
							class="skip-btn wx-fallback-btn"
							@click="selectTab('account')"
							:disabled="loading"
						>
							账号登录
						</button>
					</template>
					<button v-else class="login-btn" @click="wxLogin" :disabled="loading">
						{{ loading ? "登录中..." : "微信登录" }}
					</button>
				</template>

				<!-- 第二步：获取手机号 -->
				<button
					v-if="loginStep === 2"
					class="login-btn phone-btn"
					open-type="getPhoneNumber"
					@getphonenumber="getPhoneNumber"
				>
					绑定手机号
				</button>

				<!-- 第二步返回：授权失败或想换方式时回到入口（企微内可重新点「企业微信登录」或改用账号登录） -->
				<view v-if="loginStep === 2" class="step-back" @tap="backToStepOne">
					<text class="step-back-text">返回上一步</text>
				</view>

				<!-- 第三步：关联管理员账号（同手机号可能有多个门店账号，让用户选择） -->
				<view v-if="loginStep === 3" class="admin-bind-section">
					<view v-if="adminListLoading" class="admin-bind-empty">
						<text class="empty-text">正在查询可关联的账号...</text>
					</view>

					<view v-else-if="adminList.length === 0" class="admin-bind-empty">
						<text class="empty-text">未查到你的员工档案（美容师/美导/门店员工）</text>
						<text class="empty-text">请联系管理员在后台录入你的手机号后重试</text>
					</view>

					<template v-else>
						<view
							class="admin-item"
							v-for="item in adminList"
							:key="item.id"
							@tap="bindAdmin(item.id)"
						>
							<cl-avatar :src="item.headImg" :size="64" />
							<view class="admin-info">
								<text class="admin-dealer">{{ item.dealerName || "未关联门店" }}</text>
								<text class="admin-name">
									{{ item.name || item.username }}
									<template v-if="item.username">（{{ item.username }}）</template>
								</text>
							</view>
							<text class="admin-bind-text">关联</text>
						</view>
					</template>
				</view>

				<!-- 体验模式：无需登录，走本地演示数据 -->
				<button class="skip-btn exp-btn exp-btn--wx" @click="goExperience">先逛逛 · 体验模式</button>

				<view class="agreement-section">
					<text class="agreement-text">该小程序仅限罗丽芬旗下经销商相关管理人员使用</text>
				</view>

				<!-- 协议勾选 -->
				<view class="agreement-section" v-if="loginStep === 1">
					<cl-checkbox v-model="agree" color="#6E47B0" size="small">
						<text class="agreement-text">已阅读并同意 </text>
						<text class="link-text" @click="goToServiceAgreement">《服务协议》</text>
						<text class="link-text" @click="goToPrivacyPolicy">《隐私政策》</text>
					</cl-checkbox>
				</view>

				<!-- 企微登录未绑定 → 转入微信登录 + 手机号绑定流程的引导提示 -->
				<view class="step-tips" v-if="qywxBindGuide && loginStep <= 2">
					<text class="step-text">{{ qywxBindGuide }}</text>
				</view>

				<!-- 登录步骤提示 -->
				<view class="step-tips" v-if="loginStep === 2">
					<text class="step-text">微信授权成功，请获取手机号完成登录</text>
				</view>

				<view class="step-tips" v-if="loginStep === 3">
					<text class="step-text">登录成功！请选择要关联的门店账号，关联后可使用更多功能</text>
				</view>

				<!-- 错误信息显示 -->
				<view class="error-tips" v-if="bindError">
					<text class="error-text">{{ bindError }}</text>
				</view>
			</view>

			<!-- 账号登录（密码 / 短信验证码，与 App/H5 表单共用登录结果处理） -->
			<view v-else class="account-login">
				<template v-if="accountMode === 'password'">
					<view class="field">
						<text class="field-label">账号</text>
						<input
							v-model="accountForm.username"
							class="field-input"
							placeholder="请输入手机号或账号"
							placeholder-class="field-placeholder"
						/>
					</view>
					<view class="field">
						<text class="field-label">密码</text>
						<input
							v-model="accountForm.password"
							class="field-input"
							password
							placeholder="请输入密码"
							placeholder-class="field-placeholder"
							@confirm="accountLogin"
						/>
					</view>
				</template>
				<template v-else>
					<view class="field">
						<text class="field-label">手机号</text>
						<input
							v-model="smsForm.phone"
							class="field-input"
							type="number"
							maxlength="11"
							placeholder="请输入手机号"
							placeholder-class="field-placeholder"
						/>
					</view>
					<view class="field">
						<text class="field-label">验证码</text>
						<view class="sms-code-row">
							<input
								v-model="smsForm.code"
								class="field-input"
								type="number"
								maxlength="6"
								placeholder="请输入短信验证码"
								placeholder-class="field-placeholder"
								@confirm="smsLogin"
							/>
							<button
								class="sms-send-btn"
								:disabled="smsSending || smsCountdown > 0"
								@tap="sendSmsCode"
							>
								{{ smsCountdown > 0 ? `${smsCountdown}s` : "获取验证码" }}
							</button>
						</view>
					</view>
				</template>
				<button
					class="login-btn account-btn"
					:disabled="accountLoading"
					@click="accountMode === 'password' ? accountLogin() : smsLogin()"
				>
					{{ accountLoading ? "登录中..." : "登录" }}
				</button>
				<view class="sms-switch" @tap="toggleAccountMode">
					<text class="sms-switch-text">
						{{ accountMode === "password" ? "短信验证码登录" : "账号密码登录" }}
					</text>
				</view>

				<!-- 体验模式：无需登录，走本地演示数据 -->
				<button class="skip-btn exp-btn" @click="goExperience">先逛逛 · 体验模式</button>

				<!-- 协议勾选 -->
				<view class="agreement-section">
					<cl-checkbox v-model="agree" color="#6E47B0" size="small">
						<text class="agreement-text">已阅读并同意 </text>
						<text class="link-text" @click="goToServiceAgreement">《服务协议》</text>
						<text class="link-text" @click="goToPrivacyPolicy">《隐私政策》</text>
					</cl-checkbox>
				</view>
			</view>
			<!-- #endif -->
		</view>

		<!-- 信息完善弹窗 -->
		<cl-dialog v-model="edit.visible" title="完善信息" @close="edit.onClose">
			<view class="edit-form">
				<view class="form-item">
					<text class="form-label">头像</text>
					<button
						class="avatar-btn"
						open-type="chooseAvatar"
						@chooseavatar="edit.uploadAvatar"
					>
						<image
							v-if="edit.form.avatarUrl"
							:src="edit.form.avatarUrl"
							mode="aspectFill"
						/>
						<text v-else>选择头像</text>
					</button>
				</view>

				<view class="form-item">
					<text class="form-label">昵称</text>
					<input v-model="edit.form.nickName" type="nickname" placeholder="请输入昵称" />
				</view>

				<button class="save-btn" @click="edit.save">保存</button>
			</view>
		</cl-dialog>
	</view>
</template>

<script lang="ts" setup>
import { ctx } from "virtual:ctx";
import { computed, onUnmounted, reactive, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { useApp, useCool, useStore, useWx } from "/@/cool";
import { config } from "/@/config";
import { cloneDeep, isEmpty } from "lodash-es";
import { useI18n } from "vue-i18n";
import { warmUpMallSession } from "/@/cool/service/mall";
import {
	needsIdentitySelection,
	normalizeLoginIdentities,
} from "/@/utils/identity";
import {
	QYWX_OAUTH_GUIDE,
	getQywxBindParams,
	getQywxLegacyFallbackState,
	getQywxWxNotBoundFallbackState,
	getWxEntryLabel,
	getWxLoginErrorMessage,
	runWxLoginSequence,
} from "/@/utils/wx-login";
import {
	buildQywxOauthPageUrl,
	clearQywxOauthMarkers,
	consumeQywxOauthReturn,
	createQywxOauthFlow,
	markQywxOauthPending,
	type QywxLegacyFallbackMeta,
} from "/@/utils/qywx-oauth";

const { service, router, refs, setRefs, storage, upload } = useCool();
const { user, account } = useStore();
const app = useApp();
const wx = useWx();
const { t } = useI18n();

// 当前登录方式 Tab（仅微信小程序使用）
const activeTab = ref<"wx" | "account">("wx");

// 登录中
const loading = ref(false);
// 关联管理员账号中
const bindingAdmin = ref(false);
// 关联管理员账号错误信息
const bindError = ref("");
// 可关联的管理员账号列表（同手机号可能有多个门店账号）
const adminList = ref<any[]>([]);
// 列表加载中
const adminListLoading = ref(false);

// 查询可关联的管理员账号
async function loadAdminList() {
	adminListLoading.value = true;
	try {
		const list = await service.staff.info.listBindAdmins();
		adminList.value = list || [];
	} catch (err) {
		// 查询失败时展示空态，用户仍可看到提示
		adminList.value = [];
	} finally {
		adminListLoading.value = false;
	}
}

// 手机号
const phone = ref(storage.get("phone") || "");

type LoginType = "mini" | "mp" | "uniPhone" | "account" | "";

// 登录类型
const type = ref<LoginType>("");

// 登录方式
const mode = ref();

// 同意协议
const agree = ref(false);

// 登录步骤 1-微信登录 2-获取手机号 3-关联管理员账号
const loginStep = ref(1);

// 微信登录返回的临时数据
const wxLoginData = ref<any>(null);
// 微信首次登录（需绑定手机号）时暂存登录结果，绑定后仍可判断是否需要选身份
const pendingWxLoginResult = ref<any>(null);

// 统一身份 P1：暂存待完成的登录（选身份 / 强制改密页消费）
function savePendingLogin(
	result: any,
	loginType: "account" | "mini",
	username?: string
) {
	storage.set("login_pending", {
		loginType,
		username: username || "",
		phone: result?.phone || result?.admin?.phone || "",
		staffId: result?.staffId ?? result?.id ?? null,
		identities: normalizeLoginIdentities(result),
	});
}

// 多身份：去选身份页（暂不写登录快照，选身份成功后再落盘）
function goSelectIdentity(
	result: any,
	loginType: "account" | "mini",
	username?: string
) {
	savePendingLogin(result, loginType, username);
	uni.navigateTo({ url: "/pages/user/select-identity" });
}

// 强制改密：先去改密页（账号登录 mustChangePassword=1）
function goChangePassword(
	result: any,
	loginType: "account" | "mini",
	username?: string
) {
	savePendingLogin(result, loginType, username);
	uni.navigateTo({ url: "/pages/user/change-password" });
}

// 是否企业微信客户端环境（仅微信小程序；非 MP-WEIXIN 构建恒为 false）
const inWorkEnv = ref(wx.isWorkEnv());

// 微信登录 Tab / 主按钮文案：企微内为「企业微信登录」，普通微信内为「微信登录」
const wxEntryLabel = computed(() => getWxEntryLabel(inWorkEnv.value));

// 企业微信登录 code：企微内登录失败后，微信/账号登录请求携带它顺手绑定员工账号
const qywxCode = ref("");

// 企微未绑定后服务端下发的短时 bindToken：微信/账号登录请求优先携带它完成绑定
const qywxBindToken = ref("");

// 企微未绑定后进入微信登录 + 手机号绑定流程时的引导文案（空串表示不在该流程）
const qywxBindGuide = ref("");

// 从授权页返回仍未绑定时的停留态（展示引导 + 重新授权手机号 / 使用微信登录 / 账号登录）
const qywxOauthPrompt = ref(false);

// 企业微信成员未绑定个人微信（wx.login 失败/取不到 code）：隐藏「使用微信登录」，引导账号登录
const qywxWxNotBound = ref(false);

// 清空企微绑定状态（登录成功后调用，避免旧凭证跨会话复用）
function clearQywxBindState() {
	qywxBindToken.value = "";
	qywxCode.value = "";
}

// 清空企微 OAuth 授权相关状态与一次性返回标记
function clearQywxOauthState() {
	qywxOauthPrompt.value = false;
	qywxWxNotBound.value = false;
	qywxOauthFlow.clear();
	qywxBindGuide.value = "";
	clearQywxOauthMarkers(storage);
}

// 企微登录状态机（自动跳授权页 / 授权页返回自动重试 / 重新授权 / 旧行为回落）
const qywxOauthFlow = createQywxOauthFlow({
	inWorkEnv: () => inWorkEnv.value,
	getCode: () => wx.qyLoginCode(),
	getWxCode: () => wx.wxLoginCode(),
	loginQywx: async (code: string, wxCode?: string) => {
		qywxCode.value = code;
		return service.staff.login.qywx({ code, wxCode });
	},
	onBindToken: (token: string) => {
		qywxBindToken.value = token;
		// bindToken 有效时清掉一次性 qywxCode，避免跨请求复用已消费的 code
		if (token) {
			qywxCode.value = "";
		}
	},
	onSuccess: async (result: any) => {
		// 设置token（与普通登录成功后的状态写入一致）
		user.setToken(result);
		clearQywxBindState();
		qywxOauthPrompt.value = false;
		qywxWxNotBound.value = false;
		qywxBindGuide.value = "";
		clearQywxOauthMarkers(storage);
		await user.get();
		// 统一身份 P1：多身份先去选身份页（企微登录不强制改密）
		if (needsIdentitySelection(result)) {
			goSelectIdentity(result, "mini");
			return;
		}
		uni.showToast({ title: "企业微信登录成功", icon: "none" });
		checkAdminBinding();
	},
	onError: (message: string) => {
		// 其余失败路径在页面展示服务端 / 企微错误信息
		bindError.value = message;
		uni.showToast({ title: message, icon: "none" });
	},
	onLegacyFallback: (_token: string, meta?: QywxLegacyFallbackMeta) => {
		// oauthEnabled=false 或缺省：只切到微信 Tab 并展示引导，不自动调用 wxLogin
		// （网络回调的异步上下文里调用 getUserProfile 非用户手势，会报 can only be invoked by user TAP gesture）；
		// 成员未绑定个人微信时不得引导微信登录，改为引导「账号登录」
		const fallback = meta?.wxNotBound
			? getQywxWxNotBoundFallbackState()
			: getQywxLegacyFallbackState();
		activeTab.value = fallback.activeTab;
		loginStep.value = fallback.loginStep;
		bindError.value = fallback.bindError;
		qywxOauthPrompt.value = fallback.qywxOauthPrompt;
		qywxBindGuide.value = fallback.qywxBindGuide;
		uni.showToast({ title: fallback.qywxBindGuide, icon: "none" });
	},
	onOauthRedirect: () => {
		// 先写等待标记再跳转授权页，返回时 onShow 据此自动重试
		markQywxOauthPending(storage);
		uni.navigateTo({ url: buildQywxOauthPageUrl() });
	},
});

// 同步状态机状态到页面（停留态展示引导文案 + 手动按钮）
function syncQywxOauthState() {
	const state = qywxOauthFlow.snapshot();
	qywxBindToken.value = state.bindToken;
	qywxOauthPrompt.value = state.promptVisible;
	qywxWxNotBound.value = state.wxNotBound;
	if (state.promptVisible) {
		bindError.value = "";
		qywxBindGuide.value = QYWX_OAUTH_GUIDE;
	}
}

// 静默获取企业微信登录 code（仅企微环境；失败不阻断微信/账号登录，仅无法顺手绑定）
async function ensureQywxCode() {
	if (!inWorkEnv.value || qywxCode.value || qywxBindToken.value) {
		return;
	}
	try {
		qywxCode.value = await wx.qyLoginCode();
	} catch {
		// 取不到企微 code 时继续原登录流程
	}
}

// 企业微信登录（主按钮 / 授权页返回自动重试 / 重新授权统一走状态机）
async function qywxLogin(options: { fromOauthReturn?: boolean } = {}) {
	if (!options.fromOauthReturn && !agree.value) {
		uni.showToast({ title: "请先同意协议", icon: "none" });
		return;
	}
	loading.value = true;
	bindError.value = "";
	qywxBindGuide.value = "";
	qywxCode.value = "";
	try {
		await qywxOauthFlow.login(options);
	} finally {
		loading.value = false;
		syncQywxOauthState();
		// 已跳转授权页时保留等待标记；其余路径清掉可能晚于 onShow 写入的返回标记
		if (!qywxOauthFlow.snapshot().redirecting) {
			clearQywxOauthMarkers(storage);
		}
	}
}

// 「重新授权手机号」：用当前 bindToken 再跳授权页；过期或缺失先重新走一次 qywxLogin 取新 token
async function reauthorizeQywx() {
	if (!agree.value) {
		uni.showToast({ title: "请先同意协议", icon: "none" });
		return;
	}
	loading.value = true;
	bindError.value = "";
	qywxBindGuide.value = "";
	qywxCode.value = "";
	try {
		await qywxOauthFlow.reauthorize();
	} finally {
		loading.value = false;
		syncQywxOauthState();
		if (!qywxOauthFlow.snapshot().redirecting) {
			clearQywxOauthMarkers(storage);
		}
	}
}

// 停留态次按钮：使用微信登录（bindToken 由 wxLogin 请求携带顺手绑定，成功后统一清理）
async function useWxLogin() {
	qywxOauthPrompt.value = false;
	qywxBindGuide.value = "";
	await wxLogin();
}

// 切换登录 Tab：切到账号登录视为放弃企微授权引导，清空 bindToken 与相关状态
function selectTab(tab: "wx" | "account") {
	if (tab === activeTab.value) {
		return;
	}
	activeTab.value = tab;
	if (tab === "account") {
		clearQywxOauthState();
	}
}

// 从授权页返回（uni.navigateBack 或 web-view 页 onUnload 写入标记）：自动重试企微登录
onShow(() => {
	const returned = consumeQywxOauthReturn(storage);
	if (!returned || !inWorkEnv.value) {
		return;
	}
	qywxLogin({ fromOauthReturn: true });
});

// ===== 安卓 App：账号密码登录 =====
const accountLoading = ref(false);
const accountForm = reactive({
	username: "",
	password: "",
});

// 账号登录方式：password 账号密码 / sms 短信验证码
const accountMode = ref<"password" | "sms">("password");
const smsForm = reactive({
	phone: "",
	code: "",
});
const smsSending = ref(false);
const smsCountdown = ref(0);
let smsTimer: any = null;

function toggleAccountMode() {
	if (accountLoading.value) return;
	accountMode.value = accountMode.value === "password" ? "sms" : "password";
}

function isValidPhone(phone: string) {
	return /^1[3-9]\d{9}$/.test(String(phone || "").trim());
}

// 发送员工端登录短信验证码
async function sendSmsCode() {
	const phone = String(smsForm.phone || "").trim();
	if (!isValidPhone(phone)) {
		uni.showToast({ title: "请输入正确的手机号", icon: "none" });
		return;
	}
	if (smsSending.value || smsCountdown.value > 0) return;
	smsSending.value = true;
	try {
		// 多段路径接口：EPS 运行时方法名为去掉首个斜杠后的原始路径
		await (service.staff.login as any)["sms/send"]({ phone });
		uni.showToast({ title: "验证码已发送", icon: "none" });
		smsCountdown.value = 60;
		smsTimer = setInterval(() => {
			smsCountdown.value -= 1;
			if (smsCountdown.value <= 0) {
				clearInterval(smsTimer);
				smsTimer = null;
				smsCountdown.value = 0;
			}
		}, 1000);
	} catch (err: any) {
		uni.showToast({ title: err.message || "发送失败，请重试", icon: "none" });
	} finally {
		smsSending.value = false;
	}
}

// 短信验证码登录（视为已证明手机号，不强制改密；多身份仍需选身份）
async function smsLogin() {
	const phone = String(smsForm.phone || "").trim();
	const code = String(smsForm.code || "").trim();
	if (!isValidPhone(phone)) {
		uni.showToast({ title: "请输入正确的手机号", icon: "none" });
		return;
	}
	if (!code) {
		uni.showToast({ title: "请输入短信验证码", icon: "none" });
		return;
	}
	if (!agree.value) {
		uni.showToast({ title: "请先同意协议", icon: "none" });
		return;
	}
	accountLoading.value = true;
	try {
		await ensureQywxCode();
		const result: any = await service.staff.login.sms({
			phone,
			code,
			...getQywxBindParams(qywxBindToken.value, qywxCode.value),
		});
		user.setToken(result);
		await user.get();
		if (needsIdentitySelection(result)) {
			clearQywxBindState();
			goSelectIdentity(result, "account", phone);
			return;
		}
		uni.showToast({ title: "登录成功", icon: "none" });
		finishLogin("account", phone);
	} catch (err: any) {
		uni.showToast({ title: err.message || "登录失败，请重试", icon: "none" });
	} finally {
		accountLoading.value = false;
	}
}

onUnmounted(() => {
	if (smsTimer) {
		clearInterval(smsTimer);
		smsTimer = null;
	}
});

// 登录完成统一出口：快照落盘 + 跳转
function finishLogin(loginType: "account" | "mini", username?: string) {
	// 登录完成：清掉待完成的登录暂存
	storage.remove("login_pending");
	// 企微绑定引导已完成，清空引导状态与一次性绑定凭证
	clearQywxBindState();
	clearQywxOauthState();
	// 把当前会话（含 token/userInfo）写入本地账号快照，供切换账号使用
	account.syncCurrent(loginType, username);
	type.value = loginType;
	// 预热美丽俱乐部会话(签票→换会话,异步静默,不影响登录流程)
	warmUpMallSession();
	router.nextLogin(loginType);
}

// 账号密码登录
async function accountLogin() {
	if (!accountForm.username || !accountForm.password) {
		uni.showToast({ title: "请输入账号和密码", icon: "none" });
		return;
	}
	// 与微信登录一致：需先同意协议
	if (!agree.value) {
		uni.showToast({ title: "请先同意协议", icon: "none" });
		return;
	}
	accountLoading.value = true;
	try {
		// 企微内账号登录同样携带 bindToken / qywxCode 顺手绑定企微 userid
		await ensureQywxCode();
		const result: any = await service.staff.login.account({
			username: accountForm.username,
			password: accountForm.password,
			...getQywxBindParams(qywxBindToken.value, qywxCode.value),
		});
		// 设置token
		user.setToken(result);
		// 获取用户信息（含 dealerId/dealerName/admin）
		await user.get();
		// 统一身份 P1：账号登录遇到 mustChangePassword=1 先去改密
		if (result.mustChangePassword) {
			clearQywxBindState();
			goChangePassword(result, "account", accountForm.username);
			return;
		}
		// 统一身份 P1：多身份先去选择身份
		if (needsIdentitySelection(result)) {
			clearQywxBindState();
			goSelectIdentity(result, "account", accountForm.username);
			return;
		}
		uni.showToast({ title: "登录成功", icon: "none" });
		// 记录登录方式并跳转（快照随 finishLogin 落盘）
		finishLogin("account", accountForm.username);
	} catch (err: any) {
		uni.showToast({ title: err.message || "登录失败，请重试", icon: "none" });
	} finally {
		accountLoading.value = false;
	}
}
// ===== 账号密码登录结束 =====

function goBack() {
	uni.navigateBack();
}

// 微信登录
async function wxLogin() {
	if (!agree.value) {
		uni.showToast({ title: "请先同意协议", icon: "none" });
		return;
	}
	// #ifdef MP-WEIXIN
	loading.value = true;
	bindError.value = ""; // 清空之前的错误信息
	// 拿到小程序 appid
	const appId = uni.getAccountInfoSync().miniProgram.appId;

	try {
		// 先同步发起 wx.miniLogin()（内部 getUserProfile 必须由本次 tap 手势触发），
		// 拿到授权结果后再确保取到企微 code / bindToken 随请求顺手绑定员工账号
		const { res, bindParams } = await runWxLoginSequence({
			miniLogin: () => wx.miniLogin(),
			ensureQywxCode,
			getBindParams: () => getQywxBindParams(qywxBindToken.value, qywxCode.value),
		});

		// 第一步：发送微信登录请求，获取用户身份信息
		const loginData = {
			appId,
			code: res.code,
			encryptedData: res.encryptedData,
			iv: res.iv,
			signature: res.signature,
			// 企微内自动登录未绑定后回落微信登录时，顺手把企微 userid 绑到员工行
			...bindParams,
		};

		// 调用第一步登录接口
		const result: any = await service.staff.login.mini(loginData);
		pendingWxLoginResult.value = result;

		// 绑定凭证已随登录请求消费，清空避免跨会话复用
		clearQywxBindState();
		qywxOauthFlow.clear();

		// 设置token
		user.setToken(result);

		// 获取用户信息
		await user.get();

		// 检查用户是否已有手机号
		const userHasPhone = !!user.info?.phone;

		if (userHasPhone) {
			// 统一身份 P1：多身份先去选身份页
			if (needsIdentitySelection(result)) {
				goSelectIdentity(result, "mini");
				loading.value = false;
				return;
			}
			uni.showToast({ title: "微信授权成功，正在自动登录...", icon: "none" });
			// 已有手机号，企微 bind 已完成，清空引导提示
			qywxBindGuide.value = "";
			// 如果已有手机号，直接完成登录
			setTimeout(() => {
				// 检查是否需要关联管理员账号
				checkAdminBinding();
			}, 1000); // 延迟1秒让用户看到提示
		} else {
			// 如果没有手机号，保存微信登录数据，等待获取手机号后一起提交
			wxLoginData.value = { appId, ...res };
			// 进入第二步：获取手机号
			loginStep.value = 2;
			uni.showToast({ title: "微信授权成功，请授权手机号", icon: "none" });
		}
	} catch (err: any) {
		// 企微内微信授权失败时兜底引导改用「账号登录」；回到第一步便于重试
		const message = getWxLoginErrorMessage(err, inWorkEnv.value);
		loginStep.value = 1;
		bindError.value = message; // 持久展示错误原因
		uni.showToast({ title: message, icon: "none" });
	}

	loading.value = false;
	// #endif
}

// 获取手机号
async function getPhoneNumber(e: any) {
	const { detail } = e;

	if (detail.errMsg !== "getPhoneNumber:ok") {
		// 拒绝/取消手机号授权：回到第一步，企微内可再次点击「企业微信登录」重试或改用账号登录
		loginStep.value = 1;
		bindError.value = "";
		uni.showToast({ title: "获取手机号失败，请重试", icon: "none" });
		return;
	}

	loading.value = true;

	try {
		// 绑定手机号到用户
		const phoneData = {
			code: detail.code,
		};

		console.log("phoneData", phoneData);

		// 调用绑定手机号接口
		if (user.info?.id) {
			await service.staff.info.bindPhone({
				code: phoneData.code,
			});
		} else {
			throw new Error("用户信息获取失败");
		}

		uni.showToast({ title: "手机号绑定成功", icon: "none" });
		// 手机号验证已完成，清空企微绑定引导提示
		qywxBindGuide.value = "";

		// 重新获取用户信息
		await user.get();

		// 统一身份 P1：多身份先去选身份页
		if (
			pendingWxLoginResult.value &&
			needsIdentitySelection(pendingWxLoginResult.value)
		) {
			goSelectIdentity(pendingWxLoginResult.value, "mini");
			return;
		}

		// 检查是否需要关联管理员账号
		checkAdminBinding();
	} catch (err: any) {
		uni.showToast({ title: err.message || "手机号绑定失败", icon: "none" });
	} finally {
		loading.value = false;
	}
}

// 关联管理员账号（同手机号多账号时由用户点选指定）
async function bindAdmin(adminId?: number) {
	bindingAdmin.value = true;
	bindError.value = ""; // 清空之前的错误信息

	try {
		const res = await service.staff.info.bindAdmin({ adminId });

		if (res) {
			uni.showToast({ title: "关联管理员账号成功", icon: "none" });
			// 关键：重新签发 token，使 token 携带最新的 adminId。
			// 否则旧 token 里的 adminId 仍是绑定前的空值，后续扫码发货会报"出库方不存在"。
			// refreshToken 后端会用库里最新的 adminId 重新生成 token。
			await user.refreshToken().catch(() => {});
			// 重新获取用户信息
			await user.get();
		}

		// 完成登录流程
		finishLogin("mini");
	} catch (err: any) {
		const errorMessage = err.message || "关联管理员账号失败";
		bindError.value = errorMessage; // 将错误信息存储到响应式变量
		uni.showToast({ title: errorMessage, icon: "none" });
	}

	bindingAdmin.value = false;
}

// 跳过关联
function skipBind() {
	finishLogin("mini");
}

// 第二步返回入口：清掉错误提示，便于重新选择登录方式（企微内可重试企业微信登录或改用账号登录）
function backToStepOne() {
	loginStep.value = 1;
	bindError.value = "";
}

async function reqLogin(key: LoginType, data: any) {
	type.value = key;

	if (!key) return;

	try {
		const res = await (service.staff.login as any)[key](data);

		// 设置token
		user.setToken(res);

		// 获取用户信息
		await user.get();

		// 检测是否需要编辑
		edit.check();
	} catch (err: any) {
		uni.showModal({ title: t("提示"), content: err.message, showCancel: false });
		wx.getCode();
	}
}

// 信息完善
// - 微信小程序登录后
const edit = reactive({
	visible: false,

	form: {
		avatarUrl: "",
		nickName: "",
	},

	check() {
		if (type.value == "mini" && user.info?.nickName == "微信用户") {
			edit.open();
		} else {
			// 检查是否需要关联管理员账号
			checkAdminBinding();
		}
	},

	open() {
		edit.visible = true;
	},

	close() {
		edit.visible = false;
	},

	onClose() {
		// 检查是否需要关联管理员账号
		checkAdminBinding();
	},

	uploadAvatar(e: { detail: { avatarUrl: string } }) {
		upload({ path: e.detail.avatarUrl })
			.then((url) => {
				edit.form.avatarUrl = url;
			})
			.catch((err) => {
				uni.showToast({ title: err.message, icon: "none" });
			});
	},

	save() {
		if (!edit.form.avatarUrl) {
			return uni.showToast({ title: t("请上传头像"), icon: "none" });
		}

		if (!edit.form.nickName) {
			return uni.showToast({ title: t("请输入昵称"), icon: "none" });
		}

		user.update(edit.form);
		edit.close();
	},
});

// 检查是否需要关联管理员账号
function checkAdminBinding() {
	// 如果用户还没有关联管理员账号，进入第三步并加载可关联账号列表
	if (!user.info?.adminId) {
		loginStep.value = 3;
		loadAdminList();
	} else {
		// 已经关联了管理员账号，直接完成登录
		finishLogin("mini");
	}
}

// 跳转到服务协议页面
function goToServiceAgreement() {
	uni.navigateTo({
		url: "/pages/user/service-agreement",
	});
}

// 跳转到隐私政策页面
function goToPrivacyPolicy() {
	uni.navigateTo({
		url: "/pages/user/privacy-policy",
	});
}

// 进入体验模式角色选择页（不登录、不勾协议）
function goExperience() {
	uni.navigateTo({
		url: "/pages/experience/index",
	});
}
</script>

<style lang="scss" scoped>
.login-page {
	min-height: 100vh;
	background: linear-gradient(180deg, #f7f2fb 0%, #f6f5f8 42%);
	display: flex;
	flex-direction: column;
	position: relative;
	padding: 0;
	box-sizing: border-box;
}

/* 顶部字标（与今天页一致） */
.brand {
	padding: 28rpx 44rpx 0;
	padding-top: calc(var(--status-bar-height) + 28rpx);
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.brand__wordmark {
	display: block;
	font-family: $lf-serif;
	font-size: 35rpx;
	letter-spacing: 8rpx;
	line-height: 1.1;
	color: $lf-ink;
}

.brand__sub {
	display: block;
	font-size: 23rpx;
	letter-spacing: 1rpx;
	color: $lf-mute;
}

.main-content {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 0 60rpx;
	min-height: 44vh; // 占据大部分屏幕空间
}

.user-section {
	text-align: center;

	.user-name {
		font-family: $lf-serif;
		font-size: 84rpx;
		color: $lf-ink;
		margin-bottom: 20rpx;
		letter-spacing: 8rpx;
		line-height: 1.15;
	}

	.user-role {
		font-size: 30rpx;
		color: $lf-ink-2;
		font-weight: 400;
		letter-spacing: 6rpx;
		line-height: 1.3;
	}

	.user-desc {
		display: block;
		margin-top: 24rpx;
		font-size: 23rpx;
		color: $lf-mute;
		letter-spacing: 1rpx;
	}
}

.bottom-section {
	padding: 40rpx 44rpx 0;
	padding-bottom: calc(40rpx + constant(safe-area-inset-bottom));
	padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
	background: transparent;
}

// 微信小程序：登录方式双 Tab
.login-tabs {
	display: flex;
	margin-bottom: 40rpx;
	background: $lf-lilac;
	border-radius: 999rpx;
	padding: 6rpx;

	.tab-item {
		flex: 1;
		height: 72rpx;
		line-height: 72rpx;
		text-align: center;
		font-size: 28rpx;
		color: $lf-ink-2;
		border-radius: 999rpx;
		transition: all 0.2s ease;

		&.active {
			background: $lf-cta;
			color: #fff;
			font-weight: 500;
		}
	}
}

.login-btn {
	width: 100%;
	height: 96rpx;
	line-height: 96rpx;
	background: $lf-cta;
	color: #fff;
	font-size: 32rpx;
	font-weight: 500;
	border-radius: 999rpx;
	border: none;
	box-shadow: 0 16rpx 40rpx rgba(28, 28, 34, 0.16);
	margin-bottom: 40rpx;
	transition: all 0.2s ease;

	&::after {
		border: none;
	}

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 8rpx 20rpx rgba(28, 28, 34, 0.2);
	}

	&[loading] {
		opacity: 0.8;
	}

	&.phone-btn {
		background: $lf-purple;
		box-shadow: 0 16rpx 40rpx rgba(110, 71, 176, 0.2);

		&:active {
			box-shadow: 0 8rpx 20rpx rgba(110, 71, 176, 0.26);
		}
	}

	&.admin-btn {
		background: $lf-purple;
		box-shadow: 0 16rpx 40rpx rgba(110, 71, 176, 0.2);

		&:active {
			box-shadow: 0 8rpx 20rpx rgba(110, 71, 176, 0.26);
		}
	}
}

.skip-btn {
	width: 100%;
	height: 80rpx;
	background: transparent;
	color: $lf-purple;
	font-size: 30rpx;
	font-weight: 500;
	border: 2rpx solid $lf-lilac-line;
	border-radius: 999rpx;
	margin-bottom: 40rpx;
	transition: all 0.2s ease;

	&::after {
		border: none;
	}

	&:active {
		background: $lf-lilac;
	}
}

.exp-btn {
	margin-top: 24rpx;
	margin-bottom: 32rpx;
}

.exp-btn--wx {
	margin-top: 0;
}

// 企微环境内次要入口：使用微信登录
.wx-fallback-btn {
	margin-top: -12rpx;
	margin-bottom: 32rpx;
}

.agreement-section {
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 60rpx;

	.agreement-text {
		font-size: 24rpx;
		color: $lf-mute;
		line-height: 1.4;
	}

	.link-text {
		font-size: 24rpx;
		color: $lf-purple;
		line-height: 1.4;
	}
}

.step-tips {
	margin-top: 32rpx;
	padding: 24rpx;
	background: $lf-lilac;
	border-radius: 22rpx;
	border-left: 4rpx solid $lf-purple;
	margin-bottom: 40rpx;
}

.step-text {
	font-size: 24rpx;
	color: $lf-purple;
	line-height: 1.5;
}

// 第二步返回上一步链接
.step-back {
	text-align: center;
	padding: 12rpx 0;
	margin-bottom: 24rpx;
}

.step-back-text {
	font-size: 24rpx;
	color: $lf-purple;
}

// 第三步：可关联的管理员账号列表
.admin-bind-section {
	margin-bottom: 40rpx;

	.admin-bind-empty {
		padding: 32rpx;
		background: $lf-paper;
		border: 1rpx solid $lf-rule;
		border-radius: 28rpx;

		.empty-text {
			font-size: 24rpx;
			color: $lf-mute;
		}
	}

	.admin-item {
		display: flex;
		align-items: center;
		padding: 24rpx;
		background: $lf-paper;
		border: 1rpx solid $lf-rule;
		border-radius: 28rpx;
		margin-bottom: 16rpx;

		&:active {
			opacity: 0.75;
		}

		.admin-info {
			flex: 1;
			// 允许收缩，防止长门店名撑开布局
			min-width: 0;
			display: flex;
			flex-direction: column;
			margin-left: 16rpx;
			overflow: hidden;

			.admin-dealer {
				font-size: 27rpx;
				color: $lf-ink;
				font-weight: 500;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}

			.admin-name {
				font-size: 22rpx;
				color: $lf-mute;
				margin-top: 4rpx;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
		}

		.admin-bind-text {
			flex-shrink: 0;
			margin-left: 12rpx;
			padding: 10rpx 28rpx;
			font-size: 23rpx;
			color: #fff;
			background: $lf-cta;
			border-radius: 999rpx;
			line-height: 1;
		}
	}
}

.error-tips {
	margin-top: 32rpx;
	padding: 24rpx;
	background: #fbecec;
	border-radius: 22rpx;
	border-left: 4rpx solid #d08a8a;
	margin-bottom: 40rpx;
}

.error-text {
	font-size: 24rpx;
	color: #a94442;
	line-height: 1.5;
}

.home-indicator {
	width: 280rpx;
	height: 8rpx;
	background: #333;
	border-radius: 4rpx;
	margin: 0 auto 40rpx;
}

// 安卓 App：账号密码登录样式
.account-login {
	width: 100%;

	.field {
		display: flex;
		align-items: center;
		background: $lf-paper;
		border: 1rpx solid $lf-rule;
		border-radius: 999rpx;
		padding: 0 34rpx;
		height: 96rpx;
		margin-bottom: 24rpx;

		.field-label {
			width: 110rpx;
			font-size: 27rpx;
			color: $lf-purple;
			font-weight: 500;
			flex-shrink: 0;
		}

		.field-input {
			flex: 1;
			height: 100%;
			font-size: 29rpx;
			color: $lf-ink;
		}

		.field-placeholder {
			color: #a8a8b0;
			font-size: 27rpx;
		}
	}

	.account-btn {
		margin-top: 16rpx;
	}

	.sms-code-row {
		flex: 1;
		display: flex;
		align-items: center;
		min-width: 0;

		.field-input {
			flex: 1;
			min-width: 0;
		}
	}

	.sms-send-btn {
		flex-shrink: 0;
		margin: 0 0 0 12rpx;
		padding: 0 22rpx;
		height: 60rpx;
		line-height: 60rpx;
		font-size: 24rpx;
		color: #fff;
		background: $lf-cta;
		border-radius: 999rpx;
		border: none;

		&::after {
			border: none;
		}

		&[disabled] {
			opacity: 0.5;
		}
	}

	.sms-switch {
		margin-top: 20rpx;
		text-align: center;

		.sms-switch-text {
			font-size: 26rpx;
			color: $lf-purple;
		}
	}
}

// 信息完善弹窗样式
.edit-form {
	padding: 32rpx;

	.form-item {
		margin-bottom: 32rpx;

		.form-label {
			display: block;
			font-size: 27rpx;
			color: $lf-ink;
			margin-bottom: 16rpx;
			font-weight: 500;
		}

		.avatar-btn {
			width: 120rpx;
			height: 120rpx;
			border-radius: 50%;
			border: 2rpx dashed $lf-lilac-line;
			display: flex;
			align-items: center;
			justify-content: center;
			background: $lf-lilac;
			font-size: 22rpx;
			color: $lf-purple;

			image {
				width: 100%;
				height: 100%;
				border-radius: 50%;
			}
		}

		input {
			width: 100%;
			height: 88rpx;
			padding: 0 28rpx;
			border: 1rpx solid $lf-rule;
			border-radius: 22rpx;
			font-size: 27rpx;
			background: $lf-paper;
			box-sizing: border-box;
		}
	}

	.save-btn {
		width: 100%;
		height: 88rpx;
		line-height: 88rpx;
		background: $lf-cta;
		color: #fff;
		font-size: 30rpx;
		font-weight: 500;
		border-radius: 999rpx;
		border: none;

		&::after {
			border: none;
		}
	}
}
</style>
