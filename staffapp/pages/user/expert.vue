<template>
	<cl-page>
		<experience-bar />
		<view class="expert-page">
			<!-- 头部操作区域 -->
			<view class="header-section">
				<view class="title-bar">
					<text class="page-title">美容师管理</text>
					<view class="action-buttons">
						<button class="btn btn-primary" @click="showAddExpertModal">
							<uni-icons type="plus" size="16" color="#fff"></uni-icons>
							<text>新增美容师</text>
						</button>
						<!-- <button class="btn btn-outline" @click="showInviteModal">
							<uni-icons type="chatboxes" size="16" color="#6B7280"></uni-icons>
							<text>邀请注册</text>
						</button> -->
					</view>
				</view>

				<!-- 搜索区域 -->
				<view class="search-section">
					<view class="search-bar">
						<view class="search-input-wrapper">
							<uni-icons type="search" size="20" color="#9CA3AF"></uni-icons>
							<input
								class="search-input"
								type="text"
								placeholder="搜索美容师姓名、手机号"
								v-model="searchKeyword"
								@input="onSearchInput"
								@confirm="handleSearch"
							/>
							<view v-if="searchKeyword" class="clear-btn" @click="clearSearch">
								<uni-icons type="clear" size="16" color="#9CA3AF"></uni-icons>
							</view>
						</view>
					</view>
				</view>
			</view>

			<!-- 美容师列表 -->
			<view class="expert-list">
				<view
					v-for="(item, index) in expertList"
					:key="index"
					class="expert-card"
					:class="{ disabled: item.status === 0 }"
				>
					<view class="card-header">
						<view class="expert-info">
							<text class="expert-name">{{ item.name || "未设置" }}</text>
							<view
								class="status-badge"
								:class="item.boundUserId ? 'status-active' : 'status-disabled'"
							>
								{{ item.boundUserId ? "已关联" : "未关联" }}
							</view>
							<view class="status-badge" :class="getStatusClass(item.status)">
								{{ getStatusText(item.status) }}
							</view>
						</view>
						<text class="expert-code">{{ item.salerCode || "未分配" }}</text>
					</view>

					<view class="card-content">
						<view class="info-row">
							<view class="info-item">
								<text class="info-label">手机号</text>
								<text class="info-value phone">{{ item.phone || "未设置" }}</text>
							</view>
							<view class="action-buttons">
								<button class="btn btn-outline" @click="editExpert(item)">
									<uni-icons type="compose" size="14" color="#6B7280"></uni-icons>
									<text>编辑</text>
								</button>
								<button class="btn btn-danger" @click="deleteExpert(item)">
									<uni-icons type="trash" size="14" color="#fff"></uni-icons>
									<text>删除</text>
								</button>
								<button
									class="btn"
									:class="item.status === 1 ? 'btn-warning' : 'btn-success'"
									@click="toggleExpertStatus(item)"
								>
									<uni-icons
										:type="item.status === 1 ? 'close' : 'checkmarkempty'"
										size="14"
										color="#fff"
									></uni-icons>
									<text>{{ item.status === 1 ? "禁用" : "启用" }}</text>
								</button>
							</view>
						</view>
					</view>
				</view>

				<!-- 空状态 -->
				<view v-if="expertList.length === 0" class="empty-state">
					<uni-icons type="person" size="80" color="#D1D5DB"></uni-icons>
					<text class="empty-text">
						{{ searchKeyword ? "没有找到匹配的美容师" : "暂无美容师" }}
					</text>
					<button
						v-if="!searchKeyword"
						class="btn btn-primary"
						@click="showAddExpertModal"
					>
						<text>新增第一个美容师</text>
					</button>
				</view>
			</view>
		</view>

		<!-- 新增/编辑美容师弹窗 -->
		<cl-popup v-model="showExpertModal" direction="bottom" size="70%">
			<view class="modal-content">
				<view class="modal-header">
					<text class="modal-title">{{ isEdit ? "编辑美容师" : "新增美容师" }}</text>
					<view class="close-btn" @click="closeExpertModal">
						<uni-icons type="close" size="20" color="#6B7280"></uni-icons>
					</view>
				</view>

				<view class="modal-body">
					<cl-form ref="expertForm" :model="expertForm" :rules="expertRules">
						<cl-form-item label="美容师姓名" prop="name">
							<cl-input v-model="expertForm.name" placeholder="请输入美容师姓名" />
						</cl-form-item>

						<cl-form-item label="手机号码" prop="phone">
							<cl-input v-model="expertForm.phone" placeholder="请输入手机号码" />
						</cl-form-item>
					</cl-form>
				</view>

				<view class="modal-footer">
					<button class="btn btn-outline" @click="closeExpertModal">取消</button>
					<button class="btn btn-primary" @click="saveExpert" :disabled="saving">
						{{ saving ? "保存中..." : "保存" }}
					</button>
				</view>
			</view>
		</cl-popup>

		<!-- 邀请注册弹窗 -->
		<cl-popup v-model="showInvitePopup" direction="bottom" size="60%">
			<view class="modal-content">
				<view class="modal-header">
					<text class="modal-title">邀请美容师注册</text>
					<view class="close-btn" @click="closeInviteModal">
						<uni-icons type="close" size="20" color="#6B7280"></uni-icons>
					</view>
				</view>

				<view class="modal-body">
					<view class="invite-content">
						<view class="invite-desc">
							<text>通过小程序卡片邀请同事注册成为美容师</text>
						</view>

						<view class="invite-info">
							<view class="info-item">
								<text class="label">邀请码：</text>
								<text class="value">{{ inviteCode }}</text>
								<button class="copy-btn" @click="copyInviteCode">
									<uni-icons type="copy" size="16" color="#6B7280"></uni-icons>
								</button>
							</view>

							<view class="info-item">
								<text class="label">经销商：</text>
								<text class="value">{{ dealerInfo.name }}</text>
							</view>
						</view>
					</view>
				</view>

				<view class="modal-footer">
					<button class="btn btn-outline" @click="closeInviteModal">取消</button>
					<button class="btn btn-primary" @click="sendInviteCard">
						<uni-icons type="chatboxes" size="16" color="#fff"></uni-icons>
						<text>发送邀请卡片</text>
					</button>
				</view>
			</view>
		</cl-popup>
	</cl-page>
