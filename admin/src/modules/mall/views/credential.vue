<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 签发凭据（自定义弹窗：add 返回的 secret 只出现一次，需要专门展示） -->
			<el-button
				v-if="service.mall.credential._permission.add"
				type="primary"
				:icon="Plus"
				@click="openAdd">
				签发凭据
			</el-button>
			<cl-refresh-btn />
			<cl-flex1 />
			<cl-search ref="Search" />
		</cl-row>

		<el-alert
			v-if="scopeLoadError"
			type="error"
			show-icon
			class="scope-alert"
			:title="`接口作用域选项加载失败：${scopeLoadError}`"
			@close="scopeLoadError = ''">
			<el-button size="small" :loading="scopeLoading" @click="loadScopes">重试</el-button>
		</el-alert>

		<cl-row>
			<cl-table ref="Table">
				<template #slot-reset="{ scope }">
					<el-button type="warning" size="small" @click="resetSecret(scope.row)">重置密钥</el-button>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<cl-pagination />
		</cl-row>

		<!-- 编辑（授权集合与状态、备注可改；AppId/密钥不可改） -->
		<cl-upsert ref="Upsert" />
	</cl-crud>

	<!-- 签发凭据 -->
	<el-dialog v-model="addVisible" title="签发开放通道凭据" width="520px">
		<el-form label-width="90px">
			<el-form-item label="授权品牌" required>
				<el-select
					v-model="addForm.brandIds"
					multiple
					filterable
					placeholder="可多选；含「全部品牌」即不限品牌"
					style="width: 100%">
					<el-option label="全部品牌（数据中台用途）" value="*" />
					<el-option v-for="b in brandOptions" :key="b.id" :label="b.name" :value="String(b.id)" />
				</el-select>
				<div class="form-tip">不勾选任何品牌将无法访问任何数据</div>
			</el-form-item>
			<el-form-item label="可调接口" required>
				<el-alert
					v-if="scopeLoadError"
					type="error"
					:closable="false"
					show-icon
					class="scope-alert"
					:title="`作用域选项加载失败：${scopeLoadError}`">
					<el-button size="small" :loading="scopeLoading" @click="loadScopes">重试</el-button>
				</el-alert>
				<el-checkbox-group v-else v-model="addForm.scopes" v-loading="scopeLoading">
					<div v-for="g in scopeGroups" :key="g.group" class="scope-group">
						<div class="scope-group__title">{{ g.groupLabel }}</div>
						<div class="scope-group__items">
							<el-checkbox v-for="s in g.options" :key="s.value" :value="s.value">
								{{ s.label }}
							</el-checkbox>
						</div>
					</div>
				</el-checkbox-group>
				<div class="form-tip">按需最小授权；不勾选则该凭据无法调用对应接口</div>
				<el-alert
					v-if="addMissingCritical.length > 0"
					type="warning"
					:closable="false"
					show-icon
					class="scope-alert"
					:title="`缺少跨系统联调关键权限：${addMissingCritical.map(o => o.value).join('、')}`">
					<div class="scope-missing-actions">
						<span>未勾选时员工票签发、员工端换商城会话或美导下辖门店查询/调整会失败，请按需手动勾选。</span>
					</div>
				</el-alert>
			</el-form-item>
			<el-form-item label="备注">
				<el-input
					v-model="addForm.remark"
					placeholder="须含「美丽俱乐部」，如：美丽俱乐部-生产联调"
					maxlength="200" />
				<div class="form-tip">
					备注必须包含「美丽俱乐部」：员工签票、企业微信登录、事件发件箱三条出站链路按此关键字查找凭据。
				</div>
				<el-alert
					v-if="!addRemarkValid"
					type="warning"
					:closable="false"
					show-icon
					class="remark-warning-alert"
					title="备注未包含「美丽俱乐部」：保存后员工签票、企业微信登录、事件发件箱将全部失效" />
			</el-form-item>
		</el-form>
		<template #footer>
			<el-button @click="addVisible = false">取消</el-button>
			<el-button type="primary" :loading="addLoading" @click="submitAdd">签发</el-button>
		</template>
	</el-dialog>

	<!-- 密钥仅显示一次 -->
	<el-dialog
		v-model="secretVisible"
		title="凭据密钥（仅显示一次）"
		width="560px"
		:close-on-click-modal="false">
		<el-alert
			type="warning"
			:closable="false"
			show-icon
			title="请立即复制保存，关闭后无法再次查看"
			description="密钥泄露时可在列表中「重置密钥」，旧密钥立即失效。" />
		<div class="secret-field">
			<div class="secret-label">AppId</div>
			<div class="secret-value">
				<span>{{ secretInfo.appId }}</span>
				<el-button size="small" :icon="CopyDocument" @click="copy(secretInfo.appId)">复制</el-button>
			</div>
		</div>
		<div class="secret-field">
			<div class="secret-label">AppSecret</div>
			<div class="secret-value">
				<span class="secret-text">{{ secretInfo.appSecret }}</span>
				<el-button size="small" :icon="CopyDocument" @click="copy(secretInfo.appSecret)">复制</el-button>
			</div>
		</div>
		<template #footer>
			<el-button type="primary" @click="secretVisible = false">我已保存</el-button>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
