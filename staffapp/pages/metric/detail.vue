<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page metric-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ pageTitle }}</text>
					<text class="lf-nav__sub">{{ pageSubtitle }}</text>
				</view>
			</view>

			<!-- 加载中 / 失败可重试 / 空态：任何情况都保持页面骨架，不白屏 -->
			<view v-if="loading && !detail" class="lf-card state-card">
				<text class="state-card__text">加载中…</text>
			</view>

			<view v-else-if="error" class="lf-card state-card is-tap" @tap="reload">
				<text class="state-card__text">{{ error }}</text>
				<text class="state-card__retry">点击重试</text>
			</view>

			<view v-else-if="!detail" class="lf-card state-card">
				<text class="state-card__text">暂无该指标详情</text>
				<text class="state-card__hint">请从今日页「数据速览」重新进入</text>
			</view>

			<template v-else>
				<!-- 时间范围切换（本月/上月、本周/本月） -->
				<view v-if="detail.periods && detail.periods.length" class="lf-filters">
					<view
						v-for="p in detail.periods"
						:key="p.key"
						class="lf-filters__item"
						:class="{ 'is-on': period === p.key }"
						@tap="setPeriod(p.key)"
					>
						{{ p.label }}
					</view>
				</view>

				<!-- 顶部大数字摘要卡 -->
				<view class="lf-card sum-card">
					<view class="sum-card__head">
						<text class="sum-card__label">{{ detail.summary.label }}</text>
						<text
							v-if="detail.summary.delta"
							class="sum-card__delta"
							:class="deltaClass(detail.summary.tone)"
						>
							{{ detail.summary.delta }}
						</text>
					</view>
					<text class="sum-card__value">{{ detail.summary.value }}</text>
					<view v-if="detail.summary.meta && detail.summary.meta.length" class="sum-meta">
						<view
							v-for="(it, i) in detail.summary.meta"
							:key="i"
							class="sum-meta__item"
						>
							<text class="sum-meta__v">{{ it.value }}</text>
							<text class="sum-meta__l">{{ it.label }}</text>
						</view>
					</view>
					<text v-if="detail.summary.caption" class="sum-card__caption">
						{{ detail.summary.caption }}
					</text>
				</view>

				<!-- 1. 美导：本月登记业绩 / 登记笔数 -->
				<template v-if="detail.type === 'performance' && detail.performance">
					<view class="lf-sec">
						<text class="lf-sec__title">
							登记记录 · {{ detail.performance.totalCount }} 笔
						</text>
						<text class="lf-sec__meta">
							合计 {{ fmtYuan(detail.performance.totalAmountFen) }}
						</text>
					</view>
					<view v-if="!perfRecords.length" class="lf-card state-card">
						<text class="state-card__text">本周期暂无登记记录</text>
					</view>
					<view v-else class="lf-card list-card">
						<view v-for="r in perfRecords" :key="r.id" class="row">
							<view class="row__main">
								<view class="row__top">
									<text class="row__name">{{ r.product }}</text>
									<text class="lf-kind is-quiet">{{ r.source }}</text>
								</view>
								<text class="row__sub">
									{{ shortDate(r.date) }} · {{ r.customerName }} · {{ r.storeName }}
								</text>
							</view>
							<view class="row__side">
								<text class="row__amount">{{ fmtYuan(r.amountFen) }}</text>
								<text class="row__qty">× {{ r.quantity }}</text>
							</view>
						</view>
					</view>
					<view class="foot-actions">
						<view class="lf-btn is-block" @tap="goRegister">去登记业绩</view>
					</view>
					<text class="foot-note">{{ detail.note }}</text>
				</template>

				<!-- 2. 美导 / 店长：回访完成率 -->
				<template v-else-if="detail.type === 'visits' && visits">
					<view class="lf-filters status-filters">
						<view
							v-for="opt in VISIT_STATUS_OPTIONS"
							:key="opt.key"
							class="lf-filters__item"
							:class="{ 'is-on': status === opt.key }"
							@tap="setStatus(opt.key)"
						>
							{{ opt.label }} {{ statusCount(opt.key) }}
						</view>
					</view>

					<!-- 店长：按员工汇总 -->
					<template v-if="visits.scope === 'team'">
						<view class="lf-sec">
							<text class="lf-sec__title">按员工汇总</text>
							<text class="lf-sec__meta">共 {{ teamEmployees.length }} 位</text>
						</view>
						<view v-if="!teamEmployees.length" class="lf-card state-card">
							<text class="state-card__text">当前筛选下暂无员工回访数据</text>
						</view>
						<view v-else class="lf-card list-card">
							<view
								v-for="emp in teamEmployees"
								:key="emp.name"
								class="row"
								@tap="openEmployee(emp.name)"
							>
								<view class="row__main">
									<view class="row__top">
										<text class="row__name">{{ emp.name }}</text>
										<text class="lf-kind is-quiet">{{ emp.sub }}</text>
										<text v-if="emp.overdue > 0" class="lf-kind is-down">
											逾期 {{ emp.overdue }} 条
										</text>
									</view>
									<text class="row__sub">
										已完成 {{ emp.done }} / {{ emp.total }} · 待回访
										{{ emp.pending }} 条
									</text>
									<text v-if="status !== 'all'" class="row__sub">
										当前筛选：{{ statusLabel(status) }}
										{{ emp.statusCounts[status] || 0 }} 条
									</text>
								</view>
								<view class="row__side">
									<text class="row__rate">{{ fmtRate(emp.rate) }}</text>
									<text class="row__rate-label">完成率</text>
								</view>
								<ui-icon name="chev" :size="28" color="#C4C4CC" />
							</view>
						</view>
					</template>

					<!-- 美导本人 / 店长查看某位员工：回访记录 -->
					<template v-else>
						<view v-if="employee" class="back-row" @tap="backToTeam">
							<ui-icon name="back" :size="26" color="#6E47B0" />
							<text class="back-row__text">返回员工列表</text>
						</view>
						<view class="lf-sec">
							<text class="lf-sec__title">
								{{ employee ? `${employee} · 回访记录` : "回访记录" }} ·
								{{ visitRecords.length }} 条
							</text>
							<text class="lf-sec__meta">{{ periodLabel }}口径</text>
						</view>
						<view v-if="!visitRecords.length" class="lf-card state-card">
							<text class="state-card__text">当前筛选下暂无回访记录</text>
						</view>
						<view v-else class="lf-card list-card">
							<view
								v-for="r in visitRecords"
								:key="r.id"
								class="row"
								:class="{ 'is-tap': !!r.taskId }"
								@tap="openVisitRecord(r)"
							>
								<view class="row__main">
									<view class="row__top">
										<text class="row__name">{{ r.customerName }}</text>
										<text class="lf-kind is-quiet">{{ r.visitType }}</text>
									</view>
									<text class="row__sub">{{ dateTimeShort(r.time) }}</text>
								</view>
								<view class="row__side">
									<text class="status-tag" :class="'is-' + r.status">
										{{ statusLabel(r.status) }}
									</text>
								</view>
								<ui-icon
									v-if="r.taskId"
									name="chev"
									:size="28"
									color="#C4C4CC"
								/>
							</view>
						</view>
					</template>
					<text class="foot-note">{{ detail.note }}</text>
				</template>

				<!-- 3. 店长：11 月本店销售 -->
				<template v-else-if="detail.type === 'store-sales' && storeSales">
					<view class="lf-sec">
						<text class="lf-sec__title">员工销售排行</text>
						<text class="lf-sec__meta">合计 {{ fmtYuan(storeSales.amountFen) }}</text>
					</view>
					<view v-if="!storeSales.employees.length" class="lf-card state-card">
						<text class="state-card__text">暂无员工销售数据</text>
					</view>
					<view v-else class="lf-card list-card">
						<view
							v-for="(e, i) in storeSales.employees"
							:key="e.name"
							class="rank-row"
						>
							<text class="rank-row__no" :class="{ 'is-top': i < 3 }">
								{{ i + 1 }}
							</text>
							<view class="rank-row__main">
								<view class="rank-row__top">
									<text class="row__name">{{ e.name }}</text>
									<text class="lf-kind is-quiet">{{ e.role }}</text>
								</view>
								<view class="bar">
									<view
										class="bar__in"
										:style="{ width: barWidth(e.amountFen, maxEmployeeFen) }"
									/>
								</view>
								<text class="row__sub">
									{{ e.orders }} 单 · 占比 {{ e.sharePct }}%
								</text>
							</view>
							<text class="rank-row__amount">{{ fmtYuan(e.amountFen) }}</text>
						</view>
					</view>

					<view class="lf-sec">
						<text class="lf-sec__title">商品 Top</text>
						<text class="lf-sec__meta">共 {{ storeSales.products.length }} 个品种</text>
					</view>
					<view v-if="!storeSales.products.length" class="lf-card state-card">
						<text class="state-card__text">暂无商品销售数据</text>
					</view>
					<view v-else class="lf-card list-card">
						<view
							v-for="(p, i) in storeSales.products"
							:key="p.name"
							class="prod-row"
						>
							<text class="prod-row__no">{{ i + 1 }}</text>
							<view class="prod-row__main">
								<text class="row__name">{{ p.name }}</text>
								<text class="row__sub">售出 {{ p.quantity }} 件</text>
							</view>
							<text class="rank-row__amount">{{ fmtYuan(p.amountFen) }}</text>
						</view>
					</view>

					<view class="lf-sec">
						<text class="lf-sec__title">近 30 日趋势</text>
						<text class="lf-sec__meta">11 月 1 日—11 月 30 日</text>
					</view>
					<view class="lf-card trend-card">
						<view class="trend-bars">
							<view
								v-for="(t, i) in storeSales.trend"
								:key="i"
								class="trend-bars__col"
							>
								<view
									class="trend-bars__bar"
									:style="{ height: barHeight(t.amountFen, maxTrendFen) }"
								/>
							</view>
						</view>
						<view class="trend-axis">
							<text>{{ storeSales.trend[0]?.date || "" }}</text>
							<text>
								{{ storeSales.trend[storeSales.trend.length - 1]?.date || "" }}
							</text>
						</view>
						<text class="trend-card__foot">
							日均 {{ fmtYuan(Math.round(storeSales.amountFen / 30)) }} · 单日最高
							{{ fmtYuan(maxTrendFen) }}
						</text>
					</view>

					<view class="lf-sec">
						<text class="lf-sec__title">近期成交记录</text>
						<text class="lf-sec__meta">最近 {{ storeSales.recent.length }} 单</text>
					</view>
					<view v-if="!storeSales.recent.length" class="lf-card state-card">
						<text class="state-card__text">暂无近期成交记录</text>
					</view>
					<view v-else class="lf-card list-card">
						<view v-for="r in storeSales.recent" :key="r.id" class="row">
							<view class="row__main">
								<view class="row__top">
									<text class="row__name">{{ r.product }}</text>
									<text class="lf-kind is-quiet">{{ r.employee }}</text>
								</view>
								<text class="row__sub">
									{{ r.date }} · {{ r.customerName }} · × {{ r.quantity }}
								</text>
							</view>
							<view class="row__side">
								<text class="row__amount">{{ fmtYuan(r.amountFen) }}</text>
							</view>
						</view>
					</view>
					<text class="foot-note">{{ detail.note }}</text>
				</template>

				<!-- 4. 店长：低库存品种 -->
				<template v-else-if="detail.type === 'low-stock' && detail.lowStock">
					<view class="lf-sec">
						<text class="lf-sec__title">
							低库存品种 · {{ detail.lowStock.count }} 项
						</text>
						<text class="lf-sec__meta">按紧急程度排列</text>
					</view>
					<view v-if="!detail.lowStock.products.length" class="lf-card state-card">
						<text class="state-card__text">暂无低库存品种</text>
						<text class="state-card__hint">当前在售品种库存均在安全线以上</text>
					</view>
					<view
						v-for="p in detail.lowStock.products"
						:key="p.id"
						class="lf-card stock-card"
					>
						<view class="stock-card__head">
							<view class="stock-card__main">
								<text class="stock-card__name">{{ p.name }}</text>
								<text class="stock-card__spec">
									{{ p.spec }} · 单位：{{ p.unit }}
								</text>
							</view>
							<view class="stock-card__now">
								<text class="stock-card__now-v">
									{{ p.stock }} {{ p.unit }}
								</text>
								<text class="stock-card__now-l">
									当前库存 / 安全线 {{ p.safetyLine }} {{ p.unit }}
								</text>
							</view>
						</view>
						<view class="stock-grid">
							<view class="stock-grid__item">
								<text class="stock-grid__v">{{ p.safetyLine }} {{ p.unit }}</text>
								<text class="stock-grid__l">安全线</text>
							</view>
							<view class="stock-grid__item">
								<text class="stock-grid__v">{{ p.daysLeft }} 天</text>
								<text class="stock-grid__l">剩余可售天数</text>
							</view>
							<view class="stock-grid__item">
								<text class="stock-grid__v">{{ p.sales30 }} {{ p.unit }}</text>
								<text class="stock-grid__l">近 30 天销量</text>
							</view>
						</view>
						<view class="stock-card__foot">
							<text class="stock-card__suggest">
								补货建议：建议补货 {{ p.suggestReplenish }} {{ p.unit }}
							</text>
							<text class="stock-card__note">{{ p.note }}</text>
						</view>
					</view>
					<text class="foot-note">{{ detail.note }}</text>
				</template>

				<!-- 5. 美容师：本店今日售出 -->
				<template v-else-if="detail.type === 'today-sales' && todaySales">
					<view class="lf-sec">
						<text class="lf-sec__title">
							今日售出记录 · {{ todaySales.records.length }} 单
						</text>
						<text class="lf-sec__meta">{{ todaySales.totalQuantity }} 件</text>
					</view>
					<view v-if="!todaySales.records.length" class="lf-card state-card">
						<text class="state-card__text">今日暂无售出记录</text>
					</view>
					<view v-else class="lf-card list-card">
						<view
							v-for="r in todaySales.records"
							:key="r.id"
							class="row"
							:class="{ 'is-tap': !!r.customerId }"
							@tap="openCustomer(r.customerId)"
						>
							<view class="row__main">
								<view class="row__top">
									<text class="row__name">{{ r.customerName }}</text>
									<text class="lf-kind is-quiet">{{ r.itemName }}</text>
								</view>
								<text class="row__sub">
									{{ shortTime(r.time) }} · × {{ r.quantity }} 件
								</text>
							</view>
							<view class="row__side">
								<text class="row__amount">{{ fmtYuan(r.amountFen) }}</text>
							</view>
							<ui-icon
								v-if="r.customerId"
								name="chev"
								:size="28"
								color="#C4C4CC"
							/>
						</view>
					</view>
					<text class="foot-note">{{ detail.note }}</text>
				</template>

				<!-- 未知 type / 明细结构缺失兜底 -->
				<view v-else class="lf-card state-card">
					<text class="state-card__text">暂无该指标明细数据</text>
					<text class="state-card__hint">可稍后下拉刷新重试</text>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import UiIcon from "/@/components/ui-icon.vue";
