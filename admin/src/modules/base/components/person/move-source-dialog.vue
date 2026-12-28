<template>
	<el-dialog
		:model-value="modelValue"
		title="改挂源表行"
		width="620px"
		:close-on-click-modal="false"
		@update:model-value="emit('update:modelValue', $event)"
		@open="init">
		<el-descriptions :column="2" size="small" border class="source-desc">
			<el-descriptions-item label="来源表">
				{{ sourceTableLabel(sourceTable) }}
			</el-descriptions-item>
			<el-descriptions-item label="来源行 ID">#{{ sourceId }}</el-descriptions-item>
			<el-descriptions-item label="来源行名称">{{ sourceName || '-' }}</el-descriptions-item>
			<el-descriptions-item label="来源行手机号">{{ phoneMasked || '-' }}</el-descriptions-item>
			<el-descriptions-item label="当前挂接主档" :span="2">
				<el-tag v-if="currentPersonId" type="info" size="small">#{{ currentPersonId }}</el-tag>
				<span v-else class="text-muted">未挂接人员主档</span>
			</el-descriptions-item>
		</el-descriptions>

		<el-form label-width="110px" class="dialog-form">
			<el-form-item label="改挂方式" required>
				<el-radio-group v-model="form.mode">
					<el-radio value="existing">指定已有人员主档</el-radio>
					<el-radio value="createNew">新建人员主档</el-radio>
				</el-radio-group>
			</el-form-item>

			<template v-if="form.mode === 'existing'">
				<el-form-item label="目标主档" required>
					<person-select
						v-model="form.targetPersonId"
						:initial-persons="initialPersons"
						:restrict-candidates="restrictCandidates"
						:placeholder="
							restrictCandidates
								? '仅可选择当前冲突相关人员主档'
								: '输入姓名或手机号搜索目标人员主档'
						" />
					<div v-if="form.targetPersonId && form.targetPersonId === currentPersonId" class="form-tip tip-warning">
						目标主档与当前挂接主档一致，提交后将不会产生变更（幂等）。
					</div>
					<div
						v-if="restrictCandidates && initialPersons.length === 0"
						class="form-tip tip-warning">
						当前冲突暂无可选人员主档，请改用「新建人员主档」。
					</div>
				</el-form-item>
			</template>

			<template v-else>
				<el-form-item label="新主档姓名">
					<el-input v-model="form.newName" maxlength="64" placeholder="留空则沿用来源行名称" />
				</el-form-item>
				<el-form-item label="新主档手机号">
					<el-input
						v-model="form.newPhone"
						maxlength="20"
						placeholder="留空则沿用来源行手机号"
						clearable />
				</el-form-item>
				<el-form-item label="新主档备注">
					<el-input v-model="form.newRemark" maxlength="200" placeholder="可选" />
				</el-form-item>
			</template>

			<el-form-item label="操作备注">
				<el-input
					v-model="form.remark"
					type="textarea"
					:rows="2"
					maxlength="200"
					show-word-limit
					placeholder="可填写改挂原因 / 核对依据（写入审计日志）" />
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
				<template #default>
					<el-tag type="danger" size="small">标识已被其他主档占用</el-tag>
				</template>
			</el-table-column>
			<el-table-column label="身份标识" min-width="170">
				<template #default="{ row }">
					{{ identityTypeLabel[row.identityType] || row.identityType }}：
					{{ maskIdentityValue(row.identityType, row.identityValue) }}
				</template>
			</el-table-column>
			<el-table-column label="占用主档" width="110">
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
			<el-table-column prop="detail" label="说明" min-width="190" show-overflow-tooltip />
		</el-table>

		<template #footer>
			<el-button @click="close">取消</el-button>
			<el-button type="primary" :loading="submitting" @click="submit">确认改挂</el-button>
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
	name: 'person-move-source-dialog'
});

