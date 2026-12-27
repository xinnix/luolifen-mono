<template>
	<view class="return-page">
		<experience-bar />
		<!-- 顶部导航栏 -->
		<view class="nav-bar">
			<view class="nav-back" @click="goBack">
				<uni-icons type="left" size="20" color="#fff" />
			</view>
			<view class="nav-center">
				<text class="nav-title">退货处理</text>
			</view>
			<view class="nav-right">
				<text class="nav-store">{{ storeName }}</text>
			</view>
		</view>

		<!-- 扫码区域 -->
		<view class="scan-section">
			<view class="camera-container" :class="{ 'camera-area-collapsed': cameraCollapsed }">
				<!-- #ifdef H5 -->
				<!-- H5：内嵌实时预览 + 连续扫码（<camera> 组件 H5 不可用，改用 getUserMedia + ZXing 解码） -->
				<view class="h5-camera-panel">
					<view class="h5-camera-toolbar">
						<text class="h5-camera-toolbar-label">摄像头扫码</text>
						<view class="h5-camera-toolbar-btn" @click="toggleCameraCollapse">
							<text class="h5-camera-toolbar-btn-text">{{ cameraCollapsed ? "展开区域" : "收起区域" }}</text>
							<uni-icons :type="cameraCollapsed ? 'arrow-up' : 'arrow-down'" size="12" color="#64748B"></uni-icons>
						</view>
					</view>
					<view class="h5-camera" :class="{ 'h5-camera-collapsed': cameraCollapsed }">
					<view id="h5-return-scan-host" class="h5-camera-host"></view>

					<!-- 运行中：扫描框覆盖层 -->
					<view v-if="h5State === 'running'" class="scan-overlay h5-overlay">
						<view class="scan-frame">
							<view class="scan-corner scan-corner-tl"></view>
							<view class="scan-corner scan-corner-tr"></view>
							<view class="scan-corner scan-corner-bl"></view>
							<view class="scan-corner scan-corner-br"></view>
						</view>
						<view class="scan-tips">请将产品码对准扫描框，支持连续核查</view>
					</view>

					<!-- 未运行：点击开启（idle/starting/denied/error） -->
					<view v-else class="h5-camera-mask" @click="h5Start">
						<view v-if="h5State === 'starting'" class="h5-camera-idle">
							<text class="scan-tips">正在启动摄像头…</text>
						</view>
						<view v-else-if="h5State === 'denied'" class="permission-placeholder">
							<uni-icons type="camera-filled" size="64" color="#94A3B8"></uni-icons>
							<text class="permission-title">未获得摄像头权限</text>
							<text class="permission-desc">请在浏览器设置中允许摄像头后，点击此处重试</text>
						</view>
						<view v-else-if="h5State === 'error'" class="permission-placeholder">
							<text class="permission-title">{{ cameraError.title }}</text>
							<text class="permission-desc">{{ cameraError.desc }}</text>
						</view>
						<view v-else class="h5-camera-idle">
							<view class="scan-frame">
								<view class="scan-corner scan-corner-tl"></view>
								<view class="scan-corner scan-corner-tr"></view>
								<view class="scan-corner scan-corner-bl"></view>
								<view class="scan-corner scan-corner-br"></view>
							</view>
							<text class="scan-tips">点击开启摄像头</text>
							<text class="scan-tips-sub">开启后可连续核查退货条码</text>
						</view>
					</view>
				</view>
				</view>
				<!-- #endif -->

				<!-- #ifndef APP-PLUS || H5 -->
				<!-- 微信小程序：<camera> 组件 -->
				<camera
					device-position="back"
					mode="scanCode"
					flash="off"
					@scancode="handleCameraScan"
					@error="handleCameraError"
					class="camera-view"
				>
					<cover-view class="scan-overlay">
						<cover-view class="scan-frame">
							<cover-view class="scan-corner scan-corner-tl"></cover-view>
							<cover-view class="scan-corner scan-corner-tr"></cover-view>
							<cover-view class="scan-corner scan-corner-bl"></cover-view>
							<cover-view class="scan-corner scan-corner-br"></cover-view>
						</cover-view>
						<cover-view class="scan-tips">请将产品码对准扫描框</cover-view>
					</cover-view>
				</camera>
				<!-- #endif -->
			</view>

			<!-- 手动输入 -->
			<view class="input-section">
				<view class="input-wrapper">
					<input
						v-model="manualInput"
						placeholder="手动输入产品码进行退货核查"
						class="manual-input"
						@confirm="handleManualInput"
						confirm-type="done"
						confirm-hold="true"
						type="text"
					/>
					<view class="input-btn" @click="handleManualInput">
						<text>查询</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 扫码结果提示 -->
		<view v-if="lastResult.show" class="scan-result" :class="lastResult.type">
			<uni-icons
				:type="lastResult.type === 'success' ? 'checkmarkempty' : 'closeempty'"
				size="16"
				:color="lastResult.type === 'success' ? '#059669' : '#DC2626'"
			/>
			<text class="result-text">{{ lastResult.message }}</text>
		</view>

		<!-- 不可退货提示 -->
		<view v-if="info && !info.canReturn" class="block-banner">
			<uni-icons type="info" size="18" color="#fff" />
			<text class="block-text">{{ info.blockReason }}</text>
		</view>

		<!-- 退货信息回显 -->
		<view v-if="info && info.canReturn" class="info-panel">
			<!-- 产品信息 -->
			<view class="card">
				<view class="card-header">
					<view class="card-title-group">
						<view class="card-icon">
							<uni-icons type="shop" size="16" color="#fff" />
						</view>
						<text class="card-title">产品信息</text>
					</view>
					<view v-if="info.codeInfo.isQualityIssue" class="quality-badge">
						<uni-icons type="info" size="11" color="#fff" />
						<text>质量问题货品</text>
					</view>
				</view>
				<view class="card-body">
					<view class="info-row">
						<text class="info-label">产品名称</text>
						<text class="info-value">{{ info.codeInfo.productName || "未知产品" }}</text>
					</view>
					<view class="info-row">
						<text class="info-label">货号</text>
						<text class="info-value mono">{{ info.codeInfo.catNumber || "-" }}</text>
					</view>
					<view class="info-row">
						<text class="info-label">品牌</text>
						<text class="info-value">{{ info.codeInfo.brandName || "-" }}</text>
					</view>
					<view class="info-row">
						<text class="info-label">产品码</text>
						<text class="info-value mono">{{ info.codeInfo.codeValue }}</text>
					</view>
					<view class="info-row">
						<text class="info-label">售出时间</text>
						<text class="info-value">{{ formatTime(info.codeInfo.soldTime) }}</text>
					</view>
					<view class="info-row">
						<text class="info-label">购买人</text>
						<text class="info-value">
							{{ buyerName }} <text class="buyer-phone">{{ buyerPhone }}</text>
						</text>
					</view>
				</view>
			</view>

			<!-- 积分领取明细 -->
			<view class="card">
				<view class="card-header">
					<view class="card-title-group">
						<view class="card-icon points">
							<uni-icons type="wallet" size="16" color="#fff" />
						</view>
						<text class="card-title">积分领取明细</text>
					</view>
					<view class="reclaim-total">合计待回收 {{ info.totalReclaimPoints }}</view>
				</view>
				<view class="card-body">
					<view v-if="info.claimants.length === 0" class="empty-claim">
						<text>该产品未领取积分，无需回收</text>
					</view>
					<view
						v-for="(claim, index) in info.claimants"
						:key="index"
						class="claim-item"
					>
						<view class="claim-top">
							<view class="claim-user">
								<view
									class="claim-role"
									:class="claim.userType === 'consumer' ? 'role-consumer' : 'role-beautician'"
								>
									{{ claim.userType === "consumer" ? "消费者" : "美容师" }}
								</view>
								<text class="claim-name">{{ claim.name || claim.phone || `用户${claim.userId}` }}</text>
							</view>
							<text class="claim-points">-{{ claim.points }}</text>
						</view>
						<view class="claim-bottom">
							<text class="claim-balance">当前{{ claim.pool === 1 ? '销售' : '购买' }}余额 {{ claim.balance }}</text>
							<text v-if="claim.goNegative" class="claim-warning">
								扣减后余额为 {{ claim.afterPoints }}（负数）
							</text>
						</view>
					</view>
					<view v-if="info.pendingCount > 0" class="pending-tip">
						另有 {{ info.pendingCount }} 条未到账的销售积分，本次将标记失效（不扣分）
					</view>
				</view>
			</view>

			<!-- 质量问题设置 -->
			<view class="card">
				<view class="card-header">
					<view class="card-title-group">
						<view class="card-icon quality">
							<uni-icons type="alert" size="16" color="#fff" />
						</view>
						<text class="card-title">质量问题</text>
					</view>
					<switch
						:checked="isQualityIssue"
						:color="'#dc2626'"
						@change="onQualityChange"
					/>
				</view>
				<view v-if="isQualityIssue" class="quality-tip">
					本次退货不回收积分；货品将标记质量问题，不可再次销售，仅可退回上级经销商
				</view>
				<view v-else class="quality-tip normal">
					正常退货将回收消费者与美容师已领取的积分（余额不足将扣成负数）
				</view>
				<textarea
					v-model="remark"
					class="remark-input"
					placeholder="备注（选填，如质量问题描述）"
					maxlength="200"
				/>
			</view>
		</view>

		<!-- 底部确认栏 -->
		<view v-if="info && info.canReturn" class="bottom-bar">
			<view class="bottom-bar-inner">
				<view class="bottom-summary">
					<text class="bottom-label">本次退货</text>
					<text class="bottom-value">
						{{ isQualityIssue ? "质量问题·不扣积分" : `回收积分 ${info.totalReclaimPoints}` }}
					</text>
				</view>
				<view class="confirm-btn" :class="{ disabled: confirming }" @click="confirmReturn">
					<uni-icons type="checkmarkempty" size="18" color="#fff" />
					<text class="confirm-text">确认退货</text>
				</view>
			</view>
		</view>

		<!-- 加载遮罩 -->
		<view v-if="loading" class="loading-mask">
			<view class="spinner"></view>
			<text class="loading-text">查询中...</text>
		</view>
	</view>
