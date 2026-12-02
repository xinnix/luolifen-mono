<template>
	<view class="login-page">
		<!-- 主要内容区域 -->
		<view class="main-content">
			<!-- 用户信息 - 占据上半部分 -->
			<view class="user-section">
				<view class="user-name">罗丽芬</view>
				<view class="user-role">经销商助手</view>
			</view>
		</view>

		<!-- 底部操作区域 -->
		<view class="bottom-section">
			<!-- #ifdef APP-PLUS || H5 -->
			<!-- 安卓 App / H5：账号密码登录 -->
			<view class="account-login">
				<view class="field">
					<text class="field-label">账号</text>
					<input
						v-model="accountForm.username"
						class="field-input"
						placeholder="请输入管理员账号"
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
				<button
					class="login-btn account-btn"
					:disabled="accountLoading"
					@click="accountLogin"
				>
					{{ accountLoading ? "登录中..." : "登录" }}
				</button>

				<!-- 协议勾选 -->
				<view class="agreement-section">
					<cl-checkbox v-model="agree" color="#FF4757" size="small">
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
					@tap="activeTab = 'wx'"
				>
					微信登录
				</view>
				<view
					class="tab-item"
					:class="{ active: activeTab === 'account' }"
					@tap="activeTab = 'account'"
				>
					账号登录
				</view>
			</view>

			<!-- 微信登录流程 -->
			<view v-if="activeTab === 'wx'">
				<!-- 第一步：微信登录 -->
				<button v-if="loginStep === 1" class="login-btn" @click="wxLogin" :disabled="loading">
					{{ loading ? "登录中..." : "登录" }}
				</button>

				<!-- 第二步：获取手机号 -->
				<button
					v-if="loginStep === 2"
					class="login-btn phone-btn"
					open-type="getPhoneNumber"
					@getphonenumber="getPhoneNumber"
				>
					绑定手机号
				</button>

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

				<view class="agreement-section">
					<text class="agreement-text">该小程序仅限罗丽芬旗下经销商相关管理人员使用</text>
				</view>

				<!-- 协议勾选 -->
				<view class="agreement-section" v-if="loginStep === 1">
					<cl-checkbox v-model="agree" color="#FF4757" size="small">
						<text class="agreement-text">已阅读并同意 </text>
						<text class="link-text" @click="goToServiceAgreement">《服务协议》</text>
						<text class="link-text" @click="goToPrivacyPolicy">《隐私政策》</text>
					</cl-checkbox>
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

			<!-- 账号密码登录（与 App/H5 表单共用 accountLogin 逻辑） -->
			<view v-else class="account-login">
				<view class="field">
					<text class="field-label">账号</text>
					<input
						v-model="accountForm.username"
						class="field-input"
						placeholder="请输入管理员账号"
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
				<button
					class="login-btn account-btn"
					:disabled="accountLoading"
					@click="accountLogin"
				>
					{{ accountLoading ? "登录中..." : "登录" }}
				</button>

				<!-- 协议勾选 -->
				<view class="agreement-section">
					<cl-checkbox v-model="agree" color="#FF4757" size="small">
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
import { computed, reactive, ref } from "vue";
import { useApp, useCool, useStore, useWx } from "/@/cool";
import { config } from "/@/config";
import { cloneDeep, isEmpty } from "lodash-es";
import { useI18n } from "vue-i18n";
import { warmUpMallSession } from "/@/cool/service/mall";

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

// ===== 安卓 App：账号密码登录 =====
const accountLoading = ref(false);
const accountForm = reactive({
	username: "",
	password: "",
});

