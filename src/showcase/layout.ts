import {
  Aperture, Camera, Download, Film, Fullscreen, ImagePlus, Maximize2,
  Minus, Palette, Pause, Play, Rotate3d, RotateCcw, RotateCw, Scan, Trash2, X, createElement, type IconNode
} from 'lucide'
import { t } from '../i18n.ts'
import { showcaseText as messages } from '../locales/showcase.ts'

export type Label = keyof typeof messages
const icon = (shape: IconNode) => createElement(shape, {'aria-hidden':'true'}).outerHTML
const label = (key: Label) => `<span data-label="${key}"></span>`
const tip = (key: Label) => `data-title="${key}"`
const button = (id: string, shape: IconNode, key: Label) =>
  `<button id="${id}" ${tip(key)}>${icon(shape)}</button>`

/** 按钮的图标和可访问名称一起更新，确保自动播放与暂停状态之间的提示一致。 */
export function playbackIcon(button: HTMLElement, playing: boolean) {
  button.innerHTML = icon(playing ? Pause : Play)
  button.dataset.title = playing ? 'pause' : 'play'
  button.title = t(playing ? messages.pause : messages.play)
  button.setAttribute('aria-label', button.title)
}

export function layout(logo: string) {
  return `
   <header class="sc-top">
     <div class="brand">${logo}<b>Ref Raven</b></div>
     <span class="sc-slash">/</span><strong>${label('title')}</strong>
     <div class="sc-name"></div>
     <button id="sc-defaults" ${tip('defaults')}>${icon(RotateCcw)}${label('defaults')}</button>
     <div class="language-slot"></div>
     ${button('minimize', Minus, 'minimize')}${button('maximize', Maximize2, 'maximize')}${button('close', X, 'close')}
   </header>
   <main class="sc-main">
     <div class="sc-work">
       <div class="sc-hint">${label('hint')}</div>
       <div class="sc-space">
         <div class="sc-frame">
           <canvas id="sc-bg"></canvas>
           <canvas id="sc-model" ${tip('preview')}></canvas>
         </div>
         <div class="sc-loading">${label('loading')}</div>
       </div>
       <div class="sc-player">
         ${button('sc-play', Play, 'play')}
         <input id="sc-angle" ${tip('angle')} type="range" min="0" max="360" step="0.1" value="0">
         <output for="sc-angle">0°</output>
         <button id="sc-gizmo" aria-pressed="false">${icon(Rotate3d)}</button>
         ${button('sc-reset', Scan, 'reset')}
         <button id="sc-present" ${tip('present')}>${icon(Fullscreen)}<span>F11</span></button>
       </div>
     </div>
     <aside>
       <div class="sc-inspector">
        <section>
          <h2>${icon(Aperture)}${label('backdrop')}</h2>
          <div class="sc-presets">
            ${(['studio','mist','sunset'] as const).map(kind => `<button class="sc-swatch" data-bg="${kind}" ${tip(kind)}><canvas width="144" height="100"></canvas></button>`).join('')}
            <label class="sc-swatch sc-color" ${tip('color')}>
              <input type="color" value="#699491" id="sc-color" ${tip('color')}>${icon(Palette)}
            </label>
          </div>
          <div class="sc-image-row">
            <button id="sc-image" ${tip('image')}>${icon(ImagePlus)}<span></span></button>
            <button id="sc-forget" ${tip('forget')} hidden>${icon(Trash2)}</button>
          </div>
          <div class="sc-segment" id="sc-fit" hidden>
            <button data-fit="cover">${label('cover')}</button><button data-fit="contain">${label('contain')}</button>
          </div>
        </section>
        <section>
          <h2>${icon(Rotate3d)}${label('turn')}</h2>
          <label class="sc-row" for="sc-duration">${label('speed')}<output for="sc-duration"></output></label>
          <input id="sc-duration" type="range" min="3" max="12" value="6" step="1">
          <div class="sc-row">
            <span id="sc-axis-label" data-label="axis"></span>
            <div class="sc-segment sc-axes" role="group" aria-labelledby="sc-axis-label">
              <button data-axis="x" ${tip('axisX')}>X</button>
              <button data-axis="y" ${tip('axisY')}>Y</button>
              <button data-axis="z" ${tip('axisZ')}>Z</button>
            </div>
          </div>
          <div class="sc-row">${label('direction')}
            <div class="sc-segment">
              <button data-dir="-1" ${tip('left')}>${icon(RotateCcw)}</button>
              <button data-dir="1" ${tip('right')}>${icon(RotateCw)}</button>
            </div>
          </div>
        </section>
        <section>
          <h2>${icon(Film)}${label('output')}</h2>
          <div class="sc-segment sc-formats">
            <button data-format="gif">GIF</button><button data-format="mp4">MP4</button>
          </div>
          <div class="sc-row">${label('ratio')}
           <div class="sc-segment">
             <button data-shape="square">1:1</button><button data-shape="wide">16:9</button><button data-shape="tall">9:16</button>
           </div>
          </div>
          <div class="sc-selects">
            <label>${label('size')}<select id="sc-size"></select></label>
            <label>${label('fps')}<select id="sc-rate"></select></label>
          </div>
        </section>
       </div>
       <footer class="sc-save">
         <div class="sc-export-row">
           <button class="primary" id="sc-export" disabled>${icon(Download)}<span></span></button>
           <button id="sc-png" ${tip('png')} disabled>${icon(Camera)}PNG</button>
         </div>
         <div class="sc-job" hidden>
           <div class="sc-row"><span role="status"></span><output></output></div>
           <progress value="0" max="1"></progress>
           <button id="sc-cancel">${label('cancel')}</button>
         </div>
       </footer>
     </aside>
   </main>`
}
