declare namespace Eps {
	interface BrandBrandEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * Logo
		 */
		logo?: string;

		/**
		 * 成立时间
		 */
		foundingDate?: Date;

		/**
		 * 官网链接
		 */
		websiteLink?: string;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 排序（数值越小越靠前，小程序品牌墙/客服品牌选择按此排序）
		 */
		sortOrder?: number;

		/**
		 * 码值前缀
		 */
		codePrefix?: string;

		/**
		 * 主题编码（关联 brand_theme.code，空 = 默认主题）
		 */
		themeCode?: string;

		/**
		 * 是否删除
		 */
		isDeleted?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface BrandConfEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 品牌id
		 */
		brandId?: number;

		/**
		 * 小程序 appId
		 */
		appId?: string;

		/**
		 * secret
		 */
		secret?: string;

		/**
		 * youzan kdt_id
		 */
		youzanKdtId?: string;

		/**
		 * 公众号 appId
		 */
		mpAppId?: string;

		/**
		 * 公众号 secret
		 */
		mpSecret?: string;

		/**
		 * 商户 id
		 */
		mchid?: string;

		/**
		 * 商户 publicKey
		 */
		publicKey?: string;

		/**
		 * 商户 privateKey
		 */
		privateKey?: string;

		/**
		 * apiV3Key
		 */
		apiV3Key?: string;

		/**
		 * 开屏图
		 */
		splashScreen?: string;

		/**
		 * 主背景图
		 */
		mainBg?: string;

		/**
		 * logo图
		 */
		logo?: string;

		/**
		 * 域名
		 */
		domain?: string;

		/**
		 * 美丽俱乐部地址(员工票换取商城会话的基底地址,签票接口返回)
		 */
		mallBaseUrl?: string;

		/**
		 * 客服电话
		 */
		servicePhone?: string;

		/**
		 * 客服邮箱
		 */
		serviceEmail?: string;

		/**
		 * 客服链接
		 */
		serviceLink?: string;

		/**
		 * 企业微信客服 corpId
		 */
		corpId?: string;

		/**
		 * 积分关联模式 0-不关联 1-关联
		 */
		isScoreLinked?: number;

		/**
		 * 绑定关系查询接口渠道标识(如 meishifen)
		 */
		boundApiChannel?: string;

		/**
		 * 是否删除
		 */
		isDeleted?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface CouponCouponEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 优惠券名称
		 */
		name?: string;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 面值
		 */
		price?: number;

		/**
		 * 有效期天数
		 */
		validDays?: number;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface DealerDealerEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 级别
		 */
		level?: number;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 地址
		 */
		address?: string;

		/**
		 * 省
		 */
		province?: string;

		/**
		 * 市
		 */
		city?: string;

		/**
		 * 区
		 */
		district?: string;

		/**
		 * 详细地址（已废弃，统一使用 address，列保留）
		 */
		detailAddress?: string;

		/**
		 * 销售区域
		 */
		salesArea?: string;

		/**
		 * 坐标
		 */
		coordinates?: string[];

		/**
		 * 联系人
		 */
		contact?: string;

		/**
		 * 电话
		 */
		phone?: string;

		/**
		 * 上级ID
		 */
		parentId?: number;

		/**
		 * 代理品牌
		 */
		brandIds?: string[];

		/**
		 * 是否是门店 0:否 1:是
		 */
		isStore?: number;

		/**
		 * 注册码
		 */
		registerCode?: string;

		/**
		 * 经销商编号
		 */
		dealerCode?: string;

		/**
		 * 是否是导入
		 */
		isImport?: number;

		/**
		 * 是否被删除
		 */
		isDeleted?: number;

		/**
		 * 是否抖音共管店 0:否 1:是
		 */
		isCoManaged?: number;

		/**
		 * 是否战略店 0:否 1:是
		 */
		isStrategicStore?: number;

		/**
		 * 是否连锁店 0:否 1:是
		 */
		isChainStore?: number;

		/**
		 * 连锁店名称
		 */
		chainStoreName?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface DemoGoodsEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 标题
		 */
		title?: string;

		/**
		 * 价格
		 */
		price?: number;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 主图
		 */
		mainImage?: string;

		/**
		 * 分类
		 */
		type?: number;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 示例图
		 */
		exampleImages?: json;

		/**
		 * 库存
		 */
		stock?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ConfConfEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 经销商自动收货时长（天）
		 */
		confirmTransferInDays?: number;

		/**
		 * 销售积分是否用户扫码后获得
		 */
		isAddSalerPointAfterUserGet?: number;

		/**
		 * 导购关联模式 0-不关联 1-关联
		 */
		isGuideLinkedMode?: number;

		/**
		 * 美导扫码记录业绩距离限制（米），0表示不限制
		 */
		guidePerformanceDistanceLimit?: number;

		/**
		 * 美导登记业绩天数限制（顾客扫码领取积分后N天×24小时内可登记，滚动72小时口径，0表示不限制）
		 */
		guidePerformanceRecordDays?: number;

		/**
		 * 区域经销商高库存阈值
		 */
		regionalDealerHighStockThreshold?: number;

		/**
		 * 区域经销商低库存阈值
		 */
		regionalDealerLowStockThreshold?: number;

		/**
		 * 门店高库存阈值
		 */
		storeHighStockThreshold?: number;

		/**
		 * 门店低库存阈值
		 */
		storeLowStockThreshold?: number;

		/**
		 * 产品滞销天数阈值
		 */
		productSlowMovingDaysThreshold?: number;

		/**
		 * 产品退货期限
		 */
		productReturnDaysThreshold?: number;

		/**
		 * 产品积分期限（天），超过期限后扫码无法积分和记录业绩
		 */
		productPointsValidityDays?: number;

		/**
		 * 客服电话
		 */
		customerServicePhone?: string;

		/**
		 * 客服微信链接
		 */
		customerServiceWechatLink?: string;

		/**
		 * 企业id
		 */
		corpId?: string;

		/**
		 * 企业密钥
		 */
		corpSecret?: string;

		/**
		 * 企业微信应用 id
		 */
		agentId?: string;

		/**
		 * 商城appid
		 */
		shopAppid?: string;

		/**
		 * 商城链接
		 */
		shopLink?: string;

		/**
		 * 商城头图
		 */
		shopBannerImg?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface GoodsGoodsEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 类型0实物 1虚拟
		 */
		type?: number;

		/**
		 * 关联卡卷
		 */
		couponId?: number;

		/**
		 * 主图 w255 h312
		 */
		mainPic?: string;

		/**
		 * 方图
		 */
		squarePic?: string;

		/**
		 * 详情图 w344
		 */
		detailPic?: string;

		/**
		 * 现金价格 单位：分
		 */
		price?: number;

		/**
		 * 成本价 单位：分
		 */
		cost?: number;

		/**
		 * 花费现金 单位：分
		 */
		costCash?: number;

		/**
		 * 花费积分
		 */
		costPoints?: number;

		/**
		 * 库存量
		 */
		stock?: number;