</template>

<script setup lang="ts">
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref, computed } from "vue";
import { service } from "/@/cool";
import { useUserStore } from "/@/cool/store/user";
import { useH5Scanner, cameraErrorText } from "/@/hooks/useH5Scanner";
import { useCameraCollapse } from "/@/hooks/useCameraCollapse";

const user = useUserStore();

const storeName = computed(
	() => user.info?.admin?.dealerName || user.info?.dealerName || ""
);

// 扫码状态
const manualInput = ref("");
const loading = ref(false);
const confirming = ref(false);

// 查询结果
const info = ref<any>(null);
const lastResult = ref<{ show: boolean; type: "success" | "error"; message: string }>({
	show: false,
	type: "success",
	message: "",
});

// H5：内嵌实时预览 + 连续扫码（hook 在非 H5 平台是 no-op 桩，不影响 App/小程序构建）
const h5 = useH5Scanner({
	containerId: "h5-return-scan-host",
	onDecode: (text: string) => {
		// 复用原生摄像头扫码处理（含清码、防抖、查询与结果显示），保证退回逻辑一致
		handleCameraScan({ detail: { result: text } });
	},
});
const h5State = h5.state;
// 摄像头启动失败细分文案 + 摄像区域折叠（上方工具条展开/收起；无摄像头等永久故障提示后自动折叠）
const cameraError = computed(() => cameraErrorText(h5.errorCode.value));
const { cameraCollapsed, toggleCameraCollapse } = useCameraCollapse(h5.errorCode, () => {
	// 收起时若摄像头仍在运行，先释放（避免隐藏后继续占用摄像头/耗电）
	if (h5State.value === "running") {
		h5.stop();
	}
});
function h5Start() {
	h5.start();
}

