<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<!-- 方向徽标：按当前辖区 scope 当场计算 -->
				<template #column-flowDirection="{ scope }">
					<el-tag :type="flowDirectionMeta(scope.row).type" size="small">
						{{ flowDirectionMeta(scope.row).label }}
					</el-tag>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>
	</cl-crud>

	<!-- 流转单详情面板组件 -->
	<transfer-detail-panel v-model:visible="detailDrawerVisible" :transfer-data="currentTransfer" />
</template>

<script lang="ts" setup>
import { onMounted } from 'vue';

defineOptions({
	// 与菜单路由 /inventory/transferTerritory 的 keep-alive 匹配串一致（views.vue 按此缓存组件）
	name: 'inventory-transferTerritory'
});

import { useCrud, useTable, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref } from 'vue';
import { useUserStore } from '../../base/store/user';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// 状态筛选：默认不筛选（展示全部状态），避免总览页进入即被筛空
const selectedStatus = ref<number | undefined>(undefined);
const dateRange = ref<[string, string] | null>(null);

// 品牌列表 & 选中的品牌
const brandList = ref<any[]>([]);
const selectedBrand = ref<number | undefined>(undefined);

// 辖区门店范围：区域经销商 = 旗下门店；其余级别（无下辖门店）为空
const scopeIds = ref<number[]>([]);
const myDealerId = Number(user.info?.dealerId);

async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌）
function buildBrandOptions() {
	const userBrandIds = user.info?.brandIds;
	let opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id,
	}));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	return opts;
}

// 初始化辖区门店 scope
// 区域经销商（level=1）= 旗下门店；总部（level=0）= 全部门店（前端取全部子孙近似，供方向展示）；
// 门店等无下辖门店 → 空（后端也会返回空）。配送/退货中“自身参与”的单据由后端排除。
async function initScope() {
	const dealer = await service.dealer.dealer.info({ id: user.info?.dealerId });
	if (dealer && (dealer.level === 1 || dealer.level === 0)) {
		const children = await service.dealer.dealer.getChildrenDealers({
			dealerId: user.info?.dealerId,
		});
		scopeIds.value = (children || []).map(Number);
	} else {
		scopeIds.value = [];
	}
}

// 方向判定：直发(总部→门店) / 出库(门店发出) / 入库(收到门店) / 区域内(门店之间)
function flowDirectionOf(row: any): string {
	const f = Number(row.fromDealerId);
	const to = Number(row.toDealerId);
	const inS = (id: number) => scopeIds.value.includes(id);
	if (inS(f) && inS(to)) return 'inside'; // 门店之间流转
	if (inS(f)) return 'out'; // 门店发出
	if (f === 1 && inS(to)) return 'direct'; // 总部直发到门店
	return 'in'; // 发往门店
}

// 方向徽标映射
const FLOW_DIR_META: Record<string, { label: string; type: any }> = {
	direct: { label: '直发', type: 'warning' },
	out: { label: '出库', type: 'primary' },
	in: { label: '入库', type: 'success' },
	inside: { label: '区域内', type: 'info' },
};

function flowDirectionMeta(row: any) {
	return FLOW_DIR_META[flowDirectionOf(row)] || { label: '-', type: 'info' };
}

// 明细抽屉
const detailDrawerVisible = ref(false);
const currentTransfer = ref<any>(null);

function showDetail(row: any) {
	currentTransfer.value = row;
	detailDrawerVisible.value = true;
}

