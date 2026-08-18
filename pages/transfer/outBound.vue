<template>
	<view class="outbound-page">
		<!-- 顶部导航栏 -->

		<!-- 基本信息卡片 -->
		<view class="info-card">
			<view class="card-header" :class="selectedType === 1 ? 'return-mode' : 'normal-mode'">
				<view class="header-content">
					<view class="header-icon">
						<uni-icons
							:type="selectedType === 1 ? 'undo' : 'shopping-cart'"
							size="18"
							color="#fff"
						/>
					</view>
					<text class="card-title">基本信息</text>
				</view>
				<view v-if="selectedType === 1" class="mode-tag return-tag">
					<uni-icons type="undo" size="11" color="#fff" />
					<text>退货模式</text>
				</view>
				<view v-else class="mode-tag normal-tag">
					<uni-icons type="checkmarkempty" size="11" color="#fff" />
					<text>正常出库</text>
				</view>
			</view>

			<view class="info-content">
				<!-- 转运单号 -->
				<view class="info-row">
					<view class="label-group">
						<uni-icons type="list" size="14" color="#6b7280" />
						<text class="label">转运单号</text>
					</view>
					<view class="value-group" @click="copyTransferNo">
						<text class="value mono">{{ outboundOrderNumber }}</text>
						<uni-icons type="copy" size="14" color="#3b82f6" />
					</view>
				</view>

				<!-- 出库类型 -->
				<view class="info-row">
					<view class="label-group">
						<uni-icons type="gear" size="14" color="#6b7280" />
						<text class="label">出库类型</text>
					</view>
					<picker
						@change="handleTypeChange"
						:value="typeOptions.findIndex((t) => t.id === selectedType)"
						:range="typeOptions"
						range-key="name"
						class="picker-wrapper"
					>
						<view class="picker-value">
							<text class="picker-text">{{
								typeOptions.find((t) => t.id === selectedType)?.name ||
								"请选择出库类型"
							}}</text>
							<uni-icons type="arrowdown" size="12" color="#9ca3af" />
						</view>
					</picker>
				</view>

				<!-- 出货品牌 -->
				<view class="info-row">
					<view class="label-group">
						<uni-icons type="flag" size="14" color="#6b7280" />
						<text class="label">出货品牌</text>
						<text class="required-star">*</text>
					</view>
					<picker
						@change="handleBrandChange"
						:value="selectedBrandIndex"
						:range="adminBrands"
						range-key="name"
						class="picker-wrapper"
					>
						<view class="picker-value">
							<text class="picker-text" v-if="!selectedBrandName"
								>请选择出货品牌</text
							>
							<text class="picker-text" v-else>{{ selectedBrandName }}</text>
							<uni-icons type="arrowdown" size="12" color="#9ca3af" />
						</view>
					</picker>
				</view>

				<!-- 目标经销商 -->
				<view class="info-row" @click="openDealerPicker">
					<view class="label-group">
						<uni-icons type="person" size="14" color="#6b7280" />
						<text class="label">目标经销商</text>
					</view>
					<view
						class="picker-value"
						:class="{ disabled: dealerSearchLoading || dealerOptions.length === 0 }"
					>
						<text class="picker-text" v-if="dealerSearchLoading">
							<text>加载中...</text>
						</text>
						<text class="picker-text" v-else>{{
							selectedDealerName ||
							(dealerOptions && dealerOptions.length === 0
								? "暂无可选经销商"
								: "请选择经销商")
						}}</text>
						<uni-icons
							v-if="!dealerSearchLoading"
							type="arrowdown"
							size="12"
							color="#9ca3af"
						/>
						<uni-icons v-else type="spinner-cycle" size="12" color="#9ca3af" />
					</view>
				</view>

				<!-- 经销商品牌标签 -->
				<view
					v-if="selectedDealerId && selectedDealerBrands.length > 0"
					class="brands-section"
				>
					<view class="brands-header">
						<uni-icons type="tag" size="12" color="#6b7280" />
						<text class="brands-label">代理品牌</text>
					</view>
					<view class="brands-tags">
						<text
							v-for="brand in selectedDealerBrands"
							:key="brand.id"
							class="brand-tag"
						>
							{{ brand.name }}
						</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 产品明细区域 -->
		<view class="goods-section">
			<view class="section-header">
				<view class="header-left">
					<view class="section-icon">
						<uni-icons type="list" size="16" color="#3b82f6" />
					</view>
					<view class="section-info">
						<text class="section-title">产品明细</text>
					</view>
				</view>
				<view class="scan-btn" @click="goToScanPage" v-if="selectedDealerId">
					<uni-icons type="scan" size="14" color="#fff" />
					<text>扫码添加</text>
				</view>
			</view>

			<!-- 统计信息卡片 -->
			<view class="stats-card">
				<view class="stat-item">
					<text class="stat-value primary">{{ stats.totalProducts }}</text>
					<text class="stat-label">品种</text>
				</view>
				<view class="stat-divider"></view>
				<view class="stat-item">
					<text class="stat-value success">{{ stats.totalBoxes }}</text>
					<text class="stat-label">整箱</text>
				</view>
				<view class="stat-divider"></view>
				<view class="stat-item">
					<text class="stat-value warning">{{ stats.totalLoose }}</text>
					<text class="stat-label">散件</text>
				</view>
				<view class="stat-divider"></view>
				<view class="stat-item">
					<text class="stat-value purple">{{ stats.totalQuantity }}</text>
					<text class="stat-label">总计</text>
				</view>
			</view>

			<!-- 商品明细表格 -->
			<view class="goods-table-container" v-if="scannedGoods.length > 0">
				<view class="table-card">
					<view class="table-header">
						<text class="th col-code">货号</text>
						<text class="th col-name">商品名称</text>
						<text class="th col-box">箱</text>
						<text class="th col-loose">散</text>
						<text class="th col-total">合计</text>
					</view>
					<scroll-view scroll-y class="table-body-scroll">
						<view
							v-for="(item, index) in groupedGoods"
							:key="index"
							class="table-row"
							:class="{ even: index % 2 === 1 }"
						>
							<text class="td col-code mono">{{ item.productCode || "-" }}</text>
							<text class="td col-name" :title="item.name">{{
								item.name || "未知商品"
							}}</text>
							<text class="td col-box box-count">{{ item.boxCount || 0 }}</text>
							<text class="td col-loose loose-count">{{ item.looseCount || 0 }}</text>
							<text class="td col-total total-count">{{ item.totalCount || 0 }}</text>
						</view>
					</scroll-view>
					<view class="table-footer">
						<view class="footer-left">
							<text class="footer-text"
								>共 {{ groupedGoods.length }} 种 /
								{{ stats.totalQuantity }} 件</text
							>
						</view>
						<view class="footer-actions">
							<view class="action-btn clear-btn" @click="clearAllGoods">
								<uni-icons type="trash" size="13" color="#fff" />
								<text>清空</text>
							</view>
							<view class="action-btn detail-btn" @click="showDetailModal">
								<uni-icons type="eye" size="13" color="#fff" />
								<text>明细</text>
							</view>
						</view>
					</view>
				</view>
			</view>

			<!-- 空状态 -->
			<view v-else class="empty-state">
				<view class="empty-icon-wrap">
					<uni-icons type="scan" size="72" color="#cbd5e1" />
				</view>
				<text class="empty-title">暂无商品</text>
				<text class="empty-tip">选择经销商后点击扫码添加开始出库</text>
			</view>
		</view>

		<!-- 经销商选择弹窗 -->
		<view v-if="showDealerPicker" class="detail-overlay" @click="closeDealerPicker">
			<view class="detail-modal dealer-modal" @click.stop>
				<view class="detail-modal-header">
					<text class="detail-modal-title">选择目标经销商</text>
					<uni-icons type="close" size="18" color="#666" @click="closeDealerPicker" />
				</view>

				<!-- 搜索框 -->
				<view class="dealer-search-box">
					<view class="dealer-search-input">
						<uni-icons type="search" size="16" color="#9ca3af" />
						<input
							class="dealer-search-field"
							v-model="dealerKeyword"
							placeholder="输入经销商名称搜索"
							placeholder-class="dealer-search-placeholder"
							confirm-type="search"
						/>
						<uni-icons
							v-if="dealerKeyword"
							type="closeempty"
							size="16"
							color="#9ca3af"
							@click="clearDealerKeyword"
						/>
					</view>
				</view>

				<!-- 经销商列表 -->
				<scroll-view scroll-y class="dealer-modal-body">
					<view class="dealer-list">
						<view
							v-if="filteredDealerOptions.length === 0"
							class="dealer-empty"
						>
							<text class="dealer-empty-text">{{
								dealerKeyword ? "未找到匹配的经销商" : "暂无可选经销商"
							}}</text>
						</view>
						<view
							v-for="dealer in filteredDealerOptions"
							:key="dealer.id"
							class="dealer-item"
							:class="{ active: dealer.id === selectedDealerId }"
							@click="selectDealer(dealer)"
						>
							<text class="dealer-item-name">{{ dealer.name }}</text>
							<uni-icons
								v-if="dealer.id === selectedDealerId"
								type="checkmarkempty"
								size="18"
								color="#3b82f6"
							/>
						</view>
					</view>
				</scroll-view>

				<!-- 底部操作 -->
				<view class="dealer-modal-footer">
					<view class="dealer-footer-btn cancel-btn" @click="closeDealerPicker">
						取消
					</view>
				</view>
			</view>
		</view>

		<!-- 商品详情弹窗 -->
		<view v-if="showDetail" class="detail-overlay" @click="closeDetailModal">
			<view class="detail-modal" @click.stop>
				<view class="detail-modal-header">
					<text class="detail-modal-title">商品明细</text>
					<uni-icons type="close" size="18" color="#666" @click="closeDetailModal" />
				</view>
				<scroll-view scroll-y class="detail-modal-body">
					<view v-for="(item, index) in scannedGoods" :key="index" class="detail-item">
						<view class="detail-item-header" @click="item.expanded = !item.expanded">
							<view class="detail-item-info">
								<text class="detail-item-name">{{
									item.productName || "未知商品"
								}}</text>
								<text
									class="detail-item-badge"
									:class="item.type === 'box' ? 'badge-box' : 'badge-loose'"
								>
									{{ item.type === "box" ? "箱" : "散" }}
								</text>
							</view>
							<view class="detail-item-meta">
								<text class="detail-item-qty"
									>{{
										item.type === "box" ? item.productCodes?.length || 0 : 1
									}}件</text
								>
								<uni-icons
									v-if="item.type === 'box' && item.productCodes?.length > 0"
									:type="item.expanded ? 'arrowup' : 'arrowdown'"
									size="14"
									color="#999"
								/>
							</view>
						</view>
						<view
							v-if="item.expanded && item.productCodes?.length > 0"
							class="detail-inner"
						>
							<view
								v-for="(code, codeIndex) in item.productCodes"
								:key="codeIndex"
								class="detail-inner-code"
							>
								<text class="inner-code-text">{{ code }}</text>
							</view>
						</view>
					</view>
				</scroll-view>
			</view>
		</view>

		<!-- 底部确认按钮 -->
		<view class="bottom-bar">
			<view class="bottom-bar-inner">
				<view class="bottom-summary">
					<text class="bottom-total">{{ stats.totalQuantity }}</text>
					<text class="bottom-unit">件商品</text>
				</view>
				<view
					class="confirm-btn"
					:class="{ disabled: !canConfirm }"
					@click="confirmOutbound"
				>
					<uni-icons type="checkmarkempty" size="18" color="#fff" />
					<text class="confirm-text">确认发货</text>
				</view>
			</view>
		</view>

		<!-- 扫码结果提示 -->
		<view v-if="scanResult.show" class="scan-toast" :class="scanResult.type">
			<uni-icons
				:type="scanResult.type === 'success' ? 'checkmarkempty' : 'closempty'"
				size="14"
				color="#fff"
			/>
			<text class="scan-toast-text">{{ scanResult.message }}</text>
		</view>
	</view>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onActivated } from "vue";
