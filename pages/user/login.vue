<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<view class="login-page">
		<!-- 背景大图 -->
		<image class="bg-img" :src="conf?.mainBg" mode="widthFix" />

		<!-- 内容区 -->
		<view class="login-content">
			<image class="logo-img" src="/static/logo-full.png" mode="widthFix" />
			<view class="slogan">开启罗丽芬的美丽之旅</view>

			<!-- 第一步：微信登录 -->
			<button v-if="loginStep === 1" class="login-btn" @click="wxLogin" :disabled="loading">
				{{ loading ? "登录中..." : "登录" }}
			</button>

			<!-- 第二步：获取手机号（如果需要） -->
			<button v-if="loginStep === 2 && !userHasPhone" class="login-btn" open-type="getPhoneNumber"
				@getphonenumber="getPhoneNumber">
				绑定手机号
			</button>

			<!-- 跳过手机号授权按钮 -->
			<button v-if="loginStep === 2 && !userHasPhone" class="skip-btn" @click="skipPhoneAuth">
				跳过
			</button>

			<!-- 取消登录按钮 -->
			<button v-if="loginStep === 1" class="cancel-btn" @click="cancelLogin">
				取消登录
			</button>

			<!-- 第二步：自动处理（如果已有手机号） -->
			<view v-if="loginStep === 2 && userHasPhone" class="auto-processing">
				<text class="processing-text">正在自动登录...</text>
			</view>

			<view class="agree-row" v-if="loginStep === 1">
				<cl-checkbox v-model="agree" :color="THEME.primary">
					已阅读并同意<text class="agree-text" @tap="goServiceAgreement">《服务协议》</text>和<text class="agree-text"
						@tap="goPrivacyPolicy">《隐私政策》</text>
				</cl-checkbox>
			</view>

			<!-- 登录步骤提示：仅待授权手机号时显示，自动登录中已有「正在自动登录...」提示，不再重复 -->
			<view class="step-tips" v-if="loginStep === 2 && !userHasPhone">
				<text class="step-text">
					登录成功，请授权手机号完成登录
				</text>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { useThemeStore } from "/@/cool/store/theme";
import { reactive, ref } from "vue";
import { useCool, useStore, useWx } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { useI18n } from "vue-i18n";
import { useConfStore } from "/@/cool/store/conf";
import { THEME } from "/@/styles/theme";

const themeStore = useThemeStore();

const { service, router, upload } = useCool();
const { user } = useStore();

const ui = useUi();
const wx = useWx();
const { t } = useI18n();
const { conf } = useConfStore();

// 登录中
const loading = ref(false);

// 登录类型
const type = ref<LoginType>("");

// 同意协议
const agree = ref(false);

// 登录步骤 1-微信登录 2-处理手机号
const loginStep = ref(1);

// 用户是否已有手机号
const userHasPhone = ref(false);

type LoginType = "mini" | "mp" | "uniPhone" | "";

function goBack() {
	uni.navigateBack();
}
function goServiceAgreement() {
	uni.navigateTo({
		url: "/pages/user/service-agreement",
		success: () => {
			console.log("goServiceAgreement");
		}
	});
}
function goPrivacyPolicy() {

	uni.navigateTo({
		url: "/pages/user/privacy-policy",
		success: () => {
			console.log("goServiceAgreement");
		}
	});
}


// 第一步：微信登录，获取身份信息
async function wxLogin() {
	if (!agree.value) {
		uni.showToast({ title: "请先同意协议", icon: "none" });
		return;
	}

	// #ifdef MP-WEIXIN
	loading.value = true;

	try {
		// 获取微信授权信息
		const wxAuthData = await wx.miniLogin();

		// 第一步：发送微信登录请求，获取用户身份信息
		const loginData = {
			code: wxAuthData.code,
			encryptedData: wxAuthData.encryptedData,
			iv: wxAuthData.iv,
			signature: wxAuthData.signature,
		};

		// 调用第一步登录接口
		const result = await service.user.login.mini(loginData);

		// 设置token
		user.setToken(result);

		// 获取用户信息（带错误处理）
		try {
			const userInfo = await user.get();
			console.log("[登录调试] 用户信息获取结果:", userInfo);

			if (!userInfo) {
				console.warn("[登录调试] 用户信息为空，但继续登录流程");
				// 即使获取失败，也继续登录流程（因为已设置token）
			}
		} catch (err) {
			console.error("[登录调试] 获取用户信息失败，但继续登录流程:", err);
			// 不调用 logout()，让登录继续进行
		}

		// 检查用户是否已有手机号
		userHasPhone.value = !!user.info?.phone;
		console.log("[登录调试] 用户手机号状态:", userHasPhone.value);

		// 进入第二步
		loginStep.value = 2;

		if (userHasPhone.value) {
			// 页面已有「正在自动登录...」提示，toast 只报授权结果，避免文案重复
			ui.showToast("微信授权成功");
			console.log("[登录调试] 准备自动登录，userHasPhone:", userHasPhone.value);
			// 如果已有手机号，自动进入下一步
			setTimeout(() => {
				completeLogin();
			}, 1000); // 延迟1秒让用户看到提示
		} else {
			ui.showToast("微信授权成功，请授权手机号");
		}
	} catch (err: any) {
		ui.showToast(err.message || "微信登录失败");
	} finally {
		loading.value = false;
	}
	// #endif
}

