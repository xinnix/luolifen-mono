<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 导入按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />

			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #column-dealerId="{ scope }">
					<el-tag :type="scope.row.dealerId ? 'success' : 'warning'" size="small">
						{{ scope.row.dealerId ? '已同步' : '未同步' }}
					</el-tag>
				</template>
				<template #column-storeTitle="{ scope }">
					<el-tag v-if="scope.row.storeTitle" type="success" size="small">
						{{ scope.row.storeTitle }}
					</el-tag>
					<el-tag v-else type="info" size="small">待指认</el-tag>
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

		<!-- 门店归属变更历史 -->
		<el-dialog v-model="storeHistoryDlg.visible" :title="`门店归属历史（${storeHistoryDlg.expertName}）`" width="780px">
			<el-table :data="storeHistoryDlg.list" v-loading="storeHistoryDlg.loading" size="small" max-height="420">
				<el-table-column label="时间" prop="createdAt" min-width="160" />
				<el-table-column label="动作" prop="action" min-width="110">
					<template #default="{ row }">{{ storeHistoryActionText(row.action) }}</template>
				</el-table-column>
				<el-table-column label="变更前门店" min-width="150">
					<template #default="{ row }">{{ row.fromStoreName || (row.fromStoreId ? `#${row.fromStoreId}` : '-') }}</template>
				</el-table-column>
				<el-table-column label="变更后门店" min-width="150">
					<template #default="{ row }">{{ row.toStoreName || (row.toStoreId ? `#${row.toStoreId}` : '-') }}</template>
				</el-table-column>
				<el-table-column label="操作人" min-width="110">
					<template #default="{ row }">{{ row.operatorName || row.operatorId || '-' }}</template>
				</el-table-column>
			</el-table>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "user-old-saler",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage } from 'element-plus';
import { reactive, ref } from 'vue';
import { useUserStore } from "../../base/store/user";
import StoreSelect from "../components/store-select.vue";

const { service } = useCool();
const { t } = useI18n();

// 导入相关
const importRef = ref();
const user = useUserStore();

// 同步经销商ID相关
const syncLoading = ref(false);

// 门店归属变更历史
const storeHistoryDlg = reactive({
	visible: false,
	loading: false,
	expertName: '',
	list: [] as any[],
});

function storeHistoryActionText(action: string) {
	const map: Record<string, string> = {
		INIT: '建档',
		OFFBOARD_MIGRATE: '离职态迁移',
		REHIRE: '再入职',
	};
	return map[action] || action || '-';
}

async function openStoreHistory(row: any) {
	storeHistoryDlg.visible = true;
	storeHistoryDlg.expertName = row?.name || '';
	storeHistoryDlg.list = [];
	storeHistoryDlg.loading = true;
	try {
		storeHistoryDlg.list =
			(await (service.user.expert as any).storeHistory({ expertId: row?.id })) || [];
	} catch (err: any) {
		ElMessage.error(err?.message || '获取门店历史失败');
	} finally {
		storeHistoryDlg.loading = false;
	}
}

// cl-upsert
// cl-upsert
const Upsert = useUpsert({
	items: [

		{
			label: t("姓名"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美容师姓名" } },
			span: 12,
			required: true,
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			// 门店归属确认:按门店查美容师的权威口径(design §6);
			// 回填 SQL 同名多匹配不中的行在此人工指认
			label: t("归属门店"),
			prop: "storeId",
			component: { vm: StoreSelect },
			span: 24,
		}
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("编号"), prop: "salerCode", minWidth: 120 },
		{ label: t("姓名"), prop: "name", minWidth: 120 },
		{ label: t("手机号"), prop: "phone", minWidth: 120 },
		{ label: t("地区"), prop: "area", minWidth: 120 },
		{ label: t("详细地址"), prop: "address", minWidth: 120 },
		{ label: t("所属门店"), prop: "storeName", minWidth: 120 },
		{ label: t("归属门店"), prop: "storeTitle", minWidth: 130 },
		{
			label: t("同步状态"),
			prop: "dealerId",
			minWidth: 100
		},
		{ label: t("帐号状态"), prop: "status", minWidth: 120, component: { name: "cl-switch" } },
		{ label: t("创建方式"), prop: "createType", minWidth: 120 },
		{ label: t("创建人"), prop: "createBy", minWidth: 120 },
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
		{
			type: "op",
			align: "left",
			headerAlign: "left",
			buttons: [
				{ label: "门店历史", onClick: ({ scope }: any) => openStoreHistory(scope.row) },
				"delete",
			],
		},
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("姓名"),
			prop: "name",
			component: {
				name: "el-input", props: {
					clearable: true, placeholder: "请输入姓名", onChange(value) {
						if (!value)
							Crud.value?.refresh({ name: null });
					}
				}
			}
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: {
				name: "el-input", props: {
					clearable: true, placeholder: "请输入手机号", onChange(value) {
						if (!value)
							Crud.value?.refresh({ phone: null });
					},
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.expert,
	},
	(app) => {
		app.refresh({
			dealerId: user.info?.dealerId,
		});
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

</script>