// 登录完成统一出口：快照落盘 + 跳转
function finishLogin(loginType: "account" | "mini", username?: string) {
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
		const result = await service.staff.login.account({
			username: accountForm.username,
			password: accountForm.password,
		});
		// 设置token
		user.setToken(result);
		// 获取用户信息（含 dealerId/dealerName/admin）
		await user.get();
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
		const res = await wx.miniLogin();

		// 第一步：发送微信登录请求，获取用户身份信息
		const loginData = {
			appId,
			code: res.code,
			encryptedData: res.encryptedData,
			iv: res.iv,
			signature: res.signature,
		};

		// 调用第一步登录接口
		const result = await service.staff.login.mini(loginData);

		// 设置token
		user.setToken(result);

		// 获取用户信息
		await user.get();

		// 检查用户是否已有手机号
		const userHasPhone = !!user.info?.phone;

		if (userHasPhone) {
			uni.showToast({ title: "微信授权成功，正在自动登录...", icon: "none" });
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
		const message = err.message || "微信登录失败";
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

		// 重新获取用户信息
		await user.get();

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
</script>

<style lang="scss" scoped>
.login-page {
	min-height: 100vh;
	background: linear-gradient(180deg, #ffe8e8 0%, #fff5f5 100%);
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
		color: #ff4757;
		margin-bottom: 24rpx;
		letter-spacing: 4rpx;
		line-height: 1.2;
	}

	.user-role {
		font-size: 36rpx;
		color: #ff4757;
		font-weight: 500;
		letter-spacing: 2rpx;
		line-height: 1.2;
	}
}

.bottom-section {
	padding: 40rpx 60rpx 0;
	background: transparent;
}

// 微信小程序：登录方式双 Tab
.login-tabs {	display: flex;
	margin-bottom: 40rpx;
	background: #fff;
	border-radius: 48rpx;
	padding: 8rpx;
	box-shadow: 0 4rpx 16rpx rgba(255, 71, 87, 0.08);

	.tab-item {
		flex: 1;
		height: 72rpx;
		line-height: 72rpx;
		text-align: center;
		font-size: 30rpx;
		color: #999;
		border-radius: 40rpx;
		transition: all 0.2s ease;

		&.active {
			background: linear-gradient(135deg, #ff4757 0%, #ff3742 100%);
			color: #fff;
			font-weight: bold;
		}
	}
}

.login-btn {
	width: 100%;
	height: 96rpx;
	background: linear-gradient(135deg, #ff4757 0%, #ff3742 100%);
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

	&.phone-btn {
		background: linear-gradient(135deg, #10b981 0%, #059669 100%);
		box-shadow: 0 8rpx 24rpx rgba(16, 185, 129, 0.25);

		&:active {
			box-shadow: 0 4rpx 12rpx rgba(16, 185, 129, 0.3);
		}
	}

	&.admin-btn {
		background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
		box-shadow: 0 8rpx 24rpx rgba(59, 130, 246, 0.25);

		&:active {
			box-shadow: 0 4rpx 12rpx rgba(59, 130, 246, 0.3);
		}
	}
}

.skip-btn {
	width: 100%;
	height: 80rpx;
	background: transparent;
	color: #ff4757;
	font-size: 32rpx;
	font-weight: 500;
	border: 2rpx solid #ff4757;
	border-radius: 40rpx;
	margin-bottom: 40rpx;
	transition: all 0.2s ease;

	&:active {
		background: rgba(255, 71, 87, 0.1);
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
		color: #ff4757;
		line-height: 1.4;
	}
}

.step-tips {
	margin-top: 32rpx;
	padding: 24rpx;
	background: rgba(255, 71, 87, 0.1);
	border-radius: 12rpx;
	border-left: 4rpx solid #ff4757;
	margin-bottom: 40rpx;
}

.step-text {
	font-size: 26rpx;
	color: #ff4757;
	line-height: 1.4;
}

// 第三步：可关联的管理员账号列表
.admin-bind-section {
	margin-bottom: 40rpx;

	.admin-bind-empty {
		padding: 32rpx;
		background: #fff;
		border-radius: 16rpx;

		.empty-text {
			font-size: 26rpx;
			color: #999;
		}
	}

	.admin-item {
		display: flex;
		align-items: center;
		padding: 24rpx;
		background: #fff;
		border-radius: 16rpx;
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
				font-size: 28rpx;
				color: #333;
				font-weight: 500;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}

			.admin-name {
				font-size: 24rpx;
				color: #999;
				margin-top: 4rpx;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
		}

		.admin-bind-text {
			flex-shrink: 0;
			margin-left: 12rpx;
			padding: 8rpx 28rpx;
			font-size: 24rpx;
			color: #fff;
			background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
			border-radius: 999rpx;
		}
	}
}

.error-tips {
	margin-top: 32rpx;
	padding: 24rpx;
	background: rgba(255, 71, 87, 0.1);
	border-radius: 12rpx;
	border-left: 4rpx solid #ff4757;
	margin-bottom: 40rpx;
}

.error-text {
	font-size: 26rpx;
	color: #ff4757;
	line-height: 1.4;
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
		background: #fff;
		border: 2rpx solid #ffe0e3;
		border-radius: 48rpx;
		padding: 0 32rpx;
		height: 96rpx;
		margin-bottom: 24rpx;
		box-shadow: 0 4rpx 16rpx rgba(255, 71, 87, 0.08);

		.field-label {
			width: 120rpx;
			font-size: 28rpx;
			color: #ff4757;
			font-weight: 600;
			flex-shrink: 0;
		}

		.field-input {
			flex: 1;
			height: 100%;
			font-size: 30rpx;
			color: #333;
		}

		.field-placeholder {
			color: #c0c0c0;
			font-size: 28rpx;
		}
	}

	.account-btn {
		margin-top: 16rpx;
	}
}

// 信息完善弹窗样式
.edit-form {
	padding: 32rpx;

	.form-item {
		margin-bottom: 32rpx;

		.form-label {
			display: block;
			font-size: 28rpx;
			color: #333;
			margin-bottom: 16rpx;
			font-weight: 500;
		}

		.avatar-btn {
			width: 120rpx;
			height: 120rpx;
			border-radius: 60rpx;
			border: 2rpx dashed #ddd;
			display: flex;
			align-items: center;
			justify-content: center;
			background: #f5f5f5;
			font-size: 24rpx;
			color: #999;

			image {
				width: 100%;
				height: 100%;
				border-radius: 60rpx;
			}
		}

		input {
			width: 100%;
			height: 80rpx;
			padding: 0 24rpx;
			border: 1rpx solid #ddd;
			border-radius: 12rpx;
			font-size: 28rpx;
			background: #fff;
		}
	}

	.save-btn {
		width: 100%;
		height: 80rpx;
		background: #ff4757;
		color: #fff;
		font-size: 32rpx;
		font-weight: bold;
		border-radius: 12rpx;
		border: none;
	}
}
</style>
