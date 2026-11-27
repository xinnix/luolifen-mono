import { Get, Inject, Query, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { DatapanelPlatformMonthlyReportEntity } from '../../entity/platformMonthlyReport';
import { PlatformDashboardService } from '../../service/platformDashboardService';
import { PlatformDataCalculationService } from '../../service/platformDataCalculationService';

/**
 * 平台面板
 * 查询逻辑统一在 PlatformDashboardService（含 5 分钟缓存），controller 只做转发
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DatapanelPlatformMonthlyReportEntity,
})
export class AdminDatapanelPlatformDashboardController extends BaseController {
  @Inject()
  platformDashboardService: PlatformDashboardService;

  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  /**
   * 获取生产统计数据（支持品牌筛选）
   */
  @Get('/productionStats')
  async getProductionStats(@Query('brandId') brandId?: number) {
    return this.ok(
      await this.platformDashboardService.getProductionStats(brandId)
    );
  }

  /**
   * 获取生产趋势（支持品牌和时间筛选）
   */
  @Get('/productionTrand')
  async getProductionTrand(
    @Query('brandId') brandId?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.ok(
      await this.platformDashboardService.getProductionTrand(
        brandId,
        startDate,
        endDate
      )
    );
  }

  /**
   * 获取经销商统计（支持品牌筛选）
   */
  @Get('/dealerStats')
  async getDealerStats(@Query('brandId') brandId?: number) {
    return await this.platformDashboardService.getDealerStats(brandId);
  }

  /**
   * 获取经销商累计进货排行（支持品牌筛选）
   */
  @Get('/dealerAccStoreRank')
  async getDealerAccStoreRank(@Query('brandId') brandId?: number) {
    return this.ok(
      await this.platformDashboardService.getDealerAccStoreRank(brandId)
    );
  }

  /**
   * 获取门店售卖排行（支持品牌筛选）
   */
  @Get('/storeSaleRank')
  async getStoreSaleRank(@Query('brandId') brandId?: number) {
    return this.ok(
      await this.platformDashboardService.getStoreSaleRank(brandId)
    );
  }

  /**
   * 获取预警统计（支持品牌筛选）
   */
  @Get('/warningStats')
  async getWarningStats(@Query('brandId') brandId?: number) {
    return this.ok(
      await this.platformDashboardService.getWarningStats(brandId)
    );
  }

  /**
   * 获取品牌列表（按当前用户可管理的品牌过滤）
   */
  @Get('/brandList')
  async getBrandList() {
    return this.ok(await this.platformDashboardService.getBrandList());
  }

  /**
   * 生成月报
   */
  @Post('/generateMonthlyReport')
  async generateMonthlyReport(@Body() body: { reportDate: string }) {
    const { reportDate } = body;
    await this.platformDataCalculationService.generateMonthlyReport(reportDate);
    return this.ok({ message: '月报生成成功' });
  }
}
