import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../entity/guide';
import { UserExpertEntity } from '../entity/expert';
import { UserGuidePerformanceRecordEntity } from '../entity/guidePerformanceRecord';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { StaffProvisionService } from '../../staff/service/provision';
import { StaffScopeService } from '../../staff/service/scope';

/*
 * 描述
 */
@Provide()
export class UserGuideService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  userGuidePerformanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @Inject()
  ctx;

  @Inject()
  staffProvisionService: StaffProvisionService;

  @Inject()
  staffScopeService: StaffScopeService;

  async add(param: any) {
    if (Array.isArray(param)) {
      // 数组批量已收口到导入接口（行级校验 + 失败清单），避免无校验直插撞唯一索引
      throw new CoolCommException('批量导入请使用 Excel 导入功能');
    }
    // 先拿到{name,phone}
    const { name, phone, dealerId: inputDealerId } = param;
    const operatorId = this.ctx.admin.userId;
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    const isExpert = await this.userExpertEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExpert) {
      throw new CoolCommException(
        '该号码已经绑定为美容师，用户只能具备一种身份'
      );
    }
    const isExist = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定为美导');
    }

    // 确定 dealerId：优先使用前端传入的，再回退到操作人的
    let dealerId: number;
    if (inputDealerId) {
      dealerId = inputDealerId;
    } else if (operator?.dealerId) {
      dealerId = operator.dealerId;
    } else {
      throw new CoolCommException('缺少经销商信息');
    }

    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealerId,
      },
    });

    if (!dealer) {
      throw new CoolCommException('经销商不存在');
    }

    const guide = await this.userGuideEntity.save({
      name,
      phone,
      dealerName: dealer.name,
      dealerId: dealer.id,
      createType: '人工录入',
      createBy: operator.name,
      status: 1,
      guideCode: this.generateGuideCode(),
    });

    this.coolEventManager.emit('guide.add', guide);
    // 同步预建员工端可关联账号(失败静默,登录时会兜底)
    await this.staffProvisionService.tryProvision(phone);
    return guide;
  }

  async update(param: any): Promise<void> {
    console.log(param);
    // 在变更状态时要同步更新用户的角色

    const user = await this.userInfoEntity.findOne({
      where: {
        identityId: param.id,
      },
    });
    if (user && param.status !== undefined) {
      user.identity = param.status === 1 ? 'guide' : 'user';
      await this.userInfoEntity.save(user);
    }

    return super.update(param);
  }

  async delete(ids: any): Promise<void> {
    // 删除时要同步删除用户的角色
    await this.userInfoEntity.update(
      {
        identityId: In(ids),
      },
      {
        identity: 'user',
        identityId: null,
      }
    );
    return super.delete(ids);
  }

  /**
   * 列表分页（覆写补贴小程序用户关联状态，口径同 expert.page）：
   * - boundUserId/boundUserNickName：identity='guide' 且 identityId 指向本美导的
   *   user_info 记录（与登录挂钩 bindIdentity、记业绩的生效链路一致）；
   * - phoneRegistered：手机号已注册 user_info 但身份未挂到本美导
   *   （导入不发事件/先绑手机后导入等断链形态的信号，供管理端黄标提示）；
   * 按本页手机号一次批量查询，不做 join，避免 user_info 手机号重复导致分页行膨胀。
   */
  async page(query: any, option?: any, connectionName?: any) {
    const result = await super.page(query, option, connectionName);
    const list = result?.list || [];
    if (list.length > 0) {
      const phones = [
        ...new Set(
          list
            .map((item: any) => String(item?.phone ?? '').trim())
            .filter(Boolean)
        ),
      ];
      const users =
        phones.length > 0
          ? await this.userInfoEntity.find({
              where: { phone: In(phones) },
              select: ['id', 'phone', 'nickName', 'identity', 'identityId'],
            })
          : [];
      const byPhone = new Map<string, any[]>();
      for (const u of users) {
        const p = String(u.phone ?? '').trim();
        if (!byPhone.has(p)) {
          byPhone.set(p, []);
        }
        byPhone.get(p)!.push(u);
      }
      for (const item of list) {
        const regs = byPhone.get(String(item?.phone ?? '').trim()) || [];
        // 已关联：美导身份挂在本美导上（identity 条件同时防 expert/guide id 撞号误判）
        const boundUser = regs.find(
          (u: any) =>
            u.identity === 'guide' && Number(u.identityId) === Number(item.id)
        );
        item.boundUserId = boundUser ? Number(boundUser.id) : null;
        item.boundUserNickName = boundUser?.nickName || null;
        // 手机号已注册但身份未挂到本美导
        item.phoneRegistered = !boundUser && regs.length > 0;
      }
      // 关联管理员账号展示(自动供给/人工指认/回填 SQL 的结果,口径同 expert.page)
      const adminIds = list
        .map((item: any) => Number(item.adminUserId))
        .filter(Boolean);
      if (adminIds.length > 0) {
        const admins = await this.baseSysUserEntity.find({
          where: { id: In(adminIds) },
          select: ['id', 'username', 'name', 'phone'],
        });
        const adminMap = new Map(admins.map(a => [a.id, a] as [number, any]));
        for (const item of list) {
          const a = adminMap.get(Number(item.adminUserId));
          item.adminUsername = a?.username || null;
          item.adminName = a?.name || null;
        }
      }
    }
    return result;
  }

  /**
   * 后台人工指认关联管理员账号(优先于自动供给与回填 SQL)
   * 校验管理员手机号与美导档案一致,防错绑;变更后清范围解析缓存即时生效
   */
  async bindAdminUser(id: number, adminUserId: number) {
    const guide = await this.userGuideEntity.findOneBy({ id });
    if (!guide) {
      throw new CoolCommException('美导不存在');
    }
    const admin = await this.baseSysUserEntity.findOneBy({
      id: adminUserId,
      isDeleted: 0,
    });
    if (!admin) {
      throw new CoolCommException('管理员账号不存在');
    }
    if ((admin.phone || '') !== (guide.phone || '')) {
      throw new CoolCommException('该账号手机号与美导档案不一致，不能指认');
    }
    await this.userGuideEntity.update(id, { adminUserId });
    // 60s TTL 短缓存,全清代价可接受,保证指认即时生效
    this.staffScopeService.clearCache();
  }

  /**
   * 解除关联(adminUserId 置 0,与回填 SQL「空值或 0 可回填」口径一致)
   */
  async unbindAdminUser(id: number) {
    const guide = await this.userGuideEntity.findOneBy({ id });
    if (!guide) {
      throw new CoolCommException('美导不存在');
    }
    await this.userGuideEntity.update(id, { adminUserId: 0 });
    this.staffScopeService.clearCache();
  }

  /**
   * 指认弹窗数据:同手机号的启用管理员账号(脱敏,标记当前已关联)
   */
  async bindCandidates(id: number) {
    const guide = await this.userGuideEntity.findOneBy({ id });
    if (!guide?.phone) {
      return [];
    }
    const list = await this.baseSysUserEntity.find({
      where: { phone: guide.phone, isDeleted: 0, status: 1 },
      order: { id: 'ASC' },
    });
    return list.map(a => ({
      id: a.id,
      username: a.username,
      name: a.name || a.nickName,
      dealerName: a.dealerName,
      bound: Number(guide.adminUserId) === a.id,
    }));
  }

  generateGuideCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  /**
   * 批量导入美导（后台 Excel 导入，逐行校验，行级失败收集）
   * - 归属品牌：brandId 必传，整批美导统一归属该品牌（brandId/brandName 落到美导自身）；
   * - 行内校验：姓名/手机号必填、手机号格式、批内手机号/编号重复；
   * - 重复处理（按业务员编号匹配更新）：编号非空且库内存在同编号美导 →
   *   仅更新该美导的 brandId/brandName（其余字段以库内为准不覆盖），计 updatedCount；
   *   编号为空且手机号已存在、或编号未匹配到但手机号被占用 → 拦截进 failList（无编号
   *   无法定位更新目标/编号与库内不一致，静默覆盖有风险）；
   * - 归属：美导均归属总部，导入时统一指定 dealerId=1（不按行匹配经销商）；
   * - 库内校验（新增路径）：美导手机号重复、美容师身份冲突；
   * - 编号为空自动生成（guideCode 有唯一索引，多行空串会撞 ER_DUP_ENTRY 变 500）；
   * - 通过的行入库，失败的行连同原因返回 failList，由前端汇总导出失败清单 Excel。
   * rowNo 由前端按 Excel 行号传入（首行为表头），用于失败清单定位。
   */
  async importGuides(param: { list?: any[]; brandId?: number }) {
    const list = param?.list;
    if (!Array.isArray(list) || list.length === 0) {
      throw new CoolCommException('没有要导入的数据');
    }

    // ===== 归属品牌校验：整批美导必须归属同一品牌，品牌无效则整体拒绝 =====
    const brandId = Number(param?.brandId);
    if (!Number.isFinite(brandId) || brandId <= 0) {
      throw new CoolCommException('请选择导入美导归属的品牌');
    }
    const brand = await this.brandBrandEntity.findOneBy({
      id: brandId,
      isDeleted: 0,
    });
    if (!brand || brand.status !== 1) {
      throw new CoolCommException('所选品牌不存在或已禁用');
    }

    const seenPhones = new Map<string, number>();
    const seenCodes = new Map<string, number>();
    const failList: {
      row: number;
      name: string;
      phone: string;
      reason: string;
    }[] = [];
    const rows: { rowNo: number; data: any }[] = [];

    const fail = (
      rowNo: number,
      name: string,
      phone: string,
      reason: string
    ) => {
      failList.push({ row: rowNo, name, phone, reason });
    };

    // ===== 行内校验 + 规范化 =====
    list.forEach((item: any, i: number) => {
      const rowNo = Number(item?.rowNo) || i + 2;
      const name = String(item?.name ?? '').trim();
      const phone = String(item?.phone ?? '').trim();
      const guideCode = String(item?.guideCode ?? '').trim();

      if (!name) {
        fail(rowNo, name, phone, '姓名不能为空');
        return;
      }
      if (!phone) {
        fail(rowNo, name, phone, '手机号不能为空');
        return;
      }
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        fail(rowNo, name, phone, `手机号格式不正确（${phone}）`);
        return;
      }
      if (seenPhones.has(phone)) {
        fail(rowNo, name, phone, `手机号与第${seenPhones.get(phone)}行重复`);
        return;
      }
      if (guideCode && seenCodes.has(guideCode)) {
        fail(rowNo, name, phone, `编号与第${seenCodes.get(guideCode)}行重复`);
        return;
      }
      seenPhones.set(phone, rowNo);
      if (guideCode) {
        seenCodes.set(guideCode, rowNo);
      }

      rows.push({
        rowNo,
        data: {
          guideCode,
          name,
          phone,
          status: Number(item?.status) === 1 ? 1 : 0,
          createType: String(item?.createType ?? '').trim() || '导入',
          createBy: String(item?.createBy ?? '').trim() || '系统导入',
        },
      });
    });

    // ===== 统一挂总部（美导均归属总部，无需按行匹配经销商）并打上品牌归属 =====
    if (rows.length > 0) {
      const hq = await this.dealerDealerEntity.findOneBy({ id: 1 });
      if (!hq) {
        throw new CoolCommException('总部经销商不存在，无法导入');
      }
      for (const row of rows) {
        row.data.dealerId = hq.id;
        row.data.dealerName = hq.name;
        row.data.brandId = brand.id;
        row.data.brandName = brand.name;
      }
    }

    let validRows: { rowNo: number; data: any }[] = [];
    const updateRows: { id: number; guideCode: string; rowNo: number }[] = [];

    // ===== 库内批量查重 → 编号匹配更新 / 新增 / 冲突拦截（一次批量查询，避免逐行查库） =====
    if (rows.length > 0) {
      const phones = rows.map(r => r.data.phone);
      const codes = rows.map(r => r.data.guideCode).filter(Boolean);
      const [existGuides, existExperts, existCodes] = await Promise.all([
        this.userGuideEntity.find({
          where: { phone: In(phones) },
          select: ['phone'],
        }),
        this.userExpertEntity.find({
          where: { phone: In(phones) },
          select: ['phone'],
        }),
        codes.length
          ? this.userGuideEntity.find({
              where: { guideCode: In(codes) },
              select: ['id', 'guideCode'],
            })
          : Promise.resolve([] as UserGuideEntity[]),
      ]);
      const guidePhones = new Set(existGuides.map(x => x.phone));
      const expertPhones = new Set(existExperts.map(x => x.phone));
      const existByCode = new Map(
        existCodes.map(x => [x.guideCode, x] as [string, UserGuideEntity])
      );

      for (const row of rows) {
        // 按业务员编号匹配到已有美导 → 仅更新品牌字段（其余以库内为准不覆盖）
        const byCode = row.data.guideCode
          ? existByCode.get(row.data.guideCode)
          : null;
        if (byCode) {
          updateRows.push({
            id: byCode.id,
            guideCode: row.data.guideCode,
            rowNo: row.rowNo,
          });
        } else if (guidePhones.has(row.data.phone)) {
          fail(
            row.rowNo,
            row.data.name,
            row.data.phone,
            row.data.guideCode
              ? `编号 ${row.data.guideCode} 库内不存在，且手机号已被绑定为美导（编号与库内不一致，请核对）`
              : '该手机号已被绑定为美导，编号为空无法按编号更新，请补充编号'
          );
        } else if (expertPhones.has(row.data.phone)) {
          fail(
            row.rowNo,
            row.data.name,
            row.data.phone,
            '该手机号已绑定美容师，该用户只能拥有一种身份'
          );
        } else {
          validRows.push(row);
        }
      }

      // ===== 更新落库：只动品牌字段 =====
      for (const u of updateRows) {
        await this.userGuideEntity.update(u.id, {
          brandId: brand.id,
          brandName: brand.name,
        });
      }

      // ===== 新增落库：编号为空自动生成（防多行空串撞 guideCode 唯一索引） =====
      const usedCodes = new Set<string>(seenCodes.keys());
      for (const row of validRows) {
        if (!row.data.guideCode) {
          row.data.guideCode = await this.generateUniqueGuideCode(usedCodes);
        }
        usedCodes.add(row.data.guideCode);
        await this.userGuideEntity.save(row.data);
        // 同步预建员工端可关联账号(失败静默,登录时会兜底;禁用行由供给侧 status 过滤跳过)
        await this.staffProvisionService.tryProvision(row.data.phone);
      }
    }

    return {
      successCount: validRows.length,
      updatedCount: updateRows.length,
      failCount: failList.length,
      failList,
    };
  }

  /**
   * 生成不与库内及本批次重复的美导编号
   */
  private async generateUniqueGuideCode(
    usedCodes: Set<string>
  ): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const code = this.generateGuideCode();
      if (usedCodes.has(code)) {
        continue;
      }
      const exist = await this.userGuideEntity.findOneBy({ guideCode: code });
      if (!exist) {
        return code;
      }
    }
    // 随机 5 次仍冲突（概率极低）时，用时间戳片段兜底保证本批次唯一
    return (
      this.generateGuideCode() + Date.now().toString(36).toUpperCase()
    ).slice(0, 12);
  }

  async getPerformanceRank(params: any) {
    const { start, end, page = 1, pageSize = 10 } = params;
    const query = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .select('record.guideId', 'guideId')
      .addSelect('COUNT(record.guideId)', 'scanCount')
      .where('record.status = :status', { status: 1 });

    // 如果传了 start 和 end 才加时间条件
    if (start && end) {
      query.andWhere('record.createTime BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    return await query
      .groupBy('record.guideId')
      .orderBy('scanCount', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getRawMany();
  }
}
