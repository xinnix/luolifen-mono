<template>
	<view class="scan-page">
		<experience-bar />
		<!-- 顶部导航栏 -->
		<!-- <view class="header">
            <view class="header-left" @click="goBack">
                <uni-icons type="left" size="18" color="#333"></uni-icons>
            </view>
            <view class="header-title">扫码出库</view>
            <view class="header-right">
                <view v-if="scannedItems.length > 0" class="header-stats">
                    {{ scannedItems.length }} 项
                </view>
            </view>
        </view> -->

		<!-- 基本信息卡片 -->
		<!-- <view class="info-card">
            <view class="card-header" :class="outboundType === 1 ? 'return-mode' : 'normal-mode'">
                <text class="header-title">基本信息</text>
                <view class="mode-tag" :class="outboundType === 1 ? 'return-tag' : 'normal-tag'">
                    {{ outboundType === 1 ? '退货模式' : '正常出库' }}
                </view>
            </view>
            <view class="card-content">
                <view class="info-row">
                    <text class="info-label">转运单号：</text>
                    <text class="info-value">{{ orderNumber }}</text>
        </view>
                <view class="info-row">
                    <text class="info-label">目标经销商：</text>
                    <text class="info-value">{{ dealerName }}</text>
                </view>
                <view class="info-row">
                    <text class="info-label">出库类型：</text>
                    <text class="info-value">{{ outboundType === 1 ? '退货' : '正常出库' }}</text>
                </view>
            </view>
        </view> -->

		<!-- 扫码操作区域 -->
		<view class="scan-section">
			<!-- 模式切换 -->
			<view class="mode-switch">
				<view class="mode-switch-main">
					<text class="mode-label">扫码模式：</text>
					<view class="mode-buttons">
						<view
							class="mode-btn"
							:class="{ active: scanMode === 'normal' }"
							@click="setScanMode('normal')"
						>
							<uni-icons type="plus" size="14" color="#fff"></uni-icons>
							<text>正常模式</text>
						</view>
						<view
							class="mode-btn"
							:class="{ active: scanMode === 'undo' }"
							@click="setScanMode('undo')"
						>
							<uni-icons type="minus" size="14" color="#fff"></uni-icons>
							<text>撤销模式</text>
						</view>
					</view>
				</view>
				<!-- 提示音开关（关闭后扫码仅振动，设置持久保存） -->
				<view class="sound-toggle" :class="{ off: !soundOn }" @click="onToggleSound">
					<uni-icons
						:type="soundOn ? 'sound-filled' : 'sound'"
						size="14"
						:color="soundOn ? '#2563EB' : '#94A3B8'"
					></uni-icons>
					<text class="sound-toggle-text">{{ soundOn ? "声音开" : "声音关" }}</text>
				</view>
			</view>

			<!-- 摄像头扫码区域 -->
			<view class="camera-container" :class="{ 'camera-area-collapsed': cameraCollapsed }">
				<!-- #ifdef APP-PLUS -->
				<!-- App端 <camera> 组件不支持，点击调起原生扫码（uni.scanCode） -->
				<view class="app-scan-entry" @click="startAppScan">
					<view class="scan-frame">
						<view class="scan-corner scan-corner-tl"></view>
						<view class="scan-corner scan-corner-tr"></view>
						<view class="scan-corner scan-corner-bl"></view>
						<view class="scan-corner scan-corner-br"></view>
					</view>
					<text class="scan-tips">点击开始扫码</text>
				</view>
				<!-- #endif -->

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
					<view id="h5-scan-host" class="h5-camera-host"></view>

					<!-- 运行中：扫描框覆盖层 -->
					<view v-if="h5State === 'running'" class="scan-overlay h5-overlay">
						<view class="scan-frame">
							<view class="scan-corner scan-corner-tl"></view>
							<view class="scan-corner scan-corner-tr"></view>
							<view class="scan-corner scan-corner-bl"></view>
							<view class="scan-corner scan-corner-br"></view>
						</view>
						<view class="scan-tips">请将条码对准扫描框，支持连续扫码</view>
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
							<text class="scan-tips-sub">开启后可连续扫码，无需逐个进入扫码</text>
						</view>
					</view>
				</view>
				</view>
				<!-- #endif -->

				<!-- #ifndef APP-PLUS || H5 -->
				<!-- 已获得摄像头权限：渲染摄像头（微信小程序） -->
				<camera
					v-if="cameraAuthorized"
					device-position="back"
					mode="scanCode"
					flash="off"
					@scancode="handleCameraScan"
					@error="handleCameraError"
					class="camera-view"
				>
					<!-- 扫描框覆盖层 -->
					<cover-view class="scan-overlay">
						<cover-view class="scan-frame">
							<cover-view class="scan-corner scan-corner-tl"></cover-view>
							<cover-view class="scan-corner scan-corner-tr"></cover-view>
							<cover-view class="scan-corner scan-corner-bl"></cover-view>
							<cover-view class="scan-corner scan-corner-br"></cover-view>
						</cover-view>
						<cover-view class="scan-tips">请将条码对准扫描框</cover-view>
					</cover-view>
				</camera>

				<!-- 未获得摄像头权限：权限引导占位（点击重新申请/去设置） -->
				<view
					v-else-if="status === 'denied'"
					class="permission-placeholder"
					@click="requestCameraPermission"
				>
					<uni-icons type="camera-filled" size="64" color="#94A3B8"></uni-icons>
					<text class="permission-title">未获得摄像头权限</text>
					<text class="permission-desc">点击开启摄像头权限，或使用下方手动输入</text>
				</view>
				<!-- #endif -->
			</view>

			<!-- 手动输入区域 -->
			<view class="input-section">
				<view class="input-wrapper">
					<input
						v-model="manualInput"
						:placeholder="
							scanMode === 'normal'
								? '手动输入条码进行添加（支持产品码、米多码、箱码）'
								: '手动输入条码进行撤销'
						"
						class="manual-input"
						@confirm="handleManualInput"
						confirm-type="done"
						confirm-hold="true"
						type="text"
					/>
					<view class="input-btn" @click="handleManualInput">
						<text>{{ scanMode === "normal" ? "添加" : "撤销" }}</text>
					</view>
				</view>
			</view>

			<!-- 扫码结果提示 -->
			<view v-if="lastScanResult" class="scan-result" :class="lastScanResult.type">
				<uni-icons
					:type="lastScanResult.type === 'success' ? 'checkmarkempty' : 'closeempty'"
					size="16"
					:color="lastScanResult.type === 'success' ? '#059669' : '#DC2626'"
				></uni-icons>
				<text class="result-text">{{ lastScanResult.message }}</text>
			</view>
		</view>

		<!-- 统计信息 -->
		<view class="stats-card">
			<view class="stats-header">
				<view class="stats-title">
					<uni-icons type="bars" size="16" color="#2563EB"></uni-icons>
					<text>扫码统计</text>
				</view>
				<view class="stats-summary"> {{ scannedCount }} </view>
			</view>
			<view class="stats-content">
				<view class="stat-item">
					<text class="stat-label">整箱数</text>
					<text class="stat-value box-count">{{ statistics.boxCount }}</text>
				</view>
				<view class="stat-item">
					<text class="stat-label">散件数</text>
					<text class="stat-value single-count">{{ statistics.singleCount }}</text>
				</view>
				<view class="stat-item">
					<text class="stat-label">总数</text>
					<text class="stat-value total-count">{{ statistics.totalCount }}</text>
				</view>
			</view>
		</view>

		<!-- 扫码列表 -->
		<view class="scanned-list-container">
			<view class="list-header">
				<text class="list-title">已扫描商品列表</text>
				<view v-if="scannedItems.length > 0" class="list-actions">
					<text class="clear-btn" @click="clearAllScanned">清空全部</text>
				</view>
			</view>

			<view class="scanned-list">
				<template v-if="scannedItems.length > 0">
					<view
						v-for="(item, index) in scannedItems"
						:key="item.code"
						class="scanned-item"
					>
						<!-- 箱码显示 -->
						<view v-if="item.type === 'box'" class="box-item">
							<view class="box-header" @click="toggleBoxExpansion(index)">
								<view class="box-main-info">
									<view
										class="status-tag"
										:class="item.status === 1 ? 'packed' : 'unpacked'"
									>
										{{ item.status === 1 ? "整包" : "拆包" }}
									</view>
									<text class="code-value">{{ item.code }}</text>
									<text class="product-name">{{ item.productName }}</text>
									<text class="product-count"
										>{{ item.productCodes?.length || 0 }}件</text
									>
								</view>
								<view class="box-actions">
									<view class="expand-icon" :class="{ rotated: item.isExpanded }">
										<uni-icons
											type="right"
											size="14"
											color="#9CA3AF"
										></uni-icons>
									</view>
									<view class="remove-btn" @click.stop="removeItem(index)">
										<uni-icons
											type="trash"
											size="14"
											color="#DC2626"
										></uni-icons>
									</view>
								</view>
							</view>

							<!-- 箱内产品码列表 -->
							<view
								v-if="item.isExpanded && item.productCodes?.length"
								class="box-products"
							>
								<view class="products-header">
									<text class="products-title"
										>箱内产品码列表 ({{ item.productCodes.length }}件)</text
									>
								</view>
								<view class="products-grid">
									<view
										v-for="(code, pIndex) in item.productCodes"
										:key="code"
										class="product-code-item"
									>
										<text class="product-code-text">{{ code }}</text>
									</view>
								</view>
							</view>
						</view>

						<!-- 单独产品码显示 -->
						<view v-else class="single-product-item">
							<view class="single-main-info">
								<view class="status-tag single"> 散件 </view>
								<text class="code-value">{{ item.code }}</text>
								<text class="product-name">{{
									item.productName || "未知产品"
								}}</text>
							</view>
							<view class="remove-btn" @click="removeItem(index)">
								<uni-icons type="trash" size="14" color="#DC2626"></uni-icons>
							</view>
						</view>
					</view>
				</template>

				<!-- 空状态 -->
				<view v-else class="empty-state">
					<uni-icons type="scan" size="80" color="#D1D5DB"></uni-icons>
					<text class="empty-text">开始扫码添加商品</text>
					<text class="empty-desc">使用摄像头扫码或手动输入条码</text>
				</view>
			</view>
		</view>

		<!-- 底部操作按钮 -->
		<view class="bottom-actions">
			<view class="action-info">
				<text class="progress-text">已扫描: {{ scannedItems.length }} 项</text>
				<text class="total-text">总商品数: {{ statistics.totalCount }} 件</text>
			</view>
			<view class="action-buttons">
				<view class="btn btn-outline" @click="goBack">
					<uni-icons type="close" size="16" color="#6B7280"></uni-icons>
					<text>取消</text>
				</view>
				<view
					class="btn btn-primary"
					:class="{ disabled: scannedItems.length === 0 }"
					@click="confirmScan"
				>
					<uni-icons type="checkmarkempty" size="16" color="#fff"></uni-icons>
					<text>确认 ({{ scannedItems.length }})</text>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup lang="ts">
