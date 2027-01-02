declare namespace Eps {
	interface BaseSysDepartmentEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 部门名称
		 */
		name?: string;

		/**
		 * 创建者ID
		 */
		userId?: number;

		/**
		 * 上级部门ID
		 */
		parentId?: number;

		/**
		 * 排序
		 */
		orderNum?: number;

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

	interface BaseSysLogEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户ID
		 */
		userId?: number;

		/**
		 * 行为
		 */
		action?: string;

		/**
		 * ip
		 */
		ip?: string;

		/**
		 * 参数
		 */
		params?: json;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 姓名
		 */
		name?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface BaseSysMenuEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 父菜单ID
		 */
		parentId?: number;

		/**
		 * 菜单名称
		 */
		name?: string;

		/**
		 * 菜单地址
		 */
		router?: string;

		/**
		 * 权限标识
		 */
		perms?: string;

		/**
		 * 类型 0-目录 1-菜单 2-按钮
		 */
		type?: number;

		/**
		 * 图标
		 */
		icon?: string;

		/**
		 * 排序
		 */
		orderNum?: number;

		/**
		 * 视图地址
		 */
		viewPath?: string;

		/**
		 * 路由缓存
		 */
		keepAlive?: boolean;

		/**
		 * 是否显示
		 */
		isShow?: boolean;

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

	interface BaseSysParamEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 键
		 */
		keyName?: string;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 数据
		 */
		data?: string;

		/**
		 * 数据类型 0-字符串 1-富文本 2-文件
		 */
		dataType?: number;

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

	interface BaseSysRoleEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 用户ID
		 */
		userId?: string;

		/**
		 * level
		 */
		level?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 角色标签
		 */
		label?: string;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 数据权限是否关联上下级
		 */
		relevance?: boolean;

		/**
		 * 菜单权限
		 */
		menuIdList?: json;

		/**
		 * 部门权限
		 */
		departmentIdList?: json;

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

	interface BaseSysUserEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 部门ID
		 */
		departmentId?: number;

		/**
		 * 创建者ID
		 */
		userId?: number;

		/**
		 * 姓名
		 */
		name?: string;

		/**
		 * 用户名
		 */
		username?: string;

		/**
		 * 密码
		 */
		password?: string;

		/**
		 * 密码版本, 作用是改完密码，让原来的token失效
		 */
		passwordV?: number;

		/**
		 * 是否需强制改密 0否 1是
		 */
		mustChangePassword?: number;

		/**
		 * 昵称
		 */
		nickName?: string;

		/**
		 * 头像
		 */
		headImg?: string;

		/**
		 * 手机
		 */
		phone?: string;

		/**
		 * 邮箱
		 */
		email?: string;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 状态 0-禁用 1-启用
		 */
		status?: number;

		/**
		 * socketId
		 */
		socketId?: string;

		/**
		 * 所属经销商ID
		 */
		dealerId?: number;

		/**
		 * 所属经销商名称
		 */
		dealerName?: string;

		/**
		 * 代理品牌ids
		 */
		brandIds?: string[];

		/**
		 * 是否是导入
		 */
		isImport?: number;

		/**
		 * 是否被删除
		 */
		isDeleted?: number;

		/**
		 * qywxUserId
		 */
		qywxUserId?: string;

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

	interface BrandThemeEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 主题名称
		 */
		name?: string;

		/**
		 * 主题唯一编码
		 */
		code?: string;

		/**
		 * 主色
		 */
		primaryColor?: string;

		/**
		 * 主色深端（按压态/渐变深端/积分数字深色）
		 */
		primaryColorDark?: string;

		/**
		 * 主色浅端（装饰渐变用）
		 */
		primaryColorLight?: string;

		/**
		 * 主色浅底
		 */
		primaryBg?: string;

		/**
		 * 主色浅底描边
		 */
		primaryBorder?: string;

		/**
		 * 积分数字色
		 */
		points?: string;

		/**
		 * 排序
		 */
		sortOrder?: number;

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

	interface DatapanelDealerDailyReportEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 经销商ID
		 */
		dealerId?: number;

		/**
		 * 经销商名称
		 */
		dealerName?: string;

		/**
		 * 报告日期(YYYY-MM-DD)
		 */
		reportDate?: Date;

		/**
		 * SKU总数
		 */
		totalSku?: number;

		/**
		 * 库存总量
		 */
		totalInventory?: number;

		/**
		 * 库存总值（分）
		 */
		totalInventoryValue?: BigInt;

		/**
		 * 当日入库数量
		 */
		dailyInbound?: number;

		/**
		 * 当日出库数量
		 */
		dailyOutbound?: number;

		/**
		 * 出库中订单数
		 */
		transferOutTransit?: number;

		/**
		 * 确认收货单数
		 */
		transferCompleted?: number;

		/**
		 * SKU增长率(%)
		 */
		skuGrowthRate?: number;

		/**
		 * 库存变化率(%)
		 */
		inventoryChangeRate?: number;

		/**
		 * 库存总值变化率(%)
		 */
		inventoryValueChangeRate?: number;

		/**
		 * 数据状态: pending-待处理, processing-计算中, completed-已完成, failed-失败
		 */
		status?: string;

		/**
		 * 备注/错误信息
		 */
		remark?: string;

		/**
		 * 数据生成时间
		 */
		generatedAt?: Date;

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

	interface DatapanelPlatformMonthlyReportEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 报告日期(YYYY-MM-DD)
		 */
		reportDate?: Date;

		/**
		 * 生成码数量
		 */
		genCodesCount?: number;

		/**
		 * 绑定产品数
		 */
		bindProductsCount?: number;

		/**
		 * 绑定产品值
		 */
		bindProductsValue?: number;

		/**
		 * 销量
		 */
		salesCount?: number;

		/**
		 * 销售额
		 */
		salesValue?: number;

		/**
		 * 数据生成时间
		 */
		generatedAt?: Date;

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

	interface DealerBrandEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 经销商ID
		 */
		dealerId?: number;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 代理级别
		 */
		level?: number;

		/**
		 * 授权书文件
		 */
		authorizationFile?: string;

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
		 * 昵称
		 */
		userName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface DictInfoEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 类型ID
		 */
		typeId?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 值
		 */
		value?: string;

		/**
		 * 排序
		 */
		orderNum?: number;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 父ID
		 */
		parentId?: number;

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

	interface DictTypeEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 标识
		 */
		key?: string;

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
		 * 当前库存量
		 */
		currentStockQuantity?: number;

		/**
		 * 累计存量
		 */
		totalStockQuantity?: number;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface GoodsStockEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 产品ID
		 */
		goodsId?: number;

		/**
		 * 累计存量
		 */
		totalStockQuantity?: number;

		/**
		 * 当前库存量
		 */
		currentStockQuantity?: number;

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

	interface GoodsStockRecordEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 产品ID
		 */
		goodsId?: number;

		/**
		 * 变动数量
		 */
		changeQuantity?: number;

		/**
		 * 变动类型 1:入库 2:出库
		 */
		changeType?: string;

		/**
		 * 变动原因
		 */
		reason?: string;

		/**
		 * 变动前库存量
		 */
		beforeStockQuantity?: number;

		/**
		 * 变动后库存量
		 */
		afterStockQuantity?: number;

		/**
		 * 操作人ID
		 */
		operatorId?: number;

		/**
		 * 操作人名称
		 */
		operatorName?: string;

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

	interface InventoryAdjustEntity {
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
		 * 变动数量
		 */
		adjustQuantity?: number;

		/**
		 * 变动类型 1:入库 2:出库
		 */
		adjustType?: number;

		/**
		 * 变动原因
		 */
		reason?: string;

		/**
		 * 变动前库存量
		 */
		beforeStockQuantity?: number;

		/**
		 * 变动后库存量
		 */
		afterStockQuantity?: number;

		/**
		 * 操作人ID
		 */
		operatorId?: number;

		/**
		 * 操作人名称
		 */
		operatorName?: string;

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
		 * 省
		 */
		province?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventorySoldRecordsEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 码值
		 */
		codeValue?: string;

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
		 * 所在经销商ID
		 */
		soldDealerId?: number;

		/**
		 * 所在经销商名称
		 */
		soldDealerName?: string;

		/**
		 * 售出时间
		 */
		soldTime?: Date;

		/**
		 * 购买人ID
		 */
		buyerId?: number;

		/**
		 * 退货状态 0-未退 1-已退
		 */
		returnStatus?: number;

		/**
		 * 退货时间
		 */
		returnedAt?: Date;

		/**
		 * 关联退货记录ID
		 */
		returnId?: number;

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
		 * 级别
		 */
		dealerLevel?: number;

		/**
		 * 名称
		 */
		parentDealerName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodeBatchEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 产品ID
		 */
		productId?: number;

		/**
		 * 生成数量
		 */
		generateQuantity?: number;

		/**
		 * 起始序列号（创建批次时原子预分配区间的起点，含）
		 */
		sequenceStart?: BigInt;

		/**
		 * 使用数量
		 */
		useCount?: number;

		/**
		 * 生成时间
		 */
		generateTime?: Date;

		/**
		 * 操作人ID
		 */
		operatorId?: number;

		/**
		 * Excel文件路径
		 */
		excelPath?: string;

		/**
		 * 码类型
		 */
		type?: string;

		/**
		 * 状态0:待生成 1:生成完成 2:生成失败
		 */
		status?: number;

		/**
		 * 生成进度0-100
		 */
		progress?: smallint;

		/**
		 * 进度说明/失败原因摘要
		 */
		progressText?: string;

		/**
		 * 密码
		 */
		password?: string;

		/**
		 * 下载用户
		 */
		downloadUserIds?: string[];

		/**
		 * 下载时间
		 */
		downloadTime?: Date;

		/**
		 * 结束序列号
		 */
		endSequenceNumber?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 姓名
		 */
		operatorName?: string;

		/**
		 * 名称
		 */
		brandName?: string;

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
		 * 批次号
		 */
		batchNo?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodeDestoryLogEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 销毁人
		 */
		destoryUserId?: number;

		/**
		 * 销毁人名称
		 */
		destoryUserName?: string;

		/**
		 * 销毁时间
		 */
		destoryTime?: Date;

		/**
		 * 销毁原因
		 */
		destoryReason?: string;

		/**
		 * 撤销人
		 */
		revertUserId?: number;

		/**
		 * 撤销人名称
		 */
		revertUserName?: string;

		/**
		 * 撤销时间
		 */
		revertTime?: Date;

		/**
		 * 包含的码值
		 */
		destoryCodes?: string[];

		/**
		 * 销毁状态 0:未销毁 1:已销毁 2:已撤销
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

	interface ItemCodeKitLogEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 操作人名称
		 */
		binderName?: string;

		/**
		 * 商品名称
		 */
		productName?: string;

		/**
		 * 正品码
		 */
		productno?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 品牌名称
		 */
		brandName?: string;

		/**
		 * 操作时间
		 */
		bindTime?: Date;

		/**
		 * 主码
		 */
		mainCode?: string;

		/**
		 * 绑定数据详情
		 */
		bindCodes?: string[];

		/**
		 * 撤销人ID
		 */
		revertOperatorId?: number;

		/**
		 * 撤销人名称
		 */
		revertOperatorName?: string;

		/**
		 * 撤销时间
		 */
		revertTime?: Date;

		/**
		 * 绑定状态  0-待确认 1-已确认 2-已撤销 3-绑定失败
		 */
		status?: number;

		/**
		 * 错误信息
		 */
		errorMessage?: string;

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

	interface ItemCodeProductBatchEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 批次号
		 */
		batchNo?: string;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 品牌名称
		 */
		brandName?: string;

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
		 * 检测报告列表
		 */
		reports?: json;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 是否删除 0-否 1-是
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
		 * 手机号
		 */
		phone?: string;

		/**
		 * 头像
		 */
		avatarUrl?: string;

		/**
		 * 生成批次ID
		 */
		batchId?: number;

		/**
		 * 所在经销商名称
		 */
		currentDealerName?: string;

		/**
		 * 是否已售出
		 */
		isSold?: number;

		/**
		 * 售出时间
		 */
		soldTime?: Date;

		/**
		 * 昵称
		 */
		buyerNickName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface OpenAppCredentialEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 授权品牌ID集合（* = 全部品牌，空 = 无授权）
		 */
		brandIds?: string[];

		/**
		 * 授权接口集合（dict:read/code:inspect/code:verify/code:claim，空 = 无授权）
		 */
		scopes?: string[];

		/**
		 * 开放通道 AppId
		 */
		appId?: string;

		/**
		 * 开放通道 AppSecret（HMAC 需原始值，明文存储；加密挂账随密钥治理）
		 */
		appSecret?: string;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 备注（签发给哪个系统）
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

	interface OpenNotifyOutboxEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 全局唯一事件ID
		 */
		eventId?: string;

		/**
		 * 事件类型（OUTBOX_EVENT_TYPES，见开放通道契约）
		 */
		type?: string;

		/**
		 * 事件载荷(JSON)
		 */
		payload?: json;

		/**
		 * 目标商城事件接口
		 */
		target?: string;

		/**
		 * 目标商城凭据AppId（HMAC 签名用）
		 */
		targetAppId?: string;

		/**
		 * 状态
		 */
		status?: number;

		/**
		 * 已重试次数
		 */
		retryCount?: number;

		/**
		 * 下次投递时间
		 */
		nextRetryTime?: Date;

		/**
		 * 进入死信时间
		 */
		deadLetterTime?: Date;

		/**
		 * 最近一次投递错误
		 */
		lastError?: json;

		/**
		 * 关联业务类型(transfer/return/warning 等)
		 */
		relatedType?: string;

		/**
		 * 关联业务ID
		 */
		relatedId?: number;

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
		 * 名称
		 */
		brandName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface OrderGoodsEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 订单ID
		 */
		orderId?: number;

		/**
		 * 商品ID
		 */
		goodsId?: number;

		/**
		 * 商品名称
		 */
		goodsName?: string;

		/**
		 * 商品数量
		 */
		goodsCount?: number;

		/**
		 * 商品单价
		 */
		goodsPrice?: number;

		/**
		 * 商品总价
		 */
		goodsTotalPrice?: number;

		/**
		 * 商品图片
		 */
		goodsImage?: string;

		/**
		 * 商品描述
		 */
		goodsDescription?: string;

		/**
		 * 商品快照
		 */
		goodsSnapshot?: string;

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

	interface PluginInfoEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * 简介
		 */
		description?: string;

		/**
		 * Key名
		 */
		keyName?: string;

		/**
		 * Hook
		 */
		hook?: string;

		/**
		 * 描述
		 */
		readme?: string;

		/**
		 * 版本
		 */
		version?: string;

		/**
		 * Logo(base64)
		 */
		logo?: string;

		/**
		 * 作者
		 */
		author?: string;

		/**
		 * 状态 0-禁用 1-启用
		 */
		status?: number;

		/**
		 * 内容
		 */
		content?: json;

		/**
		 * ts内容
		 */
		tsContent?: json;

		/**
		 * 插件的plugin.json
		 */
		pluginJson?: json;

		/**
		 * 配置
		 */
		config?: json;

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
		 * 名称
		 */
		brandName?: string;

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
		 * 货号
		 */
		productCatNumber?: string;

		/**
		 * 价格
		 */
		productPrice?: number;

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

	interface ProductSpecEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 规格名称
		 */
		name?: string;

		/**
		 * 规格类型
		 */
		type?: number;

		/**
		 * 可选值
		 */
		options?: json;

		/**
		 * 排序号
		 */
		order?: number;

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

	interface RecycleDataEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 表
		 */
		entityInfo?: json;

		/**
		 * 操作人
		 */
		userId?: number;

		/**
		 * 被删除的数据
		 */
		data?: json;

		/**
		 * 请求的接口
		 */
		url?: string;

		/**
		 * 请求参数
		 */
		params?: json;

		/**
		 * 删除数据条数
		 */
		count?: number;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 姓名
		 */
		userName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface SpaceInfoEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 地址
		 */
		url?: string;

		/**
		 * 类型
		 */
		type?: string;

		/**
		 * 分类ID
		 */
		classifyId?: number;

		/**
		 * 文件id
		 */
		fileId?: string;

		/**
		 * 文件名
		 */
		name?: string;

		/**
		 * 文件大小
		 */
		size?: number;

		/**
		 * 文档版本
		 */
		version?: number;

		/**
		 * 文件位置
		 */
		key?: string;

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

	interface SpaceTypeEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 类别名称
		 */
		name?: string;

		/**
		 * 父分类ID
		 */
		parentId?: number;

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

	interface TaskInfoEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 任务ID
		 */
		jobId?: string;

		/**
		 * 任务配置
		 */
		repeatConf?: string;

		/**
		 * 名称
		 */
		name?: string;

		/**
		 * cron
		 */
		cron?: string;

		/**
		 * 最大执行次数 不传为无限次
		 */
		limit?: number;

		/**
		 * 每间隔多少毫秒执行一次 如果cron设置了 这项设置就无效
		 */
		every?: number;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 状态 0-停止 1-运行
		 */
		status?: number;

		/**
		 * 开始时间
		 */
		startDate?: Date;

		/**
		 * 结束时间
		 */
		endDate?: Date;

		/**
		 * 数据
		 */
		data?: string;

		/**
		 * 执行的service实例ID
		 */
		service?: string;

		/**
		 * 状态 0-系统 1-用户
		 */
		type?: number;

		/**
		 * 下一次执行时间
		 */
		nextRunTime?: Date;

		/**
		 * 状态 0-cron 1-时间间隔
		 */
		taskType?: number;

		/**
		 * undefined
		 */
		lastExecuteTime?: Date;

		/**
		 * undefined
		 */
		lockExpireTime?: Date;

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
		 * 昵称
		 */
		nickName?: string;

		/**
		 * 手机号
		 */
		userPhone?: string;

		/**
		 * 头像
		 */
		avatarUrl?: string;

		/**
		 * 身份类型 user expert guide
		 */
		identity?: string;

		/**
		 * 身份id
		 */
		identityExtId?: number;

		/**
		 * 名称
		 */
		expertDealerName?: string;

		/**
		 * 名称
		 */
		brandName?: string;

		/**
		 * 名称
		 */
		expertParentDealerName?: string;

		/**
		 * 名称
		 */
		accountParentDealerName?: string;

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

	interface UserGuideEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 业务员编号
		 */
		guideCode?: string;

		/**
		 * 业务员姓名
		 */
		name?: string;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 所属经销商
		 */
		dealerName?: string;

		/**
		 * 所属经销Id
		 */
		dealerId?: number;

		/**
		 * 归属品牌Id（导入时指定，管理端品牌筛选优先按此字段）
		 */
		brandId?: number;

		/**
		 * 归属品牌名称
		 */
		brandName?: string;

		/**
		 * 帐号状态 0禁用 1 启用
		 */
		status?: number;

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
		 * 名称
		 */
		dealerName1?: string;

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
		 * 业务员姓名
		 */
		guideName?: string;

		/**
		 * 所属经销商
		 */
		dealerName?: string;

		/**
		 * 业务员编号
		 */
		guideCode?: string;

		/**
		 * 所在经销商名称
		 */
		storeName?: string;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserWxEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 小程序 appId
		 */
		appId?: string;

		/**
		 * 微信unionid
		 */
		unionid?: string;

		/**
		 * 微信openid
		 */
		openid?: string;

		/**
		 * 头像
		 */
		avatarUrl?: string;

		/**
		 * 昵称
		 */
		nickName?: string;

		/**
		 * 性别 0-未知 1-男 2-女
		 */
		gender?: number;

		/**
		 * 语言
		 */
		language?: string;

		/**
		 * 城市
		 */
		city?: string;

		/**
		 * 省份
		 */
		province?: string;

		/**
		 * 国家
		 */
		country?: string;

		/**
		 * 类型 0-小程序 1-公众号 2-H5 3-APP
		 */
		type?: number;

		/**
		 * 所属经销商ID
		 */
		dealerId?: number;

		/**
		 * 所属经销商名称
		 */
		dealerName?: string;

		/**
		 * 身份 0-普通用户 1-美容师 2-美容顾问
		 */
		identity?: number;

		/**
		 * 品牌ID
		 */
		brandId?: number;

		/**
		 * 手机号
		 */
		phone?: string;

		/**
		 * 宣言
		 */
		slogan?: string;

		/**
		 * 会员码
		 */
		memberCode?: string;

		/**
		 * 生日
		 */
		birthday?: string;

		/**
		 * 创建时间
		 */
		createTime?: string;

		/**
		 * 更新时间
		 */
		updateTime?: string;

		/**
		 * 当前积分
		 */
		currentPoints?: number;

		/**
		 * 累计积分
		 */
		totalPoints?: number;

		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface WarningWarningEntity {
		/**
		 * ID
		 */
		id?: number;

		/**
		 * 经销商 id
		 */
		dealerId?: number;

		/**
		 * 经销商名称
		 */
		dealerName?: string;

		/**
		 * 报警类型 STOCK_LOW 库存低报警 STOCK_HIGH 库存高报警  CROSS_AREA 窜货预警 SLOW_MOVING 滞销预警
		 */
		warningType?: string;

		/**
		 * 预警等级 1 2 3
		 */
		level?: number;

		/**
		 * 报警详情
		 */
		detail?: string;

		/**
		 * 状态 0-未处理 1-已处理
		 */
		status?: number;

		/**
		 * 触发时间
		 */
		triggerTime?: Date;

		/**
		 * 处理人ID
		 */
		handlerId?: number;

		/**
		 * 处理人名称
		 */
		handlerName?: string;

		/**
		 * 处理时间
		 */
		handleTime?: Date;

		/**
		 * 备注
		 */
		remark?: string;

		/**
		 * 元数据
		 */
		meta?: string;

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

	interface BaseCoding {
		/**
		 * 获取模块目录结构
		 */
		getModuleTree(data?: any): Promise<any>;

		/**
		 * 创建代码
		 */
		createCode(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { getModuleTree: string; createCode: string };

		/**
		 * 权限状态
		 */
		_permission: { getModuleTree: boolean; createCode: boolean };

		request: Service["request"];
	}

	interface BaseComm {
		/**
		 * 修改密码
		 */
		changePassword(data?: any): Promise<any>;

		/**
		 * 修改个人信息
		 */
		personUpdate(data?: any): Promise<any>;

		/**
		 * 文件上传模式
		 */
		uploadMode(data?: any): Promise<any>;

		/**
		 * 权限与菜单
		 */
		permmenu(data?: any): Promise<any>;

		/**
		 * 编程
		 */
		program(data?: any): Promise<any>;

		/**
		 * 个人信息
		 */
		person(data?: any): Promise<any>;

		/**
		 * 文件上传
		 */
		upload(data?: any): Promise<any>;

		/**
		 * 退出
		 */
		logout(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			changePassword: string;
			personUpdate: string;
			uploadMode: string;
			permmenu: string;
			program: string;
			person: string;
			upload: string;
			logout: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			changePassword: boolean;
			personUpdate: boolean;
			uploadMode: boolean;
			permmenu: boolean;
			program: boolean;
			person: boolean;
			upload: boolean;
			logout: boolean;
		};

		request: Service["request"];
	}

	interface BaseIdentity {
		/**
		 * 选择/切换身份并重新签发 token
		 */
		select(data?: any): Promise<any>;

		/**
		 * 当前登录人可用身份列表
		 */
		list(data?: any): Promise<any[]>;

		/**
		 * 权限标识
		 */
		permission: { select: string; list: string };

		/**
		 * 权限状态
		 */
		_permission: { select: boolean; list: boolean };

		request: Service["request"];
	}

	interface BaseLogin {
		/**
		 * 发送登录短信验证码
		 */
		send(data?: any): Promise<any>;

		/**
		 * 短信验证码登录
		 */
		sms(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { send: string; sms: string };

		/**
		 * 权限状态
		 */
		_permission: { send: boolean; sms: boolean };

		request: Service["request"];
	}

	interface BaseOpen {
		/**
		 * 刷新token
		 */
		refreshToken(data?: any): Promise<any>;

		/**
		 * 验证码
		 */
		captcha(data?: any): Promise<any>;

		/**
		 * 登录
		 */
		login(data?: any): Promise<any>;

		/**
		 * 获得网页内容的参数值
		 */
		html(data?: any): Promise<any>;

		/**
		 * 实体信息与路径
		 */
		eps(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			refreshToken: string;
			captcha: string;
			login: string;
			html: string;
			eps: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			refreshToken: boolean;
			captcha: boolean;
			login: boolean;
			html: boolean;
			eps: boolean;
		};

		request: Service["request"];
	}

	interface BasePerson {
		/**
		 * 手工绑定身份标识到人员主档
		 */
		bindIdentityManual(data?: any): Promise<any>;

		/**
		 * 解绑人员身份标识
		 */
		unbindIdentity(data?: any): Promise<any>;

		/**
		 * 标记/恢复手机号为公用号
		 */
		setPhoneShared(data?: any): Promise<any>;

		/**
		 * 改挂源表行到指定主档或新建主档
		 */
		moveSourceRow(data?: any): Promise<any>;

		/**
		 * 人员主档详情（标识/关联档案/冲突）
		 */
		personDetail(data?: any): Promise<any>;

		/**
		 * 身份对账冲突清单
		 */
		conflictList(data?: any): Promise<any>;

		/**
		 * 合并两个人员主档
		 */
		mergePersons(data?: any): Promise<any>;

		/**
		 * 人员状态变更（在职/离职停用）
		 */
		changeStatus(data?: any): Promise<any>;

		/**
		 * 人员主档分页列表
		 */
		personPage(data?: any): Promise<any>;

		/**
		 * 人员主档人工操作审计日志
		 */
		opLogs(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			bindIdentityManual: string;
			unbindIdentity: string;
			setPhoneShared: string;
			moveSourceRow: string;
			personDetail: string;
			conflictList: string;
			mergePersons: string;
			changeStatus: string;
			personPage: string;
			opLogs: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			bindIdentityManual: boolean;
			unbindIdentity: boolean;
			setPhoneShared: boolean;
			moveSourceRow: boolean;
			personDetail: boolean;
			conflictList: boolean;
			mergePersons: boolean;
			changeStatus: boolean;
			personPage: boolean;
			opLogs: boolean;
		};

		request: Service["request"];
	}

	interface BaseSysDepartment {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 排序
		 */
		order(data?: any): Promise<any>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BaseSysDepartmentEntity[]>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { delete: string; update: string; order: string; list: string; add: string };

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			order: boolean;
			list: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface BaseSysLog {
		/**
		 * 日志保存时间
		 */
		setKeep(data?: any): Promise<any>;

		/**
		 * 获得日志保存时间
		 */
		getKeep(data?: any): Promise<any>;

		/**
		 * 清理
		 */
		clear(data?: any): Promise<any>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BaseSysLogEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { setKeep: string; getKeep: string; clear: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { setKeep: boolean; getKeep: boolean; clear: boolean; page: boolean };

		request: Service["request"];
	}

	interface BaseSysMenu {
		/**
		 * 创建代码
		 */
		create(data?: any): Promise<any>;

		/**
		 * 导出
		 */
		export(data?: any): Promise<any>;

		/**
		 * 导入
		 */
		import(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 解析
		 */
		parse(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<BaseSysMenuEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BaseSysMenuEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BaseSysMenuEntity[];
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
			create: string;
			export: string;
			import: string;
			delete: string;
			update: string;
			parse: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			create: boolean;
			export: boolean;
			import: boolean;
			delete: boolean;
			update: boolean;
			parse: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface BaseSysParam {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 获得网页内容的参数值
		 */
		html(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<BaseSysParamEntity>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BaseSysParamEntity[];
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
			html: string;
			info: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			html: boolean;
			info: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface BaseSysRole {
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
		info(data?: any): Promise<BaseSysRoleEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BaseSysRoleEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BaseSysRoleEntity[];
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

	interface BaseSysUser {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 移动部门
		 */
		move(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<BaseSysUserEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BaseSysUserEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BaseSysUserEntity[];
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
			move: string;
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
			move: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface BrandBrand {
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

	interface BrandConf {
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
		info(data?: any): Promise<BrandConfEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BrandConfEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BrandConfEntity[];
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

	interface BrandTheme {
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
		info(data?: any): Promise<BrandThemeEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<BrandThemeEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BrandThemeEntity[];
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

	interface CouponCoupon {
		/**
		 * usercoupons
		 */
		usercoupons(data?: any): Promise<any>;

		/**
		 * assign
		 */
		assign(data?: any): Promise<any>;

		/**
		 * verify
		 */
		verify(data?: any): Promise<any>;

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
		info(data?: any): Promise<CouponCouponEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<CouponCouponEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: CouponCouponEntity[];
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
			usercoupons: string;
			assign: string;
			verify: string;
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
			usercoupons: boolean;
			assign: boolean;
			verify: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface DatapanelDealerDashboard {
		/**
		 * productsalesanalysis
		 */
		productsalesanalysis(data?: any): Promise<any>;

		/**
		 * categoryDistribution
		 */
		categoryDistribution(data?: any): Promise<any>;

		/**
		 * generateDailyReport
		 */
		generateDailyReport(data?: any): Promise<any>;

		/**
		 * inventoryextremes
		 */
		inventoryextremes(data?: any): Promise<any>;

		/**
		 * inventoryalerts
		 */
		inventoryalerts(data?: any): Promise<any>;

		/**
		 * flowstatistics
		 */
		flowstatistics(data?: any): Promise<any>;

		/**
		 * inventoryTrend
		 */
		inventoryTrend(data?: any): Promise<any>;

		/**
		 * transferData
		 */
		transferData(data?: any): Promise<any>;

		/**
		 * handlealert
		 */
		handlealert(data?: any): Promise<any>;

		/**
		 * overview
		 */
		overview(data?: any): Promise<any>;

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
		info(data?: any): Promise<DatapanelDealerDailyReportEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DatapanelDealerDailyReportEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DatapanelDealerDailyReportEntity[];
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
			productsalesanalysis: string;
			categoryDistribution: string;
			generateDailyReport: string;
			inventoryextremes: string;
			inventoryalerts: string;
			flowstatistics: string;
			inventoryTrend: string;
			transferData: string;
			handlealert: string;
			overview: string;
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
			productsalesanalysis: boolean;
			categoryDistribution: boolean;
			generateDailyReport: boolean;
			inventoryextremes: boolean;
			inventoryalerts: boolean;
			flowstatistics: boolean;
			inventoryTrend: boolean;
			transferData: boolean;
			handlealert: boolean;
			overview: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface DatapanelPlatformDashboard {
		/**
		 * generateMonthlyReport
		 */
		generateMonthlyReport(data?: any): Promise<any>;

		/**
		 * dealerAccStoreRank
		 */
		dealerAccStoreRank(data?: any): Promise<any>;

		/**
		 * productionStats
		 */
		productionStats(data?: any): Promise<any>;

		/**
		 * productionTrand
		 */
		productionTrand(data?: any): Promise<any>;

		/**
		 * storeSaleRank
		 */
		storeSaleRank(data?: any): Promise<any>;

		/**
		 * warningStats
		 */
		warningStats(data?: any): Promise<any>;

		/**
		 * dealerStats
		 */
		dealerStats(data?: any): Promise<any>;

		/**
		 * brandList
		 */
		brandList(data?: any): Promise<any>;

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
		info(data?: any): Promise<DatapanelPlatformMonthlyReportEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DatapanelPlatformMonthlyReportEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DatapanelPlatformMonthlyReportEntity[];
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
			generateMonthlyReport: string;
			dealerAccStoreRank: string;
			productionStats: string;
			productionTrand: string;
			storeSaleRank: string;
			warningStats: string;
			dealerStats: string;
			brandList: string;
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
			generateMonthlyReport: boolean;
			dealerAccStoreRank: boolean;
			productionStats: boolean;
			productionTrand: boolean;
			storeSaleRank: boolean;
			warningStats: boolean;
			dealerStats: boolean;
			brandList: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface DatapanelPointShopDashboard {
		/**
		 * brandCompare
		 */
		brandCompare(data?: any): Promise<any>;

		/**
		 * overview
		 */
		overview(data?: any): Promise<any>;

		/**
		 * hotGoods
		 */
		hotGoods(data?: any): Promise<any>;

		/**
		 * trend
		 */
		trend(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { brandCompare: string; overview: string; hotGoods: string; trend: string };

		/**
		 * 权限状态
		 */
		_permission: {
			brandCompare: boolean;
			overview: boolean;
			hotGoods: boolean;
			trend: boolean;
		};

		request: Service["request"];
	}

	interface DealerDealer {
		/**
		 * 预览门店账号前缀小写化
		 */
		usernameStoreLowerPreview(data?: any): Promise<any>;

		/**
		 * 执行门店账号前缀小写化
		 */
		usernameStoreLowerExecute(data?: any): Promise<any>;

		/**
		 * 预览规范化管理账号用户名
		 */
		usernameNormalizePreview(data?: any): Promise<any>;

		/**
		 * 执行规范化管理账号用户名
		 */
		usernameNormalizeExecute(data?: any): Promise<any>;

		/**
		 * 补全缺失坐标的经销商
		 */
		fillMissingCoordinates(data?: any): Promise<any>;

		/**
		 * 补全缺失地址的经销商
		 */
		fillMissingAddresses(data?: any): Promise<any>;

		/**
		 * getChildrenDealers
		 */
		getChildrenDealers(data?: any): Promise<any>;

		/**
		 * 按勾选节点一次性导出整棵子树
		 */
		exportSubTree(data?: any): Promise<any>;

		/**
		 * import
		 */
		import(data?: any): Promise<any>;

		/**
		 * search
		 */
		search(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * stats
		 */
		stats(data?: any): Promise<any>;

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
			usernameStoreLowerPreview: string;
			usernameStoreLowerExecute: string;
			usernameNormalizePreview: string;
			usernameNormalizeExecute: string;
			fillMissingCoordinates: string;
			fillMissingAddresses: string;
			getChildrenDealers: string;
			exportSubTree: string;
			import: string;
			search: string;
			update: string;
			delete: string;
			stats: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			usernameStoreLowerPreview: boolean;
			usernameStoreLowerExecute: boolean;
			usernameNormalizePreview: boolean;
			usernameNormalizeExecute: boolean;
			fillMissingCoordinates: boolean;
			fillMissingAddresses: boolean;
			getChildrenDealers: boolean;
			exportSubTree: boolean;
			import: boolean;
			search: boolean;
			update: boolean;
			delete: boolean;
			stats: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface DealerDealerBrand {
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
		info(data?: any): Promise<DealerBrandEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DealerBrandEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DealerBrandEntity[];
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

	interface DemoGoods {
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

	interface DemoTenant {
		/**
		 * 局部不使用多租户
		 */
		noTenant(data?: any): Promise<any>;

		/**
		 * 不使用多租户
		 */
		noUse(data?: any): Promise<any>;

		/**
		 * use
		 */
		use(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { noTenant: string; noUse: string; use: string };

		/**
		 * 权限状态
		 */
		_permission: { noTenant: boolean; noUse: boolean; use: boolean };

		request: Service["request"];
	}

	interface DictInfo {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 获得所有字典类型
		 */
		types(data?: any): Promise<any>;

		/**
		 * 获得字典数据
		 */
		data(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<DictInfoEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DictInfoEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DictInfoEntity[];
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
			types: string;
			data: string;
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
			types: boolean;
			data: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface DictType {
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
		info(data?: any): Promise<DictTypeEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<DictTypeEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DictTypeEntity[];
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

	interface GlobalConfConf {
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
		info(data?: any): Promise<ConfConfEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ConfConfEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ConfConfEntity[];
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

	interface GoodsStock {
		/**
		 * 人工库存调整
		 */
		reStock(data?: any): Promise<any>;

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
		info(data?: any): Promise<GoodsStockEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<GoodsStockEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: GoodsStockEntity[];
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
			reStock: string;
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
			reStock: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface GoodsStockRecord {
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
		info(data?: any): Promise<GoodsStockRecordEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<GoodsStockRecordEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: GoodsStockRecordEntity[];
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

	interface InventoryAdjust {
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
		info(data?: any): Promise<InventoryAdjustEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<InventoryAdjustEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryAdjustEntity[];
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

	interface InventoryOutboundStats {
		/**
		 * provinceOptions
		 */
		provinceOptions(data?: any): Promise<any>;

		/**
		 * exportDetail
		 */
		exportDetail(data?: any): Promise<any>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryTransferEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { provinceOptions: string; exportDetail: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { provinceOptions: boolean; exportDetail: boolean; page: boolean };

		request: Service["request"];
	}

	interface InventoryReturnRecords {
		/**
		 * provinceOptions
		 */
		provinceOptions(data?: any): Promise<any>;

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
		permission: { provinceOptions: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { provinceOptions: boolean; page: boolean };

		request: Service["request"];
	}

	interface InventoryReturnStats {
		/**
		 * exportDetail
		 */
		exportDetail(data?: any): Promise<any>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryTransferEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { exportDetail: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { exportDetail: boolean; page: boolean };

		request: Service["request"];
	}

	interface InventorySoldRecords {
		/**
		 * returnPage
		 */
		returnPage(data?: any): Promise<any>;

		/**
		 * soldPage
		 */
		soldPage(data?: any): Promise<any>;

		/**
		 * summary
		 */
		summary(data?: any): Promise<any>;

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
		info(data?: any): Promise<InventorySoldRecordsEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<InventorySoldRecordsEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventorySoldRecordsEntity[];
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
			returnPage: string;
			soldPage: string;
			summary: string;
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
			returnPage: boolean;
			soldPage: boolean;
			summary: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface InventoryStock {
		/**
		 * adjust
		 */
		adjust(data?: any): Promise<any>;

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
			adjust: string;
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
			adjust: boolean;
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
		 * confirmInboundWithException
		 */
		confirmInboundWithException(data?: any): Promise<any>;

		/**
		 * exceptionPendingCodes
		 */
		exceptionPendingCodes(data?: any): Promise<any>;

		/**
		 * quickReturnInbound
		 */
		quickReturnInbound(data?: any): Promise<any>;

		/**
		 * revokeQuickReturn
		 */
		revokeQuickReturn(data?: any): Promise<any>;

		/**
		 * resolveException
		 */
		resolveException(data?: any): Promise<any>;

		/**
		 * confirmTransfer
		 */
		confirmTransfer(data?: any): Promise<any>;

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
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			confirmInboundWithException: string;
			exceptionPendingCodes: string;
			quickReturnInbound: string;
			revokeQuickReturn: string;
			resolveException: string;
			confirmTransfer: string;
			revokeOutBound: string;
			getTraceInfo: string;
			outBound: string;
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
			confirmInboundWithException: boolean;
			exceptionPendingCodes: boolean;
			quickReturnInbound: boolean;
			revokeQuickReturn: boolean;
			resolveException: boolean;
			confirmTransfer: boolean;
			revokeOutBound: boolean;
			getTraceInfo: boolean;
			outBound: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeBatch {
		/**
		 * download
		 */
		download(data?: any): Promise<any>;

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
		info(data?: any): Promise<ItemCodeBatchEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodeBatchEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeBatchEntity[];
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
			download: string;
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
			download: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeCode {
		/**
		 * unbindWithStock
		 */
		unbindWithStock(data?: any): Promise<any>;

		/**
		 * searchProducts
		 */
		searchProducts(data?: any): Promise<any>;

		/**
		 * getInfoByCode
		 */
		getInfoByCode(data?: any): Promise<any>;

		/**
		 * bindWithStock
		 */
		bindWithStock(data?: any): Promise<any>;

		/**
		 * pageUnboxed
		 */
		pageUnboxed(data?: any): Promise<any>;

		/**
		 * batchCheck
		 */
		batchCheck(data?: any): Promise<any>;

		/**
		 * getQrUrl
		 */
		getQrUrl(data?: any): Promise<any>;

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
			unbindWithStock: string;
			searchProducts: string;
			getInfoByCode: string;
			bindWithStock: string;
			pageUnboxed: string;
			batchCheck: string;
			getQrUrl: string;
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
			unbindWithStock: boolean;
			searchProducts: boolean;
			getInfoByCode: boolean;
			bindWithStock: boolean;
			pageUnboxed: boolean;
			batchCheck: boolean;
			getQrUrl: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeDestorylog {
		/**
		 * revertDestory
		 */
		revertDestory(data?: any): Promise<any>;

		/**
		 * batchDestory
		 */
		batchDestory(data?: any): Promise<any>;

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
		info(data?: any): Promise<ItemCodeDestoryLogEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodeDestoryLogEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeDestoryLogEntity[];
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
			revertDestory: string;
			batchDestory: string;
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
			revertDestory: boolean;
			batchDestory: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeKitlog {
		/**
		 * mockKitBindData
		 */
		mockKitBindData(data?: any): Promise<any>;

		/**
		 * getKitLogDetail
		 */
		getKitLogDetail(data?: any): Promise<any>;

		/**
		 * revertKitLog
		 */
		revertKitLog(data?: any): Promise<any>;

		/**
		 * getCodeInfo
		 */
		getCodeInfo(data?: any): Promise<any>;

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
		info(data?: any): Promise<ItemCodeKitLogEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodeKitLogEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeKitLogEntity[];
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
			mockKitBindData: string;
			getKitLogDetail: string;
			revertKitLog: string;
			getCodeInfo: string;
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
			mockKitBindData: boolean;
			getKitLogDetail: boolean;
			revertKitLog: boolean;
			getCodeInfo: boolean;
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
		 * mockProductionData
		 */
		mockProductionData(data?: any): Promise<any>;

		/**
		 * getInfoByBoxCode
		 */
		getInfoByBoxCode(data?: any): Promise<any>;

		/**
		 * revertPackLog
		 */
		revertPackLog(data?: any): Promise<any>;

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
			mockProductionData: string;
			getInfoByBoxCode: string;
			revertPackLog: string;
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
			mockProductionData: boolean;
			getInfoByBoxCode: boolean;
			revertPackLog: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeProductbatch {
		/**
		 * 撤销箱的产品批次指派
		 */
		unassignBatch(data?: any): Promise<any>;

		/**
		 * 指派产品批次（支持多箱批量）
		 */
		assignBatch(data?: any): Promise<any>;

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
		info(data?: any): Promise<ItemCodeProductBatchEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodeProductBatchEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeProductBatchEntity[];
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
			unassignBatch: string;
			assignBatch: string;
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
			unassignBatch: boolean;
			assignBatch: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeVerifyflow {
		/**
		 * 补全历史扫码地区
		 */
		fillMissingRegions(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<ItemCodeVerifyFlowEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ItemCodeVerifyFlowEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeVerifyFlowEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { fillMissingRegions: string; info: string; list: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { fillMissingRegions: boolean; info: boolean; list: boolean; page: boolean };

		request: Service["request"];
	}

	interface MallCredential {
		/**
		 * 重置开放通道Secret（仅本次响应展示）
		 */
		resetSecret(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 接口作用域字典（与后端 OPEN_SCOPES 同源）
		 */
		scopes(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<OpenAppCredentialEntity>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: OpenAppCredentialEntity[];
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
			resetSecret: string;
			delete: string;
			update: string;
			scopes: string;
			info: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			resetSecret: boolean;
			delete: boolean;
			update: boolean;
			scopes: boolean;
			info: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface MallOutbox {
		/**
		 * 死信手工重发（重置为待投递）
		 */
		redeliver(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<OpenNotifyOutboxEntity>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: OpenNotifyOutboxEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { redeliver: string; info: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { redeliver: boolean; info: boolean; page: boolean };

		request: Service["request"];
	}

	interface NewsNews {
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

	interface OrderGoods {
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
		info(data?: any): Promise<OrderGoodsEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<OrderGoodsEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: OrderGoodsEntity[];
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

	interface OrderOrder {
		/**
		 * 一键发货（批量美容师订单，免填物流）
		 */
		batchShip(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: OrderOrderEntity[];
			[key: string]: any;
		}>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<OrderOrderEntity[]>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<OrderOrderEntity>;

		/**
		 * 新增
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			batchShip: string;
			update: string;
			delete: string;
			page: string;
			list: string;
			info: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			batchShip: boolean;
			update: boolean;
			delete: boolean;
			page: boolean;
			list: boolean;
			info: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface PluginInfo {
		/**
		 * 安装插件
		 */
		install(data?: any): Promise<any>;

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
		info(data?: any): Promise<PluginInfoEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<PluginInfoEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: PluginInfoEntity[];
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
			install: string;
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
			install: boolean;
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
		 * import
		 */
		import(data?: any): Promise<any>;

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
			import: string;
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
			import: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductProductTag {
		/**
		 * increaseHeat
		 */
		increaseHeat(data?: any): Promise<any>;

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
			increaseHeat: string;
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
			increaseHeat: boolean;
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

	interface ProductSpec {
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
		info(data?: any): Promise<ProductSpecEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<ProductSpecEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductSpecEntity[];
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

	interface RecycleData {
		/**
		 * 恢复数据
		 */
		restore(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<RecycleDataEntity>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: RecycleDataEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { restore: string; info: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { restore: boolean; info: boolean; page: boolean };

		request: Service["request"];
	}

	interface ResetdbDb {
		/**
		 * 数据重置-执行重置
		 */
		reset(data?: any): Promise<any>;

		/**
		 * 数据重置-表清单
		 */
		list(data?: any): Promise<any[]>;

		/**
		 * 权限标识
		 */
		permission: { reset: string; list: string };

		/**
		 * 权限状态
		 */
		_permission: { reset: boolean; list: boolean };

		request: Service["request"];
	}

	interface SpaceInfo {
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
		info(data?: any): Promise<SpaceInfoEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<SpaceInfoEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: SpaceInfoEntity[];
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

	interface SpaceType {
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
		info(data?: any): Promise<SpaceTypeEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<SpaceTypeEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: SpaceTypeEntity[];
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

	interface TaskInfo {
		/**
		 * 删除
		 */
		delete(data?: any): Promise<any>;

		/**
		 * 修改
		 */
		update(data?: any): Promise<any>;

		/**
		 * 开始
		 */
		start(data?: any): Promise<any>;

		/**
		 * 执行一次
		 */
		once(data?: any): Promise<any>;

		/**
		 * 停止
		 */
		stop(data?: any): Promise<any>;

		/**
		 * 单个信息
		 */
		info(data?: any): Promise<TaskInfoEntity>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: TaskInfoEntity[];
			[key: string]: any;
		}>;

		/**
		 * 日志
		 */
		log(data?: any): Promise<any>;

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
			start: string;
			once: string;
			stop: string;
			info: string;
			page: string;
			log: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			start: boolean;
			once: boolean;
			stop: boolean;
			info: boolean;
			page: boolean;
			log: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserAccount {
		/**
		 * bindExpert
		 */
		bindExpert(data?: any): Promise<any>;

		/**
		 * transfer
		 */
		transfer(data?: any): Promise<any>;

		/**
		 * adjust
		 */
		adjust(data?: any): Promise<any>;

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
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			bindExpert: string;
			transfer: string;
			adjust: string;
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
			bindExpert: boolean;
			transfer: boolean;
			adjust: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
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
		 * unbindAdminUser
		 */
		unbindAdminUser(data?: any): Promise<any>;

		/**
		 * bindCandidates
		 */
		bindCandidates(data?: any): Promise<any>;

		/**
		 * bindAdminUser
		 */
		bindAdminUser(data?: any): Promise<any>;

		/**
		 * importExperts
		 */
		importExperts(data?: any): Promise<any>;

		/**
		 * storeHistory
		 */
		storeHistory(data?: any): Promise<any>;

		/**
		 * syncDealerId
		 */
		syncDealerId(data?: any): Promise<any>;

		/**
		 * migrate
		 */
		migrate(data?: any): Promise<any>;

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
			unbindAdminUser: string;
			bindCandidates: string;
			bindAdminUser: string;
			importExperts: string;
			storeHistory: string;
			syncDealerId: string;
			migrate: string;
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
			unbindAdminUser: boolean;
			bindCandidates: boolean;
			bindAdminUser: boolean;
			importExperts: boolean;
			storeHistory: boolean;
			syncDealerId: boolean;
			migrate: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserGuide {
		/**
		 * unbindAdminUser
		 */
		unbindAdminUser(data?: any): Promise<any>;

		/**
		 * bindCandidates
		 */
		bindCandidates(data?: any): Promise<any>;

		/**
		 * bindAdminUser
		 */
		bindAdminUser(data?: any): Promise<any>;

		/**
		 * dealerOptions
		 */
		dealerOptions(data?: any): Promise<any>;

		/**
		 * importGuides
		 */
		importGuides(data?: any): Promise<any>;

		/**
		 * storeOptions
		 */
		storeOptions(data?: any): Promise<any>;

		/**
		 * syncDealerId
		 */
		syncDealerId(data?: any): Promise<any>;

		/**
		 * bindDealer
		 */
		bindDealer(data?: any): Promise<any>;

		/**
		 * saveStores
		 */
		saveStores(data?: any): Promise<any>;

		/**
		 * stores
		 */
		stores(data?: any): Promise<any>;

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
		info(data?: any): Promise<UserGuideEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserGuideEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserGuideEntity[];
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
			unbindAdminUser: string;
			bindCandidates: string;
			bindAdminUser: string;
			dealerOptions: string;
			importGuides: string;
			storeOptions: string;
			syncDealerId: string;
			bindDealer: string;
			saveStores: string;
			stores: string;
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
			unbindAdminUser: boolean;
			bindCandidates: boolean;
			bindAdminUser: boolean;
			dealerOptions: boolean;
			importGuides: boolean;
			storeOptions: boolean;
			syncDealerId: boolean;
			bindDealer: boolean;
			saveStores: boolean;
			stores: boolean;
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
		info(data?: any): Promise<UserInfoEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserInfoEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserInfoEntity[];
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

	interface UserPerformanceRank {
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

	interface UserWx {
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
		info(data?: any): Promise<UserWxEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<UserWxEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserWxEntity[];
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

	interface WarningWarning {
		/**
		 * handle
		 */
		handle(data?: any): Promise<any>;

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
		info(data?: any): Promise<WarningWarningEntity>;

		/**
		 * 列表查询
		 */
		list(data?: any): Promise<WarningWarningEntity[]>;

		/**
		 * 分页查询
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: WarningWarningEntity[];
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
			handle: string;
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
			handle: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface WecomorgOrgSync {
		/**
		 * 批量删除企微部门（逐条结果）
		 */
		batchdelete(data?: any): Promise<any>;

		/**
		 * 组织人员投影状态（水位/版本/最近一次摘要）
		 */
		status(data?: any): Promise<any>;

		/**
		 * 预览回写企微 userid 到 mono（只读）
		 */
		preview(data?: any): Promise<any>;

		/**
		 * 手动触发全量组织人员投影事件（org.projection full=true）
		 */
		full(data?: any): Promise<any>;

		/**
		 * 测试企微通讯录连接
		 */
		testconnection(data?: any): Promise<any>;

		/**
		 * 新建企微部门
		 */
		departments(data?: any): Promise<any>;

		/**
		 * 读取企微组织树（自建应用可见范围）
		 */
		wecomtree(data?: any): Promise<any>;

		/**
		 * mono 组织概览
		 */
		overview(data?: any): Promise<any>;

		/**
		 * 确认执行回写企微 userid 到 mono
		 */
		backfill(data?: any): Promise<any>;

		/**
		 * 预览与企微通讯录的差异计划（可选 brandId / mountParentId）
		 */
		preview(data?: any): Promise<any>;

		/**
		 * 启动后台异步清理扁平数据任务
		 */
		cleanup(data?: any): Promise<any>;

		/**
		 * 读取通讯录同步配置（secret 掩码）
		 */
		config(data?: any): Promise<any>;

		/**
		 * 保存通讯录同步配置（secret 留空不改）
		 */
		config(data?: any): Promise<any>;

		/**
		 * 启动后台异步同步任务（可选 brandId / mountParentId）
		 */
		sync(data?: any): Promise<any>;

		/**
		 * 同步记录分页（带 id 时返回详情）
		 */
		logs(data?: any): Promise<any>;

		/**
		 * 同步记录详情
		 */
		id(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			batchdelete: string;
			status: string;
			preview: string;
			full: string;
			testconnection: string;
			departments: string;
			wecomtree: string;
			overview: string;
			backfill: string;
			cleanup: string;
			config: string;
			sync: string;
			logs: string;
			id: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			batchdelete: boolean;
			status: boolean;
			preview: boolean;
			full: boolean;
			testconnection: boolean;
			departments: boolean;
			wecomtree: boolean;
			overview: boolean;
			backfill: boolean;
			cleanup: boolean;
			config: boolean;
			sync: boolean;
			logs: boolean;
			id: boolean;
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

		base: {
			coding: BaseCoding;
			comm: BaseComm;
			identity: BaseIdentity;
			login: BaseLogin;
			open: BaseOpen;
			person: BasePerson;
			sys: {
				department: BaseSysDepartment;
				log: BaseSysLog;
				menu: BaseSysMenu;
				param: BaseSysParam;
				role: BaseSysRole;
				user: BaseSysUser;
			};
		};
		brand: { brand: BrandBrand; conf: BrandConf; theme: BrandTheme };
		coupon: { coupon: CouponCoupon };
		datapanel: {
			dealerDashboard: DatapanelDealerDashboard;
			platformDashboard: DatapanelPlatformDashboard;
			pointShopDashboard: DatapanelPointShopDashboard;
		};
		dealer: { dealer: DealerDealer; dealerBrand: DealerDealerBrand };
		demo: { goods: DemoGoods; tenant: DemoTenant };
		dict: { info: DictInfo; type: DictType };
		globalConf: { conf: GlobalConfConf };
		goods: { goods: GoodsGoods; stock: GoodsStock; stockRecord: GoodsStockRecord };
		inventory: {
			adjust: InventoryAdjust;
			outboundStats: InventoryOutboundStats;
			returnRecords: InventoryReturnRecords;
			returnStats: InventoryReturnStats;
			soldRecords: InventorySoldRecords;
			stock: InventoryStock;
			transfer: InventoryTransfer;
		};
		itemcode: {
			batch: ItemcodeBatch;
			code: ItemcodeCode;
			destorylog: ItemcodeDestorylog;
			kitlog: ItemcodeKitlog;
			packlog: ItemcodePacklog;
			productbatch: ItemcodeProductbatch;
			verifyflow: ItemcodeVerifyflow;
		};
		mall: { credential: MallCredential; outbox: MallOutbox };
		news: { news: NewsNews };
		order: { goods: OrderGoods; order: OrderOrder };
		plugin: { info: PluginInfo };
		poster: { poster: PosterPoster };
		product: {
			point: ProductPoint;
			product: ProductProduct;
			productTag: ProductProductTag;
			spec: ProductSpec;
		};
		recycle: { data: RecycleData };
		resetdb: { db: ResetdbDb };
		space: { info: SpaceInfo; type: SpaceType };
		task: { info: TaskInfo };
		user: {
			account: UserAccount;
			accountRecord: UserAccountRecord;
			address: UserAddress;
			coupon: UserCoupon;
			expert: UserExpert;
			guide: UserGuide;
			info: UserInfo;
			performance: UserPerformance;
			performanceRank: UserPerformanceRank;
			wx: UserWx;
		};
		warning: { warning: WarningWarning };
		wecomorg: { orgSync: WecomorgOrgSync };
	};

	type DictKey = string;
}
