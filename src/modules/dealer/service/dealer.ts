import { Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, QueryRunner, Like, In } from 'typeorm';
import { DealerDealerEntity } from '../entity/dealer';
import { BaseSysUserService } from '../../base/service/sys/user';
import { BaseSysRoleService } from '../../base/service/sys/role';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserExpertService } from '../../user/service/expert';
import { UserGuideService } from '../../user/service/guide';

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
    // 1. 创建用户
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

    // 2. 创建经销商
    const dealer = new DealerDealerEntity();
    dealer.name = param.name;
    dealer.level = param.level;
    dealer.status = param.status;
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
    dealer.isStore = param.level === 2 ? 1 : 0;
    dealer.isImport = param.isImport || 0;
    dealer.dealerCode = param.dealerCode;
    dealer.registerCode = await this.generateUniqueRegisterCode();
    const dealerInfo = await queryRunner.manager.save(
      DealerDealerEntity,
      dealer
    );

    // 3. 更新用户信息
    await this.baseSysUserService.update({
      id: userId,
      dealerId: dealerInfo.id,
      dealerName: dealerInfo.name,
    });

    // 4. 获取角色并分配
    let role = await this.baseSysRoleService.getRoleByLabel('dealer_op');
    if (dealer.isStore) {
      role = await this.baseSysRoleService.getRoleByLabel('store_manager');
    }

    await this.baseSysUserService.updateUserRole({
      id: userId,
      roleIdList: [role.id],
    });

    // 提交事务
    // await queryRunner.commitTransaction();
    return { success: true, dealerId: dealerInfo.id };
  }

  async update(param): Promise<void> {
    const { id, ...rest } = param;
    // 检查更新经销商状态问题，如果状态为不可用，其下属的所有用户应该也更新为不可用

    await this.baseSysUserEntity.update(
      {
        dealerId: id,
      },
      {
        status: rest.status,
      }
    );

    // 更新美导账号状态
    const guides = await this.userGuideEntity.find({
      where: {
        dealerId: id,
      },
    });
    for (const guide of guides) {
      delete guide.status;
      await this.userGuideService.update({
        ...guide,
        status: rest.status,
      });
    }

    // 产品专家账号
    const experts = await this.userExpertEntity.find({
      where: {
        dealerId: id,
      },
    });
    for (const expert of experts) {
      delete expert.status;
      await this.userExpertService.update({
        ...expert,
        status: rest.status,
      });
    }

    return super.update(param);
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
   * 获取经销商的所有子孙经销商
   * @param dealerId 经销商ID
   * @returns 子孙经销商列表
   */
  async getChildrenDealers(dealerId: number) {
    const dealers = await this.dealerDealerEntity.find({
      where: { parentId: dealerId, isDeleted: 0 },
    });

    const result = [...dealers];

    // 递归获取每个子经销商的子孙
    // for (const dealer of dealers) {
    //   const children = await this.getChildrenDealers(dealer.id);
    //   result.push(...children);
    // }

    return result;
  }
  async import(param: any) {
    let result = [];
    const { data, type } = param;
    if (type === 'dealer') {
      //循环 add
      for (const item of data) {
        item.isImport = 1;
        const res = await this.add(item);
        result.push(res);
      }
    } else if (type === 'store') {
      for (const item of data) {
        item.isImport = 1;
        item.isStore = 1;
        //先根据parentName查询出parentId
        const parent = await this.dealerDealerEntity.findOne({
          where: {
            name: Like(
              `%${item.parentName.substring(0, item.parentName.length - 5)}%`
            ),
          },
        });
        if (!parent) {
          throw new CoolCommException('上级经销商不存在');
        }
        item.parentId = parent.id;
        const res = await this.add(item);
        result.push(res);
      }
    }
    return { success: true, message: '导入成功', list: result };
  }
}
