<template>
	<view class="login-page">
		<!-- 背景大图 -->
		<image class="bg-img" :src="conf.mainBg" mode="widthFix" />

		<!-- 内容区 -->
		<view class="login-content">
			<image class="logo-img" src="/static/logo.png" mode="widthFix" />
			<view class="slogan">开启罗丽芬的美丽之旅</view>

			<!-- 第一步：微信登录 -->
			<button v-if="loginStep === 1" class="login-btn" @click="wxLogin" :disabled="loading">
				{{ loading ? "登录中..." : "微信授权登录" }}
			</button>

			<!-- 第二步：获取手机号（如果需要） -->
			<button
				v-if="loginStep === 2 && !userHasPhone"
				class="login-btn phone-btn"
				open-type="getPhoneNumber"
				@getphonenumber="getPhoneNumber"
			>
				授权手机号完成登录
			</button>

			<!-- 第二步：自动处理（如果已有手机号） -->
			<view v-if="loginStep === 2 && userHasPhone" class="auto-processing">
				<text class="processing-text">正在自动登录...</text>
			</view>

			<view class="agree-row" v-if="loginStep === 1">
				<cl-checkbox v-model="agree" color="#000">
					已阅读并同意<text
						class="agree-text"
						@tap="router.push('/pages/user/doc?key=userAgreement')"
						>《用户协议》</text
					>和<text
						class="agree-text"
						@tap="router.push('/pages/user/doc?key=privacyPolicy')"
						>《隐私协议》</text
					>
				</cl-checkbox>
			</view>

			<!-- 登录步骤提示 -->
			<view class="step-tips" v-if="loginStep === 2">
				<text class="step-text" v-if="!userHasPhone">
					微信授权成功，请授权手机号完成登录
				</text>
				<text class="step-text" v-else> 登录中...</text>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { ctx } from "virtual:ctx";
import { computed, reactive, ref } from "vue";
import { onReady } from "@dcloudio/uni-app";
import { useApp, useCool, useStore, useWx } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { config } from "/@/config";
import { cloneDeep, isEmpty } from "lodash-es";
import { useI18n } from "vue-i18n";
import { useConfStore } from "/@/cool/store/conf";

const { service, router, refs, setRefs, storage, upload } = useCool();
const { user } = useStore();
const app = useApp();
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

		// 获取用户信息
		await user.get();

		// 检查用户是否已有手机号
		userHasPhone.value = !!user.info?.phone;

		// 进入第二步
		loginStep.value = 2;

		if (userHasPhone.value) {
			ui.showToast("微信授权成功，正在自动登录...");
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

// 登录跳转
function nextLogin() {
	console.log("nextLogin");
	console.log(type.value);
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

		if (user.info?.nickName == "微信用户") {
			edit.open();
		} else {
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
	background: #f6f7fa;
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
	font-size: 28rpx;
	color: #222;
	margin-bottom: 80rpx;
	letter-spacing: 2rpx;
}

.login-btn {
	width: 600rpx;
	height: 80rpx;
	background: #000;
	color: #fff;
	font-size: 32rpx;
	font-weight: bold;
	border-radius: 16rpx;
	margin-bottom: 48rpx;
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
	// border-left: 4rpx solid #DD8560;
}

.step-text {
	font-size: 26rpx;
	color: #dd8560;
	line-height: 1.4;
}

.phone-btn {
	background: #dd8560 !important;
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
</style>
