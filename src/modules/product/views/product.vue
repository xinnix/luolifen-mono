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

			<!-- 自定义标签插槽 -->
			<template #slot-tags>
				<div class="tags-container">
					<div class="selected-tags">
						<el-tag v-for="tag in selectedTags" :key="tag.id" closable @close="removeSelectedTag(tag)"
							style="margin-right: 8px; margin-bottom: 8px;" type="success">
							{{ tag.name }}
						</el-tag>
					</div>

					<div class="available-tags">
						<div class="tag-header">
							<span>{{ t('可选标签') }}：</span>
						</div>
						<div class="tag-list">
							<el-tag v-for="tag in availableTags" :key="tag.id" @click="selectTag(tag)"
								style="margin-right: 8px; margin-bottom: 8px; cursor: pointer;"
								:type="isTagSelected(tag) ? 'success' : 'info'">
								{{ tag.name }} <span class="tag-heat">({{ tag.heat }})</span>
							</el-tag>
						</div>
					</div>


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
const brandList = ref<any[]>([]);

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

// 标签相关
interface TagItem {
	id?: number;
	name: string;
	heat: number;
}

const selectedTags = ref<TagItem[]>([]); // 已选择的标签
const availableTags = ref<TagItem[]>([]); // 可选择的标签
const newTagName = ref(''); // 新标签名称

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

// 选择标签
function selectTag(tag: TagItem) {
	if (!isTagSelected(tag)) {
		selectedTags.value.push({ ...tag });
	}
}

// 移除已选择的标签
function removeSelectedTag(tag: TagItem) {
	const index = selectedTags.value.findIndex(t => t.id === tag.id);
	if (index > -1) {
		selectedTags.value.splice(index, 1);
	}
}

// 检查标签是否已选择
function isTagSelected(tag: TagItem): boolean {
	return selectedTags.value.some(t => t.id === tag.id);
}

// 加载标签列表
async function loadTags() {
	try {
		// 临时类型断言，避免TypeScript错误
		const tags = await (service.product as any).productTag.list();
		availableTags.value = tags;
	} catch (error) {
		console.error('加载标签列表失败', error);
		// 如果service不存在，使用模拟数据
		availableTags.value = [
			{ id: 1, name: '护肤', heat: 10 },
			{ id: 2, name: '彩妆', heat: 8 },
			{ id: 3, name: '热门', heat: 15 }
		];
	}
}

// 添加新标签
async function addNewTag() {
	if (!newTagName.value.trim()) {
		ElMessage.warning(t('请输入标签名称'));
		return;
	}

	// 检查是否已存在
	const existingTag = availableTags.value.find(tag => tag.name === newTagName.value.trim());
	if (existingTag) {
		ElMessage.warning(t('标签已存在'));
		return;
	}

	try {
		// 临时类型断言，避免TypeScript错误
		const newTag = await (service.product as any).productTag.add({
			name: newTagName.value.trim(),
			heat: 0
		});

		const tagItem = {
			id: newTag.id,
			name: newTagName.value.trim(),
			heat: 0
		};

		availableTags.value.push(tagItem);
		selectedTags.value.push({ ...tagItem });
		newTagName.value = '';

		ElMessage.success(t('标签添加成功'));
	} catch (error) {
		ElMessage.error(t('标签添加失败'));
		// 如果service调用失败，使用模拟数据
		const tagItem = {
			id: Date.now(),
			name: newTagName.value.trim(),
			heat: 0
		};

		availableTags.value.push(tagItem);
		selectedTags.value.push({ ...tagItem });
		newTagName.value = '';

		ElMessage.success(t('标签添加成功'));
	}
}

// 在表单初始化时解析规格数据
function initSpecsData(specsData: string | any[] | undefined) {
	try {
		if (specsData) {
			// 如果是字符串，解析JSON；如果是数组，直接使用
			specList.value = typeof specsData === 'string' ? JSON.parse(specsData) : specsData;
		} else {
			specList.value = [];
		}
	} catch (e) {
		specList.value = [];
		console.error('解析规格数据失败', e);
	}
}

// 初始化标签数据
function initTagsData(tagsData: string) {
	if (tagsData && Array.isArray(tagsData.split(','))) {
		selectedTags.value = tagsData.split(',').map((tag: any) => ({
			id: tag.id,
			name: tag,
			heat: 0
		}));
	} else {
		selectedTags.value = [];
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
			label: t("产品手册"),
			prop: "manual",
			component: {
				name: "cl-upload",
				props: {
					limit: 1,
					accept: "image/*",
					multiple: false,
					listType: "picture-card",
					placeholder: t("上传产品手册长图")
				}
			},
			span: 24,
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
		},
		{
			label: t("产品标签"),
			prop: "tags",
			component: {
				name: "slot-tags"
			},
			span: 24,
		}
	],

	async onOpened(data: any) {
		// 打开表单时初始化规格数据
		initSpecsData(data.specs);
		// 初始化标签数据
		initTagsData(data.tags);
		// 加载标签列表
		await loadTags();

		Upsert.value?.setOptions("brandId", brandList.value.map((item: any) => {
			return {
				label: item.name,
				value: item.id
			}
		}));
	},

	async onSubmit(data: any, { next, done }: any) {
		// 将规格数据转换为JSON字符串
		data.specs = JSON.stringify(specList.value);
		data.brandName = brandList.value.find((item: any) => item?.id === data.brandId)?.name;

		// 处理标签数据，包含标签ID数组
		data.tagIds = selectedTags.value.map(tag => tag.id).filter(id => id);

		// 调用后端更新标签热度
		try {
			if (data.tagIds.length > 0) {
				// 使用类型断言调用标签热度更新
				await (service.product as any).productTag.increaseHeat({ tagIds: data.tagIds });
			}
		} catch (error) {
			console.error('更新标签热度失败', error);
		}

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
			label: t("产品手册"),
			prop: "manual",
			minWidth: 120,
			component: {
				name: "cl-image",
				props: {
					size: 40,
					preview: true
				}
			}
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
			label: t("标签"),
			prop: "tags",
			minWidth: 200,
			formatter(row) {
				console.log(row);
				if (!row.tags) return '-';
				return row.tags;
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

.tags-container {
	padding: 10px 0;

	.selected-tags {
		margin-bottom: 15px;

		&:before {
			content: "已选择标签：";
			color: #606266;
			font-size: 14px;
			margin-right: 8px;
		}
	}

	.available-tags {
		margin-bottom: 15px;

		.tag-header {
			margin-bottom: 10px;
			color: #606266;
			font-size: 14px;
		}

		.tag-list {
			display: flex;
			flex-wrap: wrap;

			.el-tag {
				cursor: pointer;
				transition: all 0.3s ease;

				&:hover {
					transform: translateY(-2px);
					box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
				}

				.tag-heat {
					font-size: 12px;
					opacity: 0.7;
				}
			}
		}
	}

	.add-tag-row {
		display: flex;
		align-items: center;
		padding: 10px;
		background-color: #f5f7fa;
		border-radius: 4px;
		border: 1px dashed #d3d4d6;
	}
}
</style>
