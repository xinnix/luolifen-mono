<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 补全历史扫码地区：批量投递逆地理编码队列(幂等,只处理有坐标且缺地区的行) -->
			<el-button
				v-if="service.itemcode.verifyflow._permission?.fillMissingRegions"
				type="warning"
				:loading="fillLoading"
				@click="onFillRegions"
			>
				补全历史地区
			</el-button>
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" :data="onExportData" />
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<!-- 用户：头像 + 昵称（未登录显游客） -->
				<template #column-userNickName="{ scope }">
					<div class="user-cell">
						<el-avatar v-if="scope.row.userId" :size="24" :src="scope.row.avatarUrl">
							{{ (scope.row.userNickName || "?").slice(0, 1) }}
						</el-avatar>
						<span>{{ scope.row.userId ? scope.row.userNickName || "--" : "游客(未登录)" }}</span>
					</div>
				</template>
				<!-- 扫码结果：真假 tag -->
				<template #column-verifyResult="{ scope }">
					<el-tag :type="scope.row.verifyResult === 1 ? 'success' : 'danger'" size="small" effect="light">
						{{ scope.row.verifyResult === 1 ? "真" : "假" }}
					</el-tag>
				</template>
				<!-- 首次/重复 tag -->
				<template #column-isFirst="{ scope }">
					<el-tag :type="String(scope.row.isFirst) === '1' ? 'primary' : 'info'" size="small" effect="light">
						{{ String(scope.row.isFirst) === "1" ? "首次" : "重复" }}
					</el-tag>
				</template>
				<!-- 积分领取：领取人领取前的最后一次扫码（积分领取动作发生的扫码） -->
				<template #column-isClaimScan="{ scope }">
					<el-tag v-if="String(scope.row.isClaimScan) === '1'" type="success" size="small" effect="light">
						已领积分
					</el-tag>
					<span v-else>--</span>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 扫码详情对话框（直接用行数据，列表已带全部联表字段） -->
		<el-dialog v-model="detailVisible" title="扫码详情" width="720px">
			<el-descriptions title="扫码信息" :column="2" border>
				<el-descriptions-item label="码ID">
					<el-tag type="warning" size="small">{{ detailRow?.code }}</el-tag>
				</el-descriptions-item>
				<el-descriptions-item label="扫码结果">
					<el-tag :type="detailRow?.verifyResult === 1 ? 'success' : 'danger'" size="small">
						{{ detailRow?.verifyResult === 1 ? "真" : "假" }}
					</el-tag>
				</el-descriptions-item>
				<el-descriptions-item label="首次/重复">
					{{ String(detailRow?.isFirst) === "1" ? "首次" : "重复" }}
				</el-descriptions-item>
				<el-descriptions-item label="扫码时间">{{ detailRow?.verifyTime || "--" }}</el-descriptions-item>
				<el-descriptions-item label="扫码地区">{{ regionText(detailRow) }}</el-descriptions-item>
				<el-descriptions-item label="经纬度">
					{{ detailRow?.latitude != null && detailRow?.longitude != null ? `${detailRow.latitude}, ${detailRow.longitude}` : "--" }}
				</el-descriptions-item>
			</el-descriptions>

			<el-descriptions title="用户信息" :column="2" border class="mt-5">
				<el-descriptions-item label="用户">
					<div class="user-cell" v-if="detailRow?.userId">
						<el-avatar :size="24" :src="detailRow?.avatarUrl">
							{{ (detailRow?.userNickName || "?").slice(0, 1) }}
						</el-avatar>
						<span>{{ detailRow?.userNickName || "--" }}</span>
					</div>
					<span v-else>游客(未登录)</span>
				</el-descriptions-item>
				<el-descriptions-item label="手机号">{{ detailRow?.phone || "--" }}</el-descriptions-item>
				<el-descriptions-item label="身份">{{ identityText(detailRow?.identity) }}</el-descriptions-item>
				<el-descriptions-item label="用户ID">{{ detailRow?.userId ?? "--" }}</el-descriptions-item>
			</el-descriptions>

			<el-descriptions title="产品信息" :column="2" border class="mt-5">
				<el-descriptions-item label="商品名称">{{ detailRow?.productName || "--" }}</el-descriptions-item>
				<el-descriptions-item label="品牌">{{ detailRow?.brandName || "--" }}</el-descriptions-item>
				<el-descriptions-item label="出货经销商">{{ detailRow?.currentDealerName || "--" }}</el-descriptions-item>
				<el-descriptions-item label="码批次">
					{{ detailRow?.batchId ? `批次 ${detailRow.batchId}` : "--" }}
				</el-descriptions-item>
				<el-descriptions-item label="流水创建时间">{{ detailRow?.createTime || "--" }}</el-descriptions-item>
			</el-descriptions>

			<!-- 积分领取信息（码级别，同码各行显示相同的领取状态） -->
			<el-descriptions title="积分领取" :column="2" border class="mt-5">
				<el-descriptions-item label="领取状态">
					<el-tag :type="detailRow?.isSold === 1 ? 'success' : 'info'" size="small">
						{{ detailRow?.isSold === 1 ? "已领取" : "未领取" }}
					</el-tag>
				</el-descriptions-item>
				<el-descriptions-item label="领取人">
					{{ detailRow?.isSold === 1 ? detailRow?.buyerNickName || "--" : "--" }}
				</el-descriptions-item>
				<el-descriptions-item label="领取时间">
					{{ detailRow?.isSold === 1 ? detailRow?.soldTime || "--" : "--" }}
				</el-descriptions-item>
				<el-descriptions-item label="本次扫码">
					<span v-if="String(detailRow?.isClaimScan) === '1'" class="claim-hint">本次扫码领取了积分</span>
					<span v-else>--</span>
				</el-descriptions-item>
			</el-descriptions>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "itemcode-verifyflow",
});

