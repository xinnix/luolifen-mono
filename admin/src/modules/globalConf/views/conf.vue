<template>
	<div class="global-conf-container">
		<el-card class="conf-card">
			<template #header>
				<div class="card-header">
					<span>{{ t("全局配置") }}</span>
					<el-button type="primary" @click="handleSave" :loading="saving">
						{{ t("保存配置") }}
					</el-button>
				</div>
			</template>

			<el-form ref="formRef" :model="formData" label-width="200px" class="conf-form">
				<el-form-item :label="t('经销商自动收货时长（天）')" prop="confirmTransferInDays">
					<el-input-number
v-model="formData.confirmTransferInDays" :min="1" :max="365" placeholder="请输入天数"
						style="width: 200px" />
					<span class="form-tip">{{ t("设置经销商自动确认收货的天数，范围1-365天") }}</span>
				</el-form-item>

				<!-- 积分配置 -->
				<el-divider content-position="left">{{ t("积分配置") }}</el-divider>

				<el-form-item :label="t('导购关联模式')" prop="isGuideLinkedMode">
					<el-switch
v-model="formData.isGuideLinkedMode" :active-value="1" :inactive-value="0"
						active-text="关联" inactive-text="不关联" />
					<span class="form-tip">{{ t("开启后导购员扫码领奖需关联消费者扫码才能到账") }}</span>
				</el-form-item>

				<el-form-item :label="t('产品积分期限（天）')" prop="productPointsValidityDays">
					<el-input-number
v-model="formData.productPointsValidityDays" :min="1" :max="3650"
						placeholder="请输入天数" style="width: 200px" />
					<span class="form-tip">{{ t("设置产品码可积分/记录业绩的有效期限（天），超过期限后扫码无法积分和记录业绩") }}</span>
				</el-form-item>

				<!-- 美导业绩配置 -->
				<el-divider content-position="left">{{ t("美导业绩配置") }}</el-divider>

				<el-form-item :label="t('美导记录业绩距离限制（米）')" prop="guidePerformanceDistanceLimit">
					<el-input-number
v-model="formData.guidePerformanceDistanceLimit" :min="0" :max="100000"
						placeholder="请输入距离（米）" style="width: 200px" />
					<span class="form-tip">{{ t("设置美导扫码记录业绩时距码所在门店的最大距离，0表示不限制") }}</span>
				</el-form-item>

				<el-form-item :label="t('美导登记业绩天数限制')" prop="guidePerformanceRecordDays">
					<el-input-number
v-model="formData.guidePerformanceRecordDays" :min="0" :max="365"
						placeholder="请输入天数" style="width: 200px" />
					<span class="form-tip">{{ t("顾客扫码领取积分后第N天起美导不可登记业绩（当天为第1天），0表示不限制") }}</span>
				</el-form-item>

				<!-- 库存阈值配置 -->
				<el-divider content-position="left">{{ t("库存阈值配置") }}</el-divider>

				<el-form-item :label="t('区域经销商高库存阈值')" prop="regionalDealerHighStockThreshold">
					<el-input-number
v-model="formData.regionalDealerHighStockThreshold" :min="1" :max="999999"
						placeholder="请输入阈值" style="width: 200px" />
					<span class="form-tip">{{ t("设置区域经销商高库存预警阈值") }}</span>
				</el-form-item>

				<el-form-item :label="t('区域经销商低库存阈值')" prop="regionalDealerLowStockThreshold">
					<el-input-number
v-model="formData.regionalDealerLowStockThreshold" :min="1" :max="999999"
						placeholder="请输入阈值" style="width: 200px" />
					<span class="form-tip">{{ t("设置区域经销商低库存预警阈值") }}</span>
				</el-form-item>

				<el-form-item :label="t('门店高库存阈值')" prop="storeHighStockThreshold">
					<el-input-number
v-model="formData.storeHighStockThreshold" :min="1" :max="999999"
						placeholder="请输入阈值" style="width: 200px" />
					<span class="form-tip">{{ t("设置门店高库存预警阈值") }}</span>
				</el-form-item>

				<el-form-item :label="t('门店低库存阈值')" prop="storeLowStockThreshold">
					<el-input-number
v-model="formData.storeLowStockThreshold" :min="1" :max="999999"
						placeholder="请输入阈值" style="width: 200px" />
					<span class="form-tip">{{ t("设置门店低库存预警阈值") }}</span>
				</el-form-item>

				<el-form-item :label="t('产品滞销天数阈值')" prop="productSlowMovingDaysThreshold">
					<el-input-number
