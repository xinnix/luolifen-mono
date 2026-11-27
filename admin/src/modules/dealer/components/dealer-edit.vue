<template>
	<el-dialog
		:model-value="visible"
		title="编辑经销商"
		width="760px"
		:close-on-click-modal="false"
		destroy-on-close
		append-to-body
		@update:model-value="onVisibleChange"
		@open="init"
	>
		<!-- 顶部：当前经销商信息 -->
		<div class="parent-banner">
			<div class="parent-banner-row">
				<span class="banner-label">当前经销商：</span>
				<el-tag :type="levelTag" size="small">{{ levelLabel }}</el-tag>
				<span class="parent-name">{{ dealer?.name }}</span>
				<span v-if="dealer?.dealerCode" class="parent-code">（{{ dealer.dealerCode }}）</span>
			</div>
			<div class="parent-banner-row parent-banner-tip">
				<span class="banner-label">上级经销商：</span>
				<el-tag
					:type="parentTag"
					size="small"
					effect="plain"
				>{{ parentLabel }}</el-tag>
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
				<el-col v-if="form.level !== 0" :span="12">
					<el-form-item label="上级" prop="parentId">
						<el-tree-select
							v-model="form.parentId"
							lazy
							:data="parentTreeData"
							:load="loadDealerTreeLazy"
							node-key="id"
							:props="{ isLeaf: 'isLeaf', label: 'label' }"
							:cache-data="dealerTreeCacheData"
							filterable
							check-strictly
							clearable
							highlight-current
							placeholder="搜索或展开选择上级经销商（不含自身及下级）"
							style="width: 100%"
						/>
					</el-form-item>
				</el-col>
				<el-col :span="12">
					<el-form-item label="类型" prop="isStore">
						<el-radio-group v-model="form.isStore">
							<el-radio :value="0">区域经销商</el-radio>
							<el-radio :value="1">门店</el-radio>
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
						<el-input v-model="form.phone" maxlength="11" placeholder="手机号" clearable />
					</el-form-item>
				</el-col>
				<el-col :span="12">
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
					<el-form-item label="状态" prop="status">
						<el-radio-group v-model="form.status">
							<el-radio :value="1">启用</el-radio>
							<el-radio :value="0">禁用</el-radio>
						</el-radio-group>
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
	name: 'dealer-edit'
});

import { computed, reactive, ref, type PropType } from 'vue';
import { ElMessage, type FormRules } from 'element-plus';
import { useCool } from '/@/cool';
import MapPicker from './map-picker.vue';

const props = defineProps({
	visible: { type: Boolean, default: false },
	// 当前编辑的经销商（表格行数据）
	dealer: { type: Object as PropType<any>, default: null },
	// 当前筛选品牌（用于上级树按品牌过滤，可空）
	brandId: { type: Number, default: null }
});
const emit = defineEmits(['update:visible', 'success']);

const { service } = useCool();

// 级别文案与 tag 颜色：0 总部 / 1 区域 / 2 门店
const levelLabels = ['总部', '区域', '门店'];
const levelTags: ('success' | 'primary' | 'warning')[] = ['success', 'primary', 'warning'];

const levelLabel = computed(() => (props.dealer ? levelLabels[props.dealer.level] : ''));
const levelTag = computed(() => (props.dealer ? levelTags[props.dealer.level] : undefined));

// 上级展示：跟随上级选择器联动，优先展示树中已加载节点名称
const currentParentName = ref('');
const parentLabel = computed(() => {
	if (!form.parentId) return '无（总部）';
	const cached = dealerTreeCacheData.value.find(d => d.id === form.parentId);
	return cached?.label || currentParentName.value || `ID:${form.parentId}`;
});
const parentTag = computed(() => (form.parentId ? 'primary' : 'success'));

const brandList = ref<any[]>([]);
// 代理品牌选项：编辑时可在全部启用品牌中调整（与原 upsert 行为一致）
const brandOptions = computed(() => {
	return brandList.value.map((x: any) => ({ label: x.name, value: Number(x.id) }));
});

// 上级树相关
const parentTreeData = ref<any[]>([]);
const dealerTreeCacheData = ref<any[]>([]);
// 不可选作上级的节点：自身 + 所有下级，防止成环
const forbiddenIds = ref<Set<number>>(new Set());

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
	parentId: null as number | null,
	isStore: 0,
	status: 1,
	isCoManaged: 0,
	isStrategicStore: 0,
	isChainStore: 0,
	chainStoreName: '',
	level: 0
});

const rules: FormRules = {
	dealerCode: [{ required: true, message: '请输入经销商编号', trigger: 'blur' }],
	name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
	brandIds: [{ required: true, type: 'array', message: '请选择代理品牌', trigger: 'change' }],
	phone: [
		{
			validator: (rule, value, callback) => {
				if (!value) return callback();
				if (!/^1[3456789]\d{9}$/.test(value)) {
					callback(new Error('手机号格式错误'));
					return;
				}
				callback();
			},
			trigger: 'blur'
		}
	]
};

function getBrandIds(brandIds: any): string[] {
	if (!brandIds) return [];
	if (Array.isArray(brandIds)) return brandIds;
	return String(brandIds)
		.split(',')
		.filter((x: string) => x);
}

// 兼容字符串与数组两种 coordinates 格式
// 历史数据存在全角逗号（如"26.21，119.53"）与逗号后带空格的写法，统一兼容
function parseCoordinates(coordinates: any): [number, number] | null {
	if (!coordinates) return null;
	const str = Array.isArray(coordinates)
		? coordinates.join(',')
		: String(coordinates);
	const arr = str
		.split(/[,，]/)
		.map((s: string) => s.trim())
		.filter((s: string) => s !== '');
	if (arr.length >= 2 && !isNaN(Number(arr[0])) && !isNaN(Number(arr[1]))) {
		return [Number(arr[0]), Number(arr[1])];
	}
	return null;
}

