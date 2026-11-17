function axis(degrees) {
  const magnitude = Math.min(1, Math.max(0, Math.abs(degrees) - 3) / 27)
  return magnitude ? Math.sign(degrees) * magnitude : 0
}

export function flightAxes(frame) {
  if (frame?.v !== 1 || frame.valid !== true || frame.cal !== 'ready' ||
      frame.sensor !== 'ok' || !Number.isFinite(frame.roll) || !Number.isFinite(frame.pitch) ||
      Math.abs(frame.roll) > 180 || Math.abs(frame.pitch) > 90) return null
  // Steer by the wing line's tilt to the horizon. Euler roll can jump by
  // 180 degrees as a level-wing aircraft pitches through vertical.
  const radians = Math.PI / 180
  const wingTilt = Math.asin(Math.sin(frame.roll * radians) * Math.cos(frame.pitch * radians)) / radians
  return { turn: axis(wingTilt), climb: axis(-frame.pitch) }
}

export function attachController(button, status) {
  let reader, timer
  const controls = { turn: 0, climb: 0, connected: false, pendingRoll: 0 }
  let rollArmed = false, rollDirection = 0
  function neutral(message) {
    controls.turn = controls.climb = 0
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
    timer = setTimeout(() => neutral('Signal lost. Controls centered.'), 300)
    const axes = flightAxes(frame)
    if (!axes) {
      neutral(frame.sensor === 'missing' ? 'Sensor not found' : 'Keep the board level and still while it calibrates.')
      return
    }
    Object.assign(controls, axes)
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
    neutral('Open this local page in Chrome or Edge to connect a controller.')
  }
  button.onclick = async () => {
    button.disabled = true
    if (reader) {
      neutral('Disconnecting')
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
      neutral('Waiting for controller data')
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
      else if (device && !opened) neutral('Device unavailable. Disconnect other tabs or programs using it, then select Connect Device.')
      else neutral('Serial port error: ' + error.message)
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
