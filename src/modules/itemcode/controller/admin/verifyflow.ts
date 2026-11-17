import { CoolController, BaseController } from '@cool-midway/core';
import { SelectQueryBuilder } from 'typeorm';
import { ItemCodeVerifyFlowEntity } from '../../entity/verify_flow';
import { ItemCodeCodeEntity } from '../../entity/code';
import { UserInfoEntity } from '../../../user/entity/info';
import { ItemcodeVerifyflowService } from '../../service/verifyflow';

/**
 * 领取扫码判定：码已售出(isSold=1)且本行扫码人是领取人(buyerId)、扫码在领取时间(soldTime)前，
 * 且为领取人领取前的最后一次扫码(同码同人同秒并列按 id 最大)。领取只能从验真页发起，
 * 领取前必有该用户对该码的一次扫码；退货清空 isSold/soldTime/buyerId 后标记自然消失。
 * select 列表与 extend 的 HAVING 筛选各引用一次（WHERE 侧不能放子查询，见 extend 内注释）；
 * 纯静态表达式不含 ?/: 字符，无占位符错位风险
 */
const CLAIM_SCAN_CASE = `(CASE WHEN d.isSold = 1 AND d.buyerId IS NOT NULL AND d.soldTime IS NOT NULL
  AND a.userId IS NOT NULL AND a.userId = d.buyerId AND a.verifyTime <= d.soldTime
  AND NOT EXISTS (SELECT 1 FROM item_code_verify_flow f
    WHERE f.code = a.code AND f.userId = a.userId AND f.verifyTime <= d.soldTime
      AND (f.verifyTime > a.verifyTime OR (f.verifyTime = a.verifyTime AND f.id > a.id)))
  THEN 1 ELSE 0 END)`;

/**
 * 扫码记录(验真流水,每次扫码一条)
 * 只读审计数据:不开放 add/delete/update
 */
@CoolController({
  api: ['info', 'list', 'page'],
  entity: ItemCodeVerifyFlowEntity,
  service: ItemcodeVerifyflowService,
  serviceApis: [{ method: 'fillMissingRegions', summary: '补全历史扫码地区' }],
  pageQueryOp: {
    fieldEq: [
      'a.verifyResult',
      'a.identity',
      'a.brandId',
      { column: 'd.batchId', requestParam: 'batchId' },
    ],
    fieldLike: ['a.code', 'a.productName'],
    select: [
      'a.*',
      // 首次/重复:该码在流水表的最早一条扫码即首次——verifyTime 最早,同秒并列取 id 最小,其余皆重复
      // (假码流水同样参与)。同秒按 id 裁决与 isClaimScan 的"同秒按 id 最大算最晚"互为镜像:
      // 同一秒的重复流水对里恰好一条标首次、一条标领取扫码,不再两条都显示"首次"。
      // 原 join 按码汇总表(item_code_verify_log)判定,汇总表已停写归档(2026-11 退役),改流水自聚合;
      // 相关子查询放 select 列表是安全的(框架拼 SQL 按 'FROM' 切分取最后一段,select 位于主 FROM 之前)
      '(CASE WHEN (SELECT x.id FROM item_code_verify_flow x WHERE x.code = a.code ORDER BY x.verifyTime ASC, x.id ASC LIMIT 1) = a.id THEN 1 ELSE 0 END) as isFirst',
      'c.phone as phone',
      'c.avatarUrl as avatarUrl',
      'd.batchId as batchId',
      'd.currentDealerName as currentDealerName',
      // 积分领取信息(码级别):是否已领取/领取时间/领取人昵称,详情弹窗展示
      'd.isSold as isSold',
      'd.soldTime as soldTime',
      'e.nickName as buyerNickName',
      // 领取扫码标记:领取人领取前的最后一次扫码即积分领取动作发生的扫码
      `${CLAIM_SCAN_CASE} as isClaimScan`,
    ],
    join: [
      {
        entity: UserInfoEntity,
        alias: 'c',
        condition: 'a.userId = c.id',
        type: 'leftJoin',
      },
      {
        entity: ItemCodeCodeEntity,
        alias: 'd',
        condition: 'a.code = d.codeValue',
        type: 'leftJoin',
      },
      {
        // 领取人昵称:码表 buyerId → 用户表(与 c 同实体不同别名,取的是领取人而非本行扫码人)
        entity: UserInfoEntity,
        alias: 'e',
        condition: 'd.buyerId = e.id',
        type: 'leftJoin',
      },
    ],
    where: async (ctx: any) => {
      const { verifyTimeStart, verifyTimeEnd } = ctx.request.body;
      return [
        [
          'a.verifyTime >= :verifyTimeStart',
          { verifyTimeStart },
          verifyTimeStart != null,
        ],
        [
          'a.verifyTime <= :verifyTimeEnd',
          { verifyTimeEnd },
          verifyTimeEnd != null,
        ],
      ];
    },
    extend: async (find: SelectQueryBuilder<any>, ctx?: any) => {
      // 用户名称/手机号二选一模糊。本页混用参数化占位符（fieldEq/fieldLike/where），
      // 内联关键字若含 ? 或 :token 会被框架按占位符消费导致 SQL 错位（ER_PARSE_ERROR），
      // 故先剔除这两类字符（昵称/手机号不含它们），再转义反斜杠与单引号
      // （参考 user/controller/admin/info.ts 的内联转义先例）
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword)
          .replace(/[?:]/g, '')
          .replace(/\\/g, '\\\\')
          .replace(/'/g, "\\'");
        find.andWhere(
          `(a.userNickName LIKE '%${kw}%' OR c.phone LIKE '%${kw}%')`
        );
      }
      // 领取扫码筛选。不能用 where 三元组或 andWhere：框架最终会把 getSql() 按 'FROM'
      // 字符串 split 并取最后一段当主 FROM 子句，条件里的子查询(自带 FROM)会被误当主 FROM
      // 拼接导致 ER_PARSE_ERROR。改用 HAVING 引用 select 别名 isClaimScan（MySQL 允许，
      // 且 having 文本不含 FROM 关键词，不受 split 影响）
      const isClaimScan = ctx?.request?.body?.isClaimScan;
      if (isClaimScan === 1) {
        find.andHaving('isClaimScan = 1');
      } else if (isClaimScan === 0) {
        find.andHaving('NOT (isClaimScan = 1)');
      }
      // 首次/重复筛选:同上,引用 select 别名 isFirst(CASE 计算列,非实体字段,不能走 fieldEq)
      const isFirst = ctx?.request?.body?.isFirst;
      if (isFirst === 1) {
        find.andHaving('isFirst = 1');
      } else if (isFirst === 0) {
        find.andHaving('isFirst = 0');
      }
    },
    // 固定按扫码时间倒序;不能用前端 sortable(无前缀列名与汇总表 verify_time 歧义)
    addOrderBy: { 'a.verifyTime': 'DESC' },
  },
})
export class AdminItemCodeVerifyflowController extends BaseController {}
