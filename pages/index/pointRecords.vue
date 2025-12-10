<template>
  <view class="point-records">
    <!-- 可用积分区域 -->
    <view class="points-header">
      <view class="available-points">
        <text class="points-label">可用积分</text>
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
            <!-- <image class="record-icon" :src="getRecordIcon(item)" mode="aspectFill" /> -->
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

      <view v-if="filteredList.length === 0" class="empty-state">
        <text class="empty-text">暂无记录</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { usePager, service } from "/@/cool";
import { useUserStore } from '/@/cool/store/user';

const { onRefresh, list } = usePager();
const user = useUserStore();

// 当前选中的标签
const currentTab = ref(0);

// 用户积分
const userPoints = ref(0);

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
  { label: '推荐购买', value: 'SALE_RECOMMEND' }
]);

// 过滤后的列表
const filteredList = computed(() => {
  const filterList = list.value.filter(item => item.status !== 2);
  if (currentTab.value === 0) return filterList; // 全部
  if (currentTab.value === 1) return filterList.filter(item => item.points > 0); // 已获得
  if (currentTab.value === 2) return filterList.filter(item => item.points < 0); // 已消耗
  return filterList;
});

// 切换标签
function switchTab(index: number) {
  currentTab.value = index;
}

// 获取记录图标
function getRecordIcon(item: any) {
  // 根据积分类型返回对应图标
  return '/static/goods-placeholder.png'; // 默认图标
}

// 获取记录标题
function getRecordTitle(item: any) {
  const dictItem = dict.value.find(e => e.value === item.source);
  return dictItem?.label || '未知来源';
}

// 获取记录描述
function getRecordDesc(item: any) {
  if (item.points > 0) {
    return '买产品返积分';
  } else {
    return '积分商城兑换';
  }
}

// 格式化时间
function formatTime(time: string) {
  if (!time) return '';
  // 将时间格式化为 YYYY-MM-DD HH:mm
  const date = new Date(time);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

function goBack() {
  uni.navigateBack();
}

function refresh(params?: any) {
  const { data, next } = onRefresh(params);
  next(service.user.accountRecord.page({
    ...data,
    userId: user.info?.id,
  }));
}

// 页面加载时获取数据
onMounted(async () => {
  refresh();
  // 获取用户当前积分
  const userAccount = await service.user.account.getAccountInfoByUserId({
    userId: user.info?.id,
  })
  userPoints.value = userAccount.currentPoints
});
</script>

<style lang="scss" scoped>
.point-records {
  background: #F8F8F8;
  min-height: 100vh;
}

.points-header {
  background: #fff;
  padding: 60rpx 32rpx 40rpx 32rpx;
  text-align: center;
}

.available-points {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
}

.points-label {
  font-size: 28rpx;
  color: #666;
}

.points-value {
  font-size: 80rpx;
  font-weight: bold;
  color: #333;
  font-family: 'PingFang SC', sans-serif;
}

.filter-tabs {
  background: #fff;
  display: flex;
  padding: 0 32rpx;
  border-bottom: 1rpx solid #F0F0F0;
}

.tab {
  padding: 24rpx 0;
  margin-right: 48rpx;
  font-size: 28rpx;
  color: #999;
  position: relative;

  &.active {
    color: #333;
    font-weight: 500;

    &::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 4rpx;
      background: #C67C5C;
    }
  }
}

.records-list {
  padding: 20rpx 32rpx;
}

.record-item {
  background: #fff;
  border-radius: 12rpx;
  margin-bottom: 20rpx;
  overflow: hidden;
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

.record-icon {
  width: 80rpx;
  height: 80rpx;
  border-radius: 8rpx;
  margin-right: 24rpx;
  background: #F0F0F0;
}

.record-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.record-title {
  font-size: 32rpx;
  color: #333;
  font-weight: 500;
}

.record-desc {
  font-size: 24rpx;
  color: #999;
}

.record-time {
  font-size: 24rpx;
  color: #C4C4C4;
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
  font-size: 32rpx;
  font-weight: bold;

  &.positive {
    color: #FF6B35;
  }

  &.negative {
    color: #FF6B35;
  }

  &.pending {
    opacity: 0.4;
  }
}

.status-text {
  font-size: 20rpx;
  color: #C4C4C4;
  opacity: 0.8;
}

.empty-state {
  padding: 120rpx 0;
  text-align: center;
}

.empty-text {
  font-size: 28rpx;
  color: #C4C4C4;
}
</style>
