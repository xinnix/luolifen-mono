<template>
	<div class="code-count-page">
		<div class="cc-card">
			<div class="cc-card-header">
				<div class="cc-header-title">
					<el-icon class="cc-header-icon"><odometer /></el-icon>
					<span>产品码数量核对</span>
				</div>
				<div class="cc-header-tip">输入起始产品码与最后产品码，自动计算含头尾的产品码总数</div>
			</div>

			<div class="cc-card-body">
				<el-form class="cc-form" label-width="90px" label-position="left" @submit.prevent>
					<el-form-item label="起始产品码">
						<el-input
							v-model="startCode"
							class="code-input"
							placeholder="请输入起始产品码，如 G000001T"
							maxlength="8"
							clearable
							@input="onInput('start')"
							@keyup.enter="handleCalc"
						/>
					</el-form-item>

					<el-form-item label="最后产品码">
						<el-input
							v-model="endCode"
							class="code-input"
							placeholder="请输入最后产品码，如 G00000A2"
							maxlength="8"
							clearable
							@input="onInput('end')"
							@keyup.enter="handleCalc"
						/>
					</el-form-item>

					<el-form-item class="cc-form-actions">
						<el-button type="primary" @click="handleCalc">开始计算</el-button>
						<el-button @click="handleReset">重置</el-button>
					</el-form-item>
				</el-form>

				<div class="cc-hint">
					产品码共 8 位：品牌前缀（1位）+ 序列号（6位）+ 校验码（1位）。序列号采用 36 进制编码，按生产顺序依次递增。
				</div>

				<el-alert
					v-if="errorMsg"
					:title="errorMsg"
					type="warning"
					:closable="false"
					show-icon
					class="cc-error"
				/>
				<el-alert
					v-if="brandLoadFailed"
					title="品牌列表加载失败，本次计算未校验品牌归属"
					type="info"
					:closable="false"
					show-icon
					class="cc-error"
				/>

				<div v-if="result" class="cc-result">
					<div class="cc-result-count">
						<div class="cc-count-main">
							<span class="cc-count-num">{{ result.count.toLocaleString() }}</span>
							<span class="cc-count-unit">个</span>
						</div>
						<div class="cc-count-label">区间产品码总数（含头尾）</div>
						<el-button
							size="small"
							plain
							class="cc-copy-btn"
							@click="copyResult"
						>
							<el-icon style="margin-right: 4px;"><copy-document /></el-icon>
							复制结果
						</el-button>
					</div>

					<el-descriptions :column="1" size="small" border class="cc-result-detail">
						<el-descriptions-item label="品牌">
							{{ result.brandName }}（前缀 {{ result.prefix }}）
						</el-descriptions-item>
						<el-descriptions-item label="起始产品码">
							<span class="mono">{{ result.startCode }}</span>
							<span class="cc-sub">（序列号 {{ result.startSeqStr }}，第 {{ result.startSeq.toLocaleString() }} 个）</span>
						</el-descriptions-item>
						<el-descriptions-item label="最后产品码">
							<span class="mono">{{ result.endCode }}</span>
							<span class="cc-sub">（序列号 {{ result.endSeqStr }}，第 {{ result.endSeq.toLocaleString() }} 个）</span>
						</el-descriptions-item>
						<el-descriptions-item label="区间说明">
							含起止共 {{ result.count.toLocaleString() }} 个，其中严格介于两者之间（不含头尾）为 {{ result.between.toLocaleString() }} 个
						</el-descriptions-item>
					</el-descriptions>
				</div>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import { useCool } from '/@/cool';
import { ElMessage } from 'element-plus';
import { Odometer, CopyDocument } from '@element-plus/icons-vue';

defineOptions({
	name: 'itemcode-count'
});

const { service } = useCool();

const startCode = ref('');
const endCode = ref('');
const errorMsg = ref('');
const result = ref<Result | null>(null);
const brandPrefixMap = ref<Record<string, string[]>>({});
const brandLoadFailed = ref(false);

