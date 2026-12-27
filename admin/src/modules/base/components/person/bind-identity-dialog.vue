<template>
	<el-dialog
		:model-value="modelValue"
		:title="`绑定身份标识${personId ? ' · 主档 #' + personId : ''}`"
		width="600px"
		:close-on-click-modal="false"
		@update:model-value="emit('update:modelValue', $event)"
		@open="init">
		<el-alert
			type="info"
			:closable="false"
			show-icon
			title="同一身份标识全库只能绑定一个人员主档"
			description="若该标识已被其他主档占用会拒绝并列出占用记录；可改用「合并主档」或先解绑错误标识。" />

		<el-form label-width="110px" class="dialog-form">
			<el-form-item label="目标主档">
				<span class="target-text">#{{ personId }} {{ personLabel }}</span>
			</el-form-item>
			<el-form-item label="标识类型" required>
				<el-select v-model="form.identityType" style="width: 100%" @change="onTypeChange">
					<el-option
						v-for="item in identityTypeOptions"
						:key="item.value"
						:label="item.label"
						:value="item.value" />
				</el-select>
			</el-form-item>
			<el-form-item label="标识值" required>
				<el-input
					v-model="form.identityValue"
					:placeholder="valuePlaceholder"
					clearable
					maxlength="128" />
			</el-form-item>
			<el-form-item label="来源表">
				<el-select v-model="form.sourceTable" style="width: 100%">
					<el-option
						v-for="item in sourceTableOptions"
						:key="item.value"
						:label="item.label"
						:value="item.value" />
				</el-select>
				<div class="form-tip">
					人工补录标识默认来源 manual；若标识来自某条源表记录，请选择对应来源表并填写行 ID。
				</div>
			</el-form-item>
			<el-form-item v-if="form.sourceTable !== 'manual'" label="来源行 ID" required>
				<el-input-number v-model="form.sourceId" :min="1" :precision="0" controls-position="right" />
			</el-form-item>
			<el-form-item label="标记选项">
				<el-checkbox v-model="form.verified">已核实（verified）</el-checkbox>
				<el-checkbox v-model="form.isShared">公用标识（isShared）</el-checkbox>
			</el-form-item>
			<el-form-item label="备注">
				<el-input
					v-model="form.remark"
					type="textarea"
					:rows="2"
					maxlength="200"
					show-word-limit
					placeholder="可填写核对依据（写入审计日志）" />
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
			<el-table-column label="占用主档" width="100">
				<template #default="{ row }">#{{ row.personId }}</template>
			</el-table-column>
			<el-table-column label="标识" min-width="170">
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
			<el-table-column label="是否已验证" width="100" align="center">
				<template #default="{ row }">
					<el-tag :type="Number(row.verified) ? 'success' : 'warning'" size="small">
						{{ Number(row.verified) ? '已验证' : '未验证' }}
					</el-tag>
				</template>
			</el-table-column>
		</el-table>

		<template #footer>
			<el-button @click="close">取消</el-button>
			<el-button type="primary" :loading="submitting" @click="submit">确认绑定</el-button>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import {
	IDENTITY_TYPE_LABEL,
	IDENTITY_TYPE_OPTIONS,
	SOURCE_TABLE_OPTIONS,
	maskIdentityValue,
	sourceTableLabel
} from '../../utils/person';

defineOptions({
	name: 'person-bind-identity-dialog'
});

const props = withDefaults(
	defineProps<{
		modelValue: boolean;
		personId?: number | null;
		personLabel?: string;
		defaultIdentityType?: string;
		defaultIdentityValue?: string;
	}>(),
	{
		personId: null,
		personLabel: '',
		defaultIdentityType: 'phone',
		defaultIdentityValue: ''
	}
);

const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'done', result: any): void;
}>();

const { service } = useCool();
const identityTypeLabel = IDENTITY_TYPE_LABEL;
const identityTypeOptions = IDENTITY_TYPE_OPTIONS;
const sourceTableOptions = SOURCE_TABLE_OPTIONS;

const form = reactive<{
	identityType: string;
	identityValue: string;
	sourceTable: string;
	sourceId: number | undefined;
	verified: boolean;
	isShared: boolean;
	remark: string;
}>({
	identityType: 'phone',
	identityValue: '',
	sourceTable: 'manual',
	sourceId: undefined,
	verified: true,
	isShared: false,
	remark: ''
});
const submitting = ref(false);
const conflictMessage = ref('');
const conflicts = ref<any[]>([]);

const valuePlaceholder = computed(() => {
	if (form.identityType === 'phone') return '请输入 11 位手机号';
	if (form.identityType === 'wecom_userid') return '请输入企业微信 userid';
	if (form.identityType === 'unionid') return '请输入微信 unionid（真实值）';
	return '请输入 openid';
});

function init() {
	form.identityType = props.defaultIdentityType || 'phone';
	form.identityValue = props.defaultIdentityValue || '';
	form.sourceTable = 'manual';
	form.sourceId = undefined;
	form.verified = true;
	form.isShared = false;
	form.remark = '';
	conflictMessage.value = '';
	conflicts.value = [];
}

function onTypeChange() {
	form.identityValue = '';
}

function close() {
	emit('update:modelValue', false);
}

async function submit() {
	const personId = Number(props.personId);
	if (!Number.isInteger(personId) || personId <= 0) {
		ElMessage.warning('目标人员主档不合法');
		return;
	}
	const value = String(form.identityValue || '').trim();
	if (!value) {
		ElMessage.warning('请填写标识值');
		return;
	}
	if (form.identityType === 'phone' && !/^1\d{10}$/.test(value)) {
		ElMessage.warning('手机号需为 11 位规范手机号');
		return;
	}
	if (form.sourceTable !== 'manual') {
		const sid = Number(form.sourceId);
		if (!Number.isInteger(sid) || sid <= 0) {
			ElMessage.warning('请填写来源表行 ID');
			return;
		}
	}
	conflictMessage.value = '';
	conflicts.value = [];
	const displayValue = maskIdentityValue(form.identityType, value);
	try {
		await ElMessageBox.confirm(
			`确认将「${identityTypeLabel[form.identityType] || form.identityType}：${displayValue}」绑定到主档 #${personId}？`,
			'确认绑定标识',
			{
				type: 'warning',
				confirmButtonText: '确认绑定',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	submitting.value = true;
	try {
		const res: any = await service.base.person.bindIdentityManual({
			personId,
			identityType: form.identityType,
			identityValue: value,
			sourceTable: form.sourceTable,
			sourceId: form.sourceTable === 'manual' ? 0 : Number(form.sourceId),
			verified: form.verified ? 1 : 0,
			isShared: form.isShared ? 1 : 0,
			remark: form.remark || undefined
		});
		if (res?.ok) {
			ElMessage.success(res.idempotent ? '该标识已绑定到目标主档，无需重复操作' : '标识绑定成功');
			emit('done', res);
			close();
		} else {
			conflictMessage.value = res?.message || '身份标识已被其他人员主档占用';
			conflicts.value = res?.conflicts || [];
			ElMessage.error(conflictMessage.value);
		}
	} catch (e: any) {
		conflictMessage.value = e?.message || '绑定失败';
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
.target-text {
	font-weight: 600;
}
.form-tip {
	width: 100%;
	margin-top: 4px;
	font-size: 12px;
	line-height: 1.5;
	color: var(--el-text-color-secondary);
}
.conflict-alert {
	margin-bottom: 10px;
}
.conflict-table {
	margin-top: 6px;
}
</style>
