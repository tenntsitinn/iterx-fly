function axis(degrees) {
  const magnitude = Math.min(1, Math.max(0, Math.abs(degrees) - 3) / 27)
  return magnitude ? Math.sign(degrees) * magnitude : 0
}

export function flightAxes(frame) {
  if (frame?.v !== 1 || frame.valid !== true || frame.cal !== 'ready' ||
      frame.sensor !== 'ok' || !Number.isFinite(frame.roll) || !Number.isFinite(frame.pitch) ||
      Math.abs(frame.roll) > 180 || Math.abs(frame.pitch) > 90) return null

  // Euler roll can jump by 180 degrees when the aircraft pitches through
  // vertical. The wing line's tilt remains continuous, so steer from that.
  const radians = Math.PI / 180
  const wingTilt = Math.asin(Math.sin(frame.roll * radians) * Math.cos(frame.pitch * radians)) / radians
  return { turn: axis(wingTilt), climb: axis(-frame.pitch) }
}

export function attachP40(button, status) {
  let reader, timer
  const controls = { turn: 0, climb: 0, fire: false, connected: false, pendingRoll: 0 }
  let rollArmed = false, rollDirection = 0

  function neutral(message) {
    controls.turn = controls.climb = 0
    controls.fire = false
    controls.pendingRoll = 0
    rollArmed = false
    rollDirection = 0
    if (status.textContent !== message) status.textContent = message
  }

  function accept(line) {
    let frame
    try { frame = JSON.parse(line) } catch { return }
    if (frame?.v !== 1) return
    clearTimeout(timer)
    timer = setTimeout(() => neutral('資料中斷，操控已回中'), 300)
    const axes = flightAxes(frame)
    if (!axes) {
      neutral(frame.sensor === 'missing' ? '找不到感測器' : '請放平機身，等待校正')
      return
    }
    Object.assign(controls, axes)
    controls.fire = frame.button === true

    // A complete bank gesture produces one in-game roll, matching the
    // previous PCB build while leaving mouse, keyboard and gamepad intact.
    const bank = Math.abs(frame.roll)
    if (Math.abs(frame.pitch) > 45) {
      rollArmed = false
      rollDirection = 0
    } else if (bank <= 35) {
      rollArmed = true
      rollDirection = 0
    } else if (rollArmed && bank < 155) {
      rollDirection = Math.sign(frame.roll)
    } else if (rollArmed && rollDirection) {
      controls.pendingRoll = rollDirection
      rollArmed = false
    }
    if (status.textContent) status.textContent = ''
  }

  if (!navigator.serial) {
    button.disabled = true
    neutral('請用 Chrome 或 Edge 開啟本機網頁')
  }

  button.onclick = async () => {
    button.disabled = true
    if (reader) {
      neutral('正在斷開')
      await reader.cancel().catch(() => {})
      return
    }

    let device, opened = false
    try {
      device = await navigator.serial.requestPort({
        filters: [{ usbVendorId: 0x303a, usbProductId: 0x1001 }]
      })
      await device.open({ baudRate: 115200 })
      opened = true
      reader = device.readable.getReader()
      controls.connected = true
      button.querySelector('span').textContent = 'Disconnect Device'
      button.setAttribute('aria-checked', 'true')
      button.disabled = false
      button.blur()
      neutral('等待 P40 姿態資料')

      let line = '', overflow = false
      const decoder = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        for (const ch of decoder.decode(value, { stream: true })) {
          if (ch === '\n') {
            if (!overflow) accept(line)
            line = ''
            overflow = false
          } else if (line.length < 1024) line += ch
          else overflow = true
        }
      }
      neutral('')
    } catch (error) {
      if (error.name === 'NotFoundError') neutral('')
      else if (device && !opened) neutral('無法開啟 P40。請先斷開其他分頁或程式的 P40 連線，再按「Connect Device」。')
      else neutral('序列埠錯誤：' + error.message)
    } finally {
      clearTimeout(timer)
      controls.connected = false
      button.disabled = true
      reader?.releaseLock()
      reader = null
      if (opened) await device.close().catch(() => {})
      button.querySelector('span').textContent = 'Connect Device'
      button.setAttribute('aria-checked', 'false')
      button.disabled = false
    }
  }

  return controls
}
