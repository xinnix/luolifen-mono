import { Body, Get, Inject, Param, Post, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { WecomOrgSyncService } from '../../service/orgSync';
import { WecomOrgBackfillService } from '../../service/backfill';
import { OrgProjectionService } from '../../service/projection';

/**
 * 企微通讯录同步（管理端）
 *
 * 路由前缀 /admin/wecomorg/orgSync/*；以下接口为扁平 REST 风格。
 * 权限点（菜单 type=2，见 sql/wecom_org_sync_20261228.sql）：
 * - wecomorg:orgSync:config          GET/POST /config
 * - wecomorg:orgSync:test-connection POST /test-connection
 * - wecomorg:orgSync:overview        GET /overview
 * - wecomorg:orgSync:preview         POST /preview（可选 brandId / mountParentId）
 * - wecomorg:orgSync:sync            POST /sync（可选 brandId / mountParentId）
 * - wecomorg:orgSync:cleanup         POST /cleanup
 * - wecomorg:orgSync:wecom-tree      GET /wecom-tree（企微组织树，读凭据）
 * - wecomorg:orgSync:departments     POST /departments（新建企微部门，写凭据）
 * - wecomorg:orgSync:departments:batch-delete POST /departments/batch-delete（批量删除企微部门，逐条结果）
 * - wecomorg:orgSync:backfill:preview POST /backfill/preview（只读预览回写）
 * - wecomorg:orgSync:backfill         POST /backfill（确认执行回写）
 * - wecomorg:orgSync:projection:full   POST /projection/full（手动触发全量组织投影）
 * - wecomorg:orgSync:projection:status GET /projection/status（组织投影水位/版本状态）
 * - wecomorg:orgSync:logs            GET /logs（携带 id 时返回详情）、GET /logs/:id
 * 注意：权限中间件按 URL 精确匹配，非超管访问 GET /logs/:id 会因动态段无法匹配；
 * 前端详情统一走 GET /logs?id=<id>，/logs/:id 保留给 API 语义与超管调用。
 */
@CoolController({
  api: [],
  description: '企微通讯录同步',
})
export class AdminWecomorgOrgSyncController extends BaseController {
  @Inject()
  wecomOrgSyncService: WecomOrgSyncService;

  @Inject()
  wecomOrgBackfillService: WecomOrgBackfillService;

  @Inject()
  orgProjectionService: OrgProjectionService;

  @Get('/config', { summary: '读取通讯录同步配置（secret 掩码）' })
  async getConfig() {
    return this.ok(await this.wecomOrgSyncService.getConfigView());
  }

  @Post('/config', { summary: '保存通讯录同步配置（secret 留空不改）' })
  async saveConfig(@Body() body: any) {
    return this.ok(await this.wecomOrgSyncService.saveConfig(body));
  }

  @Post('/test-connection', { summary: '测试企微通讯录连接' })
  async testConnection() {
    return this.ok(await this.wecomOrgSyncService.testConnection());
  }

  @Get('/overview', { summary: 'mono 组织概览' })
  async overview() {
    return this.ok(await this.wecomOrgSyncService.overview());
  }

  @Post('/preview', {
    summary: '预览与企微通讯录的差异计划（可选 brandId / mountParentId）',
  })
  async preview(@Body() body: any) {
    return this.ok(await this.wecomOrgSyncService.preview(body));
  }

  @Post('/sync', {
    summary: '启动后台异步同步任务（可选 brandId / mountParentId）',
  })
  async sync(@Body() body: any) {
    return this.ok(await this.wecomOrgSyncService.sync(body));
  }

  @Get('/wecom-tree', { summary: '读取企微组织树（自建应用可见范围）' })
  async wecomTree() {
    return this.ok(await this.wecomOrgSyncService.getWecomTree());
  }

  @Post('/departments', { summary: '新建企微部门' })
  async createDepartment(@Body() body: any) {
    return this.ok(await this.wecomOrgSyncService.createDepartment(body));
  }

  @Post('/departments/batch-delete', { summary: '批量删除企微部门（逐条结果）' })
  async batchDeleteDepartments(@Body() body: any) {
    return this.ok(
      await this.wecomOrgSyncService.batchDeleteDepartments(body)
    );
  }

  @Post('/cleanup', { summary: '启动后台异步清理扁平数据任务' })
  async cleanup(@Body() body: any) {
    return this.ok(await this.wecomOrgSyncService.cleanup(body));
  }

  @Post('/backfill/preview', { summary: '预览回写企微 userid 到 mono（只读）' })
  async backfillPreview() {
    return this.ok(await this.wecomOrgBackfillService.preview());
  }

  @Post('/backfill', { summary: '确认执行回写企微 userid 到 mono' })
  async backfill(@Body() body: any) {
    return this.ok(await this.wecomOrgBackfillService.backfill(body));
  }

  @Post('/projection/full', {
    summary: '手动触发全量组织人员投影事件（org.projection full=true）',
  })
  async projectionFull() {
    return this.ok(await this.orgProjectionService.triggerFull());
  }

  @Get('/projection/status', {
    summary: '组织人员投影状态（水位/版本/最近一次摘要）',
  })
  async projectionStatus() {
    return this.ok(await this.orgProjectionService.getStatus());
  }

  @Get('/logs', { summary: '同步记录分页（带 id 时返回详情）' })
  async logs(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('id') id?: string
  ) {
    if (id !== undefined && id !== '') {
      return this.ok(await this.wecomOrgSyncService.logDetail(id));
    }
    return this.ok(await this.wecomOrgSyncService.logsList({ page, pageSize }));
  }

  @Get('/logs/:id', { summary: '同步记录详情' })
  async logDetail(@Param('id') id: string) {
    return this.ok(await this.wecomOrgSyncService.logDetail(id));
  }
}
