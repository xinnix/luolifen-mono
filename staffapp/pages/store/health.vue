<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ navTitle }}</text>
					<text class="lf-nav__sub">{{ navSub }}</text>
				</view>
			</view>

			<!-- 加载中 / 失败 / 空态：任何情况都保持页面骨架，不白屏 -->
			<view v-if="loading" class="lf-card state-card">
				<text class="state-card__text">加载中…</text>
			</view>

			<view v-else-if="error" class="lf-card state-card is-tap" @tap="load">
				<text class="state-card__text">{{ error }}</text>
				<text class="state-card__retry">点击重试</text>
			</view>

			<view v-else-if="mode === 'list' && !listRows.length" class="lf-card state-card">
				<text class="state-card__text">暂无门店健康数据</text>
				<text class="state-card__hint">健康度每日晨间更新，可下拉刷新或稍后再看</text>
			</view>

			<view v-else-if="mode === 'detail' && !detail" class="lf-card state-card">
				<text class="state-card__text">暂无{{ detailName ? `「${detailName}」` : "本店" }}健康数据</text>
				<text class="state-card__hint">健康度每日晨间更新，数据为昨日口径；也可下拉刷新</text>
			</view>

			<!-- 门店列表（scope=HQ/DEALER）：门店名 + 五维迷你色点 + 综合分，点行进单店 -->
			<template v-else-if="mode === 'list'">
				<view class="lf-sec">
					<text class="lf-sec__title">门店健康 · 共 {{ listRows.length }} 家</text>
					<text class="lf-sec__meta">数据截至 {{ dataDateText }}</text>
				</view>
				<view class="lf-card list-card">
					<view
						v-for="row in listRows"
						:key="row.storeExternalId || row.storeName"
						class="list-row"
						@tap="openStore(row)"
					>
						<view class="list-row__main">
							<text class="list-row__name">{{ row.storeName || "未命名门店" }}</text>
							<view class="list-row__dots">
								<view
									v-for="d in dotViews(row)"
									:key="d.dim"
									class="list-row__dot"
									:style="{ background: d.color }"
								/>
							</view>
						</view>
						<view class="list-row__side">
							<text class="list-row__score" :class="{ 'is-none': row.totalScore == null }">
								{{ row.totalScore == null ? "暂无" : String(row.totalScore) }}
							</text>
							<text class="list-row__grade" :style="{ color: gradeMeta(row.grade).color }">
								{{ gradeMeta(row.grade).label }}
							</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
				</view>
				<view class="legend">
					<text class="legend__item">点门店看五维详情</text>
				</view>
			</template>

			<!-- 单店详情（scope=STORE/SELF，或列表下钻）：五维卡 + 指标环比 + 近 7 日色条 -->
			<template v-else>
				<!-- 综合分 + 分档 -->
				<view class="lf-card total-card">
					<view class="total-card__head">
						<text class="total-card__label">综合分</text>
						<view class="total-card__grade" :style="{ background: gradeMeta(detail?.grade).bg }">
							<text class="total-card__grade-text" :style="{ color: gradeMeta(detail?.grade).color }">
								{{ gradeMeta(detail?.grade).label }}
							</text>
						</view>
					</view>
					<text class="total-card__score" :class="{ 'is-none': detail?.totalScore == null }">
						{{ detail?.totalScore == null ? "—" : String(detail.totalScore) }}
					</text>
					<text class="total-card__sub">数据截至 {{ dataDateText }} · 每日晨间更新</text>
				</view>

				<!-- 五维卡（纯 CSS 色块；缺维灰态「暂缺」） -->
				<view class="lf-card five-card">
					<view class="five-card__row">
						<view v-for="d in fiveViews" :key="d.dim" class="five-card__dim">
							<text class="five-card__score" :style="{ color: d.color }">{{ d.text }}</text>
							<view class="five-card__bar">
								<view class="five-card__bar-fill" :style="{ width: d.pct, background: d.color }" />
							</view>
							<text class="five-card__label">{{ d.label }}</text>
						</view>
					</view>
				</view>

				<!-- 近 7 日分档色条（拉取失败静默省略整块） -->
				<view v-if="weekDays.length" class="lf-card week-card">
					<text class="week-card__title">近 7 日</text>
					<view class="week-card__row">
						<view v-for="w in weekDays" :key="w.date" class="week-card__day">
							<text class="week-card__score" :class="{ 'is-none': w.score == null }">
								{{ w.score == null ? "—" : String(w.score) }}
							</text>
							<view class="week-card__bar" :style="{ background: gradeMeta(w.grade).color }" />
							<text class="week-card__date">{{ w.label }}</text>
						</view>
					</view>
					<view class="legend">
						<view class="legend__key">
							<view class="legend__dot" :style="{ background: GRADE_META.GREEN.color }" />
							<text class="legend__text">优</text>
						</view>
						<view class="legend__key">
							<view class="legend__dot" :style="{ background: GRADE_META.YELLOW.color }" />
							<text class="legend__text">中</text>
						</view>
						<view class="legend__key">
							<view class="legend__dot" :style="{ background: GRADE_META.RED.color }" />
							<text class="legend__text">待改善</text>
						</view>
						<view class="legend__key">
							<view class="legend__dot" style="background: #c4c4cc" />
							<text class="legend__text">暂缺</text>
						</view>
					</view>
				</view>

				<!-- 指标列表（value/prevValue 环比；missing 标灰「暂缺」） -->
				<view class="lf-card metrics-card">
					<text class="metrics-card__title">当日指标</text>
					<view v-if="!metricRows.length" class="metrics-card__empty">暂无可用指标</view>
					<template v-else>
						<view v-for="m in metricRows" :key="m.key" class="metric-row">
							<text class="metric-row__label">{{ m.label }}</text>
							<view class="metric-row__side">
								<text class="metric-row__value" :class="{ 'is-missing': m.missing }">{{ m.valueText }}</text>
								<text v-if="m.deltaText" class="metric-row__delta" :class="m.deltaCls">{{ m.deltaText }}</text>
							</view>
						</view>
					</template>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { onLoad, onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import { computed, ref } from "vue";
import UiIcon from "/@/components/ui-icon.vue";
import {
	mallStaffStoreHealth,
	type MallStaffHealth,
	type MallStaffHealthItem,
} from "/@/cool/service/mall";

/**
 * 门店健康度（H4，mono server 零改动）：
 * 数据走 mall.ts mallStaffStoreHealth → 商城 GET /api/staff/health（签票链路同 today）。
 * scope=HQ/DEALER → 门店列表下钻（?store=storeExternalId&name=门店名 进单店）；
 * scope=STORE/SELF → 直接单店详情。近 7 日色条再拉 days=7，失败静默省略。
 * 只读页面：无图表库，色点/色条纯 CSS；任何失败走空态，不白屏。
 */

// 分档色标（客户端镜像 STORE_HEALTH_DEFAULTS：≥80 绿 / ≥50 黄 / 其余红，null 灰；
// settings 可配仅服务端生效，前端只用默认阈值做展示分档）
const GRADE_META: Record<string, { label: string; color: string; bg: string }> = {
	GREEN: { label: "优", color: "#16A34A", bg: "#ECFDF5" },
	YELLOW: { label: "中", color: "#D97706", bg: "#FFFBEB" },
	RED: { label: "待改善", color: "#DC2626", bg: "#FEF2F2" },
	UNKNOWN: { label: "暂无评级", color: "#8A8A92", bg: "#F4F4F6" },
};
const MISSING_COLOR = "#C4C4CC";

const DIMENSIONS = [
	{ key: "acquisition", label: "引流" },
	{ key: "visit", label: "到店" },
	{ key: "performance", label: "业绩" },
	{ key: "team", label: "团队" },
	{ key: "customer", label: "顾客" },
] as const;

/** 指标键 → 中文标签与格式（未知键不展示，防裸 key 出现在界面） */
const METRIC_LABELS: Record<string, { label: string; fmt: (v: number) => string }> = {
	scanCount: { label: "员工扫码数", fmt: fmtCount },
	newBindingCount: { label: "新客绑定数", fmt: fmtCount },
	couponClaimedCount: { label: "到店券领取", fmt: fmtCount },
	couponRedeemedCount: { label: "到店券核销", fmt: fmtCount },
	couponRedeemRate: { label: "到店券核销率", fmt: fmtRate },
	stockCouponRedeemedCount: { label: "存量券核销", fmt: fmtCount },
	attributedRevenueFen: { label: "归因营收", fmt: fmtFen },
	performanceAmountFen: { label: "登记业绩", fmt: fmtFen },
	soldCount: { label: "售出件数", fmt: fmtCount },
	soldAmountFen: { label: "售出金额", fmt: fmtFen },
	pointsBalanceTotal: { label: "美容师积分余额", fmt: fmtCount },
	activeStaffCount: { label: "活跃员工数", fmt: fmtCount },
	activeStaffRate: { label: "活跃员工占比", fmt: fmtRate },
	taskDoneCount: { label: "完成任务数", fmt: fmtCount },
	taskCompletionRate: { label: "任务完成率", fmt: fmtRate },
	contentReceiptCount: { label: "内容回执数", fmt: fmtCount },
	contentReceiptRate: { label: "内容回执率", fmt: fmtRate },
	bindingStockTotal: { label: "绑定顾客存量", fmt: fmtCount },
	repurchaseDone: { label: "复购人数", fmt: fmtCount },
	repurchaseTotal: { label: "复购基数", fmt: fmtCount },
	repurchaseRate: { label: "复购率", fmt: fmtRate },
};

function fmtCount(v: number): string {
	return String(Math.round(v));
}

function fmtRate(v: number): string {
	// 比率 0-1 → 百分数
	return `${Math.round(v * 100)}%`;
}

function fmtFen(v: number): string {
	// 分 → 元，千分位
	const yuan = v / 100;
	const fixed = Number.isInteger(yuan) ? String(Math.round(yuan)) : yuan.toFixed(2);
	const [int, dec] = fixed.split(".");
	const withSep = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return dec ? `${withSep}.${dec}` : withSep;
}

function scoreColor(score: number | null): string {
	if (score == null) return MISSING_COLOR;
	if (score >= 80) return GRADE_META.GREEN.color;
	if (score >= 50) return GRADE_META.YELLOW.color;
	return GRADE_META.RED.color;
}

function gradeMeta(grade?: string) {
	return GRADE_META[grade || ""] || GRADE_META.UNKNOWN;
}

// ─── 页面状态 ─────────────────────────────────────────────────────────────

const loading = ref(true);
const error = ref("");
/** days=1 主数据（null = 本次尚未取到） */
const resp = ref<MallStaffHealth | null>(null);
/** 列表行（HQ/DEALER，dataDate 当日） */
const listRows = ref<MallStaffHealthItem[]>([]);
/** 单店详情（STORE/SELF 或下钻目标） */
const detail = ref<MallStaffHealthItem | null>(null);
/** 下钻目标门店（空 = 非下钻） */
const drillStoreId = ref("");
const drillStoreName = ref("");
/** 近 7 日行（拉取失败保持空 → 整块省略） */
const weekRows = ref<MallStaffHealthItem[]>([]);

const mode = computed<"list" | "detail">(() =>
	resp.value && (resp.value.scope === "HQ" || resp.value.scope === "DEALER") && !drillStoreId.value
		? "list"
		: "detail"
);

const detailName = computed(() => detail.value?.storeName || drillStoreName.value || "");

const navTitle = computed(() => (mode.value === "detail" ? detailName.value || "门店健康" : "门店健康"));
const navSub = computed(() =>
	mode.value === "detail" ? "五维 · 当日指标 · 近 7 日" : "五维经营信号 · 每日晨间更新"
);

const dataDateText = computed(() => resp.value?.dataDate || "");

// ─── 列表/详情视图加工 ────────────────────────────────────────────────────

/** 五维迷你色点（列表行复用） */
function dotViews(row: MallStaffHealthItem) {
	return DIMENSIONS.map((d) => ({
		dim: d.key,
		color: scoreColor(row.fiveScores?.[d.key] ?? null),
	}));
}

const fiveViews = computed(() => {
	const five = detail.value?.fiveScores || {};
	return DIMENSIONS.map((d) => {
		const score = five[d.key] ?? null;
		return {
			dim: d.key,
			label: d.label,
			color: scoreColor(score),
			text: score == null ? "暂缺" : String(Math.round(score)),
			pct: score == null ? "0%" : `${Math.max(4, Math.min(100, Math.round(score)))}%`,
		};
	});
});

interface MetricRow {
	key: string;
	label: string;
	missing: boolean;
	valueText: string;
	deltaText: string;
	deltaCls: string;
}

/** 指标环比：known 键且在 metrics 中出现才展示；箭头语义按「多即更好」上绿下红 */
const metricRows = computed<MetricRow[]>(() => {
	const m = detail.value?.metrics || {};
	const rows: MetricRow[] = [];
	for (const [key, meta] of Object.entries(METRIC_LABELS)) {
		if (!(key in m)) continue;
		const entry = m[key];
		const value = entry ? entry.value : null;
		const prev = entry ? entry.prevValue : null;
		const missing = value == null;
		let deltaText = "";
		let deltaCls = "";
		if (!missing && prev != null) {
			const diff = value - prev;
			if (diff > 0) {
				deltaText = `↑ ${fmtDelta(key, diff)}`;
				deltaCls = "is-up";
			} else if (diff < 0) {
				deltaText = `↓ ${fmtDelta(key, -diff)}`;
				deltaCls = "is-down";
			} else {
				deltaText = "— 持平";
			}
		}
		rows.push({
			key,
			label: meta.label,
			missing,
			valueText: missing ? "暂缺" : meta.fmt(value),
			deltaText,
			deltaCls,
		});
	}
	return rows;
});

function fmtDelta(key: string, diff: number): string {
	const meta = METRIC_LABELS[key];
	if (!meta) return String(Math.round(diff));
	if (meta.fmt === fmtRate) return `${Math.round(diff * 100)}pp`;
	if (meta.fmt === fmtFen) return fmtFen(diff);
	return String(Math.round(diff));
}

/** 近 7 日窗口（dataDate 结尾，缺快照日 = 灰） */
const weekDays = computed(() => {
	if (!dataDateText.value || !weekRows.value.length) return [];
	const [y, m, d] = dataDateText.value.split("-").map(Number);
	if (!y || !m || !d) return [];
	const byDate = new Map(weekRows.value.map((r) => [r.date, r]));
	const out: { date: string; label: string; grade: string; score: number | null }[] = [];
	for (let i = 6; i >= 0; i--) {
		const date = new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10);
		const row = byDate.get(date);
		out.push({
			date,
			label: date.slice(5).replace("-", "/"),
			grade: row ? row.grade : "",
			score: row ? row.totalScore : null,
		});
	}
	return out;
});

