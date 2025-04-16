/**
 * 箱码和产品码关联测试工具
 *
 * 使用方法：
 * 1. 启动开发服务器
 * 2. 运行该脚本: ts-node itemcode-relation-test.ts
 */

import axios from 'axios';

// 配置
const config = {
  // API基础地址
  baseUrl: 'http://localhost:8001',
  // 仓库编号
  warehouseNo: '001',
  // 随机生成时间戳作为批次号
  storageNo: new Date().getTime().toString(),
  // 产品编号（商品名称）
  productNo: 'GJY1013',
  // 测试的数据量
  count: 5,
};

/**
 * 生成箱码
 */
function generateBoxCode() {
  const prefix = 'X';
  const date = new Date();
  const year = date.getFullYear().toString().substring(2);
  const month = padZero(date.getMonth() + 1);
  const day = padZero(date.getDate());
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, '0');

  return `${prefix}${year}${month}${day}EA${random}`;
}

/**
 * 生成产品码
 */
function generateProductCode() {
  return Math.floor(Math.random() * 100000000)
    .toString()
    .padStart(8, '0');
}

/**
 * 补零
 */
function padZero(num: number) {
  return num < 10 ? '0' + num : num.toString();
}

/**
 * 构建测试数据
 */
function buildTestData() {
  // 生成箱码
  const boxCode = generateBoxCode();

  // 生成产品码
  const productCodes = Array.from({ length: config.count }, () =>
    generateProductCode()
  );

  // 构建关联数据
  const codeRelations = productCodes.map(smallCode => {
    return {
      bigserialnumber: boxCode,
      mediumserialnumber: '',
      smallserialnumber: smallCode,
    };
  });

  // 构建请求数据
  return {
    warehouseno: config.warehouseNo,
    storageno: config.storageNo,
    productno: config.productNo,
    coderelation: codeRelations,
  };
}

/**
 * 发送请求测试
 */
async function sendTestRequest() {
  console.log('开始生成测试数据...');

  const testData = buildTestData();

  console.log('测试数据生成完成:');
  console.log(JSON.stringify(testData, null, 2));

  try {
    console.log('发送请求中...');
    const response = await axios.post(
      `${config.baseUrl}/open/itemcode/code/relation`,
      testData
    );

    console.log('响应数据:');
    console.log(JSON.stringify(response.data, null, 2));

    return response.data;
  } catch (error) {
    console.error('请求失败:', error.message);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
    return null;
  }
}

/**
 * 主函数
 */
async function main() {
  console.log('=== 箱码和产品码关联测试工具 ===');
  console.log(`基础URL: ${config.baseUrl}`);
  console.log(`测试数量: ${config.count}`);
  console.log(`产品编号: ${config.productNo}`);

  await sendTestRequest();

  console.log('测试完成');
}

// 执行主函数
main().catch(console.error);
