<template>
	<view class="login-page">
		<!-- 主要内容区域 -->
		<view class="main-content">
			<!-- 用户信息 - 占据上半部分 -->
			<view class="user-section">
				<view class="user-name">罗丽芬</view>
				<view class="user-role">销售助手</view>
			</view>
		</view>

		<!-- 底部操作区域 -->
		<view class="bottom-section">
			<!-- 登录按钮 -->
			<button class="login-btn" @click="wxLogin" :loading="loading">
				登录
			</button>

			<!-- 协议勾选 -->
			<view class="agreement-section">
				<cl-checkbox v-model="agree" color="#FF4757" size="small">
					<text class="agreement-text">已阅读并同意 </text>
					<text class="link-text">《服务协议》《隐私政策》</text>
				</cl-checkbox>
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

	if (!key) return;

	(service.staff.login as any)[key](data)
		.then(async (res: any) => {
			// 设置token
			user.setToken(res);

			// 获取用户信息
			await user.get();

			// 检测是否需要编辑
			edit.check();
		})
		.catch((err: any) => {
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
	background: linear-gradient(180deg, #FFE8E8 0%, #FFF5F5 100%);
	display: flex;
	flex-direction: column;
	position: relative;
	padding: 0;
}

.main-content {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 0 60rpx;
	min-height: 50vh; // 占据大部分屏幕空间
}

.user-section {
	text-align: center;

	.user-name {
		font-size: 64rpx;
		font-weight: bold;
		color: #FF4757;
		margin-bottom: 24rpx;
		letter-spacing: 4rpx;
		line-height: 1.2;
	}

	.user-role {
		font-size: 36rpx;
		color: #FF4757;
		font-weight: 500;
		letter-spacing: 2rpx;
		line-height: 1.2;
	}
}

.bottom-section {
	padding: 40rpx 60rpx 0;
	background: transparent;
}

.login-btn {
	width: 100%;
	height: 96rpx;
	background: linear-gradient(135deg, #FF4757 0%, #FF3742 100%);
	color: #fff;
	font-size: 36rpx;
	font-weight: bold;
	border-radius: 48rpx;
	border: none;
	box-shadow: 0 8rpx 24rpx rgba(255, 71, 87, 0.25);
	margin-bottom: 40rpx;
	transition: all 0.2s ease;

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 4rpx 12rpx rgba(255, 71, 87, 0.3);
	}

	&[loading] {
		opacity: 0.8;
	}
}

.agreement-section {
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 60rpx;

	.agreement-text {
		font-size: 26rpx;
		color: #999;
		line-height: 1.4;
	}

	.link-text {
		font-size: 26rpx;
		color: #FF4757;
		line-height: 1.4;
	}
}

.home-indicator {
	width: 280rpx;
	height: 8rpx;
	background: #333;
	border-radius: 4rpx;
	margin: 0 auto 40rpx;
}
</style>