import { useUserStore } from "/@/cool/store/user";
import { service } from "/@/cool/service";
import { onShow } from "@dcloudio/uni-app";
const user = useUserStore();

// 页面状态
const showDetail = ref(false);

// 扫码结果提示
const scanResult = ref({
	show: false,
	type: "success" as "success" | "error",
	message: "",
});

// 出库单号
const outboundOrderNumber = ref("");

// 扫码数据缓存key
const getCacheKey = () => `outbound_scan_data_${outboundOrderNumber.value}`;

// 保存扫码数据到缓存
function saveScanDataToCache() {
	if (scannedGoods.value.length > 0 && outboundOrderNumber.value) {
		const cacheData = {
			scannedGoods: scannedGoods.value,
			timestamp: Date.now(),
			orderNumber: outboundOrderNumber.value,
		};

		try {
			uni.setStorageSync(getCacheKey(), JSON.stringify(cacheData));
			console.log("扫码数据已保存到缓存:", cacheData);
		} catch (error) {
			console.error("保存扫码数据到缓存失败:", error);
		}
	}
}

// 从缓存恢复扫码数据
function restoreScanDataFromCache() {
	if (!outboundOrderNumber.value) return;

	try {
		const cacheDataStr = uni.getStorageSync(getCacheKey());
		if (cacheDataStr) {
			const cacheData = JSON.parse(cacheDataStr);

			// 检查数据是否过期（24小时）
			const isExpired = Date.now() - cacheData.timestamp > 24 * 60 * 60 * 1000;

			if (!isExpired && cacheData.scannedGoods && cacheData.scannedGoods.length > 0) {
				scannedGoods.value = cacheData.scannedGoods;
				console.log("从缓存恢复扫码数据:", cacheData);

				showScanResult("success", `恢复了 ${cacheData.scannedGoods.length} 件商品数据`);
			} else if (isExpired) {
				// 数据过期，清除缓存
				clearScanDataCache();
			}
		}
	} catch (error) {
		console.error("从缓存恢复扫码数据失败:", error);
	}
}

