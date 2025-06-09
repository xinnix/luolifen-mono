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
			<cl-table ref="Table">
				<!-- 自定义下载列 -->
				<template #column-excelPath="{ scope }">
					<a v-if="scope.row.status === 1 && scope.row.excelPath" :href="scope.row.excelPath" target="_blank"
						download style="color: #409EFF; text-decoration: none;">
						📦 下载码包
					</a>
					<span v-else-if="scope.row.status === 0" style="color: #E6A23C;">生成中...</span>
					<span v-else-if="scope.row.status === 2" style="color: #F56C6C;">生成失败</span>
					<span v-else style="color: #909399;">暂无文件</span>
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
</template>

<script lang="ts" setup>
defineOptions({
	name: "item-code-batch",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage, ElLoading, ElMessageBox } from "element-plus";
import { ref } from "vue";

const { service } = useCool();
const { t } = useI18n();

// 添加进度状态变量
const generating = ref(false);
const generateProgress = ref(0);

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("关联品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("请选择品牌"),
					filterable: true,
					remote: true,
					remoteMethod: (keyword: string) => {
						// 远程搜索方法
						service.brand.brand.page({
							page: 1,
							size: 10,
							...(keyword ? { name: keyword } : {})
						}).then((res: any) => {
							// 设置选项
							if (res?.list) {
								Upsert.value?.setOptions("brandId", res.list.map((item: any) => ({
									label: item.name,
									value: item.id
								})));
							}
						});
					}
				},
				options: []
			},
			required: true,
			rules: [{ required: true, message: t("请选择关联品牌"), trigger: "change" }]
		},
		{
			label: t("码类型"),
			prop: "type",
			component: {
				name: "el-radio-group",
				props: {
					onChange(val: string) {
						// 根据选择的类型更新示意文本
						let description = "";
						if (val === 'product') {
							description = "产品码示例：A2410000000019 (品牌1位+年周4位+序列号6位+校验码1位)";
						} else if (val === 'kit') {
							description = "套盒码示例：1K-XXXX系列编码";
						} else if (val === 'box') {
							description = "箱码示例：X241210AC0125 (X+年月日6位+字母2位+序列号4位)";
						}

						// 更新示意文本字段
						Upsert.value?.setForm("typeDescription", description);
					}
				},
				options: [
					{ label: t("产品码"), value: 'product' },
					{ label: t("套盒码"), value: 'kit' },
					// { label: t("箱码"), value: 'box' },
				]
			},
			value: 'product', // 默认选择产品码
			required: true,
		},
		{
			label: t("生码数量"),
			prop: "generateQuantity",
			component: {
				name: "el-input-number",
				props: {
					min: 1,
					max: 10000,
					step: 100,
					stepStrictly: false,
					placeholder: t("请输入生码数量(1-10000)"),
				}
			},
			value: 100, // 设置默认值
			required: true,
		},
		{
			label: t("示意文本"),
			prop: "typeDescription",
			component: {
				name: "el-input",
				props: {
					type: "textarea",
					rows: 3,
					readonly: true,
					placeholder: ""
				}
			},
			hidden({ scope }) {
				return false;
			},
			value: "产品码示例：A2410000000019 (品牌1位+年周4位+序列号8位+校验码1位)", // 默认值
			hook: {
				bind(value, { form }) {
					// 根据码类型显示不同的示意文本
					if (form.type === 0) {
						return "产品码示例：A2410000000019 (品牌1位+年周4位+序列号8位+校验码1位)";
					} else if (form.type === 1) {
						return "二级包装码示例：1K-XXXX系列编码";
					} else if (form.type === 2) {
						return "三级包装码示例：3K-XXXX系列编码";
					}
					return "";
				}
			}
		},
		// 添加进度条组件（仅在生成过程中显示）
		{
			label: t("生成进度"),
			prop: "progress",
			component: {
				name: "el-progress",
				props: {
					percentage: generateProgress,
					striped: true,
					stripedFlow: true,
					textInside: true
				}
			},
			hidden() {
				return !generating.value;
			}
		}
	],
	onOpen() {
		// 重置进度状态
		generating.value = false;
		generateProgress.value = 0;
	},
	onSubmit(data, { done, next }) {
		console.log(data);
		// 拦截默认表单提交
		return new Promise((resolve, reject) => {
			if (data.generateQuantity > 10000) {
				ElMessage.warning("生码数量不能超过10000");
				reject("生码数量不能超过10000");
				return;
			}

			// 弹出确认框
			ElMessageBox.confirm(
				`确定要生成${data.generateQuantity}个码吗？生成后批次数据不可更改。`,
				'确认生成',
				{
					confirmButtonText: '确认生成',
					cancelButtonText: '取消',
					type: 'warning',
				}
			)
				.then(() => {
					// 调用服务创建批次
					service.itemcode.batch.add(data).then(res => {
						ElMessage.success("批次创建成功，系统将在后台生成码包");
						// 关闭表单并刷新列表
						resolve(res);
						Upsert.value?.close();
						refresh();
					}).catch(err => {
						reject(err);
					});
				})
				.catch(() => {
					// 用户取消操作
					reject("用户取消操作");
				});
		});
	}
});

// cl-table
const Table = useTable({
	contextMenu: [],
	columns: [
		{ type: "selection" },
		{ label: t("操作人"), prop: "operatorName", minWidth: 120 },
		{ label: t("品牌"), prop: "brandName", minWidth: 120 },
		{
			label: t("码类型"),
			prop: "type",
			minWidth: 120,
			dict: [{ label: t("产品码"), value: "product" }, { label: t("套盒"), value: "kit" }, { label: t("箱码"), value: "box" }]
		},
		{ label: t("生成数量"), prop: "generateQuantity", minWidth: 120 },
		{ label: t("未使用数"), prop: "unusedCount", minWidth: 120 },
		{ label: t("已使用数"), prop: "usedCount", minWidth: 120 },
		{
			label: t("状态"),
			prop: "status",
			minWidth: 100,
			dict: [
				{ label: t("生成中"), value: 0, type: "warning" },
				{ label: t("已完成"), value: 1, type: "success" },
				{ label: t("生成失败"), value: 2, type: "danger" }
			]
		},
		{
			label: t("使用率"),
			prop: "useRate",
			minWidth: 120,
			formatter(row) {
				if (row.generateQuantity > 0) {
					const rate = (row.usedCount / row.generateQuantity * 100).toFixed(2);
					return `${rate}%`;
				}
				return "0%";
			}
		},
		{
			label: t("生成时间"),
			prop: "generateTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			label: t("下载码包"),
			prop: "excelPath",
			minWidth: 120
		},
		{
			type: "op",
			width: 220,
			buttons({ scope }) {
				return [
					{
						label: t("复制密码"),
						type: "primary",
						props: {
							disabled: scope.row.status !== 1,
						},
						onClick({ scope }) {
							navigator.clipboard.writeText(scope.row.password);
							ElMessage.success(t("复制密码成功"));
						}
					}
				]
			},
		}
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.batch,
		permission: {
			update: false, // 禁用更新权限
		}
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
