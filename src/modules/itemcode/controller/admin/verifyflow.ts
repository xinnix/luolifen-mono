import { CoolController, BaseController } from '@cool-midway/core';
import { SelectQueryBuilder } from 'typeorm';
import { ItemCodeVerifyFlowEntity } from '../../entity/verify_flow';
import { ItemCodeVerifyLogEntity } from '../../entity/verifylog';
import { ItemCodeCodeEntity } from '../../entity/code';
import { UserInfoEntity } from '../../../user/entity/info';
import { ItemcodeVerifyflowService } from '../../service/verifyflow';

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
      // 首次/重复:汇总表 verify_time 恒为该码首次扫码时间(后续只累加次数),
      // 流水时间<=首次即首次(<= 兜同秒边界);假码无汇总行也记首次
      '(CASE WHEN b.id IS NULL OR a.verifyTime <= b.verifyTime THEN 1 ELSE 0 END) as isFirst',
      'c.phone as phone',
      'c.avatarUrl as avatarUrl',
      'd.batchId as batchId',
      'd.currentDealerName as currentDealerName',
    ],
    join: [
      {
        entity: ItemCodeVerifyLogEntity,
        alias: 'b',
        condition: 'a.code = b.code',
        type: 'leftJoin',
      },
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
    },
    // 固定按扫码时间倒序;不能用前端 sortable(无前缀列名与汇总表 verify_time 歧义)
    addOrderBy: { 'a.verifyTime': 'DESC' },
  },
})
export class AdminItemCodeVerifyflowController extends BaseController {}
