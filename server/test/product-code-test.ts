import { ItemCodeBatchEvent } from '../src/modules/itemcode/event/batch';

/**
 * 产品码生成和校验测试
 */
class ProductCodeTest {
  private batchEvent: ItemCodeBatchEvent;

  constructor() {
    this.batchEvent = new ItemCodeBatchEvent();
  }

  /**
   * 测试数字转字母数字编码
   */
  testNumberToAlphanumeric() {
    console.log('=== 测试数字转字母数字编码 ===');
    
    const testCases = [
      { input: 1, length: 6, expected: '000001' },
      { input: 35, length: 6, expected: '00000Z' },
      { input: 36, length: 6, expected: '000010' },
      { input: 1295, length: 6, expected: '0000ZZ' },
      { input: 1296, length: 6, expected: '000100' },
      { input: 46655, length: 6, expected: '000ZZZ' },
    ];

    testCases.forEach(({ input, length, expected }) => {
      const result = this.batchEvent.numberToAlphanumeric(input, length);
      console.log(`数字 ${input} -> ${result} (期望: ${expected}) ${result === expected ? '✓' : '✗'}`);
    });
  }

  /**
   * 测试字母数字编码转数字
   */
  testAlphanumericToNumber() {
    console.log('\n=== 测试字母数字编码转数字 ===');
    
    const testCases = [
      { input: '000001', expected: 1 },
      { input: '00000Z', expected: 35 },
      { input: '000010', expected: 36 },
      { input: '0000ZZ', expected: 1295 },
      { input: '000100', expected: 1296 },
      { input: '000ZZZ', expected: 46655 },
    ];

    testCases.forEach(({ input, expected }) => {
      const result = this.batchEvent.alphanumericToNumber(input);
      console.log(`编码 ${input} -> ${result} (期望: ${expected}) ${result === expected ? '✓' : '✗'}`);
    });
  }

  /**
   * 测试校验码生成
   */
  testGenerateCheckDigit() {
    console.log('\n=== 测试校验码生成 ===');
    
    const testCases = [
      'A000001', // 品牌A + 序列号000001
      'B000001', // 品牌B + 序列号000001
      'A00000Z', // 品牌A + 序列号00000Z
      'Z000ZZZ', // 品牌Z + 序列号000ZZZ
    ];

    testCases.forEach(code => {
      const checkDigit = this.batchEvent.generateCheckDigit(code);
      const fullCode = code + checkDigit;
      console.log(`${code} -> 校验码: ${checkDigit}, 完整码: ${fullCode}`);
      
      // 验证生成的完整码
      const validation = this.batchEvent.validateProductCode(fullCode);
      console.log(`验证结果: ${validation.valid ? '✓' : '✗'} ${validation.error || ''}`);
    });
  }

  /**
   * 测试产品码验证
   */
  testValidateProductCode() {
    console.log('\n=== 测试产品码验证 ===');
    
    // 先生成一些有效的产品码
    const validCodes = ['A000001', 'B000001', 'A00000Z'].map(code => {
      const checkDigit = this.batchEvent.generateCheckDigit(code);
      return code + checkDigit;
    });

    // 测试有效码
    console.log('测试有效码:');
    validCodes.forEach(code => {
      const result = this.batchEvent.validateProductCode(code);
      console.log(`${code}: ${result.valid ? '✓' : '✗'} ${result.error || ''}`);
    });

    // 测试无效码
    console.log('\n测试无效码:');
    const invalidCodes = [
      'A000001X', // 错误的校验码
      'A00000', // 长度不足
      'A0000001', // 长度超出
      'a000001A', // 包含小写字母
      'A000001!', // 包含特殊字符
    ];

    invalidCodes.forEach(code => {
      const result = this.batchEvent.validateProductCode(code);
      console.log(`${code}: ${result.valid ? '✓' : '✗'} ${result.error || ''}`);
    });
  }

  /**
   * 测试序列号连续性
   */
  testSequenceNumberContinuity() {
    console.log('\n=== 测试序列号连续性 ===');
    
    // 模拟连续生成产品码
    const brandPrefix = 'A';
    let currentSequence = 0;
    
    console.log('生成连续的产品码:');
    for (let i = 0; i < 10; i++) {
      currentSequence++;
      const sequenceStr = this.batchEvent.numberToAlphanumeric(currentSequence, 6);
      const codeWithoutCheck = brandPrefix + sequenceStr;
      const checkDigit = this.batchEvent.generateCheckDigit(codeWithoutCheck);
      const fullCode = codeWithoutCheck + checkDigit;
      
      console.log(`序列号 ${currentSequence} -> ${sequenceStr} -> 完整码: ${fullCode}`);
    }
  }

  /**
   * 运行所有测试
   */
  runAllTests() {
    console.log('开始产品码生成和校验测试...\n');
    
    this.testNumberToAlphanumeric();
    this.testAlphanumericToNumber();
    this.testGenerateCheckDigit();
    this.testValidateProductCode();
    this.testSequenceNumberContinuity();
    
    console.log('\n测试完成！');
  }
}

// 运行测试
const test = new ProductCodeTest();
test.runAllTests(); 