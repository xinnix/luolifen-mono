<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<!-- 出库按钮 -->
			<el-button type="success" @click="openOutboundDialog">出库</el-button>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table" />
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />

		<!-- 出库弹窗 -->
		<el-dialog
			v-model="outboundDialogVisible"
			:title="isEditingDraft ? '编辑暂存出库' : '出库操作'"
			width="75%"
			:close-on-click-modal="false"
			:before-close="handleDialogClose"
			class="transfer-dialog"
		>
			<!-- 基础信息卡片 -->
			<div class="info-card">
				<div
					class="card-header"
					:class="
						selectedType === 1
							? 'return-mode'
							: selectedType === 2
								? 'transfer-mode'
								: 'normal-mode'
					"
				>
					<el-icon class="header-icon">
						<document />
					</el-icon>
					<span class="header-title">基础信息</span>
					<div style="display: flex; align-items: center; gap: 8px">
						<!-- 自动保存状态指示器 -->
						<div
							v-if="selectedDealerId && scannedItems.length > 0"
							class="auto-save-indicator"
						>
							<el-icon
								v-if="isAutoSaving"
								class="is-spinning"
								style="color: #f59e0b; margin-right: 4px"
							>
								<loading />
							</el-icon>
							<el-icon v-else style="color: #10b981; margin-right: 4px">
								<check />
							</el-icon>
							<span style="font-size: 12px; color: rgba(255, 255, 255, 0.9)">
								已自动保存
							</span>
						</div>

						<el-tag
							v-if="selectedType === 1"
							type="danger"
							size="small"
							class="mode-tag"
						>
							退货模式
						</el-tag>
						<el-tag
							v-else-if="selectedType === 2"
							type="primary"
							size="small"
							class="mode-tag"
						>
							调拨模式
						</el-tag>
						<el-tag v-else type="success" size="small" class="mode-tag">
							普通模式
						</el-tag>
					</div>
				</div>
				<el-form label-width="100px" class="info-form">
					<el-row :gutter="20">
						<el-col :span="8">
							<el-form-item label="转运单号">
								<el-input
									v-model="outboundOrderNumber"
									readonly
									class="readonly-input"
								>
									<template #prefix>
										<el-icon>
											<tickets />
										</el-icon>
									</template>
								</el-input>
							</el-form-item>
						</el-col>
						<el-col :span="8">
							<el-form-item label="出库类型" required>
								<el-select
									v-model="selectedType"
									style="width: 100%"
									@change="handleTypeSelectChange"
								>
									<el-option
										v-for="type in typeOptions"
										:key="type.id"
										:label="type.name"
										:value="type.id"
									/>
								</el-select>
							</el-form-item>
						</el-col>
						<el-col :span="8">
							<el-form-item label="目标经销商" required>
								<el-select
									v-model="selectedDealerId"
									:placeholder="
										selectedType === 0
											? '请选择下级经销商'
											: selectedType === 1
												? '请选择上级经销商'
												: '请选择同级经销商'
									"
									clearable
									style="width: 100%"
									@change="handleDealerSelectChange"
									filterable
								>
									<template #prefix>
										<el-icon>
											<user />
										</el-icon>
									</template>
									<el-option
										v-for="dealer in dealerOptions"
										:key="dealer.id"
										:label="dealer.name"
										:value="dealer.id"
									/>
								</el-select>
							</el-form-item>
						</el-col>
					</el-row>
				</el-form>
			</div>

			<el-divider style="margin: 20px 0" />

			<!-- 步骤2：扫码出库 -->
			<el-row :gutter="20">
				<!-- 左侧：扫码操作区 -->
				<el-col :span="14">
					<!-- 模式切换 -->
					<div
						class="mode-switch mb-3"
						style="display: flex; align-items: center; gap: 12px"
					>
						<span style="font-size: 14px; color: #374151; font-weight: 500"
							>扫码模式：</span
						>
						<el-radio-group v-model="scanMode" size="small">
							<el-radio-button label="normal">
								<el-icon style="margin-right: 4px">
									<plus />
								</el-icon>
								录入模式
							</el-radio-button>
							<el-radio-button label="undo">
								<el-icon style="margin-right: 4px">
									<minus />
								</el-icon>
								撤销模式
							</el-radio-button>
						</el-radio-group>
						<el-tooltip
							content="正常模式：扫码添加商品到列表；撤销模式：扫码从列表中移除商品"
							placement="top"
						>
							<el-icon style="color: #6b7280; cursor: help"
								><question-filled
							/></el-icon>
						</el-tooltip>
					</div>

					<!-- 扫码输入区 -->
					<el-row :gutter="10" class="mb-4">
						<el-col :span="16" flex="1">
							<el-input
								v-model="scanInput"
								:placeholder="
									scanMode === 'normal'
										? '请扫描或输入箱码/产品码'
										: '请扫描要撤销的箱码/产品码'
								"
								clearable
								@keyup.enter="handleScan"
								:disabled="!selectedDealerId"
								size="default"
							>
								<template #prepend>
									<el-icon>
										<camera />
									</el-icon>
								</template>
							</el-input>
						</el-col>
						<el-col :span="8" style="display: flex; align-items: center; gap: 10px">
							<el-button
								:type="scanMode === 'normal' ? 'primary' : 'danger'"
								@click="handleScan"
								:disabled="
									!selectedDealerId ||
									(scanMode === 'undo' && scannedItems.length === 0)
								"
								size="default"
							>
								<el-icon style="margin-right: 4px">
									<plus v-if="scanMode === 'normal'" />
									<minus v-else />
								</el-icon>
								{{ scanMode === 'normal' ? '添加' : '撤销' }}
							</el-button>
							<el-upload
								:show-file-list="false"
								accept=".xlsx,.xls"
								:before-upload="beforeImportExcel"
							>
								<el-button type="primary" size="default" style="width: 100%">
									<el-icon style="margin-right: 4px">
										<tickets />
									</el-icon>
									导入
								</el-button>
							</el-upload>
						</el-col>
					</el-row>

					<!-- 最近扫码信息提示 -->
					<div
						v-if="lastScannedItem"
						class="recent-scan-info mb-3"
						:style="{
							background: lastScannedItem.action === 'undo' ? '#fef2f2' : '#f0f9ff',
							border:
								lastScannedItem.action === 'undo'
									? '1px solid #f87171'
									: '1px solid #0ea5e9',
							borderRadius: '6px',
							padding: '12px'
						}"
					>
						<div
							style="display: flex; align-items: center"
							:style="{
								color: lastScannedItem.action === 'undo' ? '#dc2626' : '#0369a1'
							}"
						>
							<el-icon style="margin-right: 8px">
								<minus v-if="lastScannedItem.action === 'undo'" />
								<check v-else />
							</el-icon>
							<span style="font-weight: 500">{{
								lastScannedItem.action === 'undo' ? '刚撤销：' : '刚添加：'
							}}</span>
							<span style="margin-left: 8px">
								{{
									lastScannedItem.type === 'box'
										? '箱码'
										: lastScannedItem.type == 'miduo'
											? '米多产品码'
											: '产品码'
								}}:
								{{ lastScannedItem.code }}
								<span style="color: #64748b; margin-left: 8px"
									>({{ lastScannedItem.productName || '未知产品'
									}}{{
										lastScannedItem.source === 'miduo' ? ' [米多]' : ''
									}})</span
								>
								<span
									v-if="lastScannedItem.type === 'box'"
									style="color: #64748b; margin-left: 8px"
								>
									- {{ lastScannedItem.productCodes?.length || 0 }}件
								</span>
							</span>
						</div>
					</div>

					<!-- 扫码统计信息 -->
					<div
						v-if="scannedItems.length > 0"
						class="scan-statistics mb-3"
						style="
							background: #f0f9ff;
							border: 1px solid #0ea5e9;
							border-radius: 6px;
							padding: 12px;
						"
					>
						<div
							style="
								display: flex;
								align-items: center;
								justify-content: space-between;
								color: #0369a1;
							"
						>
							<div style="display: flex; align-items: center">
								<el-icon style="margin-right: 8px">
									<data-line />
								</el-icon>
								<span style="font-weight: 500">扫码统计：</span>
								<span style="margin-left: 12px">
									<el-tag type="success" size="small" style="margin-right: 8px">
										箱码 {{ scanStatistics.boxCount }} 个
									</el-tag>
									<el-tag type="info" size="small" style="margin-right: 8px">
										产品码 {{ scanStatistics.productCount }} 个
									</el-tag>
								</span>
							</div>
							<div style="font-size: 12px; color: #64748b">
								总计 {{ scannedItems.length }} 项
							</div>
						</div>
					</div>

					<!-- 扫码列表 -->
					<div class="scanned-list-container">
						<div
							class="scanned-list-header"
							style="
								display: flex;
								justify-content: space-between;
								align-items: center;
								margin-bottom: 10px;
							"
						>
							<span style="font-weight: 500; color: #374151"
								>已扫描{{
									selectedType === 1 ? '退货' : selectedType === 2 ? '调拨' : ''
								}}商品列表</span
							>
							<el-button
								v-if="scannedItems.length > 0"
								type="danger"
								size="small"
								link
								@click="clearAllScanned"
							>
								<el-icon>
									<delete />
								</el-icon>
								清空全部
							</el-button>
						</div>
						<div
							class="scanned-list"
							style="
								height: 38vh;
								overflow-y: auto;
								border: 1px solid #e5e7eb;
								border-radius: 6px;
								background: #fafafa;
							"
						>
							<template v-if="scannedItems.length > 0">
								<div
									v-for="(item, index) in [...scannedItems].reverse()"
									:key="item.code"
									class="scanned-item"
									style="
										margin: 8px;
										background: white;
										border-radius: 6px;
										border: 1px solid #e5e7eb;
									"
								>
									<!-- 箱码显示 -->
									<div v-if="item.type === 'box'" class="box-item">
										<div
											class="box-header"
											style="
												background: #f8fafc;
												padding: 12px 16px;
												border-radius: 8px 8px 0 0;
												border-bottom: 1px solid #e5e7eb;
												cursor: pointer;
											"
											@click="
												toggleBoxExpansion(scannedItems.length - 1 - index)
											"
										>
											<div
												style="
													display: flex;
													justify-content: space-between;
													align-items: center;
												"
											>
												<div style="display: flex; align-items: center">
													<!-- 展开/折叠图标 -->

													<el-tag
														:type="
															item.status === 1
																? 'success'
																: 'warning'
														"
														size="small"
														style="margin-right: 8px"
													>
														{{ item.status === 1 ? '整包' : '拆包' }}
													</el-tag>
													<span style="font-weight: 500"
														>箱码: {{ item.code }}</span
													>
													<span style="color: #6b7280; margin-left: 8px"
														>({{ item.productName || '未知产品'
														}}{{
															item.source === 'miduo'
																? ' [米多]'
																: ''
														}})</span
													>
													<span
														style="
															color: #059669;
															margin-left: 8px;
															font-weight: 500;
														"
														>{{
															item.productCodes?.length || 0
														}}件</span
													>

													<!-- 加载状态指示器 -->
													<el-icon
														v-if="item.status === 'loading'"
														class="is-spinning"
														style="color: #409eff; margin-left: 8px"
													>
														<loading />
													</el-icon>

													<!-- 错误状态指示器 -->
													<el-icon
														v-if="item.loadError"
														style="color: #f56c6c; margin-left: 8px"
														:title="item.errorMessage"
													>
														<close />
													</el-icon>

													<el-icon
														style="
															margin-right: 8px;
															transition: transform 0.3s;
														"
														:style="{
															transform: item.isExpanded
																? 'rotate(90deg)'
																: 'rotate(0deg)'
														}"
													>
														<arrow-right />
													</el-icon>
												</div>
												<div
													style="
														display: flex;
														align-items: center;
														gap: 4px;
													"
												>
													<!-- 重试按钮 -->
													<el-button
														v-if="item.loadError"
														type="warning"
														size="small"
														@click.stop="
															retryFetchCodeInfo(
																scannedItems.length - 1 - index
															)
														"
														style="padding: 4px 8px"
													>
														<el-icon>
															<refresh />
														</el-icon>
														重试
													</el-button>

													<el-button
														type="danger"
														size="small"
														link
														@click.stop="
															removeItem(
																scannedItems.length - 1 - index
															)
														"
													>
														<el-icon>
															<delete />
														</el-icon>
														移除
													</el-button>
												</div>
											</div>
										</div>
										<!-- 箱内产品列表 - 只有展开时才显示 -->
										<div
											v-if="item.isExpanded && item.productCodes?.length > 0"
											class="box-products"
											style="padding: 8px 12px; background: #fafbfc"
										>
											<div
												class="box-products-header"
												style="
													padding: 8px 0;
													border-bottom: 1px solid #e5e7eb;
													margin-bottom: 8px;
												"
											>
												<span
													style="
														font-size: 12px;
														color: #6b7280;
														font-weight: 500;
													"
													>箱内产品码列表：</span
												>
											</div>
											<div
												v-for="(code, pIndex) in item.productCodes"
												:key="code"
												class="product-code-item"
												style="
													display: flex;
													justify-content: space-between;
													align-items: center;
													padding: 6px 8px;
													margin-bottom: 4px;
													background: white;
													border-radius: 4px;
													border: 1px solid #e5e7eb;
													font-size: 13px;
													color: #374151;
												"
											>
												<span style="font-family: monospace">{{
													code
												}}</span>
												<el-button
													type="danger"
													size="small"
													link
													@click="
														removeProductFromBox(
															scannedItems.length - 1 - index,
															pIndex
														)
													"
												>
													<el-icon>
														<close />
													</el-icon>
												</el-button>
											</div>
										</div>
									</div>
									<!-- 单个产品码显示 -->
									<div v-else class="single-product-item" style="padding: 12px">
										<div
											style="
												display: flex;
												justify-content: space-between;
												align-items: center;
											"
										>
											<div style="display: flex; align-items: center">
												<el-tag
													type="info"
													size="small"
													style="margin-right: 8px"
													>散件</el-tag
												>
												<span style="font-weight: 500"
													>{{
														item.type == 'miduo'
															? '米多产品码'
															: '产品码'
													}}: {{ item.code }}</span
												>
												<span style="color: #6b7280; margin-left: 8px"
													>({{ item.productName || '未知产品' }})</span
												>

												<!-- 加载状态指示器 -->
												<el-icon
													v-if="item.status === 'loading'"
													class="is-spinning"
													style="color: #409eff; margin-left: 8px"
												>
													<loading />
												</el-icon>

												<!-- 错误状态指示器 -->
												<el-icon
													v-if="item.loadError"
													style="color: #f56c6c; margin-left: 8px"
													:title="item.errorMessage"
												>
													<close />
												</el-icon>
											</div>
											<div
												style="display: flex; align-items: center; gap: 4px"
											>
												<!-- 重试按钮 -->
												<el-button
													v-if="item.loadError"
													type="warning"
													size="small"
													@click="
														retryFetchCodeInfo(
															scannedItems.length - 1 - index
														)
													"
													style="padding: 4px 8px"
												>
													<el-icon>
														<refresh />
													</el-icon>
													重试
												</el-button>

												<el-button
													type="danger"
													size="small"
													link
													@click="
														removeItem(scannedItems.length - 1 - index)
													"
												>
													<el-icon>
														<delete />
													</el-icon>
													删除
												</el-button>
											</div>
										</div>
									</div>
								</div>
							</template>
							<el-empty
								v-else
								:description="`请选择目标经销商后开始扫码${selectedType === 1 ? '退货' : selectedType === 2 ? '调拨' : ''}商品`"
								:image-size="60"
							>
								<template #image>
									<el-icon size="60" style="color: #d1d5db">
										<box />
									</el-icon>
								</template>
							</el-empty>
						</div>
					</div>
				</el-col>

				<!-- 右侧：统计信息 -->
				<el-col :span="10">
					<div
						class="stats-panel"
						style="
							border: 1px solid #e5e7eb;
							border-radius: 6px;
							background: #fafafa;
							height: calc(45vh + 85px);
							display: flex;
							flex-direction: column;
							overflow: hidden;
						"
					>
						<!-- 基本信息 -->
						<!-- <div class="stats-header"
							style="background: #f8fafc; padding: 12px; border-radius: 6px 6px 0 0; border-bottom: 1px solid #e5e7eb; flex-shrink: 0;">
							<h3 style="margin: 0; font-size: 14px; color: #374151;">{{ selectedType === 1 ?
								'退货' : (selectedType === 2 ? '调拨' : '出库')
							}}统计</h3>
							<div style="margin-top: 6px; font-size: 12px; line-height: 1.4;">
								<div style="margin-bottom: 3px; display: flex; justify-content: space-between;">
									<span>目标经销商：</span>
									<span
										style="font-weight: 500; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"
										:title="selectedDealerName || '未选择'">{{ selectedDealerName || '未选择'
										}}</span>
								</div>
								<div style="display: flex; justify-content: space-between; align-items: center;">
									<span>操作类型：</span>
									<el-tag
										:type="selectedType === 1 ? 'warning' : (selectedType === 2 ? 'info' : 'success')"
										size="small">
										{{ selectedType === 1 ? '退货' : (selectedType === 2 ? '调拨' : '普通') }}
									</el-tag>
								</div>
							</div>
						</div> -->

						<!-- 数量统计 -->
						<!-- <div class="stats-summary"
							style="padding: 12px; border-bottom: 1px solid #e5e7eb; flex-shrink: 0;">
							<div
								style="display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 12px;">
								<span style="color: #6b7280;">总箱数：</span>
								<span style="font-weight: 500; color: #059669;">{{ statistics.totalBoxes }}
									箱</span>
							</div>
							<div
								style="display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 12px;">
								<span style="color: #6b7280;">总件数：</span>
								<span style="font-weight: 500; color: #0ea5e9;">{{ statistics.totalProducts
								}} 件</span>
							</div>
							<div style="display: flex; justify-content: space-between; font-size: 12px;">
								<span style="color: #6b7280;">商品种类：</span>
								<span style="font-weight: 500; color: #8b5cf6;">{{
									statistics.products.length }}
									种</span>
							</div>
						</div> -->

						<!-- 产品明细 -->
						<div
							class="stats-details"
							style="
								padding: 16px;
								flex: 1;
								overflow: hidden;
								display: flex;
								flex-direction: column;
							"
						>
							<div
								style="
									display: flex;
									justify-content: space-between;
									align-items: center;
								"
							>
								<h4>产品明细：</h4>
								<span style="font-weight: 500"
									>总{{ statistics.totalProducts }}件</span
								>
							</div>
							<div style="flex: 1; overflow: hidden">
								<template v-if="statistics.products.length > 0">
									<el-table
										:data="statistics.products"
										size="small"
										style="width: 100%; font-size: 12px"
										:height="'100%'"
									>
										<el-table-column
											prop="catNumber"
											label="货号"
											width="80"
											show-overflow-tooltip
										>
											<template #default="{ row }">
												<span>{{ row.catNumber || '-' }}</span>
											</template>
										</el-table-column>
										<el-table-column
											prop="productName"
											label="产品名"
											min-width="100"
											show-overflow-tooltip
										>
											<template #default="{ row }">
												<span
													>{{ row.productName || '-'
													}}{{
														row.source === 'miduo' ? ' [米多]' : ''
													}}</span
												>
											</template>
										</el-table-column>
										<el-table-column
											prop="packedBoxCount"
											label="整箱数"
											width="60"
											align="center"
										>
											<template #default="{ row }">
												<span style="color: #059669; font-weight: 500">{{
													row.packedBoxCount ?? '-'
												}}</span>
											</template>
										</el-table-column>
										<el-table-column
											prop="unpackedProductCount"
											label="散件数"
											width="60"
											align="center"
										>
											<template #default="{ row }">
												<span style="color: #0ea5e9; font-weight: 500">{{
													row.unpackedProductCount ?? '-'
												}}</span>
											</template>
										</el-table-column>
										<el-table-column
											prop="totalProductCount"
											label="产品数"
											width="70"
											align="center"
										>
											<template #default="{ row }">
												<span style="color: #dc2626; font-weight: 600">{{
													row.totalProductCount ?? '-'
												}}</span>
											</template>
										</el-table-column>
									</el-table>
								</template>
								<el-empty v-else description="暂无数据" :image-size="40">
									<template #image>
										<el-icon size="40" style="color: #d1d5db"
											><data-line
										/></el-icon>
									</template>
								</el-empty>
							</div>
						</div>
					</div>
				</el-col>
			</el-row>

			<template #footer>
				<span class="dialog-footer">
					<el-button @click="handleDialogClose">关闭</el-button>
					<el-button
						type="warning"
						@click="manualSave"
						:disabled="!selectedDealerId || scannedItems.length === 0"
					>
						<el-icon style="margin-right: 4px">
							<check />
						</el-icon>
						保存
					</el-button>
					<el-button
						type="primary"
						@click="confirmOutbound"
						:disabled="!selectedDealerId || scannedItems.length === 0"
						>确认出库</el-button
					>
				</span>
			</template>
		</el-dialog>
	</cl-crud>

	<!-- 添加侧边栏组件 -->
	<el-drawer v-model="detailDrawerVisible" title="流转单明细" size="65%" :destroy-on-close="true">
		<template #default>
			<div class="detail-drawer-content">
				<el-row :gutter="24">
					<!-- 左侧：基本信息和产品明细 -->
					<el-col :span="12">
						<!-- 基本信息卡片 -->
						<div class="info-card mb-4">
							<div class="card-header">
								<el-icon class="header-icon">
									<document />
								</el-icon>
								<span class="header-title">基本信息</span>
							</div>
							<div class="card-content">
								<el-descriptions :column="1" border size="default">
									<el-descriptions-item
										label="流转单号"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.transferOrderNumber
										}}</span>
									</el-descriptions-item>
									<el-descriptions-item
										label="发货经销商"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.fromDealerName
										}}</span>
									</el-descriptions-item>
									<el-descriptions-item
										label="目标经销商"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.toDealerName
										}}</span>
									</el-descriptions-item>
									<el-descriptions-item
										label="发货时间"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.transferStartTime
										}}</span>
									</el-descriptions-item>
								</el-descriptions>
							</div>
						</div>

						<!-- 产品明细卡片 -->
						<div class="info-card">
							<div class="card-header">
								<el-icon class="header-icon">
									<box />
								</el-icon>
								<span class="header-title">产品明细</span>
								<el-tag
									v-if="productDetails.length > 0"
									type="info"
									size="small"
									class="count-tag"
								>
									{{ productDetails.length }} 种产品
								</el-tag>
							</div>
							<div class="card-content">
								<div class="table-container">
									<template v-if="productDetails.length > 0">
										<el-table
											:data="productDetails"
											size="default"
											stripe
											style="width: 100%; font-size: 14px"
											:height="480"
										>
											<el-table-column
												prop="catNumber"
												label="货号"
												width="90"
												show-overflow-tooltip
											>
												<template #default="{ row }">
													<span class="product-id">{{
														row.catNumber
													}}</span>
												</template>
											</el-table-column>
											<el-table-column
												prop="productName"
												label="产品名"
												min-width="140"
												show-overflow-tooltip
											>
												<template #default="{ row }">
													<span class="product-name"
														>{{ row.productName || '未知产品'
														}}{{
															row.source === 'miduo' ? ' [米多]' : ''
														}}</span
													>
												</template>
											</el-table-column>
											<el-table-column
												prop="packedBoxCount"
												label="整箱数"
												width="90"
												align="center"
											>
												<template #default="{ row }">
													<el-tag
														type="success"
														size="small"
														effect="light"
													>
														{{ row.packedBoxCount }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
												prop="unpackedProductCount"
												label="散件数"
												width="90"
												align="center"
											>
												<template #default="{ row }">
													<el-tag type="info" size="small" effect="light">
														{{ row.unpackedProductCount }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
												prop="totalProductCount"
												label="总数量"
												width="90"
												align="center"
											>
												<template #default="{ row }">
													<el-tag
														type="warning"
														size="small"
														effect="light"
													>
														{{ row.totalProductCount }}
													</el-tag>
												</template>
											</el-table-column>
										</el-table>
									</template>
									<el-empty
										v-else
										description="暂无产品明细数据"
										:image-size="80"
									>
										<template #image>
											<el-icon size="80" style="color: #d1d5db"
												><data-line
											/></el-icon>
										</template>
									</el-empty>
								</div>
							</div>
						</div>
					</el-col>

					<!-- 右侧：一物一码明细 -->
					<el-col :span="12">
						<div class="info-card">
							<div class="card-header">
								<el-icon class="header-icon">
									<tickets />
								</el-icon>
								<span class="header-title">一物一码明细</span>
								<el-tag
									v-if="filteredCodes.length > 0"
									type="info"
									size="small"
									class="count-tag"
								>
									{{ filteredCodes.length }} 个码
								</el-tag>
								<el-button
									v-if="filteredCodes.length > 0"
									type="danger"
									size="small"
									style="margin-left: 16px"
									@click="exportTransferDetailExcel"
								>
									<el-icon style="margin-right: 4px">
										<download />
									</el-icon>
									导出明细
								</el-button>
							</div>
							<div class="card-content">
								<!-- 搜索框 -->
								<div class="search-container mb-3">
									<el-input
										v-model="codeSearchQuery"
										placeholder="输入箱码或产品码搜索"
										clearable
										@input="handleCodeSearch"
										size="default"
									>
										<template #prefix>
											<el-icon>
												<search-icon />
											</el-icon>
										</template>
									</el-input>
								</div>

								<!-- 码值列表 -->
								<div class="code-list-container">
									<template v-if="filteredCodes.length > 0">
										<el-collapse
											v-model="activeCodeItems"
											class="code-collapse"
										>
											<template
												v-for="item in filteredCodes"
												:key="item.code"
											>
												<!-- 箱码使用折叠面板 -->
												<el-collapse-item
													v-if="item.type === 'box'"
													:name="item.code"
													class="box-collapse-item"
												>
													<template #title>
														<div class="collapse-title">
															<el-tag
																:type="
																	item.status === 1
																		? 'success'
																		: 'warning'
																"
																size="small"
																class="status-tag"
															>
																{{
																	item.status === 1
																		? '整包'
																		: '拆包'
																}}
															</el-tag>
															<span class="code-text">{{
																item.code
															}}</span>
															<span class="product-name-text"
																>{{ item.productName || '未知产品'
																}}{{
																	item.source === 'miduo'
																		? ' [米多]'
																		: ''
																}}</span
															>
															<el-tag
																type="info"
																size="small"
																class="count-tag"
															>
																{{
																	item.productCodes?.length || 0
																}}件
															</el-tag>
														</div>
													</template>
													<div class="collapse-content">
														<div class="product-info mb-3">
															<el-descriptions
																:column="2"
																size="small"
																border
															>
																<el-descriptions-item
																	label="产品名称"
																>
																	{{
																		item.productName ||
																		'未知产品'
																	}}{{
																		item.source === 'miduo'
																			? ' [米多]'
																			: ''
																	}}
																</el-descriptions-item>
																<el-descriptions-item
																	label="箱状态"
																>
																	{{
																		item.status === 1
																			? '整包'
																			: '拆包'
																	}}
																</el-descriptions-item>
																<el-descriptions-item
																	label="产品数量"
																	:span="2"
																>
																	{{
																		item.productCodes?.length ||
																		0
																	}}
																	件
																</el-descriptions-item>
															</el-descriptions>
														</div>
														<div
															v-if="item.productCodes?.length"
															class="product-codes"
														>
															<h5 class="codes-title">
																箱内产品码：
															</h5>
															<div class="codes-grid">
																<div
																	v-for="code in item.productCodes"
																	:key="code"
																	class="code-item"
																>
																	<span
																		v-if="
																			codeSearchQuery &&
																			code
																				.toLowerCase()
																				.includes(
																					codeSearchQuery.toLowerCase()
																				)
																		"
																		class="highlighted-code"
																		>{{ code }}</span
																	>
																	<span
																		v-else
																		class="normal-code"
																		>{{ code }}</span
																	>
																</div>
															</div>
														</div>
													</div>
												</el-collapse-item>
											</template>
										</el-collapse>

										<!-- 单独的产品码 -->
										<div class="single-codes">
											<template
												v-for="item in filteredCodes"
												:key="item.code"
											>
												<div
													v-if="item.type !== 'box'"
													class="single-code-item"
												>
													<div class="single-code-header">
														<div class="collapse-title">
															<el-tag
																type="primary"
																size="small"
																class="status-tag"
															>
																产品码
															</el-tag>
															<span class="code-text">{{
																item.code
															}}</span>
															<span class="product-name-text"
																>{{ item.productName || '未知产品'
																}}{{
																	item.source === 'miduo'
																		? ' [米多]'
																		: ''
																}}</span
															>
														</div>
													</div>
												</div>
											</template>
										</div>
									</template>
									<el-empty v-else description="未找到相关码值" :image-size="80">
										<template #image>
											<el-icon size="80" style="color: #d1d5db"
												><search-icon
											/></el-icon>
										</template>
									</el-empty>
								</div>
							</div>
						</div>
					</el-col>
				</el-row>
			</div>
		</template>
	</el-drawer>

	<!-- 添加物流信息弹窗 -->
	<el-dialog
		v-model="logisticsDialogVisible"
		title="物流信息"
		width="800px"
		:close-on-click-modal="false"
	>
		<template v-if="logisticsForm.logisticsNo">
			<div class="logistics-info mb-4">
				<el-descriptions :column="2" border>
					<el-descriptions-item label="物流单号">
						{{ logisticsForm.logisticsNo }}
						<el-button type="primary" link @click="editLogisticsNo">修改</el-button>
					</el-descriptions-item>
					<el-descriptions-item label="物流公司">
						{{ logisticsForm.logisticsCompany }}
					</el-descriptions-item>
				</el-descriptions>
			</div>
			<div class="logistics-tracking" v-if="logisticsTracking.length > 0">
				<h4 class="mb-2">物流轨迹</h4>
				<el-timeline>
					<el-timeline-item
						v-for="(track, index) in logisticsTracking"
						:key="index"
						:timestamp="track.time"
						:type="index === 0 ? 'primary' : undefined"
					>
						{{ track.content }}
					</el-timeline-item>
				</el-timeline>
			</div>
			<el-empty v-else description="暂无物流轨迹信息" :image-size="60"></el-empty>
		</template>
		<template v-else>
			<el-form :model="logisticsForm" label-width="100px">
				<el-form-item label="物流单号" required>
					<el-input
						v-model="logisticsForm.logisticsNo"
						placeholder="请输入物流单号"
					></el-input>
				</el-form-item>
				<el-form-item label="物流公司" required>
					<el-input
						v-model="logisticsForm.logisticsCompany"
						placeholder="系统将自动识别物流公司"
						disabled
					></el-input>
				</el-form-item>
			</el-form>
		</template>
		<template #footer>
			<span class="dialog-footer">
				<el-button @click="logisticsDialogVisible = false">关闭</el-button>
				<el-button
					v-if="!logisticsForm.logisticsNo"
					type="primary"
					@click="submitLogisticsInfo"
					>确定</el-button
				>
			</span>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { onMounted, onUnmounted, onBeforeUnmount } from 'vue';

defineOptions({
	name: 'inventory-transfer'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, reactive, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Search as SearchIcon,
	Plus,
	Minus,
	Delete,
	Close,
	Box,
	DataLine,
	Camera,
	ArrowRight,
	QuestionFilled,
	Document,
	Tickets,
	User,
	Loading,
	Check,
	Refresh,
	Download
} from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import * as XLSX from 'xlsx';

const { service } = useCool();
const { t } = useI18n();
const selectedStatus = ref<number>(0);
// --- 出库弹窗相关状态 ---
const outboundDialogVisible = ref(false);
const scanInput = ref('');
const scannedItems = ref<any[]>([]);
const activeCollapseItems = ref<string[]>([]);
const selectedDealerId = ref<number | undefined>(undefined);
const dealerSearchLoading = ref(false);
const dealerOptions = ref<{ id: number; name: string }[]>([]);
const outboundOrderNumber = ref<string>(''); // 转运单号
const scanMode = ref<'normal' | 'undo'>('normal'); // 扫码模式：normal-正常模式，undo-撤销模式

const user = useUserStore();
const currentDealer = ref<Eps.DealerDealerEntity | null>(null);

// 搜索关键词
const keyword = ref<string>('');

// 最近扫码项
const lastScannedItem = ref<any>(null);

// 生成转运单号（按照后端规则：TR + 时间戳 + 3位随机数）
function generateOutboundOrderNumber(): string {
	const timestamp = Date.now();
	const random = Math.floor(Math.random() * 1000);

	return `TR${timestamp}${random}`;
}

// 打开出库弹窗
function openOutboundDialog() {
	resetForm();
	dealerSearchLoading.value = false;
	// 生成转运单号
	outboundOrderNumber.value = generateOutboundOrderNumber();
	outboundDialogVisible.value = true;
	handleTypeSelectChange(0);

	// 启动自动保存
	startAutoSave();
}

const isHeadDealer = computed(() => {
	return user.info?.dealerId == 1;
});

const typeOptions = computed(() => {
	if (isHeadDealer.value) {
		// 总部身份，只显示普通
		return [{ id: 0, name: '普通' }];
	} else {
		// 其它身份，显示全部
		return [
			{ id: 0, name: '普通' },
			{ id: 1, name: '退货' },
			{ id: 2, name: '调拨' }
		];
	}
});
const selectedType = ref<number>(0);

// 处理出库类型选择变化
async function handleTypeSelectChange(typeId: number) {
	// 清空已选择的经销商
	selectedDealerId.value = undefined;
	dealerOptions.value = [];

	if (typeId === 0) {
		// 正常出库
		// 只获取下级代理商
		dealerSearchLoading.value = true;
		try {
			const res = await service.dealer.dealer.list({
				parentId: user.info?.dealerId
			});
			selectedDealerId.value = res[0]?.id;
			dealerOptions.value = res.map((d: any) => ({ id: d.id, name: d.name }));
		} catch (error) {
			console.error('搜索经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索经销商失败');
		} finally {
			dealerSearchLoading.value = false;
		}
	} else if (typeId === 1) {
		// 退货
		// 只获取上级经销商
		try {
			const res = await service.dealer.dealer.list({
				id: currentDealer.value?.parentId
			});
			selectedDealerId.value = res[0]?.id;
			dealerOptions.value = res.map((d: any) => ({ id: d.id, name: d.name }));
		} catch (error) {
			console.error('搜索经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索上级经销商失败');
		} finally {
			dealerSearchLoading.value = false;
		}
	} else if (typeId === 2) {
		// 调拨
		// 获取同级经销商（同 parentId，排除自己）
		dealerSearchLoading.value = true;
		try {
			const parentId = currentDealer.value?.parentId;
			if (!parentId) throw new Error('未获取到当前经销商的上级');
			const res = await service.dealer.dealer.list({ parentId });
			// 排除自己
			const filtered = res.filter((d: any) => d.id !== user.info?.dealerId);
			selectedDealerId.value = filtered[0]?.id;
			dealerOptions.value = filtered.map((d: any) => ({ id: d.id, name: d.name }));
		} catch (error) {
			console.error('搜索同级经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索同级经销商失败');
		} finally {
			dealerSearchLoading.value = false;
		}
	}
}

// 处理经销商选择变化 (当 el-select 值改变时)
function handleDealerSelectChange(selectedId: number | undefined) {
	if (selectedId) {
		console.log('selectedId', selectedId);
		const selectedDealer = dealerOptions.value.find(d => d.id === selectedId);
		console.log('selectedDealer', selectedDealer);
		if (selectedDealer) {
		} else {
		}
		scannedItems.value = [];
		activeCollapseItems.value = [];
	} else {
		scannedItems.value = [];
		activeCollapseItems.value = [];
	}
}
const selectedDealerName = computed(() => {
	return dealerOptions.value.find(d => d.id === selectedDealerId.value)?.name || null;
});

// 扫码统计信息
const scanStatistics = computed(() => {
	const boxCount = scannedItems.value.filter(item => item.type === 'box').length;
	const productCount = scannedItems.value.filter(item => item.type === 'product').length;

	return {
		boxCount,
		productCount
	};
});

// 音效提示功能
const successAudio = new Audio();
const errorAudio = new Audio();

// 初始化音效（使用Web Audio API生成简单的提示音）
function initAudioEffects() {
	// 创建成功提示音（高音调）
	const successAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
	const successBuffer = successAudioContext.createBuffer(1, 22050, 22050);
	const successData = successBuffer.getChannelData(0);

	for (let i = 0; i < 22050; i++) {
		successData[i] = Math.sin((2 * Math.PI * 800 * i) / 22050) * 0.3 * Math.exp(-i / 5000);
	}

	const successBlob = bufferToWave(successBuffer, 22050);
	successAudio.src = URL.createObjectURL(successBlob);

	// 创建错误提示音（低音调）
	const errorAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
	const errorBuffer = errorAudioContext.createBuffer(1, 22050, 22050);
	const errorData = errorBuffer.getChannelData(0);

	for (let i = 0; i < 22050; i++) {
		errorData[i] = Math.sin((2 * Math.PI * 300 * i) / 22050) * 0.3 * Math.exp(-i / 3000);
	}

	const errorBlob = bufferToWave(errorBuffer, 22050);
	errorAudio.src = URL.createObjectURL(errorBlob);
}

// 将AudioBuffer转换为WAV格式
function bufferToWave(abuffer: AudioBuffer, len: number) {
	const numOfChan = abuffer.numberOfChannels;
	const length = len * numOfChan * 2 + 44;
	const buffer = new ArrayBuffer(length);
	const view = new DataView(buffer);
	const channels: Float32Array[] = [];
	let sample: number;
	let offset = 0;
	let pos = 0;

	// write WAVE header
	setUint32(0x46464952); // "RIFF"
	setUint32(length - 8); // file length - 8
	setUint32(0x45564157); // "WAVE"
	setUint32(0x20746d66); // "fmt " chunk
	setUint32(16); // length = 16
	setUint16(1); // PCM (uncompressed)
	setUint16(numOfChan);
	setUint32(abuffer.sampleRate);
	setUint32(abuffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
	setUint16(numOfChan * 2); // block-align
	setUint16(16); // 16-bit (hardcoded in this demo)
	setUint32(0x61746164); // "data" - chunk
	setUint32(length - pos - 4); // chunk length

	// write interleaved data
	for (let i = 0; i < abuffer.numberOfChannels; i++) channels.push(abuffer.getChannelData(i));

	while (pos < length) {
		for (let i = 0; i < numOfChan; i++) {
			sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
			sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0; // scale to 16-bit signed int
			view.setInt16(pos, sample, true); // write 16-bit sample
			pos += 2;
		}
		offset++; // next source sample
	}

	function setUint16(data: number) {
		view.setUint16(pos, data, true);
		pos += 2;
	}

	function setUint32(data: number) {
		view.setUint32(pos, data, true);
		pos += 4;
	}

	return new Blob([buffer], { type: 'audio/wav' });
}

// 播放成功音效
function playSuccessSound() {
	try {
		successAudio.currentTime = 0;
		successAudio.play().catch(e => console.log('播放成功音效失败:', e));
	} catch (error) {
		console.log('播放成功音效失败:', error);
	}
}

// 播放错误音效
function playErrorSound() {
	try {
		errorAudio.currentTime = 0;
		errorAudio.play().catch(e => console.log('播放错误音效失败:', e));
	} catch (error) {
		console.log('播放错误音效失败:', error);
	}
}

// 生成校验码（新格式：8位产品码）
function generateCheckDigit(code: string): string {
	// 采用加权和模36的方法
	const weights = [3, 5, 7, 9, 11, 13, 17];
	let sum = 0;

	// 对每个字符进行加权
	for (let i = 0; i < code.length; i++) {
		// 将字符转为数字，对于字母使用ASCII码值减55（A=10, B=11...）
		let charValue = 0;
		const char = code.charAt(i);
		if (/[0-9]/.test(char)) {
			charValue = parseInt(char);
		} else if (/[A-Z]/.test(char)) {
			charValue = char.charCodeAt(0) - 55;
		}

		// 加权求和
		sum += charValue * weights[i % weights.length];
	}

	// 计算校验位（模36）
	const checkValue = sum % 36;
	return checkValue < 10 ? checkValue.toString() : String.fromCharCode(checkValue + 55);
}

// 扫码处理 - 先展示后异步获取信息
function handleScan() {
	if (!selectedDealerId.value) {
		ElMessage.warning('请先选择目标经销商');
		return;
	}

	const code = scanInput.value.trim();
	if (!code) {
		ElMessage.warning('请输入或扫描码值');
		return;
	}

	// 如果是撤销模式，执行撤销逻辑
	if (scanMode.value === 'undo') {
		handleUndoScan(code);
		return;
	}

	// 检查是否已扫描过
	if (scannedItems.value.some(item => item.code === code)) {
		ElMessage.warning(`码 ${code} 已扫描`);
		playErrorSound(); // 播放错误音效
		scanInput.value = '';
		return;
	}

	// 检查是否在已扫描的箱子中
	const isInBox = scannedItems.value.some(item => {
		// 如果是箱码，检查其下的产品码
		if (item.type === 'box' && item.productCodes) {
			return item.productCodes.some(product => product === code);
		}
		return false;
	});

	if (isInBox) {
		ElMessage.warning(`码 ${code} 已在箱内`);
		playErrorSound(); // 播放错误音效
		scanInput.value = '';
		return;
	}

	// 检查码格式
	const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 7位字母数字混合（序列号6位+校验码1位）
	const miduoCodePattern = /^[0-9]{8}$/; // 米多码：8位数字
	const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)

	let isValidFormat = false;
	let source = 'normal';
	let codeType = '';

	if (productCodePattern.test(code)) {
		// 产品码校验（新格式：8位总长度）
		const codeWithoutCheck = code.slice(0, -1); // 去掉最后一位校验码（前7位）
		const providedCheck = code.slice(-1); // 最后一位校验码
		const calculatedCheck = generateCheckDigit(codeWithoutCheck);

		if (providedCheck !== calculatedCheck) {
			ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`);
			playErrorSound(); // 播放错误音效
			scanInput.value = '';
			return;
		}

		isValidFormat = true;
		codeType = 'product';
	} else if (boxCodePattern.test(code)) {
		// 箱码格式校验
		const dateStr = code.substring(1, 7); // 获取年月日部分
		const year = '20' + dateStr.substring(0, 2);
		const month = dateStr.substring(2, 4);
		const day = dateStr.substring(4, 6);

		// 验证日期是否有效
		const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		if (
			date.toString() === 'Invalid Date' ||
			date.getFullYear() !== parseInt(year) ||
			date.getMonth() !== parseInt(month) - 1 ||
			date.getDate() !== parseInt(day)
		) {
			ElMessage.warning(`箱码 ${code} 中的日期无效`);
			playErrorSound(); // 播放错误音效
			scanInput.value = '';
			return;
		}

		isValidFormat = true;
		codeType = 'box';
	} else if (miduoCodePattern.test(code)) {
		isValidFormat = true;
		source = 'miduo';
		codeType = 'product';
	}

	if (!isValidFormat) {
		ElMessage.warning(
			'无效的码格式，产品码格式为：字母(1位)+字母数字(7位)，如：A000001K，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，如：X241210AC0125'
		);
		playErrorSound(); // 播放错误音效
		scanInput.value = '';
		return;
	}

	// 先立即添加到列表中，显示为加载状态
	const tempItem = {
		code: code,
		source: source,
		type: codeType,
		productName: '加载中...',
		productId: null,
		status: 'loading', // 标记为加载状态
		productCodes: codeType === 'box' ? [] : null,
		isExpanded: false,
		loadError: false, // 是否加载失败
		errorMessage: '' // 错误信息
	};

	scannedItems.value.push(tempItem);

	// 设置最近扫码项
	lastScannedItem.value = {
		...tempItem,
		action: 'add'
	};

	ElMessage.success(`码 ${code} 已添加，正在获取详细信息...`);
	playSuccessSound(); // 播放成功音效
	scanInput.value = '';

	// 异步获取详细信息
	fetchCodeDetails(code, codeType, source, scannedItems.value.length - 1);
}

// 异步获取码详细信息
async function fetchCodeDetails(code: string, codeType: string, source: string, itemIndex: number) {
	try {
		if (codeType === 'box') {
			// 获取箱码信息
			const packlog = await service.itemcode.packlog.getInfoByBoxCode({ boxCode: code });
			if (!packlog || (packlog.source == 'normal' && !packlog.productCodes?.length)) {
				throw new Error('该箱码未关联任何产品');
			}
			if (packlog.status === 0) {
				throw new Error('该箱码未确认入库');
			} else if (packlog.status === 2) {
				throw new Error('该箱码取消了入库，不能添加');
			}

			if (packlog.packStatus === 2) {
				throw new Error('该箱码已拆箱，不能整箱扫码');
			}

			// 检查在途状态
			if (packlog.transferStatus === 1) {
				throw new Error('该箱码正在流转中，无法重复出库');
			}

			// 检查箱码当前的经销商是否是发货经销商
			if (packlog.currentDealerId !== user.info?.dealerId) {
				throw new Error('该箱码不在本经销商，无法添加');
			}

			// 检查箱内产品码是否已作为散件扫描
			const conflictProducts: string[] = [];
			const remainingProducts: string[] = [];

			packlog.productCodes.forEach((productCode: string) => {
				// 检查是否已作为散件扫描
				const existingIndex = scannedItems.value.findIndex(
					item => item.type === 'product' && item.code === productCode
				);

				if (existingIndex !== -1) {
					conflictProducts.push(productCode);
					// 移除已扫描的散件
					scannedItems.value.splice(existingIndex, 1);
				} else {
					remainingProducts.push(productCode);
				}
			});

			// 如果有冲突的产品码，给出提示
			if (conflictProducts.length > 0) {
				ElMessage.warning(
					`箱码 ${code} 中有 ${conflictProducts.length} 个产品码之前已作为散件扫描，已自动合并到整箱中`
				);
			}

			// 更新列表中的项目
			scannedItems.value[itemIndex] = {
				code: code,
				type: 'box',
				packlogId: packlog.id,
				status: packlog.status,
				productName: packlog.productName || '未知产品',
				productId: packlog.productId,
				catNumber: packlog.catNumber,
				productCodes: packlog.productCodes,
				isExpanded: false,
				loadError: false,
				errorMessage: '',
				source: packlog.source || 'normal' // 添加来源字段
			};
		} else if (codeType === 'product') {
			// 获取产品码信息
			const codeInfo = await service.itemcode.code.getInfoByCode({ code, source });
			if (!codeInfo) {
				throw new Error('未找到该码信息');
			}
			if (codeInfo.isSold) {
				throw new Error('该产品码已售出，无法添加');
			}
			if (codeInfo.transferStatus === 1) {
				throw new Error('该产品码在流转中，无法添加');
			}
			if (codeInfo.currentDealerId !== user.info?.dealerId) {
				throw new Error('该产品码不在本经销商，无法添加');
			}

			// 更新列表中的项目
			scannedItems.value[itemIndex] = {
				code: code,
				type: 'product',
				productName: codeInfo.productName,
				productId: codeInfo.productId,
				catNumber: codeInfo.catNumber,
				loadError: false,
				errorMessage: '',
				source: codeInfo.source || 'normal' // 添加来源字段
			};
		}

		// 更新最近扫码项
		lastScannedItem.value = {
			...scannedItems.value[itemIndex],
			action: 'add'
		};

		console.log(`码 ${code} 详细信息获取成功`);
	} catch (error: any) {
		console.error(`获取码 ${code} 详细信息失败:`, error);

		// 更新列表中的项目为错误状态
		scannedItems.value[itemIndex] = {
			...scannedItems.value[itemIndex],
			productName: '获取失败',
			loadError: true,
			errorMessage: error.message || '网络错误，请重试'
		};

		ElMessage.error(`获取码 ${code} 详细信息失败: ${error.message || '请稍后重试'}`);
	}
}

// 重试获取码信息
async function retryFetchCodeInfo(itemIndex: number) {
	const item = scannedItems.value[itemIndex];
	if (!item || !item.loadError) {
		return;
	}

	// 重置为加载状态
	scannedItems.value[itemIndex] = {
		...item,
		productName: '加载中...',
		loadError: false,
		errorMessage: ''
	};

	// 重新获取信息
	await fetchCodeDetails(item.code, item.type, item.source, itemIndex);
}

// 撤销扫码处理
function handleUndoScan(code: string) {
	if (scannedItems.value.length === 0) {
		ElMessage.warning('没有可撤销的扫码记录');
		scanInput.value = '';
		return;
	}

	// 查找要撤销的项目
	let foundIndex = -1;
	let foundType = '';
	let foundInBox = false;
	let boxIndex = -1;
	let productIndex = -1;

	// 首先检查是否是直接扫描的箱码或产品码
	foundIndex = scannedItems.value.findIndex(item => item.code === code);

	if (foundIndex !== -1) {
		foundType = scannedItems.value[foundIndex].type;
	} else {
		// 检查是否是箱内的产品码
		for (let i = 0; i < scannedItems.value.length; i++) {
			const item = scannedItems.value[i];
			if (item.type === 'box' && item.productCodes) {
				const pIndex = item.productCodes.findIndex((pCode: string) => pCode === code);
				if (pIndex !== -1) {
					foundInBox = true;
					boxIndex = i;
					productIndex = pIndex;
					foundType = 'product-in-box';
					break;
				}
			}
		}
	}

	if (foundIndex === -1 && !foundInBox) {
		ElMessage.warning(`未找到码 ${code}，无法撤销`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	try {
		if (foundInBox) {
			// 从箱内移除单个产品码
			const boxItem = scannedItems.value[boxIndex];
			boxItem.productCodes.splice(productIndex, 1);

			// 设置最近撤销项
			lastScannedItem.value = {
				code: code,
				type: 'product',
				productName: boxItem.productName,
				productId: boxItem.productId,
				action: 'undo'
			};

			// 如果箱子变空了，移除整个箱子
			if (boxItem.productCodes.length === 0) {
				scannedItems.value.splice(boxIndex, 1);
				ElMessage.success(`箱码 ${boxItem.code} 已完全撤销（箱内产品码已全部移除）`);
			} else {
				// 箱子还有剩余产品，将状态改为拆包状态
				boxItem.status = 2;
				ElMessage.success(
					`产品码 ${code} 已从箱码 ${boxItem.code} 中撤销，箱码已变为拆包状态`
				);
			}
		} else {
			// 直接移除整个项目
			const removedItem = scannedItems.value[foundIndex];
			scannedItems.value.splice(foundIndex, 1);

			// 设置最近撤销项
			lastScannedItem.value = {
				...removedItem,
				action: 'undo'
			};

			if (foundType === 'box') {
				ElMessage.success(
					`箱码 ${code} 已撤销（包含 ${removedItem.productCodes?.length || 0} 个产品码）`
				);
			} else {
				ElMessage.success(`产品码 ${code} 已撤销`);
			}
		}

		// 清除最近扫码项显示
		if (scannedItems.value.length === 0) {
			lastScannedItem.value = null;
		}

		playSuccessSound();
	} catch (error: any) {
		console.error('撤销扫码失败:', error);
		ElMessage.error(`撤销码 ${code} 失败: ${error.message || '请稍后重试'}`);
		playErrorSound();
	} finally {
		scanInput.value = '';
	}
}

function removeItem(index: number) {
	scannedItems.value.splice(index, 1);
	// 清除最近扫码项显示
	if (scannedItems.value.length === 0) {
		lastScannedItem.value = null;
	}
	ElMessage.success('项目已移除');
}

// 清空全部扫码项
function clearAllScanned() {
	ElMessageBox.confirm('确定要清空所有已扫描的商品吗？', '确认清空', {
		confirmButtonText: '确定',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(() => {
			scannedItems.value = [];
			lastScannedItem.value = null;
			activeCollapseItems.value = [];
			ElMessage.success('已清空所有扫码项');
		})
		.catch(() => {
			// 用户取消，不做任何操作
		});
}

// 切换箱码展开/折叠状态
function toggleBoxExpansion(index: number) {
	const item = scannedItems.value[index];
	if (item && item.type === 'box') {
		item.isExpanded = !item.isExpanded;
	}
}

function removeProductFromBox(boxIndex: number, productIndex: number) {
	const box = scannedItems.value[boxIndex];
	if (box && box.type === 'box' && box.productCodes) {
		box.productCodes.splice(productIndex, 1);
		box.status = 2; // 拆包
	}
}

const statistics = computed(() => {
	// 产品统计对象，key 为 productId
	const productStats: Record<
		string,
		{
			productName: string;
			catNumber: string;
			packedBoxCount: number;
			unpackedProductCount: number;
			totalProductCount: number;
		}
	> = {};

	// 遍历所有扫描项
	scannedItems.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码处理
			const productId = item.productId?.toString() || 'unknown';
			const productName =
				(item.productName || '未知产品') + (item.source === 'miduo' ? ' [米多]' : '');
			const catNumber = item.catNumber || '未知货号';

			// 初始化该产品的统计数据
			if (!productStats[productId]) {
				productStats[productId] = {
					productName,
					catNumber,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0
				};
			}

			if (item.status === 1) {
				// 整箱
				productStats[productId].packedBoxCount += 1;
				// 计算总数量
				const boxProductCount = item.productCodes?.length || 0;
				productStats[productId].totalProductCount += boxProductCount;
			} else if (item.status === 2) {
				// 拆箱 - 这种情况下产品已经计入散货
				productStats[productId].unpackedProductCount += item.productCodes?.length || 0;
				productStats[productId].totalProductCount += item.productCodes?.length || 0;
			}
		} else if (item.type === 'product') {
			// 散货产品处理
			const productId = item.productId?.toString() || 'unknown';
			const productName =
				(item.productName || '未知产品') + (item.source === 'miduo' ? ' [米多]' : '');
			const catNumber = item.catNumber || '未知货号';

			// 初始化该产品的统计数据
			if (!productStats[productId]) {
				productStats[productId] = {
					productName,
					catNumber,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0
				};
			}

			// 增加散货计数
			productStats[productId].unpackedProductCount += 1;
			productStats[productId].totalProductCount += 1;
		}
	});

	// 转换为数组格式返回
	const products = Object.entries(productStats).map(([productId, stats]) => ({
		productId,
		...stats
	}));

	return {
		products,
		totalBoxes: scannedItems.value.filter(item => item.type === 'box').length,
		totalProducts: products.reduce((sum, p) => sum + p.totalProductCount, 0)
	};
});

async function confirmOutbound() {
	if (!selectedDealerId.value) {
		ElMessage.warning('请先选择目标经销商');
		return;
	}

	// 添加类型检查
	if (
		selectedType.value === 0 &&
		!dealerOptions.value.some(d => d.id === selectedDealerId.value)
	) {
		ElMessage.warning('普通出库只能选择下级经销商');
		return;
	}
	if (
		selectedType.value === 1 &&
		!dealerOptions.value.some(d => d.id === selectedDealerId.value)
	) {
		ElMessage.warning('退货只能选择上级经销商');
		return;
	}

	// 检查是否有加载失败的项目
	const failedItems = scannedItems.value.filter(item => item.loadError);
	if (failedItems.length > 0) {
		ElMessage.warning(`有 ${failedItems.length} 个项目信息获取失败，请重试或移除后继续`);
		return;
	}

	// 检查是否有正在加载的项目
	const loadingItems = scannedItems.value.filter(item => item.status === 'loading');
	if (loadingItems.length > 0) {
		ElMessage.warning(`有 ${loadingItems.length} 个项目正在加载中，请稍后重试`);
		return;
	}

	if (scannedItems.value.length === 0) {
		ElMessage.warning('请先扫描需要出库的产品或箱码');
		return;
	}

	ElMessageBox.confirm(`请仔细核对产品信息和出库数量后点击确认`, '确认出库', {
		confirmButtonText: '确认',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(async () => {
			const outboundData = {
				id: isEditingDraft.value ? currentDraftId.value : undefined, // 如果是编辑模式，传入ID
				transferOrderNumber: outboundOrderNumber.value, // 添加转运单号
				toDealerId: selectedDealerId.value,
				toDealerName: selectedDealerName.value,
				scannedItems: scannedItems.value,
				type: selectedType.value
			};
			ElMessage.info('正在提交出库请求...');
			try {
				await service.inventory.transfer.outBound(outboundData);

				ElMessage.success('出库成功!');
				// 停止自动保存
				stopAutoSave();
				resetForm();
				outboundDialogVisible.value = false;
				Crud.value?.refresh();
			} catch (error: any) {
				console.error('出库失败:', error);
				ElMessage.error(`出库失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消出库');
		});
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('流转单号'),
			prop: 'transferOrderNumber',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货经销商'),
			prop: 'fromDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('目标经销商'),
			prop: 'toDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货时间'),
			prop: 'transferStartTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12,
			required: true
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12
		},
		{
			label: t('备注'),
			prop: 'remark',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择发货人'),
			prop: 'senderId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货人名称'),
			prop: 'senderName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择确认人'),
			prop: 'confirmerId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('确认人名称'),
			prop: 'confirmerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('物流单号'),
			prop: 'logisticsNo',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('物流公司'),
			prop: 'logisticsCompany',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('产品明细'),
			prop: 'productMetadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('打包明细'),
			prop: 'packedMetadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		// { type: "selection" },
		{ label: t('流转单号'), prop: 'transferOrderNumber', minWidth: 120 },
		{
			label: t('流转类型'),
			prop: 'type',
			minWidth: 120,
			dict: [
				{
					label: t('普通'),
					value: 0,
					type: 'success'
				},
				{
					label: t('退货'),
					value: 1,
					type: 'danger'
				},
				{
					label: t('调拨'),
					value: 2,
					type: 'info'
				}
			]
		},
		{ label: t('发货经销商'), prop: 'fromDealerName', minWidth: 120 },
		{ label: t('发货人'), prop: 'senderName', minWidth: 120 },
		{
			label: t('出库时间'),
			prop: 'transferStartTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: [
				{
					label: '流转中',
					value: 0,
					color: '#FF9900'
				},
				{
					label: '已完成',
					value: 1,
					color: '#009900'
				},
				{
					label: '已撤销',
					value: 3,
					color: '#909399'
				},
				{
					label: '暂存中',
					value: 2,
					color: '#909399'
				}
			]
		},

		{
			label: t('目标经销商'),
			prop: 'toDealerName',
			minWidth: 120,
			formatter: (row: any) => row.toDealerName || '-'
		},

		{
			label: t('收货人'),
			prop: 'receiverName',
			minWidth: 120,
			formatter: (row: any) => row.receiverName || '-'
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 170,
			formatter: (row: any) => row.transferConfirmTime || '-'
		},

		{
			label: t('备注'),
			prop: 'remark',
			minWidth: 120,
			formatter: (row: any) => row.remark || '-'
		},
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			width: 320,
			buttons({ scope }) {
				const baseButtons: any[] = [];

				// 根据状态动态添加按钮
				if (scope.row.status === 2) {
					// 暂存状态：显示继续编辑、取消和删除按钮
					baseButtons.push(
						{
							label: '继续编辑',
							type: 'success',
							onClick() {
								editDraft(scope.row);
							}
						},
						{
							label: '删除',
							type: 'danger',
							onClick() {
								deleteDraft(scope.row);
							}
						}
					);
				} else if (scope.row.status === 0) {
					// 流转中状态：显示撤销、货物明细和物流信息按钮
					baseButtons.push(
						{
							label: '货物明细',
							type: 'primary',
							onClick() {
								showDetail(scope.row);
							}
						},
						{
							label: '物流信息',
							type: 'warning',
							onClick() {
								openLogisticsDialog(scope.row);
							}
						},
						{
							label: '撤销',
							type: 'danger',
							onClick() {
								revokeTransfer(scope.row);
							}
						}
					);
				} else {
					// 已完成状态：只显示查看按钮
					baseButtons.push(
						{
							label: '货物明细',
							type: 'primary',
							onClick() {
								showDetail(scope.row);
							}
						},
						{
							label: '物流信息',
							type: 'warning',
							onClick() {
								openLogisticsDialog(scope.row);
							}
						}
					);
				}

				return baseButtons;
			}
		}
	]
});

