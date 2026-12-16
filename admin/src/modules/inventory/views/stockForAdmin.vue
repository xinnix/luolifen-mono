<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" :data="onExportData" />
			<cl-flex1 />
			<!-- 品牌筛选：默认当前管理员可管理品牌，不可清空 -->
			<el-select
				v-model="selectedBrandId"
				placeholder="按品牌筛选"
				filterable
				style="width: 200px; margin-right: 10px"
				@change="handleBrandChange"
			>
				<el-option
					v-for="brand in brandOptions"
					:key="brand.value"
					:label="brand.label"
					:value="brand.value"
				/>
			</el-select>
			<!-- 机构类型筛选：总部/区域经销商/门店，清空 = 全部机构 -->
			<el-select
				v-model="selectedDealerLevel"
				placeholder="按机构类型筛选"
				clearable
				style="width: 160px; margin-right: 10px"
				@change="handleDealerLevelChange"
			>
				<el-option label="总部" :value="0" />
				<el-option label="区域经销商" :value="1" />
				<el-option label="门店" :value="2" />
			</el-select>
			<!-- 经销商筛选：懒加载树浏览 + 关键字平铺检索（参照出库面板/出库统计） -->
			<dealer-search-tree-picker
				v-model="selectedDealerId"
				style="width: 300px"
				placeholder="展开选择或输入名称/编号搜索"
				:load="loadDealerTreeLazy"
				:search="searchDealerOptions"
				:cache-data="pickerCache"
				:extra-options="[{ id: 1, label: '总部' }]"
				@change="handleDealerChange"
			/>
			<!-- 产品名称搜索：回车或清空时生效 -->
			<el-input
				v-model="productNameKeyword"
				placeholder="产品名称搜索"
				clearable
				style="width: 200px"
				:prefix-icon="Search"
				@keyup.enter="handleProductNameSearch"
				@clear="handleProductNameSearch"
			/>
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table" />
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 高级搜索 -->
		<cl-adv-search ref="AdvSearch" />
	</cl-crud>
</template>

<script lang="ts" setup>
import { useCrud, useTable } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { computed, ref, reactive, h, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { Search } from '@element-plus/icons-vue';
import dayjs from 'dayjs';
import { useUserStore } from '/@/modules/base/store/user';
import DealerSearchTreePicker from '../components/DealerSearchTreePicker.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// ============ 品牌筛选 ============

// 品牌列表（仅启用品牌）
const brandList = ref<any[]>([]);
// 未加载时 undefined（显示占位符）；「全部品牌」用 0 哨兵——
// el-select 对空字符串 value 会回显占位符而非选项名，故不能用 ''
const selectedBrandId = ref<number | undefined>(undefined);

// 品牌下拉选项：限定在当前管理员可管理品牌范围内
// （brandIds 后端为 simple-array string[]，须 String() 比对，勿用 number 直接比）。
// 可管辖全部品牌（超管/未配置 brandIds）时提供「全部品牌」显式选项（value=0，等效不过滤）；
// select 不带 clearable，保证品牌筛选永远有值、不可清空（与 dealerForAdmin 口径一致）
const brandOptions = computed(() => {
	const userBrandIds = (user.info as any)?.brandIds;
	let opts = brandList.value.map((x: any) => ({ label: x.name, value: x.id }));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	const canViewAllBrands =
		!userBrandIds ||
		userBrandIds.length === 0 ||
		brandList.value.every((x: any) => userBrandIds.includes(String(x.id)));
	if (canViewAllBrands && opts.length > 1) {
		opts = [{ label: '全部品牌', value: 0 }, ...opts];
	}
	return opts;
});

// 获取品牌列表，并在就绪后设置默认品牌 + 首次刷新表格
// （首次刷新统一走这里，避免 useCrud 先用无品牌条件请求一次）
const getBrandList = async () => {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error('获取品牌数据失败:', error);
		ElMessage.error('获取品牌数据失败');
	}
	// 默认选中第一个可管理品牌；品牌接口失败时兜底为全部品牌，保证表格有数据
	const first = brandOptions.value.find((x: any) => x.value !== 0);
	selectedBrandId.value = first ? first.value : 0;
	refresh(currentFilters());
};

// 处理品牌选择变化（不可清空；「全部品牌」为显式 0，等效不过滤）
const handleBrandChange = (value: number) => {
	selectedBrandId.value = value;
	refresh(currentFilters());
};

// ============ 机构类型筛选 ============

// 0-总部 1-区域经销商 2-门店；未选（清空）= 全部机构。
// 注意：0 是总部的合法值，不能套用品牌筛选用 0 当「全部」哨兵的口径
const selectedDealerLevel = ref<number | undefined>(undefined);

// ============ 产品名称搜索 ============

const productNameKeyword = ref('');

// ============ 筛选条件汇总 ============