// 退货表单
const isQualityIssue = ref(false);
const remark = ref("");

// 买家信息
const buyerName = computed(() => {
	const b = info.value?.buyer;
	return b?.nickName || b?.realName || b?.phone || "-";
});
const buyerPhone = computed(() => info.value?.buyer?.phone || "");

// 防抖：避免连续扫码重复查询
let scanTimer: any = null;

function cleanCode(code: string): string {
	return (code || "").trim().replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
}

function showResult(type: "success" | "error", message: string) {
	lastResult.value = { show: true, type, message };
	setTimeout(() => {
		lastResult.value.show = false;
	}, 2500);
}

// 摄像头扫码
function handleCameraScan(e: any) {
	const code = cleanCode(e.detail?.result || "");
	if (!code) return;
	clearTimeout(scanTimer);
	scanTimer = setTimeout(() => queryReturnInfo(code), 200);
}

function handleCameraError() {
	showResult("error", "摄像头初始化失败，请使用手动输入");
}

// 手动输入
async function handleManualInput(e?: any) {
	const code = cleanCode(e?.detail?.value ?? e?.value ?? manualInput.value);
	if (!code) {
		showResult("error", "请输入产品码");
		return;
	}
	manualInput.value = "";
	await queryReturnInfo(code);
}

// 查询退货信息
async function queryReturnInfo(code: string) {
	loading.value = true;
	try {
		const res = await service.inventory.return.getReturnInfo({ code });
		info.value = res;
		// 重置表单
		isQualityIssue.value = false;
		remark.value = "";
		if (res && res.canReturn) {
			showResult("success", "可退货，请核对信息后确认");
		} else {
			showResult("error", res?.blockReason || "该产品无法退货");
		}
	} catch (error: any) {
		info.value = null;
		showResult("error", error?.message || "查询失败，请重试");
	} finally {
		loading.value = false;
	}
}

