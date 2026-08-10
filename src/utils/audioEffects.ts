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

      // 初始化错误音效 —— 三连下降蜂鸣，警示效果更强、更易察觉
      const errorAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
      const errorSampleRate = 22050
      const errorBuffer = errorAudioContext.createBuffer(1, 44100, errorSampleRate)
      const errorData = errorBuffer.getChannelData(0)

      // 三连蜂鸣：高频 → 中频 → 低频，最后一声更长，形成经典的“错误警报”节奏
      // 每声加入二次谐波与轻微不和谐音，听感更刺耳、穿透力更强
      const errorBeeps = [
        { freq: 980, start: 0, duration: 0.24, amp: 0.7 },
        { freq: 740, start: 0.32, duration: 0.24, amp: 0.7 },
        { freq: 490, start: 0.64, duration: 0.4, amp: 0.8 }
      ]

      for (let i = 0; i < 44100; i++) {
        const t = i / errorSampleRate
        let sample = 0

        for (const beep of errorBeeps) {
          const localT = t - beep.start
          if (localT < 0 || localT >= beep.duration) continue

          // 5ms 快速起振 + 指数衰减包络：每声短促、有力、开头即响亮
          const attack = Math.min(localT / 0.005, 1)
          const envelope = attack * Math.exp(-localT * 4)

          // 主音
          const mainTone = Math.sin(2 * Math.PI * beep.freq * localT)
          // 二次谐波：增强刺耳感与穿透力
          const harmonic = 0.35 * Math.sin(2 * Math.PI * beep.freq * 2 * localT)
          // 略高频率的不和谐音：增加粗糙的警告感
          const dissonance = 0.2 * Math.sin(2 * Math.PI * beep.freq * 1.22 * localT)
          // 轻微噪音
          const noise = (Math.random() - 0.5) * 0.05

          sample += (mainTone + harmonic + dissonance + noise) * beep.amp * envelope
        }

        // 限幅，防止爆音
        errorData[i] = Math.max(-1, Math.min(1, sample))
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