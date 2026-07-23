<template>
	<view class="outbound-page">
		<!-- 页面标题 -->
		<!-- 基本信息卡片 -->
		<view class="info-card">
			<view class="card-header" :class="selectedType === 1 ? 'return-mode' : 'normal-mode'">
				<view class="header-content">
					<view class="header-icon">
						<uni-icons
							:type="selectedType === 1 ? 'undo' : 'shopping-cart'"
							size="20"
							color="#fff"
						/>
					</view>
					<text class="card-title">基本信息</text>
				</view>
				<view v-if="selectedType === 1" class="mode-tag return-tag">
					<uni-icons type="undo" size="12" color="#fff" />
					<text>退货模式</text>
				</view>
				<view v-else class="mode-tag normal-tag">
					<uni-icons type="checkmarkempty" size="12" color="#fff" />
					<text>正常出库</text>
				</view>
			</view>

			<view class="info-content">
				<view class="info-row">
					<view class="label-group">
						<uni-icons type="list" size="16" color="#6b7280" />
						<text class="label">转运单号</text>
					</view>
					<view class="value-group" @click="copyTransferNo">
						<text class="value">{{ outboundOrderNumber }}</text>
						<uni-icons type="copy" size="16" color="#3b82f6" />
					</view>
				</view>

				<view class="info-row">
					<view class="label-group">
						<uni-icons type="gear" size="16" color="#6b7280" />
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
							<uni-icons type="arrowdown" size="14" color="#9ca3af" />
						</view>
					</picker>
				</view>

				<!-- 出货品牌选择（基于当前管理员品牌，必选） -->
				<view class="info-row">
					<view class="label-group">
						<uni-icons type="flag" size="16" color="#6b7280" />
						<text class="label">出货品牌</text>
						<text style="color: #ef4444; margin-left: 4rpx;">*</text>
					</view>
					<picker @change="handleBrandChange" :value="selectedBrandIndex" :range="adminBrands" range-key="name" class="picker-wrapper">
						<view class="picker-value">
							<text class="picker-text" v-if="!selectedBrandName">请选择出货品牌</text>
							<text class="picker-text" v-else>{{ selectedBrandName }}</text>
							<uni-icons type="arrowdown" size="14" color="#9ca3af" />
						</view>
					</picker>
				</view>

				<view class="info-row">
					<view class="label-group">
						<uni-icons type="person" size="16" color="#6b7280" />
						<text class="label">目标经销商</text>
					</view>
					<picker
						@change="handleDealerChange"
						:value="selectedDealerIndex"
						:range="dealerOptions"
						range-key="name"
						:disabled="dealerSearchLoading || dealerOptions.length === 0"
						class="picker-wrapper"
					>
						<view
							class="picker-value"
							:class="{ disabled: dealerSearchLoading || dealerOptions.length === 0 }"
						>
							<text class="picker-text" v-if="dealerSearchLoading">加载中...</text>
							<text class="picker-text" v-else>{{
								selectedDealerName ||
								(dealerOptions && dealerOptions.length === 0
									? "暂无可选经销商"
									: "请选择经销商")
							}}</text>
							<uni-icons
								v-if="!dealerSearchLoading"
								type="arrowdown"
								size="14"
								color="#9ca3af"
							/>
							<uni-icons v-else type="spinner-cycle" size="14" color="#9ca3af" />
						</view>
					</picker>
				</view>

				<!-- 经销商品牌信息 -->
				<view v-if="selectedDealerId" class="brands-row">
					<view class="label-group">
						<uni-icons type="tag" size="16" color="#6b7280" />
						<text class="label">代理品牌</text>
					</view>
					<view class="brands-content">
						<text v-if="brandsLoading" class="brands-loading">加载中...</text>
						<text v-else-if="selectedDealerBrands.length === 0" class="brands-empty">暂无品牌信息</text>
						<view v-else class="brands-list">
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
	</view>

	<!-- 商品明细区域 -->
		<view class="goods-section">
			<view class="section-header">
				<view class="header-left">
					<view class="section-icon">
						<uni-icons type="list" size="18" color="#3b82f6" />
					</view>
					<view class="section-info">
						<text class="section-title">产品明细</text>
						<text class="section-desc">扫码添加商品到出库清单</text>
					</view>
				</view>
				<view class="scan-btn" @click="goToScanPage" v-if="selectedDealerId">
					<uni-icons type="scan" size="16" color="#fff" />
					<text>添加商品</text>
				</view>
			</view>

			<!-- 统计信息卡片 -->
			<!-- <view class="stats-card">
                <view class="stats-header">
                    <text class="stats-title">总数统计</text>
                    <text class="stats-count">{{ stats.totalQuantity }} 件</text>
                </view>
                <view class="stats-grid">
                    <view class="stat-item">
                        <view class="stat-icon box-icon">
                            <uni-icons type="wallet" size="20" color="#10B981"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalBoxes }}</text>
                            <text class="stat-label">整箱</text>
                        </view>
                    </view>
                    <view class="stat-item">
                        <view class="stat-icon loose-icon">
                            <uni-icons type="gear" size="20" color="#F59E0B"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalLoose }}</text>
                            <text class="stat-label">散件</text>
                        </view>
                    </view>
                    <view class="stat-item">
                        <view class="stat-icon product-icon">
                            <uni-icons type="shop" size="20" color="#3B82F6"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalProducts }}</text>
                            <text class="stat-label">品种</text>
                        </view>
                    </view>
                    <view class="stat-item">
                        <view class="stat-icon total-icon">
                            <uni-icons type="star" size="20" color="#8B5CF6"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalQuantity }}</text>
                            <text class="stat-label">总计</text>
                        </view>
                    </view>
                </view>
            </view> -->

			<!-- 商品明细表格 -->
			<view class="goods-table-container" v-if="scannedGoods.length > 0">
				<view class="table-card">
					<view class="table-header">
						<view class="col col-code">
							<text class="header-text">货号</text>
						</view>
						<view class="col col-name">
							<text class="header-text">商品名称</text>
						</view>

						<view class="col col-total">
							<text class="header-text">总计</text>
						</view>
					</view>
					<view class="table-body">
						<view
							v-for="(item, index) in groupedGoods"
							:key="index"
							class="table-row"
							:class="{ even: index % 2 === 1 }"
						>
							<view class="col col-code">
								<text class="code-text">{{ item.productCode || "-" }}</text>
							</view>
							<view class="col col-name">
								<text class="name-text" :title="item.name">{{
									item.name || "未知商品"
								}}</text>
							</view>

							<view class="col col-total">
								<text class="count-text total-count">{{
									item.totalCount || 0
								}}</text>
							</view>
						</view>
					</view>
					<view class="table-footer">
						<view class="footer-left">
							<view class="total-info">
								<text class="footer-text"
									>货品总量：{{ stats.totalQuantity }} 件</text
								>
							</view>
						</view>
						<view class="footer-right">
							<view class="action-btn clear-btn" @click="clearAllGoods">
								<uni-icons type="trash" size="14" color="#fff" />
								<text>清空</text>
							</view>
							<view class="action-btn view-detail-btn" @click="showDetailModal">
								<uni-icons type="eye" size="14" color="#fff" />
								<text>查看明细</text>
							</view>
						</view>
					</view>
				</view>
			</view>

			<!-- 空状态 -->
			<view v-else class="empty-state">
				<view class="empty-icon">
					<uni-icons type="scan" size="64" color="#d1d5db" />
				</view>
				<text class="empty-text">暂无扫码商品</text>
			</view>
		</view>

		<!-- 商品详情弹窗 -->
		<view v-if="showDetail" class="detail-modal" @click="closeDetailModal">
			<view class="modal-content" @click.stop>
				<view class="modal-header">
					<text class="modal-title">商品详情</text>
					<uni-icons type="close" size="20" color="#666" @click="closeDetailModal" />
				</view>
				<view class="modal-body">
					<view v-for="(item, index) in scannedGoods" :key="index" class="detail-item">
						<view class="item-header" @click="item.expanded = !item.expanded">
							<view class="item-info">
								<text class="item-name">{{ item.productName || "未知商品" }}</text>
								<text class="item-type">{{
									item.type === "box" ? "整箱" : "散件"
								}}</text>
							</view>
							<view class="item-actions">
								<text class="item-count"
									>{{
										item.type === "box" ? item.productCodes?.length || 0 : 1
									}}件</text
								>
								<uni-icons
									v-if="item.type === 'box' && item.productCodes?.length > 0"
									:type="item.expanded ? 'arrowup' : 'arrowdown'"
									size="16"
									color="#666"
								/>
							</view>
						</view>
						<!-- 箱码内部产品展开 -->
						<view
							v-if="item.expanded && item.productCodes?.length > 0"
							class="inner-codes"
						>
							<view
								v-for="(code, codeIndex) in item.productCodes"
								:key="codeIndex"
								class="inner-code-item"
							>
								<text class="code-text">{{ code }}</text>
							</view>
						</view>
					</view>
				</view>
			</view>
		</view>

		<!-- 底部确认按钮 -->
		<view class="bottom-actions">
			<view class="confirm-btn" :class="{ disabled: !canConfirm }" @click="confirmOutbound">
				<view class="btn-content">
					<uni-icons type="checkmarkempty" size="20" color="#fff" />
					<view class="btn-text">
						<text class="btn-title">确认发货</text>
						<text class="btn-subtitle">{{ stats.totalQuantity }}件商品</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 扫码结果提示 -->
		<view v-if="scanResult.show" class="scan-result" :class="scanResult.type">
			<uni-icons
				:type="scanResult.type === 'success' ? 'checkmarkempty' : 'closempty'"
				size="16"
				color="#fff"
			/>
			<text style="margin-left: 8px">{{ scanResult.message }}</text>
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