v-model="formData.productSlowMovingDaysThreshold" :min="1" :max="365"
						placeholder="请输入天数" style="width: 200px" />
					<span class="form-tip">{{ t("设置产品滞销预警天数阈值，范围1-365天") }}</span>
				</el-form-item>

				<el-form-item :label="t('产品退货期限')" prop="productReturnDaysThreshold">
					<el-input-number
v-model="formData.productReturnDaysThreshold" :min="1" :max="365"
						placeholder="请输入天数" style="width: 200px" />
					<span class="form-tip">{{ t("设置产品退货期限，范围1-365天") }}</span>
				</el-form-item>

				<!-- 客服配置 -->
				<el-divider content-position="left">{{ t("客服配置") }}</el-divider>

				<el-form-item :label="t('客服电话')" prop="customerServicePhone">
					<el-input v-model="formData.customerServicePhone" placeholder="请输入客服电话" style="width: 300px" />
					<span class="form-tip">{{ t("设置客服联系电话") }}</span>
				</el-form-item>

				<el-form-item :label="t('客服微信链接')" prop="customerServiceWechatLink">
					<el-input
v-model="formData.customerServiceWechatLink" placeholder="请输入客服微信链接"
						style="width: 300px" />
					<span class="form-tip">{{ t("设置企微客服链接") }}</span>
				</el-form-item>

				<!-- 集团员工企微应用配置 -->
				<el-divider content-position="left">{{ t("集团员工企微应用配置") }}</el-divider>

				<el-alert
					:title="t('员工端登录、首次 OAuth2 授权、跨品牌通知卡片、库存预警共用此套集团企微应用配置；部署环境变量配置 WX_WORK_* 时以环境变量优先。')"
					type="info"
					:closable="false"
					show-icon
					style="margin-bottom: 20px"
				/>

				<el-form-item :label="t('企业ID')" prop="corpId">
					<el-input v-model="formData.corpId" placeholder="请输入企业ID" style="width: 300px" />
					<span class="form-tip">{{ t("集团企业微信 CorpID（环境变量 WX_WORK_CORP_ID 优先）") }}</span>
				</el-form-item>

				<el-form-item :label="t('企业密钥')" prop="corpSecret">
					<el-input v-model="formData.corpSecret" placeholder="请输入企业密钥" show-password style="width: 300px" />
					<span class="form-tip">{{ t("集团员工自建应用 Secret（环境变量 WX_WORK_SECRET 优先）") }}</span>
				</el-form-item>

				<el-form-item :label="t('企业微信应用ID')" prop="agentId">
					<el-input v-model="formData.agentId" placeholder="请输入企业微信应用ID" style="width: 300px" />
					<span class="form-tip">{{ t("集团员工自建应用 AgentId（环境变量 WX_WORK_AGENT_ID 优先）") }}</span>
				</el-form-item>
				<el-divider content-position="left">{{ t("商城配置") }}</el-divider>
				<el-form-item :label="t('商城appid')" prop="shopLink">
					<el-input v-model="formData.shopAppid" placeholder="请输入商城链接" style="width: 300px" />
					<span class="form-tip">{{ t("设置商城链接") }}</span>
				</el-form-item>
				<el-form-item :label="t('商城首页链接')" prop="shopLink">
					<el-input v-model="formData.shopLink" placeholder="请输入商城链接" style="width: 300px" />
					<span class="form-tip">{{ t("设置商城链接") }}</span>
				</el-form-item>
				<el-form-item :label="t('商城头图')" prop="shopBannerImg">
					<cl-upload v-model="formData.shopBannerImg" placeholder="请输入商城头图" style="width: 300px" />
					<span class="form-tip">{{ t("设置商城头图") }}</span>
				</el-form-item>
			</el-form>
		</el-card>
	</div>
</template>

<script lang="ts" setup>
import { ref, reactive, onMounted } from "vue";
import { ElMessage } from "element-plus";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";

defineOptions({
	name: "global-conf-conf",
});

const { service } = useCool();
const { t } = useI18n();

// 表单引用
const formRef = ref();

// 保存状态
const saving = ref(false);

// 表单数据
const formData = reactive({
	confirmTransferInDays: 7,
	isGuideLinkedMode: 0,
	// isAddSalerPointAfterUserGet: 1,
	guidePerformanceDistanceLimit: 800,
	guidePerformanceRecordDays: 3,
	regionalDealerHighStockThreshold: 1000,
	regionalDealerLowStockThreshold: 100,
	storeHighStockThreshold: 500,
	storeLowStockThreshold: 50,
	productSlowMovingDaysThreshold: 30,
	productReturnDaysThreshold: 270,
	productPointsValidityDays: 1095,
	customerServicePhone: "",
	customerServiceWechatLink: "",
	corpId: "",
	corpSecret: "",
	agentId: "",
	shopAppid: "",
	shopLink: "",
	shopBannerImg: "",
	id: null as number | null,
});