// 清除扫码数据缓存
function clearScanDataCache() {
	if (!outboundOrderNumber.value) return;

	try {
		uni.removeStorageSync(getCacheKey());
		console.log("扫码数据缓存已清除");
	} catch (error) {
		console.error("清除扫码数据缓存失败:", error);
	}
}

// 出库类型选择
const selectedType = ref(0); // 0: 正常出库, 1: 退货，默认为正常出库
const typeOptions = ref<any[]>([
	{ id: 0, name: "正常出库" },
	{ id: 1, name: "退货" },
]);

// 根据经销商层级更新出库类型选项
function updateTypeOptionsByDealerLevel() {
	if (!currentDealer.value) return;

	// level: 0-总部, 1-地区, 2-门店
	if (currentDealer.value.level === 2) {
		// 门店只显示退货选项
		typeOptions.value = [{ id: 1, name: "退货" }];
		// 如果当前选的不是退货，则切换到退货
		if (selectedType.value !== 1) {
			selectedType.value = 1;
		}
	} else {
		// 非门店显示所有选项
		typeOptions.value = [
			{ id: 0, name: "正常出库" },
			{ id: 1, name: "退货" },
		];
	}
}

// 目标经销商选择
const selectedDealerId = ref<number>();
const selectedDealerIndex = ref(-1);
const selectedDealerName = ref("");
const dealerOptions = ref<any[]>([]);
const dealerSearchLoading = ref(false);

// 经销商搜索弹窗
const showDealerPicker = ref(false);
const dealerKeyword = ref("");

// 弹窗内经过搜索过滤的经销商列表
const filteredDealerOptions = computed(() => {
	if (!dealerKeyword.value) return dealerOptions.value;
	const kw = dealerKeyword.value.trim().toLowerCase();
	if (!kw) return dealerOptions.value;
	return dealerOptions.value.filter((d: any) =>
		(d.name || "").toLowerCase().includes(kw),
	);
});

// 全量经销商列表（未按品牌过滤），用于品牌变化时重新过滤
const allDealers = ref<any[]>([]);

/**
 * 标准化 brandIds：后端 simple-array 可能返回字符串或 string[]，统一转为 string[]
 */
function normalizeBrandIds(brandIds: any): string[] {
	if (!brandIds) return [];
	if (typeof brandIds === "string") return brandIds.split(",").filter(Boolean);
	if (Array.isArray(brandIds)) return brandIds.map(String);
	return [String(brandIds)];
}

/**
 * 根据当前选中的品牌过滤经销商列表
 */
function filterDealersByBrand(dealers: any[]): any[] {
	if (!selectedBrandId.value || !dealers.length) return dealers;
	return dealers.filter((d: any) =>
		normalizeBrandIds(d.brandIds).includes(String(selectedBrandId.value)),
	);
}

// 目标经销商品牌信息
const selectedDealerBrands = ref<any[]>([]);
const brandsLoading = ref(false);

// 出货品牌选择
const selectedBrandId = ref<number | undefined>(undefined);
const selectedBrandName = ref("");
const selectedBrandIndex = ref(-1);
const adminBrands = ref<{ id: number; name: string }[]>([]);

// 当前用户经销商信息
const currentDealer = ref<any>(null);

// 初始化用户经销商信息
async function initCurrentDealer() {
	if (user.info) {
		// 从后端获取经销商信息
		currentDealer.value = await service.dealer.dealer.info({
			id: user.info.dealerId,
		});
		// 根据经销商层级更新出库类型选项
		updateTypeOptionsByDealerLevel();
	}
}

// 扫码商品列表
const scannedGoods = ref<any[]>([]);

// 统计信息 - 按照新格式计算，包含米多码支持
const stats = computed(() => {
	if (!scannedGoods.value || scannedGoods.value.length === 0) {
		return {
			totalBoxes: 0,
			totalLoose: 0,
			totalProducts: 0,
			totalQuantity: 0,
		};
	}

	let totalBoxes = 0;
	let totalLoose = 0;
	let totalQuantity = 0;
	const productIds = new Set();

	scannedGoods.value.forEach((item) => {
		if (!item) return;

		if (item.type === "box") {
			totalBoxes++;
			// 箱码的商品数量 = 箱内产品码数量
			const boxQuantity = item.productCodes?.length || 0;
			totalQuantity += boxQuantity;

			// 收集产品ID，对于未知产品使用产品名称+类型作为唯一标识
			const productKey =
				item.productId || `unknown_${item.productName || "未知商品"}_${item.type}`;
			productIds.add(productKey);
		} else {
			// 不区分 source，米多码和普通产品码都算作散件
			totalLoose++;
			totalQuantity += 1; // 单个产品码数量为1

			// 收集产品ID，对于未知产品使用产品名称+类型作为唯一标识
			const productKey =
				item.productId || `unknown_${item.productName || "未知商品"}_${item.type}`;
			productIds.add(productKey);
		}
	});

	return {
		totalBoxes,
		totalLoose,
		totalProducts: productIds.size,
		totalQuantity,
	};
});

// 分组商品数据（用于表格展示）- 按照新格式计算，包含米多码支持
const groupedGoods = computed(() => {
	if (!scannedGoods.value || scannedGoods.value.length === 0) {
		return [];
	}

	const groups: Record<string, any> = {};

	scannedGoods.value.forEach((item: any) => {
		if (!item) return;

		// 使用productId作为主要分组key，如果没有productId或为空，则使用特殊的未知产品key
		let key = item.productId;
		if (!key || String(key).trim() === "") {
			// 对于未知产品，使用产品名称+类型作为key，确保每个未知产品都能被统计
			const productName = item.productName || "未知商品";
			key = `unknown_${productName}_${item.type}`;
		}

		// 确保key是字符串类型
		key = String(key);

		if (!groups[key]) {
			// 修复：确保productCode字段显示货号(catNumber)，而不是productId
			let productCode = "-";
			if (item.catNumber) {
				productCode = item.catNumber;
			} else if (item.productCode) {
				productCode = item.productCode;
			} else if (item.productId) {
				productCode = item.productId;
			}

			groups[key] = {
				productCode: productCode,
				name: item.productName || "未知商品",
				boxCount: 0,
				looseCount: 0,
				totalCount: 0,
			};
		}

		if (item.type === "box") {
			groups[key].boxCount += 1;
			// 箱码的总数量 = 箱内产品码数量
			groups[key].totalCount += item.productCodes?.length || 0;
		} else {
			// 不区分 source，米多码和普通产品码都算作散件
			groups[key].looseCount += 1;
			// 单个产品码数量为1
			groups[key].totalCount += 1;
		}
	});

	return Object.values(groups);
});

// 是否可以确认发货
const canConfirm = computed(() => {
	return selectedDealerId.value && selectedBrandId.value && scannedGoods.value.length > 0;
});

