<template>
	<view class="change-page">
		<view class="brand">
			<text class="brand__wordmark">LUOLIH-FEN</text>
			<text class="brand__sub">罗丽芬经销商助手</text>
		</view>

		<view class="main-content">
			<view class="user-section">
				<view class="user-name">修改密码</view>
				<view class="user-role">首次登录需先修改初始密码</view>
				<text class="user-desc">{{ tip }}</text>
			</view>
		</view>

		<view class="bottom-section">
			<view class="form">
				<view class="field">
					<text class="field-label">原密码</text>
					<input
						v-model="form.oldPassword"
						class="field-input"
						password
						placeholder="请输入原密码"
						placeholder-class="field-placeholder"
					/>
				</view>
				<view class="field">
					<text class="field-label">新密码</text>
					<input
						v-model="form.newPassword"
						class="field-input"
						password
						placeholder="8-20位，需包含字母和数字"
						placeholder-class="field-placeholder"
					/>
				</view>
				<view class="field">
					<text class="field-label">确认新密码</text>
					<input
						v-model="form.confirmPassword"
						class="field-input"
						password
						placeholder="请再次输入新密码"
						placeholder-class="field-placeholder"
						@confirm="submit"
					/>
				</view>

				<button
					class="login-btn"
					:disabled="saving"
					@tap="submit"
				>
					{{ saving ? "提交中..." : "确认修改" }}
				</button>

				<button class="skip-btn" @tap="logout">退出登录</button>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import { useCool, useStore } from "/@/cool";
import { warmUpMallSession, mallStaffIdentities } from "/@/cool/service/mall";
import {
	changePasswordTip,
	defaultOldPassword,
	needsSelectionAfterLogin,
	normalizeLoginIdentities,
} from "/@/utils/identity";

const { service, router, storage } = useCool();
const { user, account } = useStore();

const saving = ref(false);
const phone = ref("");

const form = reactive({
	oldPassword: "",
	newPassword: "",
	confirmPassword: "",
});

const tip = computed(() => changePasswordTip(phone.value));

function getPending(): any {
	return storage.get("login_pending") || {};
}

onLoad(() => {
	const pending = getPending();
	phone.value = pending.phone || (user.info as any)?.phone || "";
	// 初始密码为手机号后六位，预填便于首次登录直接修改（仍可编辑）
	form.oldPassword = defaultOldPassword(phone.value);
});

function validate(): string {
	const { oldPassword, newPassword, confirmPassword } = form;
	if (!oldPassword) {
		return "请输入原密码";
	}
	if (!newPassword) {
		return "请输入新密码";
	}
	if (newPassword.length < 8 || newPassword.length > 20) {
		return "新密码长度需为8-20位";
	}
	if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
		return "新密码需同时包含字母和数字";
	}
	if (/\s/.test(newPassword)) {
		return "新密码不能包含空格";
	}
	if (newPassword === oldPassword) {
		return "新密码不能与原密码相同";
	}
	if (newPassword !== confirmPassword) {
		return "两次输入的新密码不一致";
	}
	return "";
}

async function submit() {
	if (saving.value) {
		return;
	}
	const err = validate();
	if (err) {
		uni.showToast({ title: err, icon: "none" });
		return;
	}
	saving.value = true;
	try {
		await service.staff.login.changePassword({
			oldPassword: form.oldPassword,
			newPassword: form.newPassword,
		});

		const pending = getPending();
		// 刷新用户信息（单身份 token 已带 identityId；多身份仍为空待选）
		await user.get().catch(() => null);

		let list = await mallStaffIdentities();
		if (list.length === 0) {
			list = normalizeLoginIdentities(pending);
		}

		const currentIdentityId =
			Number((user.info as any)?.identityId) || null;

		if (needsSelectionAfterLogin(list, currentIdentityId)) {
			storage.set("login_pending", {
				...pending,
				identities: list,
			});
			uni.redirectTo({ url: "/pages/user/select-identity" });
			return;
		}

		// 登录完成：落账号快照并回首页
		const loginType = pending.loginType || "account";
		storage.remove("login_pending");
		storage.set("loginType", loginType);
		account.syncCurrent(loginType, pending.username);
		warmUpMallSession();
		uni.reLaunch({ url: router.pages.home });
	} catch (e: any) {
		uni.showToast({ title: e?.message || "修改失败，请重试", icon: "none" });
	} finally {
		saving.value = false;
	}
}

function logout() {
	storage.remove("login_pending");
	user.logout();
}
</script>

<style lang="scss" scoped>
.change-page {
	min-height: 100vh;
	background: linear-gradient(180deg, #f7f2fb 0%, #f6f5f8 42%);
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
}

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
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 60rpx 60rpx 24rpx;
}

.user-section {
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
}

.user-name {
	font-size: 48rpx;
	font-weight: 600;
	color: $lf-ink;
}

.user-role {
	font-size: 28rpx;
	color: $lf-mute;
	margin-top: 12rpx;
}

.user-desc {
	font-size: 24rpx;
	color: $lf-mute;
	margin-top: 16rpx;
}

.bottom-section {
	padding: 0 60rpx;
	padding-bottom: calc(60rpx + env(safe-area-inset-bottom));
}

.form {
	display: flex;
	flex-direction: column;
	gap: 24rpx;
}

.field {
	display: flex;
	flex-direction: column;
	gap: 10rpx;
}

.field-label {
	font-size: 24rpx;
	color: $lf-mute;
}

.field-input {
	height: 88rpx;
	padding: 0 28rpx;
	background-color: #ffffff;
	border-radius: 20rpx;
	font-size: 30rpx;
	color: $lf-ink;
}

.login-btn {
	margin-top: 12rpx;
	height: 92rpx;
	line-height: 92rpx;
	border-radius: 46rpx;
	background-color: #6e47b0;
	color: #fff;
	font-size: 32rpx;
	font-weight: 500;
	border: none;
}

.login-btn::after,
.skip-btn::after {
	border: none;
}

.skip-btn {
	margin-top: 8rpx;
	height: 80rpx;
	line-height: 80rpx;
	background: transparent;
	color: $lf-mute;
	font-size: 26rpx;
}
</style>
