import { Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { Context } from '@midwayjs/koa';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { isStaging } from '../../../comm/env';
import { WecomOrgSyncConfigEntity } from '../entity/config';
import { WecomOrgSyncLogEntity } from '../entity/log';
import { WecomOrgModelService } from './model_service';
import {
  OrgModel,
  summarizeDepartments,
  summarizeIssues,
  orgTrimStr,
} from './model';
import {
  WecomOrgApiError,
  WecomOrgClient,
  WecomOrgReadWriteClient,
  errorDetail,
} from './client';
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

/** 读凭据：集团自建应用（只读通讯录） */
interface RawReadConfig {
  corpId: string;
  secret: string;
}

interface OperatorInfo {
  operatorId: number | null;
  operatorName: string;
}

const CORP_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const SECRET_RE = /^\S{8,255}$/;

/** 系统自建应用读凭据缺失时返回给管理端的统一中文提示 */
export const WECOM_ORG_READ_NOT_CONFIGURED_MESSAGE =
  '未配置集团自建应用读取凭据：请设置 WX_WORK_CORP_ID / WX_WORK_SECRET 或在全局配置中填写企业微信凭据（用于读取现有通讯录，需可见范围覆盖根部门）';

/**
 * 企微通讯录同步管理端服务
 *
 * 读写凭据分离（企微文档 96079）：
 * - 写（建/改/删部门与成员、cleanup）：使用管理端「连接配置」保存的 corpid +
 *   通讯录同步 Secret（wecom_org_sync_config）；
 * - 读（部门/成员读取、测试连接读取校验、预览/差异/复用匹配、清理前后读取）：
 *   使用系统「集团自建应用」凭据（GroupWecomService：env WX_WORK_CORP_ID /
 *   WX_WORK_SECRET 逐字段优先，缺省回落 conf_conf）。
 * 配置读写（明文 secret 永不回传）、组织概览、差异预览（只读）、
 * 后台异步同步/清理（同一时间仅允许一个任务）、同步记录分页与详情。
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

  private maskSecret(secret: string): string {
    if (!secret) return '';
    if (secret.length <= 4) return '****';
    return `****${secret.slice(-4)}`;
  }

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
   * 读取系统集团自建应用读凭据（复用 GroupWecomService 的 env→conf_conf 逻辑）；
   * 未配置时返回 null，不抛错（供配置视图/测试连接只读展示使用）。
   */
  private async tryGetSystemAppConfig(): Promise<RawReadConfig | null> {
    try {
      const cfg = await this.groupWecomService.getConfig();
      if (!cfg || !cfg.corpId || !cfg.secret) return null;
      return { corpId: cfg.corpId, secret: cfg.secret };
    } catch (e) {
      if (e instanceof WecomNotConfiguredError) return null;
      throw e;
    }
  }

  /**
   * 读取配置视图：绝不返回明文 secret。
   * 写凭据状态保持 #91 口径（corpId/rootParentId/secretConfigured/secretMasked）；
   * 读凭据状态取自系统集团自建应用（systemConfigured/corpIdMasked，corpId 脱敏）。
   */
  async getConfigView() {
    const row = await this.findConfigRow();
    const secret = row?.secret || '';
    const systemCfg = await this.tryGetSystemAppConfig();
    return {
      corpId: row?.corpId || '',
      rootParentId:
        Number(row?.rootParentId) > 0 ? Number(row?.rootParentId) : 1,
      secretConfigured: Boolean(secret),
      secretMasked: this.maskSecret(secret),
      systemConfigured: Boolean(systemCfg),
      corpIdMasked: systemCfg ? this.maskCorpId(systemCfg.corpId) : '',
    };
  }

  /** 保存配置：secret 留空表示不修改原 secret */
  async saveConfig(params: any = {}) {
    const corpId = orgTrimStr(params?.corpId);
    if (!corpId) {
      throw new CoolCommException('请填写企业 ID（corpid）');
    }
    if (!CORP_ID_RE.test(corpId)) {
      throw new CoolCommException(
        'corpid 格式不正确（仅支持字母、数字、下划线和减号，长度 4-64 位）'
      );
    }
    const rootRaw =
      params?.rootParentId === undefined ||
      params?.rootParentId === null ||
      params?.rootParentId === ''
        ? 1
        : Number(params.rootParentId);
    if (!Number.isInteger(rootRaw) || rootRaw <= 0) {
      throw new CoolCommException('根部门 ID 必须为正整数');
    }
    const secretRaw =
      params?.secret === undefined || params?.secret === null
        ? ''
        : String(params.secret).trim();
    if (secretRaw && !SECRET_RE.test(secretRaw)) {
      throw new CoolCommException(
        '通讯录同步 Secret 格式不正确（长度 8-255 位，不能包含空白字符）'
      );
    }

    const row = await this.findConfigRow();
    if (!secretRaw && !(row && row.secret)) {
      throw new CoolCommException('首次保存必须填写通讯录同步 Secret');
    }

    if (!row) {
      await this.configEntity.save({
        corpId,
        secret: secretRaw,
        rootParentId: rootRaw,
      } as any);
    } else {
      row.corpId = corpId;
      row.rootParentId = rootRaw;
      if (secretRaw) row.secret = secretRaw;
      await this.configEntity.save(row);
    }

    this.logger?.info?.(
      `[wecomorg] 更新通讯录同步配置 corpId=${corpId} rootParentId=${rootRaw} secretChanged=${Boolean(
        secretRaw
      )}`
    );
    return this.getConfigView();
  }

  /** 读取写凭据（通讯录同步 Secret，来自页面配置） */
  private async getRawConfig(): Promise<RawSyncConfig> {
    const row = await this.findConfigRow();
    const corpId = orgTrimStr(row?.corpId);
    const secret = orgTrimStr(row?.secret);
    if (!corpId || !secret) {
      throw new CoolCommException(
        '尚未配置企微通讯录同步凭据，请先在「连接配置」中保存 corpid 与通讯录同步 Secret'
      );
    }
    const rootParentId =
      Number(row?.rootParentId) > 0 ? Number(row?.rootParentId) : 1;
    return { corpId, secret, rootParentId };
  }

  /**
   * 读取读凭据（集团自建应用，来自 GroupWecomService）；
   * 缺失或无效时抛出清晰中文错误，不触达企微。
   */
  private async getReadConfig(): Promise<RawReadConfig> {
    let systemCfg: RawReadConfig | null;
    try {
      systemCfg = await this.tryGetSystemAppConfig();
    } catch (e: any) {
      throw new CoolCommException(
        `读取集团自建应用凭据失败：${e?.message || e}`
      );
    }
    if (!systemCfg || !systemCfg.corpId || !systemCfg.secret) {
      throw new CoolCommException(WECOM_ORG_READ_NOT_CONFIGURED_MESSAGE);
    }
    return systemCfg;
  }

  /** 创建写客户端（通讯录同步 Secret，仅用于写；单测可覆盖此方法注入 mock） */
  protected createClient(cfg: RawSyncConfig): WecomOrgClient {
    return new WecomOrgClient({
      corpId: cfg.corpId,
      secret: cfg.secret,
      sleepMs: 200,
      warn: msg => this.logger?.warn?.(msg),
    });
  }

  /** 创建读客户端（集团自建应用，仅用于读；单测可覆盖此方法注入 mock） */
  protected createReadClient(cfg: RawReadConfig): WecomOrgClient {
    return new WecomOrgClient({
      corpId: cfg.corpId,
      secret: cfg.secret,
      sleepMs: 200,
      warn: msg => this.logger?.warn?.(msg),
    });
  }

  /**
   * 创建读写分离的通讯录客户端代理：读走自建应用，写走通讯录同步 Secret。
   * 单测可直接覆盖此方法注入假客户端。
   */
  protected createDirectoryClient(
    writeCfg: RawSyncConfig,
    readCfg: RawReadConfig
  ): WecomOrgReadWriteClient {
    return new WecomOrgReadWriteClient(
      this.createReadClient(readCfg),
      this.createClient(writeCfg)
    );
  }

  /**
   * 测试连接：
   * - 写凭据 gettoken（验证通讯录同步 Secret 有效）；
   * - 读凭据 gettoken + department/list（验证集团自建应用可读通讯录）。
   * 两项分别校验并返回各自结果，保留现有 ok/corpId/rootParentId/
   * departmentCount/rootParentFound/message/errcode/errmsg 字段兼容。
   */
  async testConnection() {
    const cfg = await this.getRawConfig();
    const readCfg = await this.getReadConfig();
    const writeClient = this.createClient(cfg);
    const readClient = this.createReadClient(readCfg);

    let writeOk = false;
    let writeErrcode: any;
    let writeErrmsg = '';
    try {
      await writeClient.getToken();
      writeOk = true;
    } catch (e: any) {
      const detail = errorDetail(e);
      writeErrcode = detail.errcode;
      writeErrmsg = detail.errmsg;
    }

    let readOk = false;
    let readErrcode: any;
    let readErrmsg = '';
    let depts: any[] = [];
    try {
      await readClient.getToken();
      depts = await readClient.listDepartments();
      readOk = true;
    } catch (e: any) {
      const detail = errorDetail(e);
      readErrcode = detail.errcode;
      readErrmsg = detail.errmsg;
    }

    const rootParentFound = readOk
      ? depts.some(d => Number(d.id) === Number(cfg.rootParentId))
      : false;
    const writeMessage = writeOk
      ? '通讯录同步 Secret 校验成功（写入凭据可用）'
      : `通讯录同步 Secret 校验失败：errcode=${writeErrcode} ${writeErrmsg}`;
    const readMessage = readOk
      ? rootParentFound
        ? `自建应用读取成功，读取到 ${depts.length} 个部门`
        : `自建应用读取成功，读取到 ${depts.length} 个部门；但未找到配置的根部门（ID=${cfg.rootParentId}），请核对根部门 ID`
      : `自建应用读取失败：errcode=${readErrcode} ${readErrmsg}（请确认自建应用可见范围覆盖根部门且有通讯录读取权限）`;

    const ok = writeOk && readOk;
    let message: string;
    let errcode: any;
    let errmsg: string;
    if (ok) {
      message = rootParentFound
        ? `连接成功，读取到 ${depts.length} 个部门`
        : `连接成功，读取到 ${depts.length} 个部门；但未找到配置的根部门（ID=${cfg.rootParentId}），请核对根部门 ID`;
    } else if (!writeOk) {
      message = writeMessage;
      errcode = writeErrcode;
      errmsg = writeErrmsg;
    } else {
      message = readMessage;
      errcode = readErrcode;
      errmsg = readErrmsg;
    }

    const result: any = {
      ok,
      corpId: cfg.corpId,
      rootParentId: cfg.rootParentId,
      departmentCount: depts.length,
      rootParentFound,
      writeOk,
      writeMessage,
      readOk,
      readMessage,
      message,
    };
    if (!writeOk) {
      result.writeErrcode = writeErrcode;
      result.writeErrmsg = writeErrmsg;
    }
    if (!readOk) {
      result.readErrcode = readErrcode;
      result.readErrmsg = readErrmsg;
    }
    if (!ok) {
      result.errcode = errcode;
      result.errmsg = errmsg;
    }
    return result;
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
    const readCfg = await this.getReadConfig();
    const model = await this.modelService.loadModel();
    const client = this.createDirectoryClient(cfg, readCfg);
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
      const readCfg = await this.getReadConfig();
      const operator = this.getOperator();
      const log = await this.createRunningLog('SYNC', operator);
      const logId = Number(log.id);
      this.activeLogId = logId;
      this.activePromise = this.executeTask('SYNC', logId, cfg, readCfg).finally(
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

  /** 危险操作：清理上次错导的扁平数据，需请求体 confirm === '清理' */
  async cleanup(params: any = {}) {
    if (orgTrimStr(params?.confirm) !== '清理') {
      throw new CoolCommException('请输入「清理」确认后，方可执行清理操作');
    }
    if (this.activeLogId !== null) {
      throw new CoolCommException(
        '已有同步/清理任务正在运行，请等待完成后再试'
      );
    }
    this.activeLogId = -1;
    try {
      await this.assertIdle();
      const cfg = await this.getRawConfig();
      const readCfg = await this.getReadConfig();
      const operator = this.getOperator();
      const log = await this.createRunningLog('CLEANUP', operator);
      const logId = Number(log.id);
      this.activeLogId = logId;
      this.activePromise = this.executeTask(
        'CLEANUP',
        logId,
        cfg,
        readCfg
      ).finally(() => {
        if (this.activeLogId === logId) this.activeLogId = null;
      });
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
    cfg: RawSyncConfig,
    readCfg: RawReadConfig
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
      const client = this.createDirectoryClient(cfg, readCfg);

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
