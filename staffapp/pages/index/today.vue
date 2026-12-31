<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view class="lf-body">
					<view class="top">
						<text class="lf-wordmark">LUOLIH-FEN</text>
						<text class="lf-submark">罗丽芬经销商助手</text>
					</view>

					<view class="lf-greet">{{ hello }}，{{ mockRole.name }}</view>

					<view class="identity" @tap="onIdentityTap">
						<view class="lf-ava identity__ava" :style="{ background: mockRole.bg, color: mockRole.fg }">
							{{ mockRole.short }}
						</view>
						<view class="identity__meta">
							<text class="identity__role">{{ mockRole.role }}</text>
							<text class="identity__store">{{ mockRole.store }}</text>
						</view>
						<ui-icon class="identity__chev" name="down" :size="24" color="#8A8A92" />
					</view>

					<view class="role-switch">
						<view
							v-for="k in roleOrder"
							:key="k"
							class="role-switch__item"
							:class="{ 'is-on': mockDemo.role === k }"
							@tap="onSwitchRole(k)"
						>
							{{ roleLabel[k] }}
						</view>
					</view>

					<view class="lf-card lf-card--lilac brief">
						<view class="brief__head">
							<view class="brief__spark">
								<ui-icon name="spark" :size="28" color="#2A2A2E" />
							</view>
							<text class="brief__title">小芬 · 今天 08:00 已排好</text>
							<text class="brief__ai">AI 生成</text>
						</view>
						<text class="brief__text">{{ mockRole.brief.headline }}</text>
						<view class="brief__list">
							<view v-for="(it, i) in mockRole.brief.items" :key="i" class="brief__item">
								<view class="brief__n">{{ i + 1 }}</view>
								<view class="brief__main">
									<view class="brief__line">
										<text class="brief__it">{{ it.title }}</text>
										<text class="brief__kind">{{ it.kind }}</text>
									</view>
									<text class="brief__note">{{ it.note }}</text>
								</view>
							</view>
						</view>
						<view class="brief__actions">
							<view
								v-for="a in mockRole.brief.actions"
								:key="a.key"
								class="lf-btn is-sm"
								:class="{ 'is-ghost': a.key !== 'start' }"
								@tap="onBriefAction(a)"
							>
								{{ a.label }}
							</view>
						</view>
					</view>

					<view class="lf-sec">
						<text class="lf-sec__title">{{ mockRole.mtitle }}</text>
					</view>
					<view class="lf-metrics">
						<template v-for="(m, i) in mockRole.metrics" :key="i">
							<view v-if="m.l === MY_CUSTOMERS_LABEL" class="lf-metric" @tap="toCustomers">
								<text class="lf-metric__v">{{ m.v }}</text>
								<text class="lf-metric__l">{{ m.l }}</text>
								<text v-if="m.d" class="lf-metric__d">{{ m.d }}</text>
							</view>
							<view v-else class="lf-metric">
								<text class="lf-metric__v">{{ m.v }}</text>
								<text class="lf-metric__l">{{ m.l }}</text>
								<text v-if="m.d" class="lf-metric__d">{{ m.d }}</text>
							</view>
						</template>
						<settlement-entry-card
							v-if="settlementVisible"
							:role="settlementEntryRole"
							:summary="settlementSummary"
							@tap="toSettlement"
						/>
					</view>

					<view class="lf-sec">
						<text class="lf-sec__title">今天的待办</text>
						<text class="lf-sec__link" @tap="toTasks">全部</text>
					</view>
					<view v-for="t in mockTodo" :key="t.id" class="lf-task" @tap="openTask(t.id)">
						<view class="lf-task__check"></view>
						<view class="lf-task__main">
							<view class="lf-task__top">
								<text class="lf-kind" :class="'is-' + toneOf(t.kind)">{{ kindOf(t.kind) }}</text>
								<text
									class="lf-task__due"
									:class="{ 'is-warn': t.dueKind === 'warn', 'is-overdue': t.dueKind === 'overdue' }"
								>
									{{ t.due }}
								</text>
							</view>
							<text class="lf-task__title">{{ t.title }}</text>
							<text class="lf-task__sub">{{ t.sub }}</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>

					<view class="lf-sec"><text class="lf-sec__title">营销与资讯</text></view>
					<view class="lf-teaser" @tap="toMarketing">
						<view class="lf-teaser__thumb"><ui-icon name="image" :size="56" color="#6E47B0" /></view>
						<view class="lf-teaser__main">
							<text class="lf-teaser__badge">总部派发</text>
							<text class="lf-teaser__title">{{ mktTitle }}</text>
							<text class="lf-teaser__sub">可发朋友圈 / 小红书 / 抖音</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
					<view class="lf-teaser" @tap="openNews(newsId)">
						<view class="lf-teaser__thumb"><ui-icon name="news" :size="56" color="#6E47B0" /></view>
						<view class="lf-teaser__main">
							<text class="lf-teaser__badge">资讯</text>
							<text class="lf-teaser__title">{{ newsTitle }}</text>
							<text class="lf-teaser__sub">{{ newsAi }}</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
				</view>
			</template>

			<!-- 产线：GET /api/staff/today；接口未上线时保留页面骨架和空/错态 -->
			<template v-else>
				<view class="lf-body">
					<view class="top">
						<text class="lf-wordmark">LUOLIH-FEN</text>
						<text class="lf-submark">罗丽芬经销商助手</text>
					</view>

					<!-- 企微未绑定轻提醒：本次启动内可关闭，绑定成功后自动隐藏；体验模式不显示 -->
					<qywx-bind-hint
						:visible="qywxBindVisible"
						:loading="qywxBindLoading"
						@bind="onQywxBind"
						@dismiss="dismissQywxBind"
					/>

					<view class="lf-greet">{{ hello }}，{{ identity.name }}</view>
					<view class="identity" @tap="onIdentityTap">
						<view class="lf-ava identity__ava" :style="{ background: identity.bg, color: identity.fg }">
							{{ identity.short }}
						</view>
						<view class="identity__meta">
							<text class="identity__role">{{ identity.role }}</text>
							<text class="identity__current">当前身份：{{ identity.role }}</text>
							<text class="identity__store">{{ identity.store }}</text>
						</view>
						<ui-icon class="identity__chev" name="down" :size="24" color="#8A8A92" />
					</view>

					<view class="lf-card lf-card--lilac brief">
						<view class="brief__head">
							<view class="brief__spark"><ui-icon name="spark" :size="28" color="#2A2A2E" /></view>
							<text class="brief__title">小芬 · 今日早报</text>
							<text v-if="today.brief.ai" class="brief__ai">AI 生成</text>
						</view>
						<text v-if="loading" class="brief__text">正在生成今天的早报…</text>
						<text v-else-if="error" class="brief__text">{{ error }}</text>
						<text v-else-if="today.brief.headline" class="brief__text">{{ today.brief.headline }}</text>
						<text v-else class="brief__text">今天还没有早报。下拉可刷新。</text>

						<view v-if="today.brief.items.length" class="brief__list">
							<view
								v-for="(it, i) in today.brief.items"
								:key="i"
								class="brief__item"
								@tap="openBriefItem(it)"
							>
								<view class="brief__n">{{ i + 1 }}</view>
								<view class="brief__main">
									<view class="brief__line">
										<text class="brief__it">{{ it.title }}</text>
										<text v-if="it.kind" class="brief__kind">{{ kindOf(it.kind) }}</text>
									</view>
									<text v-if="it.note" class="brief__note">{{ it.note }}</text>
								</view>
							</view>
						</view>
						<view v-if="error" class="brief__actions">
							<view class="lf-btn is-ghost is-sm" @tap="loadToday">重新加载</view>
						</view>
					</view>

					<!-- 本店健康摘要卡(H4,STORE/SELF):失败/空数据整块隐藏,不影响 today 原有渲染 -->
					<view v-if="storeHealth" class="lf-card health-teaser" @tap="toStoreHealth">
						<view class="health-teaser__head">
							<text class="health-teaser__title">本店健康</text>
							<text class="health-teaser__date">数据截至 {{ storeHealthDate || storeHealth.date }}</text>
						</view>
						<view class="health-teaser__row">
							<view class="health-teaser__dots">
								<view
									v-for="d in storeHealthDots"
									:key="d.dim"
									class="health-teaser__dot"
									:style="{ background: d.color }"
								/>
							</view>
							<text class="health-teaser__score">
								{{ storeHealthScore == null ? "暂无综合分" : `综合分 ${storeHealthScore}` }}
							</text>
							<ui-icon name="chev" :size="28" color="#C4C4CC" />
						</view>
					</view>

					<view class="lf-sec"><text class="lf-sec__title">数据速览</text></view>
					<!-- 经销商看板四张卡(item 113)：统一由 guide-overview/stores 的 summary 驱动；
					     失败/空数据整块隐藏，不影响 today 原有渲染；
					     美容师(item 125)由 shownMetrics 在 meiliclub 三卡后追加「我的顾客」卡 -->
					<view
						v-if="shownMetrics.length || guideStores != null || settlementVisible"
						class="lf-metrics"
					>
						<template v-for="(m, i) in shownMetrics" :key="i">
							<view v-if="m.l === MY_CUSTOMERS_LABEL" class="lf-metric" @tap="toCustomers">
								<text class="lf-metric__v">{{ m.v }}</text>
								<text class="lf-metric__l">{{ m.l }}</text>
								<text v-if="m.d" class="lf-metric__d">{{ m.d }}</text>
							</view>
							<view
								v-else-if="drillOf(m)"
								class="lf-metric is-tappable"
								hover-class="lf-metric--hover"
								@tap="onMetricTap(m)"
							>
								<ui-icon class="lf-metric__chev" name="chev" :size="24" color="#A5A5AD" />
								<text class="lf-metric__v">{{ m.v }}</text>
								<text class="lf-metric__l">{{ m.l }}</text>
								<text v-if="m.d" class="lf-metric__d">{{ m.d }}</text>
							</view>
							<view v-else class="lf-metric">
								<text class="lf-metric__v">{{ m.v }}</text>
								<text class="lf-metric__l">{{ m.l }}</text>
								<text v-if="m.d" class="lf-metric__d">{{ m.d }}</text>
							</view>
						</template>
						<view
							v-if="guideStores"
							class="lf-metric is-tappable"
							hover-class="lf-metric--hover"
							@tap="toGuideList"
						>
							<ui-icon class="lf-metric__chev" name="chev" :size="24" color="#A5A5AD" />
							<text class="lf-metric__v">{{ guideStores.summary.guideCount }}</text>
							<text class="lf-metric__l">下辖美导</text>
						</view>
						<view
							v-if="guideStores"
							class="lf-metric is-tappable"
							hover-class="lf-metric--hover"
							@tap="toGuideList"
						>
							<ui-icon class="lf-metric__chev" name="chev" :size="24" color="#A5A5AD" />
							<text class="lf-metric__v">{{ guideVisitRateText }}</text>
							<text class="lf-metric__l">美导到店率</text>
							<text class="lf-metric__d">
								活跃 {{ guideStores.summary.activeGuideCount }}/{{ guideStores.summary.guideCount }} 人
							</text>
						</view>
						<view
							v-if="guideStores"
							class="lf-metric is-tappable"
							hover-class="lf-metric--hover"
							@tap="toStoreHealth"
						>
							<ui-icon class="lf-metric__chev" name="chev" :size="24" color="#A5A5AD" />
							<text class="lf-metric__v">{{ guideStores.summary.storeCount }}</text>
							<text class="lf-metric__l">下辖门店</text>
							<text v-if="guideStores.summary.redStoreCount > 0" class="lf-metric__d">
								待改善 {{ guideStores.summary.redStoreCount }} 家
							</text>
						</view>
						<view
							v-if="guideStores"
							class="lf-metric is-tappable"
							hover-class="lf-metric--hover"
							@tap="toStoreHealthRed"
						>
							<ui-icon class="lf-metric__chev" name="chev" :size="24" color="#A5A5AD" />
							<text class="lf-metric__v">{{ guideStores.summary.redStoreCount }}</text>
							<text class="lf-metric__l">门店待改善</text>
						</view>
						<settlement-entry-card
							v-if="settlementVisible"
							:role="settlementEntryRole"
							:summary="settlementSummary"
							@tap="toSettlement"
						/>
					</view>
					<view v-else class="lf-card lf-card--flat state-card">
						<text class="state-card__text">{{ error ? "数据速览暂不可用" : "暂无数据速览" }}</text>
					</view>

					<!-- 美导巡店签到入口:静默拉 staffGuideStores,失败/非美导身份整卡隐藏 -->
					<view v-if="guideStoresSummary" class="lf-teaser guide-teaser" @tap="toGuideVisit">
						<view class="lf-teaser__thumb"><ui-icon name="check" :size="56" color="#6E47B0" /></view>
						<view class="lf-teaser__main">
							<text class="lf-teaser__badge">美导</text>
							<text class="lf-teaser__title">巡店签到</text>
							<text class="lf-teaser__sub">
								下辖 {{ guideStoresSummary.total }} 家 · 今日已签 {{ guideStoresSummary.checked }} 家
							</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>

					<view class="lf-sec">
						<text class="lf-sec__title">今天的待办</text>
						<text class="lf-sec__link" @tap="toTasks">全部</text>
					</view>
					<view
						v-for="t in today.tasks"
						:key="t.id"
						class="lf-task"
						@tap="openTask(t.id)"
					>
						<view class="lf-task__check"></view>
						<view class="lf-task__main">
							<view class="lf-task__top">
								<text class="lf-kind" :class="'is-' + toneOf(t.kind)">{{ kindOf(t.kind) }}</text>
								<text
									class="lf-task__due"
									:class="{ 'is-warn': t.dueKind === 'warn', 'is-overdue': t.dueKind === 'overdue' }"
								>
									{{ t.due }}
								</text>
							</view>
							<text class="lf-task__title">{{ t.title }}</text>
							<text v-if="t.sub" class="lf-task__sub">{{ t.sub }}</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
					<view v-if="!today.tasks.length" class="lf-empty">
						{{ error ? "待办暂不可用，请下拉重试" : "今天没有待办" }}
					</view>

					<view class="lf-sec"><text class="lf-sec__title">营销与资讯</text></view>
					<view class="lf-teaser" @tap="toMarketing">
						<view class="lf-teaser__thumb"><ui-icon name="image" :size="56" color="#6E47B0" /></view>
						<view class="lf-teaser__main">
							<text class="lf-teaser__badge">营销</text>
							<text class="lf-teaser__title">{{ mktTeaser?.title || "暂无待发内容" }}</text>
							<text class="lf-teaser__sub">{{ mktTeaserSub }}</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
					<view class="lf-teaser" @tap="openTeaserNews">
						<view class="lf-teaser__thumb"><ui-icon name="news" :size="56" color="#6E47B0" /></view>
						<view class="lf-teaser__main">
							<text class="lf-teaser__badge">资讯</text>
							<text class="lf-teaser__title">{{ newsTeaser?.title || "暂无新资讯" }}</text>
							<text class="lf-teaser__sub">{{ newsTeaserSub }}</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
				</view>
			</template>

			<tabbar current="today" />
			<account-switch v-model="switcherVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import SettlementEntryCard from "/@/components/settlement-entry-card.vue";