// ─── 数据流 ────────────────────────────────────────────────────────────────

async function load() {
	loading.value = true;
	error.value = "";
	listRows.value = [];
	detail.value = null;
	weekRows.value = [];
	const res = await mallStaffStoreHealth(undefined, 1);
	if (!res) {
		// 签票/请求/解析失败：友好空态，不白屏
		loading.value = false;
		error.value = "门店健康服务暂不可用，请稍后再试";
		return;
	}
	resp.value = res;
	const selfScope = res.scope === "STORE" || res.scope === "SELF";
	if (selfScope) {
		// 服务端已按本店过滤；items 按 date desc 排，取数据日行
		detail.value = res.items.find((it) => it.date === res.dataDate) || res.items[0] || null;
	} else if (drillStoreId.value) {
		// HQ/DEALER 下钻单店：客户端按 storeExternalId 过滤
		detail.value =
			res.items.find((it) => it.storeExternalId === drillStoreId.value && it.date === res.dataDate) ||
			res.items.find((it) => it.storeExternalId === drillStoreId.value) ||
			null;
	} else {
		// 列表：dataDate 当日行，综合分降序（缺分排后），同名稳定
		const rows = res.items.filter((it) => it.date === res.dataDate);
		rows.sort((a, b) => {
			const sa = a.totalScore == null ? -1 : a.totalScore;
			const sb = b.totalScore == null ? -1 : b.totalScore;
			if (sa !== sb) return sb - sa;
			return a.storeName.localeCompare(b.storeName);
		});
		listRows.value = rows;
	}
	loading.value = false;
	// 近 7 日色条：静默拉 days=7，失败/空整块省略（不影响主卡）
	void mallStaffStoreHealth(undefined, 7).then((week) => {
		if (!week || !week.items.length) return;
		let items = week.items;
		if (!selfScope && drillStoreId.value) {
			items = items.filter((it) => it.storeExternalId === drillStoreId.value);
		}
		// 以主数据 dataDate 为窗口终点（7 日请求默认同一终点，防御性再过滤未来日）
		weekRows.value = items.filter((it) => it.date <= res.dataDate).slice(0, 14);
	});
}