// 跳转到扫码页面
function goToScanPage() {
	if (!selectedDealerId.value) {
		showScanResult("error", "请先选择目标经销商");
		return;
	}

	if (!selectedBrandId.value) {
		showScanResult("error", "请先选择出货品牌");
		return;
	}

	// 保存当前扫码数据到缓存
	saveScanDataToCache();

	// 将当前已扫描的商品数据转换为扫码页面需要的格式
	// 由于现在使用统一格式，直接传递原始数据，只需要确保必要字段存在
	const existingScannedItems = scannedGoods.value.map((item) => ({
		...item,
		isExpanded: false, // 确保扫码页面中箱码默认不展开
	}));

	// 构建基础URL参数
	const baseParams = [
		`orderNumber=${encodeURIComponent(outboundOrderNumber.value)}`,
		`dealerName=${encodeURIComponent(selectedDealerName.value)}`,
		`dealerId=${selectedDealerId.value}`,
		`outboundType=${selectedType.value}`,
	];

	let url = `/pages/transfer/scan?${baseParams.join("&")}`;

	// 如果有已扫描的数据，尝试添加到URL中
	if (existingScannedItems.length > 0) {
		const existingDataParam = `existingData=${encodeURIComponent(
			JSON.stringify(existingScannedItems),
		)}`;
		const fullUrl = `${url}&${existingDataParam}`;

		// 检查URL长度，微信小程序URL限制约为2048字符
		if (fullUrl.length < 2000) {
			url = fullUrl;
			console.log("通过URL传递已有数据");
		} else {
			console.log("URL过长，已有数据将通过缓存机制传递");
			// URL过长时，依赖扫码页面从缓存恢复数据
		}
	}

	console.log("跳转到扫码页面，URL长度:", url.length);
	console.log("传递的已有数据数量:", existingScannedItems.length);

	uni.navigateTo({
		url: url,
	});
}

// 显示详情弹窗
function showDetailModal() {
	showDetail.value = true;
}

// 关闭详情弹窗
function closeDetailModal() {
	showDetail.value = false;
}

// 处理出库类型选择变化
async function handleTypeChange(e: any) {
	const index = e.detail.value;
	selectedType.value = typeOptions.value[index]?.id || 0;

	// 根据类型加载对应的经销商列表
	await loadDealerOptions();
}

// 打开经销商选择弹窗
function openDealerPicker() {
	if (dealerSearchLoading.value || dealerOptions.value.length === 0) return;
	dealerKeyword.value = "";
	showDealerPicker.value = true;
}

// 关闭经销商选择弹窗
function closeDealerPicker() {
	showDealerPicker.value = false;
}

// 清空搜索关键词
function clearDealerKeyword() {
	dealerKeyword.value = "";
}

// 在弹窗中选择经销商
function selectDealer(dealer: any) {
	selectedDealerId.value = dealer.id;
	selectedDealerName.value = dealer.name || "";
	selectedDealerIndex.value = dealerOptions.value.findIndex(
		(d: any) => d.id === dealer.id,
	);

	console.log("经销商选择变化:", {
		dealerId: selectedDealerId.value,
		dealerName: selectedDealerName.value,
	});

	// 关闭弹窗并加载经销商品牌信息
	showDealerPicker.value = false;
	loadDealerBrands();
}

// 处理出货品牌选择变化
function handleBrandChange(e: any) {
	const index = e.detail.value;
	selectedBrandIndex.value = index;
	selectedBrandId.value = adminBrands.value[index]?.id;
	selectedBrandName.value = adminBrands.value[index]?.name || "";

	console.log("出货品牌选择变化:", {
		index,
		brandId: selectedBrandId.value,
		brandName: selectedBrandName.value,
	});

	// 根据品牌重新过滤经销商列表
	if (allDealers.value.length > 0) {
		const filtered = filterDealersByBrand(allDealers.value);
		dealerOptions.value = filtered.map((d: any) => ({ id: d.id, name: d.name }));

		// 如果当前选中的经销商不在过滤后的列表中，清空选择
		const currentSelectedStillValid = filtered.some(
			(d: any) => d.id === selectedDealerId.value,
		);
		if (!currentSelectedStillValid) {
			selectedDealerId.value = undefined;
			selectedDealerIndex.value = -1;
			selectedDealerName.value = "";
			selectedDealerBrands.value = [];
			console.log("品牌变更，当前经销商不再有效，已清空选择");
		}
	}
}

// 加载经销商品牌信息（仅用于展示目标经销商代理品牌）
async function loadDealerBrands() {
	if (!selectedDealerId.value) {
		selectedDealerBrands.value = [];
		return;
	}

	brandsLoading.value = true;
	try {
		const dealerInfo = await service.dealer.dealer.info({
			id: selectedDealerId.value,
		});

		console.log("经销商信息:", dealerInfo);
		console.log("品牌IDs:", dealerInfo.brandIds);

		if (dealerInfo.brandIds && dealerInfo.brandIds.length > 0) {
			try {
				const brands = await service.brand.brand.list({
					status: 1,
				});

				const filteredBrands = (brands || []).filter((b: any) =>
					dealerInfo.brandIds.map(String).includes(String(b.id)),
				);
				selectedDealerBrands.value = filteredBrands;
			} catch (err) {
				console.error("获取品牌列表失败:", err);
				selectedDealerBrands.value = [];
			}
		} else {
			selectedDealerBrands.value = [];
		}
	} catch (error) {
		console.error("加载经销商品牌信息失败:", error);
		selectedDealerBrands.value = [];
	} finally {
		brandsLoading.value = false;
	}
}

// 加载当前管理员（发货方）的品牌列表，自动选中默认值
async function loadAdminBrands() {
	if (!currentDealer.value?.brandIds?.length) {
		adminBrands.value = [];
		return;
	}

	try {
		const brands = await service.brand.brand.list({ status: 1 });
		adminBrands.value = (brands || [])
			.filter((b: any) => currentDealer.value.brandIds.map(String).includes(String(b.id)))
			.map((b: any) => ({ id: b.id, name: b.name }));

		// 自动选中第一个品牌作为默认值
		if (adminBrands.value.length > 0) {
			selectedBrandId.value = adminBrands.value[0].id;
			selectedBrandName.value = adminBrands.value[0].name;
			selectedBrandIndex.value = 0;
		}
	} catch (err) {
		console.error("加载管理员品牌列表失败:", err);
		adminBrands.value = [];
	}
}

