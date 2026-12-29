import type { Messages } from '../i18n.ts'

// 三个窗口共享同一组操作。悬浮窗允许重设旋转键，提示中的 {key} 由调用方提供。
export const rotationText = {
  title: ['旋转 Gizmo', '回転ギズモ', 'Rotation gizmo', '회전 기즈모', 'Gizmo de rotación', 'Манипулятор вращения'],
  toggle: [
    '显示或隐藏旋转环。按 {key} 再按 X、Y 或 Z 锁轴，重复轴键切换到局部轴',
    '回転ギズモの表示切替。{key} の後に X・Y・Z で軸を固定し、同じキーを再度押すとローカル軸に切り替えます',
    'Toggle rotation rings. Press {key}, then X, Y or Z to lock an axis. Repeat the axis for local space',
    '회전 기즈모 표시 전환. {key} 다음 X, Y 또는 Z로 축을 고정하고 같은 키를 다시 누르면 로컬 축으로 바뀝니다',
    'Mostrar u ocultar los aros. Pulsa {key} y después X, Y o Z para fijar el eje. Repite el eje para usar coordenadas locales',
    'Показать или скрыть кольца. Нажмите {key}, затем X, Y или Z для выбора оси. Повторное нажатие выберет локальную ось'
  ],
  local: ['局部', 'ローカル', 'Local', '로컬', 'Local', 'Лок.'],
  world: ['世界', 'ワールド', 'World', '월드', 'Global', 'Мир'],
  space: ['切换世界轴和模型局部轴', 'ワールド軸とローカル軸の切替', 'Switch between world and model axes', '월드 축과 로컬 축 전환', 'Alternar entre ejes globales y locales', 'Переключить мировые и локальные оси'],
  axis: [
    '绕 {axis} 轴旋转。移动鼠标或输入角度，回车确认，Esc 取消。Shift 微调，Ctrl 吸附 15°',
    '{axis} 軸で回転。マウス移動または角度入力。Enter で確定、Esc で取消。Shift で微調整、Ctrl で 15° 刻み',
    'Rotate around {axis}. Move the mouse or type degrees. Enter confirms, Esc cancels. Shift for precision, Ctrl for 15° steps',
    '{axis}축 회전. 마우스를 움직이거나 각도를 입력하세요. Enter로 확정, Esc로 취소, Shift로 미세 조정, Ctrl로 15°씩 회전',
    'Rotar en {axis}. Mueve el ratón o escribe los grados. Enter confirma, Esc cancela. Shift para ajuste fino, Ctrl para pasos de 15°',
    'Поворот по {axis}. Перемещайте мышь или введите угол. Enter для подтверждения, Esc для отмены. Shift для точности, Ctrl для шага 15°'
  ]
} satisfies Messages