import QywxBindHint from "/@/components/qywx-bind-hint.vue";
import { computed, ref, shallowRef } from "vue";
import AccountSwitch from "/@/components/account-switch.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { useUserStore } from "/@/cool/store/user";
import {
	mallStaffContentList,
	mallStaffCustomers,
	mallStaffGuideStores,
	mallStaffIdentity,
	mallStaffInfoList,
	mallStaffStoreHealth,
	mallStaffToday,
	type MallGuideStores,
	type MallStaffContentItem,
	type MallStaffInfoItem,
	type MallStaffBriefItem,
	type MallStaffHealth,
	type MallStaffHealthItem,
	type MallStaffMetric,
	type MallStaffToday,
} from "/@/cool/service/mall";
import { staffGuideStores } from "/@/cool/service/staff-guide";
import {
	experience,
	getExperiencePersona,
} from "/@/mock/experience/state";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { useQywxBindHint } from "/@/hooks/use-qywx-bind";
import { toast } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { kindOf, toneOf } from "/@/utils/staff-view";
import { mapRoleLabel, mapScopeLabel, resolveFormaRoleLabel, resolveStaffForma, type StaffForma } from "/@/utils/staff-roles";
import {
	resolveSettlementRole,
	type SettlementBatchSummary,
	type SettlementRoleKind,
} from "/@/utils/settlement";
import { loadSettlementSummary } from "/@/utils/settlement-summary";
import { MY_CUSTOMERS_LABEL, withMyCustomersMetric } from "/@/utils/today-metrics";
import { resolveMetricDrill, type MetricDrillTarget } from "/@/utils/metric-drill";
import {
	runGuardedRequest,
	shouldLoadGuideStores,
	shouldLoadStoreHealth,
} from "/@/utils/today-requests";

