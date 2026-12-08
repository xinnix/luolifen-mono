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

			<!-- 导出按钮：未勾选任何行时禁用，导出内容以勾选为准 -->
			<cl-export-btn :columns="exportColumns" :data="onExportData" :disabled="checkedCount === 0" />

			<!-- 以下工具按钮暂时隐藏（补全坐标 / 补全地址 / 修复登录名），恢复时取消注释即可 -->
			<!-- 补全坐标：为缺失坐标的经销商/门店按地址反查高德坐标
			<el-button :loading="fillingCoordinates" @click="onFillCoordinates">
				<el-icon v-if="!fillingCoordinates" class="el-icon--left"><map-location /></el-icon>
				{{ t('补全坐标') }}
			</el-button>

			<el-button :loading="fillingAddresses" @click="onFillAddresses">
				<el-icon v-if="!fillingAddresses" class="el-icon--left"><location /></el-icon>
				{{ t('补全地址') }}
			</el-button>

			<el-button :loading="normalizingUsername" @click="onNormalizeUsername">
				<el-icon v-if="!normalizingUsername" class="el-icon--left"><user /></el-icon>
				{{ t('修复登录名') }}
			</el-button>
			-->

			<!-- 门店账号前缀小写化：历史「大写品牌前缀+手机号」门店管理账号改为小写前缀（已隐藏，逻辑保留）
			<el-button :loading="loweringStorePrefix" @click="onStorePrefixLower">
				<el-icon v-if="!loweringStorePrefix" class="el-icon--left"><Sort /></el-icon>
				{{ t('门店前缀小写') }}
			</el-button>
			-->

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
				ref="Table"
				:key="tableId"
				:lazy="!isSearchMode"
				row-key="id"
				:tree-props="{ children: 'children', hasChildren: 'hasChildren' }"
				:load="loadChildren"
				:row-class-name="highlightRow"
				@selection-change="onSelectionChange"
			>
				<template #column-name="{ scope }">
					<span :style="nameStyle(scope.row)">{{ scope.row.name }}<span v-if="scope.row.hasChildren && scope.row.childrenTotal !== undefined" class="child-count"> {{ scope.row.childrenActive }}/{{ scope.row.childrenTotal }}</span></span>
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
			<!-- 更多操作(新增下级 / 删除) -->
			<template #slot-more="{ scope }">
				<op-more :scope="scope" :items="dealerMoreItems(scope.row)" />
			</template>
			</cl-table>
		</cl-row>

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

	<!-- 编辑弹窗 -->
	<dealer-edit v-model:visible="editVisible" :dealer="editDealer" :brand-id="selectedBrand" @success="refresh" />
</template>

<script lang="ts" setup>
defineOptions({
	// 与菜单路由 /dealer/dealerForAdmin 的 keep-alive 匹配串一致（views.vue 按此缓存组件）
	// 匹配时从详情页返回才能恢复树形展开等页面状态，否则每次返回都重新挂载刷新
	name: 'dealer-dealerForAdmin'
});

