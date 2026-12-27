<template>
	<el-dialog
		:model-value="modelValue"
		title="公用号设置"
		width="520px"
		:close-on-click-modal="false"
		@update:model-value="emit('update:modelValue', $event)"
		@open="init">
		<el-alert
			type="info"
			:closable="false"
			show-icon
			title="公用号不参与自动认领"
			description="标记为公用号后，同手机号的其余人员主档及 phone 身份标识会一并标记 isShared=1；恢复为个人号同理。" />

		<el-form label-width="110px" class="dialog-form">
			<el-form-item label="人员主档" required>
				<el-select
					v-if="personList.length > 1"
					:model-value="selectedPersonId ?? undefined" @update:model-value="selectedPersonId = $event"
					style="width: 100%"
					placeholder="选择人员主档">
					<el-option
						v-for="p in personList"
						:key="p.personId"
						:label="personOptionText(p)"
						:value="p.personId" />
				</el-select>
				<span v-else-if="currentPerson" class="target-text">{{ personOptionText(currentPerson) }}</span>
				<span v-else class="text-muted">未指定人员主档</span>
			</el-form-item>
			<el-form-item v-if="currentPerson" label="手机号">
				{{ currentPerson.phoneMasked || '无可用手机号' }}
				<el-tag
					v-if="currentPerson.phoneKind"
					:type="phoneKindTag(currentPerson.phoneKind)"
					size="small"
					class="kind-tag">
					{{ PHONE_KIND_LABEL[currentPerson.phoneKind] || currentPerson.phoneKind }}
				</el-tag>
			</el-form-item>
			<el-form-item label="设置" required>
				<el-radio-group v-model="shared">
					<el-radio :value="true">标记为公用号（shared）</el-radio>
					<el-radio :value="false">恢复为个人号（personal）</el-radio>
				</el-radio-group>
			</el-form-item>
			<el-form-item label="备注">
				<el-input
					v-model="remark"
					type="textarea"
					:rows="2"
					maxlength="200"
					show-word-limit
					placeholder="可填写判定依据（写入审计日志）" />
			</el-form-item>
		</el-form>

		<el-alert
			v-if="currentPerson && !currentPerson.phoneMasked"
			type="warning"
			show-icon
			:closable="false"
			title="该主档没有可用手机号，不能设置公用号" />

		<template #footer>
			<el-button @click="close">取消</el-button>
			<el-button
				type="primary"
				:loading="submitting"
				:disabled="!currentPerson || !currentPerson.phoneMasked"
				@click="submit">
				确认设置
			</el-button>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import {
	PHONE_KIND_LABEL,
	phoneKindTag,
	personBrief,
	type PersonOption
} from '../../utils/person';

defineOptions({
	name: 'person-phone-shared-dialog'
});

const props = withDefaults(
	defineProps<{
		modelValue: boolean;
		personId?: number | null;
		persons?: PersonOption[];
		defaultShared?: boolean | null;
	}>(),
	{
		personId: null,
		persons: () => [],
		defaultShared: null
	}
);

const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'done', result: any): void;
}>();

const { service } = useCool();

const selectedPersonId = ref<number | null>(null);
const shared = ref(true);
const remark = ref('');
const submitting = ref(false);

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

const currentPerson = computed<PersonOption | undefined>(() =>
	personList.value.find(p => Number(p.personId) === Number(selectedPersonId.value))
);

function personOptionText(p: PersonOption): string {
	return personBrief(p);
}

function init() {
	const first = personList.value[0];
	selectedPersonId.value = props.personId
		? Number(props.personId)
		: first
		? Number(first.personId)
		: null;
	const current = personList.value.find(p => Number(p.personId) === Number(selectedPersonId.value));
	if (props.defaultShared !== null && props.defaultShared !== undefined) {
		shared.value = Boolean(props.defaultShared);
	} else {
		shared.value = current?.phoneKind !== 'shared';
	}
	remark.value = '';
}

function close() {
	emit('update:modelValue', false);
}

async function submit() {
	const personId = Number(selectedPersonId.value);
	if (!Number.isInteger(personId) || personId <= 0) {
		ElMessage.warning('请选择人员主档');
		return;
	}
	const actionText = shared.value ? '标记为公用号' : '恢复为个人号';
	try {
		await ElMessageBox.confirm(
			`确认将主档 #${personId}（${currentPerson.value?.phoneMasked || ''}）${actionText}？同手机号的其余主档与身份标识会同步更新。`,
			'确认公用号设置',
			{
				type: 'warning',
				confirmButtonText: '确认',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	submitting.value = true;
	try {
		const res: any = await service.base.person.setPhoneShared({
			personId,
			shared: shared.value,
			remark: remark.value || undefined
		});
		if (res?.ok) {
			ElMessage.success(
				res.changed
					? `已${actionText}：更新主档 ${res.updatedPersonIds?.length ?? 0} 个、标识 ${
							res.updatedIdentityIds?.length ?? 0
					  } 条`
					: `该手机号已是${shared.value ? '公用号' : '个人号'}，无需重复操作`
			);
			emit('done', res);
			close();
		} else {
			ElMessage.error(res?.message || '设置失败');
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '设置失败');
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
.text-muted {
	color: var(--el-text-color-secondary);
}
.kind-tag {
	margin-left: 6px;
}
</style>
