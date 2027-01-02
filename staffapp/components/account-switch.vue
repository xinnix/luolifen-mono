<template>
	<cl-popup
		v-model="visible"
		direction="bottom"
		:padding="0"
		border-radius="24rpx"
	>
		<view class="account-switch">
			<!-- 体验模式：角色切换面板，不走真实账号切换/登录逻辑 -->
			<template v-if="expActive">
				<view class="header">
					<text class="title">切换角色</text>
					<text class="tip">体验模式 · 演示数据，切换后重置本地演示进度</text>
				</view>
				<scroll-view class="list" scroll-y>
					<view
						v-for="p in expRoles"
						:key="p.key"
						class="item"
						@tap="pickExpRole(p.key)"
					>
						<view
							class="exp-ava"
							:style="{ background: p.bg, color: p.fg }"
						>
							{{ p.avatarText }}
						</view>
						<view class="info">
							<view class="name-row">
								<text class="name">{{ p.roleLabel }}·{{ p.name }}</text>
								<text v-if="expRole === p.key" class="badge current">当前</text>
							</view>
							<text class="dealer">{{ p.store }}</text>
							<text class="meta">{{ p.desc }}</text>
						</view>
						<view class="check-icon" v-if="expRole === p.key">
							<cl-icon name="check" :size="36" color="#10B981" />
						</view>
					</view>
				</scroll-view>
				<view class="footer">
					<button class="add-btn" @tap="exitExp">退出体验</button>
				</view>
			</template>
			<template v-else>
			<!-- 选择身份视图（登录时多身份选择，复用身份卡片交互） -->
			<template v-if="mode === 'select'">
				<view class="header">
					<text class="title">选择身份</text>
					<text class="tip">当前账号有多个可用身份，请选择本次登录使用的身份</text>
				</view>

				<scroll-view class="list" scroll-y>
					<view
						class="item"
						v-for="item in identities"
						:key="identityKey(item)"
						@tap="onSelectIdentity(item)"
					>
						<view class="exp-ava identity-ava">
							{{ (item.name || "员").slice(0, 1) }}
						</view>
						<view class="info">
							<view class="name-row">
								<text class="name">{{ identityLabel(item) }}</text>
								<text v-if="item.isCurrent" class="badge current">当前</text>
							</view>
							<text class="dealer">{{ item.orgName || "未关联组织" }}</text>
							<text class="meta" v-if="item.name">{{ item.name }}</text>
						</view>
						<cl-icon name="chev" :size="28" color="#C4C4CC" />
					</view>

					<cl-empty v-if="identities.length === 0" text="暂无可用身份" />
				</scroll-view>
			</template>

			<!-- 列表视图 -->
			<template v-else-if="view === 'list'">
				<view class="header">
					<text class="title">切换身份</text>
					<text class="tip">长按可移除已记忆的账号</text>
				</view>

				<scroll-view class="list" scroll-y>
					<view
						class="item"
						v-for="slot in account.list"
						:key="slot.staffId"
						@tap="onPick(slot)"
						@longpress="onRemove(slot)"
					>
						<view class="item-avatar">
							<cl-avatar :src="slot.avatar" :size="80" />
						</view>

						<view class="info">
							<view class="name-row">
								<text class="name">{{ slot.nickname }}</text>
								<text v-if="slot.isCurrent" class="badge current">当前</text>
								<text v-else-if="slot.isExpired" class="badge expired">已过期</text>
							</view>
							<text class="dealer">{{ slot.dealerName || "未关联门店" }}</text>
							<text class="meta">
								{{ slot.loginType === "mini" ? "微信登录" : slot.username }}
								<template v-if="slot.roleName"> · {{ mapRoleLabel(slot.roleName) }}</template>
							</text>
						</view>

						<view class="check-icon" v-if="slot.isCurrent">
							<cl-icon name="check" :size="36" color="#10B981" />
						</view>
					</view>

					<cl-empty v-if="account.list.length === 0" text="暂无已记忆的账号" />

					<!-- 我的其它身份：服务端枚举的同人名下员工账号，接口空/失败整块静默不显示 -->
					<view v-if="otherIdentities.length > 0" class="other-section">
						<view class="other-title">
							<text class="other-title__text">我的其它身份</text>
							<text class="other-title__tip">同人名下可免密切换</text>
						</view>
						<view
							class="item"
							v-for="item in otherIdentities"
							:key="identityKey(item)"
							@tap="onPickIdentity(item)"
						>
							<view class="exp-ava identity-ava">{{ (item.name || "员").slice(0, 1) }}</view>
							<view class="info">
								<view class="name-row">
									<text class="name">{{ identityLabel(item) }} · {{ item.name }}</text>
								</view>
								<text class="dealer">{{ item.orgName || "未关联组织" }}</text>
							</view>
							<cl-icon name="chev" :size="28" color="#C4C4CC" />
						</view>
					</view>
				</scroll-view>

				<view class="footer">
					<button class="add-btn" @tap="openAdd">+ 添加账号</button>
				</view>
			</template>

			<!-- 添加账号视图：在当前页面输入账号密码，成功后加入列表（不影响当前登录） -->
			<template v-else>
				<view class="header">
					<text class="back" @tap="view = 'list'">‹ 返回</text>
					<text class="title">添加账号</text>
					<text class="tip">输入门店账号密码，登录后加入列表</text>
				</view>

				<view class="add-form">
					<view class="field">
						<text class="field-label">账号</text>
						<input
							v-model="addForm.username"
							class="field-input"
							placeholder="请输入管理员账号"
							placeholder-class="field-placeholder"
						/>
					</view>
					<view class="field">
						<text class="field-label">密码</text>
						<input
							v-model="addForm.password"
							class="field-input"
							password
							placeholder="请输入密码"
							placeholder-class="field-placeholder"
							@confirm="submitAdd"
						/>
					</view>
					<button class="add-btn submit" :disabled="addLoading" @tap="submitAdd">
						{{ addLoading ? "登录中..." : "登录并添加" }}
					</button>
				</view>
			</template>
			</template>
		</view>
	</cl-popup>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, watch, type PropType } from "vue";