		/**
		 * 是否启用库存管理
		 */
		stockEnabled?: boolean;

		/**
		 * 启用状态
		 */
		status?: number;

		/**
		 * 支付方式 0积分兑换 1现金购买 2混合支付
		 */
		payType?: number;

		/**
		 * 礼品类型 0普通 1美容师
		 */
		targetType?: number;

		/**
		 * 是否精选
		 */
		isRecommend?: boolean;

		/**
		 * 所属品牌
		 */
		brandId?: number;

		/**
		 * 发货方式 0发货给门店(自提) 1发货给用户(邮寄)
		 */
		pickupType?: number;

		/**
		 * 是否可积分兑换
		 */
		pointsEnabled?: number;

		/**
		 * 是否可现金购买
		 */
		cashEnabled?: number;

		/**
		 * 是否可混合支付
		 */
		mixedEnabled?: number;

		/**
		 * 是否被删除
		 */
		isDeleted?: boolean;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface GoodsShoppingCartEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户ID
		 */
		userId?: number;

		/**
		 * 商品ID
		 */
		goodsId?: number;

		/**
		 * 购买数量
		 */
		quantity?: number;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventoryReturnRecordsEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 码值
		 */
		codeValue?: string;

		/**
		 * 退货单号
		 */
		returnOrderNumber?: string;

		/**
		 * 关联产品ID
		 */
		productId?: number;

		/**
		 * 关联产品名称
		 */
		productName?: string;

		/**
		 * 关联产品货号
		 */
		catNumber?: string;

		/**
		 * 关联品牌ID
		 */
		brandId?: number;

		/**
		 * 关联品牌名称
		 */
		brandName?: string;

		/**
		 * 原售出门店ID
		 */
		soldDealerId?: number;

		/**
		 * 原售出门店名称
		 */
		soldDealerName?: string;

		/**
		 * 退货处理门店ID
		 */
		dealerId?: number;

		/**
		 * 退货处理门店名称
		 */
		dealerName?: string;

		/**
		 * 购买人ID
		 */
		buyerId?: number;

		/**
		 * 购买人名称
		 */
		buyerName?: string;

		/**
		 * 推荐人ID
		 */
		recommenderId?: number;

		/**
		 * 推荐人名称
		 */
		recommenderName?: string;

		/**
		 * 是否回收积分 0-否 1-是
		 */
		isPointsReclaimed?: number;

		/**
		 * 回收积分用户数
		 */
		reclaimedUserCount?: number;

		/**
		 * 回收积分总数
		 */
		reclaimedPointsTotal?: number;

		/**
		 * 回收购买积分
		 */
		reclaimedPurchasePoints?: number;

		/**
		 * 回收销售积分
		 */
		reclaimedSalePoints?: number;

		/**
		 * 是否质量问题退货 0-否 1-是
		 */
		isQualityIssue?: number;

		/**
		 * 质量问题时间
		 */
		qualityIssueTime?: Date;

		/**
		 * 原售出时间
		 */
		soldTime?: Date;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 操作人ID
		 */
		operatorId?: number;

		/**
		 * 操作人名称
		 */
		operatorName?: string;

		/**
		 * 状态 0-正常 1-已撤销
		 */
		status?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventoryStockEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 产品ID
		 */
		productId?: number;

		/**
		 * 经销商ID
		 */
		dealerId?: number;

		/**
		 * 累计存量
		 */
		totalProductionQuantity?: number;

		/**
		 * 当前库存量
		 */
		currentStockQuantity?: number;

		/**
		 * 最低库存预警值
		 */
		minimumStockWarningValue?: number;

		/**
		 * 产品名称
		 */
		productName?: string;

		/**
		 * 产品编号
		 */
		productNo?: string;

		/**
		 * 经销商名称
		 */
		dealerName?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 品牌名称
		 */
		brandName?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventoryTransferEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 流转单号
		 */
		transferOrderNumber?: string;

		/**
		 * 来源经销商ID
		 */
		fromDealerId?: number;

		/**
		 * 来源经销商名称
		 */
		fromDealerName?: string;

		/**
		 * 目标经销商ID
		 */
		toDealerId?: number;

		/**
		 * 目标经销商名称
		 */
		toDealerName?: string;

		/**
		 * 流转开始时间
		 */
		transferStartTime?: Date;

		/**
		 * 流转确认时间
		 */
		transferConfirmTime?: Date;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 状态 0-流转中 1-已完成 2-暂存中 3-已撤销
		 */
		status?: number;

		/**
		 * 发货人ID
		 */
		senderId?: number;

		/**
		 * 发货人名称
		 */
		senderName?: string;

		/**
		 * 发货人手机号
		 */
		senderPhone?: string;

		/**
		 * 确认人ID
		 */
		receiverId?: number;

		/**
		 * 确认人名称
		 */
		receiverName?: string;

		/**
		 * 物流单号
		 */
		logisticsNo?: string;

		/**
		 * 物流公司
		 */
		logisticsCompany?: string;

		/**
		 * 扫码明细
		 */
		scannedMetadata?: json;

		/**
		 * 箱码
		 */
		boxCodes?: string[];

		/**
		 * 产品码
		 */
		productCodes?: string[];

		/**
		 * 此次发货导致的箱码拆包的情况
		 */
		unpackedBoxCodes?: string[];

		/**
		 * 撤销人ID
		 */
		revokeId?: number;

		/**
		 * 撤销人名称
		 */
		revokeName?: string;

		/**
		 * 撤销时间
		 */
		revokeTime?: Date;

		/**
		 * 产品数据统计
		 */
		productStats?: json;

		/**
		 * 类型 0-正常 1-退货 2-调拨
		 */
		type?: number;

		/**
		 * 是否快捷退货 0-否 1-是
		 */
		isQuickReturn?: number;

		/**
		 * 收货方式 scan-扫码核验 manual-confirm-整单人工确认 auto-系统自动确认
		 */
		receiptMode?: string;

		/**
		 * 异常状态 0-无异常 1-待处理 2-已解决
		 */
		exceptionStatus?: number;

		/**
		 * 异常解决时间
		 */
		exceptionResolvedTime?: Date;

		/**
		 * 异常元数据(记录异常详情)
		 */
		exceptionMeta?: json;

		/**
		 * 收货结果元数据(实际收货码/箱结果/收货统计)
		 */
		receiptMeta?: json;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 品牌名称
		 */
		brandName?: string;

		/**
		 * 创建时间
		 */
		createTime?: Date;

		/**
		 * 更新时间
		 */
		updateTime?: Date;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodeCodeEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 码值
		 */
		codeValue?: string;

		/**
		 * 类型
		 */
		type?: string;

		/**
		 * 来源
		 */
		source?: string;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 生成批次ID
		 */
		batchId?: number;

		/**
		 * 产品批次ID
		 */
		productBatchId?: number;

		/**
		 * 关联产品ID
		 */
		productId?: number;

		/**
		 * 关联产品名称
		 */
		productName?: string;