const user = useUserStore();
const switcherVisible = ref(false);

// 企微未绑定提示条：判定 / 去绑定（企微内直连登录绑定、普通微信内纯引导弹窗）
const {
	visible: qywxBindVisible,
	binding: qywxBindLoading,
	dismiss: dismissQywxBind,
	onBind: onQywxBind,
	onPageShow: onQywxBindPageShow,
} = useQywxBindHint();

// 演示上下文只在编译期开关打开时动态 import；产线不加载 demo store / 角色切换。
const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
let mockPromise: Promise<any> | null = null;
async function ensureMock() {
	if (!MOCK) return null;
	if (mock.value) return mock.value;
	if (!mockPromise) {
		mockPromise = import("/@/mock/context").then((ctx) => {
			mock.value = ctx;
			return ctx;
		});
	}
	return mockPromise;
}
if (MOCK) void ensureMock();

const roleOrder: Array<"guide" | "manager" | "dealer"> = ["guide", "manager", "dealer"];
const roleLabel: Record<string, string> = { guide: "美导", manager: "店长", dealer: "经销商" };
const mockDemo = computed<any>(() => mock.value?.demo || { role: "guide" });
const mockRole = computed<any>(() => mock.value?.roleData?.() || {
	name: "员工",
	short: "员",
	role: "员工",
	store: "",
	bg: "#EFF6FF",
	fg: "#1D4ED8",
	mtitle: "数据速览",
	metrics: [],
	brief: { headline: "", items: [], actions: [] },
	tasks: [],
	placeholder: "问小芬：今天该做什么？",
});
const mockTodo = computed<any[]>(() => (mock.value ? mock.value.todoList().slice(0, 5) : []));
const mockMkt = computed<any[]>(() => mock.value?.MKT || []);
const mockNews = computed<any[]>(() => mock.value?.NEWS || []);
const mktTitle = computed(() => mockMkt.value[0]?.title || "演示素材");
const newsTitle = computed(() => mockNews.value[0]?.title || "演示资讯");
const newsAi = computed(() => mockNews.value[0]?.ai || "");
const newsId = computed(() => mockNews.value[0]?.id || "");