// 添加时间范围筛选的响应式变量
const dateRange = ref<[string, string] | null>(null);

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('状态'),
			prop: 'status',
			value: selectedStatus,
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					onChange(val: number) {
						selectedStatus.value = val;
						Crud.value?.refresh({
							status: selectedStatus.value
						});
					}
				},
				options: [
					{
						label: '流转中',
						value: 0
					},
					{
						label: '已完成',
						value: 1
					},
					{
						label: '已撤销',
						value: 3
					},
					{
						label: '暂存中',
						value: 2
					}
				]
			}
		},
		{
			label: t('类型'),
			prop: 'type',
			value: selectedType,
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					onChange(val: number) {
						selectedType.value = val;
						Crud.value?.refresh({
							type: selectedType.value
						});
					}
				},
				options: [
					{
						label: '普通',
						value: 0
					},
					{
						label: '退货',
						value: 1
					},
					{
						label: '调拨',
						value: 2
					}
				]
			}
		},
		{
			label: t('出库时间'),
			prop: 'dateRange',
			component: {
				name: 'el-date-picker',
				props: {
					type: 'datetimerange',
					rangeSeparator: '至',
					startPlaceholder: '开始时间',
					endPlaceholder: '结束时间',
					valueFormat: 'YYYY-MM-DD',
					clearable: true,
					onChange(val: [string, string] | null) {
						dateRange.value = val;
						if (val && val.length === 2) {
							Crud.value?.refresh({
								startTime: val[0],
								endTime: val[1]
							});
						} else {
							// 清空时间筛选
							Crud.value?.refresh({
								startTime: null,
								endTime: null
							});
						}
					}
				}
			}
		},
		{
			label: t(''),
			prop: 'keyword',
			value: keyword,
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '经销商名称/流转单号',
					onChange(val: string) {
						keyword.value = val;
						if (val) {
							Crud.value?.refresh({
								keyWord: val
							});
						} else {
							Crud.value?.refresh({ keyWord: null });
						}
					}
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer
	},
	app => {
		app.refresh({
			fromDealerId: user.info?.dealerId,
			status: selectedStatus.value
		});
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 添加明细相关的响应式变量
const detailDrawerVisible = ref(false);
const currentTransfer = ref<any>(null);
const productDetails = ref<any[]>([]);

// 显示明细的方法
async function showDetail(row: any) {
	currentTransfer.value = row;
	detailDrawerVisible.value = true;

	try {
		// 解析产品明细数据
		if (row.productStats) {
			productDetails.value = Object.values(row.productStats || {});
		} else {
			productDetails.value = [];
		}

		// 获取码值数据
		if (row.scannedMetadata) {
			const metadata = row.scannedMetadata;
			allCodes.value = metadata.map((item: any) => ({
				code: item.code,
				type: item.type,
				productName: item.productName,
				status: item.status,
				source: item.source,
				productCodes: item.productCodes || [],
				productId: item.productId
			}));
			filteredCodes.value = allCodes.value;
		} else {
			allCodes.value = [];
			filteredCodes.value = [];
		}
	} catch (error) {
		console.error('解析明细数据失败:', error);
		ElMessage.error('解析明细数据失败');
		productDetails.value = [];
		allCodes.value = [];
		filteredCodes.value = [];
	}
}

// 添加物流信息弹窗相关的响应式变量
const logisticsDialogVisible = ref(false);
const logisticsForm = reactive({
	id: null as number | null,
	logisticsNo: '',
	logisticsCompany: ''
});
const logisticsTracking = ref<any[]>([]);
const isEditingLogisticsNo = ref(false);

// 打开补充物流信息弹窗
async function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsTracking.value = [];
	logisticsDialogVisible.value = true;

	// 如果已有物流单号，获取物流轨迹
	if (logisticsForm.logisticsNo) {
		await fetchLogisticsTracking();
	}
}

