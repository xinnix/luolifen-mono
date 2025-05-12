<template>
	<view class="login-page">
		<!-- 背景大图 -->
		<image class="bg-img" src="/static/verify-bg.png" mode="widthFix" />


		<!-- 内容区 -->
		<view class="login-content">
			<image class="logo-img" src="/static/logo.png" mode="widthFix" />
			<view class="slogan">开启罗丽芬的美丽之旅</view>
			<button class="login-btn" @click="wxLogin">使用手机号快捷登录</button>
			<view class="agree-row">
				<cl-checkbox v-model="agree" color="#000">
					同意并阅读《用户协议》和《隐私协议》</cl-checkbox>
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

const { service, router, refs, setRefs, storage, upload } = useCool();
const { user } = useStore();
const app = useApp();
const ui = useUi();
const wx = useWx();
const { t } = useI18n();
// 登录中
const loading = ref(false);

// 手机号
const phone = ref(storage.get("phone") || "");

// 登录类型
const type = ref<LoginType>("");

// 登录方式
const mode = ref();

const agree = ref(false);
type LoginType = "mini" | "mp" | "uniPhone" | "";
function goBack() {
	uni.navigateBack();
}

async function wxLogin() {
	if (!agree.value) {
		uni.showToast({ title: '请先同意协议', icon: 'none' });
		return;
	}
	// #ifdef MP-WEIXIN
	loading.value = true;
	// 拿到小程序 appid
	const appId = uni.getAccountInfoSync().miniProgram.appId;

	await wx
		.miniLogin()
		.then(async (res) => {
			await reqLogin("mini", { appId, ...res });
			// nextLogin();
		})
		.catch((err) => {
			ui.showToast(err.message);
		});

	loading.value = false;
	// #endif

}
// 登录跳转
function nextLogin() {
	console.log("nextLogin");
	console.log(type.value);
	router.nextLogin(type.value);
}
async function reqLogin(key: LoginType, data: any) {
	type.value = key;

	service.user.login[key](data)
		.then(async (res) => {
			// 设置token
			user.setToken(res);

			// 获取用户信息
			await user.get();

			// 检测是否需要编辑
			edit.check();
		})
		.catch((err) => {
			ui.showTips(err.message);
			wx.getCode();
		});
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
	margin: 120rpx 24rpx 0 24rpx;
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
	width: 100%;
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
</style>