// 加载经销商选项
async function loadDealerOptions() {
	if (!currentDealer.value) return;

	dealerSearchLoading.value = true;
	dealerOptions.value = [];
	selectedDealerId.value = undefined;
	selectedDealerIndex.value = -1;
	selectedDealerName.value = "";

	try {
		let res: any[] = [];

		if (selectedType.value === 0) {
			// 正常出库：获取下级经销商
			res = await service.dealer.dealer.list({
				parentId: currentDealer.value?.id,
			});
		} else if (selectedType.value === 1) {
			// 退货时只能选择总部和自己的上级
			const allDealers: any[] = [];

			// 1. 加载总部（dealerId === 1）
			try {
				const hqInfo = await service.dealer.dealer.info({ id: 1 });
				if (hqInfo && hqInfo.id && hqInfo.name && hqInfo.status !== 0) {
					allDealers.push(hqInfo);
				} else {
					console.warn("总部信息无效或已禁用:", hqInfo);
				}
			} catch (error) {
				console.error("获取总部信息失败:", error);
			}

			// 2. 加载上级经销商（如果存在且不是总部）
			if (currentDealer.value?.parentId && currentDealer.value.parentId !== 1) {
				try {
					const parentInfo = await service.dealer.dealer.info({
						id: currentDealer.value.parentId,
					});
					if (parentInfo && parentInfo.id && parentInfo.name && parentInfo.status !== 0) {
						allDealers.push(parentInfo);
					} else {
						console.warn("上级经销商信息无效或已禁用:", parentInfo);
					}
				} catch (error) {
					console.error("获取上级经销商信息失败:", error);
				}
			}

			res = allDealers;
		}

		// 过滤掉不可用的经销商（status=0）
		const availableDealers = res.filter((d: any) => d.status !== 0);

		// 保存全量经销商列表，用于品牌切换时重新过滤
		allDealers.value = availableDealers;

		// 如果已选中品牌，按品牌过滤经销商列表
		const filteredDealers = selectedBrandId.value
			? filterDealersByBrand(availableDealers)
			: availableDealers;

		dealerOptions.value = filteredDealers.map((d: any) => ({ id: d.id, name: d.name }));

		// 自动选择经销商（退货时优先选上级）
		if (dealerOptions.value.length > 0) {
			let selectedIndex = 0;
			// 退货时默认选择上级经销商
			if (selectedType.value === 1 && currentDealer.value?.parentId) {
				const parentIndex = dealerOptions.value.findIndex(
					(d: any) => d.id === currentDealer.value.parentId,
				);
				if (parentIndex >= 0) {
					selectedIndex = parentIndex;
				}
			}
			selectedDealerId.value = dealerOptions.value[selectedIndex].id;
			selectedDealerIndex.value = selectedIndex;
			selectedDealerName.value = dealerOptions.value[selectedIndex].name;

			// 加载默认选中经销商的品牌信息
			loadDealerBrands();
		} else {
			// 如果没有可选经销商，显示相应提示
			if (selectedType.value === 1) {
				uni.showToast({
					title: "没有可退货的目标经销商",
					icon: "none",
					duration: 2000,
				});
			}
		}
	} catch (error) {
		console.error("获取经销商列表失败:", error);
		uni.showToast({
			title: "获取经销商列表失败",
			icon: "error",
		});
	} finally {
		dealerSearchLoading.value = false;
	}
}

// 生成出库单号
function generateOutboundOrderNumber(): string {
	const timestamp = Date.now();
	const random = Math.floor(Math.random() * 1000);

	return `TR${timestamp}${random}`;
}

// 处理从扫码页面返回的数据
function handleScanResult(scanData: any[]) {
	if (scanData && scanData.length > 0) {
		// 将扫码数据转换为商品数据格式
		const processedData = scanData
			.map((item) => ({
				...getGoodsInfo(item.code),
				code: item.code,
				isNewScanned: false,
				expanded: false,
			}))
			.filter((item) => item.name); // 过滤无效数据

		scannedGoods.value = processedData;

		if (processedData.length > 0) {
			showScanResult("success", `成功导入 ${processedData.length} 件商品`);
		}
	}
}

// 接收扫码页面返回的数据
function onScanReturn(scannedItems: any[], statistics: any) {
	console.log("接收到扫码数据:", scannedItems, statistics);

	if (scannedItems && scannedItems.length > 0) {
		// 校验扫码商品品牌是否与所选品牌一致
		const mismatchItem = scannedItems.find(
			(item: any) => item.brandId && item.brandId !== selectedBrandId.value,
		);
		if (mismatchItem) {
			const mismatchBrandName = mismatchItem.brandName || "未知品牌";
			showScanResult(
				"error",
				`商品品牌"${mismatchBrandName}"与所选品牌"${selectedBrandName.value}"不一致`,
			);
			return;
		}

		// 按照新格式直接保存扫码原始数据，不进行格式转换
		// 保持扫码页面的原始数据格式，便于数据的完整性和一致性
		scannedGoods.value = scannedItems.map((item) => ({
			...item,
			expanded: false,
			isNewScanned: false,
		}));

		// 保存到缓存
		saveScanDataToCache();

		if (scannedItems.length > 0) {
			showScanResult("success", `成功导入 ${statistics.totalCount} 件商品`);
		}
	}
}

// 模拟获取商品信息
function getGoodsInfo(code: string) {
	// 这里应该调用实际的API获取商品信息
	const isBox = code.startsWith("X");
	const mockProducts = [
		"高端护肤品A",
		"奢华护肤品B",
		"专业护肤品C",
		"经典护肤品D",
		"限量护肤品E",
	];

	const product = mockProducts[Math.floor(Math.random() * mockProducts.length)];

	if (isBox) {
		return {
			name: product,
			type: "box",
			quantity: 20,
			productId: code.substring(1, 8),
			innerCodes: Array.from({ length: 20 }, (_, i) => `${code}_${i + 1}`),
		};
	} else {
		return {
			name: product,
			type: "loose",
			quantity: 1,
			productId: code.substring(0, 5),
		};
	}
}

// 显示扫码结果
function showScanResult(type: "success" | "error", message: string) {
	scanResult.value = { show: true, type, message };
	setTimeout(() => {
		scanResult.value.show = false;
	}, 2000);
}

// 复制出库单号
function copyTransferNo() {
	uni.setClipboardData({
		data: outboundOrderNumber.value,
		success() {
			showScanResult("success", "出库单号已复制");
		},
	});
}

// 拨打电话
function makeCall(phone: string) {
	uni.makePhoneCall({
		phoneNumber: phone,
	});
}

// 确认出库
function confirmOutbound() {
	if (!canConfirm.value) {
		showScanResult("error", "无法执行出库操作");
		return;
	}

	console.log("确认发货时的经销商信息:", {
		selectedDealerId: selectedDealerId.value,
		selectedDealerName: selectedDealerName.value,
		selectedDealerIndex: selectedDealerIndex.value,
	});

	uni.showModal({
		title: "确认发货",
		content: `确认发货 ${stats.value.totalQuantity} 件商品到 ${selectedDealerName.value}？`,
		success: (res) => {
			if (res.confirm) {
				executeOutbound();
			}
		},
	});
}

