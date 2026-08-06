<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />

			<!-- 导入按钮 -->
			<el-dropdown @command="handleImportCommand">
				<el-button type="primary">
					{{ t('导入数据') }}
					<el-icon class="el-icon--right"><arrow-down /></el-icon>
				</el-button>
				<template #dropdown>
					<el-dropdown-menu>
						<el-dropdown-item command="dealer">{{ t('导入经销商') }}</el-dropdown-item>
						<el-dropdown-item command="store">{{ t('导入门店') }}</el-dropdown-item>
					</el-dropdown-menu>
				</template>
			</el-dropdown>

			<!-- 导出按钮 -->
			<cl-export-btn :columns="exportColumns" :data="onExportData" />

			<!-- 数据统计 -->
			<div class="stats-bar">
				<span class="stats-item">一级经销商：<b>{{ stats.dealersActive }}/{{ stats.dealers }}</b></span>
				<el-divider direction="vertical" />
				<span class="stats-item">门店：<b>{{ stats.storesActive }}/{{ stats.stores }}</b></span>
			</div>

			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 - 分层动态加载 -->
			<cl-table
ref="Table" :key="tableId" :lazy="!isSearchMode" row-key="id"
				:tree-props="{ children: 'children', hasChildren: 'hasChildren' }" :load="loadChildren"
				:row-class-name="highlightRow">
				<template #column-name="{ scope }">
					<span :style="nameStyle(scope.row.level)">{{ scope.row.name }}<span v-if="scope.row.hasChildren && scope.row.childrenTotal !== undefined" class="child-count"> {{ scope.row.childrenActive }}/{{ scope.row.childrenTotal }}</span></span>
				</template>
				<template #column-brandIds="{ scope }">
					<div class="flex gap-1">
						<el-tag
v-for="brand in getBrandIds(scope.row.brandIds)" :key="brand" size="small"
							effect="light">
							{{ getBrandName(brand) }}
						</el-tag>
					</div>
				</template>
			</cl-table>
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
		<view v-show="false">
			<!-- 经销商导入组件 -->
			<cl-import-btn
ref="dealerImportRef" template="/经销商导入模板.xlsx" :on-config="onDealerImportConfig"
				:on-submit="onDealerImport" />

			<!-- 门店导入组件 -->
			<cl-import-btn
ref="storeImportRef" template="/门店导入模板.xlsx" :on-config="onDealerImportConfig"
				:on-submit="onStoreImport" />
		</view>
	</cl-crud>

	<!-- 导入进度弹窗 -->
	<el-dialog
v-model="importProgress.visible" title="导入进度" :close-on-click-modal="false" width="420px"
		:show-close="false" append-to-body>
		<div style="text-align:center;padding:24px 0">
			<el-progress
type="circle" :percentage="importProgress.percent" :status="importProgress.status"
				:width="120" />
			<p style="margin-top:16px;color:#606266;font-size:14px">{{ importProgress.text }}</p>
		</div>
	</el-dialog>

	<!-- 新增下级弹窗 -->
	<dealer-add-child v-model:visible="addChildVisible" :parent="addChildParent" @success="refresh" />
</template>

