<template>
	<view class="code-detail-page">
		<experience-bar />
		<!-- 顶部导航栏 -->
		<!-- <view class="header">
            <view class="header-left" @click="goBack">
                <uni-icons type="left" size="18" color="#333"></uni-icons>
            </view>
            <view class="header-title">一物一码详情</view>
            <view class="header-right">
                <uni-icons v-if="!isCheckMode" type="search" size="18" color="#333" @click="toggleSearch"></uni-icons>
            </view>
        </view> -->

		<!-- 搜索框 -->
		<view v-if="showSearch" class="search-container">
			<view class="search-box">
				<uni-icons type="search" size="16" color="#9CA3AF"></uni-icons>
				<input
					v-model="searchQuery"
					placeholder="输入箱码或产品码搜索"
					class="search-input"
					@input="handleSearch"
				/>
				<view v-if="searchQuery" class="clear-btn" @click="clearSearch">
					<uni-icons type="clear" size="16" color="#9CA3AF"></uni-icons>
				</view>
			</view>
		</view>

		<!-- 核对模式：摄像头扫码区域（固定） -->
		<view
			v-if="isCheckMode && !isTransferCompleted"
			class="camera-scan-container fixed-scan-area"
		>
			<!-- #ifdef APP-PLUS -->
			<!-- App端 <camera> 组件不支持，点击调起原生扫码（uni.scanCode） -->
			<view class="camera-wrapper">
				<view class="app-scan-entry" @click="startScan">
					<view class="scan-frame">
						<view class="scan-corner scan-corner-tl"></view>
						<view class="scan-corner scan-corner-tr"></view>
						<view class="scan-corner scan-corner-bl"></view>
						<view class="scan-corner scan-corner-br"></view>
					</view>
					<text class="scan-tips">点击开始扫码</text>
				</view>
			</view>
			<!-- #endif -->

			<!-- #ifdef H5 -->
			<!-- H5：内嵌实时预览 + 连续扫码（<camera> 组件 H5 不可用，改用 getUserMedia + ZXing 解码） -->
			<view class="camera-wrapper" :class="{ 'camera-area-collapsed': cameraCollapsed }">
				<view class="h5-camera-panel">
					<view class="h5-camera-toolbar">
						<text class="h5-camera-toolbar-label">摄像头扫码</text>
						<view class="h5-camera-toolbar-btn" @click="toggleCameraCollapse">
							<text class="h5-camera-toolbar-btn-text">{{ cameraCollapsed ? "展开区域" : "收起区域" }}</text>
							<uni-icons :type="cameraCollapsed ? 'arrow-up' : 'arrow-down'" size="12" color="#64748B"></uni-icons>
						</view>
					</view>
					<view class="h5-camera" :class="{ 'h5-camera-collapsed': cameraCollapsed }">
					<view id="h5-codedetail-scan-host" class="h5-camera-host"></view>

					<!-- 运行中：扫描框覆盖层 -->
					<view v-if="h5State === 'running'" class="scan-overlay h5-overlay">
						<view class="scan-frame">
							<view class="scan-corner scan-corner-tl"></view>
							<view class="scan-corner scan-corner-tr"></view>
							<view class="scan-corner scan-corner-bl"></view>
							<view class="scan-corner scan-corner-br"></view>
						</view>
						<view class="scan-tips">请将条码对准扫描框，支持连续核对</view>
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
							<text class="scan-tips-sub">开启后可连续核对条码</text>
						</view>
					</view>
				</view>
			</view>
				</view>
			<!-- #endif -->

			<!-- #ifndef APP-PLUS || H5 -->
			<!-- 摄像头组件（微信小程序） -->
			<view v-if="cameraAuthorized" class="camera-wrapper">
				<camera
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
			</view>

			<!-- 未获得摄像头权限：引导占位（点击重新申请/去设置） -->
			<view v-else-if="status === 'denied'" class="camera-wrapper">
				<view class="permission-placeholder" @click="requestCameraPermission">
					<uni-icons type="camera-filled" size="64" color="#94A3B8"></uni-icons>
					<text class="permission-title">未获得摄像头权限</text>
					<text class="permission-desc">点击开启摄像头权限进行核对</text>
				</view>
			</view>
			<!-- #endif -->

			<!-- 融合的核对面板：输入框 + 统计信息 -->
			<view class="integrated-check-panel">
				<!-- 手动输入区域 -->
				<view class="input-section">
					<view class="input-wrapper">
						<input
							v-model="testCodeInput"
							placeholder="手动输入条码进行核对"
							class="manual-input"
							@confirm="handleTestCode"
							confirm-type="done"
							confirm-hold="true"
						/>
						<view class="input-btn" @click="handleTestCode">
							<text>核对</text>
						</view>
					</view>
				</view>

				<!-- 核对进度统计 -->
				<view class="check-stats-section">
					<view class="progress-header">
						<view class="progress-title">
							<uni-icons type="bars" size="16" color="#2563EB"></uni-icons>
							<text>核对进度</text>
						</view>
						<view class="progress-summary">
							{{ scannedCount }}/{{ totalCodesCount }} ({{ progressPercentage }}%)
						</view>
					</view>
					<view class="stats-grid">
						<view class="stat-item">
							<text class="stat-label">散件数</text>
							<text class="stat-value single-count">
								{{ scannedSingleCount }}/{{ statistics.singleCount }}
							</text>
						</view>
						<view class="stat-item">
							<text class="stat-label">整箱数</text>
							<text class="stat-value box-count">
								{{ scannedBoxCount }}/{{ statistics.boxCount }}
							</text>
						</view>
						<view class="stat-item">
							<text class="stat-label">商品总数</text>
							<text class="stat-value total-count">
								{{ scannedCount }}/{{ totalCodesCount }}
							</text>
						</view>
					</view>
				</view>

				<!-- 核对状态提示 -->
				<view v-if="lastScanResult" class="scan-result" :class="lastScanResult.type">
					<uni-icons
						:type="lastScanResult.type === 'success' ? 'checkmarkempty' : (lastScanResult.type === 'extra' ? 'info' : 'closeempty')"
						size="16"
						:color="lastScanResult.type === 'success' ? '#059669' : (lastScanResult.type === 'extra' ? '#f59e0b' : '#DC2626')"
					></uni-icons>
					<text class="result-text">{{ lastScanResult.message }}</text>
				</view>
			</view>
		</view>

		<!-- 统计信息（非核对模式） -->
		<view v-if="!isCheckMode" class="stats-card">
			<view class="stats-header">
				<view class="stats-title">
					<uni-icons type="bars" size="16" color="#2563EB"></uni-icons>
					<text>码值统计</text>
				</view>
				<view v-if="searchQuery && !isCheckMode" class="search-result-text">
					搜索结果: {{ filteredCodes.length }} 个
				</view>
			</view>
			<view class="stats-content">
				<view class="stat-item">
					<text class="stat-label">散件数</text>
					<text class="stat-value single-count">{{ statistics.singleCount }}</text>
				</view>
				<view class="stat-item">
					<text class="stat-label">整箱数</text>
					<text class="stat-value box-count">{{ statistics.boxCount }}</text>
				</view>
				<view class="stat-item">
					<text class="stat-label">商品总数</text>
					<text class="stat-value total-count">{{ statistics.totalCount }}</text>
				</view>
			</view>
		</view>

		<!-- 码值列表 -->
		<view class="code-list-container" :class="{ 'with-fixed-scan': isCheckMode }">
			<view v-if="filteredCodes.length > 0" class="code-list">
				<!-- 箱码折叠项 -->
				<view
					v-for="(item, index) in filteredCodes"
					:key="item.code"
					class="code-item"
					:class="{ expanded: item.isExpanded, 'scanned-item': isCodeScanned(item.code) }"
				>
					<!-- 箱码头部 -->
					<view
						v-if="item.type === 'box'"
						class="box-header"
						@click="toggleBoxExpansion(index)"
					>
						<view class="box-main-info">
							<view
								class="status-tag"
								:class="item.status === 1 ? 'packed' : 'unpacked'"
							>
								{{ item.status === 1 ? "整包" : "拆包" }}
							</view>
							<text
								class="code-value"
								:class="{
									highlighted: isHighlighted(item.code),
									scanned: isCodeScanned(item.code),
								}"
							>
								{{ item.code }}
							</text>
							<text class="product-info">
								<text class="product-number">{{
									item.catNumber || "-"
								}}</text>
								<text class="product-name">{{ item.productName }}</text>
							</text>
							<text class="product-count"
								>{{ item.productCodes?.length || 0 }}件</text
							>
						</view>
						<view class="expand-icon" :class="{ rotated: item.isExpanded }">
							<uni-icons type="right" size="14" color="#9CA3AF"></uni-icons>
						</view>
					</view>

					<!-- 箱内产品码列表 -->
					<view
						v-if="item.type === 'box' && item.isExpanded && item.productCodes?.length"
						class="product-codes-container"
					>
						<view class="product-codes-header">
							<text class="codes-title"
								>箱内产品码列表 ({{ item.productCodes.length }}件)</text
							>
						</view>
						<view class="product-codes-grid">
							<view
								v-for="(code, pIndex) in item.productCodes"
								:key="code"
								class="product-code-item"
								:class="{
									highlighted: isHighlighted(code),
									scanned: isCodeScanned(code),
								}"
							>
								<text class="product-code-text">{{ code }}</text>
							</view>
						</view>
					</view>

					<!-- 单独产品码 -->
					<view v-if="item.type !== 'box'" class="single-product-header">
						<view class="single-main-info">
							<view class="status-tag single">散件</view>
							<text
								class="code-value"
								:class="{
									highlighted: isHighlighted(item.code),
									scanned: isCodeScanned(item.code),
								}"
							>
								{{ item.code }}
							</text>
							<text class="product-info">
								<text class="product-number">{{
									item.catNumber || "-"
								}}</text>
								<text class="product-name">{{
									item.productName || "未知产品"
								}}</text>
							</text>
						</view>
					</view>
				</view>
			</view>

			<!-- 空状态 -->
			<view v-else class="empty-state">
				<uni-icons type="inbox" size="80" color="#D1D5DB"></uni-icons>
				<text class="empty-text">
					{{ searchQuery ? "未找到相关码值" : "暂无码值数据" }}
				</text>
				<view v-if="searchQuery" class="empty-action">
					<button class="btn btn-outline" @click="clearSearch">清除搜索</button>
				</view>
			</view>
		</view>

		<!-- 底部操作按钮 -->
		<view v-if="!isTransferCompleted && isTransferToMyDealer" class="bottom-actions">
			<!-- 核对模式下的进度信息和操作按钮 -->
			<view v-if="isCheckMode" class="check-mode-actions">
				<view class="action-info">
					<text class="progress-text"
						>核对进度: {{ scannedCount }}/{{ totalCodesCount }}</text
					>
					<view class="progress-bar">
						<view
							class="progress-fill"
							:style="{ width: progressPercentage + '%' }"
						></view>
					</view>
				</view>
				<view class="action-buttons">
					<button class="btn btn-primary" @click="completeCheck">
						<uni-icons type="checkmarkempty" size="16" color="#fff"></uni-icons>
						<text>核验完毕</text>
					</button>
					<button class="btn btn-outline" @click="exitCheckMode">
						<uni-icons type="close" size="16" color="#6B7280"></uni-icons>
						<text>退出</text>
					</button>
				</view>
			</view>

			<!-- 非核对模式下的核对按钮 -->
			<view v-else class="normal-mode-actions">
				<button class="btn btn-primary start-check-btn" @click="enterCheckMode">
					<uni-icons type="scan" size="20" color="#fff"></uni-icons>
					<text>开始核对</text>
				</button>
			</view>
		</view>

		<!-- 转运单已完成状态提示 -->
		<view v-if="isTransferCompleted" class="completed-status">
			<view class="status-info">
				<uni-icons type="checkmarkempty" size="32" color="#059669"></uni-icons>
				<text class="status-text">此转运单已完成入库</text>
			</view>
		</view>
	</view>

	<!-- 核验结果弹窗 -->
	<cl-popup
		v-model="showCheckResultDialog"
		ref="checkResultPopup"
		direction="top"
		z-index="999"
		@close="closeCheckResultDialog"
	>
		<view class="check-result-dialog">
			<view class="dialog-header">
				<text class="dialog-title">核验结果</text>
				<uni-icons
					type="closeempty"
					size="24"
					color="#666"
					@click="closeCheckResultDialog"
					class="close-btn"
				></uni-icons>
			</view>

			<view class="dialog-content">
				<!-- 核验统计信息 -->
				<view class="check-stats">
					<view class="stat-item">
						<text class="stat-label">应核验：</text>
						<text class="stat-value">{{ expectedUnitsText }}</text>
					</view>
					<view class="stat-item">
						<text class="stat-label">已核验：</text>
						<text class="stat-value">{{ scannedUnitsText }}</text>
					</view>
					<view class="stat-item">
						<text class="stat-label">核验进度：</text>
						<text class="stat-value">{{ progressPercentage }}%</text>
					</view>
					<view class="stat-item" v-if="extraCodes.length > 0">
						<text class="stat-label">额外扫描：</text>
						<text class="stat-value error">{{ extraCodes.length }} 个</text>
					</view>
				</view>

				<!-- 核验状态 -->
				<view class="check-status">
					<view v-if="isCheckPerfect" class="status-perfect">
						<uni-icons type="checkmarkempty" size="24" color="#059669"></uni-icons>
						<text>核验完美，无异常</text>
					</view>
					<view v-else class="status-warning">
						<uni-icons type="info" size="24" color="#f59e0b"></uni-icons>
						<text>发现异常情况</text>
					</view>
				</view>

				<!-- 异常详情 -->
				<view v-if="!isCheckPerfect" class="exception-details">
					<view v-if="underScannedCodes.length > 0" class="exception-item">
						<text class="exception-title"
							>未扫描码 ({{ underScannedCodes.length }}个)：</text
						>
						<view class="exception-codes">
							<text
								v-for="code in underScannedCodes.slice(0, 5)"
								:key="code"
								class="exception-code"
								>{{ code }}</text
							>
							<text v-if="underScannedCodes.length > 5" class="more-codes">
								...还有{{ underScannedCodes.length - 5 }}个
							</text>
						</view>
					</view>

					<view v-if="extraCodes.length > 0" class="exception-item">
						<text class="exception-title"
							>额外扫描码 ({{ extraCodes.length }}个)（点击可移除）：</text
						>
						<view class="exception-codes">
							<text
								v-for="code in extraCodes.slice(0, 5)"
								:key="code"
								class="exception-code extra-code"
								@tap="removeExtraCode(code)"
								>{{ code }} ✕</text
							>
							<text v-if="extraCodes.length > 5" class="more-codes">
								...还有{{ extraCodes.length - 5 }}个
							</text>
						</view>
					</view>
				</view>
			</view>

			<view class="dialog-actions">
				<cl-button type="default" @click="closeCheckResultDialog"> 返回继续核验 </cl-button>
				<cl-button v-if="isCheckPerfect" type="success" @click="confirmReceipt">
					确认收货
				</cl-button>
				<cl-button v-else type="warning" @click="confirmReceiptWithException">
					收货并上报异常
				</cl-button>
			</view>
		</view>
	</cl-popup>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { onLoad } from "@dcloudio/uni-app";
