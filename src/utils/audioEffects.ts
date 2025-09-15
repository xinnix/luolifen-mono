/**
 * 音效工具类
 * 提供成功和错误音效的播放功能
 */

class AudioEffects {
  private successAudio: HTMLAudioElement
  private errorAudio: HTMLAudioElement
  private initialized: boolean = false

  constructor() {
    this.successAudio = new Audio()
    this.errorAudio = new Audio()
  }

  /**
   * 初始化音效
   */
  init(): void {
    if (this.initialized) return

    try {
      // 初始化成功音效
      const successAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
      const successBuffer = successAudioContext.createBuffer(1, 22050, 22050)
      const successData = successBuffer.getChannelData(0)

      for (let i = 0; i < 22050; i++) {
        successData[i] = Math.sin((2 * Math.PI * 800 * i) / 22050) * 0.3 * Math.exp(-i / 5000)
      }

      const successBlob = this.bufferToWave(successBuffer, 22050)
      this.successAudio.src = URL.createObjectURL(successBlob)

      // 初始化错误音效
      const errorAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
      const errorBuffer = errorAudioContext.createBuffer(1, 44100, 22050)
      const errorData = errorBuffer.getChannelData(0)

      // 创建失败感的音效：低频 + 不和谐音 + 快速衰减
      for (let i = 0; i < 44100; i++) {
        const t = i / 22050
        // 主音：低频200Hz
        const mainTone = Math.sin(2 * Math.PI * 200 * t)
        // 不和谐音：略高频率创造不和谐感
        const dissonance = Math.sin(2 * Math.PI * 240 * t) * 0.5
        // 快速衰减，营造失败的急促感
        const envelope = Math.exp(-t * 8)
        // 添加轻微的噪音增加粗糙感
        const noise = (Math.random() - 0.5) * 0.1

        errorData[i] = (mainTone + dissonance + noise) * 0.4 * envelope
      }

      const errorBlob = this.bufferToWave(errorBuffer, 22050)
      this.errorAudio.src = URL.createObjectURL(errorBlob)

      this.initialized = true
    } catch (error) {
      console.warn('音效初始化失败:', error)
    }
  }

  /**
   * 播放成功音效
   */
  playSuccess(): void {
    if (!this.initialized) {
      this.init()
    }

    try {
      this.successAudio.currentTime = 0
      this.successAudio.play().catch(e => console.log('播放成功音效失败:', e))
    } catch (error) {
      console.log('播放成功音效失败:', error)
    }
  }

  /**
   * 播放错误音效
   */
  playError(): void {
    if (!this.initialized) {
      this.init()
    }

    try {
      this.errorAudio.currentTime = 0
      this.errorAudio.play().catch(e => console.log('播放错误音效失败:', e))
    } catch (error) {
      console.log('播放错误音效失败:', error)
    }
  }

  /**
   * 将AudioBuffer转换为Wave格式的Blob
   */
  private bufferToWave(abuffer: AudioBuffer, len: number): Blob {
    const numOfChan = abuffer.numberOfChannels
    const length = len * numOfChan * 2 + 44
    const buffer = new ArrayBuffer(length)
    const view = new DataView(buffer)
    const channels: Float32Array[] = []
    let sample: number
    let offset = 0
    let pos = 0

    const setUint16 = (data: number) => {
      view.setUint16(pos, data, true)
      pos += 2
    }

    const setUint32 = (data: number) => {
      view.setUint32(pos, data, true)
      pos += 4
    }

    setUint32(0x46464952) // "RIFF"
    setUint32(length - 8)
    setUint32(0x45564157) // "WAVE"
    setUint32(0x20746d66) // "fmt "
    setUint32(16)
    setUint16(1)
    setUint16(numOfChan)
    setUint32(abuffer.sampleRate)
    setUint32(abuffer.sampleRate * 2 * numOfChan)
    setUint16(numOfChan * 2)
    setUint16(16)
    setUint32(0x61746164) // "data"
    setUint32(length - pos - 4)

    for (let i = 0; i < abuffer.numberOfChannels; i++) {
      channels.push(abuffer.getChannelData(i))
    }

    while (pos < length) {
      for (let i = 0; i < numOfChan; i++) {
        sample = Math.max(-1, Math.min(1, channels[i][offset]))
        sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0
        view.setInt16(pos, sample, true)
        pos += 2
      }
      offset++
    }

    return new Blob([buffer], { type: 'audio/wav' })
  }
}

// 创建单例实例
const audioEffects = new AudioEffects()

// 导出便捷函数
export const playSuccessSound = () => audioEffects.playSuccess()
export const playErrorSound = () => audioEffects.playError()
export const initAudioEffects = () => audioEffects.init()

// 导出类实例（如果需要更多控制）
export default audioEffects