const hello = computed(() => {
	const h = new Date().getHours();
	if (h < 11) return "早上好";
	if (h < 18) return "下午好";
	return "晚上好";
});

interface IdentityView {
	name: string;
	short: string;
	role: string;
	store: string;
	bg: string;
	fg: string;
}
const identity = ref<IdentityView>({
	name: "员工",
	short: "员",
	role: "员工",
	store: "未关联门店",
	bg: "#EFF6FF",
	fg: "#1D4ED8",
});

function emptyToday(): MallStaffToday {
	return {
		brief: { headline: "", items: [], generatedAt: "", ai: true },
		metrics: [],
		tasks: [],
	};
}
const today = ref<MallStaffToday>(emptyToday());
const loading = ref(false);
const error = ref("");
// 「营销与资讯」入口卡的最新一条真实内容(拉取失败静默,显示引导文案)
const mktTeaser = ref<MallStaffContentItem | null>(null);
const newsTeaser = ref<MallStaffInfoItem | null>(null);

const MKT_CHANNEL_LABEL: Record<string, string> = {
	WECOM_MOMENT: "朋友圈素材",
	XIAOHONGSHU: "小红书素材",
	DOUYIN: "抖音素材",
	GENERIC: "通用物料",
};
const mktTeaserSub = computed(() => {
	const it = mktTeaser.value;
	if (!it) return "进入营销页查看";
	const label = MKT_CHANNEL_LABEL[(it.channel || "").toUpperCase()] || it.channel;
	return label ? `${label} · 点开去成稿` : "点开去成稿";
});
const newsTeaserSub = computed(() => {
	const it = newsTeaser.value;
	if (!it) return "进入资讯页查看";
	return it.aiOneLine || it.summary || "查看详情";
});
let requestSeq = 0;