// 自动识别物流公司
async function autoDetectLogisticsCompany() {
	// if (!logisticsForm.logisticsNo) return;
	// try {
	// 	ElMessage.info("正在识别物流公司...");
	// 	const res = await service.inventory.transfer.detectLogisticsCompany({
	// 		logisticsNo: logisticsForm.logisticsNo
	// 	});
	// 	if (res?.company) {
	// 		logisticsForm.logisticsCompany = res.company;
	// 	} else {
	// 		ElMessage.warning("未能自动识别物流公司，请手动输入");
	// 	}
	// } catch (error: any) {
	// 	console.error("识别物流公司失败:", error);
	// 	ElMessage.error(`识别物流公司失败: ${error.message || '请稍后重试'}`);
	// }
}

// 获取物流轨迹
async function fetchLogisticsTracking() {
	// if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) return;
	// try {
	// 	ElMessage.info("正在获取物流轨迹...");
	// 	const res = await service.inventory.transfer.getLogisticsTracking({
	// 		logisticsNo: logisticsForm.logisticsNo,
	// 		company: logisticsForm.logisticsCompany
	// 	});
	// 	if (res?.traces) {
	// 		logisticsTracking.value = res.traces;
	// 	} else {
	// 		logisticsTracking.value = [];
	// 	}
	// } catch (error: any) {
	// 	console.error("获取物流轨迹失败:", error);
	// 	ElMessage.error(`获取物流轨迹失败: ${error.message || '请稍后重试'}`);
	// 	logisticsTracking.value = [];
	// }
}