// cl-table
const Table = useTable({
	columns: [
		{ label: t('流转单号'), prop: 'transferOrderNumber', minWidth: 120 },
		{ label: t('方向'), prop: 'flowDirection', minWidth: 100 },
		{
			label: t('流转类型'),
			prop: 'type',
			minWidth: 100,
			dict: [
				{ label: t('普通'), value: 0, type: 'success' },
				{ label: t('退货'), value: 1, type: 'danger' },
				{ label: t('调拨'), value: 2, type: 'info' },
			],
		},
		{ label: t('发货方'), prop: 'fromDealerName', minWidth: 120 },
		{ label: t('品牌'), prop: 'brandName', minWidth: 100, formatter: (row: any) => row.brandName || '-' },
		{
			label: t('收货方'),
			prop: 'toDealerName',
			minWidth: 120,
			formatter: (row: any) => row.toDealerName || '-',
		},
		{ label: t('发货人'), prop: 'senderName', minWidth: 100 },
		{
			label: t('出库时间'),
			prop: 'transferStartTime',
			minWidth: 160,
			component: { name: 'cl-date-text' },
		},
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 100,
			dict: [
				{ label: '流转中', value: 0, color: '#FF9900' },
				{ label: '已完成', value: 1, color: '#009900' },
				{ label: '已撤销', value: 3, color: '#909399' },
				{ label: '暂存中', value: 2, color: '#909399' },
			],
		},
		{
			label: t('收货人'),
			prop: 'receiverName',
			minWidth: 100,
			formatter: (row: any) => row.receiverName || '-',
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 160,
			formatter: (row: any) => row.transferConfirmTime || '-',
		},
		{ label: t('物流单号'), prop: 'logisticsNo', minWidth: 120 },
		{ label: t('备注'), prop: 'remark', minWidth: 120, formatter: (row: any) => row.remark || '-' },
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 160,
			sortable: 'desc',
			component: { name: 'cl-date-text' },
		},
		{
			type: 'op',
			align: 'left',
			headerAlign: 'left',
			buttons({ scope }) {
				return [
					{
						label: '货物明细',
						type: 'primary',
						onClick() {
							showDetail(scope.row);
						},
					},
				];
			},
		},
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					filterable: true,
					placeholder: t('请选择品牌'),
					onChange(val: number) {
						selectedBrand.value = val;
						Crud.value?.refresh({
							scopeDealerId: myDealerId,
							status: selectedStatus.value,
							brandId: val,
						});
					},
				},
				options: [],
			},
		},
		{
			label: t('状态'),
			prop: 'status',
			value: selectedStatus,
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					onChange(val: number) {
						selectedStatus.value = val;
						Crud.value?.refresh({
							scopeDealerId: myDealerId,
							status: selectedStatus.value,
						});
					},
				},
				options: [
					{ label: '流转中', value: 0 },
					{ label: '已完成', value: 1 },
					{ label: '已撤销', value: 3 },
					{ label: '暂存中', value: 2 },
				],
			},
		},
		{
			label: t('流转类型'),
			prop: 'type',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					onChange(val: number) {
						Crud.value?.refresh({
							scopeDealerId: myDealerId,
							type: val,
						});
					},
				},
				options: [
					{ label: '普通', value: 0 },
					{ label: '退货', value: 1 },
					{ label: '调拨', value: 2 },
				],
			},
		},
		{
			label: t('出库时间'),
			prop: 'dateRange',
			component: {
				name: 'el-date-picker',
				props: {
					type: 'datetimerange',
					rangeSeparator: '至',
					startPlaceholder: '开始时间',
					endPlaceholder: '结束时间',
					valueFormat: 'YYYY-MM-DD',
					clearable: true,
					onChange(val: [string, string] | null) {
						dateRange.value = val;
						if (val && val.length === 2) {
							Crud.value?.refresh({
								scopeDealerId: myDealerId,
								startTime: val[0],
								endTime: val[1],
							});
						} else {
							// 清空时间筛选
							Crud.value?.refresh({
								scopeDealerId: myDealerId,
								startTime: null,
								endTime: null,
							});
						}
					},
				},
			},
		},
		{
			label: t(''),
			prop: 'keyword',
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '经销商名称/流转单号/产品名称',
					onChange(val: string) {
						Crud.value?.refresh({
							scopeDealerId: myDealerId,
							keyWord: val || null,
						});
					},
				},
			},
		},
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer,
	},
	app => {
		app.refresh({
			scopeDealerId: myDealerId,
		});
	}
);

onMounted(async () => {
	// 初始化辖区门店 scope
	await Promise.all([loadBrandList(), initScope()]);

	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}

	// 总览：默认不预筛品牌/状态，等 scope 就绪后刷新一次，保证方向徽标正确
	Crud.value?.refresh({
		scopeDealerId: myDealerId,
	});
});
</script>

<style scoped>
/* 页面级样式留空，方向徽标等展示样式由 el-tag 自带 */
</style>