import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { OrderOrderEntity } from '../entity/order';
import { OrderGoodsEntity } from '../entity/goods';
import { GoodsGoodsEntity } from '../../goods/entity/goods';
import { UserAccountService } from '../../user/service/account';
import { BrandConfEntity } from '../../brand/entity/conf';
import { UserAccountRecordEntity } from '../../user/entity/accountRecord';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserInfoEntity } from '../../user/entity/info';
import { BaseSysUserService } from '../../base/service/sys/user';
const QRCode = require('qrcode');
/**
 * 订单
 */
@Provide()
export class OrderOrderService extends BaseService {
  @InjectEntityModel(OrderOrderEntity)
  orderOrderEntity: Repository<OrderOrderEntity>;
  @InjectEntityModel(OrderGoodsEntity)
  orderGoodsEntity: Repository<OrderGoodsEntity>;
  @InjectEntityModel(GoodsGoodsEntity)
  goodsGoodsEntity: Repository<GoodsGoodsEntity>;
  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;
  @InjectEntityModel(UserAccountRecordEntity)
  userAccountRecordEntity: Repository<UserAccountRecordEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @Inject()
  userAccountService: UserAccountService;
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  /**
   * 分页查询（重写：用 entityRenderPage 参数化绑定，绕开声明式 pageQueryOp 的 sqlParams 错位问题）
   */
  async page(query, option, connectionName) {
    const find = this.orderOrderEntity.createQueryBuilder('a');

    // 精确筛选
    for (const key of ['dealerId', 'status', 'orderNum']) {
      const v = query[key];
      if (v !== undefined && v !== null && v !== '') {
        find.andWhere(`a.${key} = :${key}`, { [key]: v });
      }
    }

    // 自取门店名称模糊搜索
    if (query.dealerName && String(query.dealerName).trim()) {
      find.andWhere('a.dealerName LIKE :dealerName', {
        dealerName: `%${String(query.dealerName).trim()}%`,
      });
    }

    // 下单时间范围 [开始日期, 结束日期]，结束日期补到当天末尾
    if (Array.isArray(query.createTimeRange) && query.createTimeRange.length === 2) {
      const [begin, end] = query.createTimeRange;
      if (begin) {
        find.andWhere('a.createTime >= :ctBegin', { ctBegin: begin });
      }
      if (end) {
        find.andWhere('a.createTime <= :ctEnd', { ctEnd: `${end} 23:59:59` });
      }
    }

    // 下单人角色筛选（user_info.identity：user会员 expert美容师），子查询避免联表字段冲突
    if (query.identity) {
      const sub = this.userInfoEntity
        .createQueryBuilder('u')
        .select('u.id')
        .where('u.identity = :identity', { identity: query.identity });
      find.andWhere(`a.userId IN (${sub.getQuery()})`);
      find.setParameters(sub.getParameters());
    }

    // 品牌数据隔离：超管/未配置品牌 → 不限；其余仅看本人品牌
    const admin = this.baseCtx?.admin;
    let permittedBrandIds: number[] | null = null;
    if (admin && admin.username !== 'admin') {
      const userService = await this.baseCtx.requestContext.getAsync(
        BaseSysUserService
      );
      const userInfo = await userService.person(admin.userId);
      const ids = (userInfo.brandIds || [])
        .map((id: any) => Number(id))
        .filter((n: number) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) {
        permittedBrandIds = ids;
      }
    }
    const reqBrandId = Number(query.brandId);
    const hasReqBrandId = Number.isFinite(reqBrandId) && reqBrandId > 0;
    if (hasReqBrandId) {
      if (permittedBrandIds && !permittedBrandIds.includes(reqBrandId)) {
        find.andWhere('1 = 0');
      } else {
        find.andWhere('a.brandId = :reqBrandId', { reqBrandId });
      }
    } else if (permittedBrandIds) {
      find.andWhere('a.brandId IN (:...permittedBrandIds)', {
        permittedBrandIds,
      });
    }

    // 排序（白名单防 SQL 注入）
    const allowedSort = [
      'id',
      'createTime',
      'updateTime',
      'sendTime',
      'confirmTime',
      'points',
      'status',
      'cash',
    ];
    const orderField = allowedSort.includes(query.order)
      ? query.order
      : 'createTime';
    find.addOrderBy(
      `a.${orderField}`,
      (query.sort || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC'
    );

    const res = await this.entityRenderPage(find, query, false);

    // 补充下单人角色与兑换人信息：查询层按本页 userIds 批量组装，避免联表 select 字段冲突
    const list: any[] = res?.list || [];
    if (list.length > 0) {
      const userIds = [...new Set(list.map((o) => o.userId).filter(Boolean))];
      if (userIds.length > 0) {
        const users = await this.userInfoEntity.find({
          where: { id: In(userIds) },
          select: ['id', 'identity', 'nickName', 'realName', 'phone'],
        });
        const userMap = new Map(users.map((u) => [u.id, u]));
        for (const o of list) {
          const u = userMap.get(o.userId);
          o.identity = u?.identity || '';
          // 兑换人：优先真实姓名，其次昵称
          o.userName = u ? u.realName || u.nickName || '' : '';
          o.userPhone = u?.phone || '';
        }
      }
    }

    // 补充数量：goodsInfo 各项 count 求和（当前无购物车，单订单单一礼品）
    for (const o of list) {
      o.goodsCount = (o.goodsInfo || []).reduce(
        (s: number, g: any) => s + (Number(g?.count) || 0),
        0
      );
    }

    // 补充自取门店的上级代理商名称（门店经 parentId 挂在地区代理商下）
    const dealerIds = [
      ...new Set(list.map((o) => o.dealerId).filter(Boolean)),
    ];
    if (dealerIds.length > 0) {
      const dealers = await this.dealerDealerEntity.find({
        where: { id: In(dealerIds) },
        select: ['id', 'parentId'],
      });
      const dealerParentMap = new Map(dealers.map((d) => [d.id, d.parentId]));
      const parentIds = [
        ...new Set(dealers.map((d) => d.parentId).filter(Boolean)),
      ];
      let parentNameMap = new Map<number, string>();
      if (parentIds.length > 0) {
        const parents = await this.dealerDealerEntity.find({
          where: { id: In(parentIds) },
          select: ['id', 'name'],
        });
        parentNameMap = new Map(parents.map((d) => [d.id, d.name]));
      }
      for (const o of list) {
        const pid = dealerParentMap.get(o.dealerId);
        o.agentName = pid ? parentNameMap.get(pid) || '' : '';
      }
    }

    return res;
  }

  /**
   * 一键发货（批量）：仅限美容师订单，免填物流信息直接置为已发货；
   * 会员（含邮寄）订单不走此通道，需在列表中单个发货并填写物流信息
   */
  async batchShip(param: { ids: number[] }) {
    const ids: number[] = (param?.ids || [])
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0);
    if (ids.length === 0) {
      throw new CoolCommException('请先勾选要发货的订单');
    }
    // 勾选订单必须全部存在
    const orders = await this.orderOrderEntity.find({
      where: { id: In(ids) },
    });
    const notFound = ids.filter((id) => !orders.some((o) => o.id === id));
    if (notFound.length > 0) {
      throw new CoolCommException(`订单不存在：${notFound.join('、')}`);
    }
    // 仅待发货（已支付）订单可发货
    const notPaid = orders.filter((o) => Number(o.status) !== 1);
    if (notPaid.length > 0) {
      throw new CoolCommException(
        `仅待发货订单可发货，以下订单状态不符：${notPaid
          .map((o) => o.orderNum)
          .join('、')}`
      );
    }
    // 下单人必须是美容师
    const userIds = [...new Set(orders.map((o) => o.userId))];
    const users = await this.userInfoEntity.find({
      where: { id: In(userIds) },
      select: ['id', 'identity'],
    });
    const identityMap = new Map(users.map((u) => [u.id, u.identity]));
    const notExpert = orders.filter(
      (o) => identityMap.get(o.userId) !== 'expert'
    );
    if (notExpert.length > 0) {
      throw new CoolCommException(
        `以下订单下单人不是美容师，请在列表中单独发货并填写物流信息：${notExpert
          .map((o) => o.orderNum)
          .join('、')}`
      );
    }
    // 批量置为已发货
    const admin = this.baseCtx?.admin;
    await this.orderOrderEntity.update(ids, {
      status: 2,
      sendTime: new Date(),
      sendUserId: admin?.userId,
      sendUserName: admin?.name || admin?.username || '',
    });
    return ids.length;
  }