// 弹窗打开时加载品牌、预填表单、加载上级树缓存与禁用节点
async function init() {
	if (!props.dealer) return;

	const dealer = props.dealer;

	// 1. 预填表单
	form.dealerCode = dealer.dealerCode || '';
	form.name = dealer.name || '';
	form.contact = dealer.contact || '';
	form.phone = dealer.phone || '';
	form.address = dealer.address || dealer.detailAddress || '';
	form.brandIds = getBrandIds(dealer.brandIds).map(Number);
	// trim 兜底：历史导入数据的省份可能带前导制表符（如 "\t宁夏回族自治区"），
	// 不 trim 会导致 cl-distpicker 按名称精确匹配失败、省市区回显为空
	form.cityValue = [dealer.province, dealer.city, dealer.district]
		.map((x: any) => (typeof x === 'string' ? x.trim() : x))
		.filter(Boolean);
	form.parentId = dealer.parentId || null;
	form.isStore = dealer.isStore === 1 ? 1 : 0;
	form.status = dealer.status === 0 ? 0 : 1;
	form.isCoManaged = dealer.isCoManaged === 1 ? 1 : 0;
	form.isStrategicStore = dealer.isStrategicStore === 1 ? 1 : 0;
	form.isChainStore = dealer.isChainStore === 1 ? 1 : 0;
	form.chainStoreName = dealer.chainStoreName || '';
	form.level = Number(dealer.level) || 0;

	// 地图选址：优先使用经纬度（坐标统一存为 [纬度, 经度]）
	const coord = parseCoordinates(dealer.coordinates);
	if (coord) {
		form.location = {
			lat: coord[0],
			lng: coord[1],
			address: dealer.address || dealer.detailAddress || ''
		};
	} else {
		form.location = null;
	}

	// 2. 加载品牌
	try {
		brandList.value = await service.brand.brand.list({ status: 1 });
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}

	// 3. 加载自身 + 全部下级，作为不可选的上级节点
	forbiddenIds.value = new Set([dealer.id]);
	try {
		const children = await service.dealer.dealer.getChildrenDealers({ dealerId: dealer.id });
		if (Array.isArray(children)) {
			children.forEach((id: number) => forbiddenIds.value.add(id));
		}
	} catch (error) {
		console.error('加载下级经销商失败:', error);
	}

	// 4. 预缓存当前上级信息，使 el-tree-select 能正确显示选中名称
	dealerTreeCacheData.value = [];
	currentParentName.value = '';
	if (dealer.parentId) {
		try {
			const parent = await service.dealer.dealer.info({ id: dealer.parentId });
			if (parent) {
				currentParentName.value = parent.name || '';
				dealerTreeCacheData.value.push({
					id: parent.id,
					label: parent.name,
					value: parent.id
				});
			}
		} catch (_) {
			// 上级可能已被删除，忽略
		}
	}

	submitting.value = false;
	formRef.value?.clearValidate?.();
}

/**
 * 上级经销商树懒加载（el-tree-select 使用）
 * 只在当前选中品牌的经销商范围内加载，并排除自身及下级
 */
async function loadDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
	try {
		const params: Record<string, any> = {};
		if (node.level > 0) {
			params.parentId = node.data.id;
		}
		if (props.brandId) {
			params.brandId = props.brandId;
		}
		const res = await service.dealer.dealer.list(params);
		let children = (res || []).map((d: any) => ({
			id: d.id,
			label: d.name,
			value: d.id,
			brandIds: d.brandIds,
			parentId: d.parentId,
			level: d.level,
			isLeaf: d.level >= 2 || d.isStore === 1
		}));
		// 根节点：后端不传 parentId 时可能返回所有层级，只保留 level=0 的顶层节点
		if (node.level === 0) {
			children = children.filter(d => d.level === 0);
		}
		// 排除自身及下级，防止将节点挂到自己的子孙下形成环
		children = children.filter(d => !forbiddenIds.value.has(d.id));
		// 缓存已加载节点，使 el-tree-select 能正确显示选中节点名称
		children.forEach(c => {
			if (!dealerTreeCacheData.value.some(d => d.id === c.id)) {
				dealerTreeCacheData.value.push(c);
			}
		});
		resolve(children);
	} catch (error) {
		console.error('加载上级经销商树子节点失败:', error);
		resolve([]);
	}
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

	const dealer = props.dealer;
	const data: any = {
		id: dealer.id,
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
		isStore: form.isStore,
		status: form.status,
		isCoManaged: form.isCoManaged,
		isStrategicStore: form.isStrategicStore,
		isChainStore: form.isChainStore,
		chainStoreName: form.chainStoreName.trim()
	};

	// 仅当上级实际发生变化时才提交 parentId：
	// 服务端 update 只要收到 parentId 就会触发 level 连锁重算，
	// 未变更也提交会对根节点误触发 cascadeLevelUp，导致子孙 level 被错误上提
	const originalParentId = dealer.parentId || null;
	const newParentId = form.parentId || null;
	if (newParentId !== originalParentId) {
		// null 表示提升为总部（根节点）
		data.parentId = newParentId;
	}

	submitting.value = true;
	try {
		await service.dealer.dealer.update(data);
		ElMessage.success('保存成功');
		emit('success');
		close();
	} catch (e: any) {
		ElMessage.error(e.message || '保存失败');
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
