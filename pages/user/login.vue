<template>
	<view class="login-page">
		<!-- 背景大图 -->
		<image class="bg-img" :src="conf?.mainBg" mode="widthFix" />

		<!-- 内容区 -->
		<view class="login-content">
			<image class="logo-img" src="/static/logo.webp" mode="widthFix" />
			<view class="slogan">开启罗丽芬的美丽之旅</view>

			<!-- 第一步：微信登录 -->
			<button v-if="loginStep === 1" class="login-btn" @click="wxLogin" :disabled="loading">
				{{ loading ? "登录中..." : "登录" }}
			</button>

			<!-- 第二步：获取手机号（如果需要） -->
			<button v-if="loginStep === 2 && !userHasPhone" class="login-btn phone-btn" open-type="getPhoneNumber"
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
				<cl-checkbox v-model="agree" color="#000">
					已阅读并同意<text class="agree-text" @tap="goServiceAgreement">《服务协议》</text>和<text class="agree-text"
						@tap="goPrivacyPolicy">《隐私政策》</text>
				</cl-checkbox>
			</view>

			<!-- 登录步骤提示 -->
			<view class="step-tips" v-if="loginStep === 2">
				<text class="step-text" v-if="!userHasPhone">
					登录成功，请授权手机号完成登录
				</text>
				<text class="step-text" v-else> 登录中...</text>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { useCool, useStore, useWx } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { useI18n } from "vue-i18n";
import { useConfStore } from "/@/cool/store/conf";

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
			ui.showToast("微信授权成功，正在自动登录...");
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

		// 添加超时机制，避免弹窗阻塞
		if (user.info?.nickName == "微信用户") {
			console.log("[登录调试] 昵称是微信用户，打开编辑弹窗");
			edit.open();

			// 30秒后自动关闭弹窗并继续
			setTimeout(() => {
				if (edit.visible) {
					console.log("[登录调试] 编辑弹窗超时，自动跳过");
					edit.visible = false;
					nextLogin();
				}
			}, 30000);
		} else {
			console.log("[登录调试] 昵称正常，直接跳转");
			nextLogin();
		}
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
	background: #FAF8F5;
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
	}

	.header-right {
		display: flex;
		align-items: center;
		gap: 16rpx;
	}
}

.login-content {
	position: relative;
	z-index: 2;
	margin: 320rpx 24rpx 0 24rpx;
	background: transparent;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
}

.logo-img {
	width: 180rpx;
	height: 180rpx;
	margin-bottom: 32rpx;
}

.slogan {
	font-size: 30rpx;
	color: #666;
	margin-bottom: 88rpx;
	letter-spacing: 3rpx;
	font-weight: 400;
}

.login-btn {
	width: 600rpx;
	height: 92rpx;
	background: linear-gradient(135deg, #C67C5C 0%, #B5695D 100%);
	color: #fff;
	font-size: 34rpx;
	font-weight: bold;
	border-radius: 20rpx;
	margin-bottom: 24rpx;
	letter-spacing: 2rpx;
	box-shadow: 0 8rpx 24rpx rgba(198, 124, 92, 0.25);
	display: flex;
	align-items: center;
	justify-content: center;
}

.agree-row {
	display: flex;
	align-items: center;
	justify-content: center;
	margin-top: 16rpx;
}

.agree-text {
	font-size: 24rpx;
	color: #888;
	margin-left: 8rpx;
}

.step-tips {
	margin-top: 32rpx;
	padding: 24rpx;
	// background: rgba(221, 133, 96, 0.1);
	// border-radius: 12rpx;
	// border-left: 4rpx solid #C67C5C;
}

.step-text {
	font-size: 26rpx;
	color: #C67C5C;
	line-height: 1.4;
}

.phone-btn {
	background: #C67C5C !important;
}

.auto-processing {
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 24rpx;
}

.processing-text {
	font-size: 26rpx;
	color: #666;
	line-height: 1.4;
}

.skip-btn {
	width: 600rpx;
	height: 92rpx;
	background: #FAF8F5;
	color: #C67C5C;
	font-size: 30rpx;
	font-weight: 500;
	border-radius: 20rpx;
	margin-bottom: 24rpx;
	border: 1rpx solid #E5D5C8;
}

.cancel-btn {
	width: 600rpx;
	height: 92rpx;
	background: #F5F2EE;
	color: #B5695D;
	font-size: 30rpx;
	font-weight: 400;
	border-radius: 20rpx;
	border: 1rpx solid #E5D5C8;
	display: flex;
	align-items: center;
	justify-content: center;
}
</style>