</template>

<script setup lang="ts">
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref, reactive, onMounted } from "vue";
import { useCool } from "/@/cool";
import { useStore } from "/@/cool/store";
import { useUserStore } from "/@/cool/store/user";
import { writeToast } from "/@/utils/experience-feedback";
import {
	experience,
	getExperiencePersona,
	isExperienceActive,
} from "/@/mock/experience/state";

const { service } = useCool();
const store = useStore();
const user = useUserStore();

// 响应式数据
const expertList = ref<any[]>([]);
const searchKeyword = ref("");
const showExpertModal = ref(false);
const showInvitePopup = ref(false);
const isEdit = ref(false);
const saving = ref(false);
const currentExpert = ref<any>(null);

// 表单数据
const expertForm = reactive({
	name: "",
	phone: "",
	salerCode: "",
	status: 1,
});

// 表单验证规则
const expertRules = {
	name: [{ required: true, message: "请输入美容师姓名" }],
	phone: [
		{ required: true, message: "请输入手机号码" },
		{ pattern: /^1[3-9]\d{9}$/, message: "请输入正确的手机号码" },
	],
};

// 经销商信息
const dealerInfo = ref({
	name: "",
	registerCode: "",
});

// 邀请码
const inviteCode = ref("");

// 页面加载
onMounted(() => {
	loadExpertList();
	loadDealerInfo();
});