// 第二步：获取手机号并完成登录
async function getPhoneNumber(e: any) {
	const { detail } = e;

	if (detail.errMsg !== "getPhoneNumber:ok") {
		ui.showToast("获取手机号失败，请重试");
		return;
	}

	loading.value = true;

	try {
		// 绑定手机号到用户
		const phoneData = {
			code: detail.code,
			encryptedData: detail.encryptedData,
			iv: detail.iv,
		};

		console.log("phoneData", phoneData);

		// 调用绑定手机号接口
		if (user.info?.id) {
			await service.user.info.bindMiniPhone({
				code: phoneData.code,
				encryptedData: phoneData.encryptedData,
				iv: phoneData.iv,
			});
		} else {
			throw new Error("用户信息获取失败");
		}

		ui.showToast("手机号绑定成功");

		// 重新获取用户信息
		await user.get();

		// 完成登录
		completeLogin();
	} catch (err: any) {
		ui.showToast(err.message || "手机号绑定失败");
	} finally {
		loading.value = false;
	}
}

// 完成登录
function completeLogin() {
	// 检测是否需要编辑用户信息
	edit.check();
}

// 跳过手机号授权
function skipPhoneAuth() {
	ui.showToast("已跳过手机号授权");
	completeLogin();
}

// 取消登录
function cancelLogin() {
	// 清除登录状态
	router.back();
	ui.showToast("已取消登录");
}

// 登录跳转
function nextLogin() {
	console.log("[登录调试] 调用 nextLogin，type:", type.value);
	router.nextLogin(type.value);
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
		// 设置登录类型为 mini
		type.value = "mini";

		console.log("[登录调试] edit.check，用户昵称:", user.info?.nickName);

		// 昵称或头像缺失 → 进入资料授权页，必须授权后才能继续登录
		const hasNickname = !!user.info?.nickName;
		const hasAvatar = !!(user.info?.avatarUrl || user.info?.avatar);
		if (!hasNickname || !hasAvatar) {
			console.log("[登录调试] 资料缺失，进入资料授权页");
			router.push({
				path: "/pages/user/profile-setup",
				mode: "redirectTo",
			});
			return;
		}

		console.log("[登录调试] 资料齐全，登录完成，直接跳转");
		nextLogin();
	},

	open() {
		edit.visible = true;
	},

	close() {
		edit.visible = false;
	},

	onClose() {
		nextLogin();
	},

	uploadAvatar(e: { detail: { avatarUrl: string } }) {
		upload({ path: e.detail.avatarUrl })
			.then((url) => {
				edit.form.avatarUrl = url;
			})
			.catch((err) => {
				ui.showToast(err.message);
			});
	},

	save() {
		if (!edit.form.avatarUrl) {
			return ui.showToast(t("请上传头像"));
		}

		if (!edit.form.nickName) {
			return ui.showToast(t("请输入昵称"));
		}

		user.update(edit.form);
		edit.close();
	},
});
</script>

<style lang="scss" scoped>
.login-page {
	min-height: 100vh;
	background: $app-bg-page;
	position: relative;
	overflow-x: hidden;
}

.bg-img {
	position: absolute;
	top: 0;
	left: 0;
	width: 100vw;
	height: 340rpx;
	z-index: 0;
}

.login-content {
	position: relative;
	z-index: 2;
	margin: 320rpx $app-space-md 0 $app-space-md;
	background: transparent;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
}

.logo-img {
	width: 180rpx;
	height: 180rpx;
	margin-bottom: $app-space-lg;
}

.slogan {
	font-size: $app-font-body-lg;
	color: $app-text-2;
	margin-bottom: 88rpx;
	letter-spacing: 3rpx;
	font-weight: 400;
}

// 主行动按钮（登录/绑定手机号）：胶囊 + 品牌渐变，统一 CTA 规格
.login-btn {
	width: 600rpx;
	height: $app-btn-height;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	font-size: $app-font-body-lg;
	font-weight: bold;
	border-radius: $app-radius-pill;
	margin-bottom: $app-space-md;
	letter-spacing: 2rpx;
	box-shadow: $app-shadow-primary;
	display: flex;
	align-items: center;
	justify-content: center;

	// 清除微信 button 默认 ::after 描边
	&::after {
		border: none;
	}
}

.agree-row {
	display: flex;
	align-items: center;
	justify-content: center;
	margin-top: $app-space-sm;
}

// 协议链接：次要信息弱化
.agree-text {
	font-size: $app-font-caption;
	color: $app-text-3;
	margin-left: $app-space-xs;
}

.step-tips {
	margin-top: $app-space-lg;
	padding: $app-space-md;
}

.step-text {
	font-size: $app-font-body;
	color: $app-color-primary;
	line-height: 1.4;
}

.auto-processing {
	display: flex;
	align-items: center;
	justify-content: center;
	padding: $app-space-md;
}

.processing-text {
	font-size: $app-font-body;
	color: $app-text-2;
	line-height: 1.4;
}

// 次级按钮（跳过/取消）：填充底 + 深字 + 淡边，与主按钮形成层级差
.skip-btn {
	width: 600rpx;
	height: $app-btn-height;
	background: $app-bg-fill;
	color: $app-text-1;
	font-size: $app-font-body-lg;
	font-weight: 500;
	border-radius: $app-radius-pill;
	margin-bottom: $app-space-md;
	border: 1rpx solid $app-border-color;
	display: flex;
	align-items: center;
	justify-content: center;

	// 清除微信 button 默认 ::after 描边：默认圆角 10px 小于胶囊圆角，
	// 会在按钮左右两端露出方角，看起来像多了一圈边框
	&::after {
		border: none;
	}
}

.cancel-btn {
	width: 600rpx;
	height: $app-btn-height;
	background: $app-bg-fill;
	color: $app-text-1;
	font-size: $app-font-body-lg;
	font-weight: 400;
	border-radius: $app-radius-pill;
	border: 1rpx solid $app-border-color;
	display: flex;
	align-items: center;
	justify-content: center;

	// 同 skip-btn，清除微信 button 默认 ::after 描边
	&::after {
		border: none;
	}
}
</style>
