<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />
			<!-- 导入按钮 -->
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<el-alert
				type="info"
				:closable="false"
				style="margin-bottom: 8px"
				title="美导导入后默认归属总部，可在列表操作「改归属」调整为经销商或总部；「下辖门店」用于配置美导负责巡店的门店。"
			/>
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #column-dealerId="{ scope }">
					<el-tag :type="scope.row.dealerId ? 'success' : 'warning'" size="small">
						{{ scope.row.dealerId ? '已同步' : '未同步' }}
					</el-tag>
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

		<!-- 改归属 -->
		<el-dialog
			v-model="dealerDialogVisible"
			:title="`改归属（${dealerRow?.name || ''}）`"
			width="460px"
		>
			<el-form label-width="80px">
				<el-form-item label="当前归属">
					<span>{{ dealerRow?.dealerName || '未设置' }}</span>
				</el-form-item>
				<el-form-item label="调整为">
					<el-select
						v-model="selectedDealerId"
						filterable
						placeholder="请选择总部或经销商"
						style="width: 100%"
						:loading="dealerOptionsLoading"
					>
						<el-option
							v-for="item in dealerOptions"
							:key="item.id"
							:label="item.isHq ? `${item.name}（总部）` : item.name"
							:value="item.id"
						/>
					</el-select>
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="dealerDialogVisible = false">取消</el-button>
				<el-button type="primary" :loading="dealerSaving" @click="submitDealer">
					确定
				</el-button>
			</template>
		</el-dialog>

		<!-- 下辖门店 -->
		<el-dialog
			v-model="storesDialogVisible"
			:title="`下辖门店（${storesRow?.name || ''}）`"
			width="640px"
		>
			<div class="stores-block">
				<div class="stores-label">已绑定门店（{{ selectedStores.length }}）</div>
				<div class="stores-tags">
					<el-tag
						v-for="item in selectedStores"
						:key="item.id"
						closable
						style="margin: 0 6px 6px 0"
						@close="removeStore(item.id)"
					>
						{{ item.name }}
						<span v-if="item.dealerName">（{{ item.dealerName }}）</span>
					</el-tag>
					<span v-if="selectedStores.length === 0" class="stores-empty">
						暂未绑定门店
					</span>
				</div>
			</div>
			<el-select
				:model-value="[]"
				multiple
				filterable
				remote
				reserve-keyword
				:remote-method="searchStores"
				:loading="storeSearchLoading"
				placeholder="输入门店名称搜索添加"
				style="width: 100%"
				@change="onPickStores"
			>
				<el-option
					v-for="item in storeOptions"
					:key="item.id"
					:label="item.dealerName ? `${item.name}（${item.dealerName}）` : item.name"
					:value="item.id"
				/>
			</el-select>
			<template #footer>
				<el-button @click="storesDialogVisible = false">取消</el-button>
				<el-button type="primary" :loading="storesSaving" @click="submitStores">
					保存
				</el-button>
			</template>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "user-guide",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage } from 'element-plus';
import { ref } from 'vue';
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore()
// 导入相关
const importRef = ref();

// 同步经销商ID相关
const syncLoading = ref(false);