  async unExchangeOrderCount(userId: number, brandId: number) {    return this.orderOrderEntity.count({
      where: {
        userId,
        brandId,
        status: 1,
      },
    });
  }
  async submitOrder(
    userId: number,
    goodsInfo: any[],
    payType: number,
    pickupType: string,
    receiveAddress?: string,
    receiveContact?: string,
    receivePhone?: string,
    dealerId?: number,
    dealerName?: string,
    pointsPool: number = 0
  ) {
    try {
      // 服务端守卫：跨池下单校验（防普通用户用销售池、或美容师礼品走购买池）
      if (Number(pointsPool) === 1) {
        const userInfo = await this.userInfoEntity.findOne({
          where: { id: userId },
        });
        if (!userInfo || userInfo.identity !== 'expert') {
          throw new CoolCommException('仅美容师可使用销售积分兑换');
        }
      }
      for (const item of goodsInfo) {
        const g = await this.goodsGoodsEntity.findOne({
          where: { id: item.id },
        });
        if (!g || g.targetType !== Number(pointsPool)) {
          throw new CoolCommException('礼品类型与积分池不匹配，无法下单');
        }
      }
      const order = new OrderOrderEntity();
      order.userId = userId;
      order.pickupType = pickupType;
      order.orderNum = `O${Date.now()}`;
      order.name = goodsInfo[0].name;
      order.description =
        goodsInfo[0].name + '等' + goodsInfo.length + '件商品';
      order.goodsType = goodsInfo[0].type;
      order.payType = payType;
      order.dealerId = dealerId;
      order.dealerName = dealerName;
      order.goodsInfo = [];
      order.address = receiveAddress;
      order.contact = receiveContact;
      order.phone = receivePhone;
      order.verifyCode = `V${Date.now()}`;
      order.qrCode = await QRCode.toDataURL(order.verifyCode);
      order.status = 0; // 未支付
      await this.orderOrderEntity.save(order);

      let totalPoints = 0;
      let totalCash = 0;
      // 按品牌分组累计应扣积分（每个品牌从对应品牌账户扣减）
      const brandPointsMap = new Map<number, number>();
      let firstBrandId: number = null;

      //找到商品信息
      for (const item of goodsInfo) {
        const goods = await this.goodsGoodsEntity.findOne({
          where: {
            id: item.id,
          },
        });

        // 创建订单商品
        const orderGoods = new OrderGoodsEntity();
        orderGoods.orderId = order.id;
        orderGoods.goodsId = goods.id;
        orderGoods.goodsName = goods.name;
        orderGoods.goodsCount = item.count;
        orderGoods.goodsPrice = goods.price;
        orderGoods.goodsTotalPrice = goods.price * item.count;
        orderGoods.goodsImage = goods.squarePic;
        orderGoods.goodsDescription = goods.description;
        orderGoods.goodsSnapshot = JSON.stringify(goods);
        await this.orderGoodsEntity.save(orderGoods);
        totalPoints += goods.costPoints * item.count;
        totalCash += goods.price * item.count;
        brandPointsMap.set(
          goods.brandId,
          (brandPointsMap.get(goods.brandId) || 0) +
            goods.costPoints * item.count
        );
        if (firstBrandId === null) firstBrandId = goods.brandId;
        order.goodsInfo.push({
          id: goods.id,
          name: goods.name,
          image: goods.squarePic,
          type: goods.type,
          count: item.count,
          costPoints: goods.costPoints,
          totalPoints: goods.costPoints * item.count,
          price: goods.price,
          brandId: goods.brandId,
        });
      }
      // 订单归属品牌（单品牌取该品牌；跨品牌取首件品牌作记录）
      order.brandId = firstBrandId;

      // 判断支付方式
      if (payType === 0) {
        order.points = totalPoints;
        order.pointsPool = pointsPool;
        order.cash = 0;
        order.price = totalCash;
        order.discount = totalCash;
        try {
          // 按品牌分组扣减对应用户的品牌积分账户（销售池兑换 pointsPool=1 扣 salePoints）
          for (const [brandId, brandPoints] of brandPointsMap) {
            await this.userAccountService.updateUserPointsLocal({
              userId,
              points: -brandPoints,
              pool: pointsPool,
              detail: {
                brandId,
                orderNum: order.orderNum,
                source: 'EXCHANGE_GIFT',
                description: order.name,
              },
            });
          }
          // 积分支付
          order.status = 1; // 已支付
          await this.orderOrderEntity.save(order);
          // 更新礼品库存
          for (const item of order.goodsInfo) {
            this.coolEventManager.emit('goods.stock.decrease', {
              goodsId: item.id,
              quantity: item.count,
              reason: '积分兑换, orderNum' + order.orderNum,
            });
          }
        } catch (error) {
          throw new CoolCommException(error.message);
        }
      } else {
        // 现金支付：保存订单品牌归属后保持待支付
        await this.orderOrderEntity.save(order);
      }
      return order;
    } catch (error) {
      throw new CoolCommException(error.message);
    }
  }
  async verifyOrder(ids: number[], userId: number) {
    try {
      const user = await this.userInfoEntity.findOne({
        where: {
          id: userId,
        },
      });
      await this.orderOrderEntity.update(ids, {
        status: 3,
        verifyTime: new Date(),
        verifyUserId: userId,
        verifyUserName: user.nickName,
      });
      return true;
    } catch (error) {
      throw new CoolCommException(error.message);
    }
  }

  /**
   * 重写更新：邮寄订单（发货给个人）标记发货时，物流单号与物流公司必填
   */
  async update(param): Promise<void> {
    if (Number(param?.status) === 2) {
      const order = await this.orderOrderEntity.findOne({
        where: { id: param.id },
      });
      if (order && order.pickupType === 'express') {
        if (!param.logisticsNumber || !String(param.logisticsNumber).trim()) {
          throw new CoolCommException('邮寄订单发货必须填写物流单号');
        }
        if (!param.logisticsCompany || !String(param.logisticsCompany).trim()) {
          throw new CoolCommException('邮寄订单发货必须填写物流公司');
        }
      }
    }
    // 历史前端误用字段名（实体列为 logisticsNumber），拦截避免脏数据
    delete param?.logisticsNo;
    await super.update(param);
  }
}
