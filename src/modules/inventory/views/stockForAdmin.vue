<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 经销商树形选择 -->

			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<cl-flex1 />
			<!-- 高级搜索按钮 -->
			<el-tree-select
				v-model="selectedDealerId"
				:data="dealerTreeData"
				:props="{
					label: 'name',
					children: 'children',
					value: 'id'
				}"
				placeholder="按经销商筛选"
				clearable
				style="width: 300px; margin-right: 10px"
				@change="handleDealerChange"
				:check-strictly="true"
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
		refresh({ dealerId: value });
	} else {
		refresh({
			dealerId: null
		});
	}
};

// 页面加载时获取经销商数据
onMounted(() => {
	getDealerTreeData();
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

// cl-table
const Table = useTable({
	// 默认按照库存预警状态排序

	columns: [
		{
			label: t('经销商'),
			prop: 'dealerName',
			minWidth: 120,
			sortable: 'custom'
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
				const status = row.currentStockQuantity <= row.minimumStockWarningValue;
				return h(
					'el-tag',
					{
						type: status ? 'danger' : 'success',
						style: {
							color: status ? '#F56C6C' : '#67C23A',
							backgroundColor: status ? '#FEF0F0' : '#F0F9EB',
							borderColor: status ? '#FBC4C4' : '#E1F3D8'
						}
					},
					status ? '库存不足' : '库存正常'
				);
			}
		},
		{
			label: t('累计产量'),
			prop: 'totalProductionQuantity',
			minWidth: 100,
			sortable: 'custom'
		},
		{
			label: t('当前库存量'),
			prop: 'currentStockQuantity',
			minWidth: 100,
			sortable: 'custom'
		},
		{
			label: t('最低库存预警值'),
			prop: 'minimumStockWarningValue',
			minWidth: 100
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