defineOptions({
	// 与菜单路由 /openchannel/credential 的 keep-alive 匹配串一致
	name: 'mall-credential',
});

import { ref, reactive, computed, onMounted, h, defineComponent } from 'vue';
import {
	ElMessage,
	ElMessageBox,
	ElAlert,
	ElButton,
	ElCheckbox,
	ElCheckboxGroup,
	ElInput,
} from 'element-plus';
import { Plus, CopyDocument } from '@element-plus/icons-vue';
import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import {
	type ScopeOption,
	normalizeScopeOption,
	groupScopeOptions,
	defaultAddScopes,
	missingReadonlyScopes,
	missingCriticalScopes,
	remarkHasMallKeyword,
	MALL_CREDENTIAL_REMARK_KEYWORD,
	toScopeArray,
} from '../utils/scopes';

const { service } = useCool();

// 品牌名映射（brandId → 名称）
const brandMap = ref<Record<string, string>>({});
const brandOptions = ref<any[]>([]);

// 品牌下拉数据源（含「全部品牌」通配项，供签发与编辑共用）
const brandSelectOptions = computed(() =>
	[{ label: '全部品牌（数据中台用途）', value: '*' }].concat(
		(brandOptions.value || []).map((b: any) => ({
			label: b.name,
			value: String(b.id),
		}))
	)
);

// 接口作用域字典：由后端 /admin/mall/credential/scopes 下发（与 OPEN_SCOPES 同源，前端不再手写）
const scopeOptions = ref<ScopeOption[]>([]);
const scopeLoading = ref(false);
const scopeLoadError = ref('');

// 按分组分区展示（基础接口 / 只读查询 / 写入 / 员工票）；computed 保证接口晚到或重试后响应式更新
const scopeGroups = computed(() => groupScopeOptions(scopeOptions.value));

// 作用域 value → 中文标签映射（表格展示用；未识别的值保持原样显示）
const scopeLabelMap = computed(() => new Map(scopeOptions.value.map(o => [o.value, o.label])));

async function loadScopes() {
	if (scopeLoading.value) return;
	scopeLoading.value = true;
	scopeLoadError.value = '';
	try {
		const res: any = await service.mall.credential.scopes();
		const list = Array.isArray(res) ? res : [];
		if (list.length === 0) {
			throw new Error('接口返回为空');
		}
		scopeOptions.value = list.map(normalizeScopeOption);
	} catch (e: any) {
		console.error('加载接口作用域选项失败:', e);
		scopeLoadError.value = e?.message || '请求失败';
		ElMessage.error(`加载接口作用域选项失败：${scopeLoadError.value}`);
	} finally {
		scopeLoading.value = false;
	}
}

// 签发默认勾选：仅「基础接口 + 只读查询」，写入/员工票不默认勾（更安全）
function defaultScopes(): string[] {
	return defaultAddScopes(scopeOptions.value);
}

// simple-array 防御归一（正常由后端 page/info 归一为数组，此处兜底字符串形态）
function toArray(v: any): string[] {
	return toScopeArray(v);
}

