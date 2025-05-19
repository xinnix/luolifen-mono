<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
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

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert">
			<!-- 自定义规格插槽 -->
			<template #slot-specs>
				<div class="specs-container">
					<div class="add-spec-row">
						<el-input v-model="newSpecName" :placeholder="t('输入规格名称')"
							style="width: 200px; margin-right: 10px;" />
						<el-button type="primary" @click="addSpec">{{ t('添加规格') }}</el-button>
					</div>

					<el-card v-for="(spec, index) in specList" :key="index" class="spec-card" shadow="hover">
						<template #header>
							<div class="spec-header">
								<span>{{ spec.name }}</span>
								<el-button type="danger" link @click="removeSpec(index)">{{ t('删除') }}</el-button>
							</div>
						</template>

						<div class="spec-values">
							<el-tag v-for="(value, valueIndex) in spec.values" :key="valueIndex" closable
								@close="removeSpecValue(spec, valueIndex)"
								style="margin-right: 8px; margin-bottom: 8px;">
								{{ value }}
							</el-tag>
						</div>

						<div class="add-value-row">
							<el-input v-model="newSpecValue" :placeholder="t('输入规格值')"
								style="width: 200px; margin-right: 10px;" />
							<el-button @click="addSpecValue(spec)">{{ t('添加值') }}</el-button>
						</div>
					</el-card>
				</div>
			</template>
		</cl-upsert>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "product-product",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { Plugins } from "/#/crud";
const { service } = useCool();
const { t } = useI18n();
const brandList = ref([]);
// 选项
const options = reactive({
	status: [
		{ label: t("下架"), value: 0, type: "danger" },
		{ label: t("上架"), value: 1, type: "success" },
	],
});

// 规格相关
interface SpecItem {
	name: string;
	values: string[];
}

const specList = ref<SpecItem[]>([]); // 存储规格列表
const newSpecName = ref(''); // 新规格名称
const newSpecValue = ref(''); // 新规格值

// 添加规格
function addSpec() {
	if (!newSpecName.value) {
		ElMessage.warning(t('请输入规格名称'));
		return;
	}

	specList.value.push({
		name: newSpecName.value,
		values: []
	});

	newSpecName.value = '';
}

// 添加规格值
function addSpecValue(spec: SpecItem) {
	if (!newSpecValue.value) {
		ElMessage.warning(t('请输入规格值'));
		return;
	}

	spec.values.push(newSpecValue.value);
	newSpecValue.value = '';
}

// 删除规格
function removeSpec(index: number) {
	specList.value.splice(index, 1);
}

// 删除规格值
function removeSpecValue(spec: SpecItem, valueIndex: number) {
	spec.values.splice(valueIndex, 1);
}

// 在表单初始化时解析规格数据
function initSpecsData(specsData: string | undefined) {
	try {
		if (specsData) {
			specList.value = specsData;
		} else {
			specList.value = [];
		}
	} catch (e) {
		specList.value = [];
		console.error('解析规格数据失败', e);
	}
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("名称"),
			prop: "name",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入产品名称")
				}
			},
			span: 12,
			required: true,
		},
		{
			label: t("售价"),
			prop: "price",
			component: {
				name: "el-input-number",
				props: {
					min: 0,
					placeholder: t("请输入产品价格")
				}
			},
			span: 12,
			required: true,
		},
		{
			label: t("产品编码"),
			prop: "productno",
			component: {
				name: "el-input",
				props: {
					placeholder: t("与收包时产品编码对应")
				}
			},
			span: 12,
			required: true,
		},
		// {
		// 	label: t("主图"),
		// 	prop: "mainImage",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			accept: "image/*",
		// 			multiple: false,
		// 			listType: "picture-card"
		// 		}
		// 	},
		// 	span: 24,
		// },

		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("请选择品牌"),
					filterable: true,

				},
				options: [],

			},
			span: 12,
			required: true,
		},
		{
			label: t("状态"),
			prop: "status",
			component: {
				name: "el-radio-group",
				options: options.status
			},
			value: 1,
			required: true,
		},
		{
			label: t("产品规格"),
			prop: "specs",
			component: {
				name: "slot-specs"
			},
			span: 24,
		}
	],

	async onOpened(data) {
		// 打开表单时初始化规格数据
		initSpecsData(data.specs);
		Upsert.value?.setOptions("brandId", brandList.value.map((item: any) => {
			return {
				label: item.name,
				value: item.id
			}
		}));
	},

	onSubmit(data, { next, done }) {
		// 将规格数据转换为JSON字符串
		data.specs = JSON.stringify(specList.value);
		data.brandName = brandList.value.find(item => item?.id === data.brandId)?.name;
		next(data);
	}
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 120 },
		{ label: t("售价"), prop: "price", minWidth: 120 },
		{ label: t("品牌"), prop: "brandName", minWidth: 120 },
		{
			label: t("产品编码"),
			prop: "productno",
			minWidth: 100,

		},
		{
			label: t("规格"),
			prop: "specs",
			minWidth: 200,
			formatter(row) {
				if (!row.specs) return '-';
				try {
					const specs = JSON.parse(row.specs);
					return specs.map((spec) => {
						return `${spec.name}: ${spec.values.join('/')}`;
					}).join('; ');
				} catch (e) {
					return '-';
				}
			}
		},
		{
			label: t("状态"),
			prop: "status",
			minWidth: 120,
			dict: options.status,
		},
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
		{ type: "op", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("请选择品牌"),
					filterable: true,
					onChange(value) {
						console.log(value);
						Crud.value?.refresh({ brandId: value, page: 1 });
					},
				},

			},
			options: []
		},
		{
			label: t("产品名称"),
			prop: "name",
			component: {
				name: "el-input", props: {
					clearable: true, placeholder: t("请输入产品名称"),
					onChange(value) {
						Crud.value?.refresh({ keyWord: value, page: 1 });
					}
				}
			},
		}
	],
	plugins: [
		// Plugins.Search.setAuto({
		// 	customComponent(field) {
		// 		if (field.propertyName == "brandId") {
		// 			return {
		// 				name: "cl-select",
		// 				props: {
		// 					clearable: true,
		// 					placeholder: t("请选择品牌"),
		// 					filterable: true,
		// 					options: [{
		// 						label: t("全部"),
		// 						value: ""
		// 					}, ...brandList.value.map((item: any) => {
		// 						return {
		// 							label: item.name,
		// 							value: item.id
		// 						}
		// 					})]
		// 				}
		// 			}
		// 		}
		// 	}
		// })
	],
	async onLoad(data) {
		brandList.value = await service.brand.brand.list()
		Search.value?.setOptions("brandId", brandList.value.map((item: any) => {
			return {
				label: item.name,
				value: item.id
			}
		}));
	},
	async onSearch(data) {
		Crud.value?.refresh({
			brandId: data.brandId,
			keyWord: data.name,
			page: 1
		});
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.product.product,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
onMounted(async () => {


});
</script>

<style lang="scss" scoped>
.specs-container {
	padding: 10px 0;

	.add-spec-row {
		display: flex;
		align-items: center;
		margin-bottom: 15px;
	}

	.spec-card {
		margin-bottom: 15px;

		.spec-header {
			display: flex;
			justify-content: space-between;
			align-items: center;
		}

		.spec-values {
			margin-bottom: 15px;
		}

		.add-value-row {
			display: flex;
			align-items: center;
		}
	}
}
</style>
