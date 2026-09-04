<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />
			<cl-export-btn :columns="Table?.columns" :data="onExportData" />
			<!-- 导入按钮：受 product:product:import 权限控制（cl-import-btn 根节点为 fragment，v-permission 指令不生效，用 EPS 的 _permission + v-if 等价实现） -->
			<cl-import-btn v-if="service.product.product._permission.import" :on-submit="onSubmit" :on-config="onConfig" />
			<!-- 下载导入模板按钮：与导入共用 product:product:import 权限点（模板为纯前端生成，无独立接口） -->
			<el-button v-permission="service.product.product.permission.import" type="info" @click="downloadTemplate" text>
				<el-icon>
					<download />
				</el-icon>
				{{ t('下载导入模板') }}
			</el-button>
			<cl-flex1 />
			<!-- 条件搜索 -->


			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">

				<!-- 产品ID：显示并支持一键复制 -->
				<template #column-id="{ scope }">
					<span class="product-id-wrap">
						<span class="product-id">{{ scope.row.id }}</span>
						<el-icon class="copy-icon" title="点击复制产品ID" @click.stop="copyId(scope.row.id)">
							<copy-document />
						</el-icon>
					</span>
				</template>

				<!-- <template #column-tags="{ scope }">
					<div class="tags-display">
						<template v-if="scope.row.tags">
							<el-tag v-for="(tag, index) in getTagsArray(scope.row.tags)" :key="index" type="primary"
								size="small" :style="{ marginRight: '4px', marginBottom: '4px' }">
								{{ tag }}
							</el-tag>
						</template>
<span v-else class="no-tags">{{ t('无标签') }}</span>
</div>
</template> -->
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert">


		</cl-upsert>
	</cl-crud>

	<!-- 导入进度弹窗 -->
	<el-dialog v-model="importProgress.visible" title="导入进度" :close-on-click-modal="false" width="420px" :show-close="false" append-to-body>
		<div style="text-align:center;padding:24px 0">
			<el-progress type="circle" :percentage="importProgress.percent" :status="importProgress.status" :width="120" />
			<p style="margin-top:16px;color:#606266;font-size:14px">{{ importProgress.text }}</p>
		</div>
	</el-dialog>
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
import { CopyDocument, Download } from "@element-plus/icons-vue";
import { Plugins } from "/#/crud";
import * as XLSX from 'xlsx';
import { useUserStore } from "../../base/store/user";
const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
const brandList = ref<any[]>([]);
// 当前选中的品牌（默认第一个可管理品牌）
const selectedBrand = ref<number | undefined>(undefined);

async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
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
// 提交事件 - 分批导入并显示进度
async function onSubmit(data: any, { done, close }) {
	const items = data.list;
	const total = items.length;
	const BATCH_SIZE = 20;
	let allSuccess = 0;
	let allFail = 0;
	let allAdd = 0;
	let allUpdate = 0;
	const allFailList: { row: number; name: string; catNumber: string; reason: string }[] = [];

	// 关闭导入文件弹窗，打开进度弹窗
	close();
	importProgress.visible = true;
	importProgress.percent = 0;
	importProgress.status = '';
	importProgress.text = `正在准备导入 0/${total}...`;

	for (let i = 0; i < items.length; i += BATCH_SIZE) {
		const batch = items.slice(i, i + BATCH_SIZE);
		const processed = Math.min(i + BATCH_SIZE, total);
		importProgress.percent = Math.round((processed / total) * 100);
		importProgress.text = `正在导入 ${processed}/${total}...`;

		try {
			const res: any = await service.product.product.import({
				list: batch,
				brandId: data.brandId,
				brandName: brandList.value.find((item: any) => item?.id === data.brandId)?.name
			});
			allSuccess += res.successCount || 0;
			allFail += res.failCount || 0;
			allAdd += res.addCount || 0;
			allUpdate += res.updateCount || 0;
			if (res.failList) allFailList.push(...res.failList);
		} catch (err: any) {
			allFail += batch.length;
			allFailList.push({
				row: i + 2,
				name: '',
				catNumber: '',
				reason: err.message || '服务异常'
			});
		}
	}

	// 导入完成
	if (allFail > 0) {
		importProgress.percent = 100;
		importProgress.status = 'exception';
		importProgress.text = `导入完成：新增 ${allAdd}，覆盖 ${allUpdate}，失败 ${allFail}/${total}`;
		downloadFailReport(allFailList);
		// 2 秒后关闭进度弹窗
		setTimeout(() => {
			importProgress.visible = false;
			importProgress.status = '';
		}, 2000);
	} else {
		// 全部成功，直接关闭
		importProgress.visible = false;
		ElMessage.success(`导入成功：新增 ${allAdd} 条，覆盖 ${allUpdate} 条`);
	}

	Crud.value?.refresh();
	done();
}

