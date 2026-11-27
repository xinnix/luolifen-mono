import { Inject, Logger, Provide, ILogger } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectDataSource, InjectEntityModel } from '@midwayjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Context } from '@midwayjs/koa';
import { RecycleDataEntity } from '../../recycle/entity/data';

/**
 * 表清单：按域分组的可重置表
 * 说明：
 * - 永不参与勾选重置：brand_conf（品牌密钥）、conf_conf（全局配置）、
 *   plugin_info/task_info（框架注册表）、recycle_data（回收站，由重置逻辑自动清空）、
 *   demo_goods（脚手架死表），以及其余 base_sys_* 权限/菜单/部门表。
 * - base_sys_user / base_sys_user_role：可重置，但会保留超级管理员(roleId=1)账号及其角色绑定，
 *   避免清空后无法登录。
 * - dealer_dealer：可重置，但保留 id=1 的罗丽芬总部。
 */
const TABLE_GROUPS: {
  key: string;
  name: string;
  desc: string;
  tables: { name: string; comment: string }[];
}[] = [
  {
    key: 'base',
    name: '基础 / 参考数据',
    desc: '品牌、产品、经销商、商品、字典等参考数据',
    tables: [
      { name: 'brand_brand', comment: '品牌' },
      { name: 'product_product', comment: '产品' },
      { name: 'product_spec', comment: '产品规格' },
      { name: 'product_tag', comment: '产品标签' },
      { name: 'product_point', comment: '产品积分规则' },
      { name: 'dealer_dealer', comment: '经销商(保留id=1罗丽芬总部)' },
      { name: 'dealer_brand', comment: '经销商-品牌关系' },
      { name: 'goods_goods', comment: '积分兑换礼品' },
      { name: 'coupon_coupon', comment: '优惠券' },
      { name: 'dict_type', comment: '字典类型' },
      { name: 'dict_info', comment: '字典数据' },
      { name: 'news_news', comment: '新闻/内容' },
      { name: 'poster_poster', comment: '海报/内容' },
      { name: 'wish_help', comment: '心愿单帮助类型配置' },
      { name: 'staff_staff', comment: '门店员工' },
      { name: 'space_type', comment: '文件空间类型' },
      { name: 'space_info', comment: '文件空间(上传记录)' },
    ],
  },
  {
    key: 'user',
    name: '用户 / 账户',
    desc: '终端用户、积分账户、地址、绑定关系等',
    tables: [
      { name: 'user_info', comment: '终端用户' },
      { name: 'user_wx', comment: '微信绑定' },
      { name: 'user_yz', comment: '有赞绑定' },
      { name: 'user_expert', comment: '美容师' },
      { name: 'user_guide', comment: '美导' },
      { name: 'user_guide_performance_record', comment: '美导业绩记录' },
      { name: 'user_address', comment: '收货地址' },
      { name: 'user_coupon', comment: '用户优惠券' },
      { name: 'user_account', comment: '积分账户' },
      { name: 'user_account_record', comment: '积分流水' },
    ],
  },
  {
    key: 'trade',
    name: '交易 / 业务数据',
    desc: '订单、购物车、一物一码、库存流转等交易数据',
    tables: [
      { name: 'order_order', comment: '订单' },
      { name: 'order_goods', comment: '订单明细' },
      { name: 'goods_shopping_cart', comment: '购物车' },
      { name: 'goods_stock', comment: '礼品库存' },
      { name: 'goods_stock_record', comment: '礼品库存流水' },
      { name: 'wish_wish', comment: '心愿单' },
      { name: 'msg_msg', comment: '站内消息' },
      { name: 'warning_warning', comment: '库存/跨区/滞销预警' },
    ],
  },
  {
    key: 'itemcode',
    name: '一物一码',
    desc: '二维码批次、产品码、封箱/绑定/验真/销毁记录',
    tables: [
      { name: 'item_code_batch', comment: '二维码批次' },
      { name: 'item_code_code', comment: '产品码' },
      { name: 'item_code_pack_log', comment: '封箱记录' },
      { name: 'item_code_kit_log', comment: '绑定/套盒记录' },
      { name: 'item_code_verify_log', comment: '验真伪记录' },
      { name: 'item_code_verify_flow', comment: '验真伪扫码流水' },
      { name: 'item_code_destory_log', comment: '销毁记录' },
    ],
  },
  {
    key: 'inventory',
    name: '库存流转',
    desc: '仓库、库存、调拨、调整、售出码记录',
    tables: [
      { name: 'inventory_warehouse', comment: '仓库' },
      { name: 'inventory_stock', comment: '产品库存(按经销商)' },
      { name: 'inventory_transfer', comment: '调拨单' },
      { name: 'inventory_adjust', comment: '库存调整' },
      { name: 'inventory_sold_records', comment: '售出产品码记录' },
    ],
  },
  {
    key: 'datapanel',
    name: '数据面板统计',
    desc: '由定时任务重建的统计聚合数据，可安全重置',
    tables: [
      { name: 'datapanel_flow_statistics', comment: '流量统计' },
      { name: 'datapanel_dealer_daily_report', comment: '经销商日报' },
      { name: 'datapanel_dealer_trend_data', comment: '经销商趋势' },
      { name: 'datapanel_dealer_distribution', comment: '经销商分布' },
      { name: 'datapanel_product_sales_analysis', comment: '产品销售分析' },
      { name: 'datapanel_product_flow_ranking', comment: '产品流量排名' },
      { name: 'datapanel_platform_monthly_report', comment: '平台月报' },
      { name: 'datapanel_brand_flow_data', comment: '品牌流量数据' },
      { name: 'datapanel_category_distribution', comment: '品类分布' },
      { name: 'datapanel_inventory_alert', comment: '库存告警' },
      { name: 'datapanel_inventory_extremes', comment: '库存极值' },
      { name: 'datapanel_transfer_status', comment: '调拨状态' },
    ],
  },
  {
    key: 'log',
    name: '日志',
    desc: '系统/任务日志（默认不勾选）',
    tables: [
      { name: 'base_sys_log', comment: '系统操作日志' },
      { name: 'task_log', comment: '任务日志' },
    ],
  },
  {
    key: 'sysuser',
    name: '系统用户 / 角色',
    desc: '后台管理员及角色绑定（重置时保留超级管理员账号，避免无法登录）',
    tables: [
      { name: 'base_sys_user', comment: '后台管理员(保留超级管理员)' },
      { name: 'base_sys_user_role', comment: '管理员-角色绑定(保留超级管理员)' },
    ],
  },
];

