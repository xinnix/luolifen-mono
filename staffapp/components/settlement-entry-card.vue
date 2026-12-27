<template>
	<view class="lf-metric settlement-metric" @tap="onTap">
		<text
			class="lf-metric__v settlement-metric__v"
			:class="'is-' + amountSize"
		>
			{{ amountText }}
		</text>
		<text class="lf-metric__l">分账结算</text>
		<text v-if="scopeLabel" class="lf-metric__d">{{ scopeLabel }}</text>
	</view>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import {
	settlementMetricAmount,
	settlementMetricAmountSize,
	settlementScopeLabel,
	type SettlementBatchSummary,
	type SettlementRoleKind,
} from "/@/utils/settlement";

/**
 * 分账结算入口方格卡（today 两处入口共用），与「数据速览」指标卡同款：
 * - 主数字 = 未结金额（待结 + 在批）；summary 缺失显示「--」，不造 0；
 * - 标签固定「分账结算」，小字行展示角色范围（本人 / 本店 / 本经销商 / 总部）；
 * - 整格可点，详情在 /pages/settlement/ledgers。
 */
const props = defineProps<{
	role: SettlementRoleKind;
	summary: SettlementBatchSummary | null;
}>();

const emit = defineEmits<{ (e: "tap"): void }>();

const scopeLabel = computed(() => settlementScopeLabel(props.role));
const amountText = computed(() => settlementMetricAmount(props.summary));
const amountSize = computed(() => settlementMetricAmountSize(amountText.value));

function onTap() {
	emit("tap");
}
</script>

<style lang="scss" scoped>
.settlement-metric {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

/* 加密数字宽度一致；不同字号档位共用行高，同行指标卡高度不跳变 */
.settlement-metric__v {
	line-height: 42rpx;
	font-variant-numeric: tabular-nums;
	overflow-wrap: anywhere;
	word-break: break-all;
}

.settlement-metric__v.is-sm {
	font-size: 28rpx;
}

.settlement-metric__v.is-xs {
	font-size: 23rpx;
}
</style>