		/**
		 * 关联产品货号
		 */
		catNumber?: string;

		/**
		 * 关联品牌ID
		 */
		brandId?: number;

		/**
		 * 关联品牌名称
		 */
		brandName?: string;

		/**
		 * 关联箱码
		 */
		relatedBoxCode?: string;

		/**
		 * 所含产品数量
		 */
		productQuantity?: number;

		/**
		 * 元数据
		 */
		metadata?: string;

		/**
		 * 所在经销商ID
		 */
		currentDealerId?: number;

		/**
		 * 所在经销商名称
		 */
		currentDealerName?: string;

		/**
		 * 流转状态0在仓库 1在途
		 */
		transferStatus?: number;

		/**
		 * 转运开始日期
		 */
		transferStartTime?: Date;

		/**
		 * 是否在门店
		 */
		isInStore?: number;

		/**
		 * 推荐人ID
		 */
		recommenderId?: number;

		/**
		 * 是否已售出
		 */
		isSold?: number;

		/**
		 * 售出时间
		 */
		soldTime?: Date;

		/**
		 * 购买人ID
		 */
		buyerId?: number;

		/**
		 * 是否已销毁
		 */
		isDestroyed?: number;

		/**
		 * 销毁时间
		 */
		destroyedTime?: Date;

		/**
		 * 销毁人ID
		 */
		destroyerId?: number;

		/**
		 * 是否质量问题退货 0-否 1-是
		 */
		isQualityIssue?: number;

		/**
		 * 质量问题时间
		 */
		qualityIssueTime?: Date;

		/**
		 * 收货异常挂起 0-否 1-是
		 */
		exceptionPending?: number;

		/**
		 * 收货异常挂起所属转运单ID
		 */
		exceptionTransferId?: number;

		/**
		 * 挂起类型 missing-缺货 extra-多货
		 */
		exceptionType?: string;

		/**
		 * 父级码值
		 */
		parentCodeValue?: string;

		/**
		 * 附件码值
		 */
		attachmentCodeValues?: string[];

		/**
		 * 绑定时间
		 */
		bindTime?: Date;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodePackLogEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 仓库号
		 */
		warehouseNo?: string;

		/**
		 * 批次号
		 */
		storageNo?: string;

		/**
		 * 产品编号
		 */
		productNo?: string;

		/**
		 * 箱码
		 */
		boxCode?: string;

		/**
		 * 产品ID
		 */
		productId?: number;

		/**
		 * 产品名称
		 */
		productName?: string;

		/**
		 * 产品货号
		 */
		catNumber?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 品牌名称
		 */
		brandName?: string;

		/**
		 * 产品码列表
		 */
		productCodes?: string[];

		/**
		 * 产品数量
		 */
		productQuantity?: number;

		/**
		 * 封箱时间
		 */
		packTime?: Date;

		/**
		 * 状态 0-待确认 1-已确认 2-已撤销 3-绑定失败
		 */
		status?: number;

		/**
		 * 错误信息
		 */
		errorMessage?: string;

		/**
		 * 确认人ID
		 */
		confirmerId?: number;

		/**
		 * 确认人名称
		 */
		confirmerName?: string;

		/**
		 * 确认时间
		 */
		confirmTime?: Date;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 来源
		 */
		source?: string;

		/**
		 * 元数据
		 */
		metadata?: string;

		/**
		 * 当前所处经销商
		 */
		currentDealerId?: number;

		/**
		 * 当前所处经销商名称
		 */
		currentDealerName?: string;

		/**
		 * 转运状态
		 */
		transferStatus?: number;

		/**
		 * 打包状态0未打包 1已打包 2已拆包
		 */
		packStatus?: number;

		/**
		 * 拆包时间
		 */
		unpackTime?: Date;

		/**
		 * 拆包人ID
		 */
		unpackOperatorId?: number;

		/**
		 * 拆包人名称
		 */
		unpackOperatorName?: string;

		/**
		 * 撤销时间
		 */
		revertTime?: Date;

		/**
		 * 撤销人ID
		 */
		revertOperatorId?: number;

		/**
		 * 撤销人名称
		 */
		revertOperatorName?: string;

		/**
		 * 已提前出库的产品码列表（延迟收包场景）
		 */
		alreadyDepartedCodes?: string;

		/**
		 * 核对类型 0-正常收包 1-延迟收包(部分码已提前出库)
		 */
		reconcileType?: number;

		/**
		 * 收货异常挂起 0-否 1-是
		 */
		exceptionPending?: number;

		/**
		 * 收货异常挂起所属转运单ID
		 */
		exceptionTransferId?: number;

		/**
		 * 挂起类型 extra-多货
		 */
		exceptionType?: string;

		/**
		 * 创建时间
		 */
		createTime?: Date;

		/**
		 * 更新时间
		 */
		updateTime?: Date;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodeVerifyFlowEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 一物一码(明文码值,同 item_code_code.codeValue)
		 */
		code?: string;

		/**
		 * 本次验真时间
		 */
		verifyTime?: Date;

		/**
		 * 本次验真结果0-假1-真
		 */
		verifyResult?: number;

		/**
		 * 扫码人用户ID(user_info.id),NULL=未登录
		 */
		userId?: number;

		/**
		 * 扫码人身份快照 user-普通用户 expert-美容师 guide-美导
		 */
		identity?: string;

		/**
		 * 扫码人昵称快照
		 */
		userNickName?: string;

		/**
		 * 产品ID(验真失败时可能为空)
		 */
		productId?: number;

		/**
		 * 产品名称
		 */
		productName?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 品牌名称
		 */
		brandName?: string;

		/**
		 * 经度
		 */
		longitude?: number;

		/**
		 * 纬度
		 */
		latitude?: number;

		/**
		 * 扫码省(高德逆地理编码,坐标为空或解析失败时为空)
		 */
		province?: string;

		/**
		 * 扫码市(直辖市时高德city为空,回落取省)
		 */
		city?: string;

		/**
		 * 扫码区
		 */
		district?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface MsgMsgEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 标题
		 */
		title?: string;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 类型 积分
		 */
		type?: string;

		/**
		 * 用户id
		 */
		userId?: number;

		/**
		 * appId
		 */
		appId?: string;

		/**
		 * 状态 0未读 1已读
		 */
		status?: number;

		/**
		 * 数值
		 */
		value?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface NewsNewsEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 标题
		 */
		title?: string;

		/**
		 * 媒体类型 1:图文 2:视频 3:公众号
		 */
		type?: number;

		/**
		 * 展示方式 1 弹窗 2 首页大图轮播 3首页底部横幅
		 */
		showType?: number;

		/**
		 * 主图
		 */
		mainPic?: string;

		/**
		 * 跳转链接
		 */
		link?: string;

		/**
		 * 排序
		 */
		sort?: number;

		/**
		 * 是否启用
		 */
		status?: number;

		/**
		 * 品牌
		 */
		brandId?: number;

		/**
		 * appId
		 */
		appId?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface OrderOrderEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 订单号
		 */
		orderNum?: string;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 关联用户ID
		 */
		userId?: number;