import { computed, ref } from "vue";
import { onLoad, onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import {
	mallStaffMetricDetail,
	type MallMetricDetail,
	type MallMetricDetailParams,
} from "/@/cool/service/mall";
import { formatDateTime } from "/@/utils/datetime";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";

/**
 * 指标详情页（体验模式数据速览下钻）：/pages/metric/detail?type=<...>
 * 仅体验态可达，数据走 mallStaffMetricDetail → GET /api/staff/metric-detail（本地 mock 拦截）。
 * 所有汇总数字由 mock 明细同源计算，页面只做展示与筛选。
 */

type VisitStatusKey = "all" | "done" | "pending" | "overdue";

const TYPE_FALLBACK_TITLE: Record<string, string> = {
	performance: "登记业绩",
	visits: "回访完成率",
	"store-sales": "本店销售",
	"low-stock": "低库存品种",
	"today-sales": "本店今日售出",
};
const TYPE_FALLBACK_SUB: Record<string, string> = {
	performance: "本月登记业绩与明细",
	visits: "回访完成情况与明细",
	"store-sales": "11 月本店销售与排行",
	"low-stock": "低于安全库存的品种",
	"today-sales": "本店今日售出与明细",
};
const VISIT_STATUS_OPTIONS: Array<{ key: VisitStatusKey; label: string }> = [
	{ key: "all", label: "全部" },
	{ key: "done", label: "已完成" },
	{ key: "pending", label: "待回访" },
	{ key: "overdue", label: "逾期" },
];

const detailType = ref("");
const period = ref("");
const status = ref<VisitStatusKey>("all");
const employee = ref("");
const detail = ref<MallMetricDetail | null>(null);
const loading = ref(true);
const error = ref("");
let requestSeq = 0;

const pageTitle = computed(
	() => detail.value?.title || TYPE_FALLBACK_TITLE[detailType.value] || "指标详情"
);
const pageSubtitle = computed(
	() => detail.value?.subtitle || TYPE_FALLBACK_SUB[detailType.value] || "数据速览下钻"
);
const periodLabel = computed(() => {
	const hit = detail.value?.periods?.find((p) => p.key === period.value);
	if (hit) return hit.label;
	return detail.value?.period === "week" ? "本周" : "本月";
});

const perfRecords = computed(() => detail.value?.performance?.records || []);
const visits = computed(() => detail.value?.visits || null);
const visitRecords = computed(() => visits.value?.records || []);
const storeSales = computed(() => detail.value?.storeSales || null);
const todaySales = computed(() => detail.value?.todaySales || null);

const teamEmployees = computed(() => {
	const list = visits.value?.employees || [];
	if (status.value === "all") return list;
	return list.filter((e) => (e.statusCounts?.[status.value] || 0) > 0);
});

const maxEmployeeFen = computed(() => {
	const list = storeSales.value?.employees || [];
	return list.reduce((max, e) => Math.max(max, e.amountFen || 0), 0) || 1;
});
const maxTrendFen = computed(() => {
	const list = storeSales.value?.trend || [];
	return list.reduce((max, t) => Math.max(max, t.amountFen || 0), 0) || 1;
});

function safeDecode(value: unknown): string {
	const raw = String(value || "");
	try {
		return decodeURIComponent(raw);
	} catch (e) {
		return raw;
	}
}

function fmtYuan(fen: number): string {
	const abs = Math.abs(Math.round(Number(fen) || 0));
	const yuan = Math.floor(abs / 100);
	const cent = abs % 100;
	const intStr = String(yuan).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	const sign = fen < 0 ? "-" : "";
	return `${sign}¥${intStr}${cent ? "." + String(cent).padStart(2, "0") : ""}`;
}

function fmtRate(rate: number | null | undefined): string {
	if (rate == null || !Number.isFinite(rate)) return "—";
	return (rate * 100).toFixed(1) + "%";
}

function deltaClass(tone?: string): string {
	if (tone === "down") return "is-down";
	if (tone === "up") return "is-up";
	return "is-quiet";
}

function shortDate(date: string): string {
	const s = String(date || "");
	return s.length >= 10 ? s.slice(5) : s;
}

function dateTimeShort(iso: string): string {
	const full = formatDateTime(iso, "");
	return full ? full.slice(5) : "—";
}

function shortTime(iso: string): string {
	const full = formatDateTime(iso, "");
	return full ? full.slice(11, 16) || full : "—";
}

function statusLabel(key: string): string {
	if (key === "done") return "已完成";
	if (key === "pending") return "待回访";
	if (key === "overdue") return "逾期";
	return "全部";
}

function statusCount(key: VisitStatusKey): number {
	return visits.value?.statusCounts?.[key] ?? 0;
}

function barWidth(amount: number, max: number): string {
	const pct = max > 0 ? Math.max(4, Math.round((amount / max) * 100)) : 0;
	return pct + "%";
}

function barHeight(amount: number, max: number): string {
	const pct = max > 0 ? Math.max(4, Math.round((amount / max) * 100)) : 0;
	return pct + "%";
}

async function load(opts: { reset?: boolean } = {}) {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	if (opts.reset) detail.value = null;
	try {
		const params: MallMetricDetailParams = {};
		if (period.value) params.period = period.value;
		if (status.value !== "all") params.status = status.value;
		if (employee.value) params.employee = employee.value;
		const res = await mallStaffMetricDetail(detailType.value, params);
		if (seq !== requestSeq) return;
		detail.value = res;
		if (res.period && !period.value) period.value = res.period;
	} catch (err: any) {
		if (seq !== requestSeq) return;
		detail.value = null;
		error.value = staffServiceErrorMessage(err);
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

function reload() {
	void load({ reset: true });
}

function setPeriod(key: string) {
	if (period.value === key) return;
	period.value = key;
	void load({ reset: true });
}

function setStatus(key: VisitStatusKey) {
	if (status.value === key) return;
	status.value = key;
	void load();
}

function openEmployee(name: string) {
	employee.value = name;
	void load({ reset: true });
}

function backToTeam() {
	employee.value = "";
	void load({ reset: true });
}

function openVisitRecord(r: { taskId?: string }) {
	if (!r.taskId) return;
	uni.navigateTo({ url: "/pages/task/detail?id=" + encodeURIComponent(r.taskId) });
}

function openCustomer(customerId?: string) {
	if (!customerId) return;
	uni.navigateTo({ url: "/pages/customer/detail?id=" + encodeURIComponent(customerId) });
}

function goRegister() {
	uni.navigateTo({ url: "/pages/performance/register" });
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/today" }),
	});
}

onLoad((options: any) => {
	detailType.value = safeDecode(options?.type || "").trim();
	period.value = safeDecode(options?.period || "").trim();
});

onShow(() => {
	// onLoad 先于 onShow；首屏与返回本页均重新拉取当前筛选条件
	if (!detailType.value) {
		loading.value = false;
		error.value = "缺少指标类型参数";
		return;
	}
	void load();
});

onPullDownRefresh(async () => {
	if (detailType.value) await load();
	uni.stopPullDownRefresh();
});
</script>

<style lang="scss" scoped>
.metric-page {
	min-height: 100vh;
	background-color: #f6f5f8;
	padding: 24rpx 32rpx 60rpx;
	box-sizing: border-box;
}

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
	flex: 1;
	min-width: 0;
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
	border-radius: 32rpx;
	padding: 32rpx;
	margin-bottom: 24rpx;
}

