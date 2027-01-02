import { Provide, Inject, Logger } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel, InjectDataSource } from '@midwayjs/typeorm';
import { Repository, QueryRunner, DataSource } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { randomUUID } from 'crypto';
import * as dayjs from 'dayjs';
import { ItemCodeCodeEntity } from '../../../itemcode/entity/code';
import { ItemCodeClaimEntity } from '../../../itemcode/entity/claim';
import { ProductProductEntity } from '../../../product/entity/product';
import { ProductPointEntity } from '../../../product/entity/point';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { UserExpertEntity } from '../../../user/entity/expert';
import { ItemCodeBatchService } from '../../../itemcode/service/batch';
import { ItemcodeVerifyLogService } from '../../../itemcode/service/veritylog';
import {
  UserAccountService,
  ClaimBlockError,
} from '../../../user/service/account';
import { ConfConfService } from '../../../globalConf/service/conf';
import {
  ClaimRequestSchema,
  InspectRequestSchema,
  VerifyRequestSchema,
  ClaimQuerySchema,
  ClaimRequest,
  ClaimResult,
  VerifyResult,
  ClaimStatus,
} from '../../open_mall_contract';
import {
  openError,
  parseOpenInput,
  OpenCredential,
  brandAllowed,
} from '../../open_error';

/**
 * 商城开放通道码服务：inspect / verify / claim / claim.get
 * 数据范围恒等于凭据品牌；错误一律抛 OpenChannelError，由 open controller 直写契约错误体
 */
