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
			<cl-import-btn ref="importRef" template="/老销售员导入模板.xlsx" :on-config="onImportConfig"
				:on-submit="onImportSubmit" />
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" />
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
	name: "user-old-saler",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage } from 'element-plus';
import { ref } from 'vue';

const { service } = useCool();
const { t } = useI18n();

// 导入相关
const importRef = ref();

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("openid"),
			prop: "openid",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("编号"),
			prop: "salerCode",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("姓名"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("微信昵称"),
			prop: "nickName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("地区"),
			prop: "area",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("详细地址"),
			prop: "address",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("所属经销商"),
			prop: "dealerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("所属门店"),
			prop: "storeName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("帐号状态"),
			prop: "status",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("申请时间"),
			prop: "applyTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
		},
		{
			label: t("审核时间"),
			prop: "auditTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
		},
		{
			label: t("积分"),
			prop: "points",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("零钱余额"),
			prop: "money",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("创建方式"),
			prop: "createType",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("创建人"),
			prop: "createBy",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("openid"), prop: "openid", minWidth: 120 },
		{ label: t("编号"), prop: "salerCode", minWidth: 120 },
		{ label: t("姓名"), prop: "name", minWidth: 120 },
		{ label: t("微信昵称"), prop: "nickName", minWidth: 120 },
		{ label: t("手机号"), prop: "phone", minWidth: 120 },
		{ label: t("地区"), prop: "area", minWidth: 120 },
		{ label: t("详细地址"), prop: "address", minWidth: 120 },
		{ label: t("所属经销商"), prop: "dealerName", minWidth: 120 },
		{ label: t("所属门店"), prop: "storeName", minWidth: 120 },
		{ label: t("帐号状态"), prop: "status", minWidth: 120 },
		{
			label: t("申请时间"),
			prop: "applyTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			label: t("审核时间"),
			prop: "auditTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ label: t("积分"), prop: "points", minWidth: 120 },
		{ label: t("零钱余额"), prop: "money", minWidth: 120 },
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
		{ type: "op", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.user.oldSaler,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 导入配置
function onImportConfig(Form: ClForm.Ref) {
	return [
		{
			label: "导入说明",
			component: {
				name: "el-alert",
				props: {
					type: "info",
					showIcon: true,
					closable: false,
					title: "请按照模板格式填写老销售员数据，确保必填字段不为空"
				}
			}
		}
	];
}

// 导入数据处理
async function onImportSubmit(data: any, { done, close }) {
	console.log('老销售员导入数据:', data);

	try {
		// 数据验证和处理
		const processedData = data.list.map((item: any, index: number) => {
			const processed = {
				openid: item['openid'] || item.openid || '',
				salerCode: item['编号ID'] || item.salerCode || '',
				name: item['姓名'] || item.name || '',
				nickName: item['微信昵称'] || item.nickName || '',
				phone: item['手机号'] || item.phone || '',
				area: item['地区'] || item.area || '',
				address: item['详细地址'] || item.address || '',
				dealerName: item['所属经销商'] || item.dealerName || '',
				storeName: item['所属门店'] || item.storeName || '',
				status: item['帐号状态'] || item.status || 1,
				applyTime: item['申请时间'] || item.applyTime || '',
				auditTime: item['审核时间'] || item.auditTime || '',
				points: parseInt(item['导购积分'] || item.points || '0'),
				money: parseFloat(item['零钱余额'] || item.money || '0'),
				createType: item['创建方式'] || item.createType || '导入',
				createBy: item['创建人/邀请人'] || item.createBy || '系统导入'
			};

			// 基础数据验证
			// if (!processed.name) {
			// 	throw new Error(`第${index + 1}行：姓名不能为空`);
			// }
			// if (!processed.phone) {
			// 	throw new Error(`第${index + 1}行：手机号不能为空`);
			// }

			// 手机号格式验证
			// const phonePattern = /^1[3-9]\d{9}$/;
			// if (!phonePattern.test(processed.phone)) {
			// 	throw new Error(`第${index + 1}行：手机号格式不正确`);
			// }

			// // 处理状态字段
			// if (typeof processed.status === 'string') {
			// 	if (processed.status === '正常' || processed.status === '启用') {
			// 		processed.status = 1;
			// 	} else if (processed.status === '禁用' || processed.status === '停用') {
			// 		processed.status = 0;
			// 	} else {
			// 		processed.status = parseInt(processed.status) || 1;
			// 	}
			// }

			return processed;
		});

		if (!processedData || processedData.length === 0) {
			ElMessage.warning('没有要导入的数据');
			done();
			return;
		}

		ElMessage.info(`正在导入${processedData.length}条老销售员数据...`);

		// 调用后端导入接口
		await service.user.oldSaler.add(processedData);

		ElMessage.success(`成功导入${processedData.length}条老销售员数据！`);

		// 刷新列表
		refresh();
		done();
		close();

	} catch (error: any) {
		console.error('导入失败:', error);
		ElMessage.error(`导入失败: ${error.message || '请检查数据格式'}`);
		done();
	}
}
</script>
