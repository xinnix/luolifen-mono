<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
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
		<cl-upsert ref="Upsert" />
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "brand-conf",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { h, onMounted, ref } from "vue";
import { ElTooltip } from 'element-plus';

const { service } = useCool();
const { t } = useI18n();
const brandList = ref([]);

/**
 * 美丽俱乐部根地址校验：允许留空（该品牌不接入美丽俱乐部时）；
 * 非空时必须为 http/https 根地址，不能带空白、查询参数、# 片段或 /api/... 路径后缀。
 * 下游会拼接 /api/open/itemcode/events、/api/open/staff/wecom-session、
 * /api/staff/auth/exchange 等路径，带后缀会导致 URL 错误。
 */
function validateMallBaseUrl(_rule: any, value: any, callback: (err?: Error) => void) {
	const raw = String(value ?? "").trim();
	if (!raw) {
		callback();
		return;
	}
	if (/\s/.test(raw)) {
		callback(new Error("地址不能包含空白字符"));
		return;
	}
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		callback(new Error("请输入合法 URL，如 https://mall.example.com"));
		return;
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		callback(new Error("仅支持 http:// 或 https:// 开头"));
		return;
	}
	if (url.search || url.hash) {
		callback(new Error("地址不能带查询参数或 # 片段"));
		return;
	}
	if (/\/api(\/|$)/.test(url.pathname)) {
		callback(new Error("请填写根地址，不要包含 /api/... 路径后缀"));
		return;
	}
	callback();
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				options: [],
				props: {
					disabled: true,
				}
			},
		},
			{
				renderLabel({ h }) {
					return h("span", null, [
						"积分关联模式 ",
						h(ElTooltip, {
							content: "关联模式：美容师积分依赖用户扫码；用户先扫美容师后扫可得，美容师先扫则挂起待用户扫码后到账。不关联：用户和美容师各自独立获得积分。仅对该品牌下非电商产品生效。",
							placement: "top"
						}, {
							default: () => h("span", {
								style: "display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; border: 1px solid #d9d9d9; color: #999; font-size: 12px; cursor: pointer; margin-left: 4px;"
							}, "?")
						})
					]);
				},
				prop: "isScoreLinked",
				component: {
					name: "el-switch",
					props: {
						"active-value": 1,
						"inactive-value": 0,
						"active-text": "关联",
						"inactive-text": "不关联"
					}
				},
			},
		{
			label: t("绑定查询渠道"),
			prop: "boundApiChannel",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "如 meishifen，留空则使用默认值"
				}
			},
		},
		{
			renderLabel({ h }) {
				return h("span", null, [
					t("美丽俱乐部地址"),
					h(ElTooltip, {
						content: "影响范围：① 员工票签发接口返回给员工端作为换商城会话的基底地址；② 企业微信登录换取 userid（{地址}/api/open/staff/wecom-session）；③ 事件发件箱投递（{地址}/api/open/itemcode/events）。请填写根地址（如 https://mall.example.com），不要带 /api/... 路径后缀；留空会导致三条链路失败。",
						placement: "top"
					}, {
						default: () => h("span", {
							style: "display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; border: 1px solid #d9d9d9; color: #999; font-size: 12px; cursor: pointer; margin-left: 4px;"
						}, "?")
					})
				]);
			},
			prop: "mallBaseUrl",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "根地址，如 https://mall.example.com（不要带 /api/... 后缀）"
				}
			},
			rules: [
				{
					validator: validateMallBaseUrl,
					trigger: "blur"
				}
			]
		},
		{
			label: t("小程序appid"),
			prop: "appId",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("企业微信id"),
			prop: "corpId",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("客服电话"),
			prop: "servicePhone",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("开屏图"),
			prop: "splashScreen",
			component: { name: "cl-upload", props: { clearable: true } },
		},
		{
			label: t("客服链接"),
			prop: "serviceLink",
			component: { name: "el-input", props: { clearable: true } },
		},
	],
	onOpen() {
		Upsert.value?.setOptions("brandId", brandList.value.map((item: any) => ({
			label: item.name,
			value: item.id
		})));
	},

});

// cl-table
const Table = useTable({
	columns: [
		{
			label: t("品牌名称"), prop: "brandName", minWidth: 120, formatter: (row: any) => {
				return brandList.value.find((item: any) => item.id === row.brandId)?.name || '';
			}
		},
		{ label: t("小程序appid"), prop: "appId", minWidth: 120 },
		{
			label: t("积分关联模式"),
			prop: "isScoreLinked",
			minWidth: 100,
			formatter: (row) => row.isScoreLinked === 1 ? "关联" : "不关联"
		},
		{ label: t("绑定查询渠道"), prop: "boundApiChannel", minWidth: 140 },
		{
			label: t("美丽俱乐部地址"),
			prop: "mallBaseUrl",
			minWidth: 160,
			formatter: (row: any) => row.mallBaseUrl || "（未配置，签票/企微登录/事件推送均会失败）",
		},
		{ label: t("企业微信客服id"), prop: "corpId", minWidth: 120 },
		{ label: t("客服电话"), prop: "servicePhone", minWidth: 120 },
		{ label: t("开屏图"), prop: "splashScreen", component: { name: "cl-image" }, minWidth: 120 },
		{ label: t("客服链接"), prop: "serviceLink", minWidth: 120 },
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
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.brand.conf,
	},
	(app) => {
		app.refresh();
	},
);


onMounted(() => {
	service.brand.brand.list().then((res: any) => {
		brandList.value = res;
		console.log(brandList.value);
	});
});
</script>
