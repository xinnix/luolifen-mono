<template>
	<cl-page>
		<view class="page-home">


			<view class="desc">{{ t("美导积分商城") }}</view>
			<!-- 用户信息卡片 -->
			<view class="user-card">
				<view class="user-info">
					<image class="user-avatar" :src="user.info?.avatar || '/static/default-avatar.png'"
						mode="aspectFill" />
					<view class="user-detail">
						<view class="user-name">{{ user.info?.nickname || '美导用户' }}</view>
						<view class="user-points">手机号: {{ user.info?.phone || '未绑定' }}</view>
						<view class="user-points">经销商: {{ user.info?.dealerId || '未绑定' }}</view>
					</view>
				</view>

				<!-- 授权手机按钮 -->
				<button class="get-phone-btn" open-type="getPhoneNumber" @getphonenumber="getPhoneNumber">
					授权手机号
				</button>
			</view>
			<!-- 关联管理员账户按钮 -->
			<button class="get-phone-btn" @click="bindAdmin">
				关联管理员账户
			</button>




		</view>

		<tabbar />


	</cl-page>
</template>

<script lang="ts" setup>
import { useApp, useCool, module, useStore } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { onLoad, onReady } from "@dcloudio/uni-app";
import { reactive, ref } from "vue";
import { isEmpty } from "lodash-es";
import { setLocale } from "/@/locale";
import Tabbar from "./components/tabbar.vue";
import { useI18n } from "vue-i18n";
import { useUserStore } from "/@/cool/store/user";

const { router, service } = useCool();
const ui = useUi();
const app = useApp();
const { dict } = useStore();
const { t } = useI18n();
const user = useUserStore();

function getPhoneNumber(e: any) {
	console.log(e);
	service.staff.info.bindPhone({
		code: e.detail.code,
		encryptedData: e.detail.encryptedData,
		iv: e.detail.iv
	}).then(res => {
		console.log(res);
	});
}

function bindAdmin() {
	uni.showLoading({ title: "关联中..." });
	service.staff.info.bindAdmin({}).then(res => {
		// 重新签发 token，使 token 携带最新的 adminId，避免旧 token 里 adminId 为空导致后续出库报"出库方不存在"
		return user.refreshToken().catch(() => {}).then(() => user.get());
	}).then(res => {
		uni.hideLoading();
		uni.showToast({ title: "关联管理员账户成功", icon: "none" });
		console.log(res);
	}).catch(err => {
		uni.hideLoading();
		uni.showToast({ title: err?.message || "关联管理员账户失败", icon: "none" });
	});
}

onLoad(async () => {
	// get 失败时内部已 logout 并跳转登录页，这里吞掉避免未处理异常
	await user.get().catch(() => {});
	if (user.info?.adminId) {
		service.base.user.getAdminInfo({
			adminId: user.info.adminId
		}).then(res => {
			console.log(res);
		});
	}
});


</script>

<style lang="scss" scoped>
.page-home {
	.logo {
		padding: 80rpx 0 32rpx 0;
		display: flex;
		align-items: center;
		justify-content: center;
		user-select: none;

		.icon {
			border-radius: 16rpx;
			padding: 10rpx;
			margin-right: 20rpx;
			background-color: #2c3142;

			image {
				display: block;
				height: 66rpx;
				width: 66rpx;
			}
		}

		text {
			font-size: 60rpx;
			font-weight: bold;
			letter-spacing: 3rpx;
		}
	}

	.desc {
		font-size: 28rpx;
		text-align: center;
		margin-bottom: 50rpx;
		letter-spacing: 2rpx;
		height: 80rpx;
		padding: 0 50rpx;
	}

	.container {
		border-radius: 32rpx 32rpx 0 0;
		background-color: #fff;
	}

	.group {
		padding: 30rpx;

		.label {
			display: block;
			margin-left: 10rpx;
			font-size: 26rpx;
			color: #999;
			height: 50rpx;
		}

		.list {
			.item {
				display: flex;
				align-items: center;
				height: 80rpx;
				padding: 0 30rpx;
				margin-bottom: 25rpx;
				background-color: #fff;
				border-radius: 20rpx;
				border: 1rpx solid #ddd;

				.name {
					flex: 1;
					font-size: 28rpx;
					font-weight: bold;
				}
			}
		}
	}
}
</style>