// 质量问题开关
function onQualityChange(e: any) {
	isQualityIssue.value = !!e.detail?.value;
}

// 确认退货
function confirmReturn() {
	if (confirming.value) return;
	const tip = isQualityIssue.value
		? "确认按质量问题退货？本次不回收积分，货品将标记质量问题且不可再次销售。"
		: `确认退货并回收 ${info.value?.totalReclaimPoints || 0} 积分？余额不足将扣成负数。`;

	uni.showModal({
		title: "确认退货",
		content: tip,
		success: (res) => {
			if (res.confirm) {
				executeReturn();
			}
		},
	});
}

async function executeReturn() {
	if (!info.value) return;
	confirming.value = true;
	uni.showLoading({ title: "退货处理中..." });
	try {
		const res = await service.inventory.return.createReturn({
			code: info.value.codeInfo.codeValue,
			isQualityIssue: isQualityIssue.value ? 1 : 0,
			remark: remark.value,
		});

		uni.hideLoading();

		// 组装成功提示
		let content = `退货成功，货品已入库本店。`;
		if (isQualityIssue.value) {
			content += `\n货品已标记质量问题，仅可退回上级。`;
		} else if (res?.reclaimedPointsTotal > 0) {
			content += `\n已回收积分 ${res.reclaimedPointsTotal}。`;
		}
		if (res?.negativeWarnings?.length) {
			content += `\n${res.negativeWarnings.join("；")}`;
		}

		uni.showModal({
			title: "退货成功",
			content,
			showCancel: false,
			confirmText: "确定",
			success: () => {
				info.value = null;
				uni.redirectTo({ url: "/pages/transfer/returnList" });
			},
		});
	} catch (error: any) {
		uni.hideLoading();
		showResult("error", error?.message || "退货失败，请重试");
	} finally {
		confirming.value = false;
	}
}

