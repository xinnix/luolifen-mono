<template>
	<el-dialog
		:model-value="visible"
		title="新增下级"
		width="760px"
		:close-on-click-modal="false"
		destroy-on-close
		append-to-body
		@update:model-value="onVisibleChange"
		@open="init"
	>
		<!-- 顶部：当前上级信息 + 下级类型 -->
		<div class="parent-banner">
			<div class="parent-banner-row">
				<span class="banner-label">当前上级：</span>
				<el-tag :type="parentLevelTag" size="small">{{ parentLevelLabel }}</el-tag>
				<span class="parent-name">{{ parent?.name }}</span>
				<span v-if="parent?.dealerCode" class="parent-code">（{{ parent.dealerCode }}）</span>
			</div>
			<div class="parent-banner-row parent-banner-tip">
				<span class="banner-label">新增类型{{ isStoreLocked ? '（自动确定）' : '' }}：</span>
				<el-tag :type="childTypeTag" size="small" effect="plain">{{ childTypeLabel }}</el-tag>
			</div>
		</div>

		<el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
			<el-row :gutter="16">
				<el-col :span="12">
					<el-form-item label="编号" prop="dealerCode">
						<el-input
							v-model="form.dealerCode"
							placeholder="最多20个字符，只能包含英文、数字、英文符号“.”"
							clearable
						/>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="名称" prop="name">
						<el-input v-model="form.name" placeholder="请输入名称" clearable />
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="下级类型" prop="childType">
						<el-radio-group v-model="form.childType" :disabled="isStoreLocked">
							<el-radio value="dealer">区域经销商</el-radio>
							<el-radio value="store">门店</el-radio>
						</el-radio-group>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="省市区" prop="cityValue">
						<cl-distpicker v-model="form.cityValue" :props="{ clearable: true }" style="width: 100%" />
					</el-form-item>
				</el-col>
				<el-col :span="24">
					<el-form-item label="详细选址" prop="location">
						<map-picker
							v-model="form.location"
							v-model:address="form.address"
							height="240px"
							placeholder="点击选择位置"
						/>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="联系人" prop="contact">
						<el-input v-model="form.contact" placeholder="请输入联系人" clearable />
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="手机号" prop="phone">
						<el-input v-model="form.phone" maxlength="11" placeholder="用于创建登录账号" clearable />
					</el-form-item>
				</el-col>
				<el-col :span="24">
					<el-form-item label="代理品牌" prop="brandIds">
						<el-select
							v-model="form.brandIds"
							multiple
							clearable
							filterable
							placeholder="请选择代理品牌"
							style="width: 100%"
						>
							<el-option v-for="b in brandOptions" :key="b.value" :label="b.label" :value="b.value" />
						</el-select>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="抖音共管店" prop="isCoManaged">
						<el-radio-group v-model="form.isCoManaged">
							<el-radio :value="1">是</el-radio>
							<el-radio :value="0">否</el-radio>
						</el-radio-group>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="战略店" prop="isStrategicStore">
						<el-radio-group v-model="form.isStrategicStore">
							<el-radio :value="1">是</el-radio>
							<el-radio :value="0">否</el-radio>
						</el-radio-group>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="连锁店" prop="isChainStore">
						<el-radio-group v-model="form.isChainStore">
							<el-radio :value="1">是</el-radio>
							<el-radio :value="0">否</el-radio>
						</el-radio-group>
					</el-form-item>
				</el-col>
				<el-col v-if="form.isChainStore === 1" :span="12">
					<el-form-item label="连锁店名称" prop="chainStoreName">
						<el-input v-model="form.chainStoreName" placeholder="请输入连锁店名称" clearable />
					</el-form-item>
				</el-col>
			</el-row>
		</el-form>

		<template #footer>
			<el-button @click="close">取 消</el-button>
			<el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'dealer-add-child'
});

import { computed, reactive, ref, type PropType } from 'vue';
import { ElMessage, type FormRules } from 'element-plus';
import { useCool } from '/@/cool';
import MapPicker from './map-picker.vue';

const props = defineProps({
	visible: { type: Boolean, default: false },
	parent: { type: Object as PropType<any>, default: null }
});
const emit = defineEmits(['update:visible', 'success']);

const { service } = useCool();

// 级别文案与 tag 颜色：0 总部 / 1 区域 / 2 门店
const levelLabels = ['总部', '区域', '门店'];
const levelTags: ('success' | 'primary' | 'warning')[] = ['success', 'primary', 'warning'];

// 当前上级信息
const parentLevelLabel = computed(() => (props.parent ? levelLabels[props.parent.level] : ''));
const parentLevelTag = computed(() => (props.parent ? levelTags[props.parent.level] : undefined));

// 下级层级：始终为上级层级 + 1（深度，后端按 parentId 自动计算，保持一致）
const childLevel = computed(() => (props.parent ? Number(props.parent.level) + 1 : 0));

