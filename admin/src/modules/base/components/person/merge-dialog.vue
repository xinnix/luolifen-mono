<template>
	<el-dialog
		:model-value="modelValue"
		title="合并人员主档"
		width="680px"
		:close-on-click-modal="false"
		@update:model-value="emit('update:modelValue', $event)"
		@open="init">
		<el-alert
			type="warning"
			:closable="false"
			show-icon
			title="合并操作不可撤销，请确认源主档与保留主档"
			description="源主档的身份标识、后台账号、员工端账号、美导/美容师/C 端用户关联会迁移到目标主档，源主档标记为「已合并」；若身份标识存在占用冲突会被拒绝并列出。" />

		<el-form label-width="110px" class="dialog-form">
			<el-form-item label="源主档（被合并）" required>
				<person-select
					v-model="form.sourcePersonId"
					:initial-persons="initialPersons"
					:restrict-candidates="restrictCandidates"
					:placeholder="
						restrictCandidates ? '仅可选择当前冲突相关人员主档' : '选择需要被合并的人员主档'
					" />
			</el-form-item>
			<el-form-item label="目标主档（保留）" required>
				<person-select
					v-model="form.targetPersonId"
					:initial-persons="initialPersons"
					:restrict-candidates="restrictCandidates"
					:placeholder="
						restrictCandidates ? '仅可选择当前冲突相关人员主档' : '选择合并后保留的人员主档'
					" />
			</el-form-item>
			<el-form-item label="备注">
				<el-input
					v-model="form.remark"
					type="textarea"
					:rows="2"
					maxlength="200"
					show-word-limit
					placeholder="可填写合并原因 / 核对依据（写入审计日志）" />
			</el-form-item>
		</el-form>

		<el-alert
			v-if="conflictMessage"
			type="error"
			show-icon
			:closable="false"
			class="conflict-alert"
			:title="conflictMessage" />
		<el-table
			v-if="conflicts.length > 0"
			:data="conflicts"
			size="small"
			border
			class="conflict-table">
			<el-table-column label="冲突原因" min-width="150">
				<template #default="{ row }">
					<el-tag type="danger" size="small">
						{{ row.reason === 'DUPLICATE_ROW' ? '目标已存在同来源同键' : '标识已被其他主档占用' }}
					</el-tag>
				</template>
			</el-table-column>
			<el-table-column label="身份标识" min-width="170">
				<template #default="{ row }">
					{{ identityTypeLabel[row.identityType] || row.identityType }}：
					{{ maskIdentityValue(row.identityType, row.identityValue) }}
				</template>
			</el-table-column>
			<el-table-column label="来源" min-width="150">
				<template #default="{ row }">
					{{ sourceTableLabel(row.sourceTable) }}#{{ row.sourceId }}
				</template>
			</el-table-column>
			<el-table-column label="涉及主档" width="110">
				<template #default="{ row }">
					<el-tag
						v-for="id in row.personIds || []"
						:key="id"
						size="small"
						class="person-id-tag">
						#{{ id }}
					</el-tag>
				</template>
			</el-table-column>
			<el-table-column prop="detail" label="说明" min-width="180" show-overflow-tooltip />
		</el-table>

		<template #footer>
			<el-button @click="close">取消</el-button>
			<el-button type="primary" :loading="submitting" @click="submit">确认合并</el-button>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import PersonSelect from './person-select.vue';
import {
	IDENTITY_TYPE_LABEL,
	maskIdentityValue,
	sourceTableLabel,
	type PersonOption
} from '../../utils/person';

defineOptions({
	name: 'person-merge-dialog'
});

const props = withDefaults(
	defineProps<{
		modelValue: boolean;
		sourcePersonId?: number | null;
		targetPersonId?: number | null;
		initialPersons?: PersonOption[];
		/** 冲突解决上下文：源/目标仅限当前冲突涉及/候选主档 */
		restrictCandidates?: boolean;
	}>(),
	{
		sourcePersonId: null,
		targetPersonId: null,
		initialPersons: () => [],
		restrictCandidates: false
	}
);

const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'done', result: any): void;
}>();

const { service } = useCool();

const identityTypeLabel = IDENTITY_TYPE_LABEL;
const form = reactive<{
	sourcePersonId: number | null;
	targetPersonId: number | null;
	remark: string;
}>({
	sourcePersonId: null,
	targetPersonId: null,
	remark: ''
});
const submitting = ref(false);
const conflictMessage = ref('');
const conflicts = ref<any[]>([]);

function init() {
	form.sourcePersonId = props.sourcePersonId ? Number(props.sourcePersonId) : null;
	form.targetPersonId = props.targetPersonId ? Number(props.targetPersonId) : null;
	form.remark = '';
	conflictMessage.value = '';
	conflicts.value = [];
}

function close() {
	emit('update:modelValue', false);
}

async function submit() {
	const source = Number(form.sourcePersonId);
	const target = Number(form.targetPersonId);
	if (!Number.isInteger(source) || source <= 0) {
		ElMessage.warning('请选择源主档');
		return;
	}
	if (!Number.isInteger(target) || target <= 0) {
		ElMessage.warning('请选择目标主档');
		return;
	}
	if (source === target) {
		ElMessage.warning('不能将人员主档合并到自身');
		return;
	}
	conflictMessage.value = '';
	conflicts.value = [];
	try {
		await ElMessageBox.confirm(
			`确认将主档 #${source} 合并到保留主档 #${target}？合并后源主档不可恢复，名下标识与关联档案会迁移到目标主档。`,
			'确认合并',
			{
				type: 'warning',
				confirmButtonText: '确认合并',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	submitting.value = true;
	try {
		const res: any = await service.base.person.mergePersons({
			sourcePersonId: source,
			targetPersonId: target,
			remark: form.remark || undefined
		});
		if (res?.ok) {
			ElMessage.success(
				res.idempotent
					? res.message || '源主档已合并到目标主档，无需重复操作'
					: `合并成功：迁移身份标识 ${res.movedIdentities ?? 0} 条`
			);
			emit('done', res);
			close();
		} else {
			conflictMessage.value = res?.message || '身份标识存在冲突，合并被拒绝';
			conflicts.value = res?.conflicts || [];
			ElMessage.error(conflictMessage.value);
		}
	} catch (e: any) {
		conflictMessage.value = e?.message || '合并失败';
		ElMessage.error(conflictMessage.value);
	} finally {
		submitting.value = false;
	}
}
</script>

<style scoped>
.dialog-form {
	margin-top: 16px;
}
.conflict-alert {
	margin-bottom: 10px;
}
.conflict-table {
	margin-top: 6px;
}
.person-id-tag {
	margin-right: 4px;
}
</style>