<script lang="ts" setup>
defineOptions({
	name: 'dealer-dealer'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';
import { ElMessage, ElMessageBox } from 'element-plus';
import * as XLSX from 'xlsx';
import { ArrowDown } from '@element-plus/icons-vue';
import DealerAddChild from '../components/dealer-add-child.vue';
const { service, router } = useCool();
const { t } = useI18n();
const brandList = ref<any[]>([]);
const curUserDealer = ref();
const user = useUserStore();
// 当前选中的品牌（默认第一个可管理品牌）
const selectedBrand = ref<number | undefined>(undefined);
// 搜索过滤参数（树节点展开加载子节点时传递）
const searchParams = reactive<Record<string, any>>({
	brandId: null,
	status: null,
	keyWord: null,
});
// 切换品牌时递增，强制重建 <cl-table> 以清除 el-table 懒加载缓存
const tableId = ref(0);
// 上级经销商树懒加载缓存（供 el-tree-select 展示已加载节点名称）
const dealerTreeCacheData = ref<any[]>([]);
// 上级经销商树加载状态
const parentDealerLoading = ref(false);
// 检索模式：搜索时切换为扁平树（非懒加载）并展开匹配路径
const isSearchMode = ref(false);
// 跟踪上一组搜索参数，用于检测是否需要重建表格
const prevState: Record<string, any> = { brandId: null, isSearch: false };
// 数据统计
const stats = reactive({ dealers: 0, dealersActive: 0, stores: 0, storesActive: 0 });

async function loadBrandList() {
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项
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

// 导入相关
const dealerImportRef = ref();
const storeImportRef = ref();
// 选项
const options = reactive({
	level: [
		{ label: t('总部'), value: 0, type: 'success' },
		{ label: t('区域'), value: 1, type: 'primary' },
		{ label: t('门店'), value: 2, type: 'warning' }
		// { label: t("三级"), value: 3 },
	],
	status: [
		{ label: t('禁用'), value: 0, type: 'danger' },
		{ label: t('启用'), value: 1, type: 'success' }
	]
});

// 导入进度状态
const importProgress = reactive({
	visible: false,
	percent: 0,
	text: '',
	status: ''
});

// 新增下级弹窗状态
const addChildVisible = ref(false);
const addChildParent = ref<any>(null);

// 打开新增下级弹窗
function openAddChild(row: any) {
	addChildParent.value = row;
	addChildVisible.value = true;
}

const exportColumns = computed(() => {
	return [
		...(Table.value?.columns || []),
		{
			label: t('上级'),
			prop: 'parentName',
			minWidth: 140
		},
		{
			label: t('代理品牌'),
			prop: 'brandNames',
			minWidth: 140
		}
	];
});

async function onExportData(data: any) {
	const res = await service.dealer.dealer.list({
		brandId: Crud.value?.params?.brandId,
		level: Crud.value?.params?.level,
		status: Crud.value?.params?.status,
		keyWord: Crud.value?.params?.keyWord
	});
	const levelNames = ['总部', '一级经销商', '二级经销商', '三级经销商', '四级经销商', '五级经销商'];
	return res.map((item: any) => {
		return {
			...item,
			level: levelNames[item.level] || `${item.level}级经销商`,
			isStore: item.isStore === 1 ? '是' : '否',
			status: item.status === 1 ? t('启用') : t('禁用'),
			brandNames: item.brandIds
				.split(',')
				.map((brandId: string) => {
					return brandList.value.find((brand: any) => brand.id === Number(brandId))?.name;
				})
				.join(','),
			parentName: res.find((t: any) => t.id === item.parentId)?.name
		};
	});
}

function onDealerImportConfig(Form: ClForm.Ref) {
	return [
		{
			label: '选择品牌',
			prop: 'brandId',
			required: true,
			component: {
				name: 'el-select',
				options: brandList.value.map((item: any) => {
					return {
						label: item.name,
						value: item.id
					};
				})
			}
		}
	];
}
// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('名称'),
			prop: 'name',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('是否为门店'),
			prop: 'isStore',
			component: {
				name: 'el-radio-group',
				options: [
					{ label: '否', value: 0 },
					{ label: '是', value: 1 }
				]
			},
			value: 0,
			span: 12,
			required: true,
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-radio-group', options: options.status },
			value: 1,
			required: true
		},
		{
			label: t('地址'),
			prop: 'address',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},

		// {
		// 	label: t("邮箱"),
		// 	prop: "email",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t('联系人'),
			prop: 'contact',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('电话'),
			prop: 'phone',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},

		// {
		// 	label: t("营业执照"),
		// 	prop: "businessLicense",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			listType: "picture-card"
		// 		}
		// 	},
		// 	span: 12,
		// },

		{
			label: t('选择上级'),
			prop: 'parentId',
			hidden: ({ scope }) => scope.level === 0,
			component: {
				name: 'el-tree-select',
				props: {
					lazy: true,
					load: loadDealerTreeLazy,
					nodeKey: 'id',
					props: { isLeaf: 'isLeaf', label: 'label' },
					cacheData: dealerTreeCacheData.value,
					filterable: true,
					checkStrictly: true,
					clearable: true,
					highlightCurrent: true,
					placeholder: '搜索或展开选择上级经销商',
					style: 'width: 100%',
					loading: parentDealerLoading
				}
			},
			span: 12,
			required: true
		},
		{
			label: t('代理品牌'),
			prop: 'brandIds',
			component: {
				name: 'el-select',
				props: {
					multiple: true,
					clearable: true
				},
				options: []
			},
			span: 12
		}
	],
	async onOpened(data) {
		// 从后端拿到 brands
		brandList.value = await service.brand.brand.list({
			status: 1
		});

		// 设置品牌选项
		Upsert.value.setOptions(
			'brandIds',
			brandList.value.map(x => {
				return { label: x.name, value: x.id + '' };
			})
		);

		// 编辑时预缓存上级经销商信息，使 el-tree-select 能正确显示名称
		if (data.parentId) {
			try {
				const parent = await service.dealer.dealer.info({ id: data.parentId });
				if (parent && !dealerTreeCacheData.value.some(d => d.id === parent.id)) {
					dealerTreeCacheData.value.push({
						id: parent.id,
						label: parent.name,
						value: parent.id
					});
				}
			} catch (_) {
				// 上级可能已被删除，忽略
			}
		}
	},
	async onSubmit(data, { next, close, done }) {
		console.log('=== onSubmit 调用 ===');
		console.log('data:', data);
		console.log('回调函数对象:', { next, close, done });

		// 提交前处理brandIds格式
		if (data.brandIds && Array.isArray(data.brandIds)) {
			console.log('brandIds 原始值:', data.brandIds);
			// 将数组转换为逗号分隔的字符串
			data.brandIds = data.brandIds.join(',');
			console.log('brandIds 转换后:', data.brandIds);
		}

		console.log('调用 next(data)');
		try {
			const result = await next(data);
			console.log('next 返回结果:', result);
			return result;
		} catch (error) {
			console.error('next 调用错误:', error);
			throw error;
		}
	},
	submitClose: false
});