const props = withDefaults(
	defineProps<{
		modelValue: boolean;
		sourceTable: string;
		sourceId?: number | null;
		sourceName?: string;
		phoneMasked?: string;
		currentPersonId?: number | null;
		candidatePersonIds?: number[];
		initialPersons?: PersonOption[];
		/** 冲突解决上下文：目标主档仅限当前冲突涉及/候选主档 */
		restrictCandidates?: boolean;
	}>(),
	{
		sourceId: null,
		sourceName: '',
		phoneMasked: '',
		currentPersonId: null,
		candidatePersonIds: () => [],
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
	mode: 'existing' | 'createNew';
	targetPersonId: number | null;
	newName: string;
	newPhone: string;
	newRemark: string;
	remark: string;
}>({
	mode: 'existing',
	targetPersonId: null,
	newName: '',
	newPhone: '',
	newRemark: '',
	remark: ''
});
const submitting = ref(false);
const conflictMessage = ref('');
const conflicts = ref<any[]>([]);

function init() {
	const current = props.currentPersonId ? Number(props.currentPersonId) : null;
	const candidate = (props.candidatePersonIds || [])
		.map(Number)
		.find(id => Number.isInteger(id) && id > 0 && id !== current);
	form.mode = 'existing';
	form.targetPersonId = candidate ?? null;
	form.newName = props.sourceName || '';
	form.newPhone = '';
	form.newRemark = '';
	form.remark = '';
	conflictMessage.value = '';
	conflicts.value = [];
}

function close() {
	emit('update:modelValue', false);
}

async function submit() {
	if (!Number.isInteger(Number(props.sourceId)) || Number(props.sourceId) <= 0) {
		ElMessage.warning('来源表行不合法');
		return;
	}
	if (form.mode === 'existing') {
		if (!Number.isInteger(Number(form.targetPersonId)) || Number(form.targetPersonId) <= 0) {
			ElMessage.warning('请选择目标人员主档');
			return;
		}
	}
	const phone = String(form.newPhone || '').trim();
	if (form.mode === 'createNew' && phone && !/^1\d{10}$/.test(phone)) {
		ElMessage.warning('手机号需为 11 位规范手机号');
		return;
	}
	conflictMessage.value = '';
	conflicts.value = [];
	const sourceText = `${sourceTableLabel(props.sourceTable)} #${props.sourceId}${
		props.sourceName ? ' ' + props.sourceName : ''
	}`;
	const targetText =
		form.mode === 'existing'
			? `指定主档 #${form.targetPersonId}`
			: `新建人员主档${form.newName ? '（' + form.newName + '）' : ''}`;
	try {
		await ElMessageBox.confirm(
			`确认将 ${sourceText} 改挂到 ${targetText}？该行已有身份标识会一并迁移到目标主档。`,
			'确认改挂',
			{
				type: 'warning',
				confirmButtonText: '确认改挂',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	submitting.value = true;
	try {
		const remark = form.remark || undefined;
		const payload: any = {
			sourceTable: props.sourceTable,
			sourceId: Number(props.sourceId),
			remark
		};
		if (form.mode === 'existing') {
			payload.personId = Number(form.targetPersonId);
		} else {
			payload.createNew = {
				name: form.newName || undefined,
				phone: phone || undefined,
				remark: form.newRemark || remark
			};
		}
		const res: any = await service.base.person.moveSourceRow(payload);
		if (res?.ok) {
			ElMessage.success(
				res.idempotent
					? '来源行已挂接目标主档，无需重复操作'
					: res.createdPerson
					? `已改挂并新建主档 #${res.toPersonId}`
					: `改挂成功：${sourceText} → 主档 #${res.toPersonId}`
			);
			emit('done', res);
			close();
		} else {
			conflictMessage.value = res?.message || '身份标识存在冲突，改挂被拒绝';
			conflicts.value = res?.conflicts || [];
			ElMessage.error(conflictMessage.value);
		}
	} catch (e: any) {
		conflictMessage.value = e?.message || '改挂失败';
		ElMessage.error(conflictMessage.value);
	} finally {
		submitting.value = false;
	}
}
</script>

<style scoped>
.source-desc {
	margin-bottom: 14px;
}
.dialog-form {
	margin-top: 4px;
}
.text-muted {
	color: var(--el-text-color-secondary);
}
.tip-warning {
	color: var(--el-color-warning);
}
.form-tip {
	width: 100%;
	margin-top: 4px;
	font-size: 12px;
	line-height: 1.5;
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