.state-card {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
	align-items: center;
	padding: 64rpx 32rpx;
}

.state-card.is-tap:active {
	opacity: 0.7;
}

.state-card__text {
	font-size: 28rpx;
	color: #5a5a62;
	text-align: center;
}

.state-card__retry {
	font-size: 26rpx;
	color: #6e47b0;
	font-weight: 600;
}

.state-card__hint {
	font-size: 23rpx;
	color: #a5a5ad;
	text-align: center;
}

.lf-sec {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	margin: 38rpx 0 18rpx;
	padding: 0 4rpx;
}

.lf-sec__title {
	font-size: 32rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.lf-sec__meta {
	font-size: 22rpx;
	color: #8a8a92;
}

/* 顶部摘要卡 */
.sum-card {
	display: flex;
	flex-direction: column;
	gap: 16rpx;
	background: linear-gradient(180deg, #f7f2fb 0%, #ffffff 100%);
	border: 1rpx solid rgba(230, 230, 236, 0.9);
}

.sum-card__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
}

.sum-card__label {
	font-size: 24rpx;
	color: #5a5a62;
}

.sum-card__delta {
	font-size: 23rpx;
	font-weight: 600;
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	color: #6e47b0;

	&.is-up {
		background: #e8f7ee;
		color: #16a34a;
	}

	&.is-down {
		background: #fdecea;
		color: #dc2626;
	}

	&.is-quiet {
		background: #f0f0f4;
		color: #8a8a92;
	}
}

.sum-card__value {
	font-size: 64rpx;
	font-weight: 700;
	line-height: 1.15;
	color: #2a2a2e;
	letter-spacing: 1rpx;
}

.sum-meta {
	display: flex;
	flex-wrap: wrap;
	gap: 28rpx 44rpx;
	padding-top: 8rpx;
}

.sum-meta__item {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
}

.sum-meta__v {
	font-size: 30rpx;
	font-weight: 600;
	color: #2a2a2e;
}

.sum-meta__l {
	font-size: 21rpx;
	color: #8a8a92;
}

.sum-card__caption {
	font-size: 22rpx;
	color: #a5a5ad;
	line-height: 1.5;
}

/* 周期 / 状态筛选 */
.lf-filters {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
	margin-bottom: 24rpx;
}

.status-filters {
	margin-top: 4rpx;
}

.lf-filters__item {
	padding: 12rpx 26rpx;
	border-radius: 999rpx;
	background: #ffffff;
	border: 1rpx solid #e6e6ec;
	font-size: 24rpx;
	color: #5a5a62;
	line-height: 1.2;
}

.lf-filters__item.is-on {
	background: #2a2a2e;
	border-color: #2a2a2e;
	color: #ffffff;
	font-weight: 500;
}

/* 列表 */
.list-card {
	padding: 8rpx 32rpx;
}

.row {
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding: 26rpx 0;
}

.row + .row {
	border-top: 1rpx solid #f2f2f5;
}

.row.is-tap:active {
	opacity: 0.72;
}

.row__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.row__top {
	display: flex;
	align-items: center;
	gap: 12rpx;
	flex-wrap: wrap;
}

.row__name {
	font-size: 29rpx;
	font-weight: 600;
	color: #2a2a2e;
}

.row__sub {
	font-size: 23rpx;
	color: #8a8a92;
	line-height: 1.45;
}

.row__side {
	flex: none;
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 6rpx;
}

.row__amount {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.row__qty {
	font-size: 21rpx;
	color: #a5a5ad;
}

.row__rate {
	font-size: 32rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.row__rate-label {
	font-size: 21rpx;
	color: #a5a5ad;
}

.lf-kind {
	display: inline-flex;
	align-items: center;
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	font-size: 20rpx;
	font-weight: 500;
	line-height: 1.15;

	&.is-quiet {
		background: #f0f0f4;
		color: #8a8a92;
	}

	&.is-down {
		background: #fdecea;
		color: #dc2626;
	}
}

.status-tag {
	font-size: 22rpx;
	font-weight: 600;
	padding: 6rpx 16rpx;
	border-radius: 999rpx;
	background: #f0f0f4;
	color: #8a8a92;

	&.is-done {
		background: #e8f7ee;
		color: #16a34a;
	}

	&.is-pending {
		background: #efe8f7;
		color: #6e47b0;
	}

	&.is-overdue {
		background: #fdecea;
		color: #dc2626;
	}
}

.back-row {
	display: inline-flex;
	align-items: center;
	gap: 8rpx;
	padding: 12rpx 4rpx 4rpx;
}

.back-row__text {
	font-size: 25rpx;
	font-weight: 500;
	color: #6e47b0;
}

/* 员工排行 / 商品 Top */
.rank-row,
.prod-row {
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding: 24rpx 0;
}

.rank-row + .rank-row,
.prod-row + .prod-row {
	border-top: 1rpx solid #f2f2f5;
}

.rank-row__no,
.prod-row__no {
	width: 40rpx;
	height: 40rpx;
	border-radius: 50%;
	background: #f0f0f4;
	color: #8a8a92;
	font-size: 22rpx;
	font-weight: 600;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.rank-row__no.is-top {
	background: #efe8f7;
	color: #6e47b0;
}

.rank-row__main,
.prod-row__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.rank-row__top {
	display: flex;
	align-items: center;
	gap: 10rpx;
}

.rank-row__amount {
	flex: none;
	font-size: 29rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.bar {
	height: 10rpx;
	border-radius: 999rpx;
	background: #f2f2f5;
	overflow: hidden;
}

.bar__in {
	height: 100%;
	border-radius: 999rpx;
	background: linear-gradient(90deg, #6e47b0 0%, #a78bd8 100%);
}

/* 趋势柱条 */
.trend-card {
	display: flex;
	flex-direction: column;
	gap: 16rpx;
}

.trend-bars {
	display: flex;
	align-items: flex-end;
	gap: 6rpx;
	height: 180rpx;
	padding-top: 8rpx;
}

.trend-bars__col {
	flex: 1;
	height: 100%;
	display: flex;
	align-items: flex-end;
}

.trend-bars__bar {
	width: 100%;
	border-radius: 6rpx 6rpx 2rpx 2rpx;
	background: linear-gradient(180deg, #8a67c4 0%, #6e47b0 100%);
	min-height: 6rpx;
}

.trend-axis {
	display: flex;
	justify-content: space-between;
	font-size: 20rpx;
	color: #a5a5ad;
}

.trend-card__foot {
	font-size: 22rpx;
	color: #8a8a92;
}

/* 低库存卡 */
.stock-card {
	display: flex;
	flex-direction: column;
	gap: 24rpx;
}

.stock-card__head {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 20rpx;
}

.stock-card__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 6rpx;
}

.stock-card__name {
	font-size: 32rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.stock-card__spec {
	font-size: 22rpx;
	color: #8a8a92;
}

.stock-card__now {
	flex: none;
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 4rpx;
}

.stock-card__now-v {
	font-size: 40rpx;
	font-weight: 700;
	color: #dc2626;
	line-height: 1.1;
}

.stock-card__now-l {
	font-size: 20rpx;
	color: #a5a5ad;
}

.stock-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 16rpx;
	background: #f8f7fb;
	border-radius: 24rpx;
	padding: 22rpx;
}

.stock-grid__item {
	display: flex;
	flex-direction: column;
	gap: 6rpx;
	min-width: 0;
}

.stock-grid__v {
	font-size: 28rpx;
	font-weight: 600;
	color: #2a2a2e;
}

.stock-grid__l {
	font-size: 20rpx;
	color: #8a8a92;
}

.stock-card__foot {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.stock-card__suggest {
	font-size: 25rpx;
	font-weight: 600;
	color: #6e47b0;
}

.stock-card__note {
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.5;
}

.foot-actions {
	margin: 32rpx 0 8rpx;
}

.foot-note {
	display: block;
	margin-top: 24rpx;
	font-size: 21rpx;
	color: #a5a5ad;
	line-height: 1.5;
	text-align: center;
}
</style>