// cl-table - 树形懒加载表格
const Table = useTable({
	rowKey: 'id',
	columns: [
		{ type: 'selection' },
		{ label: t('名称'), prop: 'name', minWidth: 340, align: 'left' },
		{ label: t('编号'), prop: 'dealerCode', minWidth: 240, align: 'left' },
		// 是否门店显示
		{
			label: t('是否门店'),
			prop: 'isStore',
			minWidth: 100,
			formatter(row: any) {
				return row.isStore === 1 ? '是' : '否';
			}
		},
		{ label: t('联系人'), prop: 'contact', minWidth: 100 },
		{ label: t('电话'), prop: 'phone', minWidth: 120 },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 80,
			component: {
				name: 'cl-switch'
			}
		},
		{
			label: t('代理品牌'),
			prop: 'brandIds',
			minWidth: 220
		},
		{
			label: t('录入方式'),
			prop: 'isImport',
			minWidth: 80,
			dict: [
				{ label: t('手动'), value: 0, type: 'success' },
				{ label: t('导入'), value: 1, type: 'danger' }
			]
		},
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			width: 360,
			buttons({ scope }) {
				return [
					{
						label: '详情',
						type: 'primary',
						size: 'small',
						onClick: () => {
							router.push('/dealer/detail/' + scope.row.id);
						}
					},
					{
						label: '新增下级',
						type: 'success',
						size: 'small',
						hidden: scope.row.level >= 2,
						onClick: () => {
							openAddChild(scope.row);
						}
					},
					'edit',
					'delete'
				];
			}
		}
	]
});

