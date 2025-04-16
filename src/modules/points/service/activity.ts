import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PointsActivityEntity } from '../entity/activity';
import * as moment from 'moment';

/**
 * 积分活动
 */
@Provide()
export class PointsActivityService extends BaseService {
  @InjectEntityModel(PointsActivityEntity)
  pointsActivityEntity: Repository<PointsActivityEntity>;

  /**
   * 检查活动状态并更新
   */
  async checkAndUpdateActivityStatus() {
    const now = moment().toDate();
    const activities = await this.pointsActivityEntity.find();

    for (const activity of activities) {
      let newStatus: number;
      if (now < activity.startTime) {
        newStatus = 0; // 未开始
      } else if (now > activity.endTime) {
        newStatus = 2; // 已结束
      } else {
        newStatus = 1; // 进行中
      }

      if (activity.activityStatus !== newStatus) {
        await this.pointsActivityEntity.update(activity.id, {
          activityStatus: newStatus,
        });
      }
    }
  }

  //   /**
  //    * 新增活动
  //    * @param param
  //    */
  //   async add(param: PointsActivityEntity): Promise<void> {
  //     param.activityStatus = 0;
  //     await this.pointsActivityEntity.insert(param);
  //   }

  //   /**
  //    * 更新活动
  //    * @param id
  //    * @param param
  //    */
  //   async update(id: number, param: PointsActivityEntity): Promise<void> {
  //     await this.pointsActivityEntity.update(id, param);
  //   }
  // }
}
