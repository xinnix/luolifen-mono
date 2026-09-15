<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<view class="setup-page">
		<!-- 背景大图 -->
		<image v-if="conf?.mainBg" class="bg-img" :src="conf.mainBg" mode="widthFix" />

		<!-- 内容区 -->
		<view class="setup-content">
			<image class="logo-img" src="/static/logo-full.png" mode="widthFix" />
			<view class="page-title">完善个人资料</view>
			<view class="page-subtitle">授权昵称和头像，开启罗丽芬的美丽之旅</view>

			<!-- 头像：微信头像昵称填写能力，必须选择后才能继续 -->
			<button class="avatar-btn" open-type="chooseAvatar" @chooseavatar="onChooseAvatar">
				<image v-if="form.avatarUrl" class="avatar-img" :src="form.avatarUrl" mode="aspectFill" />
				<view v-else class="avatar-placeholder">
					<uni-icons type="camera-filled" size="30" :color="THEME.text3" />
				</view>
			</button>
			<text class="avatar-tip">{{ form.avatarUrl ? "点击更换头像" : "请选择头像" }}</text>

			<!-- 昵称 -->
			<view class="nick-card">
				<text class="nick-label">昵称</text>
				<input class="nick-input" v-model="form.nickName" type="nickname" placeholder="请输入昵称"
					placeholder-class="nick-placeholder" @input="onNicknameInput" @confirm="onNicknameConfirm" />
			</view>

			<!-- 完成按钮：头像和昵称都授权后才能继续登录 -->
			<button class="done-btn" :loading="saving" @click="save">完成</button>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { useThemeStore } from "/@/cool/store/theme";
import { reactive, ref } from "vue";
import { useCool, useStore } from "/@/cool";
import { useConfStore } from "/@/cool/store/conf";
import { THEME } from "/@/styles/theme";
import { onLoad, onShow } from "@dcloudio/uni-app";

const themeStore = useThemeStore();

const { router, upload } = useCool();
const { user } = useStore();

const { conf } = useConfStore();

// 保存中
const saving = ref(false);

const form = reactive({
	avatarUrl: "",
	nickName: "",
});

// 资料是否齐全（与 login.vue edit.check 的判断保持一致）
function isProfileComplete() {
	const info: any = user.info || {};
	return !!info.nickName && !!(info.avatarUrl || info.avatar);
}

// 防呆：资料已齐全的直接继续登录流程（不重复授权）
onLoad(() => {
	if (isProfileComplete()) {
		finish();
		return;
	}
	// 预填已有资料
	form.nickName = user.info?.nickName || "";
	form.avatarUrl = (user.info as any)?.avatarUrl || (user.info as any)?.avatar || "";
});

// 防呆：无 token（未登录）时踢回登录页
onShow(() => {
	if (!user.token && !router.isCurrentPage(router.pages.login)) {
		router.push({ path: router.pages.login, mode: "reLaunch" });
	}
});

// 统一取错误文案：upload 的 reject 传的是字符串，其余多为 Error
function errMsg(err: any, fallback: string) {
	return (typeof err === "string" ? err : err?.message) || fallback;
}

// 选择头像后立即上传换取 url
async function onChooseAvatar(e: any) {
	const { avatarUrl } = e.detail;
	if (!avatarUrl) return;

	try {
		// mask 阻断重复点击，避免多次上传竞态后旧图覆盖新图
		uni.showLoading({ title: "上传中...", mask: true });
		const url = await upload({ path: avatarUrl });
		form.avatarUrl = url;
		uni.hideLoading();
	} catch (err: any) {
		uni.hideLoading();
		uni.showToast({ title: errMsg(err, "头像上传失败，请重试"), icon: "none" });
	}
}

// type="nickname" 键盘快捷填入时 v-model 可能不同步，用 detail.value 兜底
function onNicknameInput(e: any) {
	form.nickName = e.detail.value;
}

function onNicknameConfirm(e: any) {
	form.nickName = e.detail.value;
}

// 保存资料并继续登录流程
async function save() {
	if (!form.avatarUrl) {
		uni.showToast({ title: "请选择头像", icon: "none" });
		return;
	}

	if (!form.nickName) {
		uni.showToast({ title: "请填写昵称", icon: "none" });
		return;
	}

	saving.value = true;

	try {
		await user.update({
			avatarUrl: form.avatarUrl,
			nickName: form.nickName,
		});
		uni.showToast({ title: "资料保存成功", icon: "none" });
		finish();
	} catch (err: any) {
		uni.showToast({ title: errMsg(err, "保存失败，请重试"), icon: "none" });
	} finally {
		saving.value = false;
	}
}

// 完成授权，继续登录流程
function finish() {
	router.nextLogin("mini");
}
</script>

<style lang="scss" scoped>
.setup-page {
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

.setup-content {
	position: relative;
	z-index: 2;
	margin: 280rpx $app-space-md 0 $app-space-md;
	display: flex;
	flex-direction: column;
	align-items: center;
}

.logo-img {
	width: 160rpx;
	height: 160rpx;
	margin-bottom: $app-space-lg;
}

.page-title {
	font-size: $app-font-title-lg;
	color: $app-text-1;
	font-weight: bold;
	margin-bottom: $app-space-sm;
}

.page-subtitle {
	font-size: $app-font-body;
	color: $app-text-3;
	margin-bottom: 64rpx;
}

// 头像选择：微信 chooseAvatar 按钮，圆形头像位
.avatar-btn {
	position: relative;
	padding: 0 !important;
	margin: 0;
	background: transparent !important;
	border: none !important;
	border-radius: 50% !important;
	overflow: hidden;
	width: 176rpx;
	height: 176rpx;
	margin-bottom: $app-space-sm;

	&::after {
		border: none !important;
	}

	.avatar-img {
		width: 176rpx !important;
		height: 176rpx !important;
		border-radius: 50% !important;
		display: block;
	}

	.avatar-placeholder {
		width: 176rpx;
		height: 176rpx;
		border-radius: 50%;
		background: $app-bg-fill;
		border: 1rpx dashed $app-text-4;
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
	}
}

.avatar-tip {
	font-size: $app-font-caption;
	color: $app-text-3;
	margin-bottom: $app-space-xl;
}

// 昵称输入卡片
.nick-card {
	width: 600rpx;
	display: flex;
	align-items: center;
	background: $app-bg-card;
	border-radius: $app-radius-md;
	padding: $app-space-md $app-space-lg;
	margin-bottom: 64rpx;
	box-shadow: $app-shadow-sm;

	.nick-label {
		width: 96rpx;
		font-size: $app-font-body-lg;
		color: $app-text-2;
	}

	.nick-input {
		flex: 1;
		font-size: $app-font-body-lg;
		color: $app-text-1;
	}

	.nick-placeholder {
		color: $app-text-3;
	}
}

// 主行动按钮：与登录页 CTA 同规格（胶囊 + 品牌渐变 + 主投影）
.done-btn {
	width: 600rpx;
	height: $app-btn-height;
	background: $app-gradient-primary;
	color: $app-text-inverse;
	font-size: $app-font-body-lg;
	font-weight: bold;
	border-radius: $app-radius-pill;
	letter-spacing: 2rpx;
	box-shadow: $app-shadow-primary;
	display: flex;
	align-items: center;
	justify-content: center;
}

button {
	margin: 0;
}
</style>
