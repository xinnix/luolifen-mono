import { Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, QueryRunner, In } from 'typeorm';
import { DealerDealerEntity } from '../entity/dealer';
import { BaseSysUserService } from '../../base/service/sys/user';
import { BaseSysRoleService } from '../../base/service/sys/role';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserExpertService } from '../../user/service/expert';
import { UserGuideService } from '../../user/service/guide';

/** 经销商最大层级：0 总部 / 1 地区 / 2 门店 */
const MAX_DEALER_LEVEL = 2;

/**
 * 经销商
 */
@Provide()
export class DealerDealerService extends BaseService {
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  baseSysRoleService: BaseSysRoleService;

  @Inject()
  userExpertService: UserExpertService;

  @Inject()
  userGuideService: UserGuideService;

  /**
   * 重写新增逻辑
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async add(param: any, queryRunner?: QueryRunner): Promise<Object> {
    // 1. 根据 parentId 自动计算 level
    let level = 0;
    if (param.parentId) {
      const parent = await queryRunner.manager.findOne(DealerDealerEntity, {
        where: { id: param.parentId },
      });
      if (parent) {
        level = parent.level + 1;
      }
    }
    // 经销商最多三级
    if (level > MAX_DEALER_LEVEL) {
      throw new CoolCommException(
        '新增失败：该上级下层级将超过三级，经销商最多三级（总部/地区/门店）'
      );
    }

    // 2. 创建用户
    const userId = await this.baseSysUserService.add({
      username: param.phone,
      password: param.phone.substring(5),
      name: param.contact,
      nickName: param.contact,
      phone: param.phone,
      isImport: param.isImport || 0,
      departmentId: 1,
      brandIds: param.brandIds,
      status: 1,
    });

    // 3. 创建经销商
    const dealer = new DealerDealerEntity();
    dealer.name = param.name;
    dealer.level = level; // 自动计算
    dealer.status = param.status || 1;
    dealer.contact = param.contact;
    dealer.province = param.province;
    dealer.city = param.city;
    dealer.district = param.district;
    dealer.address = param.address;
    dealer.detailAddress = param.address;
    dealer.coordinates = param.coordinates;
    dealer.phone = param.phone;
    dealer.parentId = param.parentId;
    dealer.brandIds = param.brandIds;
    dealer.isStore = param.isStore || 0; // 从前端获取，不再自动推断
    dealer.isImport = param.isImport || 0;
    dealer.dealerCode = param.dealerCode;
    dealer.registerCode = await this.generateUniqueRegisterCode();
    const dealerInfo = await queryRunner.manager.save(
      DealerDealerEntity,
      dealer
    );

    // 4. 更新用户信息
    await this.baseSysUserService.update({
      id: userId,
      dealerId: dealerInfo.id,
      dealerName: dealerInfo.name,
    });

    // 5. 根据 isStore 分配角色
    let role = await this.baseSysRoleService.getRoleByLabel('dealer_op');
    if (dealer.isStore === 1) {
      role = await this.baseSysRoleService.getRoleByLabel('store_manager');
    }

    await this.baseSysUserService.updateUserRole({
      id: userId,
      roleIdList: [role.id],
    });

    return { success: true, dealerId: dealerInfo.id };
  }

  async update(param): Promise<void> {
    const { id, ...rest } = param;

    // 1. 如果修改了 parentId，重新计算自身 level，并连锁重算子孙 level
    if (rest.parentId !== undefined) {
      let level = 0;
      if (rest.parentId) {
        const parent = await this.dealerDealerEntity.findOne({
          where: { id: rest.parentId },
        });
        if (parent) {
          level = parent.level + 1;
        }
      }

      // 校验自身：经销商最多三级（0 总部 / 1 地区 / 2 门店）
      if (level > MAX_DEALER_LEVEL) {
        throw new CoolCommException(
          '调整失败：该上级下层级将超过三级，经销商最多三级（总部/地区/门店）'
        );
      }
      rest.level = level;

      // 预计算所有子孙新 level；若任一节点超过三级，立即阻止整个操作（此时尚未写库，
      // 不会留下半成品）。全部合法后再统一写入。
      // BFS 层序保证处理某节点时其 parent 的 level 已算出。
      const levelMap = new Map<number, number>();
      levelMap.set(Number(id), level);
      const descendants = await this.getChildrenDealers(id);
      const pending: { id: number; level: number }[] = [];
      for (const d of descendants) {
        const parentLevel = levelMap.get(d.parentId);
        if (parentLevel === undefined) continue; // 防御：parent 未算出（不应发生）
        const newLevel = parentLevel + 1;
        if (newLevel > MAX_DEALER_LEVEL) {
          throw new CoolCommException(
            `调整失败：子经销商"${d.name}"层级将超过三级，经销商最多三级（总部/地区/门店）`
          );
        }
        levelMap.set(Number(d.id), newLevel);
        if (d.level !== newLevel) {
          pending.push({ id: d.id, level: newLevel });
        }
      }
      for (const p of pending) {
        await this.dealerDealerEntity.update(p.id, { level: p.level });
      }
    }

    // 2. 如果修改了 isStore，更新用户角色
    if (rest.isStore !== undefined) {
      const oldDealer = await this.dealerDealerEntity.findOne({
        where: { id },
      });
      if (oldDealer && oldDealer.isStore !== rest.isStore) {
        const users = await this.baseSysUserEntity.find({
          where: { dealerId: id },
        });

        for (const user of users) {
          const role =
            rest.isStore === 1
              ? await this.baseSysRoleService.getRoleByLabel('store_manager')
              : await this.baseSysRoleService.getRoleByLabel('dealer_op');

          await this.baseSysUserService.updateUserRole({
            id: user.id,
            roleIdList: [role.id],
          });
        }
      }
    }

    // 3. 原有状态同步逻辑：如果状态为不可用，其下属的所有用户应该也更新为不可用
    await this.baseSysUserEntity.update(
      {
        dealerId: id,
      },
      {
        status: rest.status,
      }
    );

    // 更新美导账号状态
    await this.userGuideEntity.update(
      {
        dealerId: id,
      },
      {
        status: rest.status,
      }
    );

    // 产品专家账号
    await this.userExpertEntity.update(
      {
        dealerId: id,
      },
      {
        status: rest.status,
      }
    );

    // 传 { id, ...rest }：让上面重算后的 rest.level 进入提交数据
    // （save 模式下 {...info, ...param} 会用新 level 覆盖库内旧值）
    return super.update({ id, ...rest });
  }

  async delete(ids: any): Promise<void> {
    // 管理员账号
    await this.baseSysUserEntity.update(
      {
        dealerId: In(ids),
      },
      {
        isDeleted: 1,
      }
    );
    // 美导账号
    this.userGuideEntity.update(
      {
        dealerId: In(ids),
      },
      {
        isDeleted: 1,
      }
    );

    // 产品专家账号
    this.userExpertEntity.update(
      {
        dealerId: In(ids),
      },
      {
        isDeleted: 1,
      }
    );

    this.dealerDealerEntity.update(
      {
        id: In(ids),
      },
      {
        isDeleted: 1,
      }
    );
    return;
  }

  /**
   * 生成唯一的6位注册码（数字+字母）
   */
  async generateUniqueRegisterCode(): Promise<string> {
    const characters = 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789'; // 排除易混淆的字符O, 0, I, L
    let registerCode: string;
    let isUnique = false;

    do {
      registerCode = '';
      for (let i = 0; i < 4; i++) {
        registerCode += characters.charAt(
          Math.floor(Math.random() * characters.length)
        );
      }

      // 检查是否已存在
      const existingDealer = await this.dealerDealerEntity.findOne({
        where: { registerCode },
      });

      isUnique = !existingDealer;
    } while (!isUnique);

    return registerCode;
  }