// cl-search
const Search = useSearch({
	items: [
		// {
		// 	label: t('级别'),
		// 	prop: 'level',
		// 	component: {
		// 		name: 'el-select',
		// 		props: {
		// 			placeholder: t('请选择级别'),
		// 			clearable: true,
		// 			onChange: value => {
		// 				Crud.value?.refresh({ level: value });
		// 			}
		// 		},
		// 		options: options.level
		// 	}
		// },
		// {
		// label: t('状态'),
		// prop: 'status',
		// component: {
		// name: 'el-select',
		// props: {
		// placeholder: t('请选择状态'),
		// clearable: true,
		// onChange: value => {
		// Crud.value?.refresh({ status: value });
		// }
		// },
		// options: options.status
		// }
		// },
		{
			label: t('代理品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					placeholder: t('请选择品牌'),
					clearable: true,
					filterable: true,
					onChange: value => {
						selectedBrand.value = value;
						Crud.value?.refresh({ brandId: value || null });
					}
				},
				options: []
			},
			value: selectedBrand,
		},
		{
			label: t('名称'),
			prop: 'keyWord',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入经销商名称或编号'),
					clearable: true,
					onChange: value => {
						Crud.value?.refresh({ keyWord: value || null });
					}
				}
			}
		}
	],
	onSearch(data, { next }) {
		const params = { ...data };
		// 空字符串视为未选品牌，避免后端误判
		if (params.brandId === '') {
			params.brandId = null;
		}
		next(params);
	}
});

// cl-crud - 覆盖 onRefresh 实现分层加载 & 搜索模式
const Crud = useCrud(
	{
		service: service.dealer.dealer,
		onRefresh(params: any, { render }) {
			// 更新搜索过滤参数
			if (params.brandId !== undefined) searchParams.brandId = params.brandId;
			if (params.status !== undefined) searchParams.status = params.status;
			if (params.keyWord !== undefined) searchParams.keyWord = params.keyWord;

			const isSearch = !!searchParams.keyWord;

			// 强制重建表格以清除 el-table 懒加载内部缓存
			// cl-table 使用 lazy + tree-props 模式，子节点数据由 el-table 内部缓存
			// 编辑/删除后 crud.refresh() 触发 onRefresh 查询根节点并 render，
			// 但不重建表格的话 el-table 的 lazy 子节点缓存不会失效，展开后仍显示旧数据
			isSearchMode.value = isSearch;
			tableId.value++;
			prevState.isSearch = isSearch;
			if (params.brandId !== undefined) {
				prevState.brandId = searchParams.brandId;
			}

			// 先 nextTick 等待表格重建完成，再加载数据
			if (isSearch) {
				return nextTick().then(() => handleSearchMode(render));
			}

			return nextTick().then(() => handleNormalMode(render));
		}
	}
);

/**
 * 普通模式：只加载根节点（level=0），展开时懒加载子节点
 */
async function handleNormalMode(render: (data: any[]) => void) {
	const rootParams: Record<string, any> = {};
	if (searchParams.brandId) rootParams.brandId = searchParams.brandId;
	if (searchParams.status !== null && searchParams.status !== '') rootParams.status = searchParams.status;
	const res = await service.dealer.dealer.list(rootParams);
	const roots = (res || [])
		.filter((x: any) => !x.parentId || x.level === 0)
		.map((x: any) => ({
			...x,
			// 门店（含总部直属门店）不可再展开
			hasChildren: x.level < 2 && x.isStore !== 1
		}));
	render(roots);
		console.log("[DEBUG] handleNormalMode roots:", roots.map(r => ({id: r.id, name: r.name, childrenCount: r.childrenCount})));
	loadStats();
}

/**
 * 搜索模式：查询匹配的经销商 → 追溯所有上级 → 构建完整子树 → 展开路径 → 高亮匹配项
 */