// 重置时需要保留关键行的表（改用 DELETE 而非 TRUNCATE）
const PROTECTED_TABLES: Set<string> = new Set([
  'base_sys_user',
  'base_sys_user_role',
  'dealer_dealer',
]);

// 可重置表名集合(用于白名单校验)
const RESETABLE_TABLES: Set<string> = new Set(
  TABLE_GROUPS.flatMap(g => g.tables.map(t => t.name))
);

/**
 * 数据重置服务
 */
@Provide()
export class ResetDbService extends BaseService {
  @Inject()
  ctx: Context;

  @InjectDataSource()
  dataSource: DataSource;

  @InjectEntityModel(RecycleDataEntity)
  recycleDataEntity: Repository<RecycleDataEntity>;

  @Logger()
  logger: ILogger;

  /**
   * 校验当前登录管理员是否为超级管理员
   */
  checkSuperAdmin() {
    const roleIds: number[] = this.ctx.admin?.roleIds || [];
    if (!roleIds.includes(1)) {
      throw new Error('仅超级管理员可执行数据重置操作');
    }
  }

  /**
   * 获得实时表行数映射 { tableName: rows }
   * 注意：information_schema.TABLES.TABLE_ROWS 是 InnoDB 的近似估算值，TRUNCATE 后可能不会立即刷新，
   * 因此这里对每张表执行 COUNT(*) 获取准确行数。
   */
  private async getRowCounts(): Promise<Record<string, number>> {
    const map: Record<string, number> = {};
    for (const table of RESETABLE_TABLES) {
      try {
        const res: any[] = await this.dataSource.query(
          `SELECT COUNT(*) AS c FROM \`${table}\``
        );
        map[table] = Number(res?.[0]?.c) || 0;
      } catch (e: any) {
        // 表可能不存在，忽略并记为 0
        map[table] = 0;
      }
    }
    return map;
  }

