<template>
	<view class="identity-page">
		<view class="brand">
			<text class="brand__wordmark">LUOLIH-FEN</text>
			<text class="brand__sub">罗丽芬经销商助手</text>
		</view>

		<view class="main-content">
			<view class="user-section">
				<view class="user-name">选择身份</view>
				<view class="user-role">当前账号有多个可用身份</view>
				<text class="user-desc">请选择本次登录使用的身份</text>
			</view>
		</view>

		<view class="bottom-section">
			<button class="login-btn" :disabled="switching" @tap="openPicker">
				{{ switching ? "切换中..." : "选择身份" }}
			</button>
			<button class="skip-btn" :disabled="switching" @tap="logout">
				退出登录
			</button>
		</view>

		<!-- 复用切换身份弹层的身份列表交互，标题「选择身份」 -->
		<account-switch
			v-model="visible"
			mode="select"
			:identities="identities"
			@select="onSelect"
		/>
	</view>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import { useCool, useStore } from "/@/cool";
import AccountSwitch from "/@/components/account-switch.vue";
import { mallStaffIdentities, warmUpMallSession } from "/@/cool/service/mall";
import {
	normalizeLoginIdentities,
	ticketTargetForIdentity,
	type StaffIdentityItem,
} from "/@/utils/identity";

const { router, storage } = useCool();
const { user, account } = useStore();

const visible = ref(false);
const switching = ref(false);
const identities = ref<StaffIdentityItem[]>([]);
const pending = ref<any>({});

function openPicker() {
	if (identities.value.length > 0) {
		visible.value = true;
	}
}

onLoad(async () => {
	pending.value = storage.get("login_pending") || {};
	const saved = normalizeLoginIdentities(pending.value);
	identities.value = saved;
	// 打开弹层展示身份列表；如暂存为空（如直接进入本页）则拉服务端列表
	if (identities.value.length === 0) {
		identities.value = await mallStaffIdentities();
	}
	if (identities.value.length <= 1) {
		await finishSingle();
		return;
	}
	visible.value = true;
});

// 单身份/无身份（异常兜底）：直接进入首页
async function finishSingle() {
	const p = pending.value || {};
	await user.get().catch(() => null);
	storage.remove("login_pending");
	if (p.loginType) {
		storage.set("loginType", p.loginType);
		account.syncCurrent(p.loginType, p.username);
	}
	uni.reLaunch({ url: router.pages.home });
}

// 直接完成登录（legacy 多员工行选中当前员工行 / 单身份兜底）：不换票
async function finishDirect() {
	const p = pending.value || {};
	await user.get().catch(() => null);
	const loginType = p.loginType || "mini";
	storage.remove("login_pending");
	storage.set("loginType", loginType);
	account.syncCurrent(loginType, p.username);
	warmUpMallSession();
	uni.reLaunch({ url: router.pages.home });
}

async function onSelect(item: StaffIdentityItem) {
	if (switching.value) {
		return;
	}
	// legacy 多员工行：选中的就是当前登录员工行（无业务身份，签票不会换会话）
	if (Number(item.identityId) <= 0 || !item.identityId) {
		const currentStaffId = Number(user.info?.id || pending.value?.staffId);
		if (currentStaffId && Number(item.staffId) === currentStaffId) {
			switching.value = true;
			uni.showLoading({ title: "切换中...", mask: true });
			try {
				await finishDirect();
			} finally {
				uni.hideLoading();
				switching.value = false;
			}
			return;
		}
	}
	switching.value = true;
	uni.showLoading({ title: "切换中...", mask: true });
	try {
		const target = ticketTargetForIdentity(item);
		const ok = await account.switchIdentity(target, undefined, {
			force: true,
			loginType: pending.value?.loginType || "mini",
			username: pending.value?.username,
		});
		if (ok) {
			storage.remove("login_pending");
		} else if (identities.value.length <= 1) {
			await finishSingle();
		}
	} finally {
		uni.hideLoading();
		switching.value = false;
	}
}

function logout() {
	storage.remove("login_pending");
	user.logout();
}
</script>

<style lang="scss" scoped>
.identity-page {
	min-height: 100vh;
	background: linear-gradient(180deg, #f7f2fb 0%, #f6f5f8 42%);
	display: flex;
	flex-direction: column;
	justify-content: space-between;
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
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 0 60rpx;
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
	display: flex;
	flex-direction: column;
	gap: 12rpx;
}

.login-btn {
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
	height: 80rpx;
	line-height: 80rpx;
	background: transparent;
	color: $lf-mute;
	font-size: 26rpx;
}
</style>
