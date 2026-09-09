<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
  <view class="point-records" :class="{ 'expert-mode': mode.isExpertMode }">
    <!-- 品牌选择（当前模式生效品牌多于1个时横滑；美容师模式仅展示有美容师账户的品牌） -->
    <scroll-view scroll-x class="brand-tabs" v-if="brand.effectiveAccounts.length > 1">
      <view class="brand-tab" :class="{ active: acc.brandId === brand.currentBrandId }"
        v-for="acc in brand.effectiveAccounts" :key="acc.brandId" @click="switchBrand(acc.brandId)">
        <image v-if="acc.brandLogo" :src="acc.brandLogo" class="brand-tab-logo" />
        <text class="brand-tab-name">{{ acc.brandName || '品牌' }}</text>
      </view>
    </scroll-view>

    <!-- 可用积分区域 -->
    <view class="points-header">
      <view class="available-points">
        <text class="points-label">{{ currentBrandName }} {{ mode.isExpertMode ? '销售积分' : '可用积分' }}</text>
        <text class="points-value">{{ userPoints || 0 }}</text>
      </view>
    </view>

    <!-- 筛选标签 -->
    <view class="filter-tabs">
      <view class="tab" :class="{ active: currentTab === index }" v-for="(tab, index) in tabs" :key="index"
        @click="switchTab(index)">
        {{ tab.label }}
      </view>
    </view>

    <!-- 积分记录列表 -->
    <view class="records-list">
      <view v-for="item in filteredList" :key="item.id" class="record-item">
        <view class="record-content">
          <view class="record-left">
            <view class="record-info">
              <text class="record-title">{{ getRecordTitle(item) }}</text>
              <text class="record-desc">{{ item.description || getRecordDesc(item) }}</text>
              <text class="record-time">{{ formatTime(item.createTime) }}</text>
            </view>
          </view>
          <view class="record-right">
            <view class="points-info">
              <text class="record-points" :class="{
                'positive': item.points > 0,
                'negative': item.points < 0,
                'pending': item.status === 0
              }">
                {{ item.points > 0 ? '+' + item.points : item.points }}
              </text>
              <text v-if="item.status === 0" class="status-text">未到账</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 空状态统一用 cool-ui 的 cl-empty（fixed=false 保持随列表内联展示，图标用 static/empty/comm.png） -->
      <cl-empty v-if="filteredList.length === 0" text="暂无记录" :fixed="false" padding="80rpx 0" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, computed, onMounted } from 'vue';
import { usePager, service } from "/@/cool";
import { useUserStore } from '/@/cool/store/user';
import { useBrandStore } from '/@/cool/store/brand';
import { useModeStore } from '/@/cool/store/mode';

const themeStore = useThemeStore();

const { onRefresh, list } = usePager();
const user = useUserStore();
const brand = useBrandStore();
const mode = useModeStore();

// 当前选中的标签
const currentTab = ref(0);

// 当前品牌名称（来自全局 store 的生效品牌列表）
const currentBrandName = computed(() =>
  brand.effectiveAccounts.find(b => b.brandId === brand.currentBrandId)?.brandName || '当前品牌'
);

// 用户当前品牌可用积分
const userPoints = ref(0);

// 当前查询绑定的品牌 ID（捕获切换时值，避免竞态）
const activeBrandId = ref<number | undefined>(undefined);

// 筛选标签
const tabs = [
  { label: '全部', value: 'all' },
  { label: '已获得', value: 'earned' },
  { label: '已消耗', value: 'consumed' }
];

// 积分来源字典
const dict = ref([
  { label: '购买正品扫码', value: 'BUY_PRODUCT' },
  { label: '积分商城兑换', value: 'EXCHANGE_GIFT' },
  { label: '推荐购买', value: 'SALE_RECOMMEND' },
  { label: '退货回收', value: 'RETURN' }
]);

// 过滤后的列表（按品牌 + 筛选标签双保险）
const filteredList = computed(() => {
  const filterList = list.value.filter((item: any) => {
    // 服务端已按 brandId 过滤，但客户顿二次过滤避免竞态
    if (activeBrandId.value && item.brandId !== activeBrandId.value) return false;
    if (item.status === 2) return false;
    return true;
  });
  if (currentTab.value === 0) return filterList; // 全部
  if (currentTab.value === 1) return filterList.filter((item: any) => item.points > 0); // 已获得
  if (currentTab.value === 2) return filterList.filter((item: any) => item.points < 0); // 已消耗
  return filterList;
});

// 切换标签
function switchTab(index: number) {
  currentTab.value = index;
}

// 切换品牌 → 同步到全局 store，刷新流水与余额
function switchBrand(brandId: number) {
  if (brand.currentBrandId === brandId) return;
  brand.switchBrand(brandId);
  currentTab.value = 0;
  // 记录当前切换的品牌 ID，用于客户端二次过滤
  activeBrandId.value = brandId;
  refresh({ page: 1 });
  loadPoints();
}

// 获取记录标题（美容师模式下「推荐购买」显示为「销售奖励」，与销售积分语境一致）
function getRecordTitle(item: any) {
  const dictItem = dict.value.find(e => e.value === item.source);
  if (mode.isExpertMode && item.source === 'SALE_RECOMMEND') {
    return '销售奖励';
  }
  return dictItem?.label || '未知来源';
}

// 获取记录描述（仅 description 为空时的回退文案，按模式与积分方向区分）
function getRecordDesc(item: any) {
  if (item.points > 0) {
    return mode.isExpertMode ? '推荐购买返销售积分' : '买产品返积分';
  } else {
    return '积分商城兑换';
  }
}