const brandList = ref<any[]>([]);
// 代理品牌默认限制为上级经销商的代理品牌；上级无品牌时回退到全部启用品牌
const brandOptions = computed(() => {
	const opts = brandList.value.map((x: any) => ({ label: x.name, value: Number(x.id) }));
	const parentBrandIds = getBrandIds(props.parent?.brandIds).map(Number);
	if (parentBrandIds.length > 0) {
		const filtered = opts.filter((x: any) => parentBrandIds.includes(x.value));
		if (filtered.length > 0) return filtered;
	}
	return opts;
});

const formRef = ref();
const submitting = ref(false);

const form = reactive({
	dealerCode: '',
	name: '',
	contact: '',
	phone: '',
	// 地址文本：由 map-picker 的地址框双向同步（选点逆地理回填 / 手输定位）
	address: '',
	brandIds: [] as number[],
	cityValue: [] as string[],
	location: null as any,
	childType: 'dealer' as 'dealer' | 'store',
	isCoManaged: 0,
	isStrategicStore: 0,
	isChainStore: 0,
	chainStoreName: ''
});

// 下级类型：区域经销商（level 1）下只能新增门店（自动确定）；总部（level 0）可自行选择区域经销商或直属门店
const isStoreLocked = computed(() => props.parent?.level === 1);
const childIsStore = computed(() => form.childType === 'store');
const childTypeLabel = computed(() => (form.childType === 'store' ? '门店' : '区域经销商'));
const childTypeTag = computed(() => (form.childType === 'store' ? 'warning' : 'primary'));

const rules: FormRules = {
	dealerCode: [{ required: true, message: '请输入经销商编号', trigger: 'blur' }],
	name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
	cityValue: [{ required: true, message: '请选择省市区', trigger: 'change' }],
	location: [{ required: true, message: '请在地图上选择详细位置', trigger: 'change' }],
	contact: [{ required: true, message: '请输入联系人', trigger: 'blur' }],
	phone: [
		{ required: true, message: '请输入手机号', trigger: 'blur' },
		{ pattern: /^1[3456789]\d{9}$/, message: '手机号格式错误', trigger: 'blur' }
	],
	brandIds: [{ required: true, type: 'array', message: '请选择代理品牌', trigger: 'change' }]
};

function getBrandIds(brandIds: any): string[] {
	if (!brandIds) return [];
	if (Array.isArray(brandIds)) return brandIds;
	return String(brandIds)
		.split(',')
		.filter((x: string) => x);
}

// 弹窗打开时加载品牌并重置表单
async function init() {
	reset();
	try {
		brandList.value = await service.brand.brand.list({ status: 1 });
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

function reset() {
	form.dealerCode = '';
	form.name = '';
	form.contact = '';
	form.phone = '';
	form.address = '';
	form.brandIds = [];
	form.cityValue = [];
	form.location = null;
	form.childType = props.parent?.level === 1 ? 'store' : 'dealer';
	form.isCoManaged = 0;
	form.isStrategicStore = 0;
	form.isChainStore = 0;
	form.chainStoreName = '';
	submitting.value = false;
	formRef.value?.clearValidate?.();
}

function onVisibleChange(val: boolean) {
	emit('update:visible', val);
}

function close() {
	emit('update:visible', false);
}

async function submit() {
	try {
		await formRef.value.validate();
	} catch {
		return;
	}

	if (!form.cityValue || form.cityValue.length < 3) {
		ElMessage.warning('请选择完整的省市区信息');
		return;
	}
	if (!form.location || form.location.lng == null || form.location.lat == null) {
		ElMessage.warning('请在地图上选择详细位置');
		return;
	}

	const data: any = {
		dealerCode: form.dealerCode.trim(),
		name: form.name.trim(),
		province: form.cityValue[0],
		city: form.cityValue[1],
		district: form.cityValue[2],
		address: form.address.trim() || form.location.address || form.name.trim(),
		coordinates: [form.location.lat, form.location.lng],
		contact: form.contact.trim(),
		phone: form.phone.trim(),
		brandIds: form.brandIds.join(','),
		status: 1,
		parentId: props.parent.id,
		level: childLevel.value,
		isStore: childIsStore.value ? 1 : 0,
		isCoManaged: form.isCoManaged,
		isStrategicStore: form.isStrategicStore,
		isChainStore: form.isChainStore,
		chainStoreName: form.chainStoreName.trim()
	};

	submitting.value = true;
	try {
		await service.dealer.dealer.add(data);
		ElMessage.success('创建成功');
		emit('success');
		close();
	} catch (e: any) {
		ElMessage.error(e.message || '创建失败');
	} finally {
		submitting.value = false;
	}
}
</script>

<style scoped>
.parent-banner {
	background: #f5f7fa;
	border: 1px solid var(--el-border-color-lighter);
	border-radius: 4px;
	padding: 10px 14px;
	margin-bottom: 18px;
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.parent-banner-row {
	display: flex;
	align-items: center;
	gap: 8px;
	font-size: 13px;
	color: var(--el-text-color-regular);
}

.banner-label {
	color: var(--el-text-color-secondary);
	flex-shrink: 0;
}

.parent-name {
	font-weight: 600;
	color: var(--el-text-color-primary);
}

.parent-code {
	color: var(--el-text-color-secondary);
}
</style>
