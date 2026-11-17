import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import FighterJetScene from './components/fighter-jet-scene.tsx'
import { attachController } from './lib/controller.js'

const controller = attachController(document.querySelector('#connect'), document.querySelector('#status'))
createRoot(document.querySelector('#game')).render(createElement(FighterJetScene, {
  controller, altitude: 110, jetScale: 0.6, pixelSize: 3, intro: false,
  flameStyle: 'realistic', afterburner: 1
}))