function downloadFailReport(failList: { row: number; name: string; catNumber: string; reason: string }[]) {
	const headers = ['所在行', '产品名称', '货号', '失败原因'];
	const wsData = [headers, ...failList.map((f) => [f.row, f.name, f.catNumber, f.reason])];

	const wb = XLSX.utils.book_new();
	const ws = XLSX.utils.aoa_to_sheet(wsData);

	ws['!cols'] = [
		{ wch: 10 },
		{ wch: 20 },
		{ wch: 20 },
		{ wch: 30 },
	];

	XLSX.utils.book_append_sheet(wb, ws, '导入失败清单');
	const fileName = `导入失败清单_${new Date().toISOString().split('T')[0]}.xlsx`;
	XLSX.writeFile(wb, fileName);
}

function onConfig(Form: ClForm.Ref) {
	return [
		{
			label: "选择品牌",
			prop: "brandId",
			required: true,
			component: {
				name: "el-select",
				options: brandList.value.map((item: any) => {
					return {
						label: item.name,
						value: item.id
					}
				})
			},
		},
	]

}

// 复制产品ID
function copyId(id: number | string) {
	navigator.clipboard?.writeText(String(id));
	ElMessage.success(t("产品ID已复制"));
}

function onExportData() {
	return service.product.product.list({
		brandId: Crud.value?.params?.brandId,
		name: Crud.value?.params?.name,
		catNumber: Crud.value?.params?.catNumber,
		// productno: Crud.value?.params?.productno // 正品码已隐藏
	}).then((res: any[]) =>
		// 售价库内以分为单位存储，导出换算为元（cl-export-btn 传入 data 函数时不会应用列 formatter）
		res.map((item: any) => ({
			...item,
			price: item.price / 100,
		}))
	);
}

// 下载导入模板
function downloadTemplate() {
	try {
		// 根据后端导入服务的数据结构定义模板列
		const templateHeaders = [
			'产品名称',    // name
			'售价',        // price (注意：后端会 * 100，所以这里输入元为单位)
			'商品编码',    // catNumber
			'产品条码',    // productno
			'购买积分',    // buyPoint
			'销售积分',    // salePoint
			'是否电商产品', // isEcommerce (0-否 1-是)
		];

		// 创建示例数据（可选）
		const sampleData = [
				['诺贝尔精度套', 99, 'JKT-016', 'GJT1008', 100, 100, 0],
				['定制美颜日霜', 159.50, 'JK12-006', 'GJK1207A', 200, 200, 0]
		];

		// 创建工作簿
		const wb = XLSX.utils.book_new();

		// 创建工作表数据（表头 + 示例数据）
		const wsData = [templateHeaders, ...sampleData];

		// 创建工作表
		const ws = XLSX.utils.aoa_to_sheet(wsData);

		// 设置列宽
		ws['!cols'] = [
			{ wch: 20 }, // 产品名称
			{ wch: 10 }, // 售价
			{ wch: 15 }, // 商品编码
			{ wch: 20 }, // 产品条码
			{ wch: 10 }, // 购买积分
			{ wch: 10 }, // 销售积分
			{ wch: 10 }, // 是否电商产品
		];

		// 添加工作表到工作簿
		XLSX.utils.book_append_sheet(wb, ws, '产品导入模板');

		// 生成文件名
		const fileName = `产品导入模板_${new Date().toISOString().split('T')[0]}.xlsx`;

		// 下载文件
		XLSX.writeFile(wb, fileName);

		ElMessage.success(t('模板下载成功'));
	} catch (error) {
		console.error('下载模板失败:', error);
		ElMessage.error(t('模板下载失败，请稍后重试'));
	}
}

// 导入进度状态
const importProgress = reactive({
  visible: false,
  percent: 0,
  text: '',
  status: '' as '' | 'success' | 'exception'
});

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
const availableTags = ref<any[]>([]); // 可选择的标签

// 处理标签数据格式，支持字符串和数组
function getTagsArray(tags: string | string[]): string[] {
	if (!tags) return [];

	if (Array.isArray(tags)) {
		return tags;
	}

	if (typeof tags === 'string') {
		// 支持逗号、分号、空格分隔
		return tags.split(/[,;，；\s]+/).filter(tag => tag.trim() !== '');
	}

	return [];
}