import { useCool, useStore } from "/@/cool";
import { mapRoleLabel } from "/@/utils/staff-roles";
import type { AccountSlot } from "/@/cool/store/account";
import {
	mallStaffIdentities,
	type MallStaffIdentityItem,
} from "/@/cool/service/mall";
import { identityKey, identityLabel } from "/@/utils/identity";
import {
	EXPERIENCE_PERSONAS,
	EXPERIENCE_ROLE_ORDER,
	EXPERIENCE_ROLES_URL,
	experience,
	exitExperience,
	startExperience,
	type ExperienceRoleKey,
} from "/@/mock/experience/state";

const props = defineProps({
	modelValue: Boolean,
	// switch=切换身份弹层（默认）；select=登录时选择身份视图
	mode: {
		type: String as PropType<"switch" | "select">,
		default: "switch",
	},
	// select 模式下展示的身份列表
	identities: {
		type: Array as PropType<MallStaffIdentityItem[]>,
		default: () => [],
	},
});

const emit = defineEmits(["update:modelValue", "select"]);

const { account, user } = useStore();
const { service } = useCool();

const visible = computed({
	get: () => props.modelValue,
	set: (value: boolean) => emit("update:modelValue", value),
});

// 弹层内部视图：列表 / 添加账号
const view = ref<"list" | "add">("list");

// 体验模式面板
const expActive = computed(() => experience.active);
const expRole = computed(() => experience.role);
const expRoles = computed(() =>
	EXPERIENCE_ROLE_ORDER.map((k) => EXPERIENCE_PERSONAS[k])
);

function pickExpRole(key: ExperienceRoleKey) {
	startExperience(key);
	visible.value = false;
	uni.reLaunch({ url: "/pages/index/today" });
}

function exitExp() {
	exitExperience();
	visible.value = false;
	uni.reLaunch({ url: EXPERIENCE_ROLES_URL });
}

// 「我的其它身份」列表（服务端按同人关系返回）
const otherIdentities = ref<MallStaffIdentityItem[]>([]);
const identitySwitching = ref(false);