// cl-upsert
const Upsert = useUpsert({
	items: [

		{
			label: t("美导姓名"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美导姓名" } },
			span: 12,
			required: true,
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		}
	],
});

// ===== 改归属 =====
const dealerDialogVisible = ref(false);
const dealerRow = ref<any>(null);
const dealerOptions = ref<any[]>([]);
const dealerOptionsLoading = ref(false);
const selectedDealerId = ref<number | undefined>(undefined);
const dealerSaving = ref(false);

async function openDealerDialog(row: any) {
	dealerRow.value = row;
	selectedDealerId.value = row?.dealerId ? Number(row.dealerId) : undefined;
	dealerOptions.value = [];
	dealerDialogVisible.value = true;
	dealerOptionsLoading.value = true;
	try {
		const res: any = await service.request({
			url: "/admin/user/guide/dealerOptions",
			method: "GET",
		});
		dealerOptions.value = res || [];
	} catch (error: any) {
		ElMessage.error(error?.message || "加载归属选项失败");
	} finally {
		dealerOptionsLoading.value = false;
	}
}

async function submitDealer() {
	if (!selectedDealerId.value) {
		ElMessage.warning("请选择归属总部或经销商");
		return;
	}
	dealerSaving.value = true;
	try {
		await service.request({
			url: "/admin/user/guide/bindDealer",
			method: "POST",
			data: {
				id: dealerRow.value?.id,
				dealerId: selectedDealerId.value,
			},
		});
		ElMessage.success("归属已更新");
		dealerDialogVisible.value = false;
		Crud.value?.refresh();
	} catch (error: any) {
		ElMessage.error(error?.message || "调整归属失败");
	} finally {
		dealerSaving.value = false;
	}
}

// ===== 下辖门店 =====
const storesDialogVisible = ref(false);
const storesRow = ref<any>(null);
const selectedStores = ref<any[]>([]);
const storeOptions = ref<any[]>([]);
const storeSearchLoading = ref(false);
const storesSaving = ref(false);

async function openStoresDialog(row: any) {
	storesRow.value = row;
	selectedStores.value = [];
	storeOptions.value = [];
	storesDialogVisible.value = true;
	try {
		const res: any = await service.request({
			url: "/admin/user/guide/stores",
			method: "GET",
			params: { guideId: row.id },
		});
		selectedStores.value = res || [];
	} catch (error: any) {
		ElMessage.error(error?.message || "加载下辖门店失败");
	}
}

async function searchStores(keyword: string) {
	if (!keyword) {
		storeOptions.value = [];
		return;
	}
	storeSearchLoading.value = true;
	try {
		const res: any = await service.request({
			url: "/admin/user/guide/storeOptions",
			method: "GET",
			params: { keyword, limit: 50 },
		});
		storeOptions.value = res || [];
	} catch (error: any) {
		console.error("搜索门店失败:", error);
		storeOptions.value = [];
	} finally {
		storeSearchLoading.value = false;
	}
}

function onPickStores(ids: any) {
	const picks = Array.isArray(ids) ? ids : [ids];
	for (const id of picks) {
		const numId = Number(id);
		if (selectedStores.value.some(item => Number(item.id) === numId)) {
			continue;
		}
		const option = storeOptions.value.find(
			item => Number(item.id) === numId
		);
		if (option) {
			selectedStores.value.push({ ...option });
		}
	}
}

function removeStore(id: any) {
	const numId = Number(id);
	selectedStores.value = selectedStores.value.filter(
		item => Number(item.id) !== numId
	);
}

async function submitStores() {
	storesSaving.value = true;
	try {
		const res: any = await service.request({
			url: "/admin/user/guide/saveStores",
			method: "POST",
			data: {
				guideId: storesRow.value?.id,
				storeIds: selectedStores.value.map(item => Number(item.id)),
			},
		});
		if (Array.isArray(res)) {
			selectedStores.value = res;
		}
		ElMessage.success("下辖门店已保存");
		storesDialogVisible.value = false;
		Crud.value?.refresh();
	} catch (error: any) {
		ElMessage.error(error?.message || "保存下辖门店失败");
	} finally {
		storesSaving.value = false;
	}
}

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("业务员编号"), prop: "guideCode", minWidth: 120 },
		{ label: t("业务员姓名"), prop: "name", minWidth: 120 },
		{ label: t("手机号"), prop: "phone", minWidth: 120 },
		{ label: t("所属经销商"), prop: "dealerName", minWidth: 120 },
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
				{
					label: "改归属",
					onClick: ({ scope }: any) => openDealerDialog(scope.row),
				},
				{
					label: "下辖门店",
					onClick: ({ scope }: any) => openStoresDialog(scope.row),
				},
				"edit",
				"delete",
			],
		},
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.user.guide,
	},
	(app) => {
		app.refresh({
			dealerId: user.info?.dealerId
		});
	},
);



</script>

<style lang="scss" scoped>
.stores-block {
	margin-bottom: 12px;

	.stores-label {
		font-size: 13px;
		color: var(--el-text-color-secondary);
		margin-bottom: 8px;
	}

	.stores-tags {
		min-height: 32px;
	}

	.stores-empty {
		font-size: 13px;
		color: var(--el-text-color-placeholder);
	}
}
</style>