function formatTime(time: string | Date | null | undefined): string {
	if (!time) return "-";
	const d = new Date(time);
	if (isNaN(d.getTime())) return String(time);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function goBack() {
	uni.navigateBack();
}
</script>

<style lang="scss" scoped>
.return-page {
	min-height: 100vh;
	background: #f8fafc;
	padding-bottom: 160rpx;
}

// ===== 导航栏 =====
.nav-bar {
	display: flex;
	align-items: center;
	background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
	padding: 96rpx 32rpx 24rpx;
	position: sticky;
	top: 0;
	z-index: 99;

	.nav-back {
		width: 56rpx;
		height: 56rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 16rpx;
		background: rgba(255, 255, 255, 0.15);
		border-radius: 50%;
	}

	.nav-center {
		flex: 1;

		.nav-title {
			color: #fff;
			font-size: 34rpx;
			font-weight: 600;
		}
	}

	.nav-right {
		.nav-store {
			color: rgba(255, 255, 255, 0.85);
			font-size: 22rpx;
		}
	}
}

// ===== 扫码区域 =====
.scan-section {
	background: #374151;
	padding: 40rpx 0 24rpx;

	.camera-container {
		// 扫描框覆盖层（小程序 <camera> 与 H5 内嵌预览共用）
		.scan-overlay {
			position: absolute;
			top: 0;
			left: 0;
			width: 100%;
			height: 100%;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;

			.scan-frame {
				width: 300rpx;
				height: 200rpx;
				position: relative;
				border: 2rpx dashed rgba(255, 255, 255, 0.5);
				border-radius: 12rpx;

				.scan-corner {
					position: absolute;
					width: 40rpx;
					height: 40rpx;
					border-color: #fff;
					border-style: solid;

					&-tl {
						top: -2rpx;
						left: -2rpx;
						border-width: 4rpx 0 0 4rpx;
						border-top-left-radius: 8rpx;
					}
					&-tr {
						top: -2rpx;
						right: -2rpx;
						border-width: 4rpx 4rpx 0 0;
						border-top-right-radius: 8rpx;
					}
					&-bl {
						bottom: -2rpx;
						left: -2rpx;
						border-width: 0 0 4rpx 4rpx;
						border-bottom-left-radius: 8rpx;
					}
					&-br {
						bottom: -2rpx;
						right: -2rpx;
						border-width: 0 4rpx 4rpx 0;
						border-bottom-right-radius: 8rpx;
					}
				}
			}

			.scan-tips {
				color: #fff;
				font-size: 22rpx;
				opacity: 0.8;
				margin-top: 16rpx;
			}
		}

		.camera-view {
			width: 100%;
			height: 360rpx;
			position: relative;
		}

		// H5：内嵌实时预览 + 连续扫码（<camera> 组件 H5 不可用）
		.h5-camera {
			position: relative;
			width: 100%;
			height: 360rpx;
			background: #000000;

			.h5-camera-host {
				width: 100%;
				height: 100%;
			}

			// 未启动遮罩（点击开启 / 权限引导）
			.h5-camera-mask {
				position: absolute;
				top: 0;
				left: 0;
				width: 100%;
				height: 100%;
				display: flex;
				align-items: center;
				justify-content: center;
				background: rgba(0, 0, 0, 0.85);
				cursor: pointer;
				z-index: 2;
			}

			.h5-camera-idle {
				display: flex;
				flex-direction: column;
				align-items: center;
				justify-content: center;
			}

			.permission-placeholder {
				width: 100%;
				height: 100%;
				display: flex;
				flex-direction: column;
				align-items: center;
				justify-content: center;
				gap: 12rpx;
				background: #f1f5f9;

				.permission-title {
					font-size: 28rpx;
					color: #475569;
					font-weight: 600;
				}

				.permission-desc {
					font-size: 24rpx;
					color: #94a3b8;
					padding: 0 40rpx;
					text-align: center;
				}
			}

			.scan-tips-sub {
				margin-top: 16rpx;
				color: rgba(255, 255, 255, 0.7);
				font-size: 22rpx;
				text-align: center;
			}

			// H5 运行中覆盖层：事件穿透，避免挡住预览
			.h5-overlay {
				pointer-events: none;
				z-index: 1;
			}
		}
	}

	.input-section {
		padding: 20rpx 24rpx 0;

		.input-wrapper {
			display: flex;
			align-items: center;
			background: #fff;
			border-radius: 12rpx;
			overflow: hidden;

			.manual-input {
				flex: 1;
				padding: 18rpx 20rpx;
				font-size: 26rpx;
				color: #374151;
			}

			.input-btn {
				padding: 18rpx 32rpx;
				background: #dc2626;
				color: #fff;
				font-size: 26rpx;
				font-weight: 600;

				&:active {
					opacity: 0.85;
				}
			}
		}
	}
}

// ===== 扫码结果提示 =====
.scan-result {
	margin: 16rpx 24rpx 0;
	padding: 18rpx 24rpx;
	border-radius: 12rpx;
	display: flex;
	align-items: center;
	gap: 10rpx;

	&.success {
		background: #d1fae5;
	}

	&.error {
		background: #fee2e2;
	}

	.result-text {
		font-size: 24rpx;
		color: #374151;
		flex: 1;
	}
}

// ===== 不可退货横幅 =====
.block-banner {
	margin: 16rpx 24rpx;
	padding: 20rpx 24rpx;
	background: #dc2626;
	border-radius: 12rpx;
	display: flex;
	align-items: center;
	gap: 12rpx;

	.block-text {
		color: #fff;
		font-size: 26rpx;
		font-weight: 500;
	}
}

// ===== 信息面板 =====
.info-panel {
	padding: 24rpx;
}

.card {
	background: #fff;
	border-radius: 16rpx;
	margin-bottom: 20rpx;
	overflow: hidden;
	box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.05);

	.card-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 24rpx 28rpx;
		border-bottom: 1px solid #f3f4f6;
		background: #fafbfc;

		.card-title-group {
			display: flex;
			align-items: center;
			gap: 12rpx;

			.card-icon {
				width: 44rpx;
				height: 44rpx;
				border-radius: 10rpx;
				background: #dc2626;
				display: flex;
				align-items: center;
				justify-content: center;

				&.points {
					background: #2563eb;
				}

				&.quality {
					background: #f59e0b;
				}
			}

			.card-title {
				font-size: 28rpx;
				font-weight: 600;
				color: #1f2937;
			}
		}

		.quality-badge {
			display: flex;
			align-items: center;
			gap: 6rpx;
			padding: 6rpx 14rpx;
			background: #dc2626;
			border-radius: 20rpx;
			font-size: 20rpx;
			color: #fff;
		}

		.reclaim-total {
			font-size: 24rpx;
			color: #dc2626;
			font-weight: 600;
		}
	}

	.card-body {
		padding: 16rpx 28rpx 24rpx;

		.info-row {
			display: flex;
			align-items: center;
			padding: 14rpx 0;
			border-bottom: 1px solid #f9fafb;

			&:last-child {
				border-bottom: none;
			}

			.info-label {
				width: 150rpx;
				flex-shrink: 0;
				font-size: 24rpx;
				color: #9ca3af;
			}

			.info-value {
				flex: 1;
				font-size: 26rpx;
				color: #1f2937;
				font-weight: 500;
				word-break: break-all;

				&.mono {
					font-family: monospace;
				}

				.buyer-phone {
					color: #9ca3af;
					font-size: 22rpx;
				}
			}
		}

		// 积分领取明细
		.claim-item {
			padding: 16rpx 0;
			border-bottom: 1px solid #f9fafb;

			&:last-child {
				border-bottom: none;
			}

			.claim-top {
				display: flex;
				align-items: center;
				justify-content: space-between;

				.claim-user {
					display: flex;
					align-items: center;
					gap: 12rpx;

					.claim-role {
						font-size: 20rpx;
						padding: 4rpx 12rpx;
						border-radius: 8rpx;
						font-weight: 600;

						&.role-consumer {
							background: #dbeafe;
							color: #2563eb;
						}

						&.role-beautician {
							background: #fef3c7;
							color: #d97706;
						}
					}

					.claim-name {
						font-size: 26rpx;
						color: #1f2937;
						font-weight: 500;
					}
				}

				.claim-points {
					font-size: 28rpx;
					color: #dc2626;
					font-weight: 700;
				}
			}

			.claim-bottom {
				display: flex;
				align-items: center;
				gap: 16rpx;
				margin-top: 8rpx;
				padding-left: 4rpx;

				.claim-balance {
					font-size: 22rpx;
					color: #9ca3af;
				}

				.claim-warning {
					font-size: 22rpx;
					color: #dc2626;
				}
			}
		}

		.empty-claim {
			padding: 20rpx 0;
			font-size: 24rpx;
			color: #9ca3af;
		}

		.pending-tip {
			margin-top: 12rpx;
			padding: 12rpx 16rpx;
			background: #fef3c7;
			border-radius: 8rpx;
			font-size: 22rpx;
			color: #92400e;
		}

		// 质量问题
		.quality-tip {
			margin-top: 16rpx;
			padding: 14rpx 18rpx;
			background: #fee2e2;
			border-radius: 8rpx;
			font-size: 24rpx;
			color: #b91c1c;
			line-height: 1.5;

			&.normal {
				background: #eff6ff;
				color: #1d4ed8;
			}
		}

		.remark-input {
			margin-top: 16rpx;
			width: 100%;
			min-height: 120rpx;
			background: #f9fafb;
			border: 1px solid #e5e7eb;
			border-radius: 12rpx;
			padding: 16rpx 20rpx;
			font-size: 26rpx;
			box-sizing: border-box;
		}
	}
}