		/**
		 * 原价
		 */
		price?: number;

		/**
		 * 优惠金额
		 */
		discount?: number;

		/**
		 * 积分数量
		 */
		points?: number;

		/**
		 * 现金数量
		 */
		cash?: number;

		/**
		 * 订单状态
		 */
		status?: number;

		/**
		 * 负责兑换的经销商
		 */
		dealerId?: number;

		/**
		 * 负责兑换的经销商名称
		 */
		dealerName?: string;

		/**
		 * 商品类型
		 */
		goodsType?: number;

		/**
		 * 领取的方式 到店 邮寄
		 */
		pickupType?: string;

		/**
		 * 支付方式
		 */
		payType?: number;

		/**
		 * 积分池 0购买 1销售
		 */
		pointsPool?: number;

		/**
		 * 领取的地址
		 */
		address?: string;

		/**
		 * 联系方式
		 */
		contact?: string;

		/**
		 * 联系电话
		 */
		phone?: string;

		/**
		 * 物流单号
		 */
		logisticsNumber?: string;

		/**
		 * 物流公司
		 */
		logisticsCompany?: string;

		/**
		 * 核销码
		 */
		verifyCode?: string;

		/**
		 * 核销时间
		 */
		verifyTime?: Date;

		/**
		 * 核销人Id
		 */
		verifyUserId?: number;

		/**
		 * 核销人名称
		 */
		verifyUserName?: string;

		/**
		 * 发货时间
		 */
		sendTime?: Date;

		/**
		 * 发货人Id
		 */
		sendUserId?: number;

		/**
		 * 发货人名称
		 */
		sendUserName?: string;

		/**
		 * 确认收货时间
		 */
		confirmTime?: Date;

		/**
		 * AppId
		 */
		appId?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 二维码
		 */
		qrCode?: string;

		/**
		 * 礼品详情
		 */
		goodsInfo?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface PosterPosterEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 标题
		 */
		title?: string;

		/**
		 * 媒体类型 1:图文 2:视频 3:公众号
		 */
		type?: number;

		/**
		 * 展示方式 1 弹窗 2 首页大图轮播 3首页底部横幅
		 */
		showType?: number;

		/**
		 * 主图
		 */
		mainPic?: string;

		/**
		 * 跳转链接
		 */
		link?: string;

		/**
		 * 排序
		 */
		sort?: number;

		/**
		 * 是否启用
		 */
		status?: number;

		/**
		 * 品牌
		 */
		brandId?: number;

		/**
		 * appId
		 */
		appId?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ProductPointEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 产品ID
		 */
		productId?: number;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 购买积分
		 */
		buyPoint?: number;

		/**
		 * 销售积分
		 */
		salePoint?: number;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 是否活动
		 */
		isActivity?: number;

		/**
		 * 开始时间
		 */
		startTime?: Date;

		/**
		 * 结束时间
		 */
		endTime?: Date;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 名称
		 */
		productName?: string;

		/**
		 * 名称
		 */
		brandName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ProductProductEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 价格
		 */
		price?: number;

		/**
		 * 主图
		 */
		mainImage?: string;

		/**
		 * 详情图
		 */
		detailImages?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 品牌名称
		 */
		brandName?: string;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 规格s
		 */
		specs?: json;

		/**
		 * 正品码与产线关联
		 */
		productno?: string;

		/**
		 * 标签
		 */
		tags?: string[];

		/**
		 * 产品手册
		 */
		manual?: string;

		/**
		 * 货号
		 */
		catNumber?: string;

		/**
		 * 购买积分
		 */
		buyPoint?: number;

		/**
		 * 销售积分
		 */
		salePoint?: number;

		/**
		 * 是否电商产品 0-否 1-是
		 */
		isEcommerce?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ProductTagEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 标签名称
		 */
		name?: string;

		/**
		 * 热度
		 */
		heat?: number;

		/**
		 * 状态 0:禁用 1:启用
		 */
		status?: number;

		/**
		 * 创建时间
		 */
		createTime?: Date;

		/**
		 * 更新时间
		 */
		updateTime?: Date;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface StaffStaffEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * openId
		 */
		openid?: string;

		/**
		 * unionId
		 */
		unionid?: string;

		/**
		 * 头像
		 */
		avatar?: string;

		/**
		 * 性别
		 */
		gender?: number;

		/**
		 * 昵称
		 */
		nickname?: string;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 关联管理员ID
		 */
		adminId?: number;

		/**
		 * 企业微信成员userid
		 */
		qywxUserId?: string;

		/**
		 * 是否删除
		 */
		isDeleted?: number;

		/**
		 * 人员主档ID(base_person.id)
		 */
		personId?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserAccountEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户ID（未注册时为空，注册授权手机号后回填）
		 */
		userId?: number;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 账户类型 0用户账户 1美容师账户
		 */
		accountType?: number;

		/**
		 * 姓名（后台新增时录入，未关联时作为显示名）
		 */
		name?: string;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 是否关联小程序用户
		 */
		isBound?: number;

		/**
		 * 当前积分
		 */
		currentPoints?: number;

		/**
		 * 累计积分
		 */
		totalPoints?: number;

		/**
		 * 销售积分
		 */
		salePoints?: number;

		/**
		 * 累计销售积分
		 */
		totalSalePoints?: number;

		/**
		 * 所属经销商ID
		 */
		dealerId?: number;

		/**
		 * 所属经销商名称
		 */
		dealerName?: string;

		/**
		 * 绑定美容师ID（userId）
		 */
		boundExpertId?: number;

		/**
		 * 绑定美容师名称
		 */
		boundExpertName?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserAccountRecordEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户id
		 */
		userId?: number;

		/**
		 * 会员电话
		 */
		phone?: string;

		/**
		 * 积分账户id
		 */
		accountId?: number;

		/**
		 * 描述
		 */
		description?: string;

		/**
		 * 积分
		 */
		points?: number;

		/**
		 * 类型 0增加 1减少
		 */
		type?: number;

		/**
		 * 来源 0用户扫码 1销售推荐 2兑换产品
		 */
		source?: string;

		/**
		 * 积分池 0购买 1销售
		 */
		pool?: number;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 订单编号
		 */
		orderNum?: string;

		/**
		 * 品牌
		 */
		brandId?: number;

		/**
		 * code
		 */
		code?: string;

		/**
		 * 状态 0未到账 1已到账 2已失效
		 */
		status?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserAddressEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户ID
		 */
		userId?: number;

		/**
		 * 联系人
		 */
		contact?: string;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 省
		 */
		province?: string;

		/**
		 * 市
		 */
		city?: string;

		/**
		 * 区
		 */
		district?: string;

		/**
		 * 地址
		 */
		address?: string;

		/**
		 * 是否默认
		 */
		isDefault?: boolean;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserCouponEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户ID
		 */
		userId?: number;

		/**
		 * 优惠券ID
		 */
		couponId?: number;

		/**
		 * 领取时间
		 */
		receivedAt?: Date;

