import { Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { Context } from '@midwayjs/koa';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { WecomOrgSyncConfigEntity } from '../entity/config';
import { WecomOrgSyncLogEntity } from '../entity/log';
import { WecomOrgDeptMapEntity } from '../entity/dept_map';
import { WecomOrgModelService } from './model_service';
import { createDeptMapAdapter } from './dept_map';
import { WecomOrgBackfillService } from './backfill';
import {
  DEPT_NAME_MAX,
  OrgModel,
  collectDeptRenames,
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
import { OrgProjectionService } from './projection';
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

  @InjectEntityModel(WecomOrgDeptMapEntity)
  deptMapEntity: Repository<WecomOrgDeptMapEntity>;

  @Inject()
  modelService: WecomOrgModelService;

  @Inject()
  wecomOrgBackfillService: WecomOrgBackfillService;

  @Inject()
  groupWecomService: GroupWecomService;

  @Inject()
  orgProjectionService: OrgProjectionService;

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

  /** 企微部门 id 映射适配器（单测未注入仓库时缺省 no-op） */
  private buildDeptMapAdapter() {
    if (!this.deptMapEntity) return undefined;
    return createDeptMapAdapter(this.deptMapEntity);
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

  /**
   * 解析预览/同步可选参数：
   * - brandId：品牌 id，正整数；不传=全部品牌
   * - mountParentId：本次挂载的企微父部门 id，正整数；不传=回落配置 rootParentId
   */
  private parseSyncOptions(params: any = {}): {
    brandId: number | null;
    mountParentId: number | null;
  } {
    const pickPositiveInt = (raw: any, label: string): number | null => {
      if (raw === undefined || raw === null || raw === '') return null;
      const n = Number(raw);
      if (!Number.isInteger(n) || n <= 0) {
        throw new CoolCommException(`${label} 必须为正整数`);
      }
      return n;
    };
    return {
      brandId: pickPositiveInt(params?.brandId, '品牌 ID'),
      mountParentId: pickPositiveInt(params?.mountParentId, '挂载企微节点 ID'),
    };
  }

  /** 显式指定 mountParentId 时校验该部门存在（用读凭据拉部门列表） */
  private async assertMountParentExists(
    client: any,
    mountParentId: number,
    cfgRootParentId: number
  ): Promise<void> {
    const depts = await client.listDepartments();
    const found = depts.some(
      (d: any) => Number(d.id) === Number(mountParentId)
    );
    if (!found) {
      throw new CoolCommException(
        `挂载企微节点 ID=${mountParentId} 不存在或无读取权限（当前配置根部门为 ${cfgRootParentId}，请确认自建应用可见范围覆盖该部门）`
      );
    }
  }

  /** 品牌筛选无命中部门时的统一中文提示 */
  private assertBrandMatched(model: OrgModel, brandId: number | null): void {
    if (brandId && model.brandMatchedCount === 0) {
      throw new CoolCommException(
        `所选品牌（ID=${brandId}）下未找到匹配的经销商/门店部门，请确认经销商品牌配置或改选其它品牌`
      );
    }
  }

  /** 实时读企微 + 模型，计算差异计划（不改任何数据） */
  async preview(params: any = {}) {
    if (this.activeLogId !== null) {
      throw new CoolCommException(
        '已有同步/清理任务正在运行，请等待完成后再预览'
      );
    }
    await this.assertIdle();
    const opts = this.parseSyncOptions(params);
    const cfg = await this.getRawConfig();
    const readCfg = await this.getReadConfig();
    const mountParentId = opts.mountParentId ?? cfg.rootParentId;
    const model = await this.modelService.loadModel({ brandId: opts.brandId });
    this.assertBrandMatched(model, opts.brandId);
    const client = this.createDirectoryClient(cfg, readCfg);
    if (opts.mountParentId !== null) {
      await this.assertMountParentExists(
        client,
        mountParentId,
        cfg.rootParentId
      );
    }
    const result = await runOrgSync({
      client,
      model,
      rootParentId: mountParentId,
      apply: false,
      sampleLimit: 100,
      deptMap: this.buildDeptMapAdapter(),
    });
    return {
      generatedAt: formatDateTime(),
      rootParentId: cfg.rootParentId,
      mountParentId,
      brandId: opts.brandId,
      model: this.modelSummary(model),
      deptRenames: collectDeptRenames(model.deptInfo),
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
    operator: OperatorInfo,
    meta: any = {}
  ): Promise<WecomOrgSyncLogEntity> {
    const now = formatDateTime();
    const saved = await this.logEntity.save({
      type,
      status: 'RUNNING',
      operatorId: operator.operatorId,
      operatorName: operator.operatorName,
      summary: {
        kind: type === 'CLEANUP' ? 'cleanup' : 'sync',
        ...meta,
        progress: { phase: 'starting', message: '任务已启动' },
      },
      errors: [],
      startedAt: now,
      finishedAt: null,
    } as any);
    return saved;
  }

  /** 启动后台异步同步任务：立即返回 logId，同时间仅允许一个任务运行 */
  async sync(params: any = {}) {
    if (this.activeLogId !== null) {
      throw new CoolCommException(
        '已有同步/清理任务正在运行，请等待完成后再试'
      );
    }
    const opts = this.parseSyncOptions(params);
    // 同步预占，防止并发请求同时通过空闲检查
    this.activeLogId = -1;
    try {
      await this.assertIdle();
      const cfg = await this.getRawConfig();
      const readCfg = await this.getReadConfig();
      const mountParentId = opts.mountParentId ?? cfg.rootParentId;
      if (opts.mountParentId !== null) {
        const checkClient = this.createDirectoryClient(cfg, readCfg);
        await this.assertMountParentExists(
          checkClient,
          mountParentId,
          cfg.rootParentId
        );
      }
      const operator = this.getOperator();
      const log = await this.createRunningLog('SYNC', operator, {
        brandId: opts.brandId,
        mountParentId,
        rootParentId: cfg.rootParentId,
      });
      const logId = Number(log.id);
      this.activeLogId = logId;
      this.activePromise = this.executeTask('SYNC', logId, cfg, readCfg, {
        ...opts,
        mountParentId,
      }).finally(() => {
        if (this.activeLogId === logId) this.activeLogId = null;
      });
      return { logId, status: 'RUNNING', brandId: opts.brandId, mountParentId };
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
    readCfg: RawReadConfig,
    opts: {
      brandId?: number | null;
      mountParentId?: number | null;
    } = {}
  ): Promise<void> {
    let finalStatus: 'SUCCESS' | 'PARTIAL' | 'FAILED' = 'FAILED';
    const brandId = opts.brandId ?? null;
    const mountParentId = opts.mountParentId ?? cfg.rootParentId;
    let summary: any = {
      kind: type === 'CLEANUP' ? 'cleanup' : 'sync',
      progress: { phase: 'starting', message: '任务已启动' },
    };
    if (type === 'SYNC') {
      summary.brandId = brandId;
      summary.mountParentId = mountParentId;
      summary.rootParentId = cfg.rootParentId;
    }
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
      const model = await this.modelService.loadModel({ brandId });
      if (type === 'SYNC') this.assertBrandMatched(model, brandId);
      const client = this.createDirectoryClient(cfg, readCfg);

      if (type === 'CLEANUP') {
        const result = await runOrgCleanup({
          client,
          model,
          rootParentId: cfg.rootParentId,
          apply: true,
          yes: true,
          deptMap: this.buildDeptMapAdapter(),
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
        const memberBackfiller = this.wecomOrgBackfillService
          ? this.wecomOrgBackfillService.createMemberBackfiller(model)
          : undefined;
        const result = await runOrgSync({
          client,
          model,
          rootParentId: mountParentId,
          apply: true,
          deptMap: this.buildDeptMapAdapter(),
          onMemberSynced: memberBackfiller,
          onProgress: persistProgress,
        });
        summary = {
          kind: 'sync',
          brandId,
          mountParentId,
          rootParentId: cfg.rootParentId,
          model: this.modelSummary(model),
          deptRenames: collectDeptRenames(model.deptInfo),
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

    // 同步/清理完成后主动触发一次组织人员投影（增量；失败不影响同步结果）
    if (finalStatus !== 'FAILED') {
      try {
        await this.orgProjectionService?.triggerAfterOrgSync?.();
      } catch (e: any) {
        this.logger?.warn?.(
          `[wecomorg] 任务 #${logId} 完成后触发组织投影失败（忽略）：${
            e?.message || e
          }`
        );
      }
    }
  }

  /** 等待当前后台任务结束（单测用） */
  async waitForActiveTask(): Promise<void> {
    if (this.activePromise) {
      await this.activePromise;
    }
  }

  // ==================== 企微组织管理 ====================

  /**
   * 读取企微组织树（读凭据：集团自建应用）
   * 仅返回自建应用可见范围内部门；同时返回配置根部门与受保护节点信息。
   */
  async getWecomTree() {
    const readCfg = await this.getReadConfig();
    const row = await this.findConfigRow();
    const rootParentId =
      Number(row?.rootParentId) > 0 ? Number(row?.rootParentId) : 1;
    const readClient = this.createReadClient(readCfg);
    const depts = await readClient.listDepartments();

    // 成员数（可选信息，读取失败不影响组织树返回）
    const memberCountById = new Map<number, number>();
    try {
      const users = await readClient.listUsers();
      for (const u of users) {
        const ids = Array.isArray(u.department) ? u.department.map(Number) : [];
        for (const id of ids) {
          memberCountById.set(id, (memberCountById.get(id) || 0) + 1);
        }
      }
    } catch (e: any) {
      this.logger?.warn?.(
        `[wecomorg] 读取企微成员数失败（忽略）：${e?.message || e}`
      );
    }

    const nodeMap = new Map<number, any>();
    for (const d of depts) {
      const id = Number(d.id);
      nodeMap.set(id, {
        id,
        name: orgTrimStr(d.name),
        parentid: Number(d.parentid),
        order:
          d.order === undefined || d.order === null ? null : Number(d.order),
        memberCount: memberCountById.get(id) || 0,
        children: [],
      });
    }
    const nodes = [...nodeMap.values()].sort((a, b) => {
      const ao = a.order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.order ?? Number.MAX_SAFE_INTEGER;
      return ao !== bo ? ao - bo : a.id - b.id;
    });
    const tree: any[] = [];
    for (const node of nodes) {
      const parent = nodeMap.get(node.parentid);
      if (parent && parent.id !== node.id) parent.children.push(node);
      else tree.push(node);
    }
    return {
      rootParentId,
      rootParentFound: nodeMap.has(rootParentId),
      total: nodeMap.size,
      tree,
      protectedIds: Array.from(new Set([1, rootParentId])),
      notice: '仅显示自建应用可见范围内部门，需覆盖根部门才能看全',
    };
  }

  /** 新建企微部门（写凭据：通讯录同步 Secret；名称/上级校验后调用 department/create） */
  async createDepartment(params: any = {}) {
    const name = orgTrimStr(params?.name);
    if (!name) {
      throw new CoolCommException('部门名称不能为空');
    }
    if (name.length > DEPT_NAME_MAX) {
      throw new CoolCommException(
        `部门名称长度不能超过 ${DEPT_NAME_MAX} 个字符（当前 ${name.length} 个字符）`
      );
    }
    if (/[\\/:*?"<>|，]/.test(name)) {
      throw new CoolCommException(
        '部门名称不能包含以下特殊字符：\\ / : * ? " < > | ，'
      );
    }
    if (/[\r\n\t]/.test(name)) {
      throw new CoolCommException('部门名称不能包含换行或制表符');
    }
    const parentRaw = params?.parentid;
    const parentid = Number(parentRaw);
    if (
      parentRaw === undefined ||
      parentRaw === null ||
      parentRaw === '' ||
      !Number.isInteger(parentid) ||
      parentid <= 0
    ) {
      throw new CoolCommException('上级部门 ID 必须为正整数');
    }
    let order: number | undefined;
    if (
      params?.order !== undefined &&
      params?.order !== null &&
      params?.order !== ''
    ) {
      const o = Number(params.order);
      if (!Number.isInteger(o) || o < 0) {
        throw new CoolCommException('排序号必须为非负整数');
      }
      order = o;
    }

    const readCfg = await this.getReadConfig();
    const readClient = this.createReadClient(readCfg);
    const depts = await readClient.listDepartments();
    if (!depts.some(d => Number(d.id) === parentid)) {
      throw new CoolCommException(
        `上级部门不存在（ID=${parentid}），请确认部门 ID 或自建应用可见范围`
      );
    }

    const cfg = await this.getRawConfig();
    const writeClient = this.createClient(cfg);
    let res: any;
    try {
      res = await writeClient.createDepartment({ name, parentid, order });
    } catch (e: any) {
      const detail = errorDetail(e);
      throw new CoolCommException(
        `创建企微部门失败：errcode=${detail.errcode} ${detail.errmsg}`
      );
    }
    const id = Number(res?.id);
    this.logger?.info?.(
      `[wecomorg] 企微新增部门 id=${id} name=${name} parentid=${parentid}`
    );
    return { id, name, parentid, order: order ?? null };
  }

  /**
   * 批量删除企微部门：
   * - 企微没有部门批量删除 API，预检后用写凭据逐条调用 department/delete；
   * - 禁止删除根部门(id=1)、当前配置 rootParentId、仍有子部门的节点、仍有成员的节点；
   * - 返回逐条结果 {id, ok, errcode?, errmsg?} 与汇总。
   */
  async batchDeleteDepartments(params: any = {}) {
    const rawIds = params?.ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      throw new CoolCommException('请选择要删除的部门');
    }
    const ids: number[] = [];
    for (const raw of rawIds) {
      const n = Number(raw);
      if (!Number.isInteger(n) || n <= 0) {
        throw new CoolCommException(`部门 ID 非法：${raw}`);
      }
      if (!ids.includes(n)) ids.push(n);
    }
    if (ids.length > 200) {
      throw new CoolCommException('单次批量删除部门数量不能超过 200 个');
    }

    const cfg = await this.getRawConfig();
    const readCfg = await this.getReadConfig();
    const readClient = this.createReadClient(readCfg);
    const writeClient = this.createClient(cfg);
    const depts = await readClient.listDepartments();
    const users = await readClient.listUsers();

    const byId = new Map<number, any>(depts.map(d => [Number(d.id), d]));
    const childrenByParent = new Map<number, any[]>();
    for (const d of depts) {
      const pid = Number(d.parentid);
      if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
      (childrenByParent.get(pid) as any[]).push(d);
    }
    const membersByDept = new Map<number, any[]>();
    for (const u of users) {
      const deptIds = Array.isArray(u.department)
        ? u.department.map(Number)
        : [];
      for (const did of deptIds) {
        if (!membersByDept.has(did)) membersByDept.set(did, []);
        (membersByDept.get(did) as any[]).push(u);
      }
    }

    const results: {
      id: number;
      name: string;
      ok: boolean;
      errcode?: any;
      errmsg?: string;
    }[] = [];
    for (const id of ids) {
      const dept = byId.get(id);
      const name = dept ? orgTrimStr(dept.name) : '';
      if (!dept) {
        results.push({
          id,
          name,
          ok: false,
          errcode: 'NOT_FOUND',
          errmsg: '部门不存在或无读取权限',
        });
        continue;
      }
      if (id === 1) {
        results.push({
          id,
          name,
          ok: false,
          errcode: 'PROTECTED',
          errmsg: '根部门（ID=1）禁止删除',
        });
        continue;
      }
      if (id === cfg.rootParentId) {
        results.push({
          id,
          name,
          ok: false,
          errcode: 'PROTECTED',
          errmsg: `当前配置的根部门（ID=${cfg.rootParentId}）禁止删除`,
        });
        continue;
      }
      const children = childrenByParent.get(id) || [];
      if (children.length > 0) {
        results.push({
          id,
          name,
          ok: false,
          errcode: 'HAS_CHILDREN',
          errmsg: `存在 ${children.length} 个子部门（${children
            .slice(0, 5)
            .map(c => `${c.name}#${c.id}`)
            .join('、')}${children.length > 5 ? ' 等' : ''}），请先删除子部门`,
        });
        continue;
      }
      const members = membersByDept.get(id) || [];
      if (members.length > 0) {
        results.push({
          id,
          name,
          ok: false,
          errcode: 'HAS_MEMBERS',
          errmsg: `仍有 ${members.length} 个成员（${members
            .slice(0, 5)
            .map(u => orgTrimStr(u.userid))
            .join(',')}${
            members.length > 5 ? ' 等' : ''
          }），请先迁移或删除成员`,
        });
        continue;
      }
      try {
        await writeClient.deleteDepartment(id);
        results.push({ id, name, ok: true });
      } catch (e: any) {
        const detail = errorDetail(e);
        results.push({
          id,
          name,
          ok: false,
          errcode: detail.errcode,
          errmsg: detail.errmsg,
        });
      }
    }
    const deleted = results.filter(r => r.ok).length;
    const protectedCount = results.filter(
      r =>
        !r.ok &&
        ['PROTECTED', 'HAS_CHILDREN', 'HAS_MEMBERS', 'NOT_FOUND'].includes(
          String(r.errcode)
        )
    ).length;
    this.logger?.info?.(
      `[wecomorg] 企微批量删除部门 请求=${ids.length} 成功=${deleted} 失败=${
        results.length - deleted
      }`
    );
    return {
      results,
      summary: {
        total: results.length,
        deleted,
        failed: results.length - deleted,
        protected: protectedCount,
        skipped: protectedCount,
      },
    };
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