onLoad((options: any) => {
	// uni H5 会对 query 再编一层,统一 decode 还原(openStore 先 encodeURIComponent)
	const dec = (v: any) => {
		const s = String(v || "").trim();
		try {
			return s.includes("%") ? decodeURIComponent(s) : s;
		} catch (e) {
			return s;
		}
	};
	drillStoreId.value = dec(options?.store);
	drillStoreName.value = dec(options?.name);
});

onShow(() => {
	load();
});

onPullDownRefresh(async () => {
	await load();
	uni.stopPullDownRefresh();
});

function openStore(row: MallStaffHealthItem) {
	if (!row.storeExternalId) return;
	// name 先 encodeURIComponent;uni H5 会再编一次,onLoad 处再 decode 一次还原(小程序端一次即可)
	const name = encodeURIComponent(row.storeName || "");
	uni.navigateTo({ url: `/pages/store/health?store=${row.storeExternalId}&name=${name}` });
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/index" }),
	});
}
</script>

<style lang="scss" scoped>
.lf-page {
	min-height: 100vh;
	background-color: #f6f5f8;
	padding: 24rpx 32rpx 60rpx;
	box-sizing: border-box;
}

/* 导航（照 points/store-visit 自绘形态） */
.lf-nav {
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 16rpx 0 28rpx;
}