// 修改物流单号
function editLogisticsNo() {
	isEditingLogisticsNo.value = true;
	logisticsForm.logisticsNo = '';
	logisticsForm.logisticsCompany = '';
	logisticsTracking.value = [];
}

// 提交物流信息
async function submitLogisticsInfo() {
	if (!logisticsForm.id) {
		ElMessage.error('缺少流转单ID');
		return;
	}
	if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) {
		ElMessage.warning('请填写物流单号');
		return;
	}

	try {
		ElMessage.info('正在提交物流信息...');
		await service.inventory.transfer.update({
			id: logisticsForm.id,
			logisticsNo: logisticsForm.logisticsNo,
			logisticsCompany: logisticsForm.logisticsCompany
		});
		ElMessage.success('物流信息更新成功');
		await fetchLogisticsTracking(); // 获取物流轨迹
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error('更新物流信息失败:', error);
		ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
	}
}

// 编辑暂存单
async function editDraft(row: any) {
	try {
		// 设置编辑模式
		isEditingDraft.value = true;
		currentDraftId.value = row.id;

		// 恢复数据到表单
		selectedType.value = row.type || 0;
		selectedDealerId.value = row.toDealerId;
		outboundOrderNumber.value = row.transferOrderNumber || ''; // 恢复转运单号

		// 恢复扫描的商品数据
		if (row.scannedMetadata) {
			scannedItems.value = row.scannedMetadata;
		} else {
			scannedItems.value = [];
		}

		// 加载对应的经销商选项
		await handleTypeSelectChange(selectedType.value);

		// 打开编辑弹窗
		outboundDialogVisible.value = true;

		// 启动自动保存
		startAutoSave();

		ElMessage.success('暂存数据已加载，可以继续编辑');
	} catch (error: any) {
		console.error('加载暂存数据失败:', error);
		ElMessage.error(`加载暂存数据失败: ${error.message || '请稍后重试'}`);
	}
}