import { ref, computed, nextTick, watch } from "vue";
import { service } from "/@/cool";
import { useUserStore } from "/@/cool/store/user";
import { useCameraPermission } from "/@/hooks/useCameraPermission";
import { useH5Scanner, cameraErrorText } from "/@/hooks/useH5Scanner";
import { useCameraCollapse } from "/@/hooks/useCameraCollapse";
import {
	playSuccessFeedback,
	playErrorFeedback,
	unlockScanAudio,
} from "/@/hooks/useScanFeedback";
const user = useUserStore();
// 摄像头权限管理（用户拒绝后引导去设置页重新开启）
const { status, cameraAuthorized, requestCameraPermission } = useCameraPermission();

// H5：内嵌实时预览 + 连续扫码（hook 在非 H5 平台是 no-op 桩，不影响 App/小程序构建）
const h5 = useH5Scanner({
	containerId: "h5-codedetail-scan-host",
	onDecode: (text: string) => {
		// 复用原生摄像头扫码处理，扫完自动复位可继续扫下一个
		handleScanResult(String(text).trim());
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
// 响应式数据
const transfer = ref<any>(null);
const allCodes = ref<any[]>([]);
const searchQuery = ref("");
const showSearch = ref(false);

// 扫码相关数据
const testCodeInput = ref("");
const scannedCodes = ref<Set<string>>(new Set());
const lastScanResult = ref<{ type: "success" | "error" | "extra"; message: string } | null>(null);
const isCheckMode = ref(false);
const checkCompleted = ref(false);
const showCheckResultDialog = ref(false);
const checkResultPopup = ref<any>(null);

// 计算属性 - 过滤后的码值
const filteredCodes = computed(() => {
	if (!searchQuery.value) {
		return allCodes.value;
	}

	const query = searchQuery.value.toLowerCase();
	const matchedBoxCodes: string[] = []; // 存储需要展开的箱码

	const filtered = allCodes.value.filter((item) => {
		// 检查箱码本身是否匹配
		const codeMatches = item.code.toLowerCase().includes(query);

		// 检查产品名称是否匹配
		const nameMatches = item.productName && item.productName.toLowerCase().includes(query);

		// 检查箱内产品码是否匹配
		const productCodeMatches =
			item.productCodes &&
			item.productCodes.some((code: string) => code.toLowerCase().includes(query));

		// 如果箱内产品码匹配，记录这个箱码需要展开
		if (productCodeMatches && item.type === "box") {
			matchedBoxCodes.push(item.code);
		}

		return codeMatches || nameMatches || productCodeMatches;
	});

	// 自动展开包含匹配产品码的箱码
	filtered.forEach((item) => {
		if (item.type === "box" && matchedBoxCodes.includes(item.code)) {
			item.isExpanded = true;
		}
	});

	return filtered;
});

// 计算属性 - 统计信息
const statistics = computed(() => {
	const codes = searchQuery.value ? filteredCodes.value : allCodes.value;

	let boxCount = 0;
	let singleCount = 0;
	let totalProductCount = 0;

	codes.forEach((item) => {
		if (item.type === "box") {
			boxCount++;
			totalProductCount += item.productCodes?.length || 0;
		} else {
			singleCount++;
			totalProductCount++;
		}
	});

	return {
		boxCount,
		singleCount,
		totalCount: totalProductCount,
	};
});

// 计算属性 - 扫码统计（计算实际扫描的产品数量）
const scannedCount = computed(() => {
	let count = 0;
	scannedCodes.value.forEach((code) => {
		// 查找这个码对应的条目
		const item = allCodes.value.find((item) => item.code === code);
		if (item) {
			if (item.type === "box") {
				// 如果是箱码，计算箱内产品数量
				count += item.productCodes?.length || 0;
			} else {
				// 如果是单独产品码，计算为1
				count += 1;
			}
		} else {
			// 如果是箱内产品码，计算为1
			let foundInBox = false;
			for (const boxItem of allCodes.value) {
				if (
					boxItem.type === "box" &&
					boxItem.productCodes &&
					boxItem.productCodes.includes(code)
				) {
					foundInBox = true;
					count += 1;
					break;
				}
			}
			if (!foundInBox) {
				// 如果不在任何箱子里，可能是独立的产品码
				count += 1;
			}
		}
	});
	return count;
});

const totalCodesCount = computed(() => {
	let total = 0;
	allCodes.value.forEach((item) => {
		if (item.type === "box") {
			total += item.productCodes?.length || 0;
		} else {
			total++;
		}
	});
	return total;
});

// ===== 核验单位统计：整箱按 1 个单位、散件产品码按 1 个单位 =====
// 不能按箱内码数量累加 —— 整箱发货 1 箱 5 码时，实际只需扫 1 个箱码，
// 累加箱内码会显示成「预期数量 5」，与实际核验动作不符。
const expectedBoxCount = computed(
	() => allCodes.value.filter((item) => item.type === "box").length
);
const expectedSingleCount = computed(
	() => allCodes.value.filter((item) => item.type !== "box").length
);

// 整箱已核验：扫了箱码，或箱内产品码被逐个扫全
const isBoxVerified = (item: any) => {
	if (scannedCodes.value.has(item.code)) return true;
	const inner: string[] = item.productCodes || [];
	return inner.length > 0 && inner.every((code) => scannedCodes.value.has(code));
};

// 计算已核验的整箱数量（单位：箱）
const scannedBoxCount = computed(
	() =>
		allCodes.value.filter(
			(item) => item.type === "box" && isBoxVerified(item)
		).length
);

// 计算已扫的散件数量（单位：个，仅散件产品码）
const scannedSingleCount = computed(
	() =>
		allCodes.value.filter(
			(item) => item.type !== "box" && scannedCodes.value.has(item.code)
		).length
);

// 单位文案：「1 箱 + 2 码」；只展示本单期望存在的类别，便于应/已核验两栏对齐比较
const formatVerifyUnits = (boxCount: number, singleCount: number) => {
	const parts: string[] = [];
	if (expectedBoxCount.value > 0) parts.push(`${boxCount} 箱`);
	if (expectedSingleCount.value > 0) parts.push(`${singleCount} 码`);
	return parts.length > 0 ? parts.join(" + ") : "0";
};

const expectedUnitsText = computed(() =>
	formatVerifyUnits(expectedBoxCount.value, expectedSingleCount.value)
);

const scannedUnitsText = computed(() =>
	formatVerifyUnits(scannedBoxCount.value, scannedSingleCount.value)
);

// 计算是否所有码都已扫描
const isAllScanned = computed(() => {
	return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算进度百分比
const progressPercentage = computed(() => {
	if (totalCodesCount.value === 0) return 0;
	return Math.round((scannedCount.value / totalCodesCount.value) * 100);
});

// 计算属性 - 转运单是否已完成
const isTransferCompleted = computed(() => {
	return transfer.value?.status === 1; // 1表示已确认（已完成）
});

// 核对模式区域隐藏（退出核对 / 核对完成）时释放 H5 摄像头，避免遗留占用
watch(
	() => isCheckMode.value && !isTransferCompleted.value,
	(v) => {
		if (!v) h5.stop();
	}
);

// 核验相关计算属性
const isCheckComplete = computed(() => {
	return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 额外扫描的码（多收）：不在转运单清单中的码，可手动移除，随收货确认提交服务端挂起
const extraCodes = ref<string[]>([]);

function isExtraCode(code: string): boolean {
	return extraCodes.value.includes(code);
}

function addExtraCode(code: string) {
	if (!extraCodes.value.includes(code)) {
		extraCodes.value.push(code);
	}
}

function removeExtraCode(code: string) {
	const idx = extraCodes.value.indexOf(code);
	if (idx > -1) {
		extraCodes.value.splice(idx, 1);
	}
}

// 获取未扫描的码
const underScannedCodes = computed(() => {
	const unscanned: string[] = [];

	allCodes.value.forEach((item) => {
		if (!scannedCodes.value.has(item.code)) {
			if (item.type === "box") {
				// 对于箱码，检查箱内产品码是否都被扫描
				const productCodes = item.productCodes || [];
				const unscannedProducts = productCodes.filter(
					(code: string) => !scannedCodes.value.has(code)
				);
				if (unscannedProducts.length > 0) {
					unscanned.push(...unscannedProducts);
				}
			} else {
				unscanned.push(item.code);
			}
		}
	});

	return unscanned;
});

// 判断核验是否完美（完成且无额外码）
const isCheckPerfect = computed(() => {
	return isCheckComplete.value && extraCodes.value.length === 0;
});

// 计算属性 - 转运目的经销商是否为当前用户的经销商
const isTransferToMyDealer = computed(() => {
	return transfer.value?.toDealerId === user.info?.dealerId;
});

// 方法
function goBack() {
	uni.navigateBack();
}

function toggleSearch() {
	showSearch.value = !showSearch.value;
	if (!showSearch.value) {
		clearSearch();
	}
}

function handleSearch() {
	// 搜索逻辑在 computed 中处理
}

function clearSearch() {
	searchQuery.value = "";
	showSearch.value = false;
	// 重置所有展开状态
	allCodes.value.forEach((item) => {
		if (item.type === "box") {
			item.isExpanded = false;
		}
	});
}

function toggleBoxExpansion(index: number) {
	const item = filteredCodes.value[index];
	if (item && item.type === "box") {
		item.isExpanded = !item.isExpanded;
	}
}

function isHighlighted(code: string): boolean {
	return !!(searchQuery.value && code.toLowerCase().includes(searchQuery.value.toLowerCase()));
}

// 扫码相关方法
function startScan() {
	uni.scanCode({
		success: (res) => {
			console.log("扫码结果:", res.result);
			handleScanResult(res.result);
		},
		fail: (err) => {
			console.error("扫码失败:", err);
			uni.showToast({
				title: "扫码失败",
				icon: "none",
			});
		},
	});
}

// 摄像头扫码处理
function handleCameraScan(e: any) {
	console.log("摄像头扫码结果:", e.detail);
	if (e.detail && e.detail.result) {
		handleScanResult(e.detail.result);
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

function handleTestCode(e?: any) {
	// 手动输入也属于用户手势：解锁 AudioContext，保证未开启摄像头时也有提示音
	unlockScanAudio();
	const input = e?.detail?.value ?? e?.value ?? testCodeInput.value;
	if (!input.trim()) {
		uni.showToast({
			title: "请输入条码",
			icon: "none",
		});
		return;
	}

	handleScanResult(input.trim());
	testCodeInput.value = "";
}

function handleScanResult(code: string) {
	// 检查是否已经扫过（包括间接扫描 / 已记录的额外码）
	if (isCodeScanned(code) || isExtraCode(code)) {
		lastScanResult.value = {
			type: "error",
			message: `条码 ${code} 已经核对过了`,
		};
		return;
	}

	// 检查条码是否在列表中
	let found = false;
	let scanMessage = "";

	// 检查是否是箱码
	for (const item of allCodes.value) {
		if (item.code === code && item.type === "box") {
			found = true;
			const productCount = item.productCodes?.length || 0;
			scanMessage = `箱码 ${code} 核对成功，包含 ${productCount} 个产品`;
			break;
		}
	}

	// 如果不是箱码，检查是否是产品码
	if (!found) {
		for (const item of allCodes.value) {
			// 检查独立产品码
			if (item.code === code && item.type !== "box") {
				found = true;
				scanMessage = `产品码 ${code} 核对成功`;
				break;
			}

			// 检查箱内产品码
			if (item.type === "box" && item.productCodes && item.productCodes.includes(code)) {
				// 检查箱码是否已被扫描
				if (scannedCodes.value.has(item.code)) {
					lastScanResult.value = {
						type: "error",
						message: `产品码 ${code} 所在箱码已核对，无需重复扫描`,
					};
					playErrorFeedback();
					return;
				}
				found = true;
				scanMessage = `产品码 ${code} 核对成功`;
				break;
			}
		}
	}

	if (found) {
		scannedCodes.value.add(code);
		lastScanResult.value = {
			type: "success",
			message: scanMessage,
		};
		playSuccessFeedback();

		// 自动清除结果提示
		setTimeout(() => {
			lastScanResult.value = null;
		}, 3000);
	} else {
		// 不在转运单清单中 → 记录为额外码（多收）：整箱/未拆箱箱内码等由服务端按"连箱挂起"处理
		addExtraCode(code);
		playErrorFeedback();
		lastScanResult.value = {
			type: "extra",
			message: `额外码 ${code} 已记录（不在转运单清单中），可在核验结果中移除`,
		};

		setTimeout(() => {
			lastScanResult.value = null;
		}, 3000);
	}
}

function isCodeScanned(code: string): boolean {
	// 只检查直接扫描，不检查箱码间接扫描
	return scannedCodes.value.has(code);
}

// 核对模式相关方法
function enterCheckMode() {
	// 如果转运单已完成，不允许进入核对模式
	if (isTransferCompleted.value) {
		uni.showToast({
			title: "转运单已完成，无法核对",
			icon: "none",
		});
		return;
	}

	isCheckMode.value = true;
	showSearch.value = false;
}

function exitCheckMode() {
	isCheckMode.value = false;
	showSearch.value = false;
	lastScanResult.value = null;
	// 清空已扫描的记录和额外码
	scannedCodes.value.clear();
	extraCodes.value = [];
}

// 核验完毕
function completeCheck() {
	checkCompleted.value = true;
	showCheckResultDialog.value = true;
}

// 关闭核验结果弹窗
function closeCheckResultDialog() {
	showCheckResultDialog.value = false;
	if (checkResultPopup.value) {
		checkResultPopup.value.close();
	}
}

// 收货并上报异常（扫码核验：一次完成收货+异常挂起）
async function confirmReceiptWithException() {
	try {
		const description = `发现异常情况：\n未扫描码数：${underScannedCodes.value.length}\n额外扫描码数：${extraCodes.value.length}\n\n`;

		// 收集异常数据
		const underScannedCodesArray = Array.from(underScannedCodes.value);
		const extraCodesArray = Array.from(extraCodes.value);

		// 单次调用：扫码核验收货，缺失/多出的码由服务端挂起待处理
		await service.inventory.transfer.confirmTransfer({
			id: transfer.value?.id,
			receiptMode: "scan",
			underScannedCodes: underScannedCodesArray,
			extraCodes: extraCodesArray,
			exceptionDescription: description,
		});
		uni.showToast({
			title: "收货确认成功",
			icon: "success",
		});

		// 关闭核验结果弹窗并返回
		showCheckResultDialog.value = false;
		if (checkResultPopup.value) {
			checkResultPopup.value.close();
		}
		setTimeout(() => {
			uni.navigateBack({
				delta: 2,
			});
		}, 1000);
	} catch (error) {
		console.error("确认收货并标记异常失败:", error);
		uni.showToast({
			title: "操作失败，请重试",
			icon: "none",
		});
	}
}

// 确认收货（完美核验：扫码核验模式，已收=全部声称码）
function confirmReceipt() {
	uni.showModal({
		title: "确认收货",
		content: "所有条码已核对完成，是否确认收货？",
		success: async (res) => {
			if (res.confirm) {
				try {
					// 调用确认收货的API（扫码核验，无缺失/多出）
					await service.inventory.transfer.confirmTransfer({
						id: transfer.value.id,
						receiptMode: "scan",
						underScannedCodes: [],
						extraCodes: [],
					});
					uni.showToast({
						title: "收货确认成功",
						icon: "success",
					});

					// 关闭核验结果弹窗
					showCheckResultDialog.value = false;
					if (checkResultPopup.value) {
						checkResultPopup.value.close();
					}

					// 返回上一页或跳转到其他页面
					setTimeout(() => {
						uni.navigateBack({
							delta: 2,
						});
					}, 1000);
				} catch (error) {
					console.error("确认收货失败:", error);
					uni.showToast({
						title: "确认收货失败",
						icon: "none",
					});
				}
			}
		},
	});
}

onLoad((options) => {
	console.log(options);
	const { id } = options || {};

	if (!id) {
		uni.showToast({
			title: "参数错误",
			icon: "none",
		});
		return;
	}

	// 异步获取数据
	loadTransferData(id);
	// #ifndef APP-PLUS || H5
	// 请求摄像头权限（被拒后自动引导用户去设置页重新开启）
	// App端由 uni.scanCode 调起原生扫码时自行申请权限，无需提前弹框
	// H5 权限由 useH5Scanner 在点击开启时由浏览器弹框处理
	requestCameraPermission();
	// #endif
});

async function loadTransferData(id: string) {
	try {
		// 获取流转单详情
		transfer.value = await service.inventory.transfer.info({ id: Number(id) });
		console.log("transfer:", transfer.value);

		// 解析码值数据
		if (transfer.value?.scannedMetadata) {
			const metadata = transfer.value.scannedMetadata;
			allCodes.value = metadata.map((item: any) => ({
				code: item.code,
				type: item.type,
				productName: item.productName,
				catNumber: item.catNumber,
				productNo: item.productNo,
				status: item.status,
				productCodes: item.productCodes || [],
				productId: item.productId,
				isExpanded: false, // 默认折叠状态
			}));
		} else {
			allCodes.value = [];
		}
	} catch (error) {
		console.error("获取码值详情失败:", error);
		uni.showToast({
			title: "获取数据失败",
			icon: "none",
		});
		allCodes.value = [];
	}
}
</script>

<style lang="scss" scoped>
.code-detail-page {
	min-height: 100vh;
	background: #f8fafc;
}

// 顶部导航栏
.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20rpx 32rpx;
	background: white;
	border-bottom: 1px solid #f0f0f0;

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
		display: flex;
		align-items: center;
		gap: 16rpx;
	}
}

// 搜索容器
.search-container {
	padding: 16rpx 24rpx;
	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

	.search-box {
		position: relative;
		display: flex;
		align-items: center;
		background: #f9fafb;
		border-radius: 12rpx;
		padding: 0 16rpx;
		height: 64rpx;
		border: 1px solid #e5e7eb;

		.search-input {
			flex: 1;
			font-size: 26rpx;
			color: #374151;
			background: transparent;
			border: none;
			outline: none;
			margin-left: 8rpx;

			&::placeholder {
				color: #9ca3af;
			}
		}

		.clear-btn {
			width: 32rpx;
			height: 32rpx;
			display: flex;
			align-items: center;
			justify-content: center;
			margin-left: 8rpx;
		}
	}
}

// 核对模式：摄像头扫码区域
.camera-scan-container {
	background: #ffffff;

	&.fixed-scan-area {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 1000;
		background: #ffffff;
		box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
	}

	.camera-wrapper {
		position: relative;
		width: 100%;
		height: 320rpx;
		background: #000000;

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

			.scan-tips {
				margin-top: 32rpx;
				color: #ffffff;
				font-size: 24rpx;
				text-align: center;
				background: rgba(0, 0, 0, 0.6);
				padding: 12rpx 24rpx;
				border-radius: 8rpx;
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
				width: 320rpx;
				height: 120rpx;
				border: 2rpx solid rgba(255, 255, 255, 0.3);

				.scan-corner {
					position: absolute;
					width: 32rpx;
					height: 32rpx;
					border: 3rpx solid #2563eb;

					&.scan-corner-tl {
						top: -3rpx;
						left: -3rpx;
						border-right: none;
						border-bottom: none;
					}

					&.scan-corner-tr {
						top: -3rpx;
						right: -3rpx;
						border-left: none;
						border-bottom: none;
					}

					&.scan-corner-bl {
						bottom: -3rpx;
						left: -3rpx;
						border-right: none;
						border-top: none;
					}

					&.scan-corner-br {
						bottom: -3rpx;
						right: -3rpx;
						border-left: none;
						border-top: none;
					}
				}
			}

			.scan-tips {
				margin-top: 32rpx;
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
				width: 320rpx;
				height: 120rpx;
				border: 2rpx solid rgba(255, 255, 255, 0.3);

				.scan-corner {
					position: absolute;
					width: 32rpx;
					height: 32rpx;
					border: 3rpx solid #2563eb;

					&.scan-corner-tl {
						top: -3rpx;
						left: -3rpx;
						border-right: none;
						border-bottom: none;
					}

					&.scan-corner-tr {
						top: -3rpx;
						right: -3rpx;
						border-left: none;
						border-bottom: none;
					}

					&.scan-corner-bl {
						bottom: -3rpx;
						left: -3rpx;
						border-right: none;
						border-top: none;
					}

					&.scan-corner-br {
						bottom: -3rpx;
						right: -3rpx;
						border-left: none;
						border-top: none;
					}
				}
			}

			.scan-tips {
				margin-top: 32rpx;
				color: #ffffff;
				font-size: 24rpx;
				text-align: center;
				background: rgba(0, 0, 0, 0.6);
				padding: 12rpx 24rpx;
				border-radius: 8rpx;
			}
		}
	}

	// 融合的核对面板
	.integrated-check-panel {
		background: #ffffff;
		width: 100vw;
		margin-left: calc(-50vw + 50%);
		padding: 0;

		.input-section {
			padding: 24rpx;
			border-bottom: 1px solid #e5e7eb;

			.input-wrapper {
				display: flex;
				align-items: center;
				background: #f9fafb;
				border-radius: 12rpx;
				padding: 0 16rpx;
				height: 72rpx;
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
					padding: 12rpx 20rpx;
					border-radius: 8rpx;
					font-size: 24rpx;
					font-weight: 500;
					margin-left: 12rpx;
					cursor: pointer;
					transition: all 0.2s ease;

					&:active {
						background: #1d4ed8;
						transform: scale(0.95);
					}
				}
			}
		}

		.check-stats-section {
			padding: 24rpx;
			background: #fafbfc;

			.progress-header {
				display: flex;
				align-items: center;
				justify-content: space-between;
				margin-bottom: 20rpx;

				.progress-title {
					display: flex;
					align-items: center;
					gap: 8rpx;
					font-size: 28rpx;
					font-weight: 600;
					color: #374151;
				}

				.progress-summary {
					font-size: 22rpx;
					color: #059669;
					background: #d1fae5;
					padding: 6rpx 12rpx;
					border-radius: 8rpx;
					font-weight: 600;
				}
			}

			.stats-grid {
				display: flex;
				justify-content: space-around;
				gap: 16rpx;

				.stat-item {
					flex: 1;
					display: flex;
					flex-direction: column;
					align-items: center;
					gap: 8rpx;
					background: #ffffff;
					padding: 16rpx 12rpx;
					border-radius: 8rpx;
					border: 1px solid #e5e7eb;

					.stat-label {
						font-size: 20rpx;
						color: #6b7280;
					}

					.stat-value {
						font-size: 24rpx;
						font-weight: 600;

						&.single-count {
							color: #2563eb;
						}

						&.box-count {
							color: #059669;
						}

						&.total-count {
							color: #d97706;
						}
					}
				}
			}
		}
	}

	.scan-result {
		margin: 0 24rpx 24rpx;
		padding: 16rpx;
		background: #f9fafb;
		border-radius: 8rpx;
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

		&.extra {
			background: #fef3c7;
			border-color: #fde68a;
		}
	}
}

// 统计卡片
.stats-card {
	margin: 24rpx;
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

		.search-result-text {
			font-size: 22rpx;
			color: #2563eb;
			background: #eff6ff;
			padding: 6rpx 12rpx;
			border-radius: 8rpx;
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
					color: #d97706;
				}
			}
		}
	}
}

// 码值列表容器
.code-list-container {
	flex: 1;
	padding: 0 24rpx 24rpx;

	&.with-fixed-scan {
		padding-top: 720rpx; // 为固定的摄像头和融合面板预留空间
		padding-bottom: calc(160rpx + env(safe-area-inset-bottom)); // 为底部按钮预留空间
		height: calc(100vh - 720rpx - 160rpx - env(safe-area-inset-bottom));
		overflow-y: auto;
	}

	// 转运单已完成状态下，为底部状态提示预留空间
	.detail-page:has(.completed-status) & {
		padding-bottom: calc(120rpx + env(safe-area-inset-bottom));
	}
}

.code-list {
	.code-item {
		background: #ffffff;
		border-radius: 12rpx;
		margin-bottom: 16rpx;
		border: 1px solid #e5e7eb;
		overflow: hidden;
		transition: all 0.2s ease;

		&.expanded {
			box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
		}

		&.scanned-item {
			background: #d1fae5;
			border-color: #a7f3d0;
			box-shadow: 0 4rpx 12rpx rgba(5, 150, 105, 0.15);
		}
	}
}

// 箱码头部
.box-header {
	padding: 16rpx 20rpx;
	display: flex;
	align-items: center;
	justify-content: space-between;
	background: #fafbfc;
	border-bottom: 1px solid #e5e7eb;
	cursor: pointer;

	.scanned-item & {
		background: #ecfdf5;
	}

	.box-main-info {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 12rpx;

		.status-tag {
			display: inline-block;
			padding: 4rpx 8rpx;
			border-radius: 6rpx;
			font-size: 18rpx;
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
			font-size: 20rpx;
			color: #374151;
			font-weight: 500;
			background: #f3f4f6;
			padding: 4rpx 6rpx;
			border-radius: 4rpx;
			flex-shrink: 0;

			&.highlighted {
				background: #fee2e2;
				color: #dc2626;
			}

			&.scanned {
				background: #d1fae5;
				color: #059669;
			}
		}

		.product-name {
			font-size: 22rpx;
			color: #374151;
			font-weight: 400;
			flex: 1;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.product-info {
			display: flex;
			flex-direction: column;
			gap: 4rpx;
			flex: 1;
			overflow: hidden;

			.product-number {
				font-size: 18rpx;
				color: #6b7280;
				font-weight: 500;
				font-family: monospace;
				background: #f3f4f6;
				padding: 2rpx 6rpx;
				border-radius: 4rpx;
				width: fit-content;
			}

			.product-name {
				font-size: 22rpx;
				color: #374151;
				font-weight: 400;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
		}

		.product-count {
			font-size: 18rpx;
			color: #2563eb;
			background: #eff6ff;
			padding: 2rpx 6rpx;
			border-radius: 4rpx;
			font-weight: 500;
			flex-shrink: 0;
		}
	}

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
}

// 产品码容器
.product-codes-container {
	padding: 20rpx;
	background: #fafbfc;

	.scanned-item & {
		background: #f0fdf4;
	}

	.product-codes-header {
		margin-bottom: 16rpx;
		padding-bottom: 12rpx;
		border-bottom: 1px solid #e5e7eb;

		.codes-title {
			font-size: 22rpx;
			color: #6b7280;
			font-weight: 500;
		}
	}

	.product-codes-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200rpx, 1fr));
		gap: 8rpx;

		.product-code-item {
			background: #ffffff;
			padding: 8rpx 12rpx;
			border-radius: 6rpx;
			border: 1px solid #e5e7eb;
			transition: all 0.2s ease;

			&.highlighted {
				background: #fee2e2;
				border-color: #fecaca;
			}

			&.scanned {
				background: #d1fae5;
				border-color: #a7f3d0;
			}

			.product-code-text {
				font-family: monospace;
				font-size: 18rpx;
				color: #374151;
				font-weight: 400;
			}
		}
	}
}

// 单独产品码
.single-product-header {
	padding: 16rpx 20rpx;
	background: #fafbfc;

	.scanned-item & {
		background: #ecfdf5;
	}

	.single-main-info {
		display: flex;
		align-items: center;
		gap: 12rpx;

		.status-tag {
			display: inline-block;
			padding: 4rpx 8rpx;
			border-radius: 6rpx;
			font-size: 18rpx;
			font-weight: 600;
			flex-shrink: 0;

			&.single {
				background: #eff6ff;
				color: #2563eb;
			}
		}

		.code-value {
			font-family: monospace;
			font-size: 20rpx;
			color: #374151;
			font-weight: 500;
			background: #f3f4f6;
			padding: 4rpx 6rpx;
			border-radius: 4rpx;
			flex-shrink: 0;

			&.highlighted {
				background: #fee2e2;
				color: #dc2626;
			}

			&.scanned {
				background: #d1fae5;
				color: #059669;
			}
		}

		.product-name {
			font-size: 22rpx;
			color: #374151;
			font-weight: 400;
			flex: 1;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.product-info {
			display: flex;
			flex-direction: column;
			gap: 4rpx;
			flex: 1;
			overflow: hidden;

			.product-number {
				font-size: 18rpx;
				color: #6b7280;
				font-weight: 500;
				font-family: monospace;
				background: #f3f4f6;
				padding: 2rpx 6rpx;
				border-radius: 4rpx;
				width: fit-content;
			}

			.product-name {
				font-size: 22rpx;
				color: #374151;
				font-weight: 400;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
		}
	}
}

// 空状态
.empty-state {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 80rpx 0;

	.empty-text {
		font-size: 26rpx;
		color: #9ca3af;
		margin: 16rpx 0;
	}

	.empty-action {
		.btn {
			padding: 12rpx 24rpx;
			border-radius: 8rpx;
			font-size: 24rpx;
			font-weight: 500;
			border: 1px solid #d1d5db;
			background: #ffffff;
			color: #6b7280;
			transition: all 0.2s ease;

			&:active {
				background: #f9fafb;
				border-color: #9ca3af;
			}
		}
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
	z-index: 1001;

	.check-mode-actions {
		.action-info {
			margin-bottom: 16rpx;

			.progress-text {
				font-size: 22rpx;
				color: #374151;
				text-align: center;
				margin-bottom: 12rpx;
				font-weight: 500;
			}

			.progress-bar {
				width: 100%;
				height: 8rpx;
				background: #f3f4f6;
				border-radius: 4rpx;
				overflow: hidden;

				.progress-fill {
					height: 100%;
					background: #2563eb;
					border-radius: 4rpx;
					transition: width 0.3s ease;
				}
			}
		}

		.action-buttons {
			display: flex;
			gap: 12rpx;
			justify-content: space-between;
		}
	}

	.normal-mode-actions {
		display: flex;
		justify-content: center;

		.start-check-btn {
			min-width: 280rpx;
		}
	}

	// 统一按钮样式
	.btn {
		flex: 1;
		min-width: 100rpx;
		height: 72rpx;
		border: none;
		border-radius: 8rpx;
		font-size: 24rpx;
		font-weight: 500;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6rpx;
		transition: all 0.2s ease;

		&.btn-primary {
			background: #2563eb;
			color: #ffffff;

			&:active {
				background: #1d4ed8;
				transform: translateY(1rpx);
			}
		}

		&.btn-success {
			background: #059669;
			color: #ffffff;

			&:active {
				background: #047857;
				transform: translateY(1rpx);
			}
		}

		&.btn-warning {
			background: #d97706;
			color: #ffffff;

			&:active {
				background: #b45309;
				transform: translateY(1rpx);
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

// 转运单已完成状态提示
.completed-status {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	padding: 20rpx 24rpx;
	background: #f0fdf4;
	border-top: 1px solid #a7f3d0;
	z-index: 1001;

	.status-info {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-direction: column;
		gap: 12rpx;
		padding: 16rpx 0;

		.status-text {
			font-size: 26rpx;
			color: #059669;
			font-weight: 500;
		}
	}
}

/* 核验结果弹窗样式 */
.check-result-dialog {
	width: 640rpx;
	background: #fff;
	border-radius: 16rpx;
	overflow: hidden;

	.dialog-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 32rpx;
		border-bottom: 1rpx solid #f3f4f6;

		.dialog-title {
			font-size: 32rpx;
			font-weight: 600;
			color: #111827;
		}

		.close-btn {
			padding: 8rpx;
		}
	}

	.dialog-content {
		padding: 32rpx;

		.check-stats {
			margin-bottom: 32rpx;

			.stat-item {
				display: flex;
				align-items: center;
				justify-content: space-between;
				padding: 16rpx 0;
				border-bottom: 1rpx solid #f9fafb;

				&:last-child {
					border-bottom: none;
				}

				.stat-label {
					font-size: 28rpx;
					color: #6b7280;
				}

				.stat-value {
					font-size: 28rpx;
					font-weight: 600;
					color: #111827;

					&.error {
						color: #dc2626;
					}
				}
			}
		}

		.check-status {
			margin-bottom: 32rpx;
			padding: 24rpx;
			border-radius: 12rpx;

			.status-perfect {
				display: flex;
				align-items: center;
				gap: 12rpx;
				color: #059669;
				background: #f0fdf4;
				padding: 16rpx;
				border-radius: 8rpx;

				text {
					font-size: 28rpx;
					font-weight: 500;
				}
			}

			.status-warning {
				display: flex;
				align-items: center;
				gap: 12rpx;
				color: #f59e0b;
				background: #fffbeb;
				padding: 16rpx;
				border-radius: 8rpx;

				text {
					font-size: 28rpx;
					font-weight: 500;
				}
			}
		}

		.exception-details {
			.exception-item {
				margin-bottom: 24rpx;

				&:last-child {
					margin-bottom: 0;
				}

				.exception-title {
					font-size: 26rpx;
					color: #374151;
					font-weight: 500;
					margin-bottom: 12rpx;
					display: block;
				}

				.exception-codes {
					display: flex;
					flex-wrap: wrap;
					gap: 8rpx;

					.exception-code {
						background: #fef2f2;
						color: #dc2626;
						padding: 8rpx 12rpx;
						border-radius: 6rpx;
						font-size: 24rpx;
						font-family: monospace;
					}

					.exception-code.extra-code {
						background: #fef3c7;
						color: #b45309;
					}

					.more-codes {
						color: #6b7280;
						font-size: 24rpx;
						padding: 8rpx 12rpx;
					}
				}
			}
		}
	}

	.dialog-actions {
		display: flex;
		gap: 16rpx;
		padding: 32rpx;
		border-top: 1rpx solid #f3f4f6;

		.btn {
			flex: 1;
			height: 80rpx;
			border-radius: 12rpx;
			font-size: 28rpx;
			font-weight: 500;
			border: none;

			&.btn-secondary {
				background: #f9fafb;
				color: #374151;
			}

			&.btn-primary {
				background: #3b82f6;
				color: #fff;
			}

			&.btn-warning {
				background: #f59e0b;
				color: #fff;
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
	.camera-wrapper.camera-area-collapsed {
		height: auto;
	}

</style>