interface Result {
	count: number;
	between: number;
	brandName: string;
	prefix: string;
	startCode: string;
	endCode: string;
	startSeqStr: string;
	endSeqStr: string;
	startSeq: number;
	endSeq: number;
}

// 校验码加权权重（与后端生码逻辑 itemcode/event/batch.ts 保持一致）
const WEIGHTS = [3, 5, 7, 9, 11, 13, 17];

/** 将 0-9/A-Z 字符转为数值（0-35） */
function charValue(ch: string): number {
	return /\d/.test(ch) ? parseInt(ch, 10) : ch.charCodeAt(0) - 55;
}

/** 计算 7 位码（品牌前缀 + 6 位序列号）的 1 位校验码 */
function generateCheckDigit(code7: string): string {
	let sum = 0;
	for (let i = 0; i < code7.length; i++) {
		sum += charValue(code7.charAt(i)) * WEIGHTS[i % WEIGHTS.length];
	}
	const cv = sum % 36;
	return cv < 10 ? String(cv) : String.fromCharCode(cv + 55);
}

/**
 * 解析并校验产品码
 * 0 位品牌前缀 + 1-6 位序列号（36进制）+ 7 位校验码
 */
function parseCode(
	value: string
):
	| { ok: true; code: string; prefix: string; seqStr: string; seq: number }
	| { ok: false; error: string } {
	const code = (value || '').trim().toUpperCase();
	if (!code) {
		return { ok: false, error: '请输入产品码' };
	}
	if (!/^[0-9A-Z]{8}$/.test(code)) {
		return { ok: false, error: `产品码「${code}」格式不正确，应为 8 位数字或大写字母` };
	}
	const checkDigit = generateCheckDigit(code.substring(0, 7));
	if (checkDigit !== code.charAt(7)) {
		return { ok: false, error: `产品码「${code}」校验码校验失败，疑似无效码` };
	}
	const seqStr = code.substring(1, 7);
	return { ok: true, code, prefix: code.charAt(0), seqStr, seq: parseInt(seqStr, 36) };
}

/** 输入归一化：仅保留字母数字并转大写、限 8 位 */
function onInput(key: 'start' | 'end') {
	const target = key === 'start' ? startCode : endCode;
	const clean = target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 8);
	if (clean !== target.value) {
		target.value = clean;
	}
}

/** 加载品牌列表，建立 前缀 -> 品牌名 映射 */
async function loadBrands() {
	try {
		const res: any = await service.brand.brand.list();
		const map: Record<string, string[]> = {};
		(res || []).forEach((b: any) => {
			if (!b || !b.codePrefix) return;
			(map[b.codePrefix] = map[b.codePrefix] || []).push(b.name);
		});
		brandPrefixMap.value = map;
	} catch (e) {
		console.error('加载品牌列表失败:', e);
		brandLoadFailed.value = true;
	}
}

function fail(msg: string) {
	errorMsg.value = msg;
	ElMessage.warning(msg);
}

function handleCalc() {
	errorMsg.value = '';
	result.value = null;

	const s = parseCode(startCode.value);
	if (!s.ok) return fail(s.error);
	const e = parseCode(endCode.value);
	if (!e.ok) return fail(e.error);

	if (s.prefix !== e.prefix) {
		return fail(
			`两个产品码不属于同一品牌：起始码前缀「${s.prefix}」，最后码前缀「${e.prefix}」`
		);
	}

	if (e.seq < s.seq) {
		return fail(
			`起始产品码（序列号 ${s.seqStr}）晚于最后产品码（序列号 ${e.seqStr}），请检查输入顺序`
		);
	}

	// 品牌归属校验（品牌列表加载失败时跳过，仅提示）
	const brands = brandPrefixMap.value[s.prefix] || [];
	if (!brandLoadFailed.value && brands.length === 0) {
		return fail(`前缀「${s.prefix}」未匹配到已知品牌，无法确认产品码归属`);
	}

	const count = e.seq - s.seq + 1;
	result.value = {
		count,
		between: Math.max(0, count - 2),
		brandName: brandLoadFailed.value ? '未知' : brands.join(' / ') || '未知',
		prefix: s.prefix,
		startCode: s.code,
		endCode: e.code,
		startSeqStr: s.seqStr,
		endSeqStr: e.seqStr,
		startSeq: s.seq,
		endSeq: e.seq
	};
	ElMessage.success(`区间产品码（含头尾）共 ${count.toLocaleString()} 个`);
}