		/**
		 * 核销时间
		 */
		usedAt?: Date;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 门店核销码
		 */
		verifyCode?: string;

		/**
		 * 核销员工ID(staff_staff.id，审计用)
		 */
		verifyStaffId?: number;

		/**
		 * 核销门店ID(dealer_dealer.id，审计用)
		 */
		verifyDealerId?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserExpertEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * openid
		 */
		openid?: string;

		/**
		 * 编号
		 */
		salerCode?: string;

		/**
		 * 姓名
		 */
		name?: string;

		/**
		 * 微信昵称
		 */
		nickName?: string;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 地区
		 */
		area?: string;

		/**
		 * 详细地址
		 */
		address?: string;

		/**
		 * 所属经销商
		 */
		dealerName?: string;

		/**
		 * 所属经销Id
		 */
		dealerId?: number;

		/**
		 * 所属门店
		 */
		storeName?: string;

		/**
		 * 所属门店ID(dealer_dealer.id,isStore=1)
		 */
		storeId?: number;

		/**
		 * 帐号状态0禁用 1 启用
		 */
		status?: number;

		/**
		 * 申请时间
		 */
		applyTime?: string;

		/**
		 * 审核时间
		 */
		auditTime?: string;

		/**
		 * 积分
		 */
		points?: number;

		/**
		 * 零钱余额
		 */
		money?: number;

		/**
		 * 创建方式
		 */
		createType?: string;

		/**
		 * 创建人
		 */
		createBy?: string;

		/**
		 * 关联管理员ID(按手机号回填,后台可指认;员工票与范围解析用)
		 */
		adminUserId?: number;

		/**
		 * 是否删除
		 */
		isDeleted?: number;

		/**
		 * 人员主档ID(base_person.id)
		 */
		personId?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserInfoEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 登录唯一ID
		 */
		unionid?: string;

		/**
		 * 头像
		 */
		avatarUrl?: string;

		/**
		 * 昵称
		 */
		nickName?: string;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 性别
		 */
		gender?: number;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 登录方式
		 */
		loginType?: number;

		/**
		 * 密码
		 */
		password?: string;

		/**
		 * 介绍
		 */
		description?: string;

		/**
		 * 真实姓名
		 */
		realName?: string;

		/**
		 * 生日
		 */
		birthday?: string;

		/**
		 * 会员码
		 */
		memberCode?: string;

		/**
		 * 宣言
		 */
		slogan?: string;

		/**
		 * 有赞openid
		 */
		yz_open_id?: string;

		/**
		 * 有赞kdt_id
		 */
		yz_kdt_id?: string;

		/**
		 * 经销商id
		 */
		dealerId?: number;

		/**
		 * 经销商名称
		 */
		dealerName?: string;

		/**
		 * 身份类型 user expert guide
		 */
		identity?: string;

		/**
		 * 身份id
		 */
		identityId?: number;

		/**
		 * 人员主档ID(base_person.id,仅员工/导购身份时写)
		 */
		personId?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserGuidePerformanceRecordEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 美导id
		 */
		guideId?: number;

		/**
		 * code
		 */
		code?: string;

		/**
		 * code
		 */
		productId?: number;

		/**
		 * code
		 */
		productName?: string;

		/**
		 * code
		 */
		brandId?: number;

		/**
		 * code
		 */
		brandName?: string;

		/**
		 * 扫码坐标 经度
		 */
		longitude?: string;

		/**
		 * 扫码坐标 纬度
		 */
		latitude?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	type json = any;

	interface BaseComm {
		/**
		 * 文件上传模式
		 */
		uploadMode(data?: any): Promise<any>;

		/**
		 * 文件上传
		 */
		upload(data?: any): Promise<any>;

		/**
		 * 参数配置
		 */
		param(data?: any): Promise<any>;

		/**
		 * 实体信息与路径
		 */
		eps(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { uploadMode: string; upload: string; param: string; eps: string };

		/**
		 * 权限状态
		 */
		_permission: { uploadMode: boolean; upload: boolean; param: boolean; eps: boolean };

		request: Service["request"];
	}

	interface BaseUser {
		/**
		 * 获取管理员信息
		 */
		getAdminInfo(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { getAdminInfo: string };

		/**
		 * 权限状态
		 */
		_permission: { getAdminInfo: boolean };

		request: Service["request"];
	}

	interface BrandBrand {
		/**
		 * findByCodePrefix
		 */
		findByCodePrefix(data?: any): Promise<any>;

		/**
		 * findByAppId
		 */
		findByAppId(data?: any): Promise<any>;

		/**
		 * findByCode
		 */
		findByCode(data?: any): Promise<any>;