import { useCrud, useTable, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { computed, h, nextTick, onMounted, reactive, ref } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';
import { ElMessage, ElMessageBox } from 'element-plus';
import * as XLSX from 'xlsx';
import { ArrowDown, Location, MapLocation, Sort, User } from '@element-plus/icons-vue';
import DealerAddChild from '../components/dealer-add-child.vue';
import DealerEdit from '../components/dealer-edit.vue';
const { service, router } = useCool();
const { t } = useI18n();
const brandList = ref<any[]>([]);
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
// 检索模式：搜索时切换为扁平树（非懒加载）并展开匹配路径
const isSearchMode = ref(false);
// 跟踪上一组搜索参数，用于检测是否需要重建表格
const prevState: Record<string, any> = { brandId: null, isSearch: false };
// 数据统计
const stats = reactive({ dealers: 0, dealersActive: 0, stores: 0, storesActive: 0 });

async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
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

// 导入进度状态
const importProgress = reactive({
	visible: false,
	percent: 0,
	text: '',
	status: '' as '' | 'success' | 'exception' | 'warning'
});

// 新增下级弹窗状态
const addChildVisible = ref(false);
const addChildParent = ref<any>(null);

// 打开新增下级弹窗
function openAddChild(row: any) {
	addChildParent.value = row;
	addChildVisible.value = true;
}

// 编辑弹窗状态
const editVisible = ref(false);
const editDealer = ref<any>(null);

// 打开编辑弹窗
function openEdit(row: any) {
	editDealer.value = row;
	editVisible.value = true;
}

// 更多操作：新增下级 / 删除
function dealerMoreItems(row: any) {
	const items: any[] = [];

	if (service.dealer.dealer._permission.add && row.isStore !== 1 && row.level < 2) {
		items.push({
			label: '新增下级',
			type: 'success',
			onClick: () => openAddChild(row)
		});
	}

	if (service.dealer.dealer._permission.delete) {
		items.push({
			label: '删除',
			type: 'danger',
			onClick: () => Crud.value?.rowDelete(row)
		});
	}

	return items;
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

/**
 * 导出以勾选内容为准：
 * - 勾选的父节点视为整棵子树选中，导出时逐层展开真实下级（含表格中未加载的门店）
 * - 已加载但被用户取消勾选的行视为明确排除，连同其子树剪掉
 * - 无勾选时导出按钮已禁用，此处兜底拦截
 */
async function onExportData() {
	if (lastSelection.size === 0) {
		ElMessage.warning(t('请先勾选要导出的经销商或门店'));
		return [];
	}

	// 导出全集：勾选行 + 勾选父节点的真实下级
	const rowsMap = new Map<number, any>(lastSelection);
	// 待下钻队列：勾选中「有下级」的行（isStore=1 为门店，是末端）
	let queue = [...lastSelection.values()].filter(
		(r: any) => r.isStore !== 1 && (r.childrenTotal || 0) > 0
	);

	while (queue.length > 0) {
		// 分批并发查询，避免一次性打满后端；带品牌/状态筛选保持与表格口径一致
		const batch = queue.splice(0, 8);
		const childrenLists = await Promise.all(
			batch.map((p: any) => {
				const params: Record<string, any> = { parentId: p.id };
				if (searchParams.brandId) params.brandId = searchParams.brandId;
				if (searchParams.status !== null && searchParams.status !== '') {
					params.status = searchParams.status;
				}
				return service.dealer.dealer.list(params).catch(() => []);
			})
		);

		// 新发现的下钻节点先收集再追加：splice 已移除本批父节点，
		// queue 里剩余的是尚未处理的勾选父节点，绝不能清空——
		// 否则全选时只有前 8 个父节点的子树被展开，其余整棵丢失
		const next: any[] = [];
		for (const child of childrenLists.flat() as any[]) {
			// 去重：同一节点可能因多个勾选祖先重复入队
			if (rowsMap.has(child.id)) continue;
			// 已加载但未勾选 → 用户明确排除过，连同其子树一并剪掉
			if (loadedRows.has(child.id)) continue;
			rowsMap.set(child.id, child);
			if (child.isStore !== 1 && (child.childrenTotal || 0) > 0) {
				next.push(child);
			}
		}
		queue.push(...next);
	}

	const rows = [...rowsMap.values()];
	const levelNames = ['总部', '一级经销商', '二级经销商', '三级经销商', '四级经销商', '五级经销商'];
	return rows.map((item: any) => {
		return {
			...item,
			level: levelNames[item.level] || `${item.level}级经销商`,
			isStore: item.isStore === 1 ? '是' : '否',
			isCoManaged: item.isCoManaged === 1 ? '是' : '否',
			isStrategicStore: item.isStrategicStore === 1 ? '是' : '否',
			isChainStore: item.isChainStore === 1 ? '是' : '否',
			status: item.status === 1 ? t('启用') : t('禁用'),
			brandNames: (item.brandIds || '')
				.split(',')
				.filter(Boolean)
				.map((brandId: string) => {
					return brandList.value.find((brand: any) => brand.id === Number(brandId))?.name;
				})
				.join(','),
			parentName: item.parentId ? rows.find((r: any) => r.id === item.parentId)?.name || '' : ''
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

// ===== 勾选级联 & 按勾选导出 =====
// 树形懒加载下 el-table 不做父子联动（表头全选也只作用于已加载行），
// 这里以 lastSelection 为唯一事实源，el-table 的勾选状态只是它的视图投影：
// - 勾选/取消任意行 → 已加载的子孙行同向级联（视图同步）
// - 勾选的父节点视为「整棵子树选中」，导出时递归展开真实下级（含未加载的）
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
		{
			label: t('抖音共管店'),
			prop: 'isCoManaged',
			minWidth: 100,
			formatter(row: any) {
				return row.isCoManaged === 1 ? '是' : '否';
			}
		},
		{
			label: t('战略店'),
			prop: 'isStrategicStore',
			minWidth: 90,
			formatter(row: any) {
				return row.isStrategicStore === 1 ? '是' : '否';
			}
		},
		{
			label: t('连锁店'),
			prop: 'isChainStore',
			minWidth: 90,
			formatter(row: any) {
				return row.isChainStore === 1 ? '是' : '否';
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
			align: 'left',
			headerAlign: 'left',
			buttons({ scope }) {
				// 常用度排序：详情 > 编辑 > 新增下级 / 删除（进入「更多」）
				return [
					{
						label: '详情',
						type: 'primary',
						onClick: () => {
							router.push('/dealer/detail/' + scope.row.id);
						}
					},
					{
						label: '编辑',
						type: 'primary',
						onClick: () => {
							openEdit(scope.row);
						}
					},
					'slot-more'
				];
			}
		}
	]
});

// ===== 勾选级联 & 按勾选导出 =====
// 树形懒加载下 el-table 不做父子联动（表头全选也只作用于已加载行），
// 这里以 lastSelection 为唯一事实源，el-table 的勾选状态只是它的视图投影：
// - 勾选/取消任意行 → 已加载的子孙行同向级联（视图同步）
// - 勾选的父节点视为「整棵子树选中」，导出时递归展开真实下级（含未加载的）

// 勾选行集合（id → 行）：随 selection-change 同步，表格重建/刷新时清空
let lastSelection = new Map<number, any>();
// 勾选行数：驱动导出按钮禁用态（不直接读 crud.selection，避免表格重建后残留旧引用）
const checkedCount = ref(0);
// 程序化勾选中：屏蔽 onSelectionChange 重入（toggleRowSelection 会同步 emit）
let cascading = false;
// 已加载行缓存（id → 行）：普通模式顶层 + 懒加载子行 + 搜索模式建树，供导出剪枝判定
const loadedRows = new Map<number, any>();
// 父节点 id → 已加载直接子行：级联勾选时查找子孙
const childrenCache = new Map<number, any[]>();

/**
 * 收集某行已加载的全部子孙（沿 childrenCache 递归，含各级）
 */
function getLoadedDescendants(row: any): any[] {
	const out: any[] = [];
	const stack = [row.id];
	while (stack.length) {
		const kids = childrenCache.get(stack.pop()) || [];
		out.push(...kids);
		stack.push(...kids.map((k: any) => k.id));
	}
	return out;
}

/**
 * 勾选状态变化：diff 出本次操作的行，对已加载子孙做同向级联
 * 说明：取消某个子节点不会回溯取消父节点（父仍显示勾选），
 * 但导出时被取消的行及其子树会被剪掉，结果口径一致
 */
function onSelectionChange(selection: any[]) {
	if (cascading) return;

	const next = new Map<number, any>(selection.map((r: any) => [r.id, r]));
	// 新增勾选 / 被取消的行
	const added: any[] = [];
	const removed: any[] = [];
	for (const [id, r] of next) {
		if (!lastSelection.has(id)) added.push(r);
	}
	for (const [id, r] of lastSelection) {
		if (!next.has(id)) removed.push(r);
	}

	cascading = true;
	try {
		for (const r of added) {
			for (const d of getLoadedDescendants(r)) {
				Table.value?.toggleRowSelection(d, true);
			}
		}
		for (const r of removed) {
			for (const d of getLoadedDescendants(r)) {
				Table.value?.toggleRowSelection(d, false);
			}
		}
	} finally {
		cascading = false;
	}

	// 以 el-table 的最终勾选状态重建事实源：
	// 级联 toggle 的每次 emit 都会同步 crud.selection，这里对齐后 diff 基准不会漂移
	const final = Crud.value?.selection || [];
	lastSelection = new Map<number, any>(final.map((r: any) => [r.id, r]));
	checkedCount.value = final.length;
}

/**
 * 懒加载子节点返回后：若父行处于勾选态，新子行自动勾上
 * （勾选父节点 = 子树全选，展开后看到的子行必须呈现勾选态）
 */
function syncCheckedToChildren(row: any, children: any[]) {
	if (!lastSelection.has(row.id)) return;
	cascading = true;
	try {
		for (const c of children) {
			Table.value?.toggleRowSelection(c, true);
		}
	} finally {
		cascading = false;
	}
	for (const c of children) {
		lastSelection.set(c.id, c);
	}
	checkedCount.value = lastSelection.size;
}

/**
 * 刷新/切换品牌/搜索后重置勾选与缓存：选择范围跟随当前所见数据
 * crud.selection 是 cl-crud 的共享状态，表格重建不会自动清空；
 * 残留的旧行引用会被其内部 refresh 流程在新数据里按 id「恢复勾选」，
 * 导致跨筛选条件的勾选泄漏，必须在此显式清掉
 */
function resetSelectionState() {
	lastSelection = new Map();
	checkedCount.value = 0;
	cascading = false;
	loadedRows.clear();
	childrenCache.clear();
	Crud.value?.selection.splice(0, Crud.value?.selection.length || 0);
	Table.value?.clearSelection();
}

// cl-search
const Search = useSearch({
	items: [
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
			// 不设 label，加宽输入框让 placeholder 完整展示
			prop: 'keyWord',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入经销商名称、编号或手机号'),
					clearable: true,
					style: {
						width: '280px'
					},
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

			// 先 nextTick 等待表格重建完成，再加载数据；重建后勾选与缓存一并重置
			if (isSearch) {
				return nextTick().then(() => {
					resetSelectionState();
					return handleSearchMode(render);
				});
			}

			return nextTick().then(() => {
				resetSelectionState();
				return handleNormalMode(render);
			});
		}
	}
);

/**
 * 同级排序：新加入的经销商展示在最上方
 * id 为自增主键，随创建单调递增，倒序等价于按创建时间从新到旧
 */
function sortNewestFirst(list: any[]) {
	return (list || []).slice().sort((a: any, b: any) => (b.id || 0) - (a.id || 0));
}

/**
 * 普通模式：只加载根节点（level=0），展开时懒加载子节点
 */
async function handleNormalMode(render: (data: any[]) => void) {
	const rootParams: Record<string, any> = {};
	if (searchParams.brandId) rootParams.brandId = searchParams.brandId;
	if (searchParams.status !== null && searchParams.status !== '') rootParams.status = searchParams.status;
	const res = await service.dealer.dealer.list(rootParams);
	// 根节点判定只依据 parentId（不要依赖 level）：
	// 数据中曾存在 level=0 但 parentId 非空的记录，若用 level 判定会把它们误当成根节点，
	// 既在顶层重复展示，又在展开父节点时再次出现，导致树形重复渲染
	const roots = sortNewestFirst(
		(res || [])
			.filter((x: any) => !x.parentId)
			.map((x: any) => ({
				...x,
				// 仅当存在实际子节点时才显示展开箭头，避免空节点出现可展开图标
				hasChildren: (x.childrenTotal || 0) > 0
			}))
	);
	// 顶层行记入已加载缓存（勾选级联与导出剪枝依赖）
	for (const r of roots) {
		loadedRows.set(r.id, r);
	}
	render(roots);
	loadStats();

	// 默认展开第一级：展开所有根节点，触发懒加载加载其子节点（一级经销商）
	await nextTick();
	for (const root of roots) {
		if (root.hasChildren) {
			Table.value?.toggleRowExpansion(root, true);
		}
	}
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
				if (parent && parent.id != null && !knownIds.has(parent.id)) {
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
		if ((match.level ?? 0) < 2) {
			try {
				const children = await service.dealer.dealer.list({ parentId: match.id });
				if (children && children.length > 0) {
					for (const child of children) {
						if (child.id != null && !knownIds.has(child.id)) {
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
	// 先按新加入优先排序再建树，保证同级节点（根/子节点）新加入的展示在最上方
	for (const node of sortNewestFirst(allNodes)) {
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

	// 搜索模式为静态树，父子关系同样写入缓存，统一级联与导出剪枝的数据源
	for (const node of nodeMap.values()) {
		loadedRows.set(node.id, node);
		childrenCache.set(node.id, node.children);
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
		const children = sortNewestFirst(
			(res || []).map((child: any) => ({
				...child,
				// 与根节点判定一致：仅当存在实际子节点时才可展开
				hasChildren: (child.childrenTotal || 0) > 0
			}))
		);
		// 子行关系记入缓存（勾选级联与导出剪枝依赖）
		for (const c of children) {
			loadedRows.set(c.id, c);
		}
		childrenCache.set(row.id, children);
		resolve(children);
		// 父行已勾选 → 新加载的子行自动勾上（子树全选的可视化）
		syncCheckedToChildren(row, children);
	} catch (error) {
		console.error('加载子节点失败:', error);
		resolve([]);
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

	// 是否可查看全部品牌：无品牌限制，或管辖范围覆盖全部启用品牌（精确集合判断）
	const userBrandIds = user.info?.brandIds;
	const canViewAllBrands =
		!userBrandIds ||
		userBrandIds.length === 0 ||
		brandList.value.every(x => userBrandIds.includes(String(x.id)));

	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}

	if (canViewAllBrands && brandOptions.length > 1) {
		brandOptions.unshift({ label: t('全部品牌'), value: '' });
	} else {
		// 普通管理员：隐藏 clear 按钮，锁定品牌筛选不可清空，防止越权查看所有品牌经销商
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

// 补全坐标：为缺失坐标的经销商/门店按「省/市/区 + 详细地址」反查高德坐标（已有坐标不动）
// 后端逐条调用高德并内置限流间隔，记录较多时接口同步执行耗时较长，按钮 loading 防重复提交
const fillingCoordinates = ref(false);

async function onFillCoordinates() {
	const confirmed = await ElMessageBox.confirm(
		'将为缺失坐标的经销商/门店按地址反查高德坐标，已有坐标保持不变。记录较多时耗时较长（约 3 家/秒），确认执行？',
		'补全坐标',
		{ type: 'warning', confirmButtonText: t('开始补全'), cancelButtonText: t('取消') }
	).catch(() => false);
	if (!confirmed) return;

	fillingCoordinates.value = true;
	try {
		const res = await service.dealer.dealer.fillMissingCoordinates();
		const { total, successCount, failCount, failList } = res;

		if (failCount > 0) {
			// 失败明细用列表展示（名称可能含特殊字符，不用 HTML 字符串拼接）
			ElMessageBox.alert(
				h(
					'div',
					null,
					failList.map((f: any) =>
						h('div', { style: 'margin:4px 0' }, `${f.name}：${f.reason}`)
					)
				),
				`补全完成：${total} 家待处理，成功 ${successCount} 家，失败 ${failCount} 家`,
				{ confirmButtonText: t('知道了') }
			);
		} else {
			ElMessage.success(t('补全完成') + `：${total} 家待处理，成功 ${successCount} 家`);
		}

		refresh();
	} catch (err: any) {
		ElMessage.error(err.message || t('补全失败'));
	} finally {
		fillingCoordinates.value = false;
	}
}

// 补全地址：为有坐标但缺地址的经销商/门店按坐标反推高德地址（已有地址不动）
const fillingAddresses = ref(false);

async function onFillAddresses() {
	const confirmed = await ElMessageBox.confirm(
		'将为有坐标但缺地址的经销商/门店按坐标反推高德地址，已有地址保持不变。记录较多时耗时较长（约 3 家/秒），确认执行？',
		'补全地址',
		{ type: 'warning', confirmButtonText: t('开始补全'), cancelButtonText: t('取消') }
	).catch(() => false);
	if (!confirmed) return;

	fillingAddresses.value = true;
	try {
		const res = await service.dealer.dealer.fillMissingAddresses();
		const { total, successCount, failCount, failList } = res;

		if (failCount > 0) {
			// 失败明细用列表展示（名称可能含特殊字符，不用 HTML 字符串拼接）
			ElMessageBox.alert(
				h(
					'div',
					null,
					failList.map((f: any) =>
						h('div', { style: 'margin:4px 0' }, `${f.name}：${f.reason}`)
					)
				),
				`补全完成：${total} 家待处理，成功 ${successCount} 家，失败 ${failCount} 家`,
				{ confirmButtonText: t('知道了') }
			);
		} else {
			ElMessage.success(t('补全完成') + `：${total} 家待处理，成功 ${successCount} 家`);
		}

		refresh();
	} catch (err: any) {
		ElMessage.error(err.message || t('补全失败'));
	} finally {
		fillingAddresses.value = false;
	}
}

// 修复登录名：把历史「品牌前缀+手机号」管理账号恢复为纯手机号（手机号未被占用时）
// 后端口径与创建账号规则一致（buildDealerUsername：手机号优先，占用才加前缀）
const normalizingUsername = ref(false);

async function onNormalizeUsername() {
	normalizingUsername.value = true;
	try {
		// 1. 预览（只读）
		const preview = await service.dealer.dealer.usernameNormalizePreview();

		if (preview.restoreCount === 0) {
			ElMessage.success(t('无需修复：所有管理账号均符合手机号优先规则'));
			return;
		}

		// 2. 确认（明细列表，最多展示 10 条）
		const detailRows = preview.toRestore
			.slice(0, 10)
			.map((u: any) =>
				h('div', { style: 'margin:2px 0' }, `${u.username} → ${u.phone}（${u.name || ''}）`)
			);
		if (preview.restoreCount > 10) {
			detailRows.push(h('div', { style: 'margin:4px 0;color:#909399' }, `……等共 ${preview.restoreCount} 条`));
		}

		const confirmed = await ElMessageBox.confirm(
			h('div', null, [
				h('div', { style: 'margin-bottom:8px' },
					`检测到 ${preview.restoreCount} 个「品牌前缀+手机号」账号可恢复为纯手机号登录名，` +
					`${preview.conflictCount} 个因手机号已被占用将保持不变。改名后用户需用手机号登录（密码不变）。确认执行？`),
				...detailRows
			]),
			t('修复登录名'),
			{ type: 'warning', confirmButtonText: t('确认修复'), cancelButtonText: t('取消') }
		).catch(() => false);
		if (!confirmed) return;

		// 3. 执行（后端事务内复查并逐条改名）
		const res = await service.dealer.dealer.usernameNormalizeExecute();

		// 4. 结果展示（跳过明细用列表，避免特殊字符拼 HTML）
		const skipRows = (res.skipList || []).map((s: any) =>
			h('div', { style: 'margin:2px 0' }, `${s.username}：${s.reason}`)
		);
		if (skipRows.length > 0) {
			ElMessageBox.alert(
				h('div', null, skipRows),
				t('修复完成') + `：改名 ${res.updateCount} 个，跳过 ${res.skipCount} 个`,
				{ confirmButtonText: t('知道了') }
			);
		} else {
			ElMessage.success(t('修复完成') + `：共改名 ${res.updateCount} 个账号`);
		}

		refresh();
	} catch (err: any) {
		ElMessage.error(err.message || t('修复失败'));
	} finally {
		normalizingUsername.value = false;
	}
}

// 门店账号前缀小写化：把历史「大写品牌前缀+手机号」门店管理账号改为小写前缀
// 后端口径与 usernameNormalize 一致：预览 → 确认 → 事务内复查逐条改名
const loweringStorePrefix = ref(false);

async function onStorePrefixLower() {
	loweringStorePrefix.value = true;
	try {
		// 1. 预览（只读）
		const preview = await service.dealer.dealer.usernameStoreLowerPreview();

		if (preview.lowerCount === 0) {
			ElMessage.success(t('无需处理：门店账号无大写品牌前缀'));
			return;
		}

		// 2. 确认（明细列表，最多展示 10 条）
		const detailRows = preview.toLower
			.slice(0, 10)
			.map((u: any) =>
				h('div', { style: 'margin:2px 0' }, `${u.username} → ${u.target}（${u.dealerName || ''}）`)
			);
		if (preview.lowerCount > 10) {
			detailRows.push(h('div', { style: 'margin:4px 0;color:#909399' }, `……等共 ${preview.lowerCount} 条`));
		}

		const confirmed = await ElMessageBox.confirm(
			h('div', null, [
				h('div', { style: 'margin-bottom:8px' },
					`检测到 ${preview.lowerCount} 个「大写品牌前缀」门店账号可改为小写前缀，` +
					`${preview.conflictCount} 个因小写用户名已被占用将保持不变。改名后需用小写前缀用户名登录（密码不变）。确认执行？`),
				...detailRows
			]),
			t('门店前缀小写化'),
			{ type: 'warning', confirmButtonText: t('确认执行'), cancelButtonText: t('取消') }
		).catch(() => false);
		if (!confirmed) return;

		// 3. 执行（后端事务内复查并逐条改名）
		const res = await service.dealer.dealer.usernameStoreLowerExecute();

		// 4. 结果展示（跳过明细用列表，避免特殊字符拼 HTML）
		const skipRows = (res.skipList || []).map((s: any) =>
			h('div', { style: 'margin:2px 0' }, `${s.username}：${s.reason}`)
		);
		if (skipRows.length > 0) {
			ElMessageBox.alert(
				h('div', null, skipRows),
				t('处理完成') + `：改名 ${res.updateCount} 个，跳过 ${res.skipCount} 个`,
				{ confirmButtonText: t('知道了') }
			);
		} else {
			ElMessage.success(t('处理完成') + `：共改名 ${res.updateCount} 个账号`);
		}

		refresh();
	} catch (err: any) {
		ElMessage.error(err.message || t('处理失败'));
	} finally {
		loweringStorePrefix.value = false;
	}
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

// 按行实际位置区分名称样式，不直接依赖 level 颜色映射：
// 数据中可能存在 level 与父级不一致的记录（如 level=0 却挂在父级下），
// 若用 level 取色会导致这些记录被误标为"总部"。
// 规则：经销商体系用主题色（当前为桃红），总部加粗、一级经销商/区域浅一档；
// 门店是末端且数量最多，用中性灰退到背景，不再占主题色。
// 门店走灰色后，前两档靠色相和加粗就够区分，不需要再靠明度硬撑间距。
// 取值全部走变量，跟随主题/暗色切换，不写死色值
function nameStyle(row: any) {
	if (row.level === 0 && !row.parentId) {
		return { color: 'var(--el-color-primary)', fontWeight: 600 };
	}
	if (row.isStore === 1) {
		return { color: 'var(--el-text-color-secondary)' };
	}
	return { color: 'var(--el-color-primary-light-3)' };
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
			// 管理员用户名：指定时直接作为管理账号用户名，空则后端走手机号/品牌前缀规则
			adminUsername: item['管理员用户名']?.trim() || '',
			dealerCode: item['经销商编号']?.trim() || '',
			province: item['经销商地址']?.split(' ')[0] || '',
			city: item['经销商地址']?.split(' ')[1] || '',
			district: item['经销商地址']?.split(' ')[2] || '',
			parentId: 1,
			isCoManaged: item['是否抖音共管店']?.trim() === '是' ? 1 : 0,
			isStrategicStore: item['是否战略店']?.trim() === '是' ? 1 : 0,
			isChainStore: item['是否连锁店']?.trim() === '是' ? 1 : 0,
			chainStoreName: item['连锁店名称']?.trim() || '',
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
			// 管理员用户名：指定时直接作为管理账号用户名，空则后端走手机号/品牌前缀规则
			adminUsername: item['管理员用户名']?.trim() || '',
			brandIds: data.brandId || '',
			isCoManaged: item['是否抖音共管店']?.trim() === '是' ? 1 : 0,
			isStrategicStore: item['是否战略店']?.trim() === '是' ? 1 : 0,
			isChainStore: item['是否连锁店']?.trim() === '是' ? 1 : 0,
			chainStoreName: item['连锁店名称']?.trim() || '',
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
	let allAdd = 0;
	let allUpdate = 0;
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
			allAdd += res.addCount || 0;
			allUpdate += res.updateCount || 0;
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
		importProgress.text = `导入完成：新增 ${allAdd}，覆盖 ${allUpdate}，失败 ${allFail}/${total}`;
		downloadFailReport(allFailList, type);
		// 2 秒后关闭进度弹窗
		setTimeout(() => {
			importProgress.visible = false;
			importProgress.status = '';
		}, 2000);
	} else {
		importProgress.visible = false;
		ElMessage.success(`${type === 'dealer' ? '经销商' : '门店'}导入成功：新增 ${allAdd} 条，覆盖 ${allUpdate} 条`);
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