// 拉取可切换的其它身份：过滤当前身份与已在本地槽位中的账号，失败静默清空
async function loadOtherIdentities() {
	try {
		const list = await mallStaffIdentities();
		const currentId = Number(user.info?.id);
		const currentIdentityId = Number((user.info as any)?.identityId) || null;
		const slotIds = new Set(account.list.map((s) => Number(s.staffId)));
		otherIdentities.value = list.filter((item) => {
			if (item.isCurrent) {
				return false;
			}
			// 统一身份：按 identityId 判当前身份（同一 staff 行可能有多个身份）
			if (Number(item.identityId) > 0) {
				return !(currentIdentityId && Number(item.identityId) === currentIdentityId);
			}
			return (
				Number(item.staffId) !== currentId &&
				!slotIds.has(Number(item.staffId))
			);
		});
	} catch (e) {
		otherIdentities.value = [];
	}
}

// 添加账号表单
const addForm = reactive({
	username: "",
	password: "",
});
const addLoading = ref(false);

// 清空添加账号表单（账号、密码）
function resetAddForm() {
	addForm.username = "";
	addForm.password = "";
}

// 进入添加账号视图前清空表单：添加成功后会回到列表视图（弹层不关闭），
// 再次点「+ 添加账号」时不能残留上一次输入的账号和密码
function openAdd() {
	resetAddForm();
	view.value = "add";
}

// 打开弹层时回到列表视图并清空表单，同时刷新「我的其它身份」
watch(visible, (value) => {
	if (value) {
		view.value = "list";
		resetAddForm();
		otherIdentities.value = [];
		if (props.mode !== "select") {
			loadOtherIdentities();
		}
	}
});

// 点选账号：关弹层并切换（switchTo 内部已处理 toast 与回滚，此处静默等待）
async function onPick(slot: AccountSlot & { isCurrent: boolean }) {
	if (slot.isCurrent) {
		visible.value = false;
		return;
	}

	visible.value = false;
	uni.showLoading({ title: "切换中...", mask: true });

	try {
		await account.switchTo(slot.staffId);
	} finally {
		uni.hideLoading();
	}
}

// 点选其它身份：免密切换到目标员工身份
async function onPickIdentity(item: MallStaffIdentityItem) {
	if (identitySwitching.value) {
		return;
	}
	visible.value = false;
	identitySwitching.value = true;
	uni.showLoading({ title: "切换中...", mask: true });
	try {
		await account.switchIdentity(
			Number(item.identityId) > 0
				? { identityId: Number(item.identityId), staffId: item.staffId }
				: item.staffId
		);
	} finally {
		uni.hideLoading();
		identitySwitching.value = false;
	}
}

// 登录选身份模式：点选后交由页面执行签票/换会话/回首页
function onSelectIdentity(item: MallStaffIdentityItem) {
	visible.value = false;
	emit("select", item);
}

// 长按移除：当前登录账号不可移除，其余经 ActionSheet 确认
function onRemove(slot: AccountSlot & { isCurrent: boolean }) {
	if (slot.isCurrent) {
		uni.showToast({ title: "当前登录账号不可移除", icon: "none" });
		return;
	}

	uni.showActionSheet({
		itemList: ["移除该账号"],
		itemColor: "#e54d42",
		success: (res) => {
			if (res.tapIndex === 0) {
				account.remove(slot.staffId);
				uni.showToast({ title: "已移除", icon: "none" });
			}
		},
	});
}

// 提交添加账号：用账号密码登录并把结果写入快照列表，不影响当前登录会话
async function submitAdd() {
	if (!addForm.username || !addForm.password) {
		uni.showToast({ title: "请输入账号和密码", icon: "none" });
		return;
	}

	addLoading.value = true;
	try {
		const result = await service.staff.login.account({
			username: addForm.username,
			password: addForm.password,
		});
		// 登录响应已附带账号展示信息，直接入列（不切换活跃会话）
		account.upsertFromLogin(result, addForm.username);
		uni.showToast({ title: "添加成功，点击列表可切换", icon: "none" });
		// 添加成功后立即清空表单，避免账号密码残留在内存/下次进入表单
		resetAddForm();
		view.value = "list";
	} catch (err: any) {
		uni.showToast({ title: err.message || "登录失败，请重试", icon: "none" });
	} finally {
		addLoading.value = false;
	}
}
</script>