import ExperienceBar from "/@/components/experience-bar.vue";
/**
 * 扫码页面 - 重构版本
 * 对接真实后端接口，替换原有的模拟数据逻辑
 * 支持产品码和箱码的格式验证、校验位验证和状态检查
 */
import { ref, computed, onMounted } from "vue";
import { service } from "/@/cool";
import { useUserStore } from "/@/cool/store/user";
import { useCameraPermission } from "/@/hooks/useCameraPermission";
import { useH5Scanner, cameraErrorText } from "/@/hooks/useH5Scanner";
import { useCameraCollapse } from "/@/hooks/useCameraCollapse";
import {
	playSuccessFeedback,
	playErrorFeedback,
	unlockScanAudio,
	vibrate,
	isScanSoundEnabled,
	toggleScanSound,
} from "/@/hooks/useScanFeedback";

// 页面参数
const props = defineProps<{
	orderNumber?: string;
	dealerName?: string;
	dealerId?: number;
	outboundType?: number;
}>();

// 响应式数据
const scannedItems = ref<any[]>([]);
const manualInput = ref("");
const scanMode = ref<"normal" | "undo">("normal");
const lastScanResult = ref<{ type: "success" | "error"; message: string } | null>(null);
const totalExpected = ref<number | null>(null);
// 提示音开关（storage 持久化，全局生效，含验真页扫码）
const soundOn = ref(isScanSoundEnabled());
const user = useUserStore();

// 切换扫码提示音（关闭后仍保留振动反馈）
function onToggleSound() {
	soundOn.value = toggleScanSound();
	uni.showToast({
		title: soundOn.value ? "提示音已开启" : "提示音已关闭",
		icon: "none",
	});
	// 开启时给一声反馈，让用户立刻听到效果
	if (soundOn.value) {
		playSuccessFeedback();
	}
}

// 摄像头权限管理（用户拒绝后引导去设置页重新开启）
const { status, cameraAuthorized, requestCameraPermission } = useCameraPermission();