import { useCrud, useTable, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, onMounted } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import dayjs from "dayjs";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// 非超管（仅服务部分品牌）不允许清空品牌筛选
const brandClearable = !user.info?.brandIds?.length;

// 当前选中的品牌（默认第一个服务品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 默认时间范围：近 30 天（后端 where 钩子按 verifyTimeStart/verifyTimeEnd 过滤）
const defaultRange = [
	dayjs().subtract(29, "day").format("YYYY-MM-DD 00:00:00"),
	dayjs().format("YYYY-MM-DD HH:mm:ss"),
];

// 品牌列表
const brandList = ref<any[]>([]);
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

// 身份文案（流水表 identity 快照：user-普通用户 expert-美容师 guide-美导）
function identityText(val?: string) {
	if (val === "expert") return "美容师";
	if (val === "guide") return "美导";
	if (val === "user") return "用户";
	return "--";
}

// 扫码地区：省/市/区拼接（直辖市时市与省相同，去重展示）
function regionText(row: any) {
	if (!row) return "--";
	const parts = [row.province, row.city, row.district]
		.filter(Boolean)
		.filter((x: string, i: number, arr: string[]) => arr.indexOf(x) === i);
	return parts.length ? parts.join(" ") : "--";
}

// cl-table
const Table = useTable({
	columns: [
		{
			label: t("用户"),
			prop: "userNickName",
			minWidth: 110,
		},
		{ label: t("手机号"), prop: "phone", minWidth: 120, formatter: (row) => row.phone || "--" },
		{
			label: t("身份"),
			prop: "identity",
			minWidth: 90,
			formatter: (row) => identityText(row.identity),
		},
		{ label: t("码ID"), prop: "code", minWidth: 130 },
		{
			label: t("扫码结果"),
			prop: "verifyResult",
			minWidth: 90,
		},
		{
			label: t("首次/重复"),
			prop: "isFirst",
			minWidth: 90,
		},
		{
			label: t("积分领取"),
			prop: "isClaimScan",
			minWidth: 90,
		},
		{
			label: t("商品名称"),
			prop: "productName",
			minWidth: 140,
			showOverflowTooltip: true,
			formatter: (row) => row.productName || "--",
		},
		{
			label: t("扫码时间"),
			prop: "verifyTime",
			minWidth: 170,
			// 不开 sortable：join 后无前缀列名与汇总表 verify_time 歧义，排序固定由后端 addOrderBy 倒序
			component: { name: "cl-date-text" },
		},
		{
			label: t("扫码地区"),
			prop: "region",
			minWidth: 150,
			formatter: (row) => regionText(row),
		},
		{
			label: t("出货经销商"),
			prop: "currentDealerName",
			minWidth: 150,
			showOverflowTooltip: true,
			formatter: (row) => row.currentDealerName || "--",
		},
		{
			type: "op",
			align: "left",
			headerAlign: "left",
			width: 90,
			buttons({ scope }) {
				const btns: any[] = [];
				btns.push({
					label: "详情",
					type: "primary",
					onClick: ({ scope }) => {
						openDetail(scope.row);
					},
				});
				return btns;
			},
		},
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: brandClearable,
					filterable: true,
					placeholder: t("请选择品牌"),
					// 收窄宽度，让搜索按钮与筛选项同行
					style: { width: "110px" },
					onChange(val: any) {
						selectedBrand.value = val;
						refresh({ brandId: val, page: 1 });
					},
				},
				options: [],
			},
			value: selectedBrand,
		},
		{
			label: t("扫码时间"),
			prop: "verifyTime",
			// 默认近 30 天：value 提供初始展示，查询参数由 useCrud 首刷与 onChange 同步
			value: defaultRange,
			component: {
				name: "el-date-picker",
				props: {
					type: "datetimerange",
					valueFormat: "YYYY-MM-DD HH:mm:ss",
					rangeSeparator: "至",
					startPlaceholder: "开始时间",
					endPlaceholder: "结束时间",
					clearable: true,
					onChange(value: any) {
						if (value) {
							refresh({ verifyTimeStart: value[0], verifyTimeEnd: value[1], page: 1 });
						} else {
							refresh({ verifyTimeStart: undefined, verifyTimeEnd: undefined, page: 1 });
						}
					},
				},
			},
		},
		{
			label: t("身份"),
			prop: "identity",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("全部"),
					// 收窄宽度，让搜索按钮与筛选项同行
					style: { width: "100px" },
					onChange(value: any) {
						refresh({ identity: value, page: 1 });
					},
				},
				options: [
					{ label: "用户", value: "user" },
					{ label: "美容师", value: "expert" },
					{ label: "美导", value: "guide" },
				],
			},
		},
		{
			label: t("首次/重复"),
			prop: "isFirst",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("全部"),
					// 收窄宽度，让搜索按钮与筛选项同行
					style: { width: "110px" },
					onChange(value: any) {
						refresh({ isFirst: value, page: 1 });
					},
				},
				options: [
					{ label: "首次", value: 1 },
					{ label: "重复", value: 0 },
				],
			},
		},
		{
			label: t("积分领取"),
			prop: "isClaimScan",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("全部"),
					// 收窄宽度，让搜索按钮与筛选项同行
					style: { width: "120px" },
					onChange(value: any) {
						refresh({ isClaimScan: value, page: 1 });
					},
				},
				options: [
					{ label: "领取扫码", value: 1 },
					{ label: "非领取扫码", value: 0 },
				],
			},
		},
		{
			label: t("码值"),
			prop: "code",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("码值"),
					onChange(value: any) {
						refresh({ code: value, page: 1 });
					},
				},
			},
		},
		{
			label: t("产品"),
			prop: "productName",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("产品名称"),
					onChange(value: any) {
						refresh({ productName: value, page: 1 });
					},
				},
			},
		},
		{
			label: t("用户"),
			prop: "keyWord",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("用户名称/手机号"),
					onChange(value: any) {
						refresh({ keyWord: value, page: 1 });
					},
				},
			},
		},
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.verifyflow,
	},
	(app) => {
		app.refresh({
			verifyTimeStart: defaultRange[0],
			verifyTimeEnd: defaultRange[1],
		});
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 详情弹窗（直接用行数据）
const detailVisible = ref(false);
const detailRow = ref<any>(null);
function openDetail(row: any) {
	detailRow.value = row;
	detailVisible.value = true;
}

// 补全历史地区：后端查「有坐标且省份为空」的行批量投递逆地理编码队列，限速异步回填（幂等可重复点）
const fillLoading = ref(false);
async function onFillRegions() {
	try {
		await ElMessageBox.confirm(
			"将有坐标但缺少地区的历史扫码记录批量解析回填省市区（后台限速处理，无需等待，可重复执行）。继续？",
			"补全历史地区",
			{ type: "warning", confirmButtonText: "开始补全", cancelButtonText: "取消" }
		);
	} catch {
		return;
	}
	fillLoading.value = true;
	try {
		const res: any = await service.itemcode.verifyflow.fillMissingRegions({});
		ElMessage.success(`已入队 ${res?.total ?? 0} 条，后台限速回填中，稍后刷新页面查看`);
	} catch (e: any) {
		ElMessage.error(e?.message || "补全失败");
	} finally {
		fillLoading.value = false;
	}
}

// cl-export-btn 导出：走分页接口，带当前全部筛选导出（流水表量大，不做无时间范围的全量导出）
async function onExportData() {
	const all: any[] = [];
	const size = 1000;
	// 当前筛选参数（含默认时间范围；用户清空时间为 undefined 时同样透传）
	const p = Crud.value?.params || {};
	const base: any = {
		verifyTimeStart: p.verifyTimeStart,
		verifyTimeEnd: p.verifyTimeEnd,
		identity: p.identity,
		code: p.code,
		productName: p.productName,
		keyWord: p.keyWord,
		brandId: p.brandId,
		isClaimScan: p.isClaimScan,
		isFirst: p.isFirst,
	};
	for (let page = 1; ; page++) {
		const res = await service.itemcode.verifyflow.page({ ...base, page, size });
		const list = res.list || [];
		all.push(...list);
		const total = res.pagination?.total ?? 0;
		if (list.length < size || all.length >= total) break;
	}
	// 行映射文本化（导出按 columns 的 prop 取值，region 等派生字段在此补齐）
	return all.map((item: any) => ({
		...item,
		verifyResult: item.verifyResult === 1 ? "真" : "假",
		isFirst: String(item.isFirst) === "1" ? "首次" : "重复",
		isClaimScan: String(item.isClaimScan) === "1" ? "已领积分" : "",
		identity: identityText(item.identity),
		region: regionText(item),
		phone: item.phone || "",
		productName: item.productName || "",
		currentDealerName: item.currentDealerName || "",
		userNickName: item.userId ? item.userNickName || "" : "游客(未登录)",
	}));
}

onMounted(async () => {
	await loadBrandList();
	// 搜索栏品牌下拉限定在本人可管理品牌范围内，并默认选中第一个
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions("brandId", brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem("brandId");
	}
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm("brandId", brandOptions[0].value);
	}
	// 码批次下拉已移除（筛选项精简）
	// 首次加载：默认品牌 + 默认近 30 天
	refresh({
		brandId: selectedBrand.value,
		verifyTimeStart: defaultRange[0],
		verifyTimeEnd: defaultRange[1],
	});
});
</script>

<style lang="scss" scoped>
.user-cell {
	display: flex;
	align-items: center;
	gap: 6px;
}
.mt-5 {
	margin-top: 16px;
}
.claim-hint {
	color: var(--el-color-success);
	font-weight: 500;
}
</style>