		/**
		 * logoList
		 */
		logoList(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<BrandBrandEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BrandBrandEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BrandBrandEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			findByCodePrefix: string;
			findByAppId: string;
			findByCode: string;
			logoList: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			findByCodePrefix: boolean;
			findByAppId: boolean;
			findByCode: boolean;
			logoList: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface BrandConf {
		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BrandConfEntity[]>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<BrandConfEntity>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BrandConfEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { list: string; info: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { list: boolean; info: boolean; page: boolean };

		request: Service["request"];
	}

	interface CouponCoupon {
		/**
		 * my
		 */
		my(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { my: string };

		/**
		 * 权限状态
		 */
		_permission: { my: boolean };

		request: Service["request"];
	}

	interface DealerDealer {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<DealerDealerEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DealerDealerEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DealerDealerEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OpenDemoCache {
		/**
		 * 设置缓存
		 */
		set(data?: any): Promise<any>;

		/**
		 * 获得缓存
		 */
		get(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { set: string; get: string };

		/**
		 * 权限状态
		 */
		_permission: { set: boolean; get: boolean };

		request: Service["request"];
	}

	interface OpenDemoEvent {
		/**
		 * 全局事件，多进程都有效
		 */
		global(data?: any): Promise<any>;

		/**
		 * 普通事件，本进程生效
		 */
		comm(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { global: string; comm: string };

		/**
		 * 权限状态
		 */
		_permission: { global: boolean; comm: boolean };

		request: Service["request"];
	}

	interface OpenDemoGoods {
		/**
		 * entity分页查询
		 */
		entityPage(data?: any): Promise<any>;

		/**
		 * sql分页查询
		 */
		sqlPage(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<DemoGoodsEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DemoGoodsEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DemoGoodsEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			entityPage: string;
			sqlPage: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			entityPage: boolean;
			sqlPage: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OpenDemoI18n {
		/**
		 * 翻译成英文
		 */
		en(data?: any): Promise<any>;

		/**
		 * 翻译成繁体
		 */
		tw(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { en: string; tw: string };

		/**
		 * 权限状态
		 */
		_permission: { en: boolean; tw: boolean };

		request: Service["request"];
	}

	interface OpenDemoPlugin {
		/**
		 * 调用插件
		 */
		invoke(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { invoke: string };

		/**
		 * 权限状态
		 */
		_permission: { invoke: boolean };

		request: Service["request"];
	}

	interface OpenDemoQueue {
		/**
		 * addGetter
		 */
		addGetter(data?: any): Promise<any>;

		/**
		 * getter
		 */
		getter(data?: any): Promise<any>;

		/**
		 * 发送队列数据
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { addGetter: string; getter: string; add: string };

		/**
		 * 权限状态
		 */
		_permission: { addGetter: boolean; getter: boolean; add: boolean };

		request: Service["request"];
	}

	interface OpenDemoRpc {
		/**
		 * 分布式事务
		 */
		transaction(data?: any): Promise<any>;

		/**
		 * 集群事件
		 */
		event(data?: any): Promise<any>;

		/**
		 * 远程调用
		 */
		call(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { transaction: string; event: string; call: string };

		/**
		 * 权限状态
		 */
		_permission: { transaction: boolean; event: boolean; call: boolean };

		request: Service["request"];
	}

	interface OpenDemoSse {
		/**
		 * 事件流 服务端主动推送
		 */
		call(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { call: string };

		/**
		 * 权限状态
		 */
		_permission: { call: boolean };

		request: Service["request"];
	}

	interface OpenDemoTenant {
		/**
		 * 权限标识
		 */
		permission: {};

		/**
		 * 权限状态
		 */
		_permission: {};

		request: Service["request"];
	}

	interface OpenDemoTransaction {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<DemoGoodsEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DemoGoodsEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DemoGoodsEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OpenItemcodeKit {
		/**
		 * bind
		 */
		bind(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { bind: string };

		/**
		 * 权限状态
		 */
		_permission: { bind: boolean };

		request: Service["request"];
	}

	interface OpenItemcodePacklog {
		/**
		 * bind
		 */
		bind(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { bind: string };

		/**
		 * 权限状态
		 */
		_permission: { bind: boolean };

		request: Service["request"];
	}

	interface OpenMallCode {
		/**
		 * inspect
		 */
		inspect(data?: any): Promise<any>;

		/**
		 * verify
		 */
		verify(data?: any): Promise<any>;

		/**
		 * claim
		 */
		claim(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { inspect: string; verify: string; claim: string };

		/**
		 * 权限状态
		 */
		_permission: { inspect: boolean; verify: boolean; claim: boolean };

		request: Service["request"];
	}

	interface OpenMallDict {
		/**
		 * products
		 */
		products(data?: any): Promise<any>;

		/**
		 * dealers
		 */
		dealers(data?: any): Promise<any>;

		/**
		 * experts
		 */
		experts(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { products: string; dealers: string; experts: string };

		/**
		 * 权限状态
		 */
		_permission: { products: boolean; dealers: boolean; experts: boolean };

		request: Service["request"];
	}

	interface OpenMallGuide {
		/**
		 * set_stores
		 */
		set_stores(data?: any): Promise<any>;

		/**
		 * set_guides
		 */
		set_guides(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { set_stores: string; set_guides: string };

		/**
		 * 权限状态
		 */
		_permission: { set_stores: boolean; set_guides: boolean };

		request: Service["request"];
	}

	interface OpenMallNotify {
		/**
		 * staffwecom
		 */
		staffwecom(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { staffwecom: string };

		/**
		 * 权限状态
		 */
		_permission: { staffwecom: boolean };

		request: Service["request"];
	}

	interface OpenMallQuery {
		/**
		 * customer_activity
		 */
		customer_activity(data?: any): Promise<any>;

		/**
		 * guide_overview
		 */
		guide_overview(data?: any): Promise<any>;

		/**
		 * store_metrics
		 */
		store_metrics(data?: any): Promise<any>;

		/**
		 * guide_stores
		 */
		guide_stores(data?: any): Promise<any>;

		/**
		 * performance
		 */
		performance(data?: any): Promise<any>;

		/**
		 * person_map
		 */
		person_map(data?: any): Promise<any>;

		/**
		 * inventory
		 */
		inventory(data?: any): Promise<any>;

		/**
		 * transfers
		 */
		transfers(data?: any): Promise<any>;

		/**
		 * overview
		 */
		overview(data?: any): Promise<any>;

		/**
		 * products
		 */
		products(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			customer_activity: string;
			guide_overview: string;
			store_metrics: string;
			guide_stores: string;
			performance: string;
			person_map: string;
			inventory: string;
			transfers: string;
			overview: string;
			products: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			customer_activity: boolean;
			guide_overview: boolean;
			store_metrics: boolean;
			guide_stores: boolean;
			performance: boolean;
			person_map: boolean;
			inventory: boolean;
			transfers: boolean;
			overview: boolean;
			products: boolean;
		};

		request: Service["request"];
	}

	interface OpenMallStaff {
		/**
		 * bind_wecom_identity
		 */
		bind_wecom_identity(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { bind_wecom_identity: string };

		/**
		 * 权限状态
		 */
		_permission: { bind_wecom_identity: boolean };

		request: Service["request"];
	}

	interface DictInfo {
		/**
		 * 获得所有字典类型
		 */
		types(data?: any): Promise<any>;

		/**
		 * 获得字典数据
		 */
		data(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { types: string; data: string };

		/**
		 * 权限状态
		 */
		_permission: { types: boolean; data: boolean };

		request: Service["request"];
	}

	interface GlobalConfConf {
		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ConfConfEntity[]>;

		/**
		 * 权限标识
		 */
		permission: { list: string };

		/**
		 * 权限状态
		 */
		_permission: { list: boolean };

		request: Service["request"];
	}

	interface GoodsGoods {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<GoodsGoodsEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<GoodsGoodsEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: GoodsGoodsEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface GoodsShoppingCart {
		/**
		 * getCartListByBrand
		 */
		getCartListByBrand(data?: any): Promise<any>;

		/**
		 * deleteCartItems
		 */
		deleteCartItems(data?: any): Promise<any>;

		/**
		 * updateCartItem
		 */
		updateCartItem(data?: any): Promise<any>;

		/**
		 * getCartCount
		 */
		getCartCount(data?: any): Promise<any>;

		/**
		 * addToCart
		 */
		addToCart(data?: any): Promise<any>;

		/**
		 * clearCart
		 */
		clearCart(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<GoodsShoppingCartEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<GoodsShoppingCartEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: GoodsShoppingCartEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getCartListByBrand: string;
			deleteCartItems: string;
			updateCartItem: string;
			getCartCount: string;
			addToCart: string;
			clearCart: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getCartListByBrand: boolean;
			deleteCartItems: boolean;
			updateCartItem: boolean;
			getCartCount: boolean;
			addToCart: boolean;
			clearCart: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface InventoryReturn {
		/**
		 * getReturnInfo
		 */
		getReturnInfo(data?: any): Promise<any>;

		/**
		 * createReturn
		 */
		createReturn(data?: any): Promise<any>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryReturnRecordsEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { getReturnInfo: string; createReturn: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { getReturnInfo: boolean; createReturn: boolean; page: boolean };

		request: Service["request"];
	}

	interface InventoryStock {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<InventoryStockEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<InventoryStockEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryStockEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface InventoryTransfer {
		/**
		 * quickReturnInbound
		 */
		quickReturnInbound(data?: any): Promise<any>;

		/**
		 * confirmTransfer
		 */
		confirmTransfer(data?: any): Promise<any>;

		/**
		 * reportException
		 */
		reportException(data?: any): Promise<any>;

		/**
		 * revokeOutBound
		 */
		revokeOutBound(data?: any): Promise<any>;

		/**
		 * getTraceInfo
		 */
		getTraceInfo(data?: any): Promise<any>;

		/**
		 * outBound
		 */
		outBound(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<InventoryTransferEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<InventoryTransferEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryTransferEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: {
			quickReturnInbound: string;
			confirmTransfer: string;
			reportException: string;
			revokeOutBound: string;
			getTraceInfo: string;
			outBound: string;
			info: string;
			list: string;
			page: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			quickReturnInbound: boolean;
			confirmTransfer: boolean;
			reportException: boolean;
			revokeOutBound: boolean;
			getTraceInfo: boolean;
			outBound: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeCode {
		/**
		 * getInfoByCode
		 */
		getInfoByCode(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<ItemCodeCodeEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodeCodeEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeCodeEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getInfoByCode: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getInfoByCode: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodePacklog {
		/**
		 * getInfoByBoxCode
		 */
		getInfoByBoxCode(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<ItemCodePackLogEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodePackLogEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodePackLogEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getInfoByBoxCode: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getInfoByBoxCode: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeVerify {
		/**
		 * verifyCode
		 */
		verifyCode(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { verifyCode: string };

		/**
		 * 权限状态
		 */
		_permission: { verifyCode: boolean };

		request: Service["request"];
	}

	interface MsgMsg {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<MsgMsgEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<MsgMsgEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: MsgMsgEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface NewsNews {
		/**
		 * 单个信息
		 */
		info(data?: any): Promise<NewsNewsEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<NewsNewsEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: NewsNewsEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { info: string; list: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { info: boolean; list: boolean; page: boolean };

		request: Service["request"];
	}

	interface OrderOrder {
		/**
		 * 未兑换订单数量
		 */
		unExchangeOrderCount(data?: any): Promise<any>;

		/**
		 * 提交订单
		 */
		submitOrder(data?: any): Promise<any>;

		/**
		 * 核销订单
		 */
		verifyOrder(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<OrderOrderEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<OrderOrderEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: OrderOrderEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			unExchangeOrderCount: string;
			submitOrder: string;
			verifyOrder: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			unExchangeOrderCount: boolean;
			submitOrder: boolean;
			verifyOrder: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface PosterPoster {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<PosterPosterEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<PosterPosterEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: PosterPosterEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductPoint {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<ProductPointEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ProductPointEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductPointEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductProduct {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<ProductProductEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ProductProductEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductProductEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductTag {
		/**
		 * getByIds
		 */
		getByIds(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<ProductTagEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ProductTagEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductTagEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getByIds: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getByIds: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface StaffBx {
		/**
		 * 员工端激活销售积分(美容师)
		 */
		activate(data?: any): Promise<any>;

		/**
		 * 员工端口述语音转写(口述业绩用)
		 */
		transcribe(data?: any): Promise<any>;

		/**
		 * 员工端业绩登记(美导)
		 */
		add(data?: any): Promise<any>;

		/**
		 * 员工端美容师注册(门店)
		 */
		register(data?: any): Promise<any>;

		/**
		 * 员工端产品手册
		 */
		manual(data?: any): Promise<any>;

		/**
		 * 员工端存量券到店核销(门店柜台)
		 */
		verify(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			activate: string;
			transcribe: string;
			add: string;
			register: string;
			manual: string;
			verify: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			activate: boolean;
			transcribe: boolean;
			add: boolean;
			register: boolean;
			manual: boolean;
			verify: boolean;
		};

		request: Service["request"];
	}

	interface StaffGuide {
		/**
		 * 美导巡店签到
		 */
		checkin(data?: any): Promise<any>;

		/**
		 * 美导下辖门店列表
		 */
		stores(data?: any): Promise<any>;

		/**
		 * 美导近期签到记录
		 */
		visits(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { checkin: string; stores: string; visits: string };

		/**
		 * 权限状态
		 */
		_permission: { checkin: boolean; stores: boolean; visits: boolean };

		request: Service["request"];
	}

	interface StaffIdentity {
		/**
		 * 当前登录员工名下可切换的员工身份列表
		 */
		list(data?: any): Promise<StaffStaffEntity[]>;

		/**
		 * 权限标识
		 */
		permission: { list: string };

		/**
		 * 权限状态
		 */
		_permission: { list: boolean };

		request: Service["request"];
	}

	interface StaffInfo {
		/**
		 * 查询手机号可关联的管理员账号列表
		 */
		listBindAdmins(data?: any): Promise<any>;

		/**
		 * 更新用户信息
		 */
		updatePerson(data?: any): Promise<any>;

		/**
		 * 绑定小程序手机号
		 */
		bindPhone(data?: any): Promise<any>;

		/**
		 * 关联管理员账户
		 */
		bindAdmin(data?: any): Promise<any>;

		/**
		 * 获取用户信息
		 */
		person(data?: any): Promise<any>;

		/**
		 * 注销
		 */
		logoff(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			listBindAdmins: string;
			updatePerson: string;
			bindPhone: string;
			bindAdmin: string;
			person: string;
			logoff: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			listBindAdmins: boolean;
			updatePerson: boolean;
			bindPhone: boolean;
			bindAdmin: boolean;
			person: boolean;
			logoff: boolean;
		};

		request: Service["request"];
	}

	interface StaffLogin {
		/**
		 * 企业微信 OAuth2 授权回调
		 */
		callback(data?: any): Promise<any>;

		/**
		 * 企业微信 OAuth2 授权页发起
		 */
		start(data?: any): Promise<any>;

		/**
		 * 发送员工端登录短信验证码
		 */
		send(data?: any): Promise<any>;

		/**
		 * 修改密码（强制改密）
		 */
		changePassword(data?: any): Promise<any>;

		/**
		 * 刷新token
		 */
		refreshToken(data?: any): Promise<any>;

		/**
		 * 账号密码登录（安卓 App）
		 */
		account(data?: any): Promise<any>;

		/**
		 * 小程序登录
		 */
		mini(data?: any): Promise<any>;

		/**
		 * 企业微信登录
		 */
		qywx(data?: any): Promise<any>;

		/**
		 * 员工端短信验证码登录
		 */
		sms(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			callback: string;
			start: string;
			send: string;
			changePassword: string;
			refreshToken: string;
			account: string;
			mini: string;
			qywx: string;
			sms: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			callback: boolean;
			start: boolean;
			send: boolean;
			changePassword: boolean;
			refreshToken: boolean;
			account: boolean;
			mini: boolean;
			qywx: boolean;
			sms: boolean;
		};

		request: Service["request"];
	}

	interface StaffQywx {
		/**
		 * 刷新企业微信小程序会话
		 */
		session(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { session: string };

		/**
		 * 权限状态
		 */
		_permission: { session: boolean };

		request: Service["request"];
	}

	interface StaffTicket {
		/**
		 * 签发员工票(120 秒有效,10 次/分钟)
		 */
		issue(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { issue: string };

		/**
		 * 权限状态
		 */
		_permission: { issue: boolean };

		request: Service["request"];
	}

	interface Swagger {
		/**
		 * 获得Swagger JSON数据
		 */
		json(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { json: string };

		/**
		 * 权限状态
		 */
		_permission: { json: boolean };

		request: Service["request"];
	}

	interface UserAccount {
		/**
		 * getAccountInfoByUserId
		 */
		getAccountInfoByUserId(data?: any): Promise<any>;

		/**
		 * addSalerPointsByCode
		 */
		addSalerPointsByCode(data?: any): Promise<any>;

		/**
		 * addUserPointsByCode
		 */
		addUserPointsByCode(data?: any): Promise<any>;

		/**
		 * listByUserId
		 */
		listByUserId(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<UserAccountEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserAccountEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserAccountEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: {
			getAccountInfoByUserId: string;
			addSalerPointsByCode: string;
			addUserPointsByCode: string;
			listByUserId: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getAccountInfoByUserId: boolean;
			addSalerPointsByCode: boolean;
			addUserPointsByCode: boolean;
			listByUserId: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
		};

		request: Service["request"];
	}

	interface UserAccountRecord {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<UserAccountRecordEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserAccountRecordEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserAccountRecordEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserAddress {
		/**
		 * 默认地址
		 */
		default(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<UserAddressEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserAddressEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserAddressEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			default: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			default: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserComm {
		/**
		 * 获取微信公众号配置
		 */
		wxMpConfig(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { wxMpConfig: string };

		/**
		 * 权限状态
		 */
		_permission: { wxMpConfig: boolean };

		request: Service["request"];
	}

	interface UserCoupon {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<UserCouponEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserCouponEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserCouponEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserExpert {
		/**
		 * register
		 */
		register(data?: any): Promise<any>;

		/**
		 * 获取当前美容师的门店信息
		 */
		dealer(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<UserExpertEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserExpertEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserExpertEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			register: string;
			dealer: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			register: boolean;
			dealer: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserInfo {
		/**
		 * 更新用户密码
		 */
		updatePassword(data?: any): Promise<any>;

		/**
		 * 绑定手机号
		 */
		bindMiniPhone(data?: any): Promise<any>;

		/**
		 * 更新用户信息
		 */
		updatePerson(data?: any): Promise<any>;

		/**
		 * 获取用户信息
		 */
		person(data?: any): Promise<any>;

		/**
		 * 注销
		 */
		logoff(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			updatePassword: string;
			bindMiniPhone: string;
			updatePerson: string;
			person: string;
			logoff: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			updatePassword: boolean;
			bindMiniPhone: boolean;
			updatePerson: boolean;
			person: boolean;
			logoff: boolean;
		};

		request: Service["request"];
	}

	interface UserLogin {
		/**
		 * 刷新token
		 */
		refreshToken(data?: any): Promise<any>;

		/**
		 * 绑定小程序手机号
		 */
		miniPhone(data?: any): Promise<any>;

		/**
		 * 一键手机号登录
		 */
		uniPhone(data?: any): Promise<any>;

		/**
		 * 密码登录
		 */
		password(data?: any): Promise<any>;

		/**
		 * 图片验证码
		 */
		captcha(data?: any): Promise<any>;

		/**
		 * 验证码
		 */
		smsCode(data?: any): Promise<any>;

		/**
		 * 手机号登录
		 */
		phone(data?: any): Promise<any>;

		/**
		 * 小程序登录
		 */
		mini(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			refreshToken: string;
			miniPhone: string;
			uniPhone: string;
			password: string;
			captcha: string;
			smsCode: string;
			phone: string;
			mini: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			refreshToken: boolean;
			miniPhone: boolean;
			uniPhone: boolean;
			password: boolean;
			captcha: boolean;
			smsCode: boolean;
			phone: boolean;
			mini: boolean;
		};

		request: Service["request"];
	}

	interface UserPerformance {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<UserGuidePerformanceRecordEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserGuidePerformanceRecordEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserGuidePerformanceRecordEntity[];
			[key: string]: any;
		}>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	type Service = {
		/**
		 * 基础请求
		 */
		request(options?: {
			url: string;
			method?: "POST" | "GET" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS";
			data?: any;
			params?: any;
			headers?: {
				authorization?: string;
				[key: string]: any;
			};
			timeout?: number;
			proxy?: boolean;
			[key: string]: any;
		}): Promise<any>;

		base: { comm: BaseComm; user: BaseUser };
		brand: { brand: BrandBrand; conf: BrandConf };
		coupon: { coupon: CouponCoupon };
		dealer: { dealer: DealerDealer };
		open: {
			demo: {
				cache: OpenDemoCache;
				event: OpenDemoEvent;
				goods: OpenDemoGoods;
				i18n: OpenDemoI18n;
				plugin: OpenDemoPlugin;
				queue: OpenDemoQueue;
				rpc: OpenDemoRpc;
				sse: OpenDemoSse;
				tenant: OpenDemoTenant;
				transaction: OpenDemoTransaction;
			};
			itemcode: { kit: OpenItemcodeKit; packlog: OpenItemcodePacklog };
			mall: {
				code: OpenMallCode;
				dict: OpenMallDict;
				guide: OpenMallGuide;
				notify: OpenMallNotify;
				query: OpenMallQuery;
				staff: OpenMallStaff;
			};
		};
		dict: { info: DictInfo };
		globalConf: { conf: GlobalConfConf };
		goods: { goods: GoodsGoods; shoppingCart: GoodsShoppingCart };
		inventory: { return: InventoryReturn; stock: InventoryStock; transfer: InventoryTransfer };
		itemcode: { code: ItemcodeCode; packlog: ItemcodePacklog; verify: ItemcodeVerify };
		msg: { msg: MsgMsg };
		news: { news: NewsNews };
		order: { order: OrderOrder };
		poster: { poster: PosterPoster };
		product: { point: ProductPoint; product: ProductProduct; tag: ProductTag };
		staff: {
			bx: StaffBx;
			guide: StaffGuide;
			identity: StaffIdentity;
			info: StaffInfo;
			login: StaffLogin;
			qywx: StaffQywx;
			ticket: StaffTicket;
		};
		swagger: Swagger;
		user: {
			account: UserAccount;
			accountRecord: UserAccountRecord;
			address: UserAddress;
			comm: UserComm;
			coupon: UserCoupon;
			expert: UserExpert;
			info: UserInfo;
			login: UserLogin;
			performance: UserPerformance;
		};
	};

	type DictKey = string;
}
