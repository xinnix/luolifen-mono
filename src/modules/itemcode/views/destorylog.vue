<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />
			<el-button type="danger" @click="openDrawer" :icon="Delete">批量销毁</el-button>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #slot-revert="{ scope }">
					<el-button v-if="scope.row.status == 1" type="danger" size="small"
						@click="revertDestory(scope.row.id)">撤销</el-button>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
	</cl-crud>
	<el-drawer v-model="drawerVisible" title="产品码批量销毁" size="50%" :close-on-click-modal="false">
		<!-- 扫码/输入产品码区域 -->
		<div class="scan-input-area">
			<el-input v-model="inputCode" placeholder="请输入或扫码产品码，回车添加" @keyup.enter="handleAddCode" clearable
				style="width: 320px; margin-right: 12px;" />
			<el-button type="primary" @click="handleAddCode">添加</el-button>
			<el-button @click="clearAllCodes" type="info">清空</el-button>
		</div>
		<!-- 销毁原因输入框 -->
		<div class="reason-area" style="margin: 12px 0 0 0;">
			<el-input v-model="destroyReason" type="textarea" :rows="2" maxlength="100" show-word-limit
				placeholder="请填写销毁原因（必填）" />
		</div>
		<!-- 产品码明细表格 -->
		<el-table :data="codeDetails" style="margin-top: 18px;" size="small" max-height="320">
			<el-table-column prop="code" label="产品码" width="80" show-overflow-tooltip>
				<template #default="{ row }">
					<span>{{ row.code || '-' }}</span>
				</template>
			</el-table-column>
			<el-table-column prop="productName" label="产品名" min-width="160" show-overflow-tooltip>
				<template #default="{ row }">
					<span>{{ row.productName || '-' }}</span>
				</template>
			</el-table-column>
			<el-table-column prop="catNumber" label="货号" width="80" show-overflow-tooltip>
				<template #default="{ row }">
					<span>{{ row.catNumber || '-' }}</span>
				</template>
			</el-table-column>
			<el-table-column prop="status" label="状态" width="80">
				<template #default="{ row }">
					<el-tag v-if="row.status === 1" type="success" size="small">正常</el-tag>
					<el-tag v-else type="danger" size="small">异常</el-tag>
				</template>
			</el-table-column>
			<el-table-column label="操作" width="100">
				<template #default="{ $index }">
					<el-button type="danger" size="small" :icon="Delete" @click="removeCode($index)">删除</el-button>
				</template>
			</el-table-column>
		</el-table>
		<!-- 产品统计区 -->
		<div class="stat-area" v-if="productStatsTable.length" style="margin: 18px 0 0 0;">
			<el-table :data="productStatsTable" size="small" style="width: 100%; font-size: 14px;" :height="240">
				<el-table-column prop="catNumber" label="货号" width="90" show-overflow-tooltip>
					<template #default="{ row }">
						<span>{{ row.catNumber || '-' }}</span>
					</template>
				</el-table-column>
				<el-table-column prop="productName" label="产品名" min-width="140" show-overflow-tooltip>
					<template #default="{ row }">
						<span>{{ row.productName || '-' }}</span>
					</template>
				</el-table-column>

				<el-table-column prop="totalProductCount" label="总数量" width="90" align="center">
					<template #default="{ row }">
						{{ row.totalProductCount ?? '-' }}
					</template>
				</el-table-column>
			</el-table>
		</div>
		<!-- 操作按钮 -->
		<div style="margin-top: 24px; text-align: right;">
			<el-button @click="drawerVisible = false">关闭</el-button>
			<el-button type="danger" :disabled="!codeDetails.length || loading" @click="confirmBatchDestory"
				:loading="loading">销毁</el-button>
		</div>
	</el-drawer>
</template>