  /**
   * 获取经销商的所有子孙经销商（整棵子树，含地区、门店等各级）
   * BFS 按层批量查询，查询次数 = 树的深度，避免递归 N+1 与栈溢出。
   * @param dealerId 起始经销商ID（不含自身）
   * @returns 子孙经销商扁平列表（完整实体，含 parentId/level/isStore/brandIds）
   */
  async getChildrenDealers(dealerId: number) {
    const result: DealerDealerEntity[] = [];
    const visited = new Set<number>();
    let layer: number[] = [Number(dealerId)];

    while (layer.length > 0) {
      const rows = await this.dealerDealerEntity.find({
        where: { parentId: In(layer), isDeleted: 0 },
      });
      const next: number[] = [];
      for (const r of rows) {
        const cid = Number(r.id);
        if (Number.isFinite(cid) && !visited.has(cid)) {
          visited.add(cid);
          result.push(r);
          next.push(cid);
        }
      }
      layer = next;
    }

    return result;
  }
  /**
   * 根据筛选条件统计一级经销商和门店数量
   */
  async stats(params: { brandId?: number; status?: number; keyWord?: string }) {
    const buildQb = (level1: boolean) => {
      let condition: string;
      if (level1) {
        condition = 'a.isDeleted = 0 AND a.level = 1';
      } else {
        condition = 'a.isDeleted = 0 AND a.isStore = 1';
      }
      const qb = this.dealerDealerEntity
        .createQueryBuilder('a')
        .where(condition);

      const bid = Number(params.brandId);
      if (Number.isFinite(bid) && bid > 0) {
        qb.andWhere(`FIND_IN_SET(${bid}, a.brandIds)`);
      }
      if (params.status !== undefined && params.status !== null) {
        qb.andWhere('a.status = :status', { status: params.status });
      }
      if (params.keyWord) {
        qb.andWhere('(a.name LIKE :kw OR a.dealerCode LIKE :kw)', { kw: `%${params.keyWord}%` });
      }
      return qb;
    };

    const [dealers, stores] = await Promise.all([
      buildQb(true).getCount(),
      buildQb(false).getCount(),
    ]);

    return { dealers, stores };
  }