.lf-nav__back {
	padding: 8rpx;
}

.lf-nav__main {
	display: flex;
	flex-direction: column;
	gap: 6rpx;
}

.lf-nav__title {
	font-size: 36rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.lf-nav__sub {
	font-size: 24rpx;
	color: #8a8a92;
}

.lf-card {
	background: #ffffff;
	border-radius: 24rpx;
	padding: 32rpx;
	margin-bottom: 24rpx;
}

/* 区块标题 */
.lf-sec {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	margin: 10rpx 4rpx 18rpx;
}

.lf-sec__title {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.lf-sec__meta {
	font-size: 22rpx;
	color: #8a8a92;
}

/* 状态卡（加载/失败/空态） */
.state-card {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
	align-items: center;
	padding: 64rpx 32rpx;
}

.state-card.is-tap {
	&:active {
		opacity: 0.7;
	}
}

.state-card__text {
	font-size: 28rpx;
	color: #5a5a62;
}

.state-card__retry {
	font-size: 26rpx;
	color: #6e47b0;
	font-weight: 600;
}

.state-card__hint {
	font-size: 22rpx;
	color: #a5a5ad;
	text-align: center;
	line-height: 1.6;
}

/* 图例 */
.legend {
	display: flex;
	align-items: center;
	gap: 24rpx;
	margin-top: 18rpx;
}

.legend__key {
	display: flex;
	align-items: center;
	gap: 8rpx;
}

.legend__dot {
	width: 16rpx;
	height: 16rpx;
	border-radius: 50%;
}

.legend__text {
	font-size: 22rpx;
	color: #8a8a92;
}

.legend__item {
	font-size: 22rpx;
	color: #a5a5ad;
}

/* ─── 列表 ─────────────────────────────────────────────── */
.list-card {
	padding: 8rpx 32rpx;
}

.list-row {
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 26rpx 0;

	& + .list-row {
		border-top: 1rpx solid #f2f2f5;
	}
}

.list-row__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 12rpx;
}

.list-row__name {
	font-size: 30rpx;
	font-weight: 600;
	color: #2a2a2e;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.list-row__dots {
	display: flex;
	gap: 12rpx;
}

.list-row__dot {
	width: 18rpx;
	height: 18rpx;
	border-radius: 50%;
}

.list-row__side {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 6rpx;
}

.list-row__score {
	font-size: 34rpx;
	font-weight: 700;
	color: #2a2a2e;

	&.is-none {
		font-size: 26rpx;
		color: #a5a5ad;
		font-weight: 400;
	}
}

.list-row__grade {
	font-size: 22rpx;
	font-weight: 600;
}

/* ─── 综合分卡 ─────────────────────────────────────────── */
.total-card {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.total-card__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.total-card__label {
	font-size: 26rpx;
	color: #8a8a92;
}

.total-card__grade {
	padding: 6rpx 20rpx;
	border-radius: 999rpx;
}

.total-card__grade-text {
	font-size: 24rpx;
	font-weight: 600;
}

.total-card__score {
	font-size: 88rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.1;

	&.is-none {
		color: #c4c4cc;
	}
}

.total-card__sub {
	font-size: 22rpx;
	color: #a5a5ad;
}

/* ─── 五维卡 ───────────────────────────────────────────── */
.five-card__row {
	display: flex;
	justify-content: space-between;
	gap: 8rpx;
}

.five-card__dim {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12rpx;
	min-width: 0;
}

.five-card__score {
	font-size: 34rpx;
	font-weight: 700;

	/* 暂缺灰态由行内 color 控制 */
}

.five-card__bar {
	width: 100%;
	height: 12rpx;
	border-radius: 999rpx;
	background: #f2f2f5;
	overflow: hidden;
}

.five-card__bar-fill {
	height: 100%;
	border-radius: 999rpx;
}

.five-card__label {
	font-size: 22rpx;
	color: #8a8a92;
}

/* ─── 近 7 日色条 ──────────────────────────────────────── */
.week-card {
	display: flex;
	flex-direction: column;
	gap: 20rpx;
}

.week-card__title {
	font-size: 28rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.week-card__row {
	display: flex;
	justify-content: space-between;
	gap: 8rpx;
}

.week-card__day {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 10rpx;
	min-width: 0;
}

.week-card__score {
	font-size: 22rpx;
	color: #5a5a62;

	&.is-none {
		color: #c4c4cc;
	}
}

.week-card__bar {
	width: 28rpx;
	height: 56rpx;
	border-radius: 10rpx;
}

.week-card__date {
	font-size: 20rpx;
	color: #a5a5ad;
}

/* ─── 指标列表 ─────────────────────────────────────────── */
.metrics-card {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.metrics-card__title {
	font-size: 28rpx;
	font-weight: 700;
	color: #2a2a2e;
	margin-bottom: 8rpx;
}

.metrics-card__empty {
	font-size: 26rpx;
	color: #a5a5ad;
	padding: 24rpx 0;
}

.metric-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	padding: 20rpx 0;

	& + .metric-row {
		border-top: 1rpx solid #f2f2f5;
	}
}

.metric-row__label {
	font-size: 28rpx;
	color: #5a5a62;
}

.metric-row__side {
	display: flex;
	align-items: baseline;
	gap: 16rpx;
}

.metric-row__value {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;

	&.is-missing {
		font-weight: 400;
		color: #a5a5ad;
	}
}

.metric-row__delta {
	font-size: 24rpx;

	&.is-up {
		color: #16a34a;
	}

	&.is-down {
		color: #dc2626;
	}
}
</style>