// 加载美容师列表
const loadExpertList = async () => {
	try {
		const params: any = {
			page: 1,
			size: 100,
		};

		if (searchKeyword.value) {
			params.keyWord = searchKeyword.value;
		}

		const persona = experience.active ? getExperiencePersona(experience.role) : null;
		const res = await service.user.expert.page({
			...params,
			dealerId: persona ? Number(getExperienceUserDealerId()) : user.info?.dealerId,
		});
		expertList.value = res.list || [];
	} catch (error) {
		console.error("加载美容师列表失败:", error);
		uni.showToast({
			title: "加载失败",
			icon: "error",
		});
	}
};

function getExperienceUserDealerId(): number {
	return experience.role === "manager" ? 3 : 2;
}

// 加载经销商信息
const loadDealerInfo = async () => {
	try {
		if (experience.active) {
			const p = getExperiencePersona(experience.role);
			if (p) {
				dealerInfo.value.name = p.store;
				inviteCode.value = "DEMO001";
				return;
			}
		}
		// 从用户信息中获取经销商信息
		const userInfo = store.user.info;
		if (userInfo && userInfo.dealerName) {
			dealerInfo.value.name = userInfo.dealerName;
			// 这里需要根据实际情况获取邀请码
			inviteCode.value = userInfo.registerCode || "DEMO001";
		}
	} catch (error) {
		console.error("加载经销商信息失败:", error);
	}
};

// 搜索相关
const onSearchInput = () => {
	// 防抖处理
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		handleSearch();
	}, 500);
};

let searchTimer: any = null;

const handleSearch = () => {
	loadExpertList();
};

const clearSearch = () => {
	searchKeyword.value = "";
	loadExpertList();
};

// 显示新增美容师弹窗
const showAddExpertModal = () => {
	isEdit.value = false;
	currentExpert.value = null;
	resetExpertForm();
	showExpertModal.value = true;
};

// 编辑美容师
const editExpert = (expert: any) => {
	isEdit.value = true;
	currentExpert.value = expert;
	expertForm.name = expert.name || "";
	expertForm.phone = expert.phone || "";
	expertForm.salerCode = expert.salerCode || "";
	expertForm.status = expert.status || 1;
	showExpertModal.value = true;
};

// 重置表单
const resetExpertForm = () => {
	expertForm.name = "";
	expertForm.phone = "";
	expertForm.salerCode = "";
	expertForm.status = 1;
};

// 关闭美容师弹窗
const closeExpertModal = () => {
	showExpertModal.value = false;
	resetExpertForm();
};

// 保存美容师
const saveExpert = async () => {
	try {
		// 表单验证
		if (!expertForm.name.trim()) {
			uni.showToast({
				title: "请输入美容师姓名",
				icon: "error",
			});
			return;
		}

		if (!expertForm.phone.trim()) {
			uni.showToast({
				title: "请输入手机号码",
				icon: "error",
			});
			return;
		}

		if (!/^1[3-9]\d{9}$/.test(expertForm.phone)) {
			uni.showToast({
				title: "请输入正确的手机号码",
				icon: "error",
			});
			return;
		}

		// 新增前校验：员工需已绑定经销商管理员（有门店），否则后端无法确定归属门店
		if (!isEdit.value && !user.info?.dealerId && !isExperienceActive()) {
			uni.showToast({
				title: "当前账号未绑定门店，无法新增美容师",
				icon: "none",
			});
			return;
		}

		saving.value = true;

		const data: any = {
			name: expertForm.name.trim(),
			phone: expertForm.phone.trim(),
		};

		if (isEdit.value && currentExpert.value) {
			// 编辑
			data.id = currentExpert.value.id;
			await service.user.expert.update(data);
			writeToast("更新成功");
		} else {
			// 新增
			await service.user.expert.add(data);
			writeToast("添加成功");
		}

		closeExpertModal();
		loadExpertList();
	} catch (error) {
		console.error("保存美容师失败:", error);
		uni.showModal({
			title: "保存失败",
			showCancel: false,
			content: (error.message as string) || "未知错误",
		});
	} finally {
		saving.value = false;
	}
};

