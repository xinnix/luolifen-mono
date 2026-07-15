/**
 * useCodeValidation
 * 纯函数工具集——无 Vue 响应式依赖，零风险提取
 * 与 ReturnInboundPanel 共享
 */

// 生成转运单号
export function generateOutboundOrderNumber(): string {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `TR${timestamp}${random}`;
}

// 生成校验码
export function generateCheckDigit(code: string): string {
  const weights = [3, 5, 7, 9, 11, 13, 17];
  let sum = 0;

  for (let i = 0; i < code.length; i++) {
    let charValue = 0;
    const char = code.charAt(i);
    if (/[0-9]/.test(char)) {
      charValue = parseInt(char);
    } else if (/[A-Z]/.test(char)) {
      charValue = char.charCodeAt(0) - 55;
    }
    sum += charValue * weights[i % weights.length];
  }

  const checkValue = sum % 36;
  return checkValue < 10 ? checkValue.toString() : String.fromCharCode(checkValue + 55);
}

// 检查错误是否为网络错误
export function isNetworkError(error: any): boolean {
  if (!error) return false;

  const errorMessage = error.message || error.toString() || '';
  const networkErrorKeywords = [
    '网络错误',
    'network error',
    'timeout',
    'connection',
    'fetch',
    'request failed',
    '服务器连接失败',
    '连接超时',
    '请求超时'
  ];

  return networkErrorKeywords.some(keyword =>
    errorMessage.toLowerCase().includes(keyword.toLowerCase())
  );
}