async function handleSearchMode(render: (data: any[]) => void) {
	const apiParams: Record<string, any> = { keyWord: searchParams.keyWord };
	if (searchParams.brandId) apiParams.brandId = searchParams.brandId;

	// 1. 先按关键字搜索，找到所有匹配的经销商
	const matches = await service.dealer.dealer.list(apiParams);
	if (!matches || matches.length === 0) {
		render([]);
		return;
	}

	const allNodes: any[] = [...matches];
	const knownIds = new Set<number>(allNodes.map((n: any) => n.id));
	const matchIds = new Set<number>(allNodes.map((n: any) => n.id));

	// 2. 逐层追溯父级，直到根节点
	let unknownParentIds = [...new Set(
		allNodes.filter((n: any) => n.parentId && !knownIds.has(n.parentId))
			.map((n: any) => n.parentId)
	)] as number[];

	while (unknownParentIds.length > 0) {
		const parents: any[] = [];
		for (const pid of unknownParentIds) {
			try {
				const parent = await service.dealer.dealer.info({ id: pid });
				if (parent && !knownIds.has(parent.id)) {
					parents.push(parent);
					knownIds.add(parent.id);
				}
			} catch (_) {
				// 父节点可能已被删除，忽略
			}
		}
		allNodes.push(...parents);
		unknownParentIds = [...new Set(
			parents.filter((p: any) => p.parentId && !knownIds.has(p.parentId))
				.map((p: any) => p.parentId)
		)];
	}

	// 2.5 加载匹配项的直系子节点，使其可展开
	for (const match of matches) {
		if (match.level < 2) {
			try {
				const children = await service.dealer.dealer.list({ parentId: match.id });
				if (children && children.length > 0) {
					for (const child of children) {
						if (!knownIds.has(child.id)) {
							allNodes.push(child);
							knownIds.add(child.id);
						}
					}
				}
			} catch (_) { }
		}
	}

	// 3. 构建嵌套树
	const nodeMap = new Map<number, any>();
	for (const node of allNodes) {
		nodeMap.set(node.id, { ...node, children: [] });
	}
	const roots: any[] = [];
	for (const node of nodeMap.values()) {
		if (node.parentId && nodeMap.has(node.parentId)) {
			nodeMap.get(node.parentId).children.push(node);
		} else {
			roots.push(node);
		}
	}

	// 标记匹配项用于高亮
	(function mark(nodes: any[]) {
		for (const n of nodes) {
			if (matchIds.has(n.id)) n._highlight = true;
			if (n.children) mark(n.children);
		}
	})(roots);

	// 4. 渲染
	render(roots);
	loadStats();

	// 5. 展开从根到匹配项的所有路径
	await nextTick();
	expandAncestors(roots, matchIds);
}

/**
 * 递归展开包含匹配项的祖先节点路径
 */
function expandAncestors(nodes: any[], matchIds: Set<number>) {
	for (const node of nodes) {
		if (!node.children || node.children.length === 0) continue;
		if (hasMatchDescendant(node, matchIds)) {
			Table.value?.toggleRowExpansion(node, true);
			expandAncestors(node.children, matchIds);
		}
	}
}

/** 检查子树中是否有匹配的节点 */
function hasMatchDescendant(node: any, matchIds: Set<number>): boolean {
	if (matchIds.has(node.id)) return true;
	if (!node.children) return false;
	return node.children.some((c: any) => hasMatchDescendant(c, matchIds));
}

/** 搜索模式下，匹配行添加高亮 class */
function highlightRow({ row }: { row: any }) {
	return row._highlight ? 'search-highlight' : '';
}

/**
 * 树节点展开时加载子节点（分层动态加载）
 * 仅普通模式（!isSearchMode）下被 el-table 调用
 */