// 执行出库
async function executeOutbound() {
	try {
		uni.showLoading({ title: "发货中..." });

		// 重新组织扫码数据，确保与管理端格式一致
		const processedScannedItems = scannedGoods.value.map((item) => {
			// 创建新的对象，避免修改原始数据
			const processedItem = { ...item };

			// 确保米多码的 type 为 'product'，source 为 'miduo'
			if (item.isMiduo || item.source === "miduo") {
				processedItem.type = "product";
				processedItem.source = "miduo";
			} else if (item.type === "miduo") {
				// 修复 type 为 'miduo' 的情况
				processedItem.type = "product";
				processedItem.source = "miduo";
			}

			return processedItem;
		});

		// 准备出库数据，使用统一的扫码数据格式
		const outboundData = {
			transferOrderNumber: outboundOrderNumber.value, // 转运单号
			toDealerId: selectedDealerId.value, // 目标经销商ID
			toDealerName: selectedDealerName.value, // 目标经销商名称
			scannedItems: processedScannedItems, // 处理后的扫码数据
			type: selectedType.value, // 出库类型：0-正常出库，1-退货
			brandId: selectedBrandId.value, // 出货品牌ID
			brandName: selectedBrandName.value, // 出货品牌名称
		};

		console.log("发送出库数据:", outboundData);

		// 在发送请求前保存统计数据，避免清空缓存后丢失
		const finalStats = {
			totalQuantity: stats.value.totalQuantity,
			totalBoxes: stats.value.totalBoxes,
			totalLoose: stats.value.totalLoose,
			dealerName: selectedDealerName.value,
		};

		await service.inventory.transfer.outBound(outboundData);

		// 发货成功后立即清空扫码数据和缓存
		scannedGoods.value = [];
		clearScanDataCache();

		uni.hideLoading();

		// 显示发货成功提示，使用保存的统计数据
		uni.showModal({
			title: "发货成功",
			content: `已成功发货 ${finalStats.totalQuantity} 件商品到 ${finalStats.dealerName}`,
			showCancel: false,
			confirmText: "确定",
			success: () => {
				// 用户确认后返回上一页
				uni.navigateBack();
			},
		});
	} catch (error) {
		uni.hideLoading();
		showScanResult("error", error.message || "发货失败，请重试");
	}
}

// 返回
function goBack(force = false) {
	// 如果强制返回或没有扫码数据，直接返回
	if (force || scannedGoods.value.length === 0) {
		uni.navigateBack();
		return;
	}

	// 如果有扫码数据，询问是否保存
	uni.showModal({
		title: "提示",
		content: "当前有未发货的商品，确定要返回吗？返回后数据将被保存。",
		success: (res) => {
			if (res.confirm) {
				// 用户确认返回，保存数据到缓存
				saveScanDataToCache();
				uni.navigateBack();
			}
		},
	});
}

// 初始化数据
async function initData() {
	try {
		// 生成出库单号
		outboundOrderNumber.value = generateOutboundOrderNumber();

		// 默认设置为正常出库模式
		selectedType.value = 0;

		// 初始化经销商相关数据
		selectedDealerId.value = undefined;
		selectedDealerIndex.value = -1;
		selectedDealerName.value = "";
		dealerOptions.value = [];
		dealerSearchLoading.value = false;

		// 初始化用户经销商信息
		await initCurrentDealer();

		// 加载当前管理员的品牌列表作为出货品牌默认选项
		await loadAdminBrands();

		// 如果获取到用户信息，则加载经销商选项
		if (currentDealer.value) {
			await loadDealerOptions();
		}

		// 恢复缓存的扫码数据
		restoreScanDataFromCache();
	} catch (error) {
		console.error("初始化数据失败:", error);
		throw error;
	}
}

// 页面显示时处理扫码返回的数据
onMounted(async () => {
	try {
		await initData();
	} catch (error) {
		console.error("初始化失败:", error);
		uni.showToast({
			title: "初始化失败",
			icon: "error",
		});
	}
});

// 监听页面显示（用于处理从扫码页面返回的数据）
onShow(() => {
	console.log("页面激活，检查扫码数据...");

	// 获取从扫码页面返回的数据
	const pages = getCurrentPages();
	const currentPage = pages[pages.length - 1] as any;

	console.log("当前页面数据:", currentPage);

	if (currentPage.data && currentPage.data.scanResult) {
		console.log("发现页面数据中的扫码结果:", currentPage.data.scanResult);
		handleScanResult(currentPage.data.scanResult);
		// 清除数据避免重复处理
		currentPage.data.scanResult = null;
	}

	// 检查是否有直接设置的数据
	const currentVm = currentPage.$vm || currentPage;
	if (currentVm && currentVm.scannedItems && currentVm.scannedItems.length > 0) {
		console.log("发现直接设置的扫码数据:", currentVm.scannedItems);
		// 如果有直接设置的扫码数据，处理它
		onScanReturn(currentVm.scannedItems, currentVm.statistics);
		// 清除数据避免重复处理
		currentVm.scannedItems = [];
		currentVm.statistics = null;
	}
});

// 清空所有商品
function clearAllGoods() {
	if (scannedGoods.value.length === 0) {
		uni.showToast({
			title: "没有可清空的商品",
			icon: "none",
		});
		return;
	}

	uni.showModal({
		title: "确认清空",
		content: `确定要清空所有 ${scannedGoods.value.length} 件商品吗？此操作不可恢复。`,
		success: (res) => {
			if (res.confirm) {
				scannedGoods.value = [];
				// 清除缓存
				clearScanDataCache();
				showScanResult("success", "已清空所有商品");
			}
		},
	});
}
</script>

<style lang="scss" scoped>
// ===== 颜色变量 =====
$primary: #3b82f6;
$primary-dark: #2563eb;
$success: #10b981;
$warning: #f59e0b;
$danger: #ef4444;
$purple: #8b5cf6;

$text-primary: #1f2937;
$text-secondary: #4b5563;
$text-tertiary: #6b7280;
$text-quaternary: #9ca3af;

$border: #e5e7eb;
$border-light: #f3f4f6;
$bg-page: #f5f6fa;
$bg-white: #ffffff;
$bg-gray: #f9fafb;

// ===== 页面容器 =====
.outbound-page {
	min-height: 100vh;
	background: $bg-page;
	padding-bottom: 180rpx;
	padding-top: 20rpx;
}

// ===== 顶部导航栏 =====
.nav-bar {
	display: flex;
	align-items: center;
	background: linear-gradient(135deg, $primary 0%, $primary-dark 100%);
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
			font-size: 36rpx;
			font-weight: 600;
		}
	}

	.nav-right {
		.nav-order {
			color: rgba(255, 255, 255, 0.8);
			font-size: 22rpx;
			font-family: "Courier New", monospace;
			background: rgba(255, 255, 255, 0.15);
			padding: 8rpx 20rpx;
			border-radius: 24rpx;
		}
	}
}

// ===== 信息卡片 =====
.info-card {
	margin: 24rpx 24rpx 0;
	background: $bg-white;
	border-radius: 20rpx;
	box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.06);
	overflow: hidden;
}