// 删除美容师
const deleteExpert = async (expert: any) => {
	try {
		const res = await uni.showModal({
			title: "确认删除",
			content: `确定要删除美容师「${expert.name}」吗？删除后无法恢复。`,
		});

		if (res.confirm) {
			await service.user.expert.delete({ ids: [expert.id] });
			writeToast("删除成功");
			loadExpertList();
		}
	} catch (error) {
		console.error("删除美容师失败:", error);
		uni.showToast({
			title: "删除失败",
			icon: "error",
		});
	}
};

// 切换美容师状态
const toggleExpertStatus = async (expert: any) => {
	try {
		const newStatus = expert.status === 1 ? 0 : 1;
		const statusText = newStatus === 1 ? "启用" : "禁用";

		const res = await uni.showModal({
			title: "确认操作",
			content: `确定要${statusText}美容师「${expert.name}」吗？`,
		});

		if (res.confirm) {
			await service.user.expert.update({
				id: expert.id,
				status: newStatus,
			});

			writeToast(`${statusText}成功`);

			loadExpertList();
		}
	} catch (error) {
		console.error("切换状态失败:", error);
		uni.showToast({
			title: "操作失败",
			icon: "error",
		});
	}
};

// 显示邀请弹窗
const showInviteModal = () => {
	showInvitePopup.value = true;
};

// 关闭邀请弹窗
const closeInviteModal = () => {
	showInvitePopup.value = false;
};

// 复制邀请码
const copyInviteCode = () => {
	uni.setClipboardData({
		data: inviteCode.value,
		success: () => {
			uni.showToast({
				title: "邀请码已复制",
				icon: "success",
			});
		},
	});
};

// 发送邀请卡片
const sendInviteCard = () => {
	// 这里实现小程序卡片分享功能
	uni.showShareMenu({
		withShareTicket: true,
		menus: ["shareAppMessage", "shareTimeline"],
		success: () => {
			uni.showToast({
				title: "请选择分享方式",
				icon: "none",
			});
		},
	});
	closeInviteModal();
};

// 获取状态样式类
const getStatusClass = (status: number) => {
	return status === 1 ? "status-active" : "status-disabled";
};

// 获取状态文本
const getStatusText = (status: number) => {
	return status === 1 ? "正常" : "禁用";
};