async function loadChildren(row: any, treeNode: any, resolve: (data: any[]) => void) {
	try {
		const params: Record<string, any> = { parentId: row.id };

		// 传递当前活动的搜索过滤条件
		if (searchParams.brandId) {
			params.brandId = searchParams.brandId;
		}
		if (searchParams.status !== null && searchParams.status !== '') {
			params.status = searchParams.status;
		}

		const res = await service.dealer.dealer.list(params);
		const children = (res || []).map((child: any) => ({
			...child,
			// 门店（含总部直属门店）不可再展开；level < 2 的非门店节点可能有下级，显示展开箭头
			hasChildren: child.level < 2 && child.isStore !== 1
		}));
		resolve(children);
		console.log("[DEBUG] loadChildren for", row.id, row.name, "got", children.length, "children, sample childrenCount:", children[0]?.childrenCount);
	} catch (error) {
		console.error('加载子节点失败:', error);
		resolve([]);
	}
}

/**
 * 上级经销商树懒加载（el-tree-select 使用）
 * 只在当前选中品牌的经销商范围内加载，参考 OutboundPanel 的实现
 */
async function loadDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
	parentDealerLoading.value = true;
	try {
		const params: Record<string, any> = {};
		if (node.level > 0) {
			params.parentId = node.data.id;
		}
		// 按当前选中的品牌过滤（总部编辑时只看到该品牌的经销商树）
		if (selectedBrand.value) {
			params.brandId = selectedBrand.value;
		}
		const res = await service.dealer.dealer.list(params);
		let children = (res || []).map((d: any) => ({
			id: d.id,
			label: d.name,
			value: d.id,
			brandIds: d.brandIds,
			parentId: d.parentId,
			level: d.level,
			isLeaf: d.level >= 2 || d.isStore === 1,
		}));
		// 根节点：后端不传 parentId 时可能返回所有层级，只保留 level=0 的顶层节点
		if (node.level === 0) {
			children = children.filter(d => d.level === 0);
		}
		// 缓存已加载节点，使 el-tree-select 能正确显示选中节点名称
		children.forEach(c => {
			if (!dealerTreeCacheData.value.some(d => d.id === c.id)) {
				dealerTreeCacheData.value.push(c);
			}
		});
		resolve(children);
	} catch (error) {
		console.error('加载上级经销商树子节点失败:', error);
		resolve([]);
	} finally {
		parentDealerLoading.value = false;
	}
}

/**
 * 根据当前筛选条件加载统计面板数据
 */
async function loadStats() {
	try {
		const params: Record<string, any> = {};
		if (searchParams.brandId) params.brandId = searchParams.brandId;
		if (searchParams.status !== null && searchParams.status !== '') params.status = searchParams.status;
		if (searchParams.keyWord) params.keyWord = searchParams.keyWord;
		const res = await service.dealer.dealer.stats(params);
		stats.dealers = res.dealers || 0;
		stats.dealersActive = res.dealersActive || 0;
		stats.stores = res.stores || 0;
		stats.storesActive = res.storesActive || 0;
	} catch (error) {
		console.error('加载统计数据失败:', error);
	}
}

onMounted(async () => {
	// 加载品牌列表
	await loadBrandList();
	const brandOptions = buildBrandOptions();

	// 仅"能查看所有品牌"的用户（无品牌限制，或管辖范围覆盖全部品牌）允许清空筛选；
	// 普通管理员只能在自己管辖品牌间切换，禁止清空，防止越权查看所有品牌经销商
	const userBrandIds = user.info?.brandIds;
	const canViewAllBrands = !userBrandIds || userBrandIds.length === brandList.value.length;

	if (canViewAllBrands) {
		brandOptions.unshift({ label: t('全部品牌'), value: '' });
	} else {
		// 普通管理员：隐藏 clear 按钮，锁定品牌筛选不可清空
		Search.value?.setProps('brandId', { clearable: false });
	}

	// 设置品牌选项
	Search.value?.setOptions('brandId', brandOptions);

	// 默认选中第一个品牌
	const firstRealBrand = brandOptions.find((x: any) => x.value !== '');
	if (firstRealBrand) {
		selectedBrand.value = firstRealBrand.value;
		Search.value?.setForm('brandId', firstRealBrand.value);
		// onRefresh 会收到 { brandId: firstRealBrand.value }，自动加载该品牌下的根节点
		Crud.value?.refresh({ brandId: firstRealBrand.value });
	} else {
		Search.value?.setForm('brandId', '');
		Crud.value?.refresh({});
	}
});

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 获取品牌ID数组
function getBrandIds(brandIds: string | string[]) {
	if (!brandIds) return [];
	if (Array.isArray(brandIds)) {
		return brandIds;
	}
	return brandIds.split(',').filter(id => id.trim());
}