// 全量经销商列表（未按品牌过滤），用于品牌变化时重新过滤
const allDealers = ref<any[]>([]);

/**
 * 标准化 brandIds：后端 simple-array 可能返回字符串或 string[]，统一转为 string[]
 */
function normalizeBrandIds(brandIds: any): string[] {
	if (!brandIds) return [];
	if (typeof brandIds === 'string') return brandIds.split(',').filter(Boolean);
	if (Array.isArray(brandIds)) return brandIds.map(String);
	return [String(brandIds)];
}

/**
 * 根据当前选中的品牌过滤经销商列表
 */
function filterDealersByBrand(dealers: any[]): any[] {
	if (!selectedBrandId.value || !dealers.length) return dealers;
	return dealers.filter((d: any) =>
		normalizeBrandIds(d.brandIds).includes(String(selectedBrandId.value))
	);
}

// 目标经销商品牌信息
const selectedDealerBrands = ref<any[]>([]);
const brandsLoading = ref(false);

// 出货品牌选择
const selectedBrandId = ref<number | undefined>(undefined);
const selectedBrandName = ref('');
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

// 处理目标经销商选择变化
function handleDealerChange(e: any) {
	const index = e.detail.value;
	selectedDealerIndex.value = index;
	selectedDealerId.value = dealerOptions.value[index]?.id;
	selectedDealerName.value = dealerOptions.value[index]?.name || "";

	console.log("经销商选择变化:", {
		index,
		dealerId: selectedDealerId.value,
		dealerName: selectedDealerName.value,
	});

	// 加载经销商品牌信息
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
			(d: any) => d.id === selectedDealerId.value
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
			id: selectedDealerId.value
		});

		console.log('经销商信息:', dealerInfo);
		console.log('品牌IDs:', dealerInfo.brandIds);

		if (dealerInfo.brandIds && dealerInfo.brandIds.length > 0) {
			try {
				const brands = await service.brand.brand.list({
					status: 1
				});

				const filteredBrands = (brands || []).filter((b: any) =>
					dealerInfo.brandIds.map(String).includes(String(b.id))
				);
				selectedDealerBrands.value = filteredBrands;
			} catch (err) {
				console.error('获取品牌列表失败:', err);
				selectedDealerBrands.value = [];
			}
		} else {
			selectedDealerBrands.value = [];
		}
	} catch (error) {
		console.error('加载经销商品牌信息失败:', error);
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
		console.error('加载管理员品牌列表失败:', err);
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

		dealerOptions.value = filteredDealers
			.map((d: any) => ({ id: d.id, name: d.name }));

		// 自动选择经销商（退货时优先选上级）
		if (dealerOptions.value.length > 0) {
			let selectedIndex = 0;
			// 退货时默认选择上级经销商
			if (selectedType.value === 1 && currentDealer.value?.parentId) {
				const parentIndex = dealerOptions.value.findIndex(
					(d: any) => d.id === currentDealer.value.parentId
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
		const mismatchItem = scannedItems.find((item: any) => item.brandId && item.brandId !== selectedBrandId.value);
		if (mismatchItem) {
			const mismatchBrandName = mismatchItem.brandName || '未知品牌';
			showScanResult("error", `商品品牌"${mismatchBrandName}"与所选品牌"${selectedBrandName.value}"不一致`);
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
// 全局变量定义
$primary-color: #3b82f6;
$primary-light: #60a5fa;
$primary-dark: #1d4ed8;
$success-color: #10b981;
$success-light: #34d399;
$warning-color: #f59e0b;
$warning-light: #fbbf24;
$error-color: #ef4444;
$error-light: #f87171;
$text-primary: #111827;
$text-secondary: #374151;
$text-tertiary: #6b7280;
$text-quaternary: #9ca3af;
$border-color: #e5e7eb;
$border-light: #f3f4f6;
$background-light: #f9fafb;
$background-white: #ffffff;
$background-gray: #f3f4f6;
$shadow-xs: 0 1rpx 2rpx rgba(0, 0, 0, 0.05);
$shadow-sm: 0 2rpx 4rpx rgba(0, 0, 0, 0.06);
$shadow-md: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
$shadow-lg: 0 8rpx 24rpx rgba(0, 0, 0, 0.12);
$shadow-xl: 0 16rpx 48rpx rgba(0, 0, 0, 0.16);
$border-radius-xs: 6rpx;
$border-radius-sm: 8rpx;
$border-radius-md: 12rpx;
$border-radius-lg: 16rpx;
$border-radius-xl: 20rpx;
$border-radius-2xl: 24rpx;

// 字体规范
$font-size-xs: 20rpx;
$font-size-sm: 24rpx;
$font-size-base: 28rpx;
$font-size-lg: 32rpx;
$font-size-xl: 36rpx;
$font-size-2xl: 40rpx;
$font-size-3xl: 48rpx;

$font-weight-normal: 400;
$font-weight-medium: 500;
$font-weight-semibold: 600;
$font-weight-bold: 700;

// 间距规范
$spacing-xs: 8rpx;
$spacing-sm: 12rpx;
$spacing-md: 16rpx;
$spacing-lg: 20rpx;
$spacing-xl: 24rpx;
$spacing-2xl: 32rpx;
$spacing-3xl: 40rpx;
$spacing-4xl: 48rpx;

.outbound-page {
	min-height: 100vh;
	background: $background-light;
	padding-bottom: 160rpx;
}

// 页面标题
.page-header {
	background: linear-gradient(135deg, $primary-color 0%, $primary-dark 100%);
	padding: $spacing-4xl $spacing-2xl $spacing-3xl;
	color: $background-white;
	text-align: center;
	position: relative;
	overflow: hidden;

	&::before {
		content: "";
		position: absolute;
		top: -50%;
		right: -20%;
		width: 200%;
		height: 200%;
		background: radial-gradient(circle, rgba(255, 255, 255, 0.1) 0%, transparent 70%);
		pointer-events: none;
	}

	.page-title {
		font-size: $font-size-3xl;
		font-weight: $font-weight-bold;
		margin-bottom: $spacing-sm;
		position: relative;
		z-index: 1;
	}

	.page-subtitle {
		font-size: $font-size-base;
		opacity: 0.9;
		position: relative;
		z-index: 1;
	}
}

.top-nav {
	position: sticky;
	top: 0;
	z-index: 100;
	background: $background-white;
	padding: $spacing-2xl;
	display: flex;
	justify-content: space-between;
	align-items: center;
	border-bottom: 1px solid $border-color;

	.nav-title {
		font-size: $font-size-xl;
		font-weight: $font-weight-semibold;
		color: $text-primary;
	}
}

.info-card {
	margin: $spacing-2xl;
	background: $background-white;
	border-radius: $border-radius-xl;
	padding: 0;
	box-shadow: $shadow-lg;
	border: 1px solid $border-light;
	overflow: hidden;

	.card-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: $spacing-2xl;
		position: relative;

		&.normal-mode {
			background: linear-gradient(135deg, $primary-color 0%, $primary-dark 100%);
		}

		&.return-mode {
			background: linear-gradient(135deg, $warning-color 0%, #d97706 100%);
		}

		.header-content {
			display: flex;
			align-items: center;
			gap: $spacing-md;

			.header-icon {
				width: 40rpx;
				height: 40rpx;
				background: rgba(255, 255, 255, 0.2);
				border-radius: 50%;
				display: flex;
				align-items: center;
				justify-content: center;
			}

			.card-title {
				font-size: $font-size-xl;
				font-weight: $font-weight-bold;
				color: $background-white;
			}
		}

		.mode-tag {
			padding: $spacing-sm $spacing-lg;
			border-radius: $border-radius-2xl;
			font-size: $font-size-sm;
			font-weight: $font-weight-semibold;
			display: flex;
			align-items: center;
			gap: $spacing-xs;
			background: rgba(255, 255, 255, 0.2);
			backdrop-filter: blur(10rpx);

			text {
				color: $background-white;
			}
		}
	}

	.info-content {
		padding: $spacing-2xl;
	}

	.info-row {
		display: flex;
		align-items: center;
		margin-bottom: $spacing-2xl;
		padding: $spacing-lg;
		background: $background-gray;
		border-radius: $border-radius-lg;
		border: 1px solid $border-light;
		transition: all 0.2s ease;
		position: relative;

		&:last-child {
			margin-bottom: 0;
		}

		&:hover {
			background: #f8fafc;
			border-color: $primary-light;
		}

		.label-group {
			display: flex;
			align-items: center;
			gap: $spacing-sm;
			width: 200rpx;
			flex-shrink: 0;

			.label {
				color: $text-secondary;
				font-weight: $font-weight-semibold;
				font-size: $font-size-base;
			}
		}

		.value-group {
			flex: 1;
			display: flex;
			align-items: center;
			justify-content: space-between;
			cursor: pointer;
			padding: $spacing-sm 0;

			.value {
				color: $text-primary;
				font-weight: $font-weight-semibold;
				font-size: $font-size-base;
				font-family: "Courier New", monospace;
			}
		}

		.picker-wrapper {
			flex: 1;
			display: flex;
			align-items: center;
			justify-content: flex-end;
			min-height: 60rpx;
			position: relative;
			z-index: 1;
		}

		.picker-value {
			flex: 1;
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: $spacing-md $spacing-lg;
			cursor: pointer;
			transition: all 0.2s ease;
			min-height: 60rpx;
			background: $background-white;
			border-radius: $border-radius-md;
			border: 1px solid $border-color;
			box-shadow: $shadow-xs;

			&:hover {
				border-color: $primary-color;
				box-shadow: $shadow-sm;
			}

			.picker-text {
				color: $text-primary;
				font-weight: $font-weight-medium;
				font-size: $font-size-base;
			}

			&.disabled {
				background: $background-gray;
				border-color: $border-light;
				cursor: not-allowed;

				.picker-text {
					color: $text-quaternary;
				}

				&:hover {
					border-color: $border-light;
					box-shadow: $shadow-xs;
				}
			}
		}
	}

	.brands-row {
		display: flex;
		align-items: flex-start;
		padding: $spacing-md $spacing-lg;
		background: $background-gray;
		border-radius: $border-radius-md;
		border: 1px solid $border-light;
		margin-top: $spacing-md;

		.label-group {
			display: flex;
			align-items: center;
			gap: $spacing-sm;
			width: 200rpx;
			flex-shrink: 0;

			.label {
				color: $text-secondary;
				font-weight: $font-weight-semibold;
				font-size: $font-size-base;
			}
		}

		.brands-content {
			flex: 1;
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			gap: $spacing-sm;

			.brands-loading,
			.brands-empty {
				color: $text-quaternary;
				font-size: $font-size-sm;
			}

			.brands-list {
				display: flex;
				flex-wrap: wrap;
				gap: $spacing-sm;

				.brand-tag {
					display: inline-block;
					padding: 6rpx 16rpx;
					background: #667eea;
					color: $background-white;
					font-size: $font-size-sm;
					font-weight: $font-weight-medium;
					border-radius: $border-radius-md;
					box-shadow: 0 2rpx 8rpx rgba(102, 126, 234, 0.2);
					transition: all 0.2s ease;

					&:hover {
						transform: translateY(-2rpx);
						box-shadow: 0 4rpx 12rpx rgba(102, 126, 234, 0.3);
					}
				}
			}
		}
	}
}

.goods-section {
	margin: $spacing-2xl;
	background: $background-white;
	border-radius: $border-radius-xl;
	padding: $spacing-2xl;
	box-shadow: $shadow-lg;
	border: 1px solid $border-light;

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: $spacing-2xl;
		padding-bottom: $spacing-xl;
		border-bottom: 2rpx solid $border-light;

		.header-left {
			display: flex;
			align-items: center;
			gap: $spacing-md;

			.section-icon {
				width: 48rpx;
				height: 48rpx;
				background: linear-gradient(135deg, $primary-color 0%, $primary-dark 100%);
				border-radius: 50%;
				display: flex;
				align-items: center;
				justify-content: center;
				box-shadow: $shadow-sm;
			}

			.section-info {
				.section-title {
					font-size: $font-size-xl;
					font-weight: $font-weight-bold;
					color: $text-primary;
					margin-bottom: $spacing-xs;
					display: block;
				}

				.section-desc {
					font-size: $font-size-sm;
					color: $text-tertiary;
					display: block;
				}
			}
		}

		.scan-btn {
			background: linear-gradient(135deg, $primary-color 0%, $primary-dark 100%);
			color: $background-white;
			padding: $spacing-md $spacing-xl;
			border-radius: $border-radius-2xl;
			font-size: $font-size-base;
			font-weight: $font-weight-semibold;
			display: flex;
			align-items: center;
			gap: $spacing-xs;
			cursor: pointer;
			transition: all 0.2s ease;
			box-shadow: $shadow-md;

			&:active {
				transform: scale(0.95);
				box-shadow: $shadow-sm;
			}
		}
	}

	.stats-card {
		margin-bottom: $spacing-2xl;
		padding: $spacing-2xl;
		background: #fafbfc;
		border-radius: $border-radius-lg;
		border: 1px solid $border-color;
		box-shadow: $shadow-md;

		.stats-header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-bottom: $spacing-2xl;
			padding-bottom: $spacing-xl;
			border-bottom: 2rpx solid $border-color;

			.stats-title {
				font-size: $font-size-xl;
				font-weight: $font-weight-semibold;
				color: $text-primary;
			}

			.stats-count {
				font-size: $font-size-lg;
				font-weight: $font-weight-semibold;
				color: $primary-color;
				background: #eff6ff;
				padding: $spacing-sm $spacing-lg;
				border-radius: $border-radius-lg;
			}
		}

		.stats-grid {
			display: grid;
			grid-template-columns: repeat(4, 1fr);
			gap: $spacing-lg;

			.stat-item {
				text-align: center;
				padding: $spacing-xl $spacing-md;
				background: $background-white;
				border-radius: $border-radius-lg;
				border: 1px solid $border-color;
				transition: all 0.2s ease;
				box-shadow: $shadow-sm;

				&:hover {
					transform: translateY(-4rpx);
					box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.1);
				}

				.stat-icon {
					margin-bottom: $spacing-sm;

					&.box-icon {
						color: $success-color;
					}

					&.loose-icon {
						color: $warning-color;
					}

					&.product-icon {
						color: $primary-color;
					}

					&.total-icon {
						color: #8b5cf6;
					}
				}

				.stat-info {
					.stat-value {
						display: block;
						font-size: $font-size-2xl;
						font-weight: $font-weight-bold;
						color: $text-primary;
						margin-bottom: $spacing-xs;
					}

					.stat-label {
						display: block;
						font-size: $font-size-sm;
						color: $text-secondary;
						font-weight: $font-weight-medium;
					}
				}
			}
		}
	}

	.goods-table-container {
		.table-card {
			border: 1px solid $border-light;
			border-radius: $border-radius-xl;
			overflow: hidden;
			background: $background-white;
			box-shadow: $shadow-md;
			margin-bottom: $spacing-2xl;

			.table-header {
				display: flex;
				background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
				padding: $spacing-lg 0;
				border-bottom: 2rpx solid $border-color;

				.col {
					display: flex;
					align-items: center;
					padding: 0 $spacing-sm;

					&.col-code {
						justify-content: flex-start;
						text-align: left;
					}

					&.col-name {
						justify-content: flex-start;
						text-align: left;
					}

					&.col-total {
						justify-content: flex-end;
						text-align: right;
					}

					.header-text {
						font-size: $font-size-sm;
						font-weight: $font-weight-bold;
						color: $text-secondary;
					}
				}
			}

			.table-body {
				.table-row {
					display: flex;
					padding: $spacing-lg 0;
					border-bottom: 1px solid $border-light;
					transition: all 0.2s ease;

					&:hover {
						background: #f8fafc;
						transform: translateY(-1rpx);
						box-shadow: $shadow-xs;
					}

					&.even {
						background: #fafbfc;

						&:hover {
							background: #f1f5f9;
						}
					}

					&:last-child {
						border-bottom: none;
					}

					.col {
						display: flex;
						align-items: center;
						padding: 0 $spacing-sm;
						overflow: hidden;
						text-overflow: ellipsis;
						white-space: nowrap;

						&.col-code {
							justify-content: flex-start;
							text-align: left;
						}

						&.col-name {
							justify-content: flex-start;
							text-align: left;
						}

						&.col-total {
							justify-content: flex-end;
							text-align: right;
						}

						.code-text {
							font-family: "Courier New", monospace;
							font-weight: $font-weight-bold;
							font-size: $font-size-sm;
							color: $primary-color;
							background: rgba(59, 130, 246, 0.1);
							padding: $spacing-xs $spacing-sm;
							border-radius: $border-radius-sm;
							border: 1px solid rgba(59, 130, 246, 0.2);
						}

						.name-text {
							font-weight: $font-weight-medium;
							font-size: $font-size-sm;
							color: $text-primary;
							text-align: left;
							justify-content: flex-start;
							line-height: 1.4;
						}

						.count-text {
							font-weight: $font-weight-bold;
							font-size: $font-size-sm;
							padding: $spacing-xs $spacing-sm;
							border-radius: $border-radius-sm;
							min-width: 40rpx;
							text-align: right;
							justify-content: flex-end;

							&.total-count {
								color: $primary-color;
								background: rgba(59, 130, 246, 0.1);
								border: 1px solid rgba(59, 130, 246, 0.2);
							}
						}
					}
				}
			}

			.table-footer {
				display: flex;
				justify-content: space-between;
				align-items: center;
				padding: $spacing-2xl;
				background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
				border-top: 2rpx solid $border-color;

				.footer-left {
					.total-info {
						.footer-text {
							font-size: $font-size-base;
							font-weight: $font-weight-semibold;
							color: $text-primary;
						}
					}
				}

				.footer-right {
					display: flex;
					gap: $spacing-md;

					.action-btn {
						padding: $spacing-sm $spacing-lg;
						border-radius: $border-radius-md;
						font-size: $font-size-sm;
						font-weight: $font-weight-semibold;
						display: flex;
						align-items: center;
						gap: $spacing-xs;
						transition: all 0.2s ease;
						cursor: pointer;

						&.clear-btn {
							background: linear-gradient(135deg, $error-color 0%, #dc2626 100%);
							color: $background-white;
							box-shadow: $shadow-sm;

							&:active {
								transform: translateY(1rpx);
								box-shadow: $shadow-xs;
							}
						}

						&.view-detail-btn {
							background: linear-gradient(
								135deg,
								$primary-color 0%,
								$primary-dark 100%
							);
							color: $background-white;
							box-shadow: $shadow-sm;

							&:active {
								transform: translateY(1rpx);
								box-shadow: $shadow-xs;
							}
						}
					}
				}
			}

			.col-code {
				width: 25%;
			}

			.col-name {
				width: 55%;
			}

			.col-total {
				width: 20%;
			}
		}
	}

	.empty-state {
		text-align: center;
		padding: $spacing-4xl $spacing-3xl;
		background: $background-white;
		border-radius: $border-radius-xl;
		border: 2rpx dashed $border-color;
		margin: $spacing-2xl 0;

		.empty-icon {
			margin-bottom: $spacing-2xl;
			opacity: 0.6;
		}

		.empty-text {
			font-size: $font-size-xl;
			font-weight: $font-weight-semibold;
			margin-bottom: $spacing-lg;
			color: $text-secondary;
		}

		.empty-tip {
			font-size: $font-size-base;
			color: $text-tertiary;
			margin-bottom: $spacing-2xl;
			line-height: 1.5;
		}

		.empty-action {
			.empty-btn {
				background: linear-gradient(135deg, $primary-color 0%, $primary-dark 100%);
				color: $background-white;
				padding: $spacing-md $spacing-2xl;
				border-radius: $border-radius-2xl;
				font-size: $font-size-base;
				font-weight: $font-weight-semibold;
				display: inline-flex;
				align-items: center;
				gap: $spacing-xs;
				cursor: pointer;
				transition: all 0.2s ease;
				box-shadow: $shadow-sm;

				&:active {
					transform: scale(0.95);
					box-shadow: $shadow-xs;
				}
			}
		}
	}
}

.bottom-actions {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	background: $background-white;
	padding: $spacing-xl $spacing-2xl calc($spacing-xl + env(safe-area-inset-bottom));
	border-top: 1px solid $border-light;
	z-index: 100;
	box-shadow: $shadow-xl;

	.confirm-btn {
		background: linear-gradient(135deg, $success-color 0%, #059669 100%);
		color: $background-white;
		padding: $spacing-xl $spacing-2xl;
		border-radius: $border-radius-xl;
		font-size: $font-size-lg;
		font-weight: $font-weight-semibold;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: all 0.2s ease;
		box-shadow: $shadow-lg;
		min-height: 96rpx;
		position: relative;
		overflow: hidden;

		&::before {
			content: "";
			position: absolute;
			top: 0;
			left: -100%;
			width: 100%;
			height: 100%;
			background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
			transition: left 0.5s;
		}

		&:active {
			transform: scale(0.98);
			box-shadow: $shadow-md;

			&::before {
				left: 100%;
			}
		}

		&.disabled {
			background: $text-quaternary;
			color: $background-white;
			cursor: not-allowed;
			box-shadow: none;

			&:active {
				transform: none;
			}

			&::before {
				display: none;
			}
		}

		.btn-content {
			display: flex;
			align-items: center;
			gap: $spacing-md;
			position: relative;
			z-index: 1;

			.btn-text {
				display: flex;
				flex-direction: column;
				align-items: flex-start;
				gap: $spacing-xs;

				.btn-title {
					font-size: $font-size-lg;
					font-weight: $font-weight-bold;
				}

				.btn-subtitle {
					font-size: $font-size-sm;
					opacity: 0.9;
				}
			}
		}
	}
}

.scan-result {
	position: fixed;
	top: 100px;
	left: 50%;
	transform: translateX(-50%);
	padding: 12px 20px;
	border-radius: 6px;
	display: flex;
	align-items: center;
	z-index: 1000;
	animation: slideDown 0.3s ease;

	&.success {
		background: #10b981;
		color: #fff;
	}

	&.error {
		background: #ef4444;
		color: #fff;
	}
}

@keyframes slideDown {
	from {
		opacity: 0;
		transform: translateX(-50%) translateY(-20px);
	}

	to {
		opacity: 1;
		transform: translateX(-50%) translateY(0);
	}
}

// 详情弹窗样式
.detail-modal {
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

	.modal-content {
		background: #ffffff;
		border-radius: 20rpx;
		width: 90%;
		max-width: 1000rpx;
		max-height: 80vh;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.15);

		.modal-header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			padding: 32rpx 40rpx;
			border-bottom: 1px solid #e5e7eb;
			background: #f8fafc;

			.modal-title {
				font-size: 36rpx;
				font-weight: 600;
				color: #1f2937;
			}
		}

		.modal-body {
			padding: 24rpx 32rpx;

			.detail-item {
				border: 1px solid #e5e7eb;
				border-radius: 12rpx;
				margin-bottom: 20rpx;
				background: #ffffff;

				.item-header {
					padding: 24rpx 32rpx;
					display: flex;
					justify-content: space-between;
					align-items: center;
					cursor: pointer;
					transition: background-color 0.2s ease;

					&:hover {
						background: #f9fafb;
					}

					.item-info {
						flex: 1;

						.item-name {
							display: block;
							font-size: 28rpx;
							font-weight: 500;
							color: #1f2937;
							margin-bottom: 8rpx;
						}

						.item-type {
							display: inline-block;
							font-size: 22rpx;
							padding: 4rpx 12rpx;
							border-radius: 8rpx;
							background: #f3f4f6;
							color: #6b7280;
							font-weight: 500;
						}
					}

					.item-actions {
						display: flex;
						align-items: center;
						gap: 16rpx;

						.item-count {
							font-size: 28rpx;
							color: #3b82f6;
							font-weight: 600;
						}
					}
				}

				.inner-codes {
					border-top: 1px solid #e5e7eb;
					padding: 24rpx 32rpx;
					background: #f9fafb;

					.inner-code-item {
						padding: 8rpx 0;
						font-size: 24rpx;
						color: #6b7280;
						border-bottom: 1px solid #f1f3f4;

						&:last-child {
							border-bottom: none;
						}

						.code-text {
							font-family: "Courier New", monospace;
							font-weight: 500;
						}
					}
				}
			}
		}
	}
}

@media (max-width: 750rpx) {
	.outbound-page {
		.stats-card {
			padding: 24rpx;

			.stats-header {
				margin-bottom: 24rpx;
				padding-bottom: 16rpx;

				.stats-title {
					font-size: 32rpx;
				}

				.stats-count {
					font-size: 28rpx;
					padding: 8rpx 12rpx;
				}
			}

			.stats-grid {
				grid-template-columns: repeat(2, 1fr) !important;
				gap: 16rpx !important;

				.stat-item {
					padding: 20rpx 12rpx;

					.stat-info {
						.stat-value {
							font-size: 40rpx;
						}

						.stat-label {
							font-size: 22rpx;
						}
					}
				}
			}
		}

		.goods-table-container .table-card {
			margin-bottom: 24rpx;

			.table-header,
			.table-body .table-row {
				padding: 20rpx 0;

				.col {
					padding: 0 12rpx;
					font-size: 24rpx;
				}

				.col-code {
					width: 15%;
				}

				.col-name {
					width: 28%;
				}

				.col-box {
					width: 12%;
				}

				.col-loose {
					width: 12%;
				}

				.col-total {
					width: 21%;
				}
			}

			.table-body .table-row {
				.col {
					&.box-count,
					&.loose-count,
					&.total-count {
						font-size: 28rpx;
					}
				}
			}

			.table-footer {
				flex-direction: column;
				gap: 20rpx;
				align-items: stretch;
				padding: 24rpx;

				.footer-left {
					text-align: center;

					.footer-text {
						font-size: 28rpx;
					}
				}

				.footer-right {
					justify-content: center;
					gap: 16rpx;

					.clear-btn,
					.view-detail-btn {
						flex: 1;
						justify-content: center;
						padding: 12rpx 24rpx;
						font-size: 24rpx;
					}
				}
			}
		}

		.empty-state {
			padding: 80rpx 32rpx;

			.empty-text {
				font-size: 32rpx;
			}

			.empty-tip {
				font-size: 26rpx;
			}
		}
	}

	.detail-modal .modal-content {
		width: 95%;
		max-height: 85vh;

		.modal-header {
			padding: 24rpx 32rpx;

			.modal-title {
				font-size: 32rpx;
			}
		}

		.modal-body {
			padding: 24rpx 32rpx;
		}
	}
}
</style>