// 加载标签列表
async function loadTags() {
	try {
		// 临时类型断言，避免TypeScript错误
		const tags = await service.product.productTag.list();
		availableTags.value = tags.map((item: any) => ({
			id: item.id,
			name: item.name,
		}));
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
			label: t("货号"),
			prop: "catNumber",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入货号")
				}
			},
			span: 12,
			required: true,
		},
		/* 正品码字段已隐藏（保留数据与后端字段，如需恢复请取消此块注释）
		{
			label: t("正品码"),
			prop: "productno",
			component: {
				name: "el-input",
				props: {
					placeholder: t("和产线正品码保持一致")
				}
			},
			span: 12,
			required: true,
		},
		*/

		{
			label: t("购买积分（用户购买后扫码得到的积分）"),
			prop: "buyPoint",
			component: {
				name: "el-input-number",
				props: {
					min: 0,
					placeholder: t("请输入购买积分")
				}
			},
			span: 12,
			required: true,
		},
		{
			label: t("销售积分（销售人员扫码推荐用户购买后得到的积分）"),
			prop: "salePoint",
			component: {
				name: "el-input-number",
				props: {
					min: 0,
					placeholder: t("请输入销售积分")
				}
			},
			span: 12,
			required: true,
		},
			{
				label: t("电商产品"),
				prop: "isEcommerce",
				component: {
					name: "el-switch",
					props: {
						"active-value": 1,
						"inactive-value": 0,
						"active-text": "是",
						"inactive-text": "否"
					}
				},
				span: 12,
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
		// {
		// 	label: t("主图"),
		// 	prop: "mainImage",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			accept: "image/*",
		// 			multiple: false,
		// 			listType: "picture-card",
		// 			placeholder: t("上传主图")
		// 		}
		// 	},
		// 	span: 24,
		// },
		// {
		// 	label: t("产品手册"),
		// 	prop: "manual",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			accept: "image/*",
		// 			multiple: false,
		// 			listType: "picture-card",
		// 			placeholder: t("上传产品手册长图")
		// 		}
		// 	},
		// 	span: 24,
		// },

		// {
		// 	label: t("产品规格"),
		// 	prop: "specs",
		// 	component: {
		// 		name: "slot-specs"
		// 	},
		// 	span: 24,
		// },
		// {
		// 	label: t("产品标签"),
		// 	prop: "tags",
		// 	component: {
		// 		name: "el-select",
		// 		props: {
		// 			multiple: true,
		// 			placeholder: t("请选择产品标签")
		// 		},
		// 		options: []
		// 	},
		// 	span: 24,
		// }
	],

	async onOpened(data: any) {
		// 加载标签列表
		await loadTags();
		brandList.value = await service.brand.brand.list({
		})


		Upsert.value?.setOptions("brandId", brandList.value.map((item: any) => {
			return {
				label: item.name,
				value: item.id
			}
		}));
		Upsert.value?.setOptions("tags", availableTags.value.map((item: any) => {
			return {
				label: item.name,
				value: item.name
			}
		}));
		data.price = data.price / 100;
	},

	async onSubmit(data: any, { next, done }: any) {
		// 将规格数据转换为JSON字符串
		// data.specs = JSON.stringify(specList.value);
		data.brandName = brandList.value.find((item: any) => item?.id === data.brandId)?.name;
		data.price = data.price * 100;

		// 处理标签数据，包含标签ID数组
		// data.tagIds = selectedTags.value.map(tag => tag.id).filter(id => id);

		// 调用后端更新标签热度
		// try {
		// 	if (data.tagIds.length > 0) {
		// 		// 使用类型断言调用标签热度更新
		// 		await (service.product as any).productTag.increaseHeat({ tagIds: data.tagIds });
		// 	}
		// } catch (error) {
		// 	console.error('更新标签热度失败', error);
		// }

		next(data);
	}
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("产品ID"), prop: "id", minWidth: 100, showOverflowTooltip: true },
		{
			label: t("品牌"), prop: "brandName", minWidth: 120, formatter(row) {
				return row.brandName;
			}
		},
		{ label: t("名称"), prop: "name", minWidth: 120 },
		{
			label: t("售价"), prop: "price", minWidth: 120, formatter(row) {
				return '¥' + (row.price / 100).toFixed(2);
			}
		},
		{ label: t("购买积分"), prop: "buyPoint", minWidth: 120 },
		{ label: t("销售积分"), prop: "salePoint", minWidth: 120 },
		{
			label: t("电商产品"),
			prop: "isEcommerce",
			minWidth: 80,
			formatter: (row) => row.isEcommerce === 1 ? "是" : "否"
		},
		{
			label: t("货号"),
			prop: "catNumber",
			minWidth: 100,

		},
		/* 正品码列已隐藏（保留数据，如需恢复请取消此块注释）
		{
			label: t("正品码"),
			prop: "productno",
			minWidth: 200,

		},
		*/
		// {
		// 	label: t("主图"),
		// 	prop: "mainImage",
		// 	minWidth: 120,
		// 	component: {
		// 		name: "cl-image",
		// 		props: {
		// 			size: 40,
		// 			preview: true
		// 		}
		// 	}
		// },
		// {
		// 	label: t("产品手册"),
		// 	prop: "manual",
		// 	minWidth: 120,
		// 	component: {
		// 		name: "cl-image",
		// 		props: {
		// 			size: 40,
		// 			preview: true
		// 		}
		// 	}
		// },
		// {
		// 	label: t("规格"),
		// 	prop: "specs",
		// 	minWidth: 200,
		// 	formatter(row) {
		// 		if (!row.specs) return '-';
		// 		try {
		// 			const specs = JSON.parse(row.specs);
		// 			return specs.map((spec) => {
		// 				return `${spec.name}: ${spec.values.join('/')}`;
		// 			}).join('; ');
		// 		} catch (e) {
		// 			return '-';
		// 		}
		// 	}
		// },
		// {
		// 	label: t("标签"),
		// 	prop: "tags",
		// 	minWidth: 200
		// },
		// {
		// 	label: t("状态"),
		// 	prop: "status",
		// 	minWidth: 120,
		// 	component: {
		// 		name: 'cl-switch'
		// 	}
		// },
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
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit", "delete"] },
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
						selectedBrand.value = value;
						refresh({ brandId: value, page: 1 });
					},
				},
			},
			options: [],
			value: selectedBrand,
		},
		{
			label: t("产品名称"),
			prop: "name",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入产品名称"),
					onChange(value) {
						Crud.value?.refresh({ name: value, page: 1 });
					}
				}
			},
		},
		{
			label: t("货号"),
			prop: "catNumber",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入货号"),
					onChange(value) {
						Crud.value?.refresh({ catNumber: value, page: 1 });
					}
				}
			},
		},
		{
			label: t("电商产品"),
			prop: "isEcommerce",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("全部"),
					onChange(value) {
						Crud.value?.refresh({ isEcommerce: value, page: 1 });
					}
				},
				options: [
					{ label: "全部", value: "" },
					{ label: "是", value: 1 },
					{ label: "否", value: 0 }
				]
			},
		},
		/* 正品码搜索已隐藏（保留数据，如需恢复请取消此块注释）
		{
			label: t("正品码"),
			prop: "productno",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入正品码"),
					onChange(value) {
						Crud.value?.refresh({ productno: value, page: 1 });
					}
				}
			},
		}
		*/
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
		await loadBrandList();
		const brandOptions = buildBrandOptions();
		Search.value?.setOptions("brandId", brandOptions);
		// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
		if (brandOptions.length <= 1) {
			Search.value?.hideItem("brandId");
		}
		// 普通管理员（配置了品牌权限）：锁定不可清空，防止清空后越权查看所有品牌产品
		const userBrandIds = user.info?.brandIds;
		if (userBrandIds && userBrandIds.length > 0) {
			Search.value?.setProps("brandId", { clearable: false });
		}
		if (brandOptions.length > 0 && !selectedBrand.value) {
			selectedBrand.value = brandOptions[0].value;
			Search.value?.setForm("brandId", brandOptions[0].value);
			// 初次进入需按默认品牌筛选数据：useCrud 回调里的 app.refresh() 不带条件，
			// 这里补触发一次带 brandId 的刷新（refresh 内部的 refreshRd 会让前一次结果失效）
			refresh({ brandId: brandOptions[0].value, page: 1 });
		}
	},
	async onSearch(data) {
		Crud.value?.refresh({
			brandId: data.brandId,
			name: data.name,
			catNumber: data.catNumber,
			isEcommerce: data.isEcommerce,
			// productno: data.productno, // 正品码已隐藏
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
	// Product 的 onLoad 已经通过 Search 自动加载品牌并设置默认值
});
</script>

<style lang="scss" scoped>
.product-id-wrap {
	display: inline-flex;
	align-items: center;
	gap: 4px;

	.product-id {
		font-family: "SF Mono", "JetBrains Mono", Consolas, monospace;
		font-size: 12px;
		line-height: 1;
	}

	.copy-icon {
		cursor: pointer;
		color: #909399;
		font-size: 13px;

		&:hover {
			color: #409eff;
		}
	}
}

.tags-display {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px;

	.no-tags {
		color: #909399;
		font-size: 12px;
		font-style: italic;
	}
}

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