// 加载配置数据
async function loadConfig() {
	try {
		const res = await service.globalConf.conf.list();
		if (res && res.length > 0) {
			const config = res[0];
			formData.confirmTransferInDays = config.confirmTransferInDays || 7;
			// formData.isAddSalerPointAfterUserGet = config.isAddSalerPointAfterUserGet || 1;
				formData.isGuideLinkedMode = config.isGuideLinkedMode || 0;
			formData.guidePerformanceDistanceLimit = config.guidePerformanceDistanceLimit ?? 800;
			formData.guidePerformanceRecordDays = config.guidePerformanceRecordDays ?? 3;
			formData.regionalDealerHighStockThreshold = config.regionalDealerHighStockThreshold || 1000;
			formData.regionalDealerLowStockThreshold = config.regionalDealerLowStockThreshold || 100;
			formData.storeHighStockThreshold = config.storeHighStockThreshold || 500;
			formData.storeLowStockThreshold = config.storeLowStockThreshold || 50;
			formData.productSlowMovingDaysThreshold = config.productSlowMovingDaysThreshold || 30;
			formData.productReturnDaysThreshold = config.productReturnDaysThreshold || 270;
			formData.productPointsValidityDays = config.productPointsValidityDays ?? 1095;
			formData.customerServicePhone = config.customerServicePhone || "";
			formData.customerServiceWechatLink = config.customerServiceWechatLink || "";
			formData.corpId = config.corpId || "";
			formData.corpSecret = config.corpSecret || "";
			formData.agentId = config.agentId || "";
			formData.shopAppid = config.shopAppid || "";
			formData.shopLink = config.shopLink || "";
			formData.shopBannerImg = config.shopBannerImg || "";
			formData.id = config.id || null;
		}
	} catch (error) {
		console.error("加载配置失败:", error);
		ElMessage.error("加载配置失败");
	}
}

// 保存配置
async function handleSave() {
	try {
		saving.value = true;
		const data = {
			confirmTransferInDays: formData.confirmTransferInDays,
			// isAddSalerPointAfterUserGet: formData.isAddSalerPointAfterUserGet,
				isGuideLinkedMode: formData.isGuideLinkedMode,
				guidePerformanceDistanceLimit: formData.guidePerformanceDistanceLimit,
				guidePerformanceRecordDays: formData.guidePerformanceRecordDays,
			regionalDealerHighStockThreshold: formData.regionalDealerHighStockThreshold,
			regionalDealerLowStockThreshold: formData.regionalDealerLowStockThreshold,
			storeHighStockThreshold: formData.storeHighStockThreshold,
			storeLowStockThreshold: formData.storeLowStockThreshold,
			productSlowMovingDaysThreshold: formData.productSlowMovingDaysThreshold,
			productReturnDaysThreshold: formData.productReturnDaysThreshold,
			productPointsValidityDays: formData.productPointsValidityDays,
			customerServicePhone: formData.customerServicePhone,
			customerServiceWechatLink: formData.customerServiceWechatLink,
			corpId: formData.corpId,
			corpSecret: formData.corpSecret,
			agentId: formData.agentId,
			shopAppid: formData.shopAppid,
			shopLink: formData.shopLink,
			shopBannerImg: formData.shopBannerImg,
		};

		if (formData.id) {
			// 更新
			await service.globalConf.conf.update({ ...data, id: formData.id });
		} else {
			// 新增
			const res = await service.globalConf.conf.add(data);
			formData.id = res.id;
		}

		ElMessage.success("保存成功");
	} catch (error) {
		console.error("保存失败:", error);
		ElMessage.error("保存失败");
	} finally {
		saving.value = false;
	}
}

// 组件挂载时加载数据
onMounted(() => {
	loadConfig();
});
</script>

<style scoped>
.global-conf-container {
	padding: 20px;
	/* 添加滚动条以防止内容溢出 */
	overflow-y: auto;
	max-height: calc(100vh - 100px);
}

.conf-card {
	max-width: 800px;
	margin: 0 auto;
	/* 移除可能限制高度的属性 */
}

.card-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 16px;
	font-weight: 500;
}

.conf-form {
	padding: 20px 0;
}

.form-tip {
	color: #909399;
	font-size: 12px;
	margin-left: 10px;
	display: inline-block;
}

.el-form-item {
	margin-bottom: 30px;
}

.el-form-item:last-child {
	margin-bottom: 0;
}
</style>