// H5：内嵌实时预览 + 连续扫码（hook 在非 H5 平台是 no-op 桩，不影响 App/小程序构建）
const h5 = useH5Scanner({
	containerId: "h5-scan-host",
	onDecode: (text: string) => {
		// 与 startAppScan/handleCameraScan 保持一致的行尾清理规则
		const cleanedCode = String(text)
			.trim()
			.replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
			if (cleanedCode) {
				handleScanResult(cleanedCode);
			}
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
	// "点击开启摄像头"是一次用户手势：趁机解锁 AudioContext，之后扫码才能出声
	unlockScanAudio();
	h5.start();
}

// 扫码防抖
const SCAN_DEBOUNCE_MS = 800; // 同一码值在800ms内忽略重复触发
let lastScannedCode = "";
let lastScanTime = 0;
// 页面参数
const orderNumber = ref("");
const dealerName = ref("");
const dealerId = ref<number>();
const outboundType = ref(0);

// 经销商品牌信息（仅接收方）
// 注意：品牌ID是字符串类型，如 ["1", "2", "3"]
const toDealerBrandIds = ref<string[]>([]);    // 接收经销商品牌列表
const isLoadingBrandInfo = ref(false);

// 获取用户信息

// 扫码数据缓存key
const getCacheKey = () => `outbound_scan_data_${orderNumber.value}`;

// 从缓存恢复扫码数据
function restoreScanDataFromCache() {
	if (!orderNumber.value) return;

	try {
		const cacheDataStr = uni.getStorageSync(getCacheKey());
		if (cacheDataStr) {
			const cacheData = JSON.parse(cacheDataStr);

			// 检查数据是否过期（24小时）
			const isExpired = Date.now() - cacheData.timestamp > 24 * 60 * 60 * 1000;

			if (!isExpired && cacheData.scannedGoods && cacheData.scannedGoods.length > 0) {
				// 由于现在使用统一格式，直接恢复数据，确保字段完整性
				scannedItems.value = cacheData.scannedGoods.map((item: any) => ({
					...item,
					isExpanded: false, // 确保展开状态重置
				}));
				console.log("从缓存恢复扫码数据:", scannedItems.value);

				return true; // 返回true表示成功恢复了数据
			}
		}
	} catch (error) {
		console.error("从缓存恢复扫码数据失败:", error);
	}

	return false; // 返回false表示没有恢复到数据
}

/**
 * 加载经销商品牌信息（仅加载接收方）
 * 在页面加载时预加载接收经销商的代理品牌列表
 */
async function loadDealerBrandInfo() {
	if (isLoadingBrandInfo.value) return;
	isLoadingBrandInfo.value = true;

	try {
		// 只获取接收经销商品牌信息
		if (dealerId.value) {
			const toDealer = await service.dealer.dealer.info({
				id: dealerId.value
			});
			// 注意：brandIds 是字符串数组，如 ["1", "2", "3"]
			toDealerBrandIds.value = toDealer.brandIds || [];

			console.log('接收经销商品牌信息加载完成', {
				to: toDealerBrandIds.value
			});
		}
	} catch (error) {
		console.error('加载经销商品牌信息失败:', error);
		// 失败时设置为空数组，不影响扫码功能
		toDealerBrandIds.value = [];
	} finally {
		isLoadingBrandInfo.value = false;
	}
}

// 计算属性 - 扫码统计
const statistics = computed(() => {
	let boxCount = 0;
	let singleCount = 0;
	let totalCount = 0;

	scannedItems.value.forEach((item) => {
		if (item.type === "box") {
			boxCount++;
			totalCount += item.productCodes?.length || 0;
		} else {
			// 不区分 source，米多码和普通产品码都算作散件
			singleCount++;
			totalCount++;
		}
	});

	return {
		boxCount,
		singleCount,
		totalCount,
	};
});

const scannedCount = computed(() => statistics.value.totalCount);

// 生成校验码（新标准）
function generateCheckDigit(code: string): string {
	const weights = [3, 5, 7, 9, 11, 13, 17];
	let sum = 0;

	for (let i = 0; i < code.length; i++) {
		let charValue = 0;
		const char = code.charAt(i);
		if (/[0-9]/.test(char)) {
			charValue = parseInt(char);
		} else if (/[A-Z]/.test(char)) {
			charValue = char.charCodeAt(0) - 55; // A=10, B=11, ..., Z=35
		}
		sum += charValue * weights[i % weights.length];
	}

	const checkValue = sum % 36;
	return checkValue < 10 ? checkValue.toString() : String.fromCharCode(checkValue + 55);
}

/**
 * 验证码格式（新标准）
 * @param code 要验证的码
 * @returns 验证结果对象
 */
function validateCodeFormat(code: string) {
	console.log("=== validateCodeFormat 开始验证 ===");
	console.log("输入码:", code);
	console.log("码长度:", code.length);
	console.log("码类型:", typeof code);
	console.log(
		"字符编码:",
		[...code].map((c) => c.charCodeAt(0))
	);

	// 再次清理输入（防御性编程）
	const cleanCode = code.trim().replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
	if (cleanCode !== code) {
		console.log("在验证函数中发现需要清理的字符，清理后:", cleanCode);
		code = cleanCode;
	}

	// 新产品码格式：1位字母 + 7位字母数字组合（包含校验位）
	const productCodePattern = /^[A-Z][0-9A-Z]{7}$/;
	// 米多码格式：8位纯数字 - 使用更严格的验证
	const miduoCodePattern = /^\d{8}$/;
	// 箱码格式：X + 年月日(6位) + 字母(2位) + 序列号(4位)
	const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/;

	console.log("=== 正则表达式测试结果 ===");
	const productTest = productCodePattern.test(code);
	const miduoTest = miduoCodePattern.test(code);
	const boxTest = boxCodePattern.test(code);

	console.log("产品码测试:", productTest, "正则:", productCodePattern.toString());
	console.log("米多码测试:", miduoTest, "正则:", miduoCodePattern.toString());
	console.log("箱码测试:", boxTest, "正则:", boxCodePattern.toString());

	// 米多码专项验证 - 更详细的调试
	if (code.length === 8) {
		console.log("=== 米多码专项验证（长度为8）===");
		const charAnalysis = [...code].map((char, i) => {
			const isDigit = /\d/.test(char);
			const charCode = char.charCodeAt(0);
			return {
				index: i,
				char: char,
				isDigit: isDigit,
				charCode: charCode,
				isValidDigit: charCode >= 48 && charCode <= 57, // ASCII 0-9
			};
		});

		console.log("逐字符分析:", charAnalysis);

		const allDigits = charAnalysis.every((c) => c.isValidDigit);
		console.log("所有字符都是数字:", allDigits);

		// 手动验证米多码
		const manualMiduoTest = /^[0-9]{8}$/.test(code);
		const strictMiduoTest = code.length === 8 && allDigits;

		console.log("手动米多码测试 /^[0-9]{8}$/:", manualMiduoTest);
		console.log("严格米多码测试 (长度+数字):", strictMiduoTest);

		if (strictMiduoTest) {
			console.log("✓ 米多码验证成功 (严格模式)");
			return { valid: true, type: "miduo", message: "米多码格式正确" };
		}
	}

	if (productTest) {
		// 产品码校验
		const codeWithoutCheck = code.slice(0, -1); // 前7位
		const providedCheck = code.slice(-1); // 最后一位校验码
		const calculatedCheck = generateCheckDigit(codeWithoutCheck);

		if (providedCheck === calculatedCheck) {
			console.log("✓ 产品码校验成功");
			return { valid: true, type: "product", message: "产品码格式正确" };
		} else {
			console.log("✗ 产品码校验失败");
			return {
				valid: false,
				type: "unknown",
				message: `产品码校验失败，计算得出的校验位应为: ${calculatedCheck}`,
			};
		}
	} else if (miduoTest) {
		// 标准米多码验证
		console.log("✓ 米多码验证成功 (标准模式)");
		return { valid: true, type: "miduo", message: "米多码格式正确" };
	} else if (boxTest) {
		// 箱码格式校验
		const dateStr = code.substring(1, 7); // 获取年月日部分
		const year = "20" + dateStr.substring(0, 2);
		const month = dateStr.substring(2, 4);
		const day = dateStr.substring(4, 6);

		// 验证日期是否有效
		const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		if (
			date.toString() === "Invalid Date" ||
			date.getFullYear() !== parseInt(year) ||
			date.getMonth() !== parseInt(month) - 1 ||
			date.getDate() !== parseInt(day)
		) {
			console.log("✗ 箱码日期无效");
			return { valid: false, type: "unknown", message: "箱码中的日期无效" };
		}

		console.log("✓ 箱码验证成功");
		return { valid: true, type: "box", message: "箱码格式正确" };
	}

	console.log("✗ 所有格式验证均失败");
	console.log("=== validateCodeFormat 结束 ===");
	return {
		valid: false,
		type: "unknown",
		message:
			"无效的码格式。支持的格式：\n" +
			"• 产品码：1位字母+7位字母数字组合（含校验位），如: A000001K\n" +
			"• 米多码：8位纯数字，如: 12345678\n" +
			"• 箱码：X+年月日(6位)+字母(2位)+序列号(4位)，如: X241210AC0125",
	};
}

/**
 * 检查产品品牌权限（仅检查接收方）
 * @param brandId 产品的品牌ID
 * @returns 检查结果
 */
function checkBrandPermission(brandId: number) {
	// 注意：toDealerBrandIds 是字符串数组，需要转换后比较
	const isToDealerAuthorized = toDealerBrandIds.value.map(String).includes(String(brandId));

	return {
		isToDealerAuthorized,
		needConfirm: !isToDealerAuthorized
	};
}

/**
 * 显示品牌确认弹窗
 * @param brandName 品牌名称
 * @returns Promise<boolean> 用户是否确认添加
 */
function showBrandConfirmDialog(brandName: string): Promise<boolean> {
	return new Promise((resolve) => {
		const message = `该产品属于「${brandName}」品牌，不在接收经销商的代理范围内。\n\n确定要添加吗？`;

		uni.showModal({
			title: '品牌权限提示',
			content: message,
			confirmText: '确定添加',
			cancelText: '取消',
			success: (res) => {
				resolve(res.confirm);
			},
			fail: () => {
				resolve(false); // 弹窗失败时默认取消
			}
		});
	});
}

// 播放成功音效（H5 合成提示音，小程序/App 走原生音频资源，详见 useScanFeedback）
function playSuccessSound() {
	try {
		playSuccessFeedback();
	} catch (error) {
		console.log("播放成功音效失败:", error);
	}
}

// 播放错误音效
function playErrorSound() {
	try {
		playErrorFeedback();
	} catch (error) {
		console.log("播放错误音效失败:", error);
	}
}

// 页面加载
onMounted(() => {
	// 获取用户信息

	// 获取页面参数
	const pages = getCurrentPages();
	const currentPage = pages[pages.length - 1] as any;
	const options = currentPage.options || {};

	console.log("扫码页面接收到的参数:", options);

	orderNumber.value = options.orderNumber || "";
	dealerName.value = decodeURIComponent(options.dealerName || "");
	dealerId.value = options.dealerId ? Number(options.dealerId) : undefined;
	outboundType.value = options.outboundType ? Number(options.outboundType) : 0;

	console.log("解析后的参数:", {
		orderNumber: orderNumber.value,
		dealerName: dealerName.value,
		dealerId: dealerId.value,
		outboundType: outboundType.value,
	});

	let dataRestored = false;

	// 处理已有的扫码数据（优先从URL参数获取）
	if (options.existingData) {
		try {
			console.log("原始existingData:", options.existingData);
			const existingItems = JSON.parse(decodeURIComponent(options.existingData));
			console.log("解析后的existingItems:", existingItems);

			if (existingItems && existingItems.length > 0) {
				// 由于现在使用统一格式，直接使用数据，只需确保展开状态重置
				scannedItems.value = existingItems.map((item: any) => ({
					...item,
					isExpanded: false, // 确保展开状态重置
				}));

				console.log("从URL参数恢复扫码数据:", scannedItems.value);
				dataRestored = true;

				// 显示恢复数据的提示
				setTimeout(() => {
					showScanResult(
						"success",
						`已恢复 ${existingItems.length} 项扫码记录，可继续扫码`
					);
				}, 500);
			}
		} catch (error) {
			console.error("解析URL参数中的扫码数据失败:", error);
			uni.showToast({
				title: "恢复扫码数据失败",
				icon: "none",
			});
		}
	}

	// 如果URL参数中没有数据，尝试从缓存恢复
	if (!dataRestored) {
		const cacheRestored = restoreScanDataFromCache();
		if (cacheRestored) {
			setTimeout(() => {
				showScanResult(
					"success",
					`从缓存恢复 ${scannedItems.value.length} 项扫码记录，可继续扫码`
				);
			}, 500);
		}
	}

	// 加载经销商品牌信息
	loadDealerBrandInfo();

	// #ifndef APP-PLUS || H5
	// 请求摄像头权限（被拒后自动引导用户去设置页重新开启）
	// App端由 uni.scanCode 调起原生扫码时自行申请权限，无需提前弹框
	// H5 权限由 useH5Scanner 在点击开启时由浏览器弹框处理
	requestCameraPermission();
	// #endif
});

// 设置扫码模式
function setScanMode(mode: "normal" | "undo") {
	scanMode.value = mode;
	manualInput.value = "";
	lastScanResult.value = null;
}

// App端：调起原生扫码界面（<camera> 组件在 App 端不支持）
function startAppScan() {
	uni.scanCode({
		onlyFromCamera: true,
		scanType: ["barCode", "qrCode"],
		success: (res) => {
			// 清理码值，与 handleCameraScan 保持一致的清理规则
			const cleanedCode = (res.result || "")
				.trim()
				.replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
			if (cleanedCode) {
				handleScanResult(cleanedCode);
			}
		},
		fail: (err: any) => {
			// 用户主动取消返回不提示
			if (!/cancel/i.test(err?.errMsg || "")) {
				uni.showToast({ title: "扫码失败，请重试", icon: "none" });
			}
		},
	});
}

// 摄像头扫码处理
function handleCameraScan(e: any) {
	console.log("摄像头扫码结果:", e.detail);
	if (e.detail && e.detail.result) {
		// 清理码值，去除空格和不可见字符
		const cleanedCode = (e.detail.result as string).trim().replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
		handleScanResult(cleanedCode);
	}
}

// 摄像头错误处理
function handleCameraError(e: any) {
	console.error("摄像头错误:", e.detail);

	// 摄像头启动失败通常是因为权限未开启，主动引导用户重新授权/去设置
	if (!cameraAuthorized.value) {
		requestCameraPermission();
		return;
	}

	uni.showToast({
		title: "摄像头启动失败",
		icon: "none",
	});
}

// 手动输入处理（回车提交/扫码枪连扫也走这里，confirm 事件优先取 e.detail.value 防竞态）
function handleManualInput(e?: any) {
	// 手动输入也属于用户手势：解锁 AudioContext，保证未开启摄像头时也有提示音
	unlockScanAudio();
	// 深度清理输入值，去除所有可能的干扰字符
	const rawInput = e?.detail?.value ?? e?.value ?? manualInput.value;
	let cleanedInput = rawInput;

	// 第一步：基础清理
	cleanedInput = cleanedInput.trim();

	// 第二步：去除所有空白字符和不可见字符
	cleanedInput = cleanedInput.replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");

	// 第三步：去除可能的BOM标记和其他隐藏字符
	cleanedInput = cleanedInput.replace(/[\u200B-\u200D\uFEFF]/g, "");

	console.log("输入清理过程:", {
		original: rawInput,
		originalLength: rawInput.length,
		cleaned: cleanedInput,
		cleanedLength: cleanedInput.length,
		originalBytes: [...rawInput].map((c) => c.charCodeAt(0)),
		cleanedBytes: [...cleanedInput].map((c) => c.charCodeAt(0)),
	});

	if (!cleanedInput) {
		uni.showToast({
			title: "请输入条码",
			icon: "none",
		});
		return;
	}

	console.log("手动输入的码值:", cleanedInput);
	handleScanResult(cleanedInput);
	manualInput.value = "";
}

// 扫码结果处理
function handleScanResult(code: string) {
	// 扫码防抖：同一码值在短时间内重复触发时忽略
	const now = Date.now();
	if (code === lastScannedCode && now - lastScanTime < SCAN_DEBOUNCE_MS) {
		console.log(`扫码防抖: 忽略重复码 ${code}，距上次扫描仅 ${now - lastScanTime}ms`);
		return;
	}
	lastScannedCode = code;
	lastScanTime = now;

	console.log("扫码结果处理:", code, "模式:", scanMode.value);
	if (scanMode.value === "undo") {
		handleUndoScan(code);
	} else {
		handleNormalScan(code);
	}
}

// 正常扫码处理
async function handleNormalScan(code: string) {
	// 深度清理输入的码值，去除所有可能的干扰字符
	code = code.trim();
	code = code.replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
	code = code.replace(/[\u200B-\u200D\uFEFF]/g, "");

	console.log("清理后的码值:", code, "长度:", code.length);

	// 检查是否已扫描过
	if (scannedItems.value.some((item) => item.code === code)) {
		showScanResult("error", `码 ${code} 已扫描`);
		playErrorSound();
		return;
	}

	// 检查是否在已扫描的箱子中
	const isInBox = scannedItems.value.some((item) => {
		if (item.type === "box" && item.productCodes) {
			return item.productCodes.some((product: string) => product === code);
		}
		return false;
	});

	if (isInBox) {
		showScanResult("error", `码 ${code} 已在箱内`);
		playErrorSound();
		return;
	}

	// 验证码格式（使用新的统一验证函数）
	const validation = validateCodeFormat(code);

	if (!validation.valid) {
		showScanResult("error", validation.message);
		playErrorSound();
		return;
	}

	const codeType = validation.type;
	// 根据类型确定source
	const source = codeType === "miduo" ? "miduo" : "normal";

	try {
		// 调用后端接口获取码信息
		if (codeType === "miduo") {
			// 处理米多码 - 使用通用的码查询接口
			const codeInfo = await service.itemcode.code.getInfoByCode({
				code: code,
				source: "miduo",
			});
			if (!codeInfo) {
				throw new Error("未找到该米多码信息");
			}
			if (codeInfo.isSold) {
				throw new Error("该米多码已售出，无法添加");
			}
			if (codeInfo.isQualityIssue && outboundType.value !== 1) {
				throw new Error("该米多码为质量问题货品，仅可退货");
			}
			if (codeInfo.transferStatus === 1) {
				throw new Error("该米多码在流转中，无法添加");
			}
			if (codeInfo.exceptionPending === 1) {
				throw new Error("该米多码处于收货异常挂起状态，无法添加");
			}
			console.log(codeInfo.currentDealerId, user.info?.admin.dealerId);
			if (codeInfo.currentDealerId !== user.info?.admin.dealerId) {
				throw new Error("该米多码不在本经销商，无法添加");
			}

			// 品牌权限检查
			if (codeInfo.brandId) {
				const brandCheck = checkBrandPermission(codeInfo.brandId);
				if (brandCheck.needConfirm) {
					const userConfirmed = await showBrandConfirmDialog(
						codeInfo.brandName || '未知品牌'
					);
					if (!userConfirmed) {
						showScanResult("error", `已取消添加 ${code}`);
						playErrorSound();
						return;
					}
				}
			}

			// 二次检查重复（防止异步竞态导致重复扫码）
			if (scannedItems.value.some((item) => item.code === code)) {
				showScanResult("error", `码 ${code} 已扫描`);
				playErrorSound();
				return;
			}

			// 按照指定格式组织米多码数据
			scannedItems.value.push({
				code: code,
				type: "product", // 米多码的type应该是product
				productId: codeInfo.productId,
				productName: codeInfo.productName,
				catNumber: codeInfo.catNumber, // 添加货号字段
				source: "miduo", // source字段为miduo
				isMiduo: true, // 标识为米多码
			});

			showScanResult("success", `米多码 ${code} 添加成功`);
			playSuccessSound();
		} else if (codeType === "box") {
			// 如果是箱码，获取箱内产品列表
			const packlog = await service.itemcode.packlog.getInfoByBoxCode({ boxCode: code });
			if (!packlog || !packlog.productCodes?.length) {
				throw new Error("该箱码未关联任何产品");
			}
			if (packlog.status === 0) {
				throw new Error("该箱码未确认入库");
			}
			if (packlog.status === 2) {
				throw new Error("人工撤销该装箱，无法入库");
			}
			if (packlog.status === 3) {
				throw new Error("该箱装箱失败无法入库");
			}

			// 优先检查拆箱状态，因为这是更具体的状态
			if (packlog.packStatus === 2) {
				throw new Error("该箱码已拆箱，不能整箱扫码");
			}

			// 检查在途状态
			if (packlog.transferStatus === 1) {
				throw new Error("该箱码正在流转中，无法重复出库");
			}

			// 收货异常挂起的箱无法添加（整箱被连码挂起）
			if (packlog.exceptionPending === 1) {
				throw new Error("该箱码处于收货异常挂起状态，无法添加");
			}

			// 品牌权限检查（箱码本身包含品牌信息）
			if (packlog.brandId) {
				const brandCheck = checkBrandPermission(packlog.brandId);
				if (brandCheck.needConfirm) {
					const userConfirmed = await showBrandConfirmDialog(
						packlog.brandName || '未知品牌'
					);
					if (!userConfirmed) {
						showScanResult("error", `已取消添加 ${code}`);
						playErrorSound();
						return;
					}
				}
			}

			// 检查箱内产品码是否已作为散件扫描
			const conflictProducts: string[] = [];

			packlog.productCodes.forEach((productCode: string) => {
				// 检查是否已作为散件扫描
				const existingIndex = scannedItems.value.findIndex(
					(item) => item.type === "product" && item.code === productCode
				);

				if (existingIndex !== -1) {
					conflictProducts.push(productCode);
					// 移除已扫描的散件
					scannedItems.value.splice(existingIndex, 1);
				}
			});

			// 如果有冲突的产品码，给出提示
			if (conflictProducts.length > 0) {
				showScanResult(
					"success",
					`箱码 ${code} 中有 ${conflictProducts.length} 个产品码之前已作为散件扫描，已自动合并到整箱中`
				);
			} else {
				showScanResult(
					"success",
					`箱码 ${code} 添加成功，包含 ${packlog.productCodes?.length || 0} 件`
				);
			}

			// 二次检查重复（防止异步竞态导致重复扫码）
			if (scannedItems.value.some((item) => item.code === code)) {
				showScanResult("error", `码 ${code} 已扫描`);
				playErrorSound();
				return;
			}

			// 按照指定格式组织箱码数据
			scannedItems.value.push({
				code: code,
				type: "box",
				status: packlog.status,
				packlogId: packlog.id,
				productId: packlog.productId,
				productName: packlog.productName || "未命名箱码",
				catNumber: packlog.catNumber, // 添加货号字段
				productCodes: packlog.productCodes,
				isExpanded: false,
			});

			playSuccessSound();
		} else if (codeType === "product") {
			const codeInfo = await service.itemcode.code.getInfoByCode({
				code: code,
				source: source,
			});
			if (!codeInfo) {
				throw new Error("未找到该码信息");
			}
			if (codeInfo.isSold) {
				throw new Error("该产品码已售出，无法添加");
			}
			if (codeInfo.isQualityIssue && outboundType.value !== 1) {
				throw new Error("该产品码为质量问题货品，仅可退货");
			}
			if (codeInfo.transferStatus === 1) {
				throw new Error("该产品码在流转中，无法添加");
			}
			// 收货异常挂起的码无法添加
			if (codeInfo.exceptionPending === 1) {
				throw new Error("该产品码处于收货异常挂起状态，无法添加");
			}
			// 发箱内码（散件）：所属整箱若处于收货异常挂起，同样无法添加
			if (codeInfo.relatedBoxCode) {
				const relatedPacklog = await service.itemcode.packlog.getInfoByBoxCode({
					boxCode: codeInfo.relatedBoxCode,
				});
				if (relatedPacklog && relatedPacklog.exceptionPending === 1) {
					throw new Error(
						`所属箱码${codeInfo.relatedBoxCode}处于收货异常挂起状态，无法添加`
					);
				}
			}
			if (codeInfo.currentDealerId !== user.info?.admin?.dealerId) {
				throw new Error("该产品码不在本经销商，无法添加");
			}

			// 品牌权限检查
			if (codeInfo.brandId) {
				const brandCheck = checkBrandPermission(codeInfo.brandId);
				if (brandCheck.needConfirm) {
					const userConfirmed = await showBrandConfirmDialog(
						codeInfo.brandName || '未知品牌'
					);
					if (!userConfirmed) {
						showScanResult("error", `已取消添加 ${code}`);
						playErrorSound();
						return;
					}
				}
			}

			// 二次检查重复（防止异步竞态导致重复扫码）
			if (scannedItems.value.some((item) => item.code === code)) {
				showScanResult("error", `码 ${code} 已扫描`);
				playErrorSound();
				return;
			}

			// 按照指定格式组织产品码数据
			scannedItems.value.push({
				code: code,
				type: "product",
				productId: codeInfo.productId,
				productName: codeInfo.productName,
				catNumber: codeInfo.catNumber, // 添加货号字段
				source: codeInfo.source || source,
			});

			showScanResult(
				"success",
				`${source === "miduo" ? "米多码" : "产品码"} ${code} 添加成功`
			);
			playSuccessSound();
		}
	} catch (error: any) {
		console.error("扫码处理失败:", error);
		// 区分服务/网络异常与业务错误，给出更具体的提示（参考 OutboundPanel）
		if (isNetworkError(error)) {
			// 服务/网络异常：后端未返回有效业务响应（多为 502 网关错误），给出可操作性提示
			showScanResult(
				"error",
				`处理码 ${code} 失败：服务或网络异常，请确认网络正常、后端服务已启动后重试。`
			);
		} else {
			// 业务错误：直接透出后端返回的具体原因
			showScanResult("error", `处理码 ${code} 失败：${error.message || "请稍后重试"}`);
		}
		playErrorSound();
	}
}

// 撤销扫码处理
function handleUndoScan(code: string) {
	// 深度清理输入的码值，去除所有可能的干扰字符
	code = code.trim();
	code = code.replace(/[\s\r\n\t\u00A0\u2000-\u200B\u2028\u2029\uFEFF]/g, "");
	code = code.replace(/[\u200B-\u200D\uFEFF]/g, "");

	if (scannedItems.value.length === 0) {
		showScanResult("error", "没有可撤销的扫码记录");
		playErrorSound();
		return;
	}

	// 查找要撤销的项目
	let foundIndex = -1;
	let foundType = "";
	let foundInBox = false;
	let boxIndex = -1;
	let productIndex = -1;

	// 首先检查是否是直接扫描的箱码或产品码
	foundIndex = scannedItems.value.findIndex((item) => item.code === code);

	if (foundIndex !== -1) {
		foundType = scannedItems.value[foundIndex].type;
	} else {
		// 检查是否是箱内的产品码
		for (let i = 0; i < scannedItems.value.length; i++) {
			const item = scannedItems.value[i];
			if (item.type === "box" && item.productCodes) {
				const pIndex = item.productCodes.findIndex((pCode: string) => pCode === code);
				if (pIndex !== -1) {
					foundInBox = true;
					boxIndex = i;
					productIndex = pIndex;
					foundType = "product-in-box";
					break;
				}
			}
		}
	}

	if (foundIndex === -1 && !foundInBox) {
		showScanResult("error", `未找到码 ${code}，无法撤销`);
		playErrorSound();
		return;
	}

	try {
		if (foundInBox) {
			// 从箱内移除单个产品码
			const boxItem = scannedItems.value[boxIndex];
			boxItem.productCodes.splice(productIndex, 1);

			// 如果箱子变空了，移除整个箱子
			if (boxItem.productCodes.length === 0) {
				scannedItems.value.splice(boxIndex, 1);
				showScanResult(
					"success",
					`箱码 ${boxItem.code} 已完全撤销（箱内产品码已全部移除）`
				);
			} else {
				// 箱子还有剩余产品，将状态改为拆包状态
				boxItem.status = 2;
				showScanResult(
					"success",
					`产品码 ${code} 已从箱码 ${boxItem.code} 中撤销，箱码已变为拆包状态`
				);
			}
		} else {
			// 直接移除整个项目
			const removedItem = scannedItems.value[foundIndex];
			scannedItems.value.splice(foundIndex, 1);

			if (foundType === "box") {
				showScanResult(
					"success",
					`箱码 ${code} 已撤销（包含 ${removedItem.productCodes?.length || 0} 个产品码）`
				);
			} else if (removedItem.isMiduo) {
				// 修改判断条件
				showScanResult("success", `米多码 ${code} 已撤销`);
			} else {
				showScanResult("success", `产品码 ${code} 已撤销`);
			}
		}

		playSuccessSound();
	} catch (error: any) {
		console.error("撤销扫码失败:", error);
		if (isNetworkError(error)) {
			showScanResult(
				"error",
				`撤销码 ${code} 失败：服务或网络异常，请确认网络正常、后端服务已启动后重试。`
			);
		} else {
			showScanResult("error", `撤销码 ${code} 失败: ${error.message || "请稍后重试"}`);
		}
		playErrorSound();
	}
}

// 判断错误是否为服务/网络层异常（参考 OutboundPanel 的 isNetworkError 处理方式）
// 这类错误并非业务校验失败，而是后端服务或网络不可用，应给出可操作性提示
function isNetworkError(error: any): boolean {
	if (!error) return false;
	// request.ts 会为 5xx/网关错误标记 type === "network"
	if (error.type === "network") return true;

	const errorMessage = String(error.message || error || "");
	const keywords = [
		"服务异常",
		"网络错误",
		"network error",
		"timeout",
		"超时",
		"connection",
		"request failed",
		"服务器连接失败",
		"连接超时",
		"请求超时",
		"fail",
	];
	return keywords.some((keyword) =>
		errorMessage.toLowerCase().includes(keyword.toLowerCase())
	);
}

// 显示扫码结果
function showScanResult(type: "success" | "error", message: string) {
	lastScanResult.value = { type, message };

	// 播放提示音
	if (type === "success") {
		vibrate("light");
	}

	// 3秒后自动清除
	setTimeout(() => {
		lastScanResult.value = null;
	}, 3000);
}

// 切换箱码展开状态
function toggleBoxExpansion(index: number) {
	const item = scannedItems.value[index];
	if (item && item.type === "box") {
		item.isExpanded = !item.isExpanded;
	}
}

// 移除单个项目
function removeItem(index: number) {
	scannedItems.value.splice(index, 1);
}

// 清空所有扫码项
function clearAllScanned() {
	uni.showModal({
		title: "确认清空",
		content: "确定要清空所有已扫描的商品吗？",
		success: (res) => {
			if (res.confirm) {
				scannedItems.value = [];
				lastScanResult.value = null;
				uni.showToast({
					title: "已清空",
					icon: "success",
				});
			}
		},
	});
}

// 确认扫码
function confirmScan() {
	if (scannedItems.value.length === 0) {
		uni.showToast({
			title: "请先扫描商品",
			icon: "none",
		});
		return;
	}

	// 将扫码结果传递给上一页面
	const pages = getCurrentPages();
	const prevPage = pages[pages.length - 2] as any;

	if (prevPage) {
		// 确保能够访问到上一页面的实例
		const prevPageVm = prevPage.$vm || prevPage;

		// 直接设置数据
		if (prevPageVm) {
			prevPageVm.scannedItems = scannedItems.value;
			prevPageVm.statistics = statistics.value;

			// 触发上一页面的数据更新方法（如果存在）
			if (typeof prevPageVm.onScanReturn === "function") {
				prevPageVm.onScanReturn(scannedItems.value, statistics.value);
			}

			console.log("扫码数据已传递给上一页面:", {
				scannedItems: scannedItems.value,
				statistics: statistics.value,
			});
		} else {
			console.error("无法访问上一页面实例");
		}
	} else {
		console.error("无法获取上一页面");
	}

	// 显示成功消息
	uni.showToast({
		title: `已添加${statistics.value.totalCount}件商品`,
		icon: "success",
	});

	// 延迟返回，让用户看到成功消息
	setTimeout(() => {
		uni.navigateBack();
	}, 1000);
}

// 返回上一页
function goBack() {
	if (scannedItems.value.length > 0) {
		uni.showModal({
			title: "确认返回",
			content: "当前有已扫描的商品，确定要返回吗？",
			success: (res) => {
				if (res.confirm) {
					uni.navigateBack();
				}
			},
		});
	} else {
		uni.navigateBack();
	}
}
</script>

<style lang="scss" scoped>
.scan-page {
	min-height: 100vh;
	background: #f8fafc;
	padding-bottom: 200rpx;
}

// 顶部导航栏
.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20rpx 32rpx;
	background: white;
	border-bottom: 1px solid #f0f0f0;
	position: sticky;
	top: 0;
	z-index: 100;

	.header-left {
		width: 48rpx;
		height: 48rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
	}

	.header-title {
		font-size: 36rpx;
		font-weight: bold;
		color: #333;
	}

	.header-right {
		.header-stats {
			font-size: 24rpx;
			color: #2563eb;
			background: #eff6ff;
			padding: 8rpx 16rpx;
			border-radius: 12rpx;
			font-weight: 500;
		}
	}
}

// 基本信息卡片
.info-card {
	margin: 24rpx;
	background: #ffffff;
	border-radius: 12rpx;
	border: 1px solid #e5e7eb;
	overflow: hidden;
	box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);

	.card-header {
		padding: 24rpx;
		display: flex;
		align-items: center;
		justify-content: space-between;
		color: white;
		font-weight: 600;

		&.normal-mode {
			background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
		}

		&.return-mode {
			background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
		}

		.header-title {
			font-size: 28rpx;
		}

		.mode-tag {
			padding: 8rpx 16rpx;
			border-radius: 12rpx;
			font-size: 20rpx;
			font-weight: 500;

			&.normal-tag {
				background: rgba(255, 255, 255, 0.2);
				color: white;
			}

			&.return-tag {
				background: rgba(255, 255, 255, 0.2);
				color: white;
			}
		}
	}

	.card-content {
		padding: 24rpx;

		.info-row {
			display: flex;
			align-items: center;
			margin-bottom: 16rpx;

			&:last-child {
				margin-bottom: 0;
			}

			.info-label {
				font-size: 24rpx;
				color: #6b7280;
				width: 140rpx;
				flex-shrink: 0;
			}

			.info-value {
				font-size: 24rpx;
				color: #374151;
				font-weight: 500;
				flex: 1;
			}
		}
	}
}

