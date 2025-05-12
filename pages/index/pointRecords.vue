<template>
  <view class="point-records">
    <view class="header">
      <text class="back" @click="goBack"></text>
      <text class="title">积分明细</text>
    </view>
    <!-- <view class="tabs">
      <text v-for="(tab, idx) in tabs" :key="tab.value" :class="['tab', { active: currentTab === idx }]"
        @click="currentTab = idx">
        {{ tab.label }}
      </text>
    </view> -->
    <view class="list">
      <view v-for="item in list" :key="item.id" class="record">
        <view class="row">
          <text class="source">{{dict.find(e => e.value == item.source)?.label}}</text>
          <text :class="[item.points > 0 ? 'plus' : 'minus', 'value']">
            {{ item.points > 0 ? '+' + item.points : item.points }}
          </text>
        </view>
        <view class="time">{{ item.createTime }}</view>
      </view>
      <view v-if="list.length === 0" class="empty">暂无记录</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { usePager, service } from "/@/cool";
import { useUserStore } from '/@/cool/store/user';
const { onRefresh, onData, list } = usePager();
const user = useUserStore();

// 示例数据，实际请用接口获取
const dict = ref([
  {
    label: '购买商品',
    value: 'BUY_PRODUCT'
  },
  {
    label: '兑换礼物',
    value: 'EXCHANGE_GIFT'
  },
  {
    label: '推荐奖励',
    value: 'SALE_RECOMMEND'
  }
]);
function goBack() {
  uni.navigateBack();
}

function refresh(params?: any) {
  const { data, next } = onRefresh(params);
  next(service.user.accountRecord.page({
    ...data,
    userId: user.info?.id,
    status: 1
  }));
}


// onMounted 里可以请求接口获取数据
onMounted(() => {
  refresh();
});
</script>

<style scoped>
.point-records {
  background: #fff;
  min-height: 100vh;
  padding-bottom: 40rpx;
}

.header {
  display: flex;
  align-items: center;
  height: 88rpx;
  padding: 0 32rpx;
  font-size: 32rpx;
  font-weight: bold;
  border-bottom: 1px solid #f0f0f0;
}

.back {
  font-size: 40rpx;
  margin-right: 24rpx;
  cursor: pointer;
}

.title {
  flex: 1;
  text-align: center;
}

.tabs {
  display: flex;
  justify-content: flex-start;
  padding: 24rpx 32rpx 0 32rpx;
  background: #fff;
}

.tab {
  margin-right: 40rpx;
  font-size: 30rpx;
  color: #888;
  padding-bottom: 8rpx;
  border-bottom: 4rpx solid transparent;
}

.tab.active {
  color: #000;
  border-bottom: 4rpx solid #000;
  font-weight: bold;
}

.list {
  padding: 24rpx 32rpx;
}

.record {
  margin-bottom: 32rpx;
  border-bottom: 1px solid #f5f5f5;
  padding-bottom: 16rpx;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.type {
  font-size: 28rpx;
  color: #222;
}

.value {
  font-size: 28rpx;
  font-weight: bold;
}

.value.plus {
  color: green;
}

.value.minus {
  color: red;
}

.time {
  font-size: 24rpx;
  color: #888;
  margin-top: 8rpx;
}

.empty {
  text-align: center;
  color: #bbb;
  margin-top: 80rpx;
  font-size: 28rpx;
}
</style>