async function copyResult() {
	if (!result.value) return;
	const text = `区间产品码（含头尾）共 ${result.value.count.toLocaleString()} 个：${result.value.startCode} ~ ${result.value.endCode}（${result.value.brandName}）`;
	try {
		await navigator.clipboard.writeText(text);
		ElMessage.success('已复制');
	} catch {
		ElMessage.error('复制失败，请手动复制');
	}
}

function handleReset() {
	startCode.value = '';
	endCode.value = '';
	errorMsg.value = '';
	result.value = null;
}

loadBrands();
</script>

<style lang="scss" scoped>
.code-count-page {
	padding: 16px;

	.cc-card {
		background: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		overflow: hidden;
		box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
		max-width: 760px;

		.cc-card-header {
			background: #f8fafc;
			color: #1f2937;
			padding: 14px 20px;
			display: flex;
			align-items: center;
			justify-content: space-between;
			font-weight: 600;
			border-bottom: 1px solid #e5e7eb;
			border-left: 4px solid #4f46e5;

			.cc-header-title {
				display: flex;
				align-items: center;
				gap: 8px;
				font-size: 15px;

				.cc-header-icon {
					color: #4f46e5;
					font-size: 18px;
				}
			}

			.cc-header-tip {
				font-size: 12px;
				font-weight: 400;
				color: #6b7280;
			}
		}

		.cc-card-body {
			padding: 24px 24px 28px;

			.cc-form {
				max-width: 520px;

				.code-input {
					:deep(.el-input__inner) {
						font-family: 'SF Mono', 'JetBrains Mono', Consolas, 'Courier New', monospace;
						letter-spacing: 1px;
						font-weight: 600;
					}
				}

				.cc-form-actions {
					margin-bottom: 0;
					margin-top: 4px;
				}
			}

			.cc-hint {
				margin-top: 16px;
				padding: 10px 14px;
				background: #f8fafc;
				border: 1px solid #e5e7eb;
				border-radius: 6px;
				color: #6b7280;
				font-size: 12px;
				line-height: 1.6;
			}

			.cc-error {
				margin-top: 16px;
			}

			.cc-result {
				margin-top: 20px;
				background: #f8fafc;
				border: 1px solid #e5e7eb;
				border-radius: 10px;
				padding: 20px;

				.cc-result-count {
					display: flex;
					align-items: flex-end;
					gap: 16px;
					margin-bottom: 18px;

					.cc-count-main {
						display: flex;
						align-items: baseline;

						.cc-count-num {
							font-size: 42px;
							font-weight: 700;
							color: #4f46e5;
							font-family: 'SF Mono', 'JetBrains Mono', Consolas, 'Courier New', monospace;
							line-height: 1;
						}

						.cc-count-unit {
							margin-left: 6px;
							font-size: 15px;
							color: #6b7280;
						}
					}

					.cc-count-label {
						color: #6b7280;
						font-size: 13px;
						padding-bottom: 8px;
					}

					.cc-copy-btn {
						margin-left: auto;
					}
				}

				.cc-result-detail {
					.mono {
						font-family: 'SF Mono', 'JetBrains Mono', Consolas, 'Courier New', monospace;
						font-weight: 600;
					}

					.cc-sub {
						color: #9ca3af;
						font-size: 12px;
						margin-left: 6px;
					}
				}
			}
		}
	}
}
</style>