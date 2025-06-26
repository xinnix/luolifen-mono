import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ItemCodeBindLogEntity } from '../entity/bindlog';
import { ItemCodeCodeEntity } from '../entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { InjectDataSource } from '@midwayjs/typeorm';
import { BaseSysUserEntity } from '../../base/entity/sys/user';

/**
 * 绑定码服务
 */
@Provide()
export class ItemcodeBindLogService extends BaseService {
  @InjectEntityModel(ItemCodeBindLogEntity)
  itemCodeBindLogEntity: Repository<ItemCodeBindLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;
  @InjectDataSource()
  dataSource: DataSource;

  /**
   * 绑定码到套盒
   * @param bindData 绑定数据
   * @param userId 操作用户ID
   * @param userName 操作用户名
   */
  async bindCodes(userId: number, bindDatas: any, remark: string) {
    // 开启事务
    // const queryRunner = this.dataSource.createQueryRunner();
    // await queryRunner.connect();
    // await queryRunner.startTransaction();
    // try {
    //   const operatorInfo = await this.baseSysUserEntity.findOne({
    //     where: { id: userId },
    //   });
    //   for (const bindData of bindDatas) {
    //     const { mainCode, boundCodes } = bindData;
    //     // 1. 验证主码是否存在且为套盒类型
    //     const mainCodeEntity = await queryRunner.manager.findOne(
    //       ItemCodeCodeEntity,
    //       {
    //         where: { codeValue: mainCode },
    //       }
    //     );
    //     if (!mainCodeEntity) {
    //       throw new CoolCommException('主码不存在');
    //     }
    //     if (mainCodeEntity.status !== 0) {
    //       throw new CoolCommException('主码已被使用，无法绑定');
    //     }
    //     // 2. 验证要绑定的码是否都存在且可用
    //     const boundCodeEntities = await queryRunner.manager.find(
    //       ItemCodeCodeEntity,
    //       {
    //         where: { codeValue: In(boundCodes) },
    //       }
    //     );
    //     if (boundCodeEntities.length !== boundCodes.length) {
    //       throw new CoolCommException('部分绑定码不存在');
    //     }
    //     for (const codeEntity of boundCodeEntities) {
    //       if (codeEntity.status !== 0) {
    //         throw new CoolCommException(
    //           `码 ${codeEntity.codeValue} 已被使用，无法绑定`
    //         );
    //       }
    //       if (codeEntity.parentCodeValue) {
    //         throw new CoolCommException(
    //           `码 ${codeEntity.codeValue} 已被绑定到其他套盒`
    //         );
    //       }
    //     }
    //     // 3. 更新主码的绑定信息
    //     await queryRunner.manager.update(
    //       ItemCodeCodeEntity,
    //       { codeValue: mainCode },
    //       {
    //         attachmentCodeValues: boundCodes,
    //         type: 'kit', // 标记为套盒
    //       }
    //     );
    //     // 4. 更新被绑定码的父级信息
    //     await queryRunner.manager.update(
    //       ItemCodeCodeEntity,
    //       { codeValue: In(boundCodes) },
    //       {
    //         parentCodeValue: mainCode,
    //         status: 2, // 标记为套盒里
    //       }
    //     );
    //   }
    //   // 5. 记录绑定日志
    //   const bindLog = new ItemCodeBindLogEntity();
    //   bindLog.binderName = operatorInfo.name;
    //   bindLog.bindTime = new Date();
    //   bindLog.status = 1;
    //   bindLog.remark = remark;
    //   await queryRunner.manager.save(bindLog);
    //   // 提交事务
    //   await queryRunner.commitTransaction();
    //   return {
    //     success: true,
    //     bindLogId: bindLog.id,
    //   };
    // } catch (error) {
    //   // 回滚事务
    //   await queryRunner.rollbackTransaction();
    //   throw error;
    // } finally {
    //   // 释放查询运行器
    //   await queryRunner.release();
    // }
  }
  // 解绑码
  async unbindCodes(userId: number, bindLogId: number) {
    // 开启事务
    // const queryRunner = this.dataSource.createQueryRunner();
    // await queryRunner.connect();
    // await queryRunner.startTransaction();
    // try {
    //   const bindLog = await this.itemCodeBindLogEntity.findOne({
    //     where: { id: bindLogId },
    //   });
    //   if (!bindLog) {
    //     throw new CoolCommException('绑定记录不存在');
    //   }
    //   const operatorInfo = await this.baseSysUserEntity.findOne({
    //     where: { id: userId },
    //   });
    //   // 将 bindDatas 转换为数组
    //   for (const bindData of bindLog.bindCodes) {
    //     const { mainCode, boundCodes } = bindData;
    //     // 1. 主码的类型还原，附件还原
    //     await queryRunner.manager.update(
    //       ItemCodeCodeEntity,
    //       { codeValue: mainCode },
    //       {
    //         type: 'product',
    //         attachmentCodeValues: [],
    //       }
    //     );
    //     // 2. 被绑定码的父级信息还原
    //     await queryRunner.manager.update(
    //       ItemCodeCodeEntity,
    //       { codeValue: In(boundCodes) },
    //       {
    //         parentCodeValue: null,
    //         status: 0,
    //       }
    //     );
    //   }
    //   await queryRunner.manager.update(
    //     ItemCodeBindLogEntity,
    //     { id: bindLogId },
    //     {
    //       status: 2,
    //       unbinderId: userId,
    //       unbinderName: operatorInfo.name,
    //       unbindTime: new Date(),
    //     }
    //   );
    //   await queryRunner.commitTransaction();
    //   return { success: true };
    // } catch (error) {
    //   await queryRunner.rollbackTransaction();
    //   throw error;
    // } finally {
    //   await queryRunner.release();
    // }
  }

  /**
   * 获取码信息
   * @param code 码值
   */
  async getCodeInfo(code: string) {
    const codeEntity = await this.itemCodeCodeEntity.findOne({
      where: { codeValue: code },
    });

    if (!codeEntity) {
      throw new CoolCommException('码不存在');
    }

    return {
      ...codeEntity,
      canBind: codeEntity.status === 0 && !codeEntity.parentCodeValue,
    };
  }

  /**
   * 获取绑定详情
   * @param id 绑定日志ID
   */
  async getBindDetail(id: number) {
    const bindLog = await this.itemCodeBindLogEntity.findOne({
      where: { id },
    });

    if (!bindLog) {
      throw new CoolCommException('绑定记录不存在');
    }

    // 获取当前主码和绑定码的状态

    return {
      ...bindLog,
    };
  }
}
