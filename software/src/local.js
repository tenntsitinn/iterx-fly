import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import FighterJetEject from './components/fighter-jet-eject.tsx'
import { attachP40 } from './lib/p40.js'

const controller = attachP40(document.querySelector('#connect'), document.querySelector('#status'))

createRoot(document.querySelector('#game')).render(createElement(FighterJetEject, {
  controller,
  altitude: 110,
  ceiling: 1500,
  jetScale: 0.6,
  pixelSize: 3,
  intro: false,
  view: 'chase',
  sound: true,
  volume: 0.6,
  radio: true,
  crash: true,
  weapons: true,
  enemies: 3,
  foeFire: true,
  bloom: 0.8,
  vivid: 0,
  vignette: 0.3,
  grain: 0.25,
  flameStyle: 'pixel',
  afterburner: 1,
  wake: 1,
  flash: 0.6,
  shake: 1,
}))
