<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<cl-flex1 />
			<!-- 高级搜索按钮 -->
			<cl-adv-btn />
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

		<!-- 库存调整 -->
		<cl-dialog v-model="adjustVisible" title="库存调整" width="500px">
			<el-form ref="adjustForm" :model="adjustData" label-width="100px">
				<el-form-item label="当前库存">
					<span>{{ adjustData.currentStockQuantity }}</span>
				</el-form-item>
				<el-form-item label="调整数量" prop="adjustQuantity" :rules="[{ required: true, message: '请输入调整数量' }]">
					<el-input-number v-model="adjustData.adjustQuantity" :min="-adjustData.currentStockQuantity"
						controls-position="right" placeholder="正数为入库，负数为出库" />
				</el-form-item>
				<el-form-item label="调整原因" prop="reason" :rules="[{ required: true, message: '请输入调整原因' }]">
					<el-input v-model="adjustData.reason" type="textarea" :rows="3" placeholder="请输入库存调整原因，便于后期追溯" />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="adjustVisible = false">取消</el-button>
				<el-button type="primary" @click="onAdjustSubmit">确认</el-button>
			</template>
		</cl-dialog>

		<!-- 调整记录 -->
		<cl-dialog v-model="logVisible" :title="'库存调整记录 - ' + logData.productName" width="800px">
			<el-table :data="logData.records" border>
				<el-table-column label="调整前数量" prop="beforeQuantity" align="center" />
				<el-table-column label="调整数量" prop="adjustQuantity" align="center">
					<template #default="{ row }">
						<span :style="{ color: row.adjustQuantity > 0 ? '#67C23A' : '#F56C6C' }">
							{{ row.adjustQuantity > 0 ? '+' : '' }}{{ row.adjustQuantity }}
						</span>
					</template>
				</el-table-column>
				<el-table-column label="调整后数量" prop="afterQuantity" align="center" />
				<el-table-column label="调整原因" prop="reason" min-width="200" show-overflow-tooltip />
				<el-table-column label="操作人" prop="operatorName" align="center" />
				<el-table-column label="调整时间" prop="createTime" align="center" width="160">
					<template #default="{ row }">
						<cl-date-text :value="row.createTime" />
					</template>
				</el-table-column>
			</el-table>
			<template #footer>
				<el-button @click="logVisible = false">关闭</el-button>
			</template>
		</cl-dialog>

		<!-- 高级搜索 -->
		<cl-adv-search ref="AdvSearch" />
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "inventory-stock",
});

import { useCrud, useTable, useAdvSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { computed, ref, reactive } from "vue";
import { ElMessage } from "element-plus";

const { service } = useCool();
const { t } = useI18n();

// 库存调整数据
const adjustVisible = ref(false);
const adjustData = reactive({
	id: null,
	currentStockQuantity: 0,
	adjustQuantity: 0,
	reason: ""
});

// 调整记录数据
const logVisible = ref(false);
const logData = reactive({
	productName: "",
	records: []
});

// cl-table
const Table = useTable({
	// 默认按照库存预警状态排序

	columns: [
		{
			label: t("经销商"),
			prop: "dealerName",
			minWidth: 120,
			sortable: "custom"
		},
		{
			label: t("产品名称"),
			prop: "productName",
			minWidth: 140,
			sortable: "custom"
		},
		{
			label: t("产品编号"),
			prop: "productNo",
			minWidth: 120
		},
		{
			label: t("仓库"),
			prop: "warehouseName",
			minWidth: 120
		},
		{
			label: t("库存状态"),
			prop: "warningStatus",
			minWidth: 100,
			sortable: "custom",
			formatter(row, column, cellValue) {
				const status = computed(() => {
					return row.currentStockQuantity <= row.minimumStockWarningValue;
				});
				return status.value ? "库存不足" : "库存正常";
			},
			component: {
				name: "cl-tag",
				// props: ({ row }) => {
				// 	return {
				// 		type: row.currentStockQuantity <= row.minimumStockWarningValue ? "danger" : "success",
				// 		effect: "plain"
				// 	};
				// }
			}
		},
		{
			label: t("当前库存量"),
			prop: "currentStockQuantity",
			minWidth: 100,
			sortable: "custom",
			align: "right",
			// component: {
			// 	name: "cl-tag",
			// 	props: ({ scope }) => {
			// 		return {
			// 			type: scope.row.currentStockQuantity <= scope.row.minimumStockWarningValue ? "danger" : "",
			// 			effect: "plain"
			// 		};
			// 	}
			// }
		},
		{
			label: t("最低库存预警值"),
			prop: "minimumStockWarningValue",
			minWidth: 120,
			align: "right"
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
			buttons: [
				{
					label: "调整库存",
					onClick: ({ scope }) => {
						openAdjust(scope.row);
					}
				},
				{
					label: "调整记录",
					onClick: ({ scope }) => {
						openLog(scope.row);
					}
				}
			]
		},
	],
});

// 高级搜索
const AdvSearch = useAdvSearch({
	items: [
		{
			label: t("经销商"),
			prop: "dealerName",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "请输入经销商名称"
				}
			}
		},
		{
			label: t("产品"),
			prop: "productName",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "请输入产品名称"
				}
			}
		},
		{
			label: t("仓库"),
			prop: "warehouseName",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "请输入仓库名称"
				}
			}
		},
		{
			label: t("库存状态"),
			prop: "warningStatus",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					options: [
						{ label: "库存不足", value: 1 },
						{ label: "库存正常", value: 0 }
					]
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.stock,
	},
	(app) => {
		app.refresh();
	},
);

// 打开库存调整
function openAdjust(row) {
	adjustData.id = row.id;
	adjustData.currentStockQuantity = row.currentStockQuantity;
	adjustData.adjustQuantity = 0;
	adjustData.reason = "";
	adjustVisible.value = true;
}

// 提交库存调整
async function onAdjustSubmit() {
	try {
		await service.inventory.stock.adjust({
			id: adjustData.id,
			adjustQuantity: adjustData.adjustQuantity,
			reason: adjustData.reason
		});

		ElMessage.success("库存调整成功");
		adjustVisible.value = false;
		refresh();
	} catch (err: any) {
		ElMessage.error(err.message || "调整失败");
	}
}

// 打开调整记录
async function openLog(row) {
	try {
		logData.productName = row.productName;
		logData.records = await service.inventory.stock.logs({ stockId: row.id });
		logVisible.value = true;
	} catch (err: any) {
		ElMessage.error(err.message || "获取记录失败");
	}
}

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