// 格式化时间
function formatTime(time: string) {
  if (!time) return '';
  const date = new Date(time);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

function refresh(params?: any) {
  const { data, next } = onRefresh(params);
  // 优先使用全局品牌的当前品牌，未设置时回退到用户默认品牌
  const effectiveBrandId = brand.currentBrandId || user.info?.brandId;
  if (effectiveBrandId) {
    activeBrandId.value = effectiveBrandId;
  }
  next(service.user.accountRecord.page({
    ...data,
    userId: user.info?.id,
    brandId: effectiveBrandId,
    // 按浏览模式的积分池过滤流水：用户模式购买池（0）、美容师模式销售池（1）
    pool: mode.isExpertMode ? 1 : 0,
  }));
}

// 取当前品牌余额
async function loadPoints() {
  const effectiveBrandId = brand.currentBrandId || user.info?.brandId;
  if (!user.info?.id || !effectiveBrandId) {
    userPoints.value = 0;
    return;
  }
  try {
    const acc = await service.user.account.getAccountInfoByUserId({
      userId: user.info.id,
      brandId: effectiveBrandId,
    });
    // 余额随浏览模式切换：美容师模式取销售积分，用户模式取可用（购买）积分
    userPoints.value = acc ? (mode.isExpertMode ? acc.salePoints : acc.currentPoints) || 0 : 0;
  } catch (e) {
    userPoints.value = 0;
  }
}

onMounted(async () => {
  // 优先使用全局 store 中的品牌数据
  if (brand.brandAccounts.length === 0 && user.info?.id) {
    // 如果 store 中没有数据（首次进入），主动拉取
    try {
      const accounts = await service.user.account.listByUserId({ userId: user.info?.id });
      brand.initBrand(accounts);
    } catch (e) {
      // 静默失败，使用已有数据
    }
  } else if (brand.brandAccounts.length > 0 && !brand.currentBrandId) {
    // 已有账户列表但未选中品牌（首页/扫码页可能只 set 了列表）→ 默认选中第一个
    brand.switchBrandByIndex(0);
  }
  refresh();
  await loadPoints();
});
</script>

<style lang="scss" scoped>
.point-records {
  background: $app-bg-page;
  min-height: 100vh;
}

.brand-tabs {
  background: $app-bg-card;
  white-space: nowrap;
  padding: 16rpx 24rpx;
  border-bottom: 1rpx solid $app-border-color;

  .brand-tab {
    display: inline-flex;
    align-items: center;
    gap: 8rpx;
    padding: 12rpx 24rpx;
    margin-right: 16rpx;
    border-radius: $app-radius-pill; // tab 胶囊
    background: $app-bg-fill;
    font-size: $app-font-body;
    color: $app-text-2;

    &.active {
      background: $app-gradient-primary;
      color: $app-text-inverse;
    }

    .brand-tab-logo {
      width: 32rpx;
      height: 32rpx;
      border-radius: 50%;
    }

    .brand-tab-name {
      font-size: $app-font-body;
    }
  }
}

.points-header {
  background: $app-bg-card;
  padding: 48rpx 32rpx 40rpx 32rpx;
  text-align: center;
}

.available-points {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
}

.points-label {
  font-size: $app-font-body-lg;
  color: $app-text-2;
}

// 头部大数字：hero 字号 + 数字字族（原 80rpx 系统字体族硬编码已删除归档）
.points-value {
  font-size: $app-font-display-hero;
  font-weight: bold;
  color: $app-text-1;
  font-family: $app-font-number;
}

/* 美容师模式主题：余额区换紫金渐变，与首页美容师模式视觉一致 */
.point-records.expert-mode {
  // 美容师模式头部：紫金渐变归 $app-gradient-card-expert（就近 token，与首页美容师卡同底）
  .points-header {
    background: $app-gradient-card-expert;
  }

  .points-label {
    color: rgba($app-dark-gold, 0.7);
  }

  .points-value {
    color: $app-dark-gold;
  }
}

.filter-tabs {
  background: $app-bg-card;
  display: flex;
  padding: 0 32rpx;
  border-bottom: 1rpx solid $app-border-color;
}

.tab {
  padding: 24rpx 0;
  margin-right: 48rpx;
  font-size: $app-font-body;
  color: $app-text-3;
  position: relative;

  &.active {
    color: $app-text-1;
    font-weight: 500;

    &::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 4rpx;
      background: $app-color-primary;
    }
  }
}

.records-list {
  padding: 20rpx 32rpx;
}

.record-item {
  background: $app-bg-card;
  border-radius: $app-radius-md;
  margin-bottom: 20rpx;
  overflow: hidden;
  box-shadow: $app-shadow-sm; // 卡片默认阴影（与首页礼品卡一致）
}

.record-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 32rpx 24rpx;
}

.record-left {
  display: flex;
  align-items: center;
  flex: 1;
}

.record-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.record-title {
  font-size: $app-font-title;
  color: $app-text-1;
  font-weight: 500;
}

// 描述/时间戳弱化：caption + text-3
.record-desc {
  font-size: $app-font-caption;
  color: $app-text-3;
}

.record-time {
  font-size: $app-font-caption;
  color: $app-text-3;
}

.record-right {
  display: flex;
  align-items: center;
}

.points-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4rpx;
}

.record-points {
  font-size: $app-font-title;
  font-family: $app-font-number; // 积分数字字族
  font-weight: bold;

  // 积分收入用成功绿，支出为中性事实用深灰（修复正负同色问题）
  &.positive {
    color: $app-color-points-plus;
  }

  &.negative {
    color: $app-color-points-minus;
  }

  &.pending {
    opacity: 0.4;
  }
}

// 未到账状态弱化：caption + text-4（禁用语义）
.status-text {
  font-size: $app-font-caption;
  color: $app-text-4;
  opacity: 0.8;
}
</style>
