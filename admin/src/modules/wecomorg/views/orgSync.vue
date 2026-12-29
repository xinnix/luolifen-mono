<template>
	<div class="wecom-org-sync-page">
		<div class="page-head">
			<div>
				<div class="page-title">企微通讯录同步</div>
				<div class="page-sub">
					以 mono 组织架构与人员为唯一真理源，手动预览差异并同步到企业微信通讯录（部门树 +
					成员归并）。
				</div>
			</div>
		</div>

		<el-alert
			type="info"
			:closable="false"
			show-icon
			class="tip-alert"
			title="执行机出口 IP 需加入企微『通讯录同步』企业可信 IP"
		>
			<template #default>
				<div class="tip-text">
					本功能调用企微「通讯录同步」接口，请在
					<b>企微管理后台 → 安全与管理 → 管理工具 → 通讯录同步</b>
					获取「通讯录同步 Secret」（不是自建应用 Secret），并在同页把本服务执行机出口 IP
					加入
					<b>企业可信 IP</b>，否则会报 errcode 48009 / 60020
					等 IP 未授权错误（在通讯录同步页把执行机出口 IP 加入企业可信 IP 即可）。
					<br />
					该 Secret 仅用于写入（建/改/删部门与成员、清理）；读取现有通讯录使用系统「集团自建应用」凭据（见下方「读取凭据」），请确保自建应用可见范围覆盖集团根部门。
				</div>
			</template>
		</el-alert>

		<!-- ========== 连接配置 ========== -->
		<el-card shadow="never" class="section-card" v-loading="configLoading">
			<template #header>
				<div class="card-head">
					<span class="card-title">连接配置</span>
					<el-tag v-if="config.secretConfigured" type="success" size="small">
						写凭据 Secret 已配置（{{ config.secretMasked }}）
					</el-tag>
					<el-tag v-else type="warning" size="small">写凭据 Secret 未配置</el-tag>
					<el-tag v-if="config.systemConfigured" type="success" size="small">
						读凭据已配置（{{ config.corpIdMasked }}）
					</el-tag>
					<el-tag v-else type="warning" size="small">读凭据未配置</el-tag>
				</div>
			</template>

			<el-alert
				v-if="configError"
				type="error"
				show-icon
				:closable="false"
				class="inline-alert"
				:title="`读取配置失败：${configError}`"
			>
				<el-button size="small" :loading="configLoading" @click="loadConfig"
					>重试</el-button
				>
			</el-alert>

			<el-alert
				v-if="!configLoading && !config.systemConfigured"
				type="warning"
				show-icon
				:closable="false"
				class="inline-alert"
				title="读取凭据（集团自建应用）未配置：请设置 WX_WORK_CORP_ID / WX_WORK_SECRET 或在全局配置中填写企业微信凭据（用于读取现有通讯录，需可见范围覆盖根部门）"
			/>

			<el-form :model="configForm" label-width="130px" class="config-form">
				<el-form-item label="写入凭据（通讯录同步）">
					<div class="form-tip read-cred-tip">
						管理端保存的 corpid + 「通讯录同步 Secret」<b>仅用于写入</b>
						（创建/更新/删除部门与成员及清理）。企微自 2022-08-22
						起对未调用过通讯录同步的新 IP 停用了该 Secret
						的查询接口，读取现有通讯录不走它。
					</div>
				</el-form-item>
				<el-form-item label="企业 ID（corpid）" required>
					<el-input
						v-model="configForm.corpId"
						placeholder="企业微信 → 我的企业 → 企业ID，例如 ww1234567890abcdef"
						clearable
						maxlength="64"
					/>
				</el-form-item>
				<el-form-item label="通讯录同步 Secret" :required="!config.secretConfigured">
					<el-input
						v-model="configForm.secret"
						type="password"
						show-password
						autocomplete="new-password"
						maxlength="255"
						:placeholder="
							config.secretConfigured
								? `已配置（${config.secretMasked}），留空表示不修改`
								: '请填写企微管理后台「通讯录同步」页的 Secret'
						"
					/>
					<div class="form-tip">
						已保存的 Secret 不会回显明文；填写新值保存后会覆盖原 Secret。
					</div>
				</el-form-item>
				<el-form-item label="根部门 ID">
					<el-input-number
						v-model="configForm.rootParentId"
						:min="1"
						:step="1"
						step-strictly
						controls-position="right"
					/>
					<span class="form-tip inline">罗丽芬集团挂载的企业根部门 id，默认 1</span>
				</el-form-item>
				<el-form-item label="读取凭据（自建应用）">
					<div class="read-cred-box">
						<el-tag :type="config.systemConfigured ? 'success' : 'warning'" size="small">
							{{
								config.systemConfigured
									? `已配置（corpid ${config.corpIdMasked}）`
									: '未配置'
							}}
						</el-tag>
						<div class="form-tip read-cred-tip">
							只读展示，不可在本页修改：读取凭据取自集团自建应用（系统配置
							<code>WX_WORK_CORP_ID</code> / <code>WX_WORK_SECRET</code>，缺省读取全局配置中的企业微信凭据）。预览差异、部门按名复用、成员差异对比与清理前后读取均使用该凭据，请确保自建应用<b>可见范围覆盖集团根部门</b>并具有通讯录读取权限。
						</div>
					</div>
				</el-form-item>
				<el-form-item>
					<el-button type="primary" :loading="configSaving" @click="saveConfig">
						保存配置
					</el-button>
					<el-button :loading="testing" :disabled="configSaving" @click="testConnection">
						测试连接
					</el-button>
					<transition name="el-fade-in">
						<span v-if="testResult" class="test-result-wrap">
							<el-tag :type="testResult.ok ? 'success' : 'danger'" size="large">
								{{ testResultText }}
							</el-tag>
							<div
								v-if="testResult.writeMessage || testResult.readMessage"
								class="test-detail"
							>
								<div v-if="testResult.writeMessage">
									<el-tag
										:type="testResult.writeOk === false ? 'danger' : 'success'"
										size="small"
									>
										写入凭据（通讯录同步）
									</el-tag>
									<span :class="{ 'test-detail-fail': testResult.writeOk === false }">
										{{ testResult.writeMessage }}
									</span>
								</div>
								<div v-if="testResult.readMessage">
									<el-tag
										:type="testResult.readOk === false ? 'danger' : 'success'"
										size="small"
									>
										读取凭据（自建应用）
									</el-tag>
									<span :class="{ 'test-detail-fail': testResult.readOk === false }">
										{{ testResult.readMessage }}
									</span>
								</div>
							</div>
						</span>
					</transition>
				</el-form-item>
			</el-form>
		</el-card>

		<!-- ========== 组织概览 ========== -->
		<el-card shadow="never" class="section-card">
			<template #header>
				<div class="card-head">
					<span class="card-title">组织概览</span>
					<span class="card-sub">真理源 mono 数据库实时统计（不调用企微）</span>
					<div class="flex-spacer" />
					<el-button size="small" :loading="overviewLoading" @click="loadOverview">
						刷新
					</el-button>
				</div>
			</template>

			<el-alert
				v-if="overviewError"
				type="error"
				show-icon
				:closable="false"
				class="inline-alert"
				:title="`加载组织概览失败：${overviewError}`"
			>
				<el-button size="small" :loading="overviewLoading" @click="loadOverview"
					>重试</el-button
				>
			</el-alert>

			<div v-else v-loading="overviewLoading" class="overview-body">
				<div class="stat-grid">
					<div class="stat-card">
						<div class="stat-num">{{ overview?.departments?.total ?? '-' }}</div>
						<div class="stat-label">部门总数</div>
						<div class="stat-extra">
							总部 {{ overview?.departments?.headquarter ?? 0 }} · 经销商
							{{ overview?.departments?.dealer ?? 0 }} · 门店
							{{ overview?.departments?.store ?? 0 }}
						</div>
					</div>
					<div class="stat-card">
						<div class="stat-num">{{ overview?.members?.total ?? '-' }}</div>
						<div class="stat-label">成员数（归并后）</div>
						<div class="stat-extra">后台 / 美容师 / 美导按手机号合并一人一行</div>
					</div>
					<div class="stat-card">
						<div class="stat-num">{{ overview?.issues?.total ?? '-' }}</div>
						<div class="stat-label">问题清单总数</div>
						<div class="stat-extra">未入表/需人工确认项，不推送到企微</div>
					</div>
				</div>

				<div class="issue-summary">
					<div class="issue-title">问题清单分类</div>
					<div v-if="issueCategoryItems.length" class="issue-tags">
						<el-tag
							v-for="item in issueCategoryItems"
							:key="item.key"
							:type="item.count > 0 ? 'warning' : 'info'"
							size="small"
							class="issue-tag"
						>
							{{ item.label }}：{{ item.count }}
						</el-tag>
					</div>
					<div v-else class="text-muted">暂无问题清单</div>
				</div>
				<div v-if="overview?.generatedAt" class="overview-time">
					统计时间：{{ overview.generatedAt }}
				</div>
			</div>
		</el-card>

		<!-- ========== 企微组织 ========== -->
		<el-card shadow="never" class="section-card">
			<template #header>
				<div class="card-head">
					<span class="card-title">企微组织</span>
					<span class="card-sub"
						>查看企微组织结构，支持新增部门与批量删除部门（读取用自建应用凭据，写入用通讯录同步 Secret）</span
					>
					<div class="flex-spacer" />
					<el-button size="small" :loading="wecomTreeLoading" @click="loadWecomTree">
						刷新
					</el-button>
				</div>
			</template>

			<el-alert
				type="info"
				show-icon
				:closable="false"
				class="inline-alert"
				:title="wecomTree?.notice || '仅显示自建应用可见范围内部门，需覆盖根部门才能看全'"
			/>

			<el-alert
				v-if="wecomTreeError"
				type="error"
				show-icon
				:closable="false"
				class="inline-alert"
				:title="`读取企微组织树失败：${wecomTreeError}`"
			>
				<el-button size="small" :loading="wecomTreeLoading" @click="loadWecomTree">
					重试
				</el-button>
			</el-alert>

			<div class="org-toolbar">
				<el-input
					v-model="wecomTreeKeyword"
					placeholder="搜索部门名称或 ID"
					clearable
					size="small"
					style="width: 220px"
				/>
				<el-button
					type="primary"
					plain
					size="small"
					:icon="Plus"
					:disabled="!wecomTree || wecomTreeLoading"
					@click="openCreateDeptDialog(selectedDeptId || config.rootParentId)"
				>
					新增子部门
				</el-button>
				<el-button
					type="danger"
					plain
					size="small"
					:icon="Delete"
					:loading="deletingDepts"
					:disabled="!checkedDeptIds.length || wecomTreeLoading || deletingDepts"
					@click="confirmBatchDeleteDepts"
				>
					批量删除已选（{{ checkedDeptIds.length }}）
				</el-button>
				<span class="action-tip">
					受保护节点（根部门 / 配置根部门 ID {{ config.rootParentId }} / 有子部门 /
					有成员）不会被删除
				</span>
			</div>

			<div v-loading="wecomTreeLoading" class="org-tree-wrap">
				<el-tree
					ref="wecomTreeRef"
					:data="wecomTreeNodes"
					node-key="id"
					:props="{ label: 'name', children: 'children' }"
					show-checkbox
					check-strictly
					default-expand-all
					highlight-current
					:expand-on-click-node="false"
					:filter-node-method="filterWecomTreeNode"
					@node-click="handleDeptNodeClick"
					@check="handleDeptCheck"
				>
					<template #default="{ data }">
						<span class="org-tree-node">
							<span class="org-node-name">{{ data.name }}</span>
							<span class="org-node-id">ID:{{ data.id }}</span>
							<span class="org-node-id">上级:{{ data.parentid }}</span>
							<el-tag v-if="data.memberCount" size="small" type="info" effect="plain">
								成员 {{ data.memberCount }}
							</el-tag>
							<el-tag
								v-if="config.rootParentId === data.id"
								size="small"
								type="success"
								effect="plain"
							>
								配置根部门
							</el-tag>
							<el-tag
								v-if="isProtectedDept(data.id)"
								size="small"
								type="warning"
								effect="plain"
							>
								受保护
							</el-tag>
						</span>
					</template>
				</el-tree>
				<el-empty
					v-if="!wecomTreeLoading && !wecomTreeNodes.length"
					description="暂无可见部门"
					:image-size="60"
				/>
			</div>
			<div v-if="selectedDept" class="org-selected-tip">
				当前选中：<b>{{ selectedDept.name }}</b>（ID: {{ selectedDept.id }}，上级 ID:
				{{ selectedDept.parentid }}）
				<el-button
					size="small"
					link
					type="primary"
					@click="openCreateDeptDialog(selectedDept.id)"
				>
					在此节点下新增子部门
				</el-button>
			</div>

			<div v-if="deptDeleteResult" class="preview-panel">
				<div class="preview-head">
					<span class="card-title">批量删除结果</span>
					<span class="card-sub">
						共 {{ deptDeleteResult.summary?.total ?? 0 }} 个 · 成功
						{{ deptDeleteResult.summary?.deleted ?? 0 }} · 失败/跳过
						{{ deptDeleteResult.summary?.failed ?? 0 }}
					</span>
					<div class="flex-spacer" />
					<el-button size="small" text @click="deptDeleteResult = null">收起</el-button>
				</div>
				<el-table
					:data="deptDeleteResult.results || []"
					size="small"
					border
					max-height="260"
				>
					<el-table-column prop="id" label="部门 ID" width="100" />
					<el-table-column prop="name" label="部门名称" min-width="160" />
					<el-table-column label="结果" width="90" align="center">
						<template #default="{ row }">
							<el-tag :type="row.ok ? 'success' : 'danger'" size="small">
								{{ row.ok ? '已删除' : '失败' }}
							</el-tag>
						</template>
					</el-table-column>
					<el-table-column prop="errcode" label="errcode" width="120" />
					<el-table-column prop="errmsg" label="原因" min-width="240" />
				</el-table>
			</div>
		</el-card>

		<!-- ========== 新增部门弹窗 ========== -->
		<el-dialog
			v-model="createDeptVisible"
			title="新增企微部门"
			width="520px"
			append-to-body
		>
			<el-form label-width="96px">
				<el-form-item label="上级部门" required>
					<el-tree-select
						v-model="createDeptForm.parentid"
						:data="orgTreeOptions"
						node-key="id"
						:props="{ label: 'label', children: 'children' }"
						check-strictly
						default-expand-all
						filterable
						placeholder="选择上级部门"
						style="width: 100%"
					/>
				</el-form-item>
				<el-form-item label="部门名称" required>
					<el-input
						v-model="createDeptForm.name"
						maxlength="32"
						show-word-limit
						placeholder="1-32 个字符，不能包含斜杠、冒号、星号、问号、尖括号与中文逗号"
					/>
				</el-form-item>
				<el-form-item label="排序号">
					<el-input-number
						v-model="createDeptForm.order"
						:min="0"
						:step="1"
						step-strictly
						controls-position="right"
					/>
					<span class="form-tip inline">可选，数字越小越靠前</span>
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="createDeptVisible = false">取消</el-button>
				<el-button
					type="primary"
					:loading="creatingDept"
					:disabled="creatingDept"
					@click="submitCreateDept"
				>
					确认新增
				</el-button>
			</template>
		</el-dialog>

		<!-- ========== 同步操作 ========== -->
		<el-card shadow="never" class="section-card">
			<template #header>
				<div class="card-head">
					<span class="card-title">同步操作</span>
					<span class="card-sub"
						>手动「预览差异 → 同步到企微」，同一时间仅允许一个任务运行</span
					>
				</div>
			</template>

			<div class="sync-params">
				<el-form :inline="true" class="param-form">
					<el-form-item label="品牌">
						<el-select
							v-model="syncParams.brandId"
							clearable
							filterable
							placeholder="全部品牌"
							style="width: 200px"
							@change="handleSyncParamChange"
						>
							<el-option label="全部品牌" value="" />
							<el-option
								v-for="b in brandList"
								:key="b.id"
								:label="b.name"
								:value="Number(b.id)"
							/>
						</el-select>
					</el-form-item>
					<el-form-item label="挂载企微节点">
						<el-tree-select
							v-model="syncParams.mountParentId"
							:data="orgTreeOptions"
							node-key="id"
							:props="{ label: 'label', children: 'children' }"
							check-strictly
							default-expand-all
							filterable
							clearable
							placeholder="默认使用配置根部门"
							style="width: 340px"
							@change="handleMountParentChange"
						/>
					</el-form-item>
				</el-form>
				<div class="sync-scope-tip">
					当前同步范围：品牌
					<el-tag size="small">{{ syncBrandText }}</el-tag>
					，将挂载到
					<el-tag size="small" type="success">{{ mountParentText }}</el-tag>
					<span v-if="syncStale" class="stale-hint">
						参数已变更，请重新预览差异后再同步
					</span>
				</div>
				<el-alert
					v-if="mountParentMissing"
					type="warning"
					show-icon
					:closable="false"
					class="inline-alert"
					:title="`配置的根部门 ID=${config.rootParentId} 不在当前企微组织树可见范围内，请确认自建应用可见范围覆盖根部门，或手动选择挂载节点`"
				/>
			</div>
			<div class="action-row">
				<el-button
					type="primary"
					plain
					:icon="View"
					:loading="previewLoading"
					:disabled="polling || previewLoading"
					@click="runPreview"
				>
					预览差异
				</el-button>
				<el-button
					type="primary"
					:icon="Upload"
					:loading="startingSync"
					:disabled="polling || previewLoading || startingSync || !canSync"
					@click="confirmSync"
				>
					同步到企微
				</el-button>
				<span class="action-tip"
					>{{ canSync ? '预览为只读操作；同步会真实创建/更新企微部门与成员，约需数分钟。' : '请先按当前品牌与挂载节点「预览差异」，确认无误后再同步。' }}</span
				>
			</div>

			<div class="backfill-row">
				<div class="backfill-title">
					回写企微 userid 到 mono
					<span class="card-sub">
						需先完成企微同步；回写后员工企微登录直接识别身份（qywxLogin
						第一步/第二步命中）
					</span>
				</div>
				<div class="action-row">
					<el-button
						type="primary"
						plain
						:icon="View"
						:loading="backfillPreviewLoading"
						:disabled="polling || backfillPreviewLoading"
						@click="runBackfillPreview"
					>
						预览回写
					</el-button>
					<el-button
						type="success"
						plain
						:icon="Upload"
						:loading="backfillRunning"
						:disabled="polling || backfillRunning"
						@click="confirmBackfill"
					>
						确认回写
					</el-button>
					<span class="action-tip">
						只写 base_sys_user / staff_staff 的
						qywxUserId，并为无员工端行的成员补占位行；不覆盖已有冲突值、不改其它字段。
					</span>
				</div>
			</div>

			<el-alert
				v-if="previewError"
				type="error"
				show-icon
				:closable="false"
				class="inline-alert"
				:title="`预览差异失败：${previewError}`"
			>
				<el-button size="small" :loading="previewLoading" @click="runPreview"
					>重试</el-button
				>
			</el-alert>

			<!-- 当前任务进度 / 最近一次结果 -->
			<div v-if="activeLog" class="task-panel" :class="`task-${activeLog.status}`">
				<div class="task-head">
					<span class="card-title">
						{{ activeLog.type === 'CLEANUP' ? '清理任务' : '同步任务' }} #{{
							activeLog.id
						}}
					</span>
					<el-tag :type="statusTagType(activeLog.status)" size="small">
						{{ statusLabel(activeLog.status) }}
					</el-tag>
					<span class="card-sub">
						操作人：{{ activeLog.operatorName || '-' }} · 开始：{{
							activeLog.startedAt || '-'
						}}
						<template v-if="activeLog.finishedAt">
							· 结束：{{ activeLog.finishedAt }}</template
						>
					</span>
					<div class="flex-spacer" />
					<span v-if="polling" class="polling-hint">每 2 秒刷新进度…</span>
				</div>

				<div v-if="activeLog.status === 'RUNNING'" class="progress-box">
					<div class="progress-text">
						{{ activeLog.summary?.progress?.message || '任务执行中' }}
						<template v-if="activeLog.summary?.progress?.total">
							（{{ activeLog.summary?.progress?.current ?? 0 }} /
							{{ activeLog.summary?.progress?.total }}）
						</template>
					</div>
					<el-progress
						:percentage="progressPercent(activeLog)"
						:indeterminate="!activeLog.summary?.progress?.total"
						:duration="2"
						:stroke-width="10"
					/>
				</div>

				<template v-if="activeLog.status !== 'RUNNING'">
					<div v-if="activeLog.type === 'SYNC'" class="result-stats">
						<div v-if="activeLog.summary?.mountParentId" class="result-line">
							<span class="result-label">同步参数：</span>
							品牌 {{ activeLog.summary.brandId ?? '全部品牌' }} · 挂载节点 ID
							{{ activeLog.summary.mountParentId }}（配置根部门 ID
							{{ activeLog.summary.rootParentId ?? config.rootParentId }}）
						</div>
						<div class="result-line">
							<span class="result-label">部门：</span>
							新建 {{ activeLog.summary?.deptStats?.created ?? 0 }} · 复用
							{{ activeLog.summary?.deptStats?.reused ?? 0 }} · 失败
							{{ activeLog.summary?.deptStats?.failed ?? 0 }}
						</div>
						<div class="result-line">
							<span class="result-label">成员：</span>
							新建 {{ activeLog.summary?.memberStats?.created ?? 0 }} · 更新
							{{ activeLog.summary?.memberStats?.updated ?? 0 }} · 跳过
							{{ activeLog.summary?.memberStats?.skipped ?? 0 }}（无变化
							{{ activeLog.summary?.memberStats?.unchanged ?? 0 }} / 冲突
							{{ activeLog.summary?.memberStats?.conflicts ?? 0 }} / 失败
							{{ activeLog.summary?.memberStats?.failed ?? 0 }}）
						</div>
						<div v-if="activeLog.summary?.conflicts?.length" class="result-conflicts">
							<div class="result-label">手机号冲突（已跳过）：</div>
							<el-table
								:data="activeLog.summary.conflicts"
								size="small"
								border
								max-height="220"
							>
								<el-table-column prop="userid" label="模型 userid" width="120" />
								<el-table-column prop="name" label="姓名" width="120" />
								<el-table-column prop="mobile" label="手机号" width="140" />
								<el-table-column
									prop="existing"
									label="企微已有 userid"
									min-width="160"
								/>
							</el-table>
						</div>
					</div>
					<div v-else class="result-stats">
						<div class="result-line">
							<span class="result-label">清理结果：</span>
							删除成员 {{ activeLog.summary?.stats?.deletedUsers ?? 0 }} · 删除部门
							{{ activeLog.summary?.stats?.deletedDepts ?? 0 }} · 跳过部门
							{{ activeLog.summary?.stats?.skippedDepts ?? 0 }} · 失败
							{{ activeLog.summary?.stats?.failed ?? 0 }}
						</div>
						<div class="result-line">
							<span class="result-label">候选范围：</span>
							候选成员 {{ activeLog.summary?.stats?.candidateUsers ?? 0 }}（受保护
							{{ activeLog.summary?.stats?.protectedUsers ?? 0 }}）· 候选部门
							{{ activeLog.summary?.stats?.candidateDepts ?? 0 }}（受保护
							{{ activeLog.summary?.stats?.protectedDepts ?? 0 }}）
						</div>
						<div v-if="activeLog.summary?.skipped?.length" class="result-conflicts">
							<div class="result-label">跳过的部门（存在子部门或残留成员）：</div>
							<div class="skip-list">
								<div v-for="(s, idx) in activeLog.summary.skipped" :key="idx">
									{{ s.target }}：{{ s.reason }}
								</div>
							</div>
						</div>
					</div>

					<div v-if="activeLog.errors?.length" class="error-box">
						<div class="result-label">失败明细（{{ activeLog.errors.length }}）</div>
						<el-table :data="activeLog.errors" size="small" border max-height="260">
							<el-table-column prop="scope" label="范围" width="190" />
							<el-table-column prop="target" label="对象" min-width="180" />
							<el-table-column prop="errcode" label="errcode" width="120" />
							<el-table-column prop="errmsg" label="errmsg" min-width="220" />
						</el-table>
					</div>
					<div v-else class="result-ok">本次任务无失败明细。</div>
				</template>
			</div>

			<!-- 回写预览/结果 -->
			<div v-if="backfillResult" class="preview-panel backfill-panel">
				<div class="preview-head">
					<span class="card-title">
						{{ backfillResult.applied ? '回写执行结果' : '回写预览结果' }}
					</span>
					<span class="card-sub">
						生成时间：{{ backfillResult.generatedAt }} · 成员
						{{ backfillResult.model?.members ?? 0 }} 人
						<template v-if="backfillResult.applied && backfillResult.logId">
							· 记录 #{{ backfillResult.logId }}
						</template>
					</span>
					<div class="flex-spacer" />
					<el-button size="small" text @click="backfillResult = null">收起</el-button>
				</div>

				<div class="preview-stats">
					<div class="preview-stat">
						<div class="preview-num">{{ backfillResult.stats?.adminUpdate ?? 0 }}</div>
						<div class="preview-label">管理员更新</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">
							{{ backfillResult.stats?.adminUnchanged ?? 0 }}
						</div>
						<div class="preview-label">管理员未变</div>
					</div>
					<div class="preview-stat is-danger">
						<div class="preview-num">
							{{ backfillResult.stats?.adminConflict ?? 0 }}
						</div>
						<div class="preview-label">管理员冲突</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">{{ backfillResult.stats?.staffUpdate ?? 0 }}</div>
						<div class="preview-label">员工行更新</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">
							{{ backfillResult.stats?.staffUnchanged ?? 0 }}
						</div>
						<div class="preview-label">员工行未变</div>
					</div>
					<div class="preview-stat is-danger">
						<div class="preview-num">
							{{ backfillResult.stats?.staffConflict ?? 0 }}
						</div>
						<div class="preview-label">员工行冲突</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">{{ backfillResult.stats?.staffCreate ?? 0 }}</div>
						<div class="preview-label">新建占位员工行</div>
					</div>
					<div class="preview-stat is-danger">
						<div class="preview-num">{{ backfillResult.stats?.failures ?? 0 }}</div>
						<div class="preview-label">失败</div>
					</div>
				</div>

				<div v-if="backfillResult.conflicts?.length" class="preview-section">
					<div class="section-label">
						冲突清单（{{
							backfillResult.conflicts.length
						}}，原值非空且不同，跳过不覆盖）
					</div>
					<el-table :data="backfillResult.conflicts" size="small" border max-height="260">
						<el-table-column prop="scope" label="范围" width="130" />
						<el-table-column prop="target" label="对象" width="170" />
						<el-table-column prop="name" label="姓名" width="100" />
						<el-table-column prop="phone" label="手机号" width="130" />
						<el-table-column prop="userid" label="目标 userid" width="110" />
						<el-table-column prop="current" label="现有值" width="130" />
						<el-table-column prop="reason" label="原因" min-width="240" />
					</el-table>
				</div>

				<div v-if="backfillResult.failures?.length" class="preview-section">
					<div class="section-label">
						失败明细（{{ backfillResult.failures.length }}）
					</div>
					<el-table :data="backfillResult.failures" size="small" border max-height="220">
						<el-table-column prop="scope" label="范围" width="150" />
						<el-table-column prop="target" label="对象" min-width="180" />
						<el-table-column prop="errcode" label="errcode" width="150" />
						<el-table-column prop="errmsg" label="errmsg" min-width="240" />
					</el-table>
				</div>

				<div class="preview-columns">
					<div class="preview-section">
						<div class="section-label">
							将更新管理员（{{ backfillResult.stats?.adminUpdate ?? 0 }}，最多展示 100
							条）
						</div>
						<div class="sample-list">
							<div
								v-if="!backfillResult.samples?.adminUpdates?.length"
								class="text-muted"
							>
								无
							</div>
							<div
								v-for="item in backfillResult.samples?.adminUpdates || []"
								:key="`a-${item.adminId}`"
								class="sample-item"
							>
								base_sys_user#{{ item.adminId }} {{ item.name }}（{{
									item.phone
								}}）→
								{{ item.userid }}
							</div>
						</div>
					</div>
					<div class="preview-section">
						<div class="section-label">
							将更新员工行（{{ backfillResult.stats?.staffUpdate ?? 0 }}，最多展示 100
							条）
						</div>
						<div class="sample-list">
							<div
								v-if="!backfillResult.samples?.staffUpdates?.length"
								class="text-muted"
							>
								无
							</div>
							<div
								v-for="item in backfillResult.samples?.staffUpdates || []"
								:key="`s-${item.staffId}`"
								class="sample-item"
							>
								staff_staff#{{ item.staffId }} {{ item.name }}（{{ item.phone }}）→
								{{ item.userid }}
							</div>
						</div>
					</div>
				</div>

				<div class="preview-section">
					<div class="section-label">
						新建占位员工行（{{ backfillResult.stats?.staffCreate ?? 0 }}，最多展示 100
						条；字段与员工端企微登录占位行一致）
					</div>
					<div class="sample-list">
						<div
							v-if="!backfillResult.samples?.staffCreates?.length"
							class="text-muted"
						>
							无
						</div>
						<div
							v-for="item in backfillResult.samples?.staffCreates || []"
							:key="`c-${item.userid}`"
							class="sample-item"
						>
							{{ item.userid }} {{ item.name }}（{{ item.phone }}）· adminId={{
								item.adminId ?? '-'
							}}
						</div>
					</div>
				</div>

				<div class="preview-note">
					{{
						backfillResult.applied
							? '已按预览规则完成回写。'
							: '以上为只读预览，尚未修改数据库；确认无误后点击「确认回写」。'
					}}
					回写只写 qywxUserId / 新建占位员工行，不修改昵称、手机号、状态等其它字段。
				</div>
			</div>

			<!-- 预览差异结果 -->
			<div v-if="previewResult" class="preview-panel">
				<div class="preview-head">
					<span class="card-title">差异预览结果</span>
					<span class="card-sub">
						生成时间：{{ previewResult.generatedAt }} · 品牌：{{
							previewResult.brandId ?? '全部品牌'
						}} · 挂载节点 ID：{{
							previewResult.mountParentId ?? previewResult.rootParentId
						}}（配置根部门 ID：{{ previewResult.rootParentId }}）
					</span>
					<div class="flex-spacer" />
					<el-button size="small" text @click="previewResult = null">收起</el-button>
				</div>

				<div class="preview-stats">
					<div class="preview-stat">
						<div class="preview-num">
							{{ previewResult.deptStats?.wouldCreate ?? 0 }}
						</div>
						<div class="preview-label">将新建部门</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">{{ previewResult.deptStats?.reused ?? 0 }}</div>
						<div class="preview-label">复用已有部门</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">
							{{ previewResult.memberStats?.wouldCreate ?? 0 }}
						</div>
						<div class="preview-label">将新建成员</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">
							{{ previewResult.memberStats?.wouldUpdate ?? 0 }}
						</div>
						<div class="preview-label">将更新成员</div>
					</div>
					<div class="preview-stat">
						<div class="preview-num">{{ previewResult.memberStats?.skipped ?? 0 }}</div>
						<div class="preview-label">跳过成员</div>
					</div>
					<div class="preview-stat is-danger">
						<div class="preview-num">
							{{ previewResult.memberStats?.conflicts ?? 0 }}
						</div>
						<div class="preview-label">手机号冲突</div>
					</div>
				</div>

				<div v-if="previewResult.deptRenames?.length" class="preview-section">
					<div class="section-label">
						部门命名调整（{{ previewResult.deptRenames.length }}，原名 →
						最终名）
					</div>
					<el-table :data="previewResult.deptRenames" size="small" border max-height="240">
						<el-table-column prop="id" label="dealer ID" width="100" />
						<el-table-column prop="original" label="原名" min-width="150" />
						<el-table-column prop="finalName" label="最终名称" min-width="150" />
						<el-table-column prop="path" label="路径" min-width="200" />
						<el-table-column prop="reason" label="原因" width="150" />
					</el-table>
				</div>

				<div v-if="previewResult.conflicts?.length" class="preview-section">
					<div class="section-label">
						冲突清单（手机号已被企微其它 userid 占用，将跳过不建）
					</div>
					<el-table :data="previewResult.conflicts" size="small" border max-height="260">
						<el-table-column prop="userid" label="模型 userid" width="130" />
						<el-table-column prop="name" label="姓名" width="130" />
						<el-table-column prop="mobile" label="手机号" width="150" />
						<el-table-column prop="existing" label="企微已有 userid" min-width="180" />
					</el-table>
				</div>

				<div v-if="previewResult.failures?.length" class="preview-section">
					<div class="section-label">
						预计失败项（{{ previewResult.failures.length }}）
					</div>
					<el-table :data="previewResult.failures" size="small" border max-height="220">
						<el-table-column prop="scope" label="范围" width="180" />
						<el-table-column prop="target" label="对象" min-width="200" />
						<el-table-column prop="errcode" label="errcode" width="120" />
						<el-table-column prop="errmsg" label="errmsg" min-width="220" />
					</el-table>
				</div>

				<div class="preview-columns">
					<div class="preview-section">
						<div class="section-label">
							将新建部门（{{ previewResult.deptStats?.wouldCreate ?? 0 }}，最多展示
							100 条）
						</div>
						<div class="sample-list">
							<div v-if="!previewResult.plan?.deptCreate?.length" class="text-muted">
								无
							</div>
							<div
								v-for="(item, idx) in previewResult.plan?.deptCreate || []"
								:key="idx"
								class="sample-item"
							>
								{{ item }}
							</div>
						</div>
					</div>
					<div class="preview-section">
						<div class="section-label">
							复用已有部门（{{ previewResult.deptStats?.reused ?? 0 }}，最多展示 100
							条）
						</div>
						<div class="sample-list">
							<div v-if="!previewResult.plan?.deptReuse?.length" class="text-muted">
								无
							</div>
							<div
								v-for="(item, idx) in previewResult.plan?.deptReuse || []"
								:key="idx"
								class="sample-item"
							>
								{{ item }}
							</div>
						</div>
					</div>
				</div>

				<div class="preview-columns">
					<div class="preview-section">
						<div class="section-label">
							将新建成员（{{ previewResult.memberStats?.wouldCreate ?? 0 }}，最多展示
							100 条）
						</div>
						<div class="sample-list">
							<div
								v-if="!previewResult.plan?.memberCreate?.length"
								class="text-muted"
							>
								无
							</div>
							<div
								v-for="(item, idx) in previewResult.plan?.memberCreate || []"
								:key="idx"
								class="sample-item"
							>
								{{ item }}
							</div>
						</div>
					</div>
					<div class="preview-section">
						<div class="section-label">
							将更新成员（{{ previewResult.memberStats?.wouldUpdate ?? 0 }}，最多展示
							100 条）
						</div>
						<div class="sample-list">
							<div
								v-if="!previewResult.plan?.memberUpdate?.length"
								class="text-muted"
							>
								无
							</div>
							<div
								v-for="(item, idx) in previewResult.plan?.memberUpdate || []"
								:key="idx"
								class="sample-item"
							>
								{{ item }}
							</div>
						</div>
					</div>
				</div>

				<div class="preview-note">
					模型：部门 {{ previewResult.model?.departments?.total ?? 0 }}（总部
					{{ previewResult.model?.departments?.headquarter ?? 0 }} / 经销商
					{{ previewResult.model?.departments?.dealer ?? 0 }} / 门店
					{{ previewResult.model?.departments?.store ?? 0 }}）· 成员
					{{ previewResult.model?.members ?? 0 }} · 问题清单
					{{ previewResult.model?.issues?.total ?? 0 }}（问题清单人员不会推送）
				</div>
			</div>
		</el-card>

		<!-- ========== 同步记录 ========== -->
		<el-card shadow="never" class="section-card">
			<template #header>
				<div class="card-head">
					<span class="card-title">同步记录</span>
					<div class="flex-spacer" />
					<el-button size="small" :loading="logsLoading" @click="loadLogs()"
						>刷新</el-button
					>
				</div>
			</template>

			<el-alert
				v-if="logsError"
				type="error"
				show-icon
				:closable="false"
				class="inline-alert"
				:title="`加载同步记录失败：${logsError}`"
			>
				<el-button size="small" :loading="logsLoading" @click="loadLogs()">重试</el-button>
			</el-alert>

			<el-table
				:data="logs"
				v-loading="logsLoading"
				border
				size="small"
				row-class-name="log-row"
				@row-click="openLogDetail"
			>
				<el-table-column label="开始时间" width="170">
					<template #default="{ row }">{{ row.startedAt || '-' }}</template>
				</el-table-column>
				<el-table-column label="类型" width="86" align="center">
					<template #default="{ row }">
						<el-tag :type="typeTagType(row.type)" size="small">
							{{ typeLabel(row.type) }}
						</el-tag>
					</template>
				</el-table-column>
				<el-table-column label="操作人" width="120">
					<template #default="{ row }">{{ row.operatorName || '-' }}</template>
				</el-table-column>
				<el-table-column label="状态" width="96" align="center">
					<template #default="{ row }">
						<el-tag :type="statusTagType(row.status)" size="small">
							{{ statusLabel(row.status) }}
						</el-tag>
					</template>
				</el-table-column>
				<el-table-column label="统计摘要" min-width="360">
					<template #default="{ row }">
						<span class="summary-text">{{ summaryText(row) }}</span>
					</template>
				</el-table-column>
				<el-table-column label="耗时" width="96" align="center">
					<template #default="{ row }">{{ durationText(row) }}</template>
				</el-table-column>
				<el-table-column label="操作" width="90" align="center">
					<template #default="{ row }">
						<el-button
							type="primary"
							link
							size="small"
							@click.stop="openLogDetail(row)"
						>
							查看详情
						</el-button>
					</template>
				</el-table-column>
				<template #empty>
					<el-empty description="暂无同步/清理记录" :image-size="70" />
				</template>
			</el-table>

			<div class="pagination-row">
				<el-pagination
					v-model:current-page="logQuery.page"
					v-model:page-size="logQuery.pageSize"
					:total="logTotal"
					:page-sizes="[10, 20, 50]"
					layout="total, sizes, prev, pager, next"
					small
					@size-change="handleLogSizeChange"
					@current-change="loadLogs()"
				/>
			</div>
		</el-card>

		<!-- ========== 危险区 ========== -->
		<el-collapse class="danger-collapse">
			<el-collapse-item name="danger">
				<template #title>
					<span class="danger-title">危险区</span>
					<span class="danger-sub"
						>清理上次 Excel 错导的扁平部门/成员（破坏性操作，不可恢复）</span
					>
				</template>
				<div class="danger-body">
					<el-alert
						type="error"
						:closable="false"
						show-icon
						title="清理会真实删除企微通讯录中的候选成员与部门，请先确认差异范围"
					>
						<template #default>
							<div class="danger-desc">
								仅删除候选数据，其它成员/部门（含 owner 本人账号）一律保护不动：
								<ul>
									<li>
										候选成员：userid
										属于模型生成账号集合（<code>u/e/g+数字</code>）
										<b>或</b> 手机号属于模型成员且姓名一致；
									</li>
									<li>
										候选部门：仅 top-level（parentid 等于当前根部门
										ID）且名称属于模型部门最终名/原始名集合；
									</li>
									<li>
										存在子部门或残留成员的候选部门会自动跳过；根部门与其它部门不删除。
									</li>
								</ul>
							</div>
						</template>
					</el-alert>
					<div class="danger-actions">
						<el-button
							type="danger"
							:icon="Delete"
							:disabled="polling || startingCleanup"
							@click="openCleanupDialog"
						>
							清理上次错导的扁平数据
						</el-button>
					</div>
				</div>
			</el-collapse-item>
		</el-collapse>

		<!-- ========== 日志详情弹窗 ========== -->
		<el-dialog
			v-model="detailVisible"
			:title="`任务记录 #${detailData?.id ?? ''}`"
			width="900px"
			append-to-body
		>
			<div v-loading="detailLoading" class="detail-body">
				<el-alert
					v-if="detailError"
					type="error"
					show-icon
					:closable="false"
					:title="`加载详情失败：${detailError}`"
				>
					<el-button size="small" @click="reloadDetail">重试</el-button>
				</el-alert>
				<template v-else-if="detailData">
					<el-descriptions :column="2" size="small" border class="detail-desc">
						<el-descriptions-item label="类型">
							{{ typeLabel(detailData.type) }}
						</el-descriptions-item>
						<el-descriptions-item label="状态">
							<el-tag :type="statusTagType(detailData.status)" size="small">
								{{ statusLabel(detailData.status) }}
							</el-tag>
						</el-descriptions-item>
						<el-descriptions-item label="操作人">
							{{ detailData.operatorName || '-' }}
							<template v-if="detailData.operatorId"
								>（ID: {{ detailData.operatorId }}）</template
							>
						</el-descriptions-item>
						<el-descriptions-item label="耗时">
							{{ durationText(detailData) }}
						</el-descriptions-item>
						<el-descriptions-item label="开始时间">
							{{ detailData.startedAt || '-' }}
						</el-descriptions-item>
						<el-descriptions-item label="结束时间">
							{{ detailData.finishedAt || '-' }}
						</el-descriptions-item>
						<el-descriptions-item label="统计摘要" :span="2">
							{{ summaryText(detailData) }}
						</el-descriptions-item>
					</el-descriptions>

					<div v-if="detailData.type === 'SYNC'" class="detail-section">
						<div class="section-label">部门与成员统计</div>
						<el-descriptions :column="3" size="small" border>
							<el-descriptions-item label="部门新建">
								{{ detailData.summary?.deptStats?.created ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="部门复用">
								{{ detailData.summary?.deptStats?.reused ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="部门失败">
								{{ detailData.summary?.deptStats?.failed ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="成员新建">
								{{ detailData.summary?.memberStats?.created ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="成员更新">
								{{ detailData.summary?.memberStats?.updated ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="成员跳过">
								{{ detailData.summary?.memberStats?.skipped ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="无变化">
								{{ detailData.summary?.memberStats?.unchanged ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="手机号冲突">
								{{ detailData.summary?.memberStats?.conflicts ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="成员失败">
								{{ detailData.summary?.memberStats?.failed ?? 0 }}
							</el-descriptions-item>
						</el-descriptions>
					</div>
					<div v-else-if="detailData.type === 'CLEANUP'" class="detail-section">
						<div class="section-label">清理统计</div>
						<el-descriptions :column="3" size="small" border>
							<el-descriptions-item label="删除成员">
								{{ detailData.summary?.stats?.deletedUsers ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="删除部门">
								{{ detailData.summary?.stats?.deletedDepts ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="跳过部门">
								{{ detailData.summary?.stats?.skippedDepts ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="候选成员">
								{{ detailData.summary?.stats?.candidateUsers ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="受保护成员">
								{{ detailData.summary?.stats?.protectedUsers ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="候选部门">
								{{ detailData.summary?.stats?.candidateDepts ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="受保护部门">
								{{ detailData.summary?.stats?.protectedDepts ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="失败数">
								{{ detailData.summary?.stats?.failed ?? 0 }}
							</el-descriptions-item>
						</el-descriptions>
					</div>
					<div v-else class="detail-section">
						<div class="section-label">回写统计</div>
						<el-descriptions :column="3" size="small" border>
							<el-descriptions-item label="管理员更新">
								{{ detailData.summary?.stats?.adminUpdate ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="管理员未变">
								{{ detailData.summary?.stats?.adminUnchanged ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="管理员冲突">
								{{ detailData.summary?.stats?.adminConflict ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="员工行更新">
								{{ detailData.summary?.stats?.staffUpdate ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="员工行未变">
								{{ detailData.summary?.stats?.staffUnchanged ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="员工行冲突">
								{{ detailData.summary?.stats?.staffConflict ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="新建占位员工行">
								{{ detailData.summary?.stats?.staffCreate ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="冲突总数">
								{{ detailData.summary?.stats?.conflicts ?? 0 }}
							</el-descriptions-item>
							<el-descriptions-item label="失败数">
								{{ detailData.summary?.stats?.failures ?? 0 }}
							</el-descriptions-item>
						</el-descriptions>
					</div>

					<div
						v-if="detailData.type === 'SYNC' && detailData.summary?.conflicts?.length"
						class="detail-section"
					>
						<div class="section-label">
							手机号冲突（{{ detailData.summary.conflicts.length }}）
						</div>
						<el-table
							:data="detailData.summary.conflicts"
							size="small"
							border
							max-height="220"
						>
							<el-table-column prop="userid" label="模型 userid" width="130" />
							<el-table-column prop="name" label="姓名" width="130" />
							<el-table-column prop="mobile" label="手机号" width="150" />
							<el-table-column
								prop="existing"
								label="企微已有 userid"
								min-width="180"
							/>
						</el-table>
					</div>
					<div
						v-if="
							detailData.type === 'BACKFILL' && detailData.summary?.conflicts?.length
						"
						class="detail-section"
					>
						<div class="section-label">
							冲突清单（{{ detailData.summary.conflicts.length }}，跳过不覆盖）
						</div>
						<el-table
							:data="detailData.summary.conflicts"
							size="small"
							border
							max-height="240"
						>
							<el-table-column prop="scope" label="范围" width="130" />
							<el-table-column prop="target" label="对象" width="170" />
							<el-table-column prop="name" label="姓名" width="100" />
							<el-table-column prop="phone" label="手机号" width="130" />
							<el-table-column prop="userid" label="目标 userid" width="110" />
							<el-table-column prop="current" label="现有值" width="130" />
							<el-table-column prop="reason" label="原因" min-width="240" />
						</el-table>
					</div>

					<div class="detail-section">
						<div class="section-label">
							错误明细（{{ detailData.errors?.length ?? 0 }}）
						</div>
						<el-table
							v-if="detailData.errors?.length"
							:data="detailData.errors"
							size="small"
							border
							max-height="280"
						>
							<el-table-column prop="scope" label="范围" width="190" />
							<el-table-column prop="target" label="对象" min-width="180" />
							<el-table-column prop="errcode" label="errcode" width="120" />
							<el-table-column prop="errmsg" label="errmsg" min-width="220" />
						</el-table>
						<div v-else class="text-muted">无错误明细</div>
					</div>
				</template>
			</div>
		</el-dialog>

		<!-- ========== 清理确认弹窗 ========== -->
		<el-dialog
			v-model="cleanupDialogVisible"
			title="清理上次错导的扁平数据"
			width="640px"
			:close-on-click-modal="false"
		>
			<el-alert
				type="error"
				:closable="false"
				show-icon
				title="这是破坏性操作：将在企业微信中真实删除候选成员与部门，删除后不可恢复"
			>
				<template #default>
					<div class="danger-desc">
						影响范围（与一次性脚本 --cleanup-flat 规则一致）：
						<ul>
							<li>
								<b>候选成员</b>：企微 userid 属于模型生成账号集合 （<code
									>u&lt;adminId&gt;</code
								>
								/ <code>e&lt;expertId&gt;</code> / <code>g&lt;guideId&gt;</code>）<b
									>或</b
								>
								手机号属于模型成员且姓名完全一致；
							</li>
							<li>
								<b>候选部门</b>：仅 top-level（parentid 等于根部门 ID
								{{ config.rootParentId }}）且名称属于模型部门最终名/原始名集合；
							</li>
							<li>
								其它成员与部门（<b>含 owner 本人账号</b>、非 top-level
								部门、名称不匹配部门）一律受保护不动；
							</li>
							<li>
								存在子部门或残留成员的候选部门会跳过不删；成员按每批 ≤100 批量删除。
							</li>
							<li>清理完成后可再执行「同步到企微」重新按 mono 真理源建立层级。</li>
						</ul>
					</div>
				</template>
			</el-alert>

			<div class="cleanup-confirm-box">
				<div class="cleanup-confirm-label">
					请输入
					<code>清理</code>
					以二次确认：
				</div>
				<el-input
					v-model="cleanupConfirmText"
					placeholder="在此输入：清理"
					maxlength="10"
					clearable
					@keyup.enter="submitCleanup"
				/>
			</div>

			<template #footer>
				<el-button @click="cleanupDialogVisible = false">取消</el-button>
				<el-button
					type="danger"
					:disabled="cleanupConfirmText.trim() !== '清理' || startingCleanup"
					:loading="startingCleanup"
					@click="submitCleanup"
				>
					确认清理
				</el-button>
			</template>
		</el-dialog>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'wecomorg-org-sync'
});

import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	reactive,
	ref,
	watch
} from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Delete, Plus, Upload, View } from '@element-plus/icons-vue';
import dayjs from 'dayjs';
import { useRoute } from 'vue-router';
import { useCool } from '/@/cool';

const { service } = useCool();
const route = useRoute();

const API = '/admin/wecomorg/orgSync';

async function requestApi(
	path: string,
	options: {
		method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
		params?: any;
		data?: any;
	} = {}
): Promise<any> {
	return await service.request({
		url: `${API}${path}`,
		method: options.method || 'GET',
		params: options.params,
		data: options.data
	});
}

// ==================== 连接配置 ====================
const configLoading = ref(false);
const configError = ref('');
const configSaving = ref(false);
const testing = ref(false);
const testResult = ref<{
	ok: boolean;
	message?: string;
	errcode?: any;
	errmsg?: string;
	writeOk?: boolean;
	writeMessage?: string;
	writeErrcode?: any;
	writeErrmsg?: string;
	readOk?: boolean;
	readMessage?: string;
	readErrcode?: any;
	readErrmsg?: string;
} | null>(null);
const config = reactive({
	corpId: '',
	rootParentId: 1,
	secretConfigured: false,
	secretMasked: '',
	systemConfigured: false,
	corpIdMasked: ''
});

const configForm = reactive({
	corpId: '',
	secret: '',
	rootParentId: 1
});

const testResultText = computed(() => {
	const r = testResult.value;
	if (!r) return '';
	if (r.ok) return r.message || '连接成功';
	return `连接失败：errcode=${r.errcode ?? '-'} ${r.errmsg || r.message || ''}`;
});

async function loadConfig() {
	configLoading.value = true;
	configError.value = '';
	try {
		const res: any = await requestApi('/config');
		config.corpId = res?.corpId || '';
		config.rootParentId = Number(res?.rootParentId) || 1;
		config.secretConfigured = Boolean(res?.secretConfigured);
		config.secretMasked = res?.secretMasked || '';
		config.systemConfigured = Boolean(res?.systemConfigured);
		config.corpIdMasked = res?.corpIdMasked || '';
		configForm.corpId = config.corpId;
		configForm.rootParentId = config.rootParentId;
		configForm.secret = '';
	} catch (e: any) {
		configError.value = e?.message || '请求失败';
	} finally {
		configLoading.value = false;
	}
}

async function saveConfig() {
	const corpId = configForm.corpId.trim();
	if (!corpId) {
		ElMessage.warning('请填写企业 ID（corpid）');
		return;
	}
	const secret = configForm.secret.trim();
	if (!config.secretConfigured && !secret) {
		ElMessage.warning('首次保存必须填写通讯录同步 Secret');
		return;
	}
	if (!configForm.rootParentId || configForm.rootParentId <= 0) {
		ElMessage.warning('根部门 ID 必须为正整数');
		return;
	}
	configSaving.value = true;
	try {
		const res: any = await requestApi('/config', {
			method: 'POST',
			data: {
				corpId,
				secret,
				rootParentId: configForm.rootParentId
			}
		});
		config.corpId = res?.corpId || '';
		config.rootParentId = Number(res?.rootParentId) || 1;
		config.secretConfigured = Boolean(res?.secretConfigured);
		config.secretMasked = res?.secretMasked || '';
		config.systemConfigured = Boolean(res?.systemConfigured);
		config.corpIdMasked = res?.corpIdMasked || '';
		configForm.corpId = config.corpId;
		configForm.rootParentId = config.rootParentId;
		configForm.secret = '';
		ElMessage.success('配置已保存');
		loadOverview();
		loadWecomTree();
	} catch (e: any) {
		ElMessage.error(e?.message || '保存配置失败');
	} finally {
		configSaving.value = false;
	}
}

async function testConnection() {
	testing.value = true;
	testResult.value = null;
	try {
		const res: any = await requestApi('/test-connection', { method: 'POST', data: {} });
		testResult.value = res;
		if (res?.ok) ElMessage.success(res.message || '连接成功');
		else ElMessage.error(`连接失败：${res?.errmsg || res?.message || '未知错误'}`);
	} catch (e: any) {
		testResult.value = { ok: false, message: e?.message || '请求失败' };
		ElMessage.error(e?.message || '测试连接失败');
	} finally {
		testing.value = false;
	}
}

// ==================== 企微组织 / 品牌与挂载节点 ====================
const brandList = ref<any[]>([]);
const wecomTree = ref<any>(null);
const wecomTreeNodes = computed<any[]>(() => wecomTree.value?.tree || []);
const wecomTreeLoading = ref(false);
const wecomTreeError = ref('');
const wecomTreeKeyword = ref('');
const wecomTreeRef = ref<any>(null);
const selectedDeptId = ref<number | null>(null);
const checkedDeptIds = ref<number[]>([]);
const deptDeleteResult = ref<any>(null);
const deletingDepts = ref(false);
const createDeptVisible = ref(false);
const creatingDept = ref(false);
const createDeptForm = reactive<{
	name: string;
	parentid: number | null;
	order: number | undefined;
}>({
	name: '',
	parentid: null,
	order: undefined
});

const syncParams = reactive<{
	brandId: number | '';
	mountParentId: number | null;
}>({
	brandId: '',
	mountParentId: null
});

const orgTreeOptions = computed(() => {
	const mapNode = (n: any): any => ({
		id: Number(n.id),
		label: `${n.name}（ID:${n.id}）`,
		name: n.name,
		parentid: n.parentid,
		children: (n.children || []).map(mapNode)
	});
	return wecomTreeNodes.value.map(mapNode);
});

function findDeptNode(id: number | null | undefined): any {
	if (id === null || id === undefined) return null;
	let found: any = null;
	const walk = (nodes: any[]) => {
		for (const n of nodes) {
			if (Number(n.id) === Number(id)) {
				found = n;
				return;
			}
			walk(n.children || []);
			if (found) return;
		}
	};
	walk(wecomTreeNodes.value);
	return found;
}

function findDeptPathLabel(
	id: number | null | undefined,
	nodes?: any[],
	prefix: string[] = []
): string {
	const list = nodes || wecomTreeNodes.value;
	for (const n of list) {
		const chain = [...prefix, n.name];
		if (Number(n.id) === Number(id)) {
			return `${chain.join(' / ')}（ID:${n.id}）`;
		}
		const sub = findDeptPathLabel(id, n.children || [], chain);
		if (sub) return sub;
	}
	return '';
}

const selectedDept = computed(() => findDeptNode(selectedDeptId.value));

const wecomProtectedIds = computed<number[]>(() => {
	if (Array.isArray(wecomTree.value?.protectedIds)) {
		return wecomTree.value.protectedIds.map(Number);
	}
	const ids = [1];
	if (config.rootParentId) ids.push(Number(config.rootParentId));
	return ids;
});

function isProtectedDept(id: number): boolean {
	return (
		wecomProtectedIds.value.includes(Number(id)) ||
		(findDeptNode(id)?.children?.length || 0) > 0
	);
}

const syncBrandText = computed(() => {
	if (syncParams.brandId === '' || syncParams.brandId === null) return '全部品牌';
	const hit = brandList.value.find(
		(b: any) => Number(b.id) === Number(syncParams.brandId)
	);
	return hit ? hit.name : `品牌 ID ${syncParams.brandId}`;
});

const mountParentText = computed(() => {
	const mid = syncParams.mountParentId ?? config.rootParentId;
	const path = findDeptPathLabel(mid);
	return path || `ID:${mid}（未在可见组织树中找到）`;
});

const mountParentMissing = computed(() => {
	if (!wecomTree.value) return false;
	const mid = syncParams.mountParentId ?? config.rootParentId;
	return (
		Number(mid) === Number(config.rootParentId) &&
		!findDeptNode(config.rootParentId)
	);
});

const previewKey = ref('');
const currentSyncKey = () =>
	`${syncParams.brandId || 'all'}:${
		syncParams.mountParentId ?? config.rootParentId
	}`;
const syncStale = computed(
	() => Boolean(previewResult.value) && previewKey.value !== currentSyncKey()
);
const canSync = computed(
	() => Boolean(previewResult.value) && previewKey.value === currentSyncKey()
);

function clearPreview() {
	previewResult.value = null;
	previewError.value = '';
	previewKey.value = '';
}

function buildSyncPayload() {
	const payload: any = {};
	if (syncParams.brandId !== '' && syncParams.brandId !== null) {
		const n = Number(syncParams.brandId);
		if (Number.isInteger(n) && n > 0) payload.brandId = n;
	}
	const mid = syncParams.mountParentId;
	if (mid && findDeptNode(mid)) payload.mountParentId = Number(mid);
	return payload;
}

const MOUNT_STORAGE_PREFIX = 'wecom-org-sync-mount:';
function mountStorageKey(): string {
	return `${MOUNT_STORAGE_PREFIX}${syncParams.brandId || 'all'}`;
}
function storedMountParentId(): number | null {
	try {
		const raw = localStorage.getItem(mountStorageKey());
		const n = Number(raw);
		return Number.isInteger(n) && n > 0 ? n : null;
	} catch {
		return null;
	}
}
function saveMountParentId(id: number | null) {
	try {
		if (id) localStorage.setItem(mountStorageKey(), String(id));
		else localStorage.removeItem(mountStorageKey());
	} catch {
		// localStorage 不可用时忽略
	}
}

function applyMountForBrand() {
	const rootId = Number(config.rootParentId) || 1;
	const stored = storedMountParentId();
	syncParams.mountParentId = stored && findDeptNode(stored) ? stored : rootId;
}

function handleSyncParamChange() {
	clearPreview();
	applyMountForBrand();
}

function handleMountParentChange(val: any) {
	clearPreview();
	saveMountParentId(val ? Number(val) : null);
}

watch(wecomTreeKeyword, val => {
	wecomTreeRef.value?.filter?.(String(val || '').trim());
});

function filterWecomTreeNode(value: string, data: any): boolean {
	if (!value) return true;
	const kw = value.toLowerCase();
	return (
		String(data.name || '')
			.toLowerCase()
			.includes(kw) || String(data.id).includes(kw)
	);
}

function handleDeptNodeClick(data: any) {
	selectedDeptId.value = Number(data.id);
}

function handleDeptCheck() {
	const checked = wecomTreeRef.value?.getCheckedKeys?.() || [];
	checkedDeptIds.value = checked.map(Number);
}

async function loadBrands() {
	try {
		const res: any = await service.brand.brand.list();
		brandList.value = Array.isArray(res) ? res : [];
	} catch (e: any) {
		console.error('加载品牌列表失败', e);
	}
}

let mountInitialized = false;

async function loadWecomTree() {
	wecomTreeLoading.value = true;
	wecomTreeError.value = '';
	try {
		const res: any = await requestApi('/wecom-tree');
		wecomTree.value = res;
		if (selectedDeptId.value && !findDeptNode(selectedDeptId.value)) {
			selectedDeptId.value = null;
		}
		if (!mountInitialized) {
			mountInitialized = true;
			applyMountForBrand();
		}
		await nextTick();
		handleDeptCheck();
		if (wecomTreeKeyword.value) {
			wecomTreeRef.value?.filter?.(wecomTreeKeyword.value.trim());
		}
	} catch (e: any) {
		wecomTreeError.value = e?.message || '请求失败';
		wecomTree.value = null;
	} finally {
		wecomTreeLoading.value = false;
	}
}

function openCreateDeptDialog(parentid?: number | null) {
	const rootId = Number(config.rootParentId) || 1;
	createDeptForm.name = '';
	createDeptForm.parentid = parentid || selectedDeptId.value || rootId;
	createDeptForm.order = undefined;
	createDeptVisible.value = true;
}

async function submitCreateDept() {
	const name = (createDeptForm.name || '').trim();
	if (!name) {
		ElMessage.warning('请填写部门名称');
		return;
	}
	if (!createDeptForm.parentid) {
		ElMessage.warning('请选择上级部门');
		return;
	}
	creatingDept.value = true;
	try {
		const data: any = { name, parentid: Number(createDeptForm.parentid) };
		if (createDeptForm.order !== undefined && createDeptForm.order !== null) {
			data.order = createDeptForm.order;
		}
		const res: any = await requestApi('/departments', {
			method: 'POST',
			data
		});
		ElMessage.success(`部门已创建（ID: ${res?.id ?? '-'}）`);
		createDeptVisible.value = false;
		if (res?.id) selectedDeptId.value = Number(res.id);
		await loadWecomTree();
	} catch (e: any) {
		ElMessage.error(e?.message || '创建部门失败');
	} finally {
		creatingDept.value = false;
	}
}

async function confirmBatchDeleteDepts() {
	const ids = [...checkedDeptIds.value];
	if (!ids.length) {
		ElMessage.warning('请先勾选要删除的部门');
		return;
	}
	const items = ids.map(id => {
		const node = findDeptNode(id);
		return `ID:${id}${node ? `（${node.name}）` : ''}`;
	});
	try {
		await ElMessageBox.confirm(
			`将删除以下 ${ids.length} 个企微部门节点：${items
				.slice(0, 10)
				.join('、')}${
				ids.length > 10 ? ' 等' : ''
			}。根部门/配置根部门/有子部门/有成员的节点会被自动跳过并返回原因；删除不可恢复，确认继续？`,
			'批量删除企微部门',
			{
				type: 'warning',
				confirmButtonText: '确认删除',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	deletingDepts.value = true;
	deptDeleteResult.value = null;
	try {
		const res: any = await requestApi('/departments/batch-delete', {
			method: 'POST',
			data: { ids }
		});
		deptDeleteResult.value = res;
		const ok = res?.summary?.deleted ?? 0;
		const fail = res?.summary?.failed ?? 0;
		if (fail === 0) ElMessage.success(`批量删除完成，成功 ${ok} 个`);
		else ElMessage.warning(`批量删除完成：成功 ${ok} 个，失败/跳过 ${fail} 个`);
		wecomTreeRef.value?.setCheckedKeys?.([]);
		checkedDeptIds.value = [];
		await loadWecomTree();
	} catch (e: any) {
		ElMessage.error(e?.message || '批量删除失败');
	} finally {
		deletingDepts.value = false;
	}
}

// ==================== 组织概览 ====================
const overviewLoading = ref(false);
const overviewError = ref('');
const overview = ref<any>(null);

const ISSUE_CATEGORY_LABELS: Record<string, string> = {
	samePhoneDiffName: '同号异名',
	invalidPhone: '缺手机号/格式非法',
	inactive: '停用/禁用',
	unmatchedStaff: '未匹配员工端',
	invalidDept: '归属部门无效',
	deptSpecialChar: '部门特殊字符替换',
	deptRenamed: '部门重名改名',
	deptTruncated: '部门名过长截断',
	deptUnexported: '部门未导出',
	deptPathTooLong: '部门路径超32字符',
	useridConflict: 'userid 冲突'
};

const issueCategoryItems = computed(() => {
	const categories = overview.value?.issues?.categories || {};
	return Object.keys(ISSUE_CATEGORY_LABELS).map(key => ({
		key,
		label: ISSUE_CATEGORY_LABELS[key],
		count: Number(categories[key] ?? 0)
	}));
});

async function loadOverview() {
	overviewLoading.value = true;
	overviewError.value = '';
	try {
		overview.value = await requestApi('/overview');
	} catch (e: any) {
		overviewError.value = e?.message || '请求失败';
		overview.value = null;
	} finally {
		overviewLoading.value = false;
	}
}

// ==================== 预览差异 ====================
const previewLoading = ref(false);
const previewError = ref('');
const previewResult = ref<any>(null);

async function runPreview() {
	if (polling.value) return;
	const key = currentSyncKey();
	previewLoading.value = true;
	previewError.value = '';
	try {
		previewResult.value = await requestApi('/preview', {
			method: 'POST',
			data: buildSyncPayload()
		});
		previewKey.value = key;
	} catch (e: any) {
		previewError.value = e?.message || '请求失败';
		previewResult.value = null;
		previewKey.value = '';
	} finally {
		previewLoading.value = false;
	}
}

// ==================== 回写企微 userid 到 mono ====================
const backfillPreviewLoading = ref(false);
const backfillRunning = ref(false);
const backfillResult = ref<any>(null);

async function runBackfillPreview() {
	if (polling.value) return;
	backfillPreviewLoading.value = true;
	try {
		backfillResult.value = await requestApi('/backfill/preview', {
			method: 'POST',
			data: {}
		});
	} catch (e: any) {
		ElMessage.error(e?.message || '预览回写失败');
	} finally {
		backfillPreviewLoading.value = false;
	}
}

async function confirmBackfill() {
	if (polling.value || backfillRunning.value) return;
	try {
		await ElMessageBox.confirm(
			'将把通讯录同步用的确定性 userid（u/e/g+数字）回写到 base_sys_user.qywxUserId 与 staff_staff.qywxUserId，并为没有员工端行的成员新建占位员工端行（不改昵称/手机号/状态等其它字段；原值非空且不同的记冲突跳过不覆盖）。请先确认已完成「同步到企微」。回写后员工企微登录将直接识别身份。确认执行回写？',
			'回写企微 userid 到 mono',
			{
				type: 'warning',
				confirmButtonText: '确认回写',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	backfillRunning.value = true;
	try {
		const res: any = await requestApi('/backfill', {
			method: 'POST',
			data: { confirm: true }
		});
		backfillResult.value = res;
		if (res?.status === 'SUCCESS') ElMessage.success('回写完成');
		else if (res?.status === 'PARTIAL') ElMessage.warning('回写部分完成，请查看失败明细');
		else ElMessage.error('回写失败，请查看失败明细');
		loadLogs();
		loadOverview();
	} catch (e: any) {
		ElMessage.error(e?.message || '回写失败');
	} finally {
		backfillRunning.value = false;
	}
}

// ==================== 任务执行与轮询 ====================
const startingSync = ref(false);
const startingCleanup = ref(false);
const activeLog = ref<any>(null);
const polling = ref(false);
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let pollFailCount = 0;

function clearPollTimer() {
	if (pollTimer) {
		clearTimeout(pollTimer);
		pollTimer = null;
	}
}

async function fetchLogDetail(id: number): Promise<any> {
	// 非超管菜单权限按 URL 精确匹配，动态段 /logs/:id 无法匹配；这里走同路径 query 参数
	return await requestApi('/logs', { params: { id } });
}

async function pollLog(id: number) {
	clearPollTimer();
	polling.value = true;
	try {
		const log = await fetchLogDetail(id);
		pollFailCount = 0;
		activeLog.value = log;
		if (log?.status === 'RUNNING') {
			pollTimer = setTimeout(() => pollLog(id), 2000);
		} else {
			polling.value = false;
			if (log?.status === 'SUCCESS') {
				ElMessage.success(`${log.type === 'CLEANUP' ? '清理' : '同步'}任务已完成`);
			} else if (log?.status === 'PARTIAL') {
				ElMessage.warning(
					`${log.type === 'CLEANUP' ? '清理' : '同步'}任务部分完成，存在失败明细`
				);
			} else {
				ElMessage.error(
					`${log.type === 'CLEANUP' ? '清理' : '同步'}任务失败，请查看失败明细`
				);
			}
			loadLogs();
			loadOverview();
		}
	} catch (e: any) {
		pollFailCount++;
		if (pollFailCount < 3) {
			pollTimer = setTimeout(() => pollLog(id), 2000);
		} else {
			polling.value = false;
			ElMessage.error(`获取任务进度失败：${e?.message || '请求失败'}`);
		}
	}
}

async function confirmSync() {
	if (polling.value) return;
	if (!canSync.value) {
		ElMessage.warning('参数已变更或尚未预览，请先点击「预览差异」后再同步');
		return;
	}
	try {
		await ElMessageBox.confirm(
			`将按 mono 真理源在企微通讯录中创建/更新部门与成员：品牌「${syncBrandText.value}」，挂载节点「${mountParentText.value}」。幂等：已有部门复用、仅差异更新成员；数据量较大时约需数分钟，期间请勿关闭页面。确认开始同步？`,
			'同步到企微',
			{
				type: 'warning',
				confirmButtonText: '开始同步',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	startingSync.value = true;
	try {
		const res: any = await requestApi('/sync', {
			method: 'POST',
			data: buildSyncPayload()
		});
		ElMessage.info('同步任务已启动，正在后台执行…');
		previewResult.value = null;
		previewKey.value = '';
		loadLogs();
		pollFailCount = 0;
		pollLog(res.logId);
	} catch (e: any) {
		ElMessage.error(e?.message || '启动同步任务失败');
	} finally {
		startingSync.value = false;
	}
}

// ==================== 清理 ====================
const cleanupDialogVisible = ref(false);
const cleanupConfirmText = ref('');

function openCleanupDialog() {
	cleanupConfirmText.value = '';
	cleanupDialogVisible.value = true;
}

async function submitCleanup() {
	if (cleanupConfirmText.value.trim() !== '清理') return;
	startingCleanup.value = true;
	try {
		const res: any = await requestApi('/cleanup', {
			method: 'POST',
			data: { confirm: '清理' }
		});
		cleanupDialogVisible.value = false;
		ElMessage.warning('清理任务已启动，正在后台执行…');
		loadLogs();
		pollFailCount = 0;
		pollLog(res.logId);
	} catch (e: any) {
		ElMessage.error(e?.message || '启动清理任务失败');
	} finally {
		startingCleanup.value = false;
	}
}

// ==================== 同步记录 ====================
const logs = ref<any[]>([]);
const logsLoading = ref(false);
const logsError = ref('');
const logTotal = ref(0);
const logQuery = reactive({ page: 1, pageSize: 10 });

async function loadLogs(options: { resume?: boolean } = {}) {
	logsLoading.value = true;
	logsError.value = '';
	try {
		const res: any = await requestApi('/logs', {
			params: { page: logQuery.page, pageSize: logQuery.pageSize }
		});
		const list = res?.list || [];
		logs.value = list;
		logTotal.value = Number(res?.pagination?.total ?? 0);
		if (options.resume) {
			const running = list.find((x: any) => x.status === 'RUNNING');
			if (running) {
				pollFailCount = 0;
				pollLog(Number(running.id));
			}
		}
	} catch (e: any) {
		logsError.value = e?.message || '请求失败';
	} finally {
		logsLoading.value = false;
	}
}

function handleLogSizeChange() {
	logQuery.page = 1;
	loadLogs();
}

function statusLabel(status: string): string {
	const map: Record<string, string> = {
		RUNNING: '运行中',
		SUCCESS: '成功',
		PARTIAL: '部分成功',
		FAILED: '失败'
	};
	return map[status] || status || '-';
}

function typeLabel(type: string): string {
	const map: Record<string, string> = {
		SYNC: '同步',
		CLEANUP: '清理',
		BACKFILL: '回写'
	};
	return map[type] || type || '-';
}

function typeTagType(type: string): 'primary' | 'success' | 'warning' | 'danger' | 'info' {
	const map: Record<string, any> = {
		SYNC: 'primary',
		CLEANUP: 'danger',
		BACKFILL: 'success'
	};
	return map[type] || 'info';
}

function statusTagType(status: string): 'primary' | 'success' | 'warning' | 'danger' | 'info' {
	const map: Record<string, any> = {
		RUNNING: 'warning',
		SUCCESS: 'success',
		PARTIAL: 'warning',
		FAILED: 'danger'
	};
	return map[status] || 'info';
}

function summaryText(row: any): string {
	if (!row) return '-';
	const s = row.summary || {};
	if (row.status === 'RUNNING') {
		return s.progress?.message || '任务执行中';
	}
	if (row.type === 'CLEANUP') {
		const st = s.stats || {};
		return `删成员 ${st.deletedUsers ?? 0} / 删部门 ${st.deletedDepts ?? 0} / 跳过部门 ${
			st.skippedDepts ?? 0
		} / 失败 ${st.failed ?? 0}（候选成员 ${st.candidateUsers ?? 0}，候选部门 ${
			st.candidateDepts ?? 0
		}）`;
	}
	if (row.type === 'BACKFILL') {
		const st = s.stats || {};
		return `管理员 更新 ${st.adminUpdate ?? 0} / 未变 ${st.adminUnchanged ?? 0} / 冲突 ${
			st.adminConflict ?? 0
		}；员工行 更新 ${st.staffUpdate ?? 0} / 新建占位 ${st.staffCreate ?? 0} / 冲突 ${
			st.staffConflict ?? 0
		}`;
	}
	const d = s.deptStats || {};
	const m = s.memberStats || {};
	const conflictPart = m.conflicts ? ` / 冲突 ${m.conflicts}` : '';
	return `部门 新建 ${d.created ?? 0} / 复用 ${d.reused ?? 0}${
		d.failed ? ` / 失败 ${d.failed}` : ''
	}；成员 新建 ${m.created ?? 0} / 更新 ${m.updated ?? 0} / 跳过 ${m.skipped ?? 0}${conflictPart}`;
}

function durationText(row: any): string {
	if (!row?.startedAt) return '-';
	const start = dayjs(row.startedAt);
	if (!start.isValid()) return '-';
	const end = row.finishedAt ? dayjs(row.finishedAt) : dayjs();
	if (!end.isValid()) return '-';
	const sec = Math.max(0, end.diff(start, 'second'));
	if (sec < 60) return `${sec} 秒`;
	const min = Math.floor(sec / 60);
	return `${min} 分 ${sec % 60} 秒`;
}

function progressPercent(log: any): number {
	const p = log?.summary?.progress;
	if (!p || !p.total) return 0;
	const pct = Math.round((Number(p.current || 0) / Number(p.total)) * 100);
	return Math.max(0, Math.min(100, pct));
}

// ==================== 日志详情弹窗 ====================
const detailVisible = ref(false);
const detailLoading = ref(false);
const detailError = ref('');
const detailData = ref<any>(null);
const detailId = ref<number | null>(null);

async function reloadDetail() {
	if (detailId.value == null) return;
	detailLoading.value = true;
	detailError.value = '';
	try {
		detailData.value = await fetchLogDetail(detailId.value);
	} catch (e: any) {
		detailError.value = e?.message || '请求失败';
	} finally {
		detailLoading.value = false;
	}
}

function openLogDetail(row: any) {
	detailId.value = Number(row?.id);
	detailData.value = row?.errors ? row : null;
	detailError.value = '';
	detailVisible.value = true;
	reloadDetail();
}

onMounted(async () => {
	const qBrand = Number(route.query.brandId);
	if (Number.isInteger(qBrand) && qBrand > 0) {
		syncParams.brandId = qBrand;
	}
	loadBrands();
	loadOverview();
	loadLogs({ resume: true });
	await loadConfig();
	loadWecomTree();
});

onBeforeUnmount(() => {
	clearPollTimer();
});
</script>

<style scoped>
.wecom-org-sync-page {
	/* 框架 .app-views 是固定高度 + overflow:hidden 的容器；本页由多张卡片纵向堆叠，必须让页面自身可滚动，否则下方同步记录分页与危险区会被裁剪不可见 */
	height: 100%;
	overflow-y: auto;
	box-sizing: border-box;
	padding: 16px;
}

.page-head {
	margin-bottom: 12px;
}

.page-title {
	font-size: 20px;
	font-weight: 600;
	color: var(--el-text-color-primary);
}

.page-sub {
	margin-top: 4px;
	font-size: 13px;
	color: var(--el-text-color-secondary);
}

.tip-alert {
	margin-bottom: 12px;
}

.tip-text {
	line-height: 1.7;
	font-size: 13px;
}

.section-card {
	margin-bottom: 12px;
}

.card-head {
	display: flex;
	align-items: center;
	gap: 10px;
	flex-wrap: wrap;
}

.card-title {
	font-size: 15px;
	font-weight: 600;
	color: var(--el-text-color-primary);
}

.card-sub {
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.flex-spacer {
	flex: 1;
}

.inline-alert {
	margin-bottom: 12px;
}

.form-tip {
	width: 100%;
	font-size: 12px;
	color: var(--el-text-color-secondary);
	line-height: 1.6;
	margin-top: 2px;
}

.form-tip.inline {
	width: auto;
	margin-top: 0;
	margin-left: 12px;
}

.config-form {
	max-width: 760px;
}

.read-cred-box {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: 4px;
	align-items: flex-start;
}

.read-cred-tip code {
	padding: 0 4px;
	background: var(--el-fill-color);
	border-radius: 3px;
}

.test-result-wrap {
	margin-left: 12px;
}

.test-detail {
	margin-top: 6px;
	font-size: 12px;
	line-height: 1.8;
	color: var(--el-text-color-secondary);
}

.test-detail > div {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-wrap: wrap;
}

.test-detail-fail {
	color: var(--el-color-danger);
}

.overview-body {
	min-height: 90px;
}

.stat-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
	gap: 12px;
}

.stat-card {
	padding: 14px 16px;
	border-radius: 8px;
	background: var(--el-fill-color-light);
	border: 1px solid var(--el-border-color-lighter);
}

.stat-num {
	font-size: 26px;
	font-weight: 600;
	line-height: 1.2;
	color: var(--el-text-color-primary);
}

.stat-label {
	margin-top: 4px;
	font-size: 13px;
	color: var(--el-text-color-regular);
}

.stat-extra {
	margin-top: 4px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.issue-summary {
	margin-top: 12px;
}

.issue-title {
	font-size: 13px;
	font-weight: 600;
	margin-bottom: 6px;
}

.issue-tags {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.overview-time {
	margin-top: 8px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.action-row {
	display: flex;
	align-items: center;
	gap: 12px;
	flex-wrap: wrap;
}

.action-tip {
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.backfill-row {
	margin-top: 12px;
	padding-top: 12px;
	border-top: 1px dashed var(--el-border-color-lighter);
}

.backfill-title {
	font-size: 14px;
	font-weight: 600;
	color: var(--el-text-color-primary);
	margin-bottom: 8px;
	display: flex;
	align-items: center;
	gap: 10px;
	flex-wrap: wrap;
}

.task-panel,
.preview-panel {
	margin-top: 14px;
	padding: 14px;
	border-radius: 8px;
	border: 1px solid var(--el-border-color-lighter);
	background: var(--el-fill-color-extra-light);
}

.task-panel.task-RUNNING {
	border-color: var(--el-color-warning-light-5);
}

.task-panel.task-FAILED {
	border-color: var(--el-color-danger-light-5);
}

.task-head,
.preview-head {
	display: flex;
	align-items: center;
	gap: 10px;
	flex-wrap: wrap;
	margin-bottom: 10px;
}

.polling-hint {
	font-size: 12px;
	color: var(--el-color-primary);
}

.progress-box {
	margin-top: 8px;
}

.progress-text {
	font-size: 13px;
	margin-bottom: 6px;
	color: var(--el-text-color-regular);
}

.result-stats {
	margin-top: 8px;
	font-size: 13px;
	line-height: 1.9;
}

.result-label {
	font-weight: 600;
	color: var(--el-text-color-primary);
}

.result-conflicts,
.error-box {
	margin-top: 10px;
}

.result-conflicts .result-label,
.error-box .result-label {
	margin-bottom: 6px;
}

.skip-list {
	margin-top: 4px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
	line-height: 1.8;
	max-height: 160px;
	overflow: auto;
}

.result-ok {
	margin-top: 10px;
	font-size: 13px;
	color: var(--el-color-success);
}

.preview-stats {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
	gap: 10px;
	margin-bottom: 12px;
}

.preview-stat {
	padding: 10px 12px;
	border-radius: 6px;
	background: var(--el-bg-color);
	border: 1px solid var(--el-border-color-lighter);
	text-align: center;
}

.preview-stat.is-danger .preview-num {
	color: var(--el-color-danger);
}

.preview-num {
	font-size: 22px;
	font-weight: 600;
	line-height: 1.2;
}

.preview-label {
	margin-top: 2px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.preview-section {
	margin-bottom: 12px;
}

.section-label {
	font-size: 13px;
	font-weight: 600;
	margin-bottom: 6px;
	color: var(--el-text-color-primary);
}

.preview-columns {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 12px;
}

.sample-list {
	max-height: 200px;
	overflow: auto;
	padding: 8px 10px;
	border-radius: 6px;
	background: var(--el-bg-color);
	border: 1px solid var(--el-border-color-lighter);
	font-size: 12px;
	line-height: 1.8;
}

.sample-item {
	word-break: break-all;
}

.preview-note {
	font-size: 12px;
	color: var(--el-text-color-secondary);
	margin-top: 4px;
}

.pagination-row {
	display: flex;
	justify-content: flex-end;
	margin-top: 10px;
}

.summary-text {
	font-size: 12px;
	line-height: 1.6;
}

.log-row {
	cursor: pointer;
}

.danger-collapse {
	margin-top: 4px;
}

.danger-title {
	font-weight: 600;
	color: var(--el-color-danger);
	margin-right: 10px;
}

.danger-sub {
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.danger-body {
	padding: 4px 0;
}

.danger-desc {
	font-size: 13px;
	line-height: 1.8;
}

.danger-desc ul {
	margin: 6px 0 0;
	padding-left: 20px;
}

.danger-desc code {
	padding: 0 4px;
	background: var(--el-fill-color);
	border-radius: 3px;
}

.danger-actions {
	margin-top: 12px;
}

.cleanup-confirm-box {
	margin-top: 14px;
}

.cleanup-confirm-label {
	font-size: 13px;
	margin-bottom: 6px;
}

.cleanup-confirm-label code {
	padding: 0 4px;
	background: var(--el-fill-color);
	border-radius: 3px;
	font-weight: 600;
}

.detail-body {
	min-height: 120px;
}

.detail-section {
	margin-top: 14px;
}

.detail-desc {
	margin-bottom: 4px;
}

.text-muted {
	color: var(--el-text-color-secondary);
	font-size: 12px;
}

@media (max-width: 900px) {
	.preview-columns {
		grid-template-columns: 1fr;
	}
}

.org-toolbar {
	display: flex;
	align-items: center;
	gap: 10px;
	flex-wrap: wrap;
	margin-bottom: 10px;
}

.org-tree-wrap {
	min-height: 80px;
	max-height: 460px;
	overflow: auto;
	padding: 6px 4px;
	border: 1px solid var(--el-border-color-lighter);
	border-radius: 6px;
	background: var(--el-fill-color-extra-light);
}

.org-tree-node {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
}

.org-node-name {
	font-weight: 500;
	color: var(--el-text-color-primary);
}

.org-node-id {
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.org-selected-tip {
	margin-top: 8px;
	font-size: 13px;
	color: var(--el-text-color-regular);
}

.sync-params {
	margin-bottom: 12px;
	padding-bottom: 10px;
	border-bottom: 1px dashed var(--el-border-color-lighter);
}

.param-form {
	display: flex;
	flex-wrap: wrap;
	gap: 0 8px;
}

.sync-scope-tip {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-wrap: wrap;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}

.stale-hint {
	color: var(--el-color-warning);
	font-weight: 500;
}
</style>