// 品牌集合展示：'*' → 全部；数字 → 品牌名
function brandText(brandIds?: string[] | string): string {
	const ids = toArray(brandIds);
	if (ids.length === 0) return '（无授权）';
	if (ids.includes('*')) return '全部品牌';
	return ids.map(b => brandMap.value[b] || b).join('、');
}

function scopeText(scopes?: string[] | string): string {
	const arr = toArray(scopes);
	if (arr.length === 0) return '（无授权）';
	return arr.map(s => scopeLabelMap.value.get(s) || s).join('、');
}

// cl-table
const Table = useTable({
	columns: [
		{ label: 'ID', prop: 'id', minWidth: 60 },
		{ label: 'AppId', prop: 'appId', minWidth: 200 },
		{
			label: '授权品牌',
			prop: 'brandIds',
			minWidth: 170,
			formatter: (row: any) => brandText(row.brandIds),
		},
		{
			label: '可调接口',
			prop: 'scopes',
			minWidth: 200,
			formatter: (row: any) => scopeText(row.scopes),
		},
		{
			label: '状态',
			prop: 'status',
			minWidth: 90,
			dict: [
				{ label: '禁用', value: 0, type: 'danger' },
				{ label: '启用', value: 1, type: 'success' },
			],
		},
		{
			label: '备注',
			prop: 'remark',
			minWidth: 140,
			formatter: (row: any) => row.remark || '-',
		},
		{
			label: '创建时间',
			prop: 'createTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' },
		},
		{ type: 'op', buttons: ['edit', 'slot-reset', 'delete'], width: 240 },
	],
});

/**
 * 编辑弹窗「可调接口」自定义字段：
 * - 按分组分区展示 scope 选项（与签发弹窗一致）；
 * - 若当前凭据缺少任一已注册的 query:* 只读 scope，显示提示条并提供「一键勾选」
 *   把缺失项并入当前表单（保存后生效）。
 * 由 cl-upsert 通过 vm 注册；options 通过 component.props 注入，保持无状态。
 */
const CredentialScopesField = defineComponent({
	name: 'credential-scopes-field',
	inheritAttrs: false,
	props: {
		modelValue: { type: Array, default: () => [] },
		disabled: { type: Boolean, default: false },
		// 页面传入 scopeOptions 这个 Ref；渲染时取 .value 以保持响应式（接口晚到/重试后同步）
		options: { type: Object, default: null },
	},
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		return () => {
			const options: ScopeOption[] =
				(props.options as any)?.value ?? (props.options as any) ?? [];
			const current = toScopeArray(props.modelValue);
			const missing = missingReadonlyScopes(current, options);
			const groups = groupScopeOptions(options);
			const children: any[] = [];

			if (missing.length > 0) {
				children.push(
					h(
						ElAlert,
						{
							type: 'warning',
							showIcon: true,
							closable: false,
							class: 'scope-missing-alert',
							title: `缺少只读查询权限：${missing.map(o => o.value).join('、')}`,
						},
						{
							default: () =>
								h('div', { class: 'scope-missing-actions' }, [
									h('span', '保存后生效，可一键补齐缺失的只读查询权限。'),
									h(
										ElButton,
										{
											size: 'small',
											type: 'primary',
											onClick: () => {
												const merged = Array.from(
													new Set([...current, ...missing.map(o => o.value)])
												);
												emit('update:modelValue', merged);
											},
										},
										() => '一键勾选'
									),
								]),
						}
					)
				);
			}

			// 缺员工票/美导下辖门店调整等关键权限（写入/签票不自动勾选，仅提示手动评估）
			const missingCritical = missingCriticalScopes(current, options).filter(
				o => o.group !== 'query'
			);
			if (missingCritical.length > 0) {
				children.push(
					h(ElAlert, {
						type: 'warning',
						showIcon: true,
						closable: false,
						class: 'scope-missing-alert',
						title: `缺少员工端关键权限：${missingCritical
							.map(o => `${o.value}（${o.label}）`)
							.join('、')}`,
						description: '未勾选时员工票签发、美导下辖门店调整会直接失败，请确认是否需要授权。',
					})
				);
			}

			children.push(
				h(
					ElCheckboxGroup,
					{
						modelValue: current,
						'class': 'scope-groups',
						disabled: props.disabled,
						'onUpdate:modelValue': (val: any) => emit('update:modelValue', toScopeArray(val)),
					},
					() =>
						groups.map(g =>
							h('div', { class: 'scope-group', key: g.group }, [
								h('div', { class: 'scope-group__title' }, g.groupLabel),
								h(
									'div',
									{ class: 'scope-group__items' },
									g.options.map(s =>
										h(ElCheckbox, { key: s.value, value: s.value }, () => s.label)
									)
								),
							])
						)
				)
			);

			return h('div', { class: 'scope-field' }, children);
		};
	},
});