// 统一收集当前筛选条件后刷新（refresh 内部会 merge 进 crud.params）。
// undefined 的键在请求序列化时被丢弃，即「不过滤」
function currentFilters() {
	const level = selectedDealerLevel.value;
	return {
		brandId: selectedBrandId.value || undefined,
		dealerId: selectedDealerId.value || undefined,
		// 仅 0/1/2 为有效机构类型（兼容 clearable 清空后可能出现的 ''/undefined）
		dealerLevel: level === 0 || level === 1 || level === 2 ? level : undefined,
		productName: productNameKeyword.value.trim() || undefined
	};
}

// 处理机构类型选择变化（清空 = 全部机构）
const handleDealerLevelChange = () => {
	refresh(currentFilters());
};

// 产品名称模糊搜索：回车或清空时生效
const handleProductNameSearch = () => {
	refresh(currentFilters());
};

// ============ 经销商筛选 ============

// 参照出库统计 outboundStats：懒加载树浏览 + 关键字平铺检索（DealerSearchTreePicker）。
// 口径：根层为总部(1)直属下级、逐层展开（仅启用经销商）；总部本身通过顶部快捷项选择；
// 清除已选 = 查看全部经销商。树/检索均不带品牌过滤——库存的品牌来自产品维度，
// 与经销商代理品牌（brandIds）独立，按代理品牌过滤会造成漏项（同 outboundStats 的取舍）。
const pickerCache = ref<any[]>([{ id: 1, name: '总部', label: '总部' }]);
const selectedDealerId = ref<number | undefined>(undefined);

// 树节点展示名：名称 + 编号便于核认
const dealerTreeLabel = (d: any) => (d.dealerCode ? `${d.name} (${d.dealerCode})` : d.name);

// 拉取某层子经销商（启用）并写入展示缓存（供选中名回显）
async function fetchDealerChildren(parentId: number) {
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
	return children;
}

// 根层单飞加载：挂载预热与树首次渲染共用同一次请求，打开面板无需等待
let rootLoadPromise: Promise<any[]> | null = null;
function loadDealerRoot(): Promise<any[]> {
	if (!rootLoadPromise) {
		rootLoadPromise = fetchDealerChildren(1).catch((err) => {
			// 失败后清空缓存请求，允许树再次展开时重试
			rootLoadPromise = null;
			throw err;
		});
	}
	return rootLoadPromise;
}

// 懒加载树：根层为总部直属下级，逐层展开
const loadDealerTreeLazy = async (node: any, resolve: (data: any[]) => void) => {
	try {
		const children =
			node.level === 0 ? await loadDealerRoot() : await fetchDealerChildren(node.data.id);
		resolve(children);
	} catch (error) {
		console.error('加载经销商树失败:', error);
		resolve([]);
	}
};

// 关键字检索：总部下辖全部层级平铺（名称/编号模糊，启用+未删除，后端 dealer.search）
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

// 处理经销商选择变化：精确匹配该经销商库存（清除 = 全部经销商）
const handleDealerChange = (value?: number) => {
	selectedDealerId.value = value;
	refresh(currentFilters());
};

// 全局配置数据
const globalConfig = ref<any>({
	regionalDealerHighStockThreshold: 1000,
	regionalDealerLowStockThreshold: 100,
	storeHighStockThreshold: 500,
	storeLowStockThreshold: 50
});

// 获取全局配置
const getGlobalConfig = async () => {
	try {
		const res = await service.globalConf.conf.list();
		if (res && res.length > 0) {
			globalConfig.value = res[0];
		}
	} catch (error) {
		console.error('获取全局配置失败:', error);
		ElMessage.error('获取全局配置失败');
	}
};

// 页面加载时获取数据
onMounted(() => {
	// 预热经销商树首层：打开面板时数据已就绪（未就绪时选择器内有根层加载指示兜底）
	loadDealerRoot().catch(() => {});
	getGlobalConfig();
	// 品牌列表就绪后设置默认品牌并首次刷新表格
	getBrandList();
});

// 库存调整数据
const adjustVisible = ref(false);
const adjustData = reactive({
	id: null,
	currentStockQuantity: 0,
	adjustQuantity: 0,
	reason: ''
});

// 调整记录数据
const logVisible = ref(false);
const logData = reactive({
	productName: '',
	records: []
});

// 机构类型展示口径（与 returnStats 的层级标签一致）
const dealerLevelNames: Record<number, string> = { 0: '总部', 1: '区域经销商', 2: '门店' };
const dealerLevelTagType = (level: number) =>
	(({ 0: 'info', 1: 'primary', 2: 'warning' } as Record<number, string>)[level] || 'info');

// 上级机构展示文本：总部无上级，其他机构展示上级经销商
const getParentDealerText = (row: any) => {
	if (row.dealerLevel === 0) return '-';
	return row.parentDealerName || '-';
};

