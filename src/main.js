import './style.css'
import logo from './logo.svg?raw'
import {filesFromDrop, groupFiles} from './importer.js'
import {mountBoard} from './board.js'
import {createPreview, editPreview} from './previews.js'
import {mountOverlay} from './overlay.js'
import {saveBlob, encodeBoard, decodeBoard} from './document.js'

const native = window.raven
const board = new URLSearchParams(location.search).get('view') === 'board'
const root = document.getElementById('app')
const channel = new BroadcastChannel('ref-raven')
const notice = document.getElementById('toast')
let timer
function toast(message, duration = 3000) {
  notice.textContent = message
  notice.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => notice.hidden = true, duration)
}

function pickFiles(accept = '') {
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = !accept
    input.onchange = () => resolve(Array.from(input.files))
    input.oncancel = () => resolve([])
    input.click()
  })
}

async function sendFiles(files, pose, batch = false) {
  await native.showPeer()
  // A structured clone keeps File blobs intact, but drops custom properties.
  channel.postMessage({files, paths: files.map(f => f.relativePath || f.webkitRelativePath), pose, batch})
}

const common = {logo, toast, filesFromDrop, groupFiles, pickFiles}
const view = board
  ? mountBoard(root, {
    ...common, ...native, createPreview, editPreview, showOverlay: native.showPeer,
    sendToOverlay: sendFiles,
    saveBoard: data => saveBlob(encodeBoard(data)),
    async openBoard(input) {
      const [file] = input ? [input] : await pickFiles('.raven')
      return file && decodeBoard(file)
    }
  })
  : mountOverlay(root, {...common, sendToBoard: sendFiles})

channel.onmessage = ({data}) => {
  const {files, paths, pose, batch} = data
  files.forEach((f, i) => { f.relativePath = paths[i] || f.name })
  if (board && batch) view.importFiles(files)
  else view.addFiles(files, pose)
}