// 扫码操作区域
.scan-section {
	margin: 0 24rpx 24rpx;

	.mode-switch {
		background: #ffffff;
		border-radius: 12rpx;
		padding: 20rpx;
		margin-bottom: 16rpx;
		border: 1px solid #e5e7eb;
		display: flex;
		align-items: center;
		gap: 20rpx;

		.mode-switch-main {
			flex: 1;
			display: flex;
			align-items: center;
			gap: 20rpx;
		}

		.mode-label {
			font-size: 24rpx;
			color: #374151;
			font-weight: 500;
		}

		.mode-buttons {
			display: flex;
			gap: 12rpx;

			.mode-btn {
				display: flex;
				align-items: center;
				gap: 8rpx;
				padding: 12rpx 20rpx;
				border-radius: 8rpx;
				font-size: 22rpx;
				font-weight: 500;
				transition: all 0.2s ease;

				&:not(.active) {
					background: #f3f4f6;
					color: #6b7280;
				}

				&.active {
					background: #2563eb;
					color: white;
				}
			}
		}

		.sound-toggle {
			display: flex;
			align-items: center;
			gap: 6rpx;
			padding: 12rpx 16rpx;
			border-radius: 8rpx;
			background: #eff6ff;
			flex-shrink: 0;

			.sound-toggle-text {
				font-size: 22rpx;
				font-weight: 500;
				color: #2563eb;
			}

			&.off {
				background: #f3f4f6;

				.sound-toggle-text {
					color: #94a3b8;
				}
			}
		}
	}

	.camera-container {
		position: relative;
		width: 100%;
		height: 400rpx;
		background: #000000;
		border-radius: 12rpx;
		overflow: hidden;
		margin-bottom: 16rpx;

		.camera-view {
			width: 100%;
			height: 100%;
		}

		// H5：内嵌实时预览 + 连续扫码（<camera> 组件 H5 不可用）
		.h5-camera {
			position: relative;
			width: 100%;
			height: 100%;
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

			.scan-tips-sub {
				margin-top: 16rpx;
				color: rgba(255, 255, 255, 0.7);
				font-size: 22rpx;
				text-align: center;
			}

			// 运行中扫描框覆盖层（复用 .scan-overlay 定位；事件穿透避免挡住预览）
			.h5-overlay {
				pointer-events: none;
				z-index: 1;
			}
		}

		// App端：原生扫码入口（<camera> 组件在 App 端不支持）
		.app-scan-entry {
			width: 100%;
			height: 100%;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;

			.scan-frame {
				position: relative;
				width: 400rpx;
				height: 150rpx;
				border: 2rpx solid rgba(255, 255, 255, 0.3);

				.scan-corner {
					position: absolute;
					width: 40rpx;
					height: 40rpx;
					border: 4rpx solid #2563eb;

					&.scan-corner-tl {
						top: -4rpx;
						left: -4rpx;
						border-right: none;
						border-bottom: none;
					}

					&.scan-corner-tr {
						top: -4rpx;
						right: -4rpx;
						border-left: none;
						border-bottom: none;
					}

					&.scan-corner-bl {
						bottom: -4rpx;
						left: -4rpx;
						border-right: none;
						border-top: none;
					}

					&.scan-corner-br {
						bottom: -4rpx;
						right: -4rpx;
						border-left: none;
						border-top: none;
					}
				}
			}

			.scan-tips {
				margin-top: 40rpx;
				color: #ffffff;
				font-size: 24rpx;
				text-align: center;
				background: rgba(0, 0, 0, 0.6);
				padding: 16rpx 32rpx;
				border-radius: 12rpx;
			}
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
				position: relative;
				width: 400rpx;
				height: 150rpx;
				border: 2rpx solid rgba(255, 255, 255, 0.3);

				.scan-corner {
					position: absolute;
					width: 40rpx;
					height: 40rpx;
					border: 4rpx solid #2563eb;

					&.scan-corner-tl {
						top: -4rpx;
						left: -4rpx;
						border-right: none;
						border-bottom: none;
					}

					&.scan-corner-tr {
						top: -4rpx;
						right: -4rpx;
						border-left: none;
						border-bottom: none;
					}

					&.scan-corner-bl {
						bottom: -4rpx;
						left: -4rpx;
						border-right: none;
						border-top: none;
					}

					&.scan-corner-br {
						bottom: -4rpx;
						right: -4rpx;
						border-left: none;
						border-top: none;
					}
				}
			}

			.scan-tips {
				margin-top: 40rpx;
				color: #ffffff;
				font-size: 24rpx;
				text-align: center;
				background: rgba(0, 0, 0, 0.6);
				padding: 16rpx 32rpx;
				border-radius: 12rpx;
			}
		}
	}

	.input-section {
		background: #ffffff;
		border-radius: 12rpx;
		padding: 20rpx;
		border: 1px solid #e5e7eb;
		margin-bottom: 16rpx;

		.input-wrapper {
			display: flex;
			align-items: center;
			background: #f9fafb;
			border-radius: 8rpx;
			padding: 0 16rpx;
			height: 80rpx;
			border: 1px solid #e5e7eb;

			.manual-input {
				flex: 1;
				font-size: 26rpx;
				color: #374151;
				background: transparent;
				border: none;
				outline: none;

				&::placeholder {
					color: #9ca3af;
				}
			}

			.input-btn {
				background: #2563eb;
				color: #ffffff;
				border: none;
				padding: 16rpx 24rpx;
				border-radius: 8rpx;
				font-size: 24rpx;
				font-weight: 500;
				margin-left: 16rpx;
				transition: all 0.2s ease;

				&:active {
					background: #1d4ed8;
					transform: scale(0.95);
				}
			}
		}
	}

	.format-tips {
		margin-top: 12rpx;
		padding: 8rpx 16rpx;
		background: #fef3c7;
		border-radius: 6rpx;
		border: 1px solid #f59e0b;

		.tips-text {
			font-size: 20rpx;
			color: #92400e;
			line-height: 1.4;
		}
	}

	.scan-result {
		background: #f9fafb;
		border-radius: 8rpx;
		padding: 16rpx;
		display: flex;
		align-items: center;
		gap: 12rpx;
		border: 1px solid #e5e7eb;

		.result-text {
			font-size: 24rpx;
			color: #374151;
		}

		&.success {
			background: #d1fae5;
			border-color: #a7f3d0;
		}

		&.error {
			background: #fee2e2;
			border-color: #fecaca;
		}
	}
}

