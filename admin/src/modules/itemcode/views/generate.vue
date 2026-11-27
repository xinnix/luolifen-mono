<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 基础信息区域 -->
			<el-form ref="formRef" :model="form" label-width="120px">
				<el-row :gutter="20">
					<el-col :span="8">
						<el-form-item label="流水码" required>
							<el-radio-group v-model="form.hasSerial">
								<el-radio :label="true">有流水码</el-radio>
								<el-radio :label="false">无流水码</el-radio>
							</el-radio-group>
						</el-form-item>
					</el-col>

					<el-col :span="8">
						<el-form-item label="码类型" required>
							<el-radio-group v-model="form.codeType">
								<el-radio :label="1">二级包装码</el-radio>
								<el-radio :label="2">三级包装码</el-radio>
							</el-radio-group>
						</el-form-item>
					</el-col>

					<el-col :span="8">
						<el-form-item label="关联关系" required>
							<el-radio-group v-model="form.hasRelation">
								<el-radio :label="true">有关联</el-radio>
								<el-radio :label="false">无关联</el-radio>
							</el-radio-group>
						</el-form-item>
					</el-col>
				</el-row>

				<el-row :gutter="20">
					<el-col :span="8">
						<el-form-item label="关联商品">
							<el-select v-model="form.productId" placeholder="请选择商品">
								<el-option label="未关联" value=""></el-option>
							</el-select>
						</el-form-item>
					</el-col>
				</el-row>

				<!-- 包装码示意图区域 -->
				<el-row>
					<el-col :span="24">
						<div class="package-preview">
							<h3>包装码示意图：</h3>
							<div class="preview-content">
								<div class="box-outer">
									<!-- <img src="box-icon.png" alt="外包装" /> -->
									<el-form-item label="外包装码比例">
										<el-input v-model="form.outerRatio" />
									</el-form-item>
									<el-form-item label="生码数量">
										<el-input v-model="form.outerQuantity" />
									</el-form-item>
								</div>

								<div class="box-inner" v-if="form.codeType === 2">
									<!-- <img src="box-icon.png" alt="内包装" /> -->
									<el-form-item label="内包装码比例">
										<el-input v-model="form.innerRatio" />
									</el-form-item>
									<el-form-item label="生码数量">
										<el-input v-model="form.innerQuantity" />
									</el-form-item>
								</div>
							</div>
						</div>
					</el-col>
				</el-row>

				<!-- 操作按钮区域 -->
				<el-row>
					<el-col :span="24">
						<div class="operation-buttons">
							<el-button type="primary" @click="handleGenerate">生成码包</el-button>
							<el-button @click="handleReset">重置</el-button>
						</div>
					</el-col>
				</el-row>
			</el-form>
		</cl-row>
	</cl-crud>
</template>

<script lang="ts" setup>
import { ref, reactive } from 'vue'
import { useI18n } from "vue-i18n"
import { useCool } from "/@/cool"

const { service } = useCool()
const { t } = useI18n()

const form = reactive({
	hasSerial: true,
	codeType: 1,
	hasRelation: true,
	productId: '',
	outerRatio: '',
	outerQuantity: '',
	innerRatio: '',
	innerQuantity: ''
})

const handleGenerate = () => {
	// 处理生成码包逻辑
}

const handleReset = () => {
	// 重置表单
}
</script>

<style lang="scss" scoped>
.package-preview {
	margin: 20px 0;
	padding: 20px;
	border: 1px solid #eee;
	border-radius: 4px;

	.preview-content {
		display: flex;
		gap: 20px;
		margin-top: 20px;
	}

	.box-outer,
	.box-inner {
		text-align: center;
		padding: 20px;
		border: 1px dashed #ddd;
		border-radius: 4px;
	}
}

.operation-buttons {
	margin-top: 20px;
	text-align: center;
}
</style>