// ===== 底部确认栏 =====
.bottom-bar {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	background: #fff;
	padding: 20rpx 24rpx calc(20rpx + env(safe-area-inset-bottom));
	border-top: 1px solid #e5e7eb;
	z-index: 100;
	box-shadow: 0 -8rpx 30rpx rgba(0, 0, 0, 0.06);

	.bottom-bar-inner {
		display: flex;
		align-items: center;
		gap: 20rpx;
	}

	.bottom-summary {
		flex: 1;
		display: flex;
		flex-direction: column;

		.bottom-label {
			font-size: 20rpx;
			color: #9ca3af;
		}

		.bottom-value {
			font-size: 28rpx;
			color: #dc2626;
			font-weight: 700;
		}
	}

	.confirm-btn {
		flex-shrink: 0;
		background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
		color: #fff;
		padding: 22rpx 48rpx;
		border-radius: 18rpx;
		font-size: 30rpx;
		font-weight: 600;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;
		box-shadow: 0 6rpx 20rpx rgba(220, 38, 38, 0.35);

		&:active {
			opacity: 0.9;
			transform: scale(0.98);
		}

		&.disabled {
			opacity: 0.6;
		}
	}
}

// ===== 加载遮罩 =====
.loading-mask {
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background: rgba(255, 255, 255, 0.7);
	z-index: 999;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16rpx;

	.spinner {
		width: 56rpx;
		height: 56rpx;
		border: 6rpx solid #e5e7eb;
		border-top-color: #dc2626;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	.loading-text {
		font-size: 24rpx;
		color: #6b7280;
	}
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}
		// 摄像头面板：工具条常驻（上方展开/收起），区域可整体折叠
	.h5-camera-panel {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		overflow: hidden;

		.h5-camera-toolbar {
			flex: 0 0 auto;
			height: 64rpx;
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: 0 20rpx;
			box-sizing: border-box;
			background: #f8fafc;
			border-bottom: 1rpx solid #e2e8f0;

			.h5-camera-toolbar-label {
				font-size: 24rpx;
				color: #475569;
				font-weight: 500;
			}

			.h5-camera-toolbar-btn {
				display: flex;
				align-items: center;
				gap: 6rpx;
				padding: 6rpx 20rpx;
				border-radius: 999rpx;
				background: #ffffff;
				border: 1rpx solid #cbd5e1;
				cursor: pointer;

				.h5-camera-toolbar-btn-text {
					font-size: 22rpx;
					color: #64748b;
				}
			}
		}

		.h5-camera {
			flex: 1;
			min-height: 0;
		}

		.h5-camera.h5-camera-collapsed {
			display: none;
		}
	}

	// 父容器高度不定：展开时给面板确定高度（否则 flex 撑不开），折叠时容器与面板一起收缩
	.camera-container > .h5-camera-panel {
		height: 360rpx;
	}

	.camera-container.camera-area-collapsed {
		height: auto;

		> .h5-camera-panel {
			height: auto;
		}
	}

</style>
