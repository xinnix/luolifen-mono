<template>
	<cl-crud ref="Crud">
		<cl-row>
			<cl-refresh-btn />
			<cl-flex1 />
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<cl-table ref="Table">
				<template #slot-redeliver="{ scope }">
					<el-button
						v-if="scope.row.status === 2 && service.mall.outbox._permission?.redeliver"
						type="warning"
						size="small"
						@click="redeliver(scope.row)"
					>
						手工重发
					</el-button>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<cl-pagination />
		</cl-row>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'mall-outbox'
});

import { ElMessage, ElMessageBox } from 'element-plus';
import { useCrud, useTable, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';

const { service } = useCool();

const statusOptions = [
	{ label: '待投递', value: 0, type: 'info' },
	{ label: '已投递', value: 1, type: 'success' },
	{ label: '死信', value: 2, type: 'danger' }
];

function jsonText(value: any): string {
	if (value === null || value === undefined || value === '') return '-';
	if (typeof value === 'string') return value;
	try {
		return JSON.stringify(value);
	} catch {
		return String(value);
	}
}

function dateText(value: any): string {
	if (!value) return '-';
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function relationText(row: any): string {
	if (!row.relatedType && !row.relatedId) return '-';
	return `${row.relatedType || '-'} #${row.relatedId ?? '-'}`;
}

const Table = useTable({
	columns: [
		{ label: 'ID', prop: 'id', minWidth: 70 },
		{ label: '事件 ID', prop: 'eventId', minWidth: 220, showOverflowTooltip: true },
		{ label: '事件类型', prop: 'type', minWidth: 190, showOverflowTooltip: true },
		{
			label: '目标',
			prop: 'target',
			minWidth: 240,
			showOverflowTooltip: true,
			formatter: (row: any) => row.target || '-'
		},
		{ label: '状态', prop: 'status', minWidth: 100, dict: statusOptions },
		{ label: '重试次数', prop: 'retryCount', minWidth: 100 },
		{
			label: '下次投递',
			prop: 'nextRetryTime',
			minWidth: 170,
			formatter: (row: any) => dateText(row.nextRetryTime)
		},
		{
			label: '死信时间',
			prop: 'deadLetterTime',
			minWidth: 170,
			formatter: (row: any) => dateText(row.deadLetterTime)
		},
		{
			label: '最近错误',
			prop: 'lastError',
			minWidth: 220,
			showOverflowTooltip: true,
			formatter: (row: any) => jsonText(row.lastError)
		},
		{
			label: '关联业务',
			prop: 'relatedType',
			minWidth: 130,
			formatter: (row: any) => relationText(row)
		},
		{
			label: '载荷',
			prop: 'payload',
			minWidth: 240,
			showOverflowTooltip: true,
			formatter: (row: any) => jsonText(row.payload)
		},
		{
			label: '创建时间',
			prop: 'createTime',
			minWidth: 170,
			formatter: (row: any) => dateText(row.createTime)
		},
		{ type: 'op', buttons: ['slot-redeliver'], width: 140 }
	]
});

const Search = useSearch({
	items: [
		{
			label: '状态',
			prop: 'status',
			component: {
				name: 'cl-select',
				props: { options: statusOptions, clearable: true, placeholder: '全部状态' }
			}
		},
		{
			label: '事件类型',
			prop: 'type',
			component: {
				name: 'el-input',
				props: { clearable: true, placeholder: '如 transfer.dispatched' }
			}
		}
	]
});

const Crud = useCrud(
	{
		service: service.mall.outbox
	},
	app => {
		app.refresh();
	}
);

async function redeliver(row: any) {
	try {
		await ElMessageBox.confirm(
			`确认重发事件 ${row.eventId}？事件将重新进入待投递队列。`,
			'死信手工重发',
			{ type: 'warning', confirmButtonText: '重发', cancelButtonText: '取消' }
		);
	} catch {
		return;
	}
	try {
		await service.mall.outbox.redeliver({ eventId: row.eventId });
		ElMessage.success('已加入待投递队列');
		Crud.value?.refresh();
	} catch (e: any) {
		ElMessage.error(e.message || '重发失败');
	}
}
</script>