// 根据品牌ID获取品牌名称
function getBrandName(brandId: string | number) {
	const brand = brandList.value.find(x => x.id === Number(brandId));
	return brand?.name || brandId;
}

// 按级别区分名称样式：0 总部 / 1 地区 / 2 门店
// 颜色与 options.level 的 type 语义一致（success/primary/warning），总部加粗
function nameStyle(level: number) {
	const map: Record<number, { color: string; fontWeight?: number }> = {
		0: { color: '#67c23a', fontWeight: 600 },
		1: { color: '#409eff' },
		2: { color: '#e6a23c' }
	};
	return map[level] ?? { color: '#606266' };
}

// 处理导入命令
function handleImportCommand(command: string) {
	if (command === 'dealer') {
		dealerImportRef.value?.open();
	} else if (command === 'store') {
		storeImportRef.value?.open();
	}
}

// 经销商导入成功回调
async function onDealerImport(data: any, { done, close }) {
	console.log('经销商导入数据:', data);

	// 数据处理
	const processedData = data.list.map((item) => {
		const processed = {
			name: item['经销商名称']?.trim() || '',
			level: 1,
			isStore: 0,
			status: item['帐号状态']?.trim() == '启用' ? 1 : 0,
			address: item.address || item['详细地址']?.trim() || '',
			contact: item.contact || item['负责人']?.trim() || '',
			phone: item.phone || item['手机号']?.trim() || '',
			dealerCode: item['经销商编号']?.trim() || '',
			province: item['经销商地址']?.split(' ')[0] || '',
			city: item['经销商地址']?.split(' ')[1] || '',
			district: item['经销商地址']?.split(' ')[2] || '',
			parentId: 1,
			brandIds: data.brandId || ''
		};

		if (processed.brandIds && typeof processed.brandIds === 'string') {
			processed.brandIds = processed.brandIds
				.split(',')
				.map(id => id.trim())
				.filter(id => id);
		}

		return processed;
	});

	// 关闭导入弹窗并开始分批导入
	close();
	await importBatchData(processedData, 'dealer');
	done();
}
// 门店导入成功回调
async function onStoreImport(data: any, { done, close }) {
	console.log('门店导入数据:', data);

	// 数据处理
	const processedData = data.list.map((item) => {
		const processed = {
			name: item['门店名称']?.trim() || '',
			level: 2,
			isStore: 1,
			status: item['帐号状态']?.trim() == '启用' ? 1 : 0,
			address: item.address || item['详细地址']?.trim() || '',
			contact: item.contact || item['负责人']?.trim() || '',
			coordinates: item.coordinates || item['经纬度']?.trim() || '',
			dealerCode: item['门店编号']?.trim() || '',
			province: item.province || item['省']?.trim() || '',
			city: item.city || item['市']?.trim() || '',
			district: item.district || item['区']?.trim() || '',
			phone: item.phone || item['联系手机']?.trim() || '',
			brandIds: data.brandId || '',
			// 所属上级字段格式如 "G044-广西依美社化妆品有限公司(经销商)"，取 "-" 前 dealerCode 部分
			parentDealerCode: (item['所属上级1']?.trim() || '').split('-')[0] || ''
		};

		if (processed.brandIds && typeof processed.brandIds === 'string') {
			processed.brandIds = processed.brandIds
				.split(',')
				.map(id => id.trim())
				.filter(id => id);
		}

		return processed;
	});

	// 关闭导入弹窗并开始分批导入
	close();
	await importBatchData(processedData, 'store');
	done();
}
// 批量导入数据 - 分批导入并显示进度
async function importBatchData(data: any[], type: string) {
	if (!data || data.length === 0) {
		ElMessage.warning(`没有要导入的${type}数据`);
		return false;
	}

	const total = data.length;
	const BATCH_SIZE = 20;
	let allSuccess = 0;
	let allFail = 0;
	const allFailList: { row: number; name: string; dealerCode: string; reason: string }[] = [];

	// 打开进度弹窗
	importProgress.visible = true;
	importProgress.percent = 0;
	importProgress.status = '';
	importProgress.text = `正在准备导入 0/${total}...`;

	for (let i = 0; i < data.length; i += BATCH_SIZE) {
		const batch = data.slice(i, i + BATCH_SIZE);
		const processed = Math.min(i + BATCH_SIZE, total);
		importProgress.percent = Math.round((processed / total) * 100);
		importProgress.text = `正在导入 ${processed}/${total}...`;

		try {
			const res = await service.dealer.dealer.import({
				data: batch,
				type: type
			});
			allSuccess += res.successCount || 0;
			allFail += res.failCount || 0;
			if (res.failList) allFailList.push(...res.failList);
		} catch (error: any) {
			allFail += batch.length;
			allFailList.push({
				row: i + 2,
				name: '',
				dealerCode: '',
				reason: error.message || '服务异常'
			});
		}
	}

	// 导入完成
	if (allFail > 0) {
		importProgress.percent = 100;
		importProgress.status = 'exception';
		importProgress.text = `导入完成：成功 ${allSuccess}/${total}，失败 ${allFail}/${total}`;
		downloadFailReport(allFailList, type);
		// 2 秒后关闭进度弹窗
		setTimeout(() => {
			importProgress.visible = false;
			importProgress.status = '';
		}, 2000);
	} else {
		importProgress.visible = false;
		ElMessage.success(`${type === 'dealer' ? '经销商' : '门店'}导入成功 ${allSuccess}/${total} 条`);
	}

	// 刷新列表
	refresh();
	return true;
}

