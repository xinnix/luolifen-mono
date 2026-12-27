<template>
	<view class="lf-teaser settlement-entry" @tap="onTap">
		<view class="lf-teaser__thumb">
			<ui-icon name="layers" :size="56" color="#6E47B0" />
		</view>
		<view class="lf-teaser__main">
			<view class="settlement-entry__head">
				<text class="lf-teaser__badge">结算</text>
				<text v-if="scopeTag" class="settlement-entry__tag">{{ scopeTag }}</text>
			</view>
			<text class="lf-teaser__title">分账结算</text>
			<template v-if="summary">
				<view class="settlement-entry__amount-row">
					<text class="settlement-entry__amount-label">未结</text>
					<text class="settlement-entry__amount">{{ unsettledText }}</text>
				</view>
				<text class="settlement-entry__sub">{{ summaryLine }}</text>
			</template>
			<text v-else class="lf-teaser__sub">{{ subtitle || "查看结算批次与发票" }}</text>
		</view>
		<ui-icon name="chev" :size="28" color="#C4C4CC" />
	</view>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import UiIcon from "/@/components/ui-icon.vue";
import {
	formatFenGrouped,
	settlementScopeLabel,
	settlementSummaryLine,
	sumUnsettledFen,
	type SettlementBatchSummary,
	type SettlementRoleKind,
} from "/@/utils/settlement";

/**
 * 分账结算入口金额卡（today 两处入口共用）：
 * - 有 summary：大号展示未结金额（待结 + 在批），第二行「待结 · 在批 · 已结」；
 * - 无 summary（加载中/失败）：保持静态副标题，不造 0。
 */
const props = defineProps<{
	role: SettlementRoleKind;
	summary: SettlementBatchSummary | null;
	subtitle?: string;
}>();

const emit = defineEmits<{ (e: "tap"): void }>();

const scopeTag = computed(() => settlementScopeLabel(props.role));
const unsettledText = computed(() => formatFenGrouped(sumUnsettledFen(props.summary)));
const summaryLine = computed(() => settlementSummaryLine(props.summary));

function onTap() {
	emit("tap");
}
</script>

<style lang="scss" scoped>
.settlement-entry__head {
	display: flex;
	align-items: center;
	gap: 10rpx;
	margin-bottom: 4rpx;
}

.settlement-entry__head .lf-teaser__badge {
	margin-bottom: 0;
}

.settlement-entry__tag {
	font-size: 19rpx;
	line-height: 1.4;
	color: #6e47b0;
	background: #f1eaf9;
	border-radius: 999rpx;
	padding: 0 12rpx;
}

.settlement-entry__amount-row {
	display: flex;
	align-items: baseline;
	gap: 10rpx;
	margin-top: 6rpx;
}

.settlement-entry__amount-label {
	font-size: 21rpx;
	color: #8a8a92;
}

.settlement-entry__amount {
	font-size: 44rpx;
	font-weight: 700;
	line-height: 1.15;
	color: #2a2a2e;
}

.settlement-entry__sub {
	display: block;
	margin-top: 6rpx;
	font-size: 21rpx;
	color: #8a8a92;
	line-height: 1.4;
}
</style>
