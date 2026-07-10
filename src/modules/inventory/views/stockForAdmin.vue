<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 经销商树形选择 -->

			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<cl-flex1 />
			<!-- 品牌筛选 -->
			<el-select 
				v-model="selectedBrandId" 
				placeholder="按品牌筛选" 
				clearable 
				style="width: 200px; margin-right: 10px"
				@change="handleBrandChange"
			>
				<el-option label="全部品牌" :value="''" />
				<el-option 
					v-for="brand in brandList" 
					:key="brand.id" 
					:label="brand.name" 
					:value="brand.id" 
				/>
			</el-select>
			<!-- 经销商筛选 -->
			<el-tree-select
v-model="selectedDealerId" :data="dealerTreeData" :props="{
				label: 'name',
				children: 'children',
				value: 'id'
			}" placeholder="按经销商筛选" clearable style="width: 300px; margin-right: 10px" @change="handleDealerChange"
				:check-strictly="true" />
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
import { useCrud, useTable, useAdvSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { computed, ref, reactive, h, onMounted } from 'vue';
import { ElMessage } from 'element-plus';

const { service } = useCool();
const { t } = useI18n();

// 经销商树形数据
interface DealerNode {
	id?: number;
	name: string;
	parentId?: number;
	children?: DealerNode[];
}

const dealerTreeData = ref<DealerNode[]>([]);
const selectedDealerId = ref<number | null>(null);

// 品牌数据
const brandList = ref<any[]>([]);
const selectedBrandId = ref<string>('');

// 全局配置数据
const globalConfig = ref<any>({
	regionalDealerHighStockThreshold: 1000,
	regionalDealerLowStockThreshold: 100,
	storeHighStockThreshold: 500,
	storeLowStockThreshold: 50
});

// 获取品牌列表数据
const getBrandList = async () => {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		if (res) {
			brandList.value = res;
		}
	} catch (error) {
		console.error('获取品牌数据失败:', error);
		ElMessage.error('获取品牌数据失败');
	}
};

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

// 获取经销商树形数据
const getDealerTreeData = async () => {
	try {
		const res = await service.dealer.dealer.list();
		if (res) {
			// 构建树形结构
			const buildTree = (items: any[]): DealerNode[] => {
				const map: Record<number, DealerNode> = {};
				const roots: DealerNode[] = [];

				// 首先创建一个映射表
				items.forEach(item => {
					if (item.id) {
						map[item.id] = { ...item, children: [] };
					}
				});

				// 构建树形结构
				items.forEach(item => {
					if (item.parentId && item.id) {
						if (map[item.parentId]) {
							map[item.parentId].children?.push(map[item.id]);
						}
					} else if (item.id) {
						roots.push(map[item.id]);
					}
				});

				return roots;
			};

			dealerTreeData.value = buildTree(res);
			console.log(dealerTreeData.value);
		}
	} catch (error) {
		console.error('获取经销商数据失败:', error);
		ElMessage.error('获取经销商数据失败');
	}
};

// 处理经销商选择变化
const handleDealerChange = value => {
	if (value) {
		refresh({ 
			dealerId: value, 
			brandId: selectedBrandId.value || undefined 
		});
	} else {
		refresh({
			dealerId: null,
			brandId: selectedBrandId.value || undefined
		});
	}
};

// 处理品牌选择变化
const handleBrandChange = value => {
	selectedBrandId.value = value;
	refresh({ 
		dealerId: selectedDealerId.value,
		brandId: value || undefined
	});
};

// 页面加载时获取数据
onMounted(() => {
	getDealerTreeData();
	getBrandList();
	getGlobalConfig();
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

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.stock
	},
	app => {
		app.refresh({});
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>

<style lang="scss" scoped>
:deep(.el-table) {
	.warning-row {
		--el-table-tr-bg-color: var(--el-color-danger-light-9);
	}
}
</style>