// 统计卡片
.stats-card {
	margin: 0 24rpx 24rpx;
	background: #ffffff;
	border-radius: 12rpx;
	border: 1px solid #e5e7eb;
	overflow: hidden;

	.stats-header {
		padding: 24rpx;
		border-bottom: 1px solid #f3f4f6;
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: #fafbfc;

		.stats-title {
			display: flex;
			align-items: center;
			gap: 8rpx;
			font-size: 28rpx;
			font-weight: 600;
			color: #374151;
		}

		.stats-summary {
			font-size: 22rpx;
			color: #059669;
			background: #d1fae5;
			padding: 8rpx 16rpx;
			border-radius: 8rpx;
			font-weight: 600;
		}
	}

	.stats-content {
		padding: 24rpx;
		display: flex;
		justify-content: space-around;

		.stat-item {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 8rpx;

			.stat-label {
				font-size: 22rpx;
				color: #6b7280;
			}

			.stat-value {
				font-size: 28rpx;
				font-weight: 600;

				&.single-count {
					color: #2563eb;
				}

				&.box-count {
					color: #059669;
				}

				&.total-count {
					color: #dc2626;
				}
			}
		}
	}
}

// 扫码列表
.scanned-list-container {
	margin: 0 24rpx 40rpx;

	.list-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16rpx;
		padding: 0 8rpx;

		.list-title {
			font-size: 28rpx;
			font-weight: 600;
			color: #374151;
		}

		.list-actions {
			.clear-btn {
				font-size: 24rpx;
				color: #dc2626;
				padding: 8rpx 16rpx;
				border-radius: 6rpx;
				background: #fee2e2;
			}
		}
	}

	.scanned-list {
		background: #ffffff;
		border-radius: 12rpx;
		border: 1px solid #e5e7eb;
		overflow: hidden;
		margin-bottom: 40rpx;

		.scanned-item {
			border-bottom: 1px solid #f3f4f6;

			&:last-child {
				border-bottom: none;
			}
		}
	}
}