  async import(param: any) {
    const { data, type } = param;
    const successList: any[] = [];
    const failList: { row: number; name: string; dealerCode: string; reason: string }[] = [];
    const seenDealerCodes = new Set<string>();

    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const rowNumber = i + 2; // Excel 第1行是表头，数据从第2行开始

      // 1. 检查经销商编号是否为空
      if (!item.dealerCode) {
        failList.push({
          row: rowNumber,
          name: item.name || '',
          dealerCode: item.dealerCode || '',
          reason: '经销商编号为空',
        });
        continue;
      }

      // 2. 检查导入批次内 dealerCode 重复
      if (seenDealerCodes.has(item.dealerCode)) {
        failList.push({
          row: rowNumber,
          name: item.name,
          dealerCode: item.dealerCode,
          reason: '导入文件中存在重复的经销商编号',
        });
        continue;
      }

      // 3. 检查数据库中 dealerCode 是否已存在
      const existing = await this.dealerDealerEntity.findOne({
        where: { dealerCode: item.dealerCode },
      });
      if (existing) {
        failList.push({
          row: rowNumber,
          name: item.name,
          dealerCode: item.dealerCode,
          reason: '经销商编号已存在于系统中',
        });
        continue;
      }

      // 4. 门店导入时根据上级 dealerCode 查询上级经销商
      if (type === 'store') {
        if (!item.parentDealerCode) {
          failList.push({
            row: rowNumber,
            name: item.name,
            dealerCode: item.dealerCode,
            reason: '缺少上级经销商编号',
          });
          continue;
        }
        const parent = await this.dealerDealerEntity.findOne({
          where: { dealerCode: item.parentDealerCode },
        });
        if (!parent) {
          failList.push({
            row: rowNumber,
            name: item.name,
            dealerCode: item.dealerCode,
            reason: `上级经销商编号"${item.parentDealerCode}"不存在`,
          });
          continue;
        }
        item.parentId = parent.id;
      }

      // 5. 创建经销商
      item.isImport = 1;
      if (type === 'store') {
        item.isStore = 1;
      }

      try {
        await this.add(item);
        seenDealerCodes.add(item.dealerCode);
        successList.push({ name: item.name, dealerCode: item.dealerCode });
      } catch (e: any) {
        failList.push({
          row: rowNumber,
          name: item.name,
          dealerCode: item.dealerCode,
          reason: e.message || '保存失败',
        });
      }
    }

    return {
      successCount: successList.length,
      failCount: failList.length,
      failList,
    };
  }
}