// ─── 美容师「我的顾客」速览卡 ──────────────────────────────────────────────
// 口径：复用「我的顾客」列表接口 GET /api/staff/customers 的 total
// （绑定 ∪ 企微归属并集，与 pages/customer/list 同源），只取 pageSize=1 的总数；
// 仅美容师形态（SELF + expert）展示并跳列表页；请求失败保持 null（不造 0，整卡隐藏）。
const staffForma = ref<StaffForma>(null);
const myCustomersTotal = ref<number | null>(null);
// 分账结算入口：按会话 scope × identities 推导（员工/店长/经销商/总部可见）
const settlementRole = ref<SettlementRoleKind>(null);
const settlementVisible = computed(() => {
	if (MOCK) return true;
	return settlementRole.value !== null;
});
const settlementEntryRole = computed<SettlementRoleKind>(() => {
	if (MOCK) {
		const r = String(mockDemo.value?.role || "");
		return r === "dealer" ? "dealer" : r === "manager" ? "manager" : "employee";
	}
	return settlementRole.value;
});
// 入口金额卡汇总：会话级缓存；失败保持 null（模板退回 -- 与角色小字，不造 0）
const settlementSummary = ref<SettlementBatchSummary | null>(null);
async function loadSettlementEntrySummary() {
	if (!settlementVisible.value) return;
	const seq = requestSeq;
	const roleKey = MOCK ? String(mockDemo.value?.role || "guide") : undefined;
	const summary = await loadSettlementSummary({ roleKey });
	if (seq !== requestSeq) return;
	settlementSummary.value = summary;
}
const shownMetrics = computed(() =>
	withMyCustomersMetric(today.value.metrics, staffForma.value, myCustomersTotal.value)
);

function toCustomers() {
	uni.navigateTo({ url: "/pages/customer/list" });
}

// ─── 体验模式数据速览下钻 ────────────────────────────────────────────────
// 仅体验态且指标带 key 且能解析出目标时才可点；产线真实接口不下发 key，行为不变。
function drillOf(m: MallStaffMetric): MetricDrillTarget | null {
	if (!experience.active || !m?.key) return null;
	return resolveMetricDrill(experience.role, m.key);
}

function onMetricTap(m: MallStaffMetric) {
	const target = drillOf(m);
	if (!target) return;
	if (target.relaunch) uni.reLaunch({ url: target.url });
	else uni.navigateTo({ url: target.url });
}