.card-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 28rpx 32rpx;

	&.normal-mode {
		background: linear-gradient(135deg, $primary 0%, $primary-dark 100%);
	}

	&.return-mode {
		background: linear-gradient(135deg, $warning 0%, #d97706 100%);
	}

	.header-content {
		display: flex;
		align-items: center;
		gap: 16rpx;

		.header-icon {
			width: 44rpx;
			height: 44rpx;
			background: rgba(255, 255, 255, 0.2);
			border-radius: 50%;
			display: flex;
			align-items: center;
			justify-content: center;
		}

		.card-title {
			color: #fff;
			font-size: 30rpx;
			font-weight: 600;
		}
	}

	.mode-tag {
		padding: 8rpx 20rpx;
		border-radius: 30rpx;
		font-size: 22rpx;
		font-weight: 500;
		display: flex;
		align-items: center;
		gap: 8rpx;
		background: rgba(255, 255, 255, 0.2);

		text {
			color: #fff;
		}
	}
}

.info-content {
	padding: 20rpx 32rpx 28rpx;
}

.info-row {
	display: flex;
	align-items: center;
	padding: 24rpx 0;
	border-bottom: 2rpx solid $border-light;

	&:last-of-type {
		border-bottom: none;
	}

	.label-group {
		display: flex;
		align-items: center;
		gap: 10rpx;
		width: 180rpx;
		flex-shrink: 0;

		.label {
			color: $text-secondary;
			font-size: 26rpx;
			font-weight: 500;
		}

		.required-star {
			color: $danger;
			font-size: 26rpx;
		}
	}

	.value-group {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 12rpx;

		.value {
			font-size: 26rpx;
			font-weight: 500;
			color: $text-primary;

			&.mono {
				font-family: "Courier New", monospace;
			}
		}
	}

	.picker-wrapper {
		flex: 1;
	}

	.picker-value {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8rpx;

		.picker-text {
			font-size: 26rpx;
			font-weight: 500;
			color: $text-primary;
		}

		&.disabled {
			.picker-text {
				color: $text-quaternary;
			}
		}
	}
}

// ===== 经销商品牌 =====
.brands-section {
	margin-top: 16rpx;
	padding: 20rpx 24rpx;
	background: #f0f9ff;
	border-radius: 14rpx;
	border: 2rpx solid #dbeafe;

	.brands-header {
		display: flex;
		align-items: center;
		gap: 8rpx;
		margin-bottom: 12rpx;

		.brands-label {
			font-size: 22rpx;
			color: $text-tertiary;
		}
	}

	.brands-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 10rpx;

		.brand-tag {
			padding: 6rpx 18rpx;
			background: $primary;
			color: #fff;
			font-size: 22rpx;
			border-radius: 20rpx;
			font-weight: 500;
		}
	}
}

// ===== 产品明细区域 =====
.goods-section {
	margin: 24rpx;
	background: $bg-white;
	border-radius: 20rpx;
	box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.06);
	padding: 28rpx 28rpx 20rpx;

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 20rpx;

		.header-left {
			display: flex;
			align-items: center;
			gap: 14rpx;

			.section-icon {
				width: 48rpx;
				height: 48rpx;
				background: linear-gradient(135deg, $primary 0%, $primary-dark 100%);
				border-radius: 50%;
				display: flex;
				align-items: center;
				justify-content: center;
			}

			.section-info {
				.section-title {
					font-size: 30rpx;
					font-weight: 600;
					color: $text-primary;
				}
			}
		}

		.scan-btn {
			background: linear-gradient(135deg, $primary 0%, $primary-dark 100%);
			color: #fff;
			padding: 16rpx 28rpx;
			border-radius: 30rpx;
			font-size: 24rpx;
			font-weight: 500;
			display: flex;
			align-items: center;
			gap: 8rpx;
			box-shadow: 0 4rpx 12rpx rgba(59, 130, 246, 0.3);

			&:active {
				opacity: 0.85;
				transform: scale(0.96);
			}
		}
	}
}

// ===== 统计信息行 =====
.stats-card {
	display: flex;
	align-items: center;
	justify-content: space-around;
	padding: 24rpx 16rpx;
	margin-bottom: 20rpx;
	background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
	border-radius: 16rpx;
	border: 2rpx solid $border-light;

	.stat-item {
		flex: 1;
		text-align: center;

		.stat-value {
			display: block;
			font-size: 36rpx;
			font-weight: 700;
			margin-bottom: 4rpx;

			&.primary {
				color: $primary;
			}
			&.success {
				color: $success;
			}
			&.warning {
				color: $warning;
			}
			&.purple {
				color: $purple;
			}
		}

		.stat-label {
			font-size: 22rpx;
			color: $text-tertiary;
		}
	}

	.stat-divider {
		width: 2rpx;
		height: 48rpx;
		background: $border;
	}
}

// ===== 商品表格 =====
.goods-table-container {
	margin-bottom: 20rpx;
}

.table-card {
	border: 2rpx solid $border-light;
	border-radius: 16rpx;
	overflow: hidden;
}

.table-header {
	display: flex;
	background: #f8fafc;
	padding: 20rpx 16rpx;
	border-bottom: 2rpx solid $border;
	font-size: 22rpx;
	font-weight: 600;
	color: $text-secondary;
}