// 删除暂存单
function deleteDraft(row: any) {
	ElMessageBox.confirm(`确定要删除这个暂存的出库单吗？删除后无法恢复。`, '确认删除', {
		confirmButtonText: '确定删除',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(async () => {
			try {
				await service.inventory.transfer.delete({ ids: [row.id] });
				ElMessage.success('暂存单删除成功');
				Crud.value?.refresh();
			} catch (error: any) {
				console.error('删除失败:', error);
				ElMessage.error(`删除失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消删除');
		});
}

// 在 setup 中初始化
onMounted(async () => {
	// 默认设置为正常出库的搜索逻辑

	currentDealer.value = await service.dealer.dealer.info({
		id: user.info?.dealerId
	});

	// 初始化音效
	try {
		initAudioEffects();
	} catch (error) {
		console.log('初始化音效失败:', error);
	}
});

// 在 script 部分添加相关变量和方法
const codeSearchQuery = ref('');
const activeCodeItems = ref<string[]>([]);
const allCodes = ref<any[]>([]);
const filteredCodes = ref<any[]>([]);

// 添加暂存相关状态
const isEditingDraft = ref(false); // 是否正在编辑暂存单
const currentDraftId = ref<number | null>(null); // 当前编辑的暂存单ID

// 添加自动保存相关状态
const autoSaveTimer = ref<number | null>(null); // 自动保存定时器
const autoSaveInterval = ref(5000); // 自动保存间隔，默认5秒
const lastAutoSaveTime = ref<Date | null>(null); // 上次自动保存时间
const isAutoSaving = ref(false); // 是否正在自动保存中

// 启动自动保存
function startAutoSave() {
	// 清除可能存在的旧定时器
	stopAutoSave();

	// 创建新的定时器
	autoSaveTimer.value = setInterval(async () => {
		// 只有在有数据且选择了经销商时才自动保存
		if (selectedDealerId.value && scannedItems.value.length > 0 && !isAutoSaving.value) {
			await performAutoSave();
		}
	}, autoSaveInterval.value);

	console.log('自动保存已启动，间隔：', autoSaveInterval.value / 1000, '秒');
}

// 停止自动保存
function stopAutoSave() {
	if (autoSaveTimer.value) {
		clearInterval(autoSaveTimer.value);
		autoSaveTimer.value = null;
		console.log('自动保存已停止');
	}
}

// 执行自动保存
async function performAutoSave() {
	// 防止重复保存
	if (isAutoSaving.value) {
		return;
	}

	isAutoSaving.value = true;

	try {
		// 过滤掉加载失败和正在加载的项目
		const validItems = scannedItems.value.filter(
			item => !item.loadError && item.status !== 'loading'
		);

		if (validItems.length === 0) {
			console.log('没有有效的商品数据，跳过自动保存');
			return;
		}

		const draftData = {
			id: currentDraftId.value, // 如果是编辑模式，传入ID
			transferOrderNumber: outboundOrderNumber.value, // 添加转运单号
			type: selectedType.value,
			fromDealerId: user.info?.dealerId,
			fromDealerName: user.info?.dealerName,
			toDealerId: selectedDealerId.value,
			toDealerName: selectedDealerName.value,
			scannedMetadata: validItems, // 只保存有效的项目
			status: 2 // 暂存状态
		};

		if (isEditingDraft.value && currentDraftId.value) {
			// 更新暂存单
			await service.inventory.transfer.update(draftData);
		} else {
			// 创建新的暂存单
			const result = await service.inventory.transfer.add(draftData);
			if (result && result.id) {
				currentDraftId.value = result.id;
				isEditingDraft.value = true; // 标记为编辑模式
			}
		}

		lastAutoSaveTime.value = new Date();
		console.log('自动保存成功，时间：', lastAutoSaveTime.value.toLocaleTimeString());

		// 显示自动保存提示（可选，避免频繁弹窗）
		// ElMessage.success('数据已自动保存');
	} catch (error: any) {
		console.error('自动保存失败:', error);
		// 自动保存失败时不显示错误提示，避免影响用户体验
		// ElMessage.error(`自动保存失败: ${error.message || '请稍后重试'}`);
	} finally {
		isAutoSaving.value = false;
	}
}

// 手动保存（用户主动点击保存）
async function manualSave() {
	if (!selectedDealerId.value || scannedItems.value.length === 0) {
		ElMessage.warning('请先选择目标经销商并添加产品');
		return;
	}

	ElMessage.info('正在保存数据...');
	await performAutoSave();
	ElMessage.success('数据保存成功');
}

// 在页面卸载时停止自动保存
onUnmounted(() => {
	stopAutoSave();
});

// 在页面隐藏时执行一次保存
onBeforeUnmount(() => {
	if (selectedDealerId.value && scannedItems.value.length > 0) {
		performAutoSave();
	}
});

// 监听页面可见性变化，在页面隐藏时保存
onMounted(() => {
	document.addEventListener('visibilitychange', () => {
		if (document.hidden && selectedDealerId.value && scannedItems.value.length > 0) {
			performAutoSave();
		}
	});
});

// 处理码值搜索
function handleCodeSearch() {
	if (!codeSearchQuery.value) {
		filteredCodes.value = allCodes.value;
		activeCodeItems.value = []; // 清空展开状态
		return;
	}

	const query = codeSearchQuery.value.toLowerCase();
	const matchedBoxCodes: string[] = []; // 存储需要展开的箱码

	filteredCodes.value = allCodes.value.filter(item => {
		// 检查箱码本身是否匹配
		const codeMatches = item.code.toLowerCase().includes(query);

		// 检查箱内产品码是否匹配
		const productCodeMatches =
			item.productCodes &&
			item.productCodes.some((code: string) => code.toLowerCase().includes(query));

		// 如果箱内产品码匹配，记录这个箱码需要展开
		if (productCodeMatches && item.type === 'box') {
			matchedBoxCodes.push(item.code);
		}

		return codeMatches || productCodeMatches;
	});

	// 自动展开包含匹配产品码的箱码
	activeCodeItems.value = matchedBoxCodes;
}

// 处理弹窗关闭
function handleDialogClose() {
	// 停止自动保存
	stopAutoSave();

	// 检查是否有数据需要暂存
	const hasData = selectedDealerId.value && scannedItems.value.length > 0;

	if (hasData && !isEditingDraft.value) {
		// 有数据且不是编辑模式，询问是否暂存
		ElMessageBox.confirm('当前有未保存的出库数据，是否要暂存？', '确认关闭', {
			confirmButtonText: '暂存并关闭',
			cancelButtonText: '直接关闭',
			distinguishCancelAndClose: true,
			type: 'warning'
		})
			.then(() => {
				// 用户选择暂存并关闭
				saveDraft(true);
			})
			.catch((action: string) => {
				if (action === 'cancel') {
					// 用户选择直接关闭
					resetForm();
					outboundDialogVisible.value = false;
				}
				// 如果是点击x或按ESC，不做任何操作，保持弹窗打开
			});
	} else {
		// 没有数据或正在编辑暂存单，直接关闭
		resetForm();
		outboundDialogVisible.value = false;
	}
}

// 重置表单数据
function resetForm() {
	scannedItems.value = [];
	scanInput.value = '';
	activeCollapseItems.value = [];
	selectedDealerId.value = undefined;
	lastScannedItem.value = null;
	outboundOrderNumber.value = ''; // 重置转运单号
	scanMode.value = 'normal'; // 重置扫码模式为正常模式

	dealerOptions.value = [];
	selectedType.value = 0;
	isEditingDraft.value = false;
	currentDraftId.value = null;

	// 重置自动保存相关状态
	lastAutoSaveTime.value = null;
	isAutoSaving.value = false;
}

// 暂存功能
async function saveDraft(autoClose = false) {
	if (!selectedDealerId.value || scannedItems.value.length === 0) {
		ElMessage.warning('请先选择目标经销商并添加产品');
		return;
	}

	// 过滤掉加载失败和正在加载的项目
	const validItems = scannedItems.value.filter(
		item => !item.loadError && item.status !== 'loading'
	);

	if (validItems.length === 0) {
		ElMessage.warning('没有有效的商品数据可以暂存');
		return;
	}

	const draftData = {
		id: currentDraftId.value, // 如果是编辑模式，传入ID
		transferOrderNumber: outboundOrderNumber.value, // 添加转运单号
		type: selectedType.value,
		fromDealerId: user.info?.dealerId,
		fromDealerName: user.info?.dealerName,
		toDealerId: selectedDealerId.value,
		toDealerName: selectedDealerName.value,
		scannedMetadata: validItems, // 只保存有效的项目
		status: 2 // 暂存状态
	};
	console.log('draftData', draftData);

	try {
		ElMessage.info('正在保存暂存数据...');

		if (isEditingDraft.value && currentDraftId.value) {
			// 更新暂存单
			await service.inventory.transfer.update(draftData);
			ElMessage.success('暂存数据更新成功');
		} else {
			// 创建新的暂存单 - 使用现有的 outBound API 但设置为暂存状态
			const result = await service.inventory.transfer.add(draftData);
			if (result && result.id) {
				currentDraftId.value = result.id;
			}
			ElMessage.success('数据暂存成功');
		}

		// 刷新列表以显示暂存的数据
		Crud.value?.refresh();

		if (autoClose) {
			// 停止自动保存
			stopAutoSave();
			resetForm();
			outboundDialogVisible.value = false;
		}
	} catch (error: any) {
		console.error('暂存失败:', error);
		ElMessage.error(`暂存失败: ${error.message || '请稍后重试'}`);
	}
}

// 取消暂存转运单
function cancelTransfer(row: any) {
	ElMessageBox.confirm(
		`确定要取消这个暂存的转运单吗？取消后相关产品将回到库存状态。`,
		'确认取消',
		{
			confirmButtonText: '确定取消',
			cancelButtonText: '继续保留',
			type: 'warning'
		}
	)
		.then(async () => {
			try {
				ElMessage.info('正在取消转运单...');
				await service.inventory.transfer.request({
					url: '/cancel',
					method: 'POST',
					data: { id: row.id }
				});
				ElMessage.success('转运单取消成功，相关产品已回到库存状态');
				Crud.value?.refresh();
			} catch (error: any) {
				console.error('取消失败:', error);
				ElMessage.error(`取消失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消操作');
		});
}

// 撤销流转中的转运单
function revokeTransfer(row: any) {
	ElMessageBox.confirm(
		`确定要撤销这个流转中的转运单吗？撤销后相关产品将回到库存状态，此操作不可恢复。`,
		'确认撤销',
		{
			confirmButtonText: '确定撤销',
			cancelButtonText: '继续保留',
			type: 'error'
		}
	)
		.then(async () => {
			try {
				ElMessage.info('正在撤销转运单...');
				await service.inventory.transfer.revokeOutBound({
					transferId: row.id
				});
				ElMessage.success('转运单撤销成功，相关产品已回到库存状态');
				Crud.value?.refresh();
			} catch (error: any) {
				console.error('撤销失败:', error);
				ElMessage.error(`撤销失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消操作');
		});
}

function exportTransferDetailExcel() {
	// 整理导出数据
	const rows: any[] = [];

	// 获取流转单基本信息
	const transferInfo = {
		流转单号: currentTransfer.value?.transferOrderNumber || '',
		原经销商: currentTransfer.value?.fromDealerName || '',
		目标经销商: currentTransfer.value?.toDealerName || ''
	};

	// 导出箱码和单独的产品码
	filteredCodes.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码
			let productCount = 0;
			if (item.status === 1) {
				// 整包
				// 使用箱码的原始数量
				productCount = item.productCodes?.length || 0;
			} else {
				// 拆包
				// 使用实际的产品码数量
				productCount = item.productCodes?.length || 0;
			}

			rows.push({
				...transferInfo,
				类型: '箱码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: item.status === 1 ? '整包' : '拆包',
				产品数量: productCount || '未知'
			});
		} else {
			// 单独的产品码
			rows.push({
				...transferInfo,
				类型: '产品码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: '-',
				产品数量: 1
			});
		}
	});

	if (rows.length === 0) {
		ElMessage.warning('没有可导出的扫码明细');
		return;
	}

	// 生成 worksheet
	const ws = XLSX.utils.json_to_sheet(rows);
	// 生成 workbook
	const wb = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(wb, ws, '扫码明细');

	// 文件名
	const fileName = `流转单扫码明细_${currentTransfer.value?.transferOrderNumber || ''}_${new Date().toLocaleDateString()}.xlsx`;
	XLSX.writeFile(wb, fileName);
	ElMessage.success('扫码明细已导出');
}

function beforeImportExcel(file: File) {
	const reader = new FileReader();
	reader.onload = async function (e) {
		try {
			const data = new Uint8Array(e.target?.result as ArrayBuffer);
			const workbook = XLSX.read(data, { type: 'array' });
			const sheetName = workbook.SheetNames[0];
			const worksheet = workbook.Sheets[sheetName];
			const json = XLSX.utils.sheet_to_json<any>(worksheet);
			if (!json.length) {
				ElMessage.warning('导入的文件没有数据');
				return false;
			}

			// 收集所有码值进行批量校验
			const allCodes: string[] = [];
			json.forEach(row => {
				if (row['码值']) {
					allCodes.push(row['码值']);
				}
			});

			// 调用后端批量校验接口
			ElMessage.info('正在校验码的有效性...');
			const checkResult = await service.itemcode.code.batchCheck({ codes: allCodes });

			if (checkResult.invalidCodes && checkResult.invalidCodes.length > 0) {
				const errorMessages = checkResult.invalidCodes
					.map(item => `${item.code}: ${item.reason}`)
					.join('\n');

				ElMessageBox.alert(
					`以下码校验未通过，请检查后重新导入：\n${errorMessages}`,
					'导入失败',
					{ type: 'error' }
				);
				return false;
			}

			// 定义类型
			interface ValidCodeInfo {
				code: string;
				productName?: string;
				status?: number;
				productId?: number;
				catNumber?: string;
			}

			interface BoxItem {
				code: string;
				type: 'box';
				productName: string;
				status: number | 'loading' | 'error';
				productCodes: string[];
				productId?: number;
				catNumber?: string;
				packlogId?: number;
				isExpanded: boolean;
				errorMessage?: string;
				source?: string; // 添加来源字段
			}

			interface ProductItem {
				code: string;
				type: 'product'; // 现在只有产品码类型
				productName: string;
				productId?: number;
				catNumber?: string;
				source?: string; // 添加来源字段
			}

			// 将校验通过的码按类型分类
			const validCodesMap = new Map<string, ValidCodeInfo>(
				checkResult.validCodes.map(item => [item.code, item])
			);

			// 解析数据
			const boxMap: Record<string, BoxItem> = {};
			const productList: ProductItem[] = [];

			// 处理所有码值
			json.forEach(row => {
				const code = row['码值'];
				const validInfo = validCodesMap.get(code);
				if (!validInfo) return;

				// 处理来源字段
				const source = row['来源'] || '系统';
				const isMiduo = source === '米多' || /^[0-9]{8}$/.test(code);

				// 自动识别米多码或根据来源字段判断
				if (isMiduo) {
					productList.push({
						code,
						type: 'product', // 米多码也是产品码类型
						productName: row['产品名称'] || '未知产品',
						productId: undefined,
						catNumber: undefined,
						source: 'miduo' // 标识来源为米多
					});
				} else if (row['类型'] === '箱码') {
					const initialStatus: number = row['箱状态'] === '整包' ? 1 : 2;
					const source = row['来源'] || '系统';
					const box: BoxItem & { tempStatus?: number } = {
						code: row['码值'],
						type: 'box',
						productName: validInfo.productName || row['产品名称'] || '',
						status: 'loading', // 初始状态为加载中
						productCodes: [], // 先设置为空数组，后面会获取详情
						productId: validInfo.productId,
						catNumber: validInfo.catNumber,
						isExpanded: false,
						tempStatus: initialStatus, // 临时存储初始状态
						errorMessage: '',
						source: source === '米多' ? 'miduo' : 'normal' // 根据来源字段设置
					};
					boxMap[row['码值']] = box;
				} else if (row['类型'] === '产品码') {
					const source = row['来源'] || '系统';
					productList.push({
						code: row['码值'],
						type: 'product',
						productName: validInfo.productName || row['产品名称'] || '',
						productId: validInfo.productId,
						catNumber: validInfo.catNumber,
						source: source === '米多' ? 'miduo' : 'normal' // 根据来源字段设置
					});
				}
			});

			// 获取所有箱码的详情
			const boxCodes = Object.keys(boxMap);
			if (boxCodes.length > 0) {
				try {
					for (const boxCode of boxCodes) {
						const response = await service.itemcode.packlog.getInfoByBoxCode({
							boxCode
						});
						if (response && response.productCodes) {
							const box = boxMap[boxCode] as BoxItem & { tempStatus?: number };
							box.productCodes = response.productCodes;
							box.productName = response.productName || box.productName;
							box.status = box.tempStatus || 1; // 恢复初始状态，默认为1
							box.packlogId = response.id;
							box.productId = response.productId;
							box.source = response.source || 'normal'; // 设置来源
							delete box.tempStatus; // 删除临时属性
						} else {
							boxMap[boxCode].status = 'error';
							boxMap[boxCode].errorMessage = '获取箱码详情失败';
						}
					}
				} catch (error) {
					console.error('获取箱码详情失败:', error);
					ElMessage.warning('部分箱码详情获取失败，请检查数据');
				}
			}

			// 合成扫码列表
			const importedItems = [...Object.values(boxMap), ...productList];

			if (!importedItems.length) {
				ElMessage.warning('没有可导入的商品数据');
				return false;
			}

			// 更新扫码列表
			scannedItems.value = importedItems;
			ElMessage.success(`成功导入 ${importedItems.length} 个码`);

			// 更新最近扫码信息
			// lastScannedItem.value = {
			// 	code: importedItems[0].code,
			// 	type: importedItems[0].type,
			// 	productName: importedItems[0].productName,
			// 	action: 'scan',
			// 	timestamp: Date.now()
			// };

			// 触发保存
			performAutoSave();
		} catch (error) {
			console.error('导入Excel失败:', error);
			ElMessage.error('导入失败，请检查文件格式是否正确');
		}
	};

	reader.readAsArrayBuffer(file);
	return false;
}
</script>

<style scoped>
/* 弹窗整体样式 */
.transfer-dialog {
	--el-dialog-padding-primary: 24px;
}

/* 基础信息卡片 */
.info-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	overflow: hidden;
	box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
	margin-bottom: 20px;
}

.card-header {
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 600;
	transition: background-color 0.3s ease;
}

/* 正常出库模式 - 蓝色 */
.card-header.normal-mode {
	background-color: #22c55e;
}

/* 退货模式 - 红色*/
.card-header.return-mode {
	background-color: #f56c6c;
}

/* 调拨模式 - 绿色 */
.card-header.transfer-mode {
	background-color: #3b82f6;
}

.header-icon {
	margin-right: 8px;
	font-size: 18px;
}

.header-title {
	font-size: 16px;
	font-weight: 600;
	flex: 1;
}

.mode-tag {
	margin-left: 12px;
	font-weight: 500;
}

.info-form {
	padding: 20px;
}

/* 只读输入框样式 */
.readonly-input {
	background-color: #f8fafc;
}

.readonly-input :deep(.el-input__inner) {
	background-color: #f8fafc;
	color: #374151;
	font-weight: 500;
}

/* 扫码模式切换样式 */
.mode-switch {
	background: #f8fafc;
	padding: 12px 16px;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
}

/* 扫码统计信息样式 */
.scan-statistics {
	background: linear-gradient(135deg, #e0f2fe 0%, #f0f9ff 100%);
	border: 1px solid #0ea5e9;
	border-radius: 8px;
	padding: 12px 16px;
}

/* 最近扫码信息样式 */
.recent-scan-info {
	border-radius: 8px;
	padding: 12px 16px;
	transition: all 0.3s ease;
}

/* 扫码列表样式 */
.scanned-list-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 12px;
	padding: 0 4px;
}

.scanned-list {
	border: 1px solid #e5e7eb;
	border-radius: 8px;
	background: #fafafa;
	height: 38vh;
	overflow-y: auto;
}

.scanned-item {
	margin: 8px;
	background: white;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
}

.scanned-item:hover {
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	border-color: #d1d5db;
}

/* 箱码项样式 */
.box-header {
	background: #f8fafc;
	padding: 12px 16px;
	border-radius: 8px 8px 0 0;
	border-bottom: 1px solid #e5e7eb;
	cursor: pointer;
	transition: background-color 0.2s ease;
}

.box-header:hover {
	background: #f1f5f9;
}

.box-products {
	padding: 8px 12px;
	background: #fafbfc;
}

.box-products-header {
	padding: 8px 0;
	border-bottom: 1px solid #e5e7eb;
	margin-bottom: 8px;
	font-size: 12px;
	color: #6b7280;
	font-weight: 500;
}

/* 产品项样式 */
.product-item {
	padding: 12px 16px;
	display: flex;
	justify-content: space-between;
	align-items: center;
}

/* 统计面板样式 */
.stats-panel {
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	background: #fafafa;
	height: calc(45vh + 85px);
	display: flex;
	flex-direction: column;
	overflow: hidden;
}

.stats-header {
	background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
	padding: 16px;
	border-radius: 12px 12px 0 0;
	border-bottom: 1px solid #e5e7eb;
	flex-shrink: 0;
}

.stats-content {
	padding: 16px;
	flex-shrink: 0;
}

.stats-details {
	padding: 16px;
	flex: 1;
	overflow-y: auto;
}

/* 表格样式优化 */
.stats-details :deep(.el-table) {
	border-radius: 6px;
	overflow: hidden;
}

.stats-details :deep(.el-table th) {
	background-color: #f8fafc;
	color: #374151;
	font-weight: 600;
	font-size: 12px;
}

.stats-details :deep(.el-table td) {
	font-size: 12px;
}

/* 按钮样式优化 */
.el-button {
	border-radius: 6px;
	font-weight: 500;
}

/* 标签样式优化 */
.el-tag {
	border-radius: 4px;
	font-weight: 500;
}

/* 输入框样式优化 */
.el-input {
	border-radius: 6px;
}

.el-select {
	border-radius: 6px;
}

/* 分割线样式 */
.el-divider {
	margin: 20px 0;
	border-color: #e5e7eb;
}

/* 空状态样式 */
.el-empty {
	padding: 40px 20px;
}

/* 滚动条样式 */
.scanned-list::-webkit-scrollbar,
.stats-details::-webkit-scrollbar {
	width: 6px;
}

.scanned-list::-webkit-scrollbar-track,
.stats-details::-webkit-scrollbar-track {
	background: #f1f1f1;
	border-radius: 3px;
}

.scanned-list::-webkit-scrollbar-thumb,
.stats-details::-webkit-scrollbar-thumb {
	background: #c1c1c1;
	border-radius: 3px;
}

.scanned-list::-webkit-scrollbar-thumb:hover,
.stats-details::-webkit-scrollbar-thumb:hover {
	background: #a8a8a8;
}

/* 响应式优化 */
@media (max-width: 1200px) {
	.info-form .el-row .el-col {
		margin-bottom: 16px;
	}

	.stats-panel {
		height: auto;
		min-height: 400px;
	}
}

/* ===== 货物明细面板样式 ===== */
.detail-drawer-content {
	padding: 20px;
	background: #f8fafc;
	min-height: 100%;
}

/* 信息卡片通用样式 */
.detail-drawer-content .info-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	overflow: hidden;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
	margin-bottom: 20px;
	transition: all 0.3s ease;
}

.detail-drawer-content .info-card:hover {
	box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
	transform: translateY(-1px);
}

/* 卡片头部样式 */
.detail-drawer-content .card-header {
	background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 600;
	border-bottom: none;
}

.detail-drawer-content .header-icon {
	margin-right: 10px;
	font-size: 18px;
	opacity: 0.9;
}

.detail-drawer-content .header-title {
	font-size: 16px;
	font-weight: 600;
	flex: 1;
}

.detail-drawer-content .count-tag {
	margin-left: 12px;
	background: rgba(255, 255, 255, 0.2);
	border: 1px solid rgba(255, 255, 255, 0.3);
	color: white;
	font-weight: 500;
}

/* 卡片内容样式 */
.detail-drawer-content .card-content {
	padding: 20px;
}

/* 描述列表样式 */
.detail-drawer-content :deep(.el-descriptions__label) {
	font-weight: 600;
	color: #374151;
	font-size: 14px;
}

.detail-drawer-content .desc-value {
	color: #1f2937;
	font-size: 14px;
	font-weight: 500;
}

/* 表格容器样式 */
.table-container {
	border-radius: 8px;
	overflow: hidden;
	border: 1px solid #e5e7eb;
}

/* 表格内容样式 */
.detail-drawer-content .product-id {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 13px;
	color: #6366f1;
	font-weight: 600;
	background: #f0f9ff;
	padding: 2px 6px;
	border-radius: 4px;
}

.detail-drawer-content .product-name {
	color: #374151;
	font-size: 14px;
	font-weight: 500;
}

.detail-drawer-content .count-tag {
	font-weight: 600;
	border: none;
	font-size: 12px;
}

/* 搜索容器样式 */
.search-container {
	margin-bottom: 16px;
}

.search-container :deep(.el-input) {
	border-radius: 8px;
}

.search-container :deep(.el-input__wrapper) {
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
}

.search-container :deep(.el-input__wrapper:hover) {
	border-color: #d1d5db;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

/* 码值列表容器样式 */
.code-list-container {
	height: calc(100vh - 320px);
	overflow-y: auto;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	background: #fafbfc;
}

/* 折叠面板样式 */
.code-collapse {
	border: none;
	background: transparent;
}

.code-collapse :deep(.el-collapse-item) {
	margin: 8px;
	border-radius: 8px;
	overflow: hidden;
	background: white;
	border: 1px solid #e5e7eb;
}

.code-collapse :deep(.el-collapse-item__header) {
	background: #f8fafc;
	border: none;
	padding: 12px 16px;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.2s ease;
}

.code-collapse :deep(.el-collapse-item__header:hover) {
	background: #f1f5f9;
}

.code-collapse :deep(.el-collapse-item__content) {
	padding: 16px;
	border: none;
	background: white;
}

/* 折叠标题样式 */
.collapse-title {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
}

.status-tag {
	flex-shrink: 0;
	font-weight: 600;
}

.code-text {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 13px;
	color: #1f2937;
	font-weight: 600;
	background: #f0f9ff;
	padding: 2px 6px;
	border-radius: 4px;
	flex-shrink: 0;
}

.product-name-text {
	color: #6b7280;
	font-size: 13px;
	flex: 1;
	margin-left: 4px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* 折叠内容样式 */
.collapse-content {
	padding: 0;
}

.product-info {
	margin-bottom: 16px;
}

.product-codes {
	background: #f8fafc;
	padding: 12px;
	border-radius: 6px;
	border: 1px solid #e5e7eb;
}

.codes-title {
	margin: 0 0 12px 0;
	font-size: 14px;
	font-weight: 600;
	color: #374151;
}

.codes-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
	gap: 8px;
}

.code-item {
	background: white;
	padding: 8px 12px;
	border-radius: 6px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
}

.code-item:hover {
	border-color: #d1d5db;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.normal-code {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	color: #374151;
	font-weight: 500;
}

.highlighted-code {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	color: #dc2626;
	font-weight: 600;
	background: #fef3c7;
	padding: 2px 4px;
	border-radius: 3px;
}

/* 单独产品码样式 */
.single-codes {
	margin-top: 12px;
}

.single-code-item {
	background: white;
	margin: 8px;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
	overflow: hidden;
}

.single-code-item:hover {
	border-color: #d1d5db;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.single-code-header {
	background: #f8fafc;
	padding: 12px 16px;
	border: none;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.2s ease;
}

.single-code-header:hover {
	background: #f1f5f9;
}

/* 自定义滚动条 */
.code-list-container::-webkit-scrollbar {
	width: 6px;
}

.code-list-container::-webkit-scrollbar-track {
	background: #f1f5f9;
	border-radius: 3px;
}

.code-list-container::-webkit-scrollbar-thumb {
	background: #cbd5e1;
	border-radius: 3px;
	transition: background 0.2s ease;
}

.code-list-container::-webkit-scrollbar-thumb:hover {
	background: #94a3b8;
}

/* 自动保存指示器样式 */
.auto-save-indicator {
	display: flex;
	align-items: center;
	background: rgba(255, 255, 255, 0.1);
	padding: 4px 8px;
	border-radius: 4px;
	border: 1px solid rgba(255, 255, 255, 0.2);
	transition: all 0.3s ease;
}

.auto-save-indicator:hover {
	background: rgba(255, 255, 255, 0.15);
}

/* 旋转动画 */
.is-spinning {
	animation: spin 1s linear infinite;
}

@keyframes spin {
	from {
		transform: rotate(0deg);
	}

	to {
		transform: rotate(360deg);
	}
}

/* 响应式设计 */
@media (max-width: 1400px) {
	.detail-drawer-content {
		padding: 16px;
	}

	.detail-drawer-content .card-content {
		padding: 16px;
	}

	.codes-grid {
		grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
	}
}
</style>
