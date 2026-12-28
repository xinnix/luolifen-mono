import { Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { Context } from '@midwayjs/koa';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { isProduction, isStaging, resolveAppEnv } from '../../../comm/env';
import { WecomOrgSyncConfigEntity } from '../entity/config';
import { WecomOrgSyncLogEntity } from '../entity/log';
import { WecomOrgModelService } from './model_service';
import {
  OrgModel,
  summarizeDepartments,
  summarizeIssues,
  orgTrimStr,
} from './model';
import { WecomOrgApiError, WecomOrgClient, errorDetail } from './client';
import { runOrgCleanup, runOrgSync, SyncProgress } from './sync_engine';
import {
  GroupWecomService,
  WecomNotConfiguredError,
} from '../../staff/service/wecom_client';

/** 格式化为本地时间 YYYY-MM-DD HH:mm:ss */
function formatDateTime(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 兼容 JSON 列直接返回对象或字符串两种情况 */
function parseMaybeJson(v: any, fallback: any): any {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return fallback;
    try {
      return JSON.parse(s);
    } catch {
      return fallback;
    }
  }
  return v;
}

interface RawSyncConfig {
  corpId: string;
  secret: string;
  rootParentId: number;
}

interface OperatorInfo {
  operatorId: number | null;
  operatorName: string;
}

/** 系统自建应用配置缺失时返回给管理端的统一中文提示 */
export const WECOM_ORG_APP_NOT_CONFIGURED_MESSAGE =
  '未配置集团自建应用：请设置 WX_WORK_CORP_ID / WX_WORK_SECRET（或在全局配置中填写企业微信凭据）';

/**
 * 企微通讯录同步管理端服务
 *
 * 企微凭据统一取自 GroupWecomService 的集团自建应用配置（env 逐字段优先，缺省回落
 * conf_conf），页面不再填写 corpid / Secret；配置表仅保留 rootParentId。
 * 组织概览、差异预览（只读）、后台异步同步/清理（同一时间仅允许一个任务）、
 * 同步记录分页与详情。
 */
@Provide()
export class WecomOrgSyncService extends BaseService {
  @InjectEntityModel(WecomOrgSyncConfigEntity)
  configEntity: Repository<WecomOrgSyncConfigEntity>;

  @InjectEntityModel(WecomOrgSyncLogEntity)
  logEntity: Repository<WecomOrgSyncLogEntity>;

  @Inject()
  modelService: WecomOrgModelService;

  @Inject()
  groupWecomService: GroupWecomService;

  @Inject()
  ctx: Context;

  @Logger()
  logger: ILogger;

  /** 当前进程内正在执行的任务日志 ID（null 表示空闲） */
  private activeLogId: number | null = null;

  /** 当前后台任务 Promise（供单测等待任务结束） */
  private activePromise: Promise<void> | null = null;

  // ==================== 配置 ====================

  /** corpid 脱敏：仅保留首尾各 4 位 */
  private maskCorpId(corpId: string): string {
    const str = orgTrimStr(corpId);
    if (!str) return '';
    if (str.length <= 8) return '****';
    return `${str.slice(0, 4)}****${str.slice(-4)}`;
  }

  private async findConfigRow(): Promise<WecomOrgSyncConfigEntity | null> {
    const rows = await this.configEntity.find({
      order: { id: 'ASC' },
      take: 1,
    });
    return rows && rows.length ? rows[0] : null;
  }

  /**
   * 读取系统自建应用凭据（复用 GroupWecomService 的 env→conf_conf 读取逻辑）；
   * 配置缺失时返回 null，不抛错（供只读配置视图使用）。
   */
  private async tryGetSystemAppConfig(): Promise<{
    corpId: string;
    secret: string;
  } | null> {
    try {
      const cfg = await this.groupWecomService.getConfig();
      return { corpId: cfg.corpId, secret: cfg.secret };
    } catch (e) {
      if (e instanceof WecomNotConfiguredError) return null;
      throw e;
    }
  }

  /** 读取配置视图：系统自建应用只读展示（corpId 脱敏，绝不返回明文 secret） */
  async getConfigView() {
    const row = await this.findConfigRow();
    const systemCfg = await this.tryGetSystemAppConfig();
    return {
      rootParentId:
        Number(row?.rootParentId) > 0 ? Number(row?.rootParentId) : 1,
      systemConfigured: Boolean(systemCfg),
      corpIdMasked: systemCfg ? this.maskCorpId(systemCfg.corpId) : '',
      // 前端危险区只读该标志决定是否允许清理，不在前端单独判断环境
      cleanupAllowed: isProduction(),
      appEnv: resolveAppEnv(),
    };
  }

  /**
   * 兼容旧接口保存配置：仅维护 rootParentId（corpId/secret 由系统自建应用配置提供，
   * 表内旧值保留不覆盖）。
   */
  async saveConfig(params: any = {}) {
    const rootRaw =
      params?.rootParentId === undefined ||
      params?.rootParentId === null ||
      params?.rootParentId === ''
        ? 1
        : Number(params.rootParentId);
    if (!Number.isInteger(rootRaw) || rootRaw <= 0) {
      throw new CoolCommException('根部门 ID 必须为正整数');
    }

    const row = await this.findConfigRow();
    if (!row) {
      await this.configEntity.save({
        corpId: '',
        secret: '',
        rootParentId: rootRaw,
      } as any);
    } else {
      row.rootParentId = rootRaw;
      await this.configEntity.save(row);
    }

    this.logger?.info?.(
      `[wecomorg] 更新通讯录同步配置 rootParentId=${rootRaw}（凭据取自系统自建应用配置）`
    );
    return this.getConfigView();
  }

  /**
   * 读取同步所需配置：corpId/secret 来自系统自建应用配置，rootParentId 来自配置表
   * （默认 1）。系统自建应用配置缺失时抛出清晰中文错误，不触达企微。
   */
  private async getRawConfig(): Promise<RawSyncConfig> {
    const row = await this.findConfigRow();
    const rootParentId =
      Number(row?.rootParentId) > 0 ? Number(row?.rootParentId) : 1;
    let systemCfg: { corpId: string; secret: string } | null;
    try {
      systemCfg = await this.tryGetSystemAppConfig();
    } catch (e: any) {
      throw new CoolCommException(
        `读取集团自建应用配置失败：${e?.message || e}`
      );
    }
    if (!systemCfg || !systemCfg.corpId || !systemCfg.secret) {
      throw new CoolCommException(WECOM_ORG_APP_NOT_CONFIGURED_MESSAGE);
    }
    return {
      corpId: systemCfg.corpId,
      secret: systemCfg.secret,
      rootParentId,
    };
  }

  /** 创建企微客户端（单测可覆盖此方法注入 mock） */
  protected createClient(cfg: RawSyncConfig): WecomOrgClient {
    return new WecomOrgClient({
      corpId: cfg.corpId,
      secret: cfg.secret,
      sleepMs: 200,
      warn: msg => this.logger?.warn?.(msg),
    });
  }

  /** 测试连接：gettoken + department/list（轻量只读） */
  async testConnection() {
    const cfg = await this.getRawConfig();
    const client = this.createClient(cfg);
    try {
      await client.getToken();
      const depts = await client.listDepartments();
      const rootParentFound = depts.some(
        d => Number(d.id) === Number(cfg.rootParentId)
      );
      return {
        ok: true,
        corpId: cfg.corpId,
        rootParentId: cfg.rootParentId,
        departmentCount: depts.length,
        rootParentFound,
        message: rootParentFound
          ? `连接成功，读取到 ${depts.length} 个部门`
          : `连接成功，读取到 ${depts.length} 个部门；但未找到配置的根部门（ID=${cfg.rootParentId}），请核对根部门 ID`,
      };
    } catch (e: any) {
      const detail = errorDetail(e);
      return {
        ok: false,
        errcode: detail.errcode,
        errmsg: detail.errmsg,
      };
    }
  }

  // ==================== 组织概览 ====================

  /** 读取 mono DB 模型并统计（不调企微） */
  async overview() {
    const model = await this.modelService.loadModel();
    return {
      departments: summarizeDepartments(model.deptInfo),
      members: { total: model.members.length },
      issues: summarizeIssues(model.issues),
      generatedAt: formatDateTime(),
    };
  }

  private modelSummary(model: OrgModel) {
    return {
      departments: summarizeDepartments(model.deptInfo),
      members: model.members.length,
      issues: summarizeIssues(model.issues),
    };
  }

  // ==================== 运行中任务 ====================

  /** 查询 RUNNING 记录；非本进程遗留的 RUNNING 标记为 FAILED（服务重启/中断） */
  private async findRunningLog(): Promise<WecomOrgSyncLogEntity | null> {
    if (this.activeLogId !== null && this.activeLogId !== -1) {
      const own = await this.logEntity.findOneBy({ id: this.activeLogId });
      if (own && own.status === 'RUNNING') return own;
    }
    const rows = await this.logEntity.find({ where: { status: 'RUNNING' } });
    for (const row of rows) {
      if (
        this.activeLogId !== null &&
        this.activeLogId !== -1 &&
        Number(row.id) === this.activeLogId
      ) {
        return row;
      }
      // 非本进程执行中的 RUNNING 属于中断遗留，标记失败释放锁
      row.status = 'FAILED';
      row.finishedAt = formatDateTime();
      const errors = parseMaybeJson(row.errors, []) as any[];
      errors.push({
        scope: 'task',
        target: '',
        errcode: 'INTERRUPTED',
        errmsg: '任务被中断（服务重启或进程退出）',
      });
      row.errors = errors as any;
      await this.logEntity.save(row);
      this.logger?.warn?.(
        `[wecomorg] 发现中断遗留的 RUNNING 任务 #${row.id}，已标记为 FAILED`
      );
    }
    return null;
  }

  private async assertIdle(): Promise<void> {
    const running = await this.findRunningLog();
    if (running) {
      const label = running.type === 'CLEANUP' ? '清理' : '同步';
      throw new CoolCommException(
        `已有${label}任务正在运行（记录 #${running.id}），请等待其完成后再试`
      );
    }
  }

  // ==================== 差异预览 ====================

  /** 实时读企微 + 模型，计算差异计划（不改任何数据） */
  async preview() {
    if (this.activeLogId !== null) {
      throw new CoolCommException(
        '已有同步/清理任务正在运行，请等待完成后再预览'
      );
    }
    await this.assertIdle();
    const cfg = await this.getRawConfig();
    const model = await this.modelService.loadModel();
    const client = this.createClient(cfg);
    const result = await runOrgSync({
      client,
      model,
      rootParentId: cfg.rootParentId,
      apply: false,
      sampleLimit: 100,
    });
    return {
      generatedAt: formatDateTime(),
      rootParentId: cfg.rootParentId,
      model: this.modelSummary(model),
      deptStats: result.deptStats,
      memberStats: result.memberStats,
      plan: result.plan,
      conflicts: result.report.conflicts,
      failures: result.report.failures,
    };
  }

  // ==================== 异步同步 / 清理 ====================

  private getOperator(): OperatorInfo {
    const admin = (this.ctx as any)?.admin || {};
    const operatorId = Number(admin.userId) || null;
    const operatorName =
      orgTrimStr(admin.name) ||
      orgTrimStr(admin.username) ||
      (operatorId ? `user#${operatorId}` : 'system');
    return { operatorId, operatorName };
  }

  private async createRunningLog(
    type: 'SYNC' | 'CLEANUP',
    operator: OperatorInfo
  ): Promise<WecomOrgSyncLogEntity> {
    const now = formatDateTime();
    const saved = await this.logEntity.save({
      type,
      status: 'RUNNING',
      operatorId: operator.operatorId,
      operatorName: operator.operatorName,
      summary: {
        kind: type === 'CLEANUP' ? 'cleanup' : 'sync',
        progress: { phase: 'starting', message: '任务已启动' },
      },
      errors: [],
      startedAt: now,
      finishedAt: null,
    } as any);
    return saved;
  }

  private assertNotStaging(label: string): void {
    if (isStaging()) {
      this.logger?.warn?.(
        `[staging] 已拦截企微通讯录${label}：测试环境不写外部通讯录`
      );
      throw new CoolCommException(
        `测试环境禁止执行企微通讯录${label}（仅生产环境开放）`
      );
    }
  }

  /** 启动后台异步同步任务：立即返回 logId，同时间仅允许一个任务运行 */
  async sync() {
    this.assertNotStaging('同步');
    if (this.activeLogId !== null) {
      throw new CoolCommException(
        '已有同步/清理任务正在运行，请等待完成后再试'
      );
    }
    // 同步预占，防止并发请求同时通过空闲检查
    this.activeLogId = -1;
    try {
      await this.assertIdle();
      const cfg = await this.getRawConfig();
      const operator = this.getOperator();
      const log = await this.createRunningLog('SYNC', operator);
      const logId = Number(log.id);
      this.activeLogId = logId;
      this.activePromise = this.executeTask('SYNC', logId, cfg).finally(() => {
        if (this.activeLogId === logId) this.activeLogId = null;
      });
      return { logId, status: 'RUNNING' };
    } catch (e) {
      this.activeLogId = null;
      this.activePromise = null;
      throw e;
    }
  }

  /** 清理仅生产环境开放：非生产环境及环境缺失/无法识别一律 fail-closed，且不触达企微 */
  private assertCleanupAllowed(): void {
    if (!isProduction()) {
      const appEnv = resolveAppEnv();
      this.logger?.warn?.(
        `[wecomorg] 已拦截企微通讯录清理：当前环境「${appEnv}」非生产环境`
      );
      throw new CoolCommException(
        `通讯录清理仅生产环境开放，当前环境：${appEnv}`
      );
    }
  }

  /** 危险操作：清理上次错导的扁平数据，需请求体 confirm === '清理' */
  async cleanup(params: any = {}) {
    if (orgTrimStr(params?.confirm) !== '清理') {
      throw new CoolCommException('请输入「清理」确认后，方可执行清理操作');
    }
    this.assertCleanupAllowed();
    if (this.activeLogId !== null) {
      throw new CoolCommException(
        '已有同步/清理任务正在运行，请等待完成后再试'
      );
    }
    this.activeLogId = -1;
    try {
      await this.assertIdle();
      const cfg = await this.getRawConfig();
      const operator = this.getOperator();
      const log = await this.createRunningLog('CLEANUP', operator);
      const logId = Number(log.id);
      this.activeLogId = logId;
      this.activePromise = this.executeTask('CLEANUP', logId, cfg).finally(
        () => {
          if (this.activeLogId === logId) this.activeLogId = null;
        }
      );
      return { logId, status: 'RUNNING' };
    } catch (e) {
      this.activeLogId = null;
      this.activePromise = null;
      throw e;
    }
  }

  /** 后台任务主体：加载模型 → 调企微 → 写日志（不访问请求 ctx） */
  private async executeTask(
    type: 'SYNC' | 'CLEANUP',
    logId: number,
    cfg: RawSyncConfig
  ): Promise<void> {
    let finalStatus: 'SUCCESS' | 'PARTIAL' | 'FAILED' = 'FAILED';
    let summary: any = {
      kind: type === 'CLEANUP' ? 'cleanup' : 'sync',
      progress: { phase: 'starting', message: '任务已启动' },
    };
    let errors: any[] = [];
    let lastProgressAt = 0;

    const persistProgress = async (p: SyncProgress) => {
      summary = { ...summary, progress: p };
      const now = Date.now();
      if (p.phase === 'done' || now - lastProgressAt >= 1000) {
        lastProgressAt = now;
        try {
          const row = await this.logEntity.findOneBy({ id: logId });
          if (row && row.status === 'RUNNING') {
            row.summary = summary;
            row.updateTime = new Date();
            await this.logEntity.save(row);
          }
        } catch (e: any) {
          this.logger?.warn?.(
            `[wecomorg] 更新任务 #${logId} 进度失败：${e?.message || e}`
          );
        }
      }
    };

    try {
      const model = await this.modelService.loadModel();
      const client = this.createClient(cfg);

      if (type === 'CLEANUP') {
        const result = await runOrgCleanup({
          client,
          model,
          rootParentId: cfg.rootParentId,
          apply: true,
          yes: true,
          onProgress: persistProgress,
        });
        summary = {
          kind: 'cleanup',
          model: this.modelSummary(model),
          stats: result.stats,
          candidates: result.candidates,
          skipped: result.report.skips,
          progress: {
            phase: 'done',
            current: result.stats.deletedDepts,
            total: result.stats.candidateDepts,
            message: '清理完成',
          },
        };
        errors = result.report.failures.map(f => ({ ...f }));
        const successOps =
          result.stats.deletedUsers + result.stats.deletedDepts;
        if (errors.length === 0) finalStatus = 'SUCCESS';
        else if (successOps > 0) finalStatus = 'PARTIAL';
        else finalStatus = 'FAILED';
      } else {
        const result = await runOrgSync({
          client,
          model,
          rootParentId: cfg.rootParentId,
          apply: true,
          onProgress: persistProgress,
        });
        summary = {
          kind: 'sync',
          model: this.modelSummary(model),
          deptStats: result.deptStats,
          memberStats: result.memberStats,
          plan: result.plan,
          conflicts: result.report.conflicts,
          skipped: result.report.skips,
          progress: {
            phase: 'done',
            current: result.memberStats.created + result.memberStats.updated,
            total: model.members.length,
            message: '同步完成',
          },
        };
        errors = result.report.failures.map(f => ({ ...f }));
        const successOps =
          result.deptStats.created +
          result.deptStats.reused +
          result.memberStats.created +
          result.memberStats.updated +
          result.memberStats.unchanged;
        if (errors.length === 0) finalStatus = 'SUCCESS';
        else if (successOps > 0) finalStatus = 'PARTIAL';
        else finalStatus = 'FAILED';
      }
    } catch (e: any) {
      const detail = errorDetail(e);
      errors.push({
        scope: type === 'CLEANUP' ? 'cleanup' : 'sync',
        target: '',
        errcode: detail.errcode,
        errmsg: detail.errmsg,
      });
      finalStatus = 'FAILED';
      summary = {
        ...summary,
        progress: { phase: 'failed', message: detail.errmsg },
      };
      this.logger?.error?.(
        `[wecomorg] ${type} 任务 #${logId} 失败：${detail.errmsg}`
      );
    }

    try {
      const row = await this.logEntity.findOneBy({ id: logId });
      if (row) {
        row.status = finalStatus;
        row.summary = summary;
        row.errors = errors;
        row.finishedAt = formatDateTime();
        row.updateTime = new Date();
        await this.logEntity.save(row);
      }
    } catch (e: any) {
      this.logger?.error?.(
        `[wecomorg] 写入任务 #${logId} 结束状态失败：${e?.message || e}`
      );
    }
  }

  /** 等待当前后台任务结束（单测用） */
  async waitForActiveTask(): Promise<void> {
    if (this.activePromise) {
      await this.activePromise;
    }
  }

  // ==================== 同步记录 ====================

  private serializeLog(log: any, includeErrors: boolean) {
    const summary = parseMaybeJson(log.summary, {});
    const errors = parseMaybeJson(log.errors, []);
    const errorList = Array.isArray(errors) ? errors : [];
    const out: any = {
      id: Number(log.id),
      type: log.type,
      status: log.status,
      operatorId: log.operatorId ?? null,
      operatorName: log.operatorName || '',
      summary,
      errorCount: errorList.length,
      startedAt: log.startedAt || '',
      finishedAt: log.finishedAt || '',
      createTime: log.createTime || '',
      updateTime: log.updateTime || '',
    };
    if (includeErrors) {
      out.errors = errorList;
    }
    return out;
  }

  /** 分页列出同步/清理记录（按时间倒序） */
  async logsList(params: any = {}) {
    const page = Math.max(1, Math.floor(Number(params?.page) || 1));
    const sizeRaw = Math.floor(Number(params?.pageSize ?? params?.size) || 20);
    const pageSize = Math.min(100, Math.max(1, sizeRaw));
    const [rows, total] = await this.logEntity.findAndCount({
      where: {},
      order: { id: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      list: rows.map(r => this.serializeLog(r, false)),
      pagination: { page, pageSize, total },
    };
  }

  /** 单条记录详情（含 errors 明细） */
  async logDetail(idInput: any) {
    const id = Number(idInput);
    if (!Number.isInteger(id) || id <= 0) {
      throw new CoolCommException('同步记录 ID 非法');
    }
    const row = await this.logEntity.findOneBy({ id });
    if (!row) {
      throw new CoolCommException('同步记录不存在');
    }
    return this.serializeLog(row, true);
  }
}

export { WecomOrgApiError };