<style lang="scss" scoped>
.account-switch {
	display: flex;
	flex-direction: column;

	.exp-ava {
		flex-shrink: 0;
		width: 80rpx;
		height: 80rpx;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-family: $lf-serif;
		font-size: 32rpx;
		font-weight: 600;
	}

	.header {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 36rpx 0 20rpx;
		position: relative;

		.back {
			position: absolute;
			left: 32rpx;
			top: 36rpx;
			font-size: 28rpx;
			color: #6b7280;
			padding: 4rpx 12rpx;
		}

		.title {
			font-size: 32rpx;
			font-weight: 600;
			color: #1f2937;
		}

		.tip {
			font-size: 22rpx;
			color: #9ca3af;
			margin-top: 8rpx;
		}
	}

	.list {
		width: 100%;
		box-sizing: border-box;
		max-height: 50vh;
		padding: 0 24rpx;

		.item {
			display: flex;
			align-items: center;
			padding: 24rpx 16rpx;
			border-bottom: 1rpx solid #f3f4f6;

			&:last-child {
				border-bottom: none;
			}

			&:active {
				background-color: #f9fafb;
			}

			.item-avatar {
				flex-shrink: 0;
			}

			.info {
				flex: 1;
				// 关键：允许收缩，防止长门店名把行撑开、右侧图标超出
				min-width: 0;
				display: flex;
				flex-direction: column;
				margin-left: 20rpx;
				overflow: hidden;

				.name-row {
					display: flex;
					align-items: center;

					.name {
						font-size: 30rpx;
						font-weight: 500;
						color: #1f2937;
						overflow: hidden;
						text-overflow: ellipsis;
						white-space: nowrap;
					}

					.badge {
						margin-left: 12rpx;
						padding: 2rpx 14rpx;
						font-size: 20rpx;
						border-radius: 16rpx;
						flex-shrink: 0;

						&.current {
							color: #10b981;
							background-color: rgba(16, 185, 129, 0.1);
						}

						&.expired {
							color: #9ca3af;
							background-color: #f3f4f6;
						}
					}
				}

				.dealer {
					font-size: 26rpx;
					color: #6b7280;
					margin-top: 6rpx;
					overflow: hidden;
					text-overflow: ellipsis;
					white-space: nowrap;
				}

				.meta {
					font-size: 22rpx;
					color: #9ca3af;
					margin-top: 4rpx;
					overflow: hidden;
					text-overflow: ellipsis;
					white-space: nowrap;
				}
			}

			.check-icon {
				flex-shrink: 0;
				margin-left: 12rpx;
			}
		}
	}

	.other-section {
		margin-top: 16rpx;
		border-top: 1rpx solid #f3f4f6;

		.other-title {
			display: flex;
			align-items: baseline;
			justify-content: space-between;
			padding: 20rpx 16rpx 8rpx;

			&__text {
				font-size: 26rpx;
				font-weight: 600;
				color: #1f2937;
			}

			&__tip {
				font-size: 22rpx;
				color: #9ca3af;
			}
		}

		.identity-ava {
			background: #eff6ff;
			color: #1d4ed8;
		}
	}

	.footer {
		padding: 24rpx 32rpx calc(24rpx + env(safe-area-inset-bottom));

		.add-btn {
			width: 100%;
			height: 88rpx;
			line-height: 88rpx;
			text-align: center;
			font-size: 30rpx;
			font-weight: 500;
			color: #ff4757;
			background-color: rgba(255, 71, 87, 0.08);
			border-radius: 44rpx;
			border: none;

			&::after {
				border: none;
			}

			&:active {
				background-color: rgba(255, 71, 87, 0.15);
			}

			// 添加视图的提交按钮
			&.submit {
				color: #fff;
				background: linear-gradient(135deg, #ff4757 0%, #ff3742 100%);
				margin-top: 16rpx;

				&[disabled] {
					opacity: 0.7;
					color: #fff;
				}
			}
		}
	}

	// 添加账号表单
	.add-form {
		padding: 24rpx 32rpx calc(24rpx + env(safe-area-inset-bottom));

		.field {
			display: flex;
			align-items: center;
			background: #f9fafb;
			border: 2rpx solid #f3f4f6;
			border-radius: 16rpx;
			padding: 0 24rpx;
			height: 88rpx;
			margin-bottom: 20rpx;

			.field-label {
				width: 96rpx;
				font-size: 28rpx;
				color: #6b7280;
				font-weight: 500;
				flex-shrink: 0;
			}

			.field-input {
				flex: 1;
				height: 100%;
				font-size: 30rpx;
				color: #1f2937;
			}

			.field-placeholder {
				color: #c0c0c0;
				font-size: 28rpx;
			}
		}
	}
}
</style>