function applyIdentity(staff: any = {}) {
	// 徽标与速览/早报/分账入口共用同一次形态推导结果
	const forma = resolveStaffForma(staff);
	staffForma.value = forma;
	// 体验模式：身份卡直接取本地角色人设
	if (experience.active) {
		const p = getExperiencePersona(experience.role);
		if (p) {
			identity.value = {
				name: p.name,
				short: p.avatarText,
				role: p.roleLabel,
				store: p.store,
				bg: p.bg,
				fg: p.fg,
			};
			return;
		}
	}
	const info: any = user.info || {};
	const admin = info.admin || {};
	const scope = String(staff.scope || "");
	const name = staff.name || admin.name || info.name || info.nickname || info.username || "员工";
	identity.value = {
		name: String(name),
		short: String(name).slice(0, 1),
		// 形态优先（与速览卡同口径）；形态未知（HQ/未知）再回落 roleName / scope
		role: resolveFormaRoleLabel(forma) || mapRoleLabel(admin.roleName) || mapScopeLabel(scope) || "员工",
		store: staff.dealerName || admin.dealer?.name || info.dealerName || "未关联门店",
		bg: scope === "HQ" || scope === "DEALER" ? "#ECFDF5" : "#EFF6FF",
		fg: scope === "HQ" || scope === "DEALER" ? "#047857" : "#1D4ED8",
	};
}