<script lang="ts" setup>
defineOptions({
	name: "itemcode-destorylog",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Delete } from '@element-plus/icons-vue';


const { service } = useCool();
const { t } = useI18n();

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择销毁人"),
			prop: "destoryUserId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("销毁人名称"),
			prop: "destoryUserName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("销毁时间"),
			prop: "destoryTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
			required: true,
		},
		{
			label: t("销毁原因"),
			prop: "destoryReason",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("包含的码值"),
			prop: "destoryCodes",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("销毁状态"),
			prop: "status",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("ID"), prop: "id", minWidth: 120 },
		{ label: t("销毁人"), prop: "destoryUserName", minWidth: 120 },
		{
			label: t("销毁时间"),
			prop: "destoryTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ label: t("销毁原因"), prop: "destoryReason", minWidth: 120 },
		{ label: t("包含的码值"), prop: "destoryCodes", minWidth: 120 },
		{
			label: t("销毁状态"), prop: "status", minWidth: 120, dict: [
				{ label: t("未销毁"), value: 0, type: "success" },
				{ label: t("已销毁"), value: 1, type: "danger" },
				{ label: t("已撤销"), value: 2, type: "warning" },
			]
		},

		{ label: t("撤销人"), prop: "revertUserName", minWidth: 120, formatter: (row: any) => row.revertUserName || '-' },
		{ label: t("撤销时间"), prop: "revertTime", minWidth: 120, formatter: (row: any) => row.revertTime || '-' },
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
			component: { name: "cl-date-text" },
		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ type: "op", buttons: ["slot-revert"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.destorylog,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
// 控制抽屉显示
const drawerVisible = ref(false);
const inputCode = ref('');
const codeList = ref<string[]>([]); // 已添加的产品码
const codeDetails = ref<any[]>([]); // 产品码详情
const loading = ref(false);
const destroyReason = ref('');

// 打开销毁面板
function openDrawer() {
	drawerVisible.value = true;
}

// 添加产品码
async function handleAddCode() {
	const code = inputCode.value.trim();
	if (!code) return;
	if (codeList.value.includes(code)) {
		ElMessage.warning('该产品码已添加');
		inputCode.value = '';
		return;
	}
	loading.value = true;
	try {
		// 获取产品码详情
		const info = await service.itemcode.code.getInfoByCode({ code });
		if (!info) throw new Error('未查到产品码信息');
		codeList.value.push(code);
		codeDetails.value.push({
			code,
			productName: info.productName,
			catNumber: info.catNumber,
			productId: info.productId,
			status: info.status,
		});
		inputCode.value = '';
	} catch (e: any) {
		ElMessage.error(e.message || '获取产品码信息失败');
	} finally {
		loading.value = false;
	}
}

// 移除单个产品码
function removeCode(index: number) {
	codeList.value.splice(index, 1);
	codeDetails.value.splice(index, 1);
}

// 清空所有产品码
function clearAllCodes() {
	ElMessageBox.confirm('确定要清空所有待销毁的产品码吗？', '提示', { type: 'warning' })
		.then(() => {
			codeList.value = [];
			codeDetails.value = [];
		});
}

// 产品统计（按产品分组统计数量）
const productStats = computed(() => {
	const map: Record<string, any> = {};
	codeDetails.value.forEach(item => {
		if (!map[item.productId]) {
			map[item.productId] = {
				productId: item.productId,
				productName: item.productName,
				catNumber: item.catNumber,
				count: 0,
			};
		}
		map[item.productId].count++;
	});
	return Object.values(map);
});

// 产品统计表格数据，统计每个产品的整箱数、散件数、总数量
const productStatsTable = computed(() => {
	// 以 productId 为 key 统计
	const map: Record<string, any> = {};
	codeDetails.value.forEach(item => {
		const key = item.productId || item.catNumber || item.productName;
		if (!map[key]) {
			map[key] = {
				productId: item.productId,
				catNumber: item.catNumber,
				productName: item.productName,
				packedBoxCount: 0,
				unpackedProductCount: 0,
				totalProductCount: 0,
			};
		}
		// 假设 item.type === 'box' 为整箱，其余为散件
		if (item.type === 'box') {
			map[key].packedBoxCount += 1;
			map[key].totalProductCount += item.productQuantity || 1;
		} else {
			map[key].unpackedProductCount += 1;
			map[key].totalProductCount += 1;
		}
	});
	return Object.values(map);
});

// 批量销毁
async function handleBatchDestory() {
	if (!codeList.value.length) return;
	if (!destroyReason.value.trim()) {
		ElMessage.warning('请填写销毁原因');
		return;
	}
	loading.value = true;
	try {
		// 批量销毁，调用 delete 方法，传递 codes 数组和原因
		await service.itemcode.destorylog.batchDestory({ codes: codeList.value, reason: destroyReason.value.trim() });
		ElMessage.success('批量销毁成功');
		codeList.value = [];
		codeDetails.value = [];
		destroyReason.value = '';
		drawerVisible.value = false;
		// TODO: 可触发页面刷新/记录列表刷新
	} catch (e: any) {
		ElMessage.error(e.message || '销毁失败');
	} finally {
		loading.value = false;
	}
}

// 批量销毁前确认
function confirmBatchDestory() {
	ElMessageBox.confirm('确定要销毁这些产品码吗？销毁后不可恢复！', '提示', {
		type: 'warning',
		confirmButtonText: '确认销毁',
		cancelButtonText: '取消',
	}).then(() => {
		handleBatchDestory();
	});
}

// 撤销销毁
async function revertDestory(destoryLogId: number) {
	// 增加确认框
	ElMessageBox.confirm('确定要撤销吗？撤销后产品码将恢复为正常状态', '提示', {
		type: 'warning',
		confirmButtonText: '确认撤销',
		cancelButtonText: '取消',
	}).then(async () => {
		await service.itemcode.destorylog.revertDestory({ destoryLogId });
		ElMessage.success('撤销销毁成功');
		refresh();
	});
}
</script>
<style scoped>
.destory-page {
	padding: 24px;
}

.scan-input-area {
	display: flex;
	align-items: center;
	margin-bottom: 12px;
}
</style>