/**
 * 编辑弹窗「备注」自定义字段：输入框 + 出站链路说明；
 * 备注不含「美丽俱乐部」时显示醒目告警（三条出站/签票链路按此关键字筛凭据）。
 */
const CredentialRemarkField = defineComponent({
	name: 'credential-remark-field',
	inheritAttrs: false,
	props: {
		modelValue: { type: String, default: '' },
		disabled: { type: Boolean, default: false },
	},
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		return () => {
			const remark = String(props.modelValue ?? '');
			const children: any[] = [
				h(ElInput, {
					modelValue: remark,
					maxlength: 200,
					disabled: props.disabled,
					placeholder: `须含「${MALL_CREDENTIAL_REMARK_KEYWORD}」，如：${MALL_CREDENTIAL_REMARK_KEYWORD}-生产联调`,
					'onUpdate:modelValue': (val: string) => emit('update:modelValue', val),
				}),
				h(
					'div',
					{ class: 'form-tip' },
					`备注必须包含「${MALL_CREDENTIAL_REMARK_KEYWORD}」：员工签票、企业微信登录、事件发件箱三条出站链路按此关键字查找凭据。`
				),
			];
			if (!remarkHasMallKeyword(remark)) {
				children.push(
					h(ElAlert, {
						type: 'warning',
						showIcon: true,
						closable: false,
						class: 'remark-warning-alert',
						title: `备注未包含「${MALL_CREDENTIAL_REMARK_KEYWORD}」：保存后员工签票、企业微信登录、事件发件箱将全部失效`,
					})
				);
			}
			return h('div', { class: 'remark-field' }, children);
		};
	},
});

// cl-upsert：编辑可改授权集合/状态/备注（AppId/密钥后端本就禁改）
const Upsert = useUpsert({
	items: [
		{
			label: 'AppId',
			prop: 'appId',
			component: { name: 'el-input', props: { disabled: true } },
		},
		{
			label: '授权品牌',
			prop: 'brandIds',
			component: {
				name: 'el-select',
				props: { multiple: true, filterable: true },
				options: brandSelectOptions,
			},
			hook: {
				onValueFormat: (val: any) => val || [],
			},
		},
		{
			label: '可调接口',
			prop: 'scopes',
			component: {
				name: 'credential-scopes-field',
				// 注入响应式字典 Ref（组件本身无状态，避免全局注册闭包持有旧页面 ref）
				props: { options: scopeOptions },
				vm: CredentialScopesField,
			} as any,
		},
		{
			label: '状态',
			prop: 'status',
			component: {
				name: 'el-radio-group',
				options: [
					{ label: '启用', value: 1 },
					{ label: '禁用', value: 0 },
				],
			},
		},
		{
			label: '备注',
			prop: 'remark',
			component: {
				name: 'credential-remark-field',
				vm: CredentialRemarkField,
			} as any,
		},
	],
});

// cl-search / cl-crud
const Search = useSearch();
const Crud = useCrud(
	{
		service: service.mall.credential,
	},
	(app) => {
		app.refresh();
	}
);

// ==================== 签发凭据 ====================

const addVisible = ref(false);
const addLoading = ref(false);
const addForm = reactive({
	brandIds: [] as string[],
	scopes: [] as string[], // 默认勾「基础接口 + 只读查询」；选项晚到时在 openAdd 里补齐
	remark: '',
});

// 签发弹窗实时提示：缺跨系统关键 scope / 备注不含「美丽俱乐部」
const addMissingCritical = computed(() =>
	missingCriticalScopes(addForm.scopes, scopeOptions.value)
);
const addRemarkValid = computed(() => remarkHasMallKeyword(addForm.remark));

