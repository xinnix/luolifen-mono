<template>
	<cl-page>
		<experience-bar />
		<view class="page-home">


			<view class="desc">{{ t("美导积分商城") }}</view>
			<!-- 用户信息卡片 -->
			<view class="user-card">
				<view class="user-info">
					<!-- 头像优先管理员头像，回退微信头像，均无则显示占位图标 -->
					<image v-if="userAvatar" class="user-avatar" :src="userAvatar" mode="aspectFill" />
					<view v-else class="user-avatar user-avatar-placeholder">
						<uni-icons type="person-filled" size="40" color="#2563EB"></uni-icons>
					</view>
					<view class="user-detail">
						<view class="user-name">{{ userName }}</view>
						<!-- 关联管理员后显示真实角色与门店类型 -->
						<view class="user-tags" v-if="user.info?.admin">
							<text class="user-tag role">{{ roleName }}</text>
							<text class="user-tag store">{{ storeType }}</text>
						</view>
						<view class="user-points">手机号: {{ user.info?.phone || '未绑定' }}</view>
						<view class="user-points">所属: {{ dealerName }}</view>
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
import ExperienceBar from "/@/components/experience-bar.vue";
import { useCool } from "/@/cool";
import { onLoad } from "@dcloudio/uni-app";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import Tabbar from "./components/tabbar.vue";
import { useUserStore } from "/@/cool/store/user";
import { mapRoleLabel } from "/@/utils/staff-roles";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// 真实用户数据：person 接口返回 staff 基础信息 + 关联管理员(admin) + dealerName
// 姓名优先取管理员真实姓名，未关联时回退微信昵称
const userName = computed(
	() => user.info?.admin?.name || user.info?.nickname || "未登录",
);

// 头像优先管理员头像，回退微信头像（为空时模板显示占位图标，不指向不存在的默认图）
const userAvatar = computed(
	() => user.info?.admin?.headImg || user.info?.avatar || "",
);

// 角色（店长/美容师等）；机器键（store_manager 等）译中文，未知键原样
const roleName = computed(() => mapRoleLabel(user.info?.admin?.roleName) || "未关联");

// 所属经销商/门店名称
const dealerName = computed(() => user.info?.dealerName || "未关联经销商");

// 门店类型：isStore 为 1 是门店，否则是经销商
const storeType = computed(() =>
	user.info?.admin?.dealer?.isStore === 1 ? "门店" : "经销商",
);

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

	.user-card {
		background: #ffffff;
		border-radius: 24rpx;
		padding: 32rpx;
		margin: 0 24rpx 24rpx 24rpx;
		box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);

		.user-info {
			display: flex;
			align-items: flex-start;

			.user-avatar {
				width: 100rpx;
				height: 100rpx;
				border-radius: 50%;
				flex-shrink: 0;
			}

			.user-avatar-placeholder {
				background: #eff6ff;
				display: flex;
				align-items: center;
				justify-content: center;
			}
		}

		.user-detail {
			flex: 1;
			min-width: 0;
			margin-left: 24rpx;

			.user-name {
				font-size: 32rpx;
				font-weight: bold;
				color: #1f2937;
				margin-bottom: 8rpx;
			}

			.user-tags {
				display: flex;
				align-items: center;
				gap: 12rpx;
				margin-bottom: 8rpx;

				.user-tag {
					padding: 4rpx 16rpx;
					border-radius: 999rpx;
					font-size: 22rpx;

					&.role {
						background: #eff6ff;
						color: #2563eb;
					}

					&.store {
						background: #ecfdf5;
						color: #059669;
					}
				}
			}

			.user-points {
				font-size: 24rpx;
				color: #6b7280;
				line-height: 1.6;
			}
		}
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