@Provide()
export class MallOpenCodeService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ItemCodeClaimEntity)
  itemCodeClaimEntity: Repository<ItemCodeClaimEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  itemcodeVerifyLogService: ItemcodeVerifyLogService;

  @Inject()
  userAccountService: UserAccountService;

  @Inject()
  confConfService: ConfConfService;

  @Logger()
  logger: ILogger;

  /** 统一时间格式（契约 SOURCE_TIME_PATTERN：'YYYY-MM-DD HH:mm:ss'） */
  private formatTime(d: Date | string | null | undefined): string | null {
    if (!d) return null;
    return (dayjs as any)(d).format('YYYY-MM-DD HH:mm:ss');
  }

  /**
   * 解密码（404 语义：解密失败/码格式非法一律 NOT_FOUND，不泄露内部细节）
   */
  private decrypt(codeEncrypted: string): string {
    try {
      return this.itemCodeBatchService.decryptCode(codeEncrypted);
    } catch (e) {
      throw openError(404, 'NOT_FOUND', '码不存在');
    }
  }

  /**
   * code.inspect：只解密查品牌（枢纽品牌路由用）。
   * 不写验真流水、不触发预警、不按凭据品牌过滤（路由依赖全量返回，仅暴露品牌两字段）
   */
  async inspect(params: unknown, credential: OpenCredential) {
    const { code } = parseOpenInput(InspectRequestSchema, params);
    const codeValue = this.decrypt(code);
    const codeInfo = await this.itemCodeCodeEntity.findOneBy({
      codeValue,
    });
    if (!codeInfo || codeInfo.brandId == null) {
      throw openError(404, 'NOT_FOUND', '码不存在');
    }
    // 码行冗余品牌名为空时兜底查品牌表
    let brandName = codeInfo.brandName ?? null;
    if (!brandName) {
      const brand = await this.brandBrandEntity.findOneBy({
        id: codeInfo.brandId,
      });
      brandName = brand?.name ?? null;
    }
    return { brandId: codeInfo.brandId, brandName: brandName ?? '' };
  }

  /**
   * code.verify：复用 verifyCode（写验真流水 + 窜货预警，userId 空=无身份快照），
   * 裁剪为契约 VerifyResult。凭据品牌不符的码在进入验真前即拒绝（不触碰他品牌数据）
   */
  async verify(params: unknown, credential: OpenCredential) {
    const { code, latitude, longitude } = parseOpenInput(
      VerifyRequestSchema,
      params
    );
    const codeValue = this.decrypt(code);
    const codeInfo = await this.itemCodeCodeEntity.findOneBy({
      codeValue,
    });
    if (!codeInfo || codeInfo.brandId == null) {
      throw openError(404, 'NOT_FOUND', '码不存在');
    }
    if (!brandAllowed(credential.brandIds, codeInfo.brandId)) {
      throw openError(403, 'BRAND_MISMATCH', '码的品牌与凭据不匹配');
    }

    let result: Record<string, any>;
    try {
      result = (await this.itemcodeVerifyLogService.verifyCode(
        code,
        latitude != null && longitude != null
          ? { latitude, longitude }
          : undefined
      )) as Record<string, any>;
    } catch (e) {
      // verifyCode 的业务异常（CoolCommException）映射为契约错误
      if (e instanceof CoolCommException) {
        const msg = e.message || '';
        if (msg.includes('未找到') || msg.includes('解密')) {
          throw openError(404, 'NOT_FOUND', '码不存在');
        }
        if (msg.includes('已失效')) {
          // 未收箱未激活的码：验真无法给出产品结果，按过期语义拒绝
          throw openError(409, 'EXPIRED', msg);
        }
        if (msg.includes('不存在')) {
          throw openError(404, 'NOT_FOUND', msg);
        }
        this.logger.error(`[开放通道] verify 未映射异常: ${msg}`);
        throw openError(500, 'INTERNAL_ERROR', '验真失败');
      }
      throw e;
    }

    // canClaim 归一：已领取 / 质量问题 / 收货异常挂起 / 超积分期限 不可领取
    const isSold = codeInfo.isSold === 1;
    const isQualityIssue = codeInfo.isQualityIssue === 1;
    const exceptionPending = codeInfo.exceptionPending === 1;
    const expired = await this.confConfService.isProductCodeExpired({
      bindTime: codeInfo.bindTime,
      createTime: codeInfo.createTime,
    });
    let claimBlockReason: string | null = null;
    if (isSold) {
      claimBlockReason = '该产品积分已被领取';
    } else if (isQualityIssue) {
      claimBlockReason = '该产品存在质量问题';
    } else if (exceptionPending) {
      claimBlockReason = '该产品码处于收货异常挂起状态';
    } else if (expired) {
      claimBlockReason = '已超过积分领取期限';
    }

    const verifyResult: VerifyResult = {
      code: result.code,
      productId: result.productId ?? null,
      productName: result.productName ?? null,
      brandId: result.brandId,
      brandName: result.brandName ?? null,
      verifyTime: this.formatTime(result.verifyTime) as string,
      canClaim: claimBlockReason === null,
      claimBlockReason,
      buyPoint: result.buyPoint ?? 0,
      salePoint: result.salePoint ?? 0,
      activeBuyPoint: result.activeBuyPoint ?? 0,
      activeSalePoint: result.activeSalePoint ?? 0,
      isInActive: !!result.isInActive,
      isSold,
      isQualityIssue,
      isEcommerce: !!result.isEcommerce,
      currentDealerId: result.currentDealerId ?? null,
      currentDealerName: result.currentDealerName ?? null,
      batchNo: result.batchNo ?? null,
      inspectionReports: (result.inspectionReports || [])
        .map((r: any) => (typeof r === 'string' ? r : r?.url))
        .filter(Boolean),
    };
    return verifyResult;
  }

  /**
   * code.claim：幂等核销。事务外快速失败（解密/品牌/幂等键/已售/过期），
   * 权威判定在 claimCodeInTx（SERIALIZABLE + 原行锁）内
   */
  async claim(params: unknown, credential: OpenCredential) {
    const body = parseOpenInput(ClaimRequestSchema, params);
    const codeValue = this.decrypt(body.code);

    // 幂等键快速通道：已存在的同键请求直接返回原核销结果（不进事务）
    const existed = await this.itemCodeClaimEntity.findOneBy({
      claimRequestId: body.claimRequestId,
    });
    if (existed) {
      if (existed.codeValue !== codeValue) {
        // 同一幂等键不得串用到别的码上
        throw openError(422, 'CLAIM_REQUEST_MISMATCH', '该幂等键已用于其他码');
      }
      if (!brandAllowed(credential.brandIds, existed.brandId)) {
        throw openError(403, 'BRAND_MISMATCH', '码的品牌与凭据不匹配');
      }
      // 绑店两字段取码行当前值：幂等重入同样返回现值，不回溯核销时刻历史
      const codeInfo = await this.itemCodeCodeEntity.findOneBy({
        codeValue,
      });
      return this.toClaimResult(
        existed,
        existed.points,
        existed.expertBonus ?? null,
        codeInfo ?? null
      );
    }

    // 无锁快速失败（权威复查在锁内）
    const codeInfo = await this.itemCodeCodeEntity.findOneBy({
      codeValue,
    });
    if (!codeInfo || codeInfo.brandId == null) {
      throw openError(404, 'NOT_FOUND', '码不存在');
    }
    if (!brandAllowed(credential.brandIds, codeInfo.brandId)) {
      throw openError(403, 'BRAND_MISMATCH', '码的品牌与凭据不匹配');
    }
    if (codeInfo.isSold === 1) {
      throw openError(409, 'ALREADY_SOLD', '该产品积分已被领取');
    }
    if (
      await this.confConfService.isProductCodeExpired({
        bindTime: codeInfo.bindTime,
        createTime: codeInfo.createTime,
      })
    ) {
      throw openError(409, 'EXPIRED', '该产品码已超过积分期限');
    }

    // 积分与应发美容师奖励预计算（产品/活动积分在锁外读，productId 不随核销变化）
    const product = await this.productProductEntity.findOneBy({
      id: codeInfo.productId,
    });
    if (!product) {
      throw openError(404, 'NOT_FOUND', '产品不存在');
    }
    const productPoint = await this.productPointEntity.findOneBy({
      productId: codeInfo.productId,
      status: 1,
    });
    const buyPoint = productPoint?.buyPoint ?? product.buyPoint ?? 0;
    const salePoint = productPoint?.salePoint ?? product.salePoint ?? 0;

    // 应发美容师销售积分凭证：电商产品 + 传入绑定美容师才产生；一物一码只留凭证，商城按凭证入账
    let expertBonus: ItemCodeClaimEntity['expertBonus'] = null;
    const boundExpertId = Number(body.boundExpertExternalId);
    if (
      product.isEcommerce === 1 &&
      Number.isInteger(boundExpertId) &&
      boundExpertId > 0
    ) {
      const expert = await this.userExpertEntity.findOneBy({
        id: boundExpertId,
      });
      if (expert) {
        expertBonus = {
          expertExternalId: expert.id,
          phone: expert.phone || body.phone,
          amount: salePoint,
          voucherId: `v_${randomUUID().replace(/-/g, '')}`,
        };
      } else {
        this.logger.warn(
          `[开放通道] claim 绑定美容师不存在，跳过应发明细: expertExternalId=${body.boundExpertExternalId} code=${codeValue}`
        );
      }
    }

    const claimRow = await this.inSerializableTx(queryRunner =>
      this.claimCodeInTx(
        {
          body,
          codeValue,
          points: buyPoint,
          productId: codeInfo.productId,
          expertBonus,
          credentialBrandIds: credential.brandIds,
        },
        queryRunner
      )
    );
    return this.toClaimResult(
      claimRow,
      claimRow.points,
      claimRow.expertBonus ?? null,
      // 核销事务不改动两字段（writeOffCodeInTx 只写 isSold/soldTime/buyerId），
      // 事务前的码行读数即当前值
      codeInfo
    );
  }

  /**
   * SERIALIZABLE 事务包装。不用 @CoolTransaction：其切面 catch 后统一重抛
   * CoolCommException(error.message)，会吞掉 OpenChannelError 的 status/code，
   * 破坏开放通道的契约错误语义（409/403/404 → 全变 500）
   */
  private async inSerializableTx<T>(
    work: (queryRunner: QueryRunner) => Promise<T>
  ): Promise<T> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('SERIALIZABLE');
    try {
      const data = await work(queryRunner);
      await queryRunner.commitTransaction();
      return data;
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e; // 保类型：OpenChannelError 原样抛出
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * 商城核销事务（核销段，定制方案 §6.3）：复用会员端同一把 item_code 行锁。
   * 幂等键/同码冲突的权威判定在锁内，防并发双花
   */
  async claimCodeInTx(
    {
      body,
      codeValue,
      points,
      productId,
      expertBonus,
      credentialBrandIds,
    }: {
      body: ClaimRequest;
      codeValue: string;
      points: number;
      productId: number;
      expertBonus: ItemCodeClaimEntity['expertBonus'];
      credentialBrandIds: string[];
    },
    queryRunner?: QueryRunner
  ): Promise<ItemCodeClaimEntity> {
    // 锁码：与会员端领取复用同一把锁
    let locked: ItemCodeCodeEntity;
    try {
      locked = await this.userAccountService.lockCodeForClaim(
        queryRunner,
        codeValue
      );
    } catch (e) {
      if (e instanceof CoolCommException) {
        throw openError(404, 'NOT_FOUND', '码不存在');
      }
      throw e;
    }

    // 品牌权威校验（锁内；'*' 通配全部授权品牌）
    if (!brandAllowed(credentialBrandIds, locked.brandId)) {
      throw openError(403, 'BRAND_MISMATCH', '码的品牌与凭据不匹配');
    }

    // 幂等键权威复查（并发同键同码：后到者在此读到先到者已插入的行 → 幂等返回）
    const row = await queryRunner.manager.findOne(ItemCodeClaimEntity, {
      where: { claimRequestId: body.claimRequestId },
    });
    if (row) {
      if (row.codeValue !== codeValue) {
        throw openError(422, 'CLAIM_REQUEST_MISMATCH', '该幂等键已用于其他码');
      }
      // 锁内读到同键同码已有核销：直接幂等返回（claimRow 即该行）
      return row;
    }

    // 同码已核销判定（mall 渠道区分同/异会员；member 渠道不跨渠道比较 memberRef）
    const existing = await queryRunner.manager.findOne(ItemCodeClaimEntity, {
      where: { codeValue, status: 'CLAIMED' },
      order: { id: 'DESC' },
    });
    if (existing && existing.channel === 'mall') {
      if (existing.memberRef === body.memberRef) {
        throw openError(409, 'ALREADY_SOLD', '该码已被当前会员领取');
      }
      throw openError(409, 'CLAIMED_BY_OTHER', '该码已被其他会员领取');
    }
    if (existing) {
      throw openError(409, 'ALREADY_SOLD', '该码已被领取');
    }

    // 锁内权威复查（异常挂起/质量问题/兜底 isSold），机器码映射 409 冲突码
    try {
      await this.userAccountService.recheckCodeClaimable(locked);
    } catch (e) {
      if (e instanceof ClaimBlockError) {
        throw openError(409, e.blockCode, e.message);
      }
      throw e;
    }

    // 核销写：置已售+扣库存+拆箱+售出快照+核销流水（商城路径无本地用户，buyerId=null）
    return await this.userAccountService.writeOffCodeInTx(queryRunner, locked, {
      channel: 'mall',
      buyerUserId: null,
      operatorName: '商城核销',
      claim: {
        claimId: `c_${randomUUID().replace(/-/g, '')}`,
        claimRequestId: body.claimRequestId,
        memberRef: body.memberRef,
        phone: body.phone,
        points,
        productId,
        expertBonus,
      },
    });
  }

  /**
   * code.claim.get：按幂等键或 claimId 查核销流水（补发与对账）。
   * 非本品牌流水按 404 处理，不泄露存在性
   */
  async claimGet(query: Record<string, any>, credential: OpenCredential) {
    const parsed = parseOpenInput(ClaimQuerySchema, {
      claimRequestId: query.claimRequestId || undefined,
      claimId: query.claimId || undefined,
    });
    const row = await this.itemCodeClaimEntity.findOneBy(
      parsed.claimRequestId
        ? { claimRequestId: parsed.claimRequestId }
        : { claimId: parsed.claimId }
    );
    if (!row || !brandAllowed(credential.brandIds, row.brandId)) {
      throw openError(404, 'NOT_FOUND', '核销记录不存在');
    }
    const status: ClaimStatus = {
      claimId: row.claimId,
      status: row.status === 'REVOKED' ? 'REVOKED' : 'CLAIMED',
      points: row.points,
      productId: row.productId ?? null,
      claimRequestId: row.claimRequestId ?? null,
      memberRef: row.memberRef ?? null,
      phone: row.phone ?? null,
      claimedAt: this.formatTime(row.createTime),
      revokedAt: row.revokedAt ? this.formatTime(row.revokedAt) : null,
      revokeReason: row.revokeReason ?? null,
    };
    return status;
  }

  /**
   * 契约 ClaimResult 组装。
   * soldAt 取核销行的 createTime（核销即售出登记时刻；幂等重试返回恒定值）。
   * currentDealerId / isInStore（G6 扫码绑店补字段，2026-12-11 契约）取码行当前值，
   * 不回溯核销时刻历史——调用方保证传入请求时刻的码行读数（fresh=事务前读数，
   * 幂等 existed=现读）；码行缺失时兜底 null/false
   */
  private toClaimResult(
    row: ItemCodeClaimEntity,
    points: number,
    expertBonus: ItemCodeClaimEntity['expertBonus'],
    codeInfo: Pick<ItemCodeCodeEntity, 'currentDealerId' | 'isInStore'> | null
  ): ClaimResult {
    return {
      claimId: row.claimId,
      brandId: row.brandId,
      points: points ?? row.points,
      productId: row.productId ?? null,
      soldAt: this.formatTime(row.createTime),
      expertBonus: expertBonus ?? null,
      currentDealerId: codeInfo?.currentDealerId ?? null,
      isInStore: codeInfo?.isInStore === 1,
    };
  }
}