// 获取库存状态
const getStockStatus = (row: any) => {
	const { currentStockQuantity, dealerLevel } = row;

	// 根据经销商级别确定阈值
	let highThreshold, lowThreshold;

	if (dealerLevel === 1) {
		// 地区经销商
		highThreshold = globalConfig.value.regionalDealerHighStockThreshold;
		lowThreshold = globalConfig.value.regionalDealerLowStockThreshold;
	} else if (dealerLevel === 2) {
		// 门店
		highThreshold = globalConfig.value.storeHighStockThreshold;
		lowThreshold = globalConfig.value.storeLowStockThreshold;
	} else {
		// 总部或其他级别，使用地区经销商的阈值
		highThreshold = globalConfig.value.regionalDealerHighStockThreshold;
		lowThreshold = globalConfig.value.regionalDealerLowStockThreshold;
	}

	if (currentStockQuantity <= lowThreshold) {
		return {
			text: '低库存',
			type: 'danger',
			color: '#F56C6C',
			backgroundColor: '#FEF0F0',
			borderColor: '#FBC4C4'
		};
	} else if (currentStockQuantity >= highThreshold) {
		return {
			text: '高库存',
			type: 'warning',
			color: '#E6A23C',
			backgroundColor: '#FDF6EC',
			borderColor: '#F5DAB1'
		};
	} else {
		return {
			text: '正常',
			type: 'success',
			color: '#67C23A',
			backgroundColor: '#F0F9FF',
			borderColor: '#C2E7B0'
		};
	}
};

// cl-table
const Table = useTable({
	// 默认按照库存预警状态排序

	columns: [
		{
			label: t('经销商'),
			prop: 'dealerName',
			minWidth: 220,
			sortable: 'custom',
			align: 'left'
		},
		{
			// 机构类型标识：总部/区域经销商/门店
			label: t('机构类型'),
			prop: 'dealerLevelName',
			minWidth: 110,
			formatter(row) {
				const level = row.dealerLevel;
				if (level === null || level === undefined) return '-';
				return h(
					'el-tag',
					{ size: 'small', type: dealerLevelTagType(level) },
					dealerLevelNames[level] || `级别${level}`
				);
			}
		},
		{
			// 上级机构：区域经销商→总部、门店→区域经销商；总部无上级
			label: t('上级机构'),
			prop: 'parentDealerName',
			minWidth: 160,
			formatter(row) {
				return getParentDealerText(row);
			}
		},
		{
			label: t('品牌名'),
			prop: 'brandName',
			minWidth: 120,
			sortable: 'custom'
		},
		{
			label: t('产品名称'),
			prop: 'productName',
			minWidth: 140,
			sortable: 'custom'
		},
		// {
		// 	label: t("产品编号"),
		// 	prop: "productNo",
		// 	minWidth: 120
		// },
		{
			label: t('库存状态'),
			prop: 'warningStatus',
			minWidth: 100,
			sortable: 'custom',
			formatter(row) {
				const stockStatus = getStockStatus(row);
				return h(
					'el-tag',
					{
						type: stockStatus.type,
						style: {
							color: stockStatus.color,
							backgroundColor: stockStatus.backgroundColor,
							borderColor: stockStatus.borderColor
						}
					},
					stockStatus.text
				);
			}
		},
		{
			label: t('累计入库'),
			prop: 'totalProductionQuantity',
			minWidth: 100,
			sortable: 'custom'
		},
		{
			label: t('当前库存'),
			prop: 'currentStockQuantity',
			minWidth: 100,
			sortable: 'custom'
		},

		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 140,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		}
	]
});

// cl-crud（首次刷新由 getBrandList 在默认品牌就绪后执行，避免无品牌条件的重复请求）
const Crud = useCrud({
	service: service.inventory.stock
});

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 导出：走分页接口循环取全量，复用当前品牌/经销商/机构类型/产品名称筛选。
// 注意 cl-export-btn 的 data 函数不会自动应用列 formatter，
// 虚拟列（库存状态/机构类型/上级机构）与时间列需在此处转成展示值
async function onExportData() {
	try {
		const all: any[] = [];
		const size = 1000;
		const base: any = {
			brandId: Crud.value?.params?.brandId,
			dealerId: Crud.value?.params?.dealerId,
			dealerLevel: Crud.value?.params?.dealerLevel,
			productName: Crud.value?.params?.productName
		};
		for (let page = 1; ; page++) {
			const res = await service.inventory.stock.page({ ...base, page, size });
			const list = res.list || [];
			all.push(...list);
			const total = res.pagination?.total ?? 0;
			if (list.length < size || all.length >= total) break;
		}
		return all.map((item: any) => ({
			...item,
			warningStatus: getStockStatus(item).text,
			dealerLevelName: dealerLevelNames[item.dealerLevel] ?? '-',
			parentDealerName: getParentDealerText(item),
			updateTime: item.updateTime ? dayjs(item.updateTime).format('YYYY-MM-DD HH:mm:ss') : ''
		}));
	} catch (error) {
		console.error('导出库存数据失败:', error);
		ElMessage.error('导出失败，请稍后重试');
		return null;
	}
}
</script>

<style lang="scss" scoped>
:deep(.el-table) {
	.warning-row {
		--el-table-tr-bg-color: var(--el-color-danger-light-9);
	}
}
</style>