// 生成导入失败清单
function downloadFailReport(failList: { row: number; name: string; dealerCode: string; reason: string }[], type: string) {
	const headers = ['所在行', `${type === 'dealer' ? '经销商' : '门店'}名称`, '编号', '失败原因'];
	const wsData = [headers, ...failList.map((f) => [f.row, f.name, f.dealerCode, f.reason])];

	const wb = XLSX.utils.book_new();
	const ws = XLSX.utils.aoa_to_sheet(wsData);

	ws['!cols'] = [
		{ wch: 10 },
		{ wch: 25 },
		{ wch: 20 },
		{ wch: 30 },
	];

	XLSX.utils.book_append_sheet(wb, ws, '导入失败清单');
	const fileName = `${type === 'dealer' ? '经销商' : '门店'}导入失败清单_${new Date().toISOString().split('T')[0]}.xlsx`;
	XLSX.writeFile(wb, fileName);
}
</script>

<style scoped>
.stats-bar {
	display: inline-flex;
	align-items: center;
	background: #f5f7fa;
	border-radius: 4px;
	padding: 0 12px;
	margin: 0 8px;
	font-size: 13px;
	color: #606266;
	height: 28px;
}

.stats-item {
	margin-right: 2px;
}

.stats-item b {
	font-size: 14px;
	color: #303133;
}

.search-highlight {
	background-color: #fff7e6 !important;
}

.search-highlight>td.el-table__cell {
	background-color: #fff7e6 !important;
}

.child-count {
	font-size: 12px;
	color: #909399;
	font-weight: 400;
	margin-left: 2px;
}

.child-count::before {
	content: '[';
}

.child-count::after {
	content: ']';
}
</style>