// 格式化日期
const formatDate = (dateStr: string) => {
	if (!dateStr) return "-";
	const date = new Date(dateStr);
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
		date.getDate()
	).padStart(2, "0")}`;
};
</script>

<style lang="scss" scoped>
.expert-page {
	padding: 20rpx;
	background-color: #f5f5f5;
	min-height: 100vh;
}

.header-section {
	margin-bottom: 30rpx;
}

.title-bar {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 20rpx;
}

.page-title {
	font-size: 36rpx;
	font-weight: bold;
	color: #1f2937;
}

.action-buttons {
	display: flex;
	gap: 20rpx;
}

.search-section {
	margin-bottom: 20rpx;
}

.search-bar {
	display: flex;
	align-items: center;
	gap: 20rpx;
}

.search-input-wrapper {
	flex: 1;
	display: flex;
	align-items: center;
	background: #fff;
	border-radius: 12rpx;
	padding: 20rpx 24rpx;
	box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.1);
}

.search-input {
	flex: 1;
	margin-left: 16rpx;
	font-size: 28rpx;
	color: #374151;
}

.clear-btn {
	padding: 8rpx;
}

.expert-list {
	display: flex;
	flex-direction: column;
	gap: 24rpx;
}

.expert-card {
	background: #fff;
	border-radius: 16rpx;
	padding: 32rpx;
	box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.08);
	transition: all 0.3s ease;

	&.disabled {
		opacity: 0.6;
	}
}

.card-header {
	display: flex;
	justify-content: space-between;
	align-items: flex-start;
	margin-bottom: 24rpx;
}

.expert-info {
	display: flex;
	align-items: center;
	gap: 16rpx;
}

.expert-name {
	font-size: 32rpx;
	font-weight: 600;
	color: #1f2937;
}

.status-badge {
	padding: 8rpx 16rpx;
	border-radius: 20rpx;
	font-size: 24rpx;
	font-weight: 500;

	&.status-active {
		background: #dcfce7;
		color: #16a34a;
	}

	&.status-disabled {
		background: #fef2f2;
		color: #dc2626;
	}
}

.expert-code {
	font-size: 24rpx;
	color: #6b7280;
}

.card-content {
	margin-bottom: 32rpx;
}

.info-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 20rpx;
}

.info-item {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.info-label {
	font-size: 24rpx;
	color: #6b7280;
}

.info-value {
	font-size: 28rpx;
	color: #374151;
	font-weight: 500;

	&.phone {
		color: #2563eb;
	}

	&.points {
		color: #dc2626;
		font-weight: 600;
	}
}

.action-buttons {
	display: flex;
	align-items: center;
	gap: 16rpx;
	flex-shrink: 0;
}

.btn {
	display: flex;
	align-items: center;
	gap: 6rpx;
	padding: 12rpx 18rpx;
	border-radius: 10rpx;
	font-size: 24rpx;
	font-weight: 500;
	border: none;
	transition: all 0.3s ease;

	&.btn-primary {
		background: #2563eb;
		color: #fff;

		&:active {
			background: #1d4ed8;
		}
	}

	&.btn-outline {
		background: #fff;
		color: #6b7280;
		border: 2rpx solid #e5e7eb;

		&:active {
			background: #f9fafb;
		}
	}

	&.btn-success {
		background: #16a34a;
		color: #fff;

		&:active {
			background: #15803d;
		}
	}

	&.btn-warning {
		background: #ea580c;
		color: #fff;

		&:active {
			background: #c2410c;
		}
	}

	&:disabled {
		opacity: 0.5;
		pointer-events: none;
	}
}

.empty-state {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 120rpx 40rpx;
	text-align: center;
}

.empty-text {
	font-size: 28rpx;
	color: #6b7280;
	margin: 32rpx 0;
}

// 弹窗样式
.modal-content {
	background: #fff;
	border-radius: 24rpx 24rpx 0 0;
	max-height: 80vh;
	display: flex;
	flex-direction: column;
}

.modal-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 32rpx;
	border-bottom: 2rpx solid #f3f4f6;
}

.modal-title {
	font-size: 32rpx;
	font-weight: 600;
	color: #1f2937;
}

.close-btn {
	padding: 8rpx;
}

.modal-body {
	flex: 1;
	padding: 32rpx;
	overflow-y: auto;
}

.modal-footer {
	display: flex;
	justify-content: flex-end;
	gap: 20rpx;
	padding: 32rpx;
	border-top: 2rpx solid #f3f4f6;
}

// 邀请相关样式
.invite-content {
	text-align: center;
}

.invite-desc {
	margin-bottom: 40rpx;
	font-size: 28rpx;
	color: #6b7280;
}

.invite-info {
	display: flex;
	flex-direction: column;
	gap: 24rpx;
}

.invite-info .info-item {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: space-between;
	padding: 24rpx;
	background: #f9fafb;
	border-radius: 12rpx;
}

.invite-info .label {
	font-size: 28rpx;
	color: #374151;
	font-weight: 500;
}

.invite-info .value {
	flex: 1;
	text-align: center;
	font-size: 28rpx;
	color: #1f2937;
	font-weight: 600;
}

.copy-btn {
	padding: 12rpx;
	background: #fff;
	border-radius: 8rpx;
	border: 2rpx solid #e5e7eb;
}
</style>
