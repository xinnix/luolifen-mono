<template>
	<div class="dealer-trend-chart">
		<div class="card">
			<div class="card__header">
				<cl-select-button v-model="tab.active" :options="tab.list" @change="onChange" />
				<div class="chart-controls">
					<cl-select-button 
						v-model="timeRange" 
						:options="timeRangeOptions" 
						@change="onTimeRangeChange"
						size="small"
					/>
				</div>
			</div>

			<v-chart :option="chartOption" autoresize />
		</div>
	</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from 'vue';
import dayjs from 'dayjs';
import { useDark } from '@vueuse/core';
import { useTheme } from '/#/theme';

const isDark = useDark();
const theme = useTheme();

const timeRange = ref('7d');
const timeRangeOptions = [
	{ label: '7天', value: '7d' },
	{ label: '30天', value: '30d' },
	{ label: '90天', value: '90d' }
];

const tab = reactive({
	active: 'flow',
	list: [
		{
			label: '出入库流量',
			value: 'flow'
		},
		{
			label: '库存趋势',
			value: 'inventory'
		},
		{
			label: '周转率',
			value: 'turnover'
		}
	]
});

const chartOption = reactive({
	grid: {
		containLabel: true,
		left: '3%',
		right: '4%',
		top: '10%',
		bottom: '10%'
	},
	legend: {
		data: ['入库', '出库'],
		top: '5%',
		textStyle: {
			color: computed(() => isDark.value ? '#ffffff' : '#333333')
		}
	},
	xAxis: {
		type: 'category',
		data: [] as string[],
		axisLine: {
			show: false
		},
		axisTick: {
			show: false
		},
		axisLabel: {
			color: computed(() => isDark.value ? '#ffffff' : '#666666')
		}
	},
	yAxis: {
		type: 'value',
		splitLine: {
			show: true,
			lineStyle: {
				color: computed(() => isDark.value ? '#ffffff1a' : '#e6e6e6')
			}
		},
		axisTick: {
			show: false
		},
		axisLine: {
			show: false
		},
		axisLabel: {
			color: computed(() => isDark.value ? '#ffffff' : '#666666')
		}
	},
	tooltip: {
		trigger: 'axis',
		backgroundColor: computed(() => isDark.value ? '#2d2d2d' : '#ffffff'),
		borderColor: computed(() => isDark.value ? '#404040' : '#e6e6e6'),
		textStyle: {
			color: computed(() => isDark.value ? '#ffffff' : '#333333')
		},
		formatter: (params: any[]) => {
			if (tab.active === 'flow') {
				let tooltip = `${params[0].name}<br/>`;
				params.forEach(param => {
					tooltip += `${param.seriesName}: ${param.value} 件<br/>`;
				});
				return tooltip;
			} else if (tab.active === 'inventory') {
				return `${params[0].name}<br/>库存数量: ${params[0].value} 件`;
			} else {
				return `${params[0].name}<br/>周转率: ${params[0].value}%`;
			}
		}
	},
	series: [] as any[]
});

// 模拟数据生成
function generateMockData(days: number) {
	const dates: string[] = [];
	const inboundData: number[] = [];
	const outboundData: number[] = [];
	const inventoryData: number[] = [];
	const turnoverData: number[] = [];

	for (let i = days - 1; i >= 0; i--) {
		const date = dayjs().subtract(i, 'day');
		dates.push(date.format('MM-DD'));
		
		// 入库数据 (波动范围)
		inboundData.push(Math.floor(Math.random() * 500) + 200);
		
		// 出库数据 (一般比入库略小)
		outboundData.push(Math.floor(Math.random() * 400) + 150);
		
		// 库存数据 (累积趋势)
		const baseInventory = 5000;
		const fluctuation = Math.sin(i * 0.2) * 1000 + Math.random() * 500;
		inventoryData.push(Math.floor(baseInventory + fluctuation));
		
		// 周转率数据
		turnoverData.push(Math.floor(Math.random() * 30) + 50);
	}

	return {
		dates,
		inboundData,
		outboundData,
		inventoryData,
		turnoverData
	};
}

function updateChart() {
	const days = timeRange.value === '7d' ? 7 : timeRange.value === '30d' ? 30 : 90;
	const mockData = generateMockData(days);

	chartOption.xAxis.data = mockData.dates;

	if (tab.active === 'flow') {
		chartOption.legend.data = ['入库', '出库'];
		chartOption.series = [
			{
				name: '入库',
				type: 'bar',
				data: mockData.inboundData,
				itemStyle: {
					color: '#67C23A'
				},
				barWidth: '35%'
			},
			{
				name: '出库',
				type: 'bar',
				data: mockData.outboundData,
				itemStyle: {
					color: '#E6A23C'
				},
				barWidth: '35%'
			}
		];
	} else if (tab.active === 'inventory') {
		chartOption.legend.data = ['库存数量'];
		chartOption.series = [
			{
				name: '库存数量',
				type: 'line',
				data: mockData.inventoryData,
				smooth: true,
				itemStyle: {
					color: computed(() => theme.color)
				},
				areaStyle: {
					color: {
						type: 'linear',
						x: 0,
						y: 0,
						x2: 0,
						y2: 1,
						colorStops: [
							{
								offset: 0,
								color: computed(() => theme.color + '40')
							},
							{
								offset: 1,
								color: computed(() => theme.color + '10')
							}
						]
					}
				}
			}
		];
	} else {
		chartOption.legend.data = ['周转率'];
		chartOption.series = [
			{
				name: '周转率',
				type: 'line',
				data: mockData.turnoverData,
				smooth: true,
				itemStyle: {
					color: '#F56C6C'
				},
				lineStyle: {
					width: 3
				},
				symbol: 'circle',
				symbolSize: 6
			}
		];
	}
}

function onChange() {
	updateChart();
}

function onTimeRangeChange() {
	updateChart();
}

// 刷新数据方法供外部调用
function refresh() {
	updateChart();
}

onMounted(() => {
	updateChart();
});

defineExpose({
	refresh
});
</script>

<style lang="scss" scoped>
.dealer-trend-chart {
	.card {
		&__header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			padding: 15px 20px !important;

			.chart-controls {
				display: flex;
				align-items: center;
				gap: 10px;
			}
		}

		.echarts {
			height: 400px;
			width: 100%;
		}
	}
}
</style> 