// 箱码项样式
.box-item {
	.box-header {
		padding: 20rpx;
		background: #fafbfc;
		display: flex;
		align-items: center;
		justify-content: space-between;

		.box-main-info {
			flex: 1;
			display: flex;
			align-items: center;
			gap: 12rpx;

			.status-tag {
				padding: 6rpx 12rpx;
				border-radius: 6rpx;
				font-size: 20rpx;
				font-weight: 600;
				flex-shrink: 0;

				&.packed {
					background: #d1fae5;
					color: #059669;
				}

				&.unpacked {
					background: #fef3c7;
					color: #d97706;
				}
			}

			.code-value {
				font-family: monospace;
				font-size: 22rpx;
				color: #374151;
				font-weight: 500;
				background: #f3f4f6;
				padding: 6rpx 8rpx;
				border-radius: 4rpx;
				flex-shrink: 0;
			}

			.product-name {
				font-size: 24rpx;
				color: #374151;
				flex: 1;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}

			.product-count {
				font-size: 20rpx;
				color: #2563eb;
				background: #eff6ff;
				padding: 4rpx 8rpx;
				border-radius: 4rpx;
				font-weight: 500;
				flex-shrink: 0;
			}
		}

		.box-actions {
			display: flex;
			align-items: center;
			gap: 16rpx;

			.expand-icon {
				width: 32rpx;
				height: 32rpx;
				display: flex;
				align-items: center;
				justify-content: center;
				transition: transform 0.2s ease;

				&.rotated {
					transform: rotate(90deg);
				}
			}

			.remove-btn {
				width: 32rpx;
				height: 32rpx;
				display: flex;
				align-items: center;
				justify-content: center;
			}
		}
	}

	.box-products {
		padding: 20rpx;
		background: #f0fdf4;

		.products-header {
			margin-bottom: 16rpx;
			padding-bottom: 12rpx;
			border-bottom: 1px solid #e5e7eb;

			.products-title {
				font-size: 22rpx;
				color: #6b7280;
				font-weight: 500;
			}
		}

		.products-grid {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(200rpx, 1fr));
			gap: 8rpx;

			.product-code-item {
				background: #ffffff;
				padding: 12rpx;
				border-radius: 6rpx;
				border: 1px solid #e5e7eb;

				.product-code-text {
					font-family: monospace;
					font-size: 20rpx;
					color: #374151;
					font-weight: 400;
				}
			}
		}
	}
}

