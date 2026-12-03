<template>
	<div class="outbound-stats-container">
		<!-- 筛选区域 -->
		<div class="filter-section">
			<el-form :inline="true" :model="filterForm" class="filter-form">
				<el-form-item v-if="brandOptions.length > 1" label="品牌">
					<el-select
						v-model="filterForm.brandId"
						placeholder="请选择品牌"
						clearable
						filterable
						style="width: 180px"
					>
						<el-option
							v-for="brand in brandOptions"
							:key="brand.id"
							:label="brand.name"
							:value="brand.id"
						/>
					</el-select>
				</el-form-item>

				<el-form-item label="出货方">
					<dealer-search-tree-picker
						v-model="filterForm.fromDealerId"
						class="dealer-picker"
						placeholder="默认总部,可展开或搜索经销商"
						:load="loadDealerTreeLazy"
						:search="searchDealerOptions"
						:cache-data="pickerCache"
						:extra-options="[
							{ id: 0, label: '全部出货方' },
							{ id: 1, label: '总部' }
						]"
						@change="handleFromDealerChange"
					/>
				</el-form-item>

				<el-form-item label="出货时间">
					<el-date-picker
						v-model="filterForm.dateRange"
						type="daterange"
						range-separator="至"
						start-placeholder="开始日期"
						end-placeholder="结束日期"
						style="width: 280px"
						value-format="YYYY-MM-DD"
					/>
				</el-form-item>

				<el-form-item label="出货货品">
					<el-input
						v-model="filterForm.catNumber"
						placeholder="输入货号(精确匹配)"
						clearable
						style="width: 200px"
						@keyup.enter="handleSearch"
					/>
					<el-button class="pick-btn" @click="productPickerVisible = true"
						>选择</el-button
					>
				</el-form-item>

				<el-form-item label="出货单号">
					<el-input
						v-model="filterForm.transferOrderNumber"
						placeholder="出货单号(模糊)"
						clearable
						style="width: 180px"
						@keyup.enter="handleSearch"
					/>
				</el-form-item>

				<el-form-item label="收货方编号">
					<el-input
						v-model="filterForm.toDealerCode"
						placeholder="收货方编号(模糊)"
						clearable
						style="width: 160px"
						@keyup.enter="handleSearch"
					/>
				</el-form-item>

				<el-form-item label="收货方名称">
					<el-input
						v-model="filterForm.toDealerName"
						placeholder="收货方名称(模糊)"
						clearable
						style="width: 180px"
						@keyup.enter="handleSearch"
					/>
				</el-form-item>

				<el-form-item label="省份">
					<el-select
						v-model="filterForm.province"
						placeholder="收货经销商省份"
						clearable
						filterable
						style="width: 160px"
					>
						<el-option
							v-for="item in provinceOptions"
							:key="item.province"
							:label="item.province"
							:value="item.province"
						/>
					</el-select>
				</el-form-item>

				<el-form-item label="统计方式">
					<el-radio-group v-model="filterForm.mode" @change="handleModeChange">
						<el-radio-button label="order">按单号和货品计</el-radio-button>
						<el-radio-button label="product">按货品总计</el-radio-button>
					</el-radio-group>
				</el-form-item>

				<el-form-item>
					<el-button type="primary" @click="handleSearch">
						<el-icon>
							<search />
						</el-icon>
						搜索
					</el-button>
					<el-button @click="handleReset">
						<el-icon>
							<refresh />
						</el-icon>
						重置
					</el-button>
					<el-button @click="handleExport">
						<el-icon>
							<download />
						</el-icon>
						导出
					</el-button>
					<el-button :loading="detailExportLoading" @click="handleDetailExport">
						<el-icon>
							<download />
						</el-icon>
						明细导出
					</el-button>
				</el-form-item>
			</el-form>
		</div>

		<!-- 总计条 -->
		<div class="summary-bar">
			<span class="summary-item">
				总计:<em class="highlight">{{ summary.totalQuantity || 0 }}</em>
			</span>
			<span class="summary-item">
				单据数:<em>{{ summary.orderCount || 0 }}</em>
			</span>
			<span class="summary-item">
				货品种类:<em>{{ summary.productKinds || 0 }}</em>
			</span>
			<span class="summary-tip">
				统计口径:{{ dealerLabel }} · 正常/调拨 · 已发出未撤销
			</span>
		</div>

		<!-- 数据表格:表格区占满剩余高度,表格内部滚动,分页固定可见 -->
		<div class="table-section">
			<div class="stats-table-wrap">
				<el-table
					:data="tableData"
					v-loading="loading"
					stripe
					border
					height="100%"
					class="stats-table"
				>
					<template v-if="filterForm.mode === 'order'">
						<el-table-column
							prop="transferOrderNumber"
							label="出货单号"
							min-width="170"
							show-overflow-tooltip
						/>
						<el-table-column
							prop="fromDealerCode"
							label="出货方编号"
							width="120"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.fromDealerCode || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="fromDealerName"
							label="出货方"
							min-width="150"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.fromDealerName || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="dealerCode"
							label="收货方编号"
							width="120"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.dealerCode || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="toDealerName"
							label="收货方名称"
							min-width="170"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.toDealerName || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="parentDealerName"
							label="上级经销商"
							min-width="150"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.parentDealerName || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="province"
							label="省份"
							width="110"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.province || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="catNumber"
							label="货号"
							width="110"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span class="cat-number">{{ row.catNumber || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="productName"
							label="货品名称"
							min-width="160"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.productName || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="quantity"
							label="出货数量"
							width="100"
							align="center"
						>
							<template #default="{ row }">
								<span class="quantity">{{ row.quantity ?? 0 }}</span>
							</template>
						</el-table-column>
						<el-table-column prop="transferStartTime" label="出货时间" width="160">
							<template #default="{ row }">
								<span>{{ row.transferStartTime || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="senderName"
							label="操作人"
							width="110"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.senderName || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column label="操作" width="100" align="center" fixed="right">
							<template #default="{ row }">
								<el-link
									type="primary"
									:underline="false"
									@click="handleViewDetail(row)"
								>
									查看明细
								</el-link>
							</template>
						</el-table-column>
					</template>

					<template v-else>
						<el-table-column
							prop="catNumber"
							label="货号"
							width="130"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span class="cat-number">{{ row.catNumber || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="productName"
							label="货品名称"
							min-width="200"
							show-overflow-tooltip
						>
							<template #default="{ row }">
								<span>{{ row.productName || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column
							prop="orderCount"
							label="出货单数"
							width="110"
							align="center"
						/>
						<el-table-column
							prop="quantity"
							label="出货数量"
							width="110"
							align="center"
						>
							<template #default="{ row }">
								<span class="quantity">{{ row.quantity ?? 0 }}</span>
							</template>
						</el-table-column>
					</template>

					<template #empty>
						<el-empty description="暂无数据" :image-size="60" />
					</template>
				</el-table>
			</div>

			<!-- 分页 -->
			<div class="pagination-section">
				<el-pagination
					v-model:current-page="pagination.page"
					v-model:page-size="pagination.size"
					:page-sizes="[10, 20, 50, 100]"
					:total="pagination.total"
					layout="total, sizes, prev, pager, next, jumper"
					@size-change="handleSizeChange"
					@current-change="handleCurrentChange"
				/>
			</div>
		</div>

		<!-- 查看明细弹窗:复用流转单详情接口 + 货物统计表组件 -->
		<el-dialog v-model="detailVisible" title="出货单明细" width="640px">
			<div v-loading="detailLoading">
				<el-descriptions :column="2" size="small" border class="detail-desc">
					<el-descriptions-item label="出货单号">
						{{ detailOrder.transferOrderNumber || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="出货方">
						{{ detailOrder.fromDealerName || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="收货方">
						{{ detailOrder.toDealerName || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="出货时间">
						{{ detailOrder.transferStartTime || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="操作人">
						{{ detailOrder.senderName || '-' }}
					</el-descriptions-item>
				</el-descriptions>

				<outbound-statistics-table v-if="detailVisible" :statistics="detailStatistics" />
			</div>
		</el-dialog>

		<!-- 货品选择弹窗 -->
		<el-dialog v-model="productPickerVisible" title="选择货品" width="640px">
			<div class="picker-search">
				<el-input
					v-model="productKeyword"
					placeholder="输入货号或名称搜索"
					clearable
					@keyup.enter="loadProductOptions"
				/>
				<el-button type="primary" class="picker-search-btn" @click="loadProductOptions">
					搜索
				</el-button>
			</div>
			<el-table
				:data="productOptions"
				v-loading="productLoading"
				size="small"
				max-height="360"
				highlight-current-row
				@current-change="(row: any) => (selectedProduct = row)"
			>
				<el-table-column prop="catNumber" label="货号" width="140" show-overflow-tooltip />
				<el-table-column prop="name" label="名称" min-width="180" show-overflow-tooltip />
				<el-table-column prop="brandName" label="品牌" width="110" show-overflow-tooltip>
					<template #default="{ row }">
						<span>{{ row.brandName || '-' }}</span>
					</template>
				</el-table-column>
			</el-table>
			<template #footer>
				<el-button @click="productPickerVisible = false">取消</el-button>
				<el-button type="primary" :disabled="!selectedProduct" @click="confirmPickProduct">
					确定
				</el-button>
			</template>
		</el-dialog>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	// 与菜单路由 /inventory/outboundStats 的 keep-alive 匹配串一致
	name: 'inventory-outboundStats'
});

import { ref, reactive, computed, onMounted, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Search, Refresh, Download } from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { useCool } from '/@/cool';
import { useUserStore } from '../../base/store/user';
import OutboundStatisticsTable from '../components/OutboundStatisticsTable.vue';
import DealerSearchTreePicker from '../components/DealerSearchTreePicker.vue';

const { service } = useCool();
const user = useUserStore();

// 筛选表单
const filterForm = reactive({
	brandId: undefined,
	fromDealerId: 1, // 出货方:1-总部(默认) 0-全部 >0-指定经销商
	dateRange: [],
	catNumber: '',
	transferOrderNumber: '',
	toDealerCode: '',
	toDealerName: '',
	province: '',
	mode: 'order' // order-按单号和货品计 product-按货品总计
});

// 出货方树选择:参照出库面板 DealerSearchTreePicker(懒加载树 + 关键字平铺检索)。
// 与出库面板的差异:根固定为总部(1)以覆盖全部出货方,不带品牌过滤(与品牌筛选维度独立),
// 且面板顶部提供 全部出货方/总部 两个口径快捷项;清除已选 = 回默认总部口径。
const pickerCache = ref<any[]>([
	{ id: 0, name: '全部出货方', label: '全部出货方' },
	{ id: 1, name: '总部', label: '总部' }
]);

// 树节点展示名:名称 + 编号便于核认
const dealerTreeLabel = (d: any) => (d.dealerCode ? `${d.name} (${d.dealerCode})` : d.name);

// 懒加载树:根层为总部直属下级,逐层展开(启用经销商,口径与出库面板一致)
const loadDealerTreeLazy = async (node: any, resolve: (data: any[]) => void) => {
	try {
		const parentId = node.level === 0 ? 1 : node.data.id;
		const res = await service.dealer.dealer.list({ parentId, status: 1 });
		const children = (res || []).map((d: any) => ({
			id: d.id,
			name: d.name,
			label: dealerTreeLabel(d),
			value: d.id,
			dealerCode: d.dealerCode,
			parentId: d.parentId,
			level: d.level,
			isLeaf: d.level >= 2 || d.isStore === 1
		}));
		children.forEach((c: any) => {
			if (!pickerCache.value.some((x) => x.id === c.id)) {
				pickerCache.value.push(c);
			}
		});
		resolve(children);
	} catch (error) {
		console.error('加载出货方树失败:', error);
		resolve([]);
	}
};

// 关键字检索:总部下辖全部层级平铺(名称/编号模糊)
const searchDealerOptions = async (keyWord: string) => {
	const kw = (keyWord || '').trim();
	if (!kw) return [];
	const res = await service.dealer.dealer.search({ parentId: 1, keyWord: kw });
	const rows = (res || []).map((d: any) => ({
		id: d.id,
		name: d.name,
		dealerCode: d.dealerCode,
		level: d.level,
		label: dealerTreeLabel(d)
	}));
	rows.forEach((r: any) => {
		if (!pickerCache.value.some((x) => x.id === r.id)) {
			pickerCache.value.push(r);
		}
	});
	return rows;
};

// 汇总条口径文案:全部口径、指定经销商带"出货",缺省总部
const dealerLabel = computed(() => {
	const id = filterForm.fromDealerId;
	if (id === 0) return '全部出货方';
	const hit = pickerCache.value.find((x) => x.id === id);
	return `${hit?.name || hit?.label || '总部'}出货`;
});

// 出货方切换/清除:重置页码重新查询,省份选项与统计口径同源随之刷新
const handleFromDealerChange = () => {
	pagination.page = 1;
	loadData();
	loadProvinceOptions();
};

// 品牌选项(仅当前管理员可管理品牌;超管/未配置 brandIds → 全部品牌)
const brandOptions = ref<any[]>([]);

// 省份选项(与统计口径同源,由后端按当前品牌下发)
const provinceOptions = ref<any[]>([]);

// 表格数据
const tableData = ref<any[]>([]);
const loading = ref(false);

// 分页
const pagination = reactive({
	page: 1,
	size: 20,
	total: 0
});

// 总计摘要(随每次查询由后端返回)
const summary = ref({
	totalQuantity: 0,
	orderCount: 0,
	productKinds: 0
});

// 组装查询参数(查询/导出共用)
const buildParams = (page: number, size: number) => {
	const params: any = { page, size, mode: filterForm.mode };
	if (filterForm.brandId) {
		params.brandId = filterForm.brandId;
	}
	// 出货方始终显式传(0=全部,>0=指定经销商;不传后端会兜底按总部算)
	if (filterForm.fromDealerId != null) {
		params.fromDealerId = filterForm.fromDealerId;
	}
	if (filterForm.dateRange && filterForm.dateRange.length === 2) {
		params.startTime = filterForm.dateRange[0];
		params.endTime = filterForm.dateRange[1];
	}
	if (filterForm.catNumber) {
		params.catNumber = filterForm.catNumber.trim();
	}
	if (filterForm.transferOrderNumber) {
		params.transferOrderNumber = filterForm.transferOrderNumber.trim();
	}
	if (filterForm.toDealerCode) {
		params.toDealerCode = filterForm.toDealerCode.trim();
	}
	if (filterForm.toDealerName) {
		params.toDealerName = filterForm.toDealerName.trim();
	}
	if (filterForm.province) {
		params.province = filterForm.province;
	}
	return params;
};

// 加载数据
const loadData = async () => {
	loading.value = true;
	try {
		const res = await service.inventory.outboundStats.page(
			buildParams(pagination.page, pagination.size)
		);
		if (res && res.list) {
			tableData.value = res.list;
			pagination.total = res.pagination?.total || 0;
			summary.value = res.summary || {
				totalQuantity: 0,
				orderCount: 0,
				productKinds: 0
			};
		}
	} catch (error) {
		console.error('加载出货统计数据失败:', error);
		ElMessage.error('加载数据失败');
	} finally {
		loading.value = false;
	}
};

// 加载品牌列表(仅启用品牌,且限定在当前管理员可管理品牌范围内)
// 超管 / 未配置 brandIds → 全部品牌;其余仅看本人品牌(brandIds 后端为 simple-array string[])
const loadBrands = async () => {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		const userBrandIds = (user.info as any)?.brandIds;
		let opts = res || [];
		if (userBrandIds && userBrandIds.length > 0) {
			opts = opts.filter((x: any) => userBrandIds.includes(String(x.id)));
		}
		brandOptions.value = opts;
		// 默认选中第一个可管理品牌,避免首屏展示无权限品牌的数据
		if (brandOptions.value.length > 0) {
			filterForm.brandId = brandOptions.value[0].id;
		}
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
};

// 加载省份筛选项(与统计口径同源;EPS 未及时生成时走裸调,参照 loadProductOptions 写法)
const loadProvinceOptions = async () => {
	try {
		const params: any = {};
		if (filterForm.brandId) {
			params.brandId = filterForm.brandId;
		}
		const res = await service.request({
			url: '/admin/inventory/outboundStats/provinceOptions',
			method: 'POST',
			data: params
		});
		provinceOptions.value = res || [];
	} catch (error) {
		console.error('加载省份选项失败:', error);
		provinceOptions.value = [];
	}
};

// 品牌变化时重新查询(重置页码),并清空已选货品条件与弹窗内残留的旧品牌货品列表;省份选项随品牌联动刷新
watch(
	() => filterForm.brandId,
	() => {
		filterForm.catNumber = '';
		productOptions.value = [];
		pagination.page = 1;
		loadData();
		loadProvinceOptions();
	}
);

// 查询
const handleSearch = () => {
	pagination.page = 1;
	loadData();
};

// 重置
const handleReset = () => {
	filterForm.brandId = undefined;
	filterForm.fromDealerId = 1; // 出货方默认回总部
	filterForm.dateRange = [];
	filterForm.catNumber = '';
	filterForm.transferOrderNumber = '';
	filterForm.toDealerCode = '';
	filterForm.toDealerName = '';
	filterForm.province = '';
	pagination.page = 1;
	// 仅一个可管理品牌时选择框已隐藏,重置后固定回该品牌,避免越权看到其它品牌数据
	if (brandOptions.value.length === 1) {
		filterForm.brandId = brandOptions.value[0].id;
	}
	loadData();
};

// 切换统计模式:重置分页重新查询
const handleModeChange = () => {
	pagination.page = 1;
	loadData();
};

// 分页大小改变
const handleSizeChange = (size: number) => {
	pagination.size = size;
	loadData();
};

// 当前页改变
const handleCurrentChange = (page: number) => {
	pagination.page = page;
	loadData();
};

// 查看明细弹窗:调流转单详情接口(零后端新增),表体复用 OutboundStatisticsTable
const detailVisible = ref(false);
const detailLoading = ref(false);
const detailOrder = ref<any>({});
const detailProducts = ref<any[]>([]);
const detailStatistics = computed(() => {
	const products = detailProducts.value;
	return {
		products,
		totalBoxes: 0,
		totalProducts: products.reduce(
			(sum, item) => sum + Number(item?.totalProductCount || 0),
			0
		),
		brandCount: new Set(products.map(p => p?.catNumber ?? '')).size
	};
});

const handleViewDetail = async (row: any) => {
	detailVisible.value = true;
	detailLoading.value = true;
	try {
		const res = await service.inventory.transfer.info({ id: row.transferId });
		detailOrder.value = res || {};
		const stats =
			res?.productStats && typeof res.productStats === 'object'
				? Object.values(res.productStats)
				: [];
		detailProducts.value = stats as any[];
	} catch (error) {
		console.error('加载出货单明细失败:', error);
		ElMessage.error('加载明细失败');
	} finally {
		detailLoading.value = false;
	}
};

// 货品选择弹窗:keyWord 按货号/名称模糊搜索(后端 keyWordLikeFields),并限定当前品牌
const productPickerVisible = ref(false);
const productKeyword = ref('');
const productOptions = ref<any[]>([]);
const productLoading = ref(false);
const selectedProduct = ref<any>(null);

const loadProductOptions = async () => {
	productLoading.value = true;
	try {
		const params: any = { page: 1, size: 50 };
		if (productKeyword.value) {
			params.keyWord = productKeyword.value;
		}
		if (filterForm.brandId) {
			params.brandId = filterForm.brandId;
		}
		const res = await service.request({
			url: '/admin/product/product/page',
			method: 'POST',
			data: params
		});
		productOptions.value = res?.list || [];
	} catch (error) {
		console.error('搜索货品失败:', error);
		productOptions.value = [];
	} finally {
		productLoading.value = false;
	}
};

// 确定选中货品:回填货号并查询
const confirmPickProduct = () => {
	if (selectedProduct.value?.catNumber) {
		filterForm.catNumber = selectedProduct.value.catNumber;
		productPickerVisible.value = false;
		pagination.page = 1;
		loadData();
	} else {
		ElMessage.warning('该货品没有货号,请重新选择');
	}
};

// 导出(按当前筛选条件导出全部数据,不局限于当前页)
const handleExport = async () => {
	try {
		const res = await service.inventory.outboundStats.page(buildParams(1, 100000));
		const rows = res?.list || [];
		if (!rows.length) {
			ElMessage.warning('当前筛选条件下没有可导出的数据');
			return;
		}

		const isOrder = filterForm.mode === 'order';
		const exportRows = isOrder
			? rows.map((item: any, index: number) => ({
					序号: index + 1,
					出货单号: item.transferOrderNumber || '-',
					出货方编号: item.fromDealerCode || '-',
					出货方: item.fromDealerName || '-',
					收货方编号: item.dealerCode || '-',
					收货方名称: item.toDealerName || '-',
					上级经销商: item.parentDealerName || '-',
					省份: item.province || '-',
					货号: item.catNumber || '-',
					货品名称: item.productName || '-',
					整箱数: item.packedBoxCount ?? 0,
					散件数: item.unpackedProductCount ?? 0,
					出货数量: item.quantity ?? 0,
					出货时间: item.transferStartTime || '-',
					操作人: item.senderName || '-'
				}))
			: rows.map((item: any, index: number) => ({
					序号: index + 1,
					货号: item.catNumber || '-',
					货品名称: item.productName || '-',
					出货单数: item.orderCount ?? 0,
					出货数量: item.quantity ?? 0
				}));

		const ws = XLSX.utils.json_to_sheet(exportRows);
		const wb = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(wb, ws, '出货统计');

		const now = new Date();
		const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
		XLSX.writeFile(wb, `出货统计_${dateStr}.xlsx`);
		ElMessage.success(`导出成功,共 ${rows.length} 条`);
	} catch (error) {
		console.error('导出失败:', error);
		ElMessage.error('导出失败');
	}
};

// 出货时间:null/空 → '-';Date 序列化后的值格式化为表格同款显示(参照 transferForAdmin)
const formatDetailTime = (v: any): string => {
	if (!v) return '-';
	const d = dayjs(v);
	return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : String(v);
};

// 明细导出(码级展开:一个整箱一行/一个散件码一行,均带产品码与箱码)
// 筛选口径与列表查询一致,货号筛选落到码级(混装单只导匹配货号的行);
// 与统计模式 mode 无关,按当前筛选条件导出全部命中单的明细
const detailExportLoading = ref(false);
const handleDetailExport = async () => {
	try {
		detailExportLoading.value = true;
		// EPS 未及时生成新端点时走裸调(参照 loadProvinceOptions 写法)
		const res = await service.request({
			url: '/admin/inventory/outboundStats/exportDetail',
			method: 'POST',
			data: buildParams(1, 1)
		});
		const rows = res?.list || [];
		if (!rows.length) {
			ElMessage.warning('当前筛选条件下没有可导出的明细数据');
			return;
		}
		const exportRows = rows.map((item: any, index: number) => ({
			序号: index + 1,
			出货单号: item.transferOrderNumber || '-',
			出货方编号: item.fromDealerCode || '-',
			出货方: item.fromDealerName || '-',
			收货方编号: item.dealerCode || '-',
			收货方名称: item.toDealerName || '-',
			上级经销商: item.parentDealerName || '-',
			省份: item.province || '-',
			货号: item.catNumber || '-',
			货品名称: item.productName || '-',
			码类型: item.codeType || '-',
			'产品码/箱码': item.code || '-',
			出货数量: item.quantity ?? 0,
			出货时间: formatDetailTime(item.transferStartTime),
			操作人: item.senderName || '-'
		}));
		const ws = XLSX.utils.json_to_sheet(exportRows);
		const wb = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(wb, ws, '出货明细');
		const now = new Date();
		const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
		XLSX.writeFile(wb, `出货明细_${dateStr}.xlsx`);
		ElMessage.success(`明细导出成功,共 ${rows.length} 行`);
	} catch (error) {
		console.error('明细导出失败:', error);
		ElMessage.error('明细导出失败');
	} finally {
		detailExportLoading.value = false;
	}
};

// 初始化:先加载品牌并确定默认品牌;默认选中会触发 watcher 加载数据。
// 仅在没有任何可管理品牌(brandId 未被自动选中)时才手动加载一次。
onMounted(async () => {
	await loadBrands();
	if (!filterForm.brandId) {
		loadData();
		loadProvinceOptions();
	}
});
</script>

<style lang="scss" scoped>
.outbound-stats-container {
	// 框架 .app-views 是固定高度 + overflow:hidden 的容器,页面必须全高布局,
	// 否则内容超高会把分页裁剪出可视区
	height: 100%;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	box-sizing: border-box;
	padding: 20px;
	background: #f5f7fa;
}

.filter-section {
	flex-shrink: 0;
	background: white;
	padding: 20px;
	border-radius: 8px;
	margin-bottom: 16px;
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

	.filter-form {
		:deep(.el-form-item) {
			margin-bottom: 10px;
		}
	}

	.pick-btn {
		margin-left: 8px;
	}
}

// 出货方树选择器
.dealer-picker {
	width: 220px;
}

.summary-bar {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	background: white;
	padding: 12px 20px;
	border-radius: 8px;
	margin-bottom: 16px;
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

	.summary-item {
		margin-right: 28px;
		font-size: 14px;
		color: #606266;

		em {
			font-style: normal;
			font-weight: 600;
			color: #303133;
			margin-left: 4px;
		}

		.highlight {
			font-size: 20px;
			color: #e6a23c;
		}
	}

	.summary-tip {
		margin-left: auto;
		font-size: 12px;
		color: #c0c4cc;
	}
}

.table-section {
	flex: 1;
	min-height: 0;
	display: flex;
	flex-direction: column;
	background: white;
	border-radius: 8px;
	padding: 20px;
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

	.stats-table-wrap {
		flex: 1;
		min-height: 0;
	}

	.stats-table {
		.cat-number {
			font-weight: 500;
			color: #6366f1;
		}

		.quantity {
			font-weight: 600;
			color: #e6a23c;
		}
	}

	.pagination-section {
		flex-shrink: 0;
		margin-top: 20px;
		display: flex;
		justify-content: flex-end;
	}
}

.detail-desc {
	margin-bottom: 14px;
}

.picker-search {
	display: flex;
	margin-bottom: 12px;

	.picker-search-btn {
		margin-left: 8px;
	}
}
</style>