  /**
   * 表清单（按域分组 + 实时行数）
   */
  async getTables() {
    const rowCounts = await this.getRowCounts();
    const groups = TABLE_GROUPS.map(g => ({
      key: g.key,
      name: g.name,
      desc: g.desc,
      tables: g.tables.map(t => ({
        name: t.name,
        comment: t.comment,
        rows: rowCounts[t.name] ?? 0,
        resettable: true,
      })),
    }));
    const total = groups.reduce(
      (s, g) => s + g.tables.reduce((x, t) => x + t.rows, 0),
      0
    );
    return { groups, totalRows: total };
  }

  /**
   * 获得需保留的超级管理员 userId 列表：
   * 拥有 roleId=1（超级管理员角色）的用户，另加当前登录管理员兜底，确保执行者不会被清除。
   */
  private async getSuperAdminUserIds(): Promise<number[]> {
    const res: any[] = await this.dataSource.query(
      'SELECT userId FROM base_sys_user_role WHERE roleId = 1'
    );
    const ids = new Set<number>();
    (res || []).forEach(r => {
      const id = Number(r.userId);
      if (id > 0) ids.add(id);
    });
    if (this.ctx.admin?.userId) {
      ids.add(Number(this.ctx.admin.userId));
    }
    return [...ids];
  }

  /**
   * 重置单张表。对需要保留关键行的表使用 DELETE，其余使用 TRUNCATE（重置自增ID）。
   * @param name 表名
   * @param superAdminIds 需保留的超级管理员 userId
   */
  private async resetTable(name: string, superAdminIds: number[]): Promise<void> {
    if (name === 'base_sys_user') {
      if (superAdminIds.length === 0) {
        throw new Error('未找到超级管理员，拒绝清空管理员表');
      }
      await this.dataSource.query(
        `DELETE FROM base_sys_user WHERE id NOT IN (${superAdminIds
          .map(() => '?')
          .join(',')})`,
        superAdminIds
      );
      return;
    }
    if (name === 'base_sys_user_role') {
      if (superAdminIds.length === 0) {
        throw new Error('未找到超级管理员，拒绝清空角色绑定表');
      }
      await this.dataSource.query(
        `DELETE FROM base_sys_user_role WHERE userId NOT IN (${superAdminIds
          .map(() => '?')
          .join(',')})`,
        superAdminIds
      );
      return;
    }
    if (name === 'dealer_dealer') {
      // 保留 id=1 的罗丽芬总部
      await this.dataSource.query('DELETE FROM dealer_dealer WHERE id <> 1');
      return;
    }
    // TRUNCATE 会重置 AUTO_INCREMENT(id 从 1 重新开始)
    await this.dataSource.query(`TRUNCATE TABLE \`${name}\``);
  }

  /**
   * 执行重置
   * @param tables 需要清空的表名数组
   */
  async reset(tables: string[] = []) {
    this.checkSuperAdmin();

    if (!Array.isArray(tables) || tables.length === 0) {
      throw new Error('请至少选择一张表');
    }

    // 白名单校验，防止手改请求清掉系统/配置表
    const valid = tables.filter(t => RESETABLE_TABLES.has(t));
    const invalid = tables.filter(t => !RESETABLE_TABLES.has(t));
    if (valid.length === 0) {
      throw new Error('未选择可重置的数据表');
    }

    // 若勾选了需保留行的表，先取超级管理员
    const needProtect = valid.some(t => PROTECTED_TABLES.has(t));
    const superAdminIds = needProtect ? await this.getSuperAdminUserIds() : [];

    const success: string[] = [];
    const failed: { name: string; message: string }[] = [];

    for (const name of valid) {
      try {
        await this.resetTable(name, superAdminIds);
        success.push(name);
      } catch (e: any) {
        failed.push({ name, message: e?.message || String(e) });
      }
    }

    // 一并清空软删回收站，避免测试期软删数据残留
    try {
      await this.recycleDataEntity.clear();
    } catch (e: any) {
      this.logger.error(`清空回收站(recycle_data)失败: ${e?.message}`);
    }

    this.logger.info(
      `[数据重置] 操作人=${this.ctx.admin?.userId} 成功=${success.length} 失败=${failed.length} 非法=${invalid.length} 表=${success.join(',')}`
    );

    return { success, failed, invalid };
  }
}