// 单独产品码样式
.single-product-item {
	padding: 20rpx;
	display: flex;
	align-items: center;
	justify-content: space-between;
	background: #fafbfc;

	.single-main-info {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 12rpx;

		.status-tag {
			padding: 6rpx 12rpx;
			border-radius: 6rpx;
			font-size: 20rpx;
			font-weight: 600;
			flex-shrink: 0;

			&.single {
				background: #eff6ff;
				color: #2563eb;
			}
		}

		.code-value {
			font-family: monospace;
			font-size: 22rpx;
			color: #374151;
			font-weight: 500;
			background: #f3f4f6;
			padding: 6rpx 8rpx;
			border-radius: 4rpx;
			flex-shrink: 0;
		}

		.product-name {
			font-size: 24rpx;
			color: #374151;
			flex: 1;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.remove-btn {
		width: 32rpx;
		height: 32rpx;
		display: flex;
		align-items: center;
		justify-content: center;
	}
}

// 空状态
.empty-state {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 80rpx 40rpx;

	.empty-text {
		font-size: 28rpx;
		color: #9ca3af;
		margin: 20rpx 0 8rpx;
		font-weight: 500;
	}

	.empty-desc {
		font-size: 24rpx;
		color: #d1d5db;
	}
}

// 底部操作按钮
.bottom-actions {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	padding: 20rpx 24rpx calc(20rpx + env(safe-area-inset-bottom));
	background: #ffffff;
	border-top: 1px solid #e5e7eb;
	box-shadow: 0 -4rpx 12rpx rgba(0, 0, 0, 0.05);

	.action-info {
		margin-bottom: 16rpx;
		display: flex;
		justify-content: space-between;
		align-items: center;

		.progress-text,
		.total-text {
			font-size: 22rpx;
			color: #374151;
			font-weight: 500;
		}
	}

	.action-buttons {
		display: flex;
		gap: 16rpx;
	}

	.btn {
		flex: 1;
		height: 80rpx;
		border: none;
		border-radius: 8rpx;
		font-size: 26rpx;
		font-weight: 500;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8rpx;
		transition: all 0.2s ease;

		&.btn-primary {
			background: #2563eb;
			color: #ffffff;

			&:active:not(.disabled) {
				background: #1d4ed8;
				transform: translateY(2rpx);
			}

			&.disabled {
				background: #d1d5db;
				color: #9ca3af;
			}
		}

		&.btn-outline {
			background: #ffffff;
			color: #6b7280;
			border: 1px solid #d1d5db;

			&:active {
				background: #f9fafb;
				border-color: #9ca3af;
			}
		}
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

	// 折叠时外层容器跟随收缩（容器是固定高度黑底，不缩则收起后仍是一大块黑色）
	.camera-container.camera-area-collapsed {
		height: auto;
	}

</style>