async function loadToday() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	staffForma.value = null;
	myCustomersTotal.value = null;
	try {
		const results = await Promise.all([
			MOCK ? ensureMock() : Promise.resolve(null),
			user.get().catch(() => undefined),
			mallStaffIdentity().catch(() => ({})),
		]);
		const staff: any = results[2] || {};
		applyIdentity(staff);
		settlementRole.value = resolveSettlementRole(staff);
		if (MOCK && mock.value) mock.value.initRole(user.info);
		if (seq !== requestSeq) return;
		void loadSettlementEntrySummary();
		if (MOCK) {
			// 演示模式保留 1204 数据，不请求 D1 接口。
			today.value = emptyToday();
		} else {
			today.value = await mallStaffToday();
			// 美容师「我的顾客」数量：复用列表接口 total，静默拉取，失败隐藏卡片
			if (staffForma.value === "beautician") {
				void mallStaffCustomers("", 1, 1)
					.then((res) => {
						if (seq !== requestSeq) return;
						myCustomersTotal.value = res.total;
					})
					.catch(() => {
						if (seq === requestSeq) myCustomersTotal.value = null;
					});
			}
			// 门店健康(H4):仅店长/美导形态请求本店健康摘要卡,复用 requestSeq 防串号;失败静默置空
			if (shouldLoadStoreHealth(staffForma.value)) {
				void runGuardedRequest({
					seq,
					getCurrentSeq: () => requestSeq,
					request: () => mallStaffStoreHealth(undefined, 1),
					onSuccess: (res) => applyStoreHealth(res),
					onFailure: () => {
						storeHealth.value = null;
						storeHealthDate.value = "";
					},
				});
			} else {
				storeHealth.value = null;
				storeHealthDate.value = "";
			}
			// 经销商看板数据(item 113):仅经销商负责人形态请求,失败/空隐藏,复用 requestSeq 防串号
			if (shouldLoadGuideStores(staffForma.value)) {
				void runGuardedRequest({
					seq,
					getCurrentSeq: () => requestSeq,
					request: () => mallStaffGuideStores(30),
					onSuccess: (res) => applyGuideStores(res),
					onFailure: () => {
						guideStores.value = null;
					},
				});
			} else {
				guideStores.value = null;
			}
			// 美导本人巡店签到入口摘要:非美导身份会报错,静默隐藏
			void staffGuideStores()
				.then((res) => {
					if (seq !== requestSeq) return;
					const stores = res?.stores || [];
					guideStoresSummary.value = {
						total: stores.length,
						checked: stores.filter((s) => s.checkedToday).length,
					};
				})
				.catch(() => {
					if (seq === requestSeq) guideStoresSummary.value = null;
				});
			// 「营销与资讯」入口卡的最新一条预览：静默拉取，失败只影响卡片文案
			void Promise.all([
				mallStaffContentList("all", 1, 1),
				mallStaffInfoList("", 1, 1),
			])
				.then(([mkt, news]) => {
					if (seq !== requestSeq) return;
					mktTeaser.value = mkt.items[0] || null;
					newsTeaser.value = news.items[0] || null;
				})
				.catch(() => undefined);
		}
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			today.value = emptyToday();
			guideStores.value = null;
			guideStoresSummary.value = null;
			myCustomersTotal.value = null;
			settlementRole.value = null;
			settlementSummary.value = null;
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

// 页面显示时先处理企微授权页返回重试（复用登录页状态机，不自动循环跳转），再刷新今日数据
useStaffBadgeRefresh(async () => {
	await onQywxBindPageShow();
	await loadToday();
});

// ─── 门店健康入口(H4,按形态分流) ────────────────────────────────────────
// 健康拉取挂在 loadToday(与 today 数据同生命周期,复用 requestSeq 防切换串号),
// 静默拉 days=1;失败/空数据整块隐藏(对齐营销资讯 teaser 的静默先例)。
// scope 由健康接口响应自述,不另发身份请求:
// - STORE/SELF:本店健康摘要卡(五维色点 + 综合分);
// - DEALER/HQ:数据速览区第 5 张同款统计卡「门店待改善」
//   (大数字 = 待改善门店数,即 grade RED 数,口径与健康页列表一致)。
// 分档阈值镜像 STORE_HEALTH_DEFAULTS(80/50)。
const storeHealth = ref<MallStaffHealthItem | null>(null);
const storeHealthDate = ref("");

function healthScoreColor(score: number | null): string {
	if (score == null) return "#C4C4CC";
	if (score >= 80) return "#16A34A";
	if (score >= 50) return "#D97706";
	return "#DC2626";
}

const storeHealthDots = computed(() => {
	const five = storeHealth.value?.fiveScores;
	if (!five) return [];
	return (["acquisition", "visit", "performance", "team", "customer"] as const).map((dim) => ({
		dim,
		color: healthScoreColor(five[dim] ?? null),
	}));
});

const storeHealthScore = computed(() => storeHealth.value?.totalScore ?? null);

/** 健康响应按形态分流:STORE/SELF 本店摘要卡;DEALER/HQ 看板改由 guideStores 驱动 */
function applyStoreHealth(res: MallStaffHealth | null) {
	storeHealth.value = null;
	if (!res || !res.items.length) return;
	// 只取当日快照行(与健康页列表同口径:date === dataDate)
	const rows = res.items.filter((it) => it.date === res.dataDate);
	if (!rows.length) return;
	if (res.scope === "STORE" || res.scope === "SELF") {
		storeHealth.value = rows[0];
		storeHealthDate.value = res.dataDate;
	}
}

function onIdentityTap() {
	// 体验模式：点身份卡回角色选择页
	if (experience.active) {
		uni.navigateTo({ url: "/pages/experience/index?from=bar" });
		return;
	}
	switcherVisible.value = true;
}

function toStoreHealth() {
	uni.navigateTo({ url: "/pages/store/health" });
}

function toStoreHealthRed() {
	uni.navigateTo({ url: "/pages/store/health?grade=RED" });
}

// ─── 经销商看板(item 113):下辖门店 & 美导下钻 ───────────────────────────────
// 与 storeHealth 同模式:独立 ref,不进 today.metrics 数组的解析;
// 仅 scope === "DEALER" 渲染,失败/空/HQ 形态整块隐藏(不影响 today 原有渲染)。
const guideStores = ref<MallGuideStores | null>(null);
// 美导本人巡店签到入口摘要(仅美导身份能拉到):null = 隐藏
const guideStoresSummary = ref<{ total: number; checked: number } | null>(null);

const guideVisitRateText = computed(() => {
	const rate = guideStores.value?.summary.visitRate;
	if (rate == null) return "—";
	return Math.round(rate * 100) + "%";
});

function applyGuideStores(res: MallGuideStores | null) {
	if (!res || res.scope !== "DEALER") {
		guideStores.value = null;
		return;
	}
	guideStores.value = res;
}

function toGuideList() {
	uni.navigateTo({ url: "/pages/guide/list" });
}

function toSettlement() {
	uni.navigateTo({ url: "/pages/settlement/ledgers" });
}

function toGuideVisit() {
	uni.navigateTo({ url: "/pages/guide/visit" });
}

function onSwitchRole(k: "guide" | "manager" | "dealer") {
	if (!mock.value || mockDemo.value.role === k) return;
	mock.value.switchRole(k);
	toast("已切换到「" + roleLabel[k] + "」视角");
	settlementSummary.value = null;
	void loadSettlementEntrySummary();
}

function onBriefAction(a: { key: string; label: string; toast?: string }) {
	if (a.key === "start") {
		const first = mockRole.value.tasks[0];
		if (first) openTask(first.id);
		return;
	}
	if (a.key === "all") return toTasks();
	toast(a.toast || a.label);
}

function openBriefItem(it: MallStaffBriefItem) {
	if (it.taskId) openTask(it.taskId);
	else toTasks();
}

function openTask(id: string) {
	if (MOCK && id === "xf1") {
		toast("这是小芬刚建的 12 条汇总，明天开始逐条跟进");
		return;
	}
	if (!id) return;
	uni.navigateTo({ url: "/pages/task/detail?id=" + encodeURIComponent(id) });
}

function toTasks() {
	uni.reLaunch({ url: "/pages/index/tasks" });
}

function toMarketing() {
	uni.reLaunch({ url: "/pages/index/marketing" });
}

function toNews() {
	uni.reLaunch({ url: "/pages/index/news" });
}

// 产线入口卡：有最新资讯直接进详情，没有则去资讯页
function openTeaserNews() {
	const id = newsTeaser.value?.id || "";
	if (!id) {
		toNews();
		return;
	}
	uni.navigateTo({ url: "/pages/news/detail?id=" + encodeURIComponent(id) });
}

function openNews(id: string) {
	if (!id) return;
	uni.navigateTo({ url: "/pages/news/detail-demo?id=" + encodeURIComponent(id) });
}
</script>

<style lang="scss" scoped>
.top {
	padding-top: 10rpx;
}

.lf-wordmark,
.lf-submark {
	display: block;
}

.identity {
	display: flex;
	align-items: center;
	gap: 16rpx;
	padding: 12rpx 20rpx;
	border-radius: 999rpx;
	background: #fff;
	border: 1rpx solid #e6e6ec;
	box-shadow: 0 12rpx 34rpx rgba(42, 42, 46, 0.04);
	box-sizing: border-box;
	/* 全宽选择条:与下方卡片留出呼吸间距 */
	margin-bottom: 24rpx;
}

.identity__chev {
	margin-left: auto;
}

.identity__ava {
	width: 58rpx;
	height: 58rpx;
	font-size: 26rpx;
	font-weight: 500;
}

.identity__meta {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
	min-width: 0;
}

.identity__role {
	align-self: flex-start;
	padding: 3rpx 13rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	color: #6e47b0;
	font-size: 20rpx;
	font-weight: 500;
	line-height: 1.25;
}

.identity__current {
	font-size: 21rpx;
	color: #6e47b0;
	font-weight: 500;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.identity__store {
	font-size: 23rpx;
	color: #8a8a92;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.role-switch {
	display: inline-flex;
	padding: 5rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	gap: 4rpx;
	margin: 22rpx 0 30rpx;
}

.role-switch__item {
	padding: 13rpx 24rpx;
	border-radius: 999rpx;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
	color: #5c5c64;
}

.role-switch__item.is-on {
	background: #1c1c22;
	color: #fff;
}

.brief__head {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-bottom: 18rpx;
}

.brief__spark {
	width: 44rpx;
	height: 44rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.brief__title {
	font-size: 26rpx;
	font-weight: 500;
}

.brief__ai {
	margin-left: auto;
	font-size: 20rpx;
	color: #6e47b0;
	background: #efe8f7;
	padding: 5rpx 14rpx;
	border-radius: 999rpx;
}

.brief__text {
	display: block;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.6;
	color: #2a2a2e;
	margin-bottom: 22rpx;
}

.brief__list {
	display: flex;
	flex-direction: column;
	gap: 16rpx;
}

.brief__item {
	display: flex;
	align-items: flex-start;
	gap: 15rpx;
}

.brief__n {
	width: 36rpx;
	height: 36rpx;
	border-radius: 50%;
	background: #efe8f7;
	color: #6e47b0;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 21rpx;
	font-weight: 500;
	flex: none;
	margin-top: 2rpx;
}

.brief__main {
	flex: 1;
	min-width: 0;
}

.brief__line {
	display: flex;
	align-items: center;
	gap: 10rpx;
	flex-wrap: wrap;
}

.brief__it {
	font-size: 25rpx;
	font-weight: 500;
}

.brief__kind {
	font-size: 20rpx;
	color: #8a8a92;
}

.brief__note {
	display: block;
	margin-top: 4rpx;
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.45;
}

.brief__actions {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
	margin-top: 26rpx;
}

.state-card {
	padding: 28rpx 32rpx;
}

.state-card__text {
	display: block;
	font-size: 24rpx;
	color: #8a8a92;
}

.lf-task {
	margin-bottom: 0;
}

/* 本店健康摘要卡(H4,SELF) */
.health-teaser {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
}

.health-teaser__head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
}

.health-teaser__title {
	font-size: 28rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.health-teaser__date {
	font-size: 22rpx;
	color: #a5a5ad;
}

.health-teaser__row {
	display: flex;
	align-items: center;
	gap: 16rpx;
}

.health-teaser__dots {
	display: flex;
	align-items: center;
	gap: 12rpx;
}

.health-teaser__dot {
	width: 18rpx;
	height: 18rpx;
	border-radius: 50%;
}

.health-teaser__score {
	flex: 1;
	text-align: right;
	font-size: 24rpx;
	color: #5a5a62;
	font-weight: 600;
}

/* 美导巡店签到入口(数据速览后、待办前) */
.guide-teaser {
	margin-top: 23rpx;
}

/* 可下钻指标卡：右上角 chevron + 按压反馈（不可点卡片保持原样） */
.lf-metric.is-tappable {
	position: relative;
	padding-right: 38rpx;
	transition: opacity 0.12s ease, transform 0.12s ease;
}

.lf-metric.is-tappable:active,
.lf-metric--hover {
	opacity: 0.78;
	transform: scale(0.985);
}

.lf-metric__chev {
	position: absolute;
	top: 14rpx;
	right: 12rpx;
	opacity: 0.8;
}

</style>