async function loadBrands() {
	try {
		const brands: any = await service.brand.brand.list({ status: 1 });
		brandOptions.value = brands || [];
		brandMap.value = Object.fromEntries((brands || []).map((b: any) => [String(b.id), b.name]));
	} catch (e: any) {
		console.error('加载品牌失败:', e);
	}
}

async function openAdd() {
	addForm.brandIds = [];
	addForm.remark = '';
	addForm.scopes = defaultScopes();
	addVisible.value = true;
	// 选项尚未加载成功（首次慢或上次失败）时拉取，加载完成后按默认规则勾选
	if (scopeOptions.value.length === 0 && !scopeLoadError.value) {
		await loadScopes();
	}
	if (addVisible.value && addForm.scopes.length === 0 && scopeOptions.value.length > 0) {
		addForm.scopes = defaultScopes();
	}
}

async function submitAdd() {
	if (addForm.brandIds.length === 0) {
		ElMessage.warning('请至少勾选一个授权品牌');
		return;
	}
	if (addForm.scopes.length === 0) {
		ElMessage.warning('请至少勾选一个可调接口');
		return;
	}
	addLoading.value = true;
	try {
		// add 返回含 appSecret（仅此一次）
		const res: any = await service.mall.credential.add({
			brandIds: addForm.brandIds,
			scopes: addForm.scopes,
			remark: addForm.remark,
		});
		addVisible.value = false;
		refresh();
		showSecret(res);
	} catch (e: any) {
		ElMessage.error(e.message || '签发失败');
	} finally {
		addLoading.value = false;
	}
}

// ==================== 重置密钥 ====================

async function resetSecret(row: any) {
	await ElMessageBox.confirm(
		'重置后旧密钥立即失效，调用方需换用新密钥，否则签名验不过。确定重置？',
		'重置密钥',
		{ type: 'warning', confirmButtonText: '重置', cancelButtonText: '取消' }
	);
	try {
		const res: any = await service.mall.credential.resetSecret({ id: row.id });
		showSecret(res);
	} catch (e: any) {
		ElMessage.error(e.message || '重置失败');
	}
}

// ==================== 密钥展示 ====================

const secretVisible = ref(false);
const secretInfo = reactive({ appId: '', appSecret: '' });

function showSecret(res: any) {
	if (!res?.appSecret) {
		ElMessage.error('未拿到密钥返回，请重试');
		return;
	}
	secretInfo.appId = res.appId;
	secretInfo.appSecret = res.appSecret;
	secretVisible.value = true;
}

async function copy(text: string) {
	try {
		await navigator.clipboard.writeText(text);
		ElMessage.success('已复制');
	} catch {
		ElMessage.error('复制失败，请手动选择复制');
	}
}

function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 初始化：加载品牌映射与接口作用域字典
onMounted(() => {
	loadBrands();
	loadScopes();
});
</script>

<style lang="scss" scoped>
.form-tip {
	font-size: 12px;
	color: #909399;
	line-height: 20px;
}

.remark-warning-alert {
	margin-top: 8px;
}

.scope-alert {
	margin-bottom: 12px;
}

.secret-field {
	margin-top: 16px;

	.secret-label {
		font-size: 12px;
		color: #909399;
		margin-bottom: 6px;
	}

	.secret-value {
		display: flex;
		align-items: center;
		gap: 12px;

		.secret-text {
			font-family: monospace;
			word-break: break-all;
			flex: 1;
		}
	}
}
</style>

<style lang="scss">
/* 作用域分组/缺失提示同时出现在签发弹窗（页面内）与编辑弹窗（cl-upsert 自定义字段），用非 scoped 样式覆盖两处 */
.scope-group {
	margin-bottom: 8px;

	&:last-child {
		margin-bottom: 0;
	}

	&__title {
		font-size: 12px;
		font-weight: 600;
		color: #606266;
		line-height: 22px;
	}

	&__items {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}
}

.scope-missing-alert {
	margin-bottom: 10px;
}

.scope-missing-actions {
	display: flex;
	align-items: center;
	gap: 12px;
	margin-top: 6px;
}
</style>
