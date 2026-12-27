<template>
	<el-dialog
		:model-value="modelValue"
		title="解绑身份标识"
		width="760px"
		:close-on-click-modal="false"
		@update:model-value="emit('update:modelValue', $event)"
		@open="init">
		<div class="toolbar">
			<el-select
				v-if="personList.length > 1"
				:model-value="selectedPersonId ?? undefined" @update:model-value="selectedPersonId = $event"
				style="width: 320px"
				placeholder="选择人员主档"
				@change="loadDetail">
				<el-option
					v-for="p in personList"
					:key="p.personId"
					:label="personBrief(p)"
					:value="p.personId" />
			</el-select>
			<span v-else class="target-text">
				人员主档 #{{ selectedPersonId }}
				<template v-if="detail"> · {{ detail.name || '（无姓名）' }} · {{ detail.phoneMasked || '-' }}</template>
			</span>
			<el-input
				v-model="remark"
				placeholder="解绑备注（写入审计日志，可选）"
				maxlength="200"
				clearable
				class="remark-input" />
		</div>

		<el-alert
			type="warning"
			:closable="false"
			show-icon
			title="解绑只删除 base_person_identity 标识行，不修改旧主键与源表行"
			description="解绑后该标识不再参与登录认领/自动匹配；若源表行仍挂在该主档，可后续通过「改挂」重新补充身份标识。" />

		<el-table
			:data="detail?.identities || []"
			v-loading="loading"
			size="small"
			border
			empty-text="该主档暂无身份标识"
			class="identity-table">
			<el-table-column label="类型" width="120">
				<template #default="{ row }">{{ row.identityTypeLabel }}</template>
			</el-table-column>
			<el-table-column label="标识值" min-width="160" show-overflow-tooltip>
				<template #default="{ row }">{{ row.identityValueMasked }}</template>
			</el-table-column>
			<el-table-column label="来源" min-width="180">
				<template #default="{ row }">
					{{ sourceTableLabel(row.sourceTable) }}#{{ row.sourceId }}
					<span v-if="row.sourceName" class="text-muted"> {{ row.sourceName }}</span>
				</template>
			</el-table-column>
			<el-table-column label="标记" width="150">
				<template #default="{ row }">
					<el-tag v-if="row.isPrimary" size="small" type="primary" class="flag-tag">主标识</el-tag>
					<el-tag v-if="row.isShared" size="small" type="warning" class="flag-tag">公用</el-tag>
					<el-tag :type="row.verified ? 'success' : 'danger'" size="small" class="flag-tag">
						{{ row.verified ? '已验证' : '未验证' }}
					</el-tag>
				</template>
			</el-table-column>
			<el-table-column label="操作" width="80" fixed="right">
				<template #default="{ row }">
					<el-button type="danger" link size="small" :loading="unbindingId === row.id" @click="unbind(row)">
						解绑
					</el-button>
				</template>
			</el-table-column>
		</el-table>

		<template #footer>
			<el-button @click="close">关闭</el-button>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import { personBrief, sourceTableLabel, type PersonOption } from '../../utils/person';

defineOptions({
	name: 'person-unbind-identity-dialog'
});

const props = withDefaults(
	defineProps<{
		modelValue: boolean;
		personId?: number | null;
		persons?: PersonOption[];
	}>(),
	{
		personId: null,
		persons: () => []
	}
);

const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'done', result: any): void;
}>();

const { service } = useCool();

const selectedPersonId = ref<number | null>(null);
const detail = ref<any>(null);
const loading = ref(false);
const unbindingId = ref<number | null>(null);
const remark = ref('');

const personList = computed<PersonOption[]>(() => {
	const map = new Map<number, PersonOption>();
	for (const p of props.persons || []) {
		if (p && Number(p.personId) > 0) map.set(Number(p.personId), p);
	}
	if (props.personId && !map.has(Number(props.personId))) {
		map.set(Number(props.personId), { personId: Number(props.personId) });
	}
	return Array.from(map.values());
});

function init() {
	selectedPersonId.value = props.personId
		? Number(props.personId)
		: personList.value[0]
		? Number(personList.value[0].personId)
		: null;
	remark.value = '';
	detail.value = null;
	loadDetail();
}

async function loadDetail() {
	const id = Number(selectedPersonId.value);
	if (!Number.isInteger(id) || id <= 0) return;
	loading.value = true;
	try {
		detail.value = await service.base.person.personDetail({ personId: id });
	} catch (e: any) {
		ElMessage.error(e?.message || '加载主档详情失败');
		detail.value = null;
	} finally {
		loading.value = false;
	}
}

function close() {
	emit('update:modelValue', false);
}

async function unbind(row: any) {
	try {
		await ElMessageBox.confirm(
			`确认解绑「${row.identityTypeLabel}：${row.identityValueMasked}」（来源 ${sourceTableLabel(
				row.sourceTable
			)}#${row.sourceId}）？解绑后不会自动恢复。`,
			'确认解绑标识',
			{
				type: 'warning',
				confirmButtonText: '确认解绑',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	unbindingId.value = Number(row.id);
	try {
		const res: any = await service.base.person.unbindIdentity({
			identityId: Number(row.id),
			remark: remark.value || undefined
		});
		if (res?.ok) {
			ElMessage.success(res.alreadyGone ? '该标识已不存在，无需重复解绑' : '标识解绑成功');
			emit('done', { ...res, personId: selectedPersonId.value });
			await loadDetail();
		} else {
			ElMessage.error(res?.message || '解绑失败');
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '解绑失败');
	} finally {
		unbindingId.value = null;
	}
}
</script>

<style scoped>
.toolbar {
	display: flex;
	align-items: center;
	gap: 10px;
	margin-bottom: 12px;
	flex-wrap: wrap;
}
.target-text {
	font-weight: 600;
}
.remark-input {
	flex: 1;
	min-width: 180px;
}
.identity-table {
	margin-top: 12px;
}
.flag-tag {
	margin-right: 4px;
}
.text-muted {
	color: var(--el-text-color-secondary);
}
</style>