.th {
	text-align: center;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.table-body-scroll {
	max-height: 600rpx;
}

.table-row {
	display: flex;
	padding: 18rpx 16rpx;
	border-bottom: 2rpx solid $border-light;
	font-size: 24rpx;

	&.even {
		background: $bg-gray;
	}

	&:last-child {
		border-bottom: none;
	}
}

.td {
	text-align: center;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	display: flex;
	align-items: center;
	justify-content: center;

	&.mono {
		font-family: "Courier New", monospace;
	}
}

.col-code {
	width: 20%;
}
.col-name {
	width: 32%;
}
.col-box {
	width: 16%;
}
.col-loose {
	width: 16%;
}
.col-total {
	width: 16%;
}

.box-count {
	color: $success;
	font-weight: 600;
}

.loose-count {
	color: $warning;
	font-weight: 600;
}

.total-count {
	color: $primary;
	font-weight: 700;
	font-size: 26rpx;
}

// 表格尾
.table-footer {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 20rpx 24rpx;
	background: #f8fafc;
	border-top: 2rpx solid $border;

	.footer-text {
		font-size: 24rpx;
		color: $text-tertiary;
		font-weight: 500;
	}

	.footer-actions {
		display: flex;
		gap: 16rpx;

		.action-btn {
			padding: 12rpx 24rpx;
			border-radius: 20rpx;
			font-size: 22rpx;
			font-weight: 500;
			display: flex;
			align-items: center;
			gap: 6rpx;

			&:active {
				opacity: 0.8;
				transform: scale(0.96);
			}

			&.clear-btn {
				background: linear-gradient(135deg, $danger 0%, #dc2626 100%);
				color: #fff;
			}

			&.detail-btn {
				background: linear-gradient(135deg, $primary 0%, $primary-dark 100%);
				color: #fff;
			}
		}
	}
}

// ===== 空状态 =====
.empty-state {
	text-align: center;
	padding: 80rpx 32rpx;

	.empty-icon-wrap {
		margin-bottom: 24rpx;
		opacity: 0.4;
	}

	.empty-title {
		font-size: 30rpx;
		font-weight: 600;
		color: $text-secondary;
		margin-bottom: 12rpx;
		display: block;
	}

	.empty-tip {
		font-size: 24rpx;
		color: $text-quaternary;
		display: block;
	}
}

// ===== 底部操作栏 =====
.bottom-bar {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	background: $bg-white;
	padding: 20rpx 24rpx calc(20rpx + env(safe-area-inset-bottom));
	border-top: 2rpx solid $border;
	z-index: 100;
	box-shadow: 0 -8rpx 30rpx rgba(0, 0, 0, 0.06);

	.bottom-bar-inner {
		display: flex;
		align-items: center;
		gap: 20rpx;
	}

	.bottom-summary {
		display: flex;
		align-items: baseline;
		gap: 6rpx;
		flex-shrink: 0;

		.bottom-total {
			font-size: 40rpx;
			font-weight: 700;
			color: $primary;
		}

		.bottom-unit {
			font-size: 24rpx;
			color: $text-tertiary;
		}
	}

	.confirm-btn {
		flex: 1;
		background: linear-gradient(135deg, $success 0%, #059669 100%);
		color: #fff;
		padding: 22rpx;
		border-radius: 18rpx;
		font-size: 30rpx;
		font-weight: 600;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;
		box-shadow: 0 6rpx 20rpx rgba(16, 185, 129, 0.35);

		&:active {
			opacity: 0.9;
			transform: scale(0.98);
		}

		&.disabled {
			background: $text-quaternary;
			box-shadow: none;

			&:active {
				transform: none;
				opacity: 1;
			}
		}
	}
}

// ===== 扫码结果 Toast =====
.scan-toast {
	position: fixed;
	top: 180rpx;
	left: 50%;
	transform: translateX(-50%);
	padding: 18rpx 32rpx;
	border-radius: 40rpx;
	display: flex;
	align-items: center;
	gap: 10rpx;
	z-index: 1000;
	animation: toastIn 0.3s ease;
	box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.15);
	font-size: 26rpx;
	color: #fff;

	&.success {
		background: $success;
	}

	&.error {
		background: $danger;
	}

	.scan-toast-text {
		color: #fff;
	}
}

@keyframes toastIn {
	from {
		opacity: 0;
		transform: translateX(-50%) translateY(-30rpx) scale(0.9);
	}
	to {
		opacity: 1;
		transform: translateX(-50%) translateY(0) scale(1);
	}
}

// ===== 详情弹窗 =====
.detail-overlay {
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background: rgba(0, 0, 0, 0.5);
	z-index: 1000;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 40rpx;
	box-sizing: border-box;
	animation: overlayIn 0.2s ease;
}

@keyframes overlayIn {
	from {
		opacity: 0;
	}
	to {
		opacity: 1;
	}
}

.detail-modal {
	background: $bg-white;
	border-radius: 24rpx;
	width: 92%;
	max-width: 700rpx;
	max-height: 80vh;
	display: flex;
	flex-direction: column;
	box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.2);
	animation: modalIn 0.25s ease;
}

@keyframes modalIn {
	from {
		opacity: 0;
		transform: scale(0.92) translateY(40rpx);
	}
	to {
		opacity: 1;
		transform: scale(1) translateY(0);
	}
}

.detail-modal-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 28rpx 36rpx;
	border-bottom: 2rpx solid $border-light;

	.detail-modal-title {
		font-size: 32rpx;
		font-weight: 600;
		color: $text-primary;
	}
}

.detail-modal-body {
	padding: 20rpx 28rpx;
	max-height: 65vh;
}

.detail-item {
	border: 2rpx solid $border-light;
	border-radius: 14rpx;
	margin-bottom: 16rpx;
	overflow: hidden;

	.detail-item-header {
		padding: 22rpx 24rpx;
		display: flex;
		justify-content: space-between;
		align-items: center;

		&:active {
			background: $bg-gray;
		}
	}

	.detail-item-info {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 12rpx;

		.detail-item-name {
			font-size: 26rpx;
			font-weight: 500;
			color: $text-primary;
		}

		.detail-item-badge {
			font-size: 20rpx;
			padding: 4rpx 14rpx;
			border-radius: 12rpx;
			font-weight: 500;
			flex-shrink: 0;

			&.badge-box {
				background: #d1fae5;
				color: #065f46;
			}

			&.badge-loose {
				background: #fef3c7;
				color: #92400e;
			}
		}
	}

	.detail-item-meta {
		display: flex;
		align-items: center;
		gap: 12rpx;

		.detail-item-qty {
			font-size: 26rpx;
			color: $primary;
			font-weight: 600;
		}
	}
}

.detail-inner {
	border-top: 2rpx solid $border-light;
	padding: 16rpx 24rpx;
	background: $bg-gray;

	.detail-inner-code {
		padding: 10rpx 0;
		border-bottom: 2rpx solid $border-light;

		&:last-child {
			border-bottom: none;
		}

		.inner-code-text {
			font-size: 22rpx;
			color: $text-tertiary;
			font-family: "Courier New", monospace;
		}
	}
}

// ===== 经销商选择弹窗 =====
.dealer-modal {
	width: 92%;
	max-width: 700rpx;
	box-sizing: border-box;
}

.dealer-search-box {
	padding: 20rpx 28rpx;
	border-bottom: 2rpx solid $border-light;

	.dealer-search-input {
		display: flex;
		align-items: center;
		gap: 12rpx;
		background: $bg-gray;
		border-radius: 32rpx;
		padding: 14rpx 24rpx;

		.dealer-search-field {
			flex: 1;
			font-size: 26rpx;
			color: $text-primary;
		}

		.dealer-search-placeholder {
			color: $text-quaternary;
		}
	}
}

.dealer-modal-body {
	flex: 1;
	max-height: 55vh;
}

.dealer-list {
	box-sizing: border-box;
	padding: 12rpx 16rpx;
}

.dealer-empty {
	padding: 60rpx 0;
	display: flex;
	justify-content: center;
	align-items: center;

	.dealer-empty-text {
		font-size: 26rpx;
		color: $text-quaternary;
	}
}

.dealer-item {
	display: flex;
	justify-content: space-between;
	align-items: center;
	box-sizing: border-box;
	padding: 26rpx 24rpx;
	border-radius: 14rpx;
	margin-bottom: 8rpx;

	&:active {
		background: $bg-gray;
	}

	&.active {
		background: rgba(59, 130, 246, 0.08);

		.dealer-item-name {
			color: $primary;
			font-weight: 600;
		}
	}

	.dealer-item-name {
		flex: 1;
		font-size: 28rpx;
		color: $text-primary;
	}
}

.dealer-modal-footer {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 24rpx;
	padding: 20rpx 28rpx 28rpx;
	border-top: 2rpx solid $border-light;

	.dealer-footer-btn {
		flex: 1;
		height: 76rpx;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 38rpx;
		font-size: 28rpx;
		font-weight: 500;
	}

	.cancel-btn {
		background: $bg-gray;
		color: $text-secondary;
	}
}